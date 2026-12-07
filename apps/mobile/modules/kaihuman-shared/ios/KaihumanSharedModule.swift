import ActivityKit
import CoreSpotlight
import ExpoModulesCore
import Foundation
import UniformTypeIdentifiers
import WidgetKit

// Names must match targets/ios-widget/SharedTodoStore.swift and QuickCaptureTodoIntent.swift.
private let appGroupId =
  Bundle.main.object(forInfoDictionaryKey: "KHAppGroup") as? String ?? "group.com.kaihuman.app"
private let tokenDefaultsKey = "github-token"
private let pendingUrlKey = "pending-url"
// Names must match FocusTimerState in targets/ios-widget/FocusIntents.swift.
private let focusActivityIdKey = "focus-activity-id"
private let focusControlKind = "FocusTimerControl"
// The only files JS may read or write in the App Group container; anything else (a path with
// `..`, a name that is not ours) is refused so a compromised caller cannot reach other files.
private let sharedFileNames: Set<String> = [
  "widget-todos.json", "pending-widget-mutations.json", "focus-filter.json",
  "smart-captures.json", "spotlight-items.json", "notification-settings.json",
]
private let spotlightDomains = ["kaihuman.todo", "kaihuman.note", "kaihuman.log"]

/// One row of spotlight-items.json (src/spotlight/spotlight.ts). `id` is the deep link.
private struct SpotlightRow: Decodable {
    var id: String
    var kind: String
    var title: String
    var subtitle: String?
}

// A copy of targets/ios-widget/FocusActivityAttributes.swift: this pod cannot see the app target's
// sources, and ActivityKit pairs an activity with the widget UI by the attributes type name.
// src/ios-widget.test.ts fails when the two drift apart.
struct FocusActivityAttributes: ActivityAttributes {
    struct ContentState: Codable, Hashable {
        var startedAt: Date
        var plannedEnd: Date
    }

    var todoId: String
    var todoText: String
}

public class KaihumanSharedModule: Module {
  private var containerURL: URL? {
    FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: appGroupId)
  }

  private var defaults: UserDefaults? {
    UserDefaults(suiteName: appGroupId)
  }

  /// Mirrors the running session for the Control Center focus toggle.
  private func setFocusActivity(_ id: String?) {
    if let id {
      defaults?.set(id, forKey: focusActivityIdKey)
    } else {
      defaults?.removeObject(forKey: focusActivityIdKey)
    }
    if #available(iOS 18.0, *) {
      ControlCenter.shared.reloadControls(ofKind: focusControlKind)
    }
  }

  public func definition() -> ModuleDefinition {
    Name("KaihumanShared")

    Function("readSharedFile") { (name: String) -> String? in
      guard sharedFileNames.contains(name),
            let url = self.containerURL?.appendingPathComponent(name) else { return nil }
      return try? String(contentsOf: url, encoding: .utf8)
    }

    Function("writeSharedFile") { (name: String, content: String) in
      guard sharedFileNames.contains(name) else {
        throw Exception(name: "InvalidSharedFile", description: "Not a shared file name: \(name)")
      }
      guard let url = self.containerURL?.appendingPathComponent(name) else { return }
      // Widgets and Spotlight read these files while the device may be locked, so use "until first
      // unlock" rather than "complete": "complete" would make them unreadable on a locked device.
      try Data(content.utf8).write(
        to: url, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication]
      )
    }

    Function("reloadWidgets") {
      WidgetCenter.shared.reloadAllTimelines()
    }

    // The widgets read the token from the shared Keychain group only (JS writes it through
    // expo-secure-store). The token is never copied to UserDefaults any more; every call also
    // removes the copy an older build left there.
    Function("setSharedToken") { (_ token: String?) in
      self.defaults?.removeObject(forKey: tokenDefaultsKey)
    }

    // Offline cache root: Application Support, out of backups, readable after first unlock. An
    // older build kept it in Documents (backed up); move it across once so unsynced edits survive.
    Function("cacheRoot") { () -> String? in
      let fm = FileManager.default
      guard let support = try? fm.url(
        for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true
      ) else { return nil }
      var root = support.appendingPathComponent("kh-cache", isDirectory: true)
      if let docs = fm.urls(for: .documentDirectory, in: .userDomainMask).first {
        let old = docs.appendingPathComponent("kh-cache", isDirectory: true)
        if fm.fileExists(atPath: old.path) {
          if fm.fileExists(atPath: root.path) {
            try? fm.removeItem(at: old)
          } else {
            try? fm.moveItem(at: old, to: root)
          }
        }
      }
      let protection = [FileAttributeKey.protectionKey: FileProtectionType.completeUntilFirstUserAuthentication]
      try? fm.createDirectory(at: root, withIntermediateDirectories: true, attributes: protection)
      try? fm.setAttributes(protection, ofItemAtPath: root.path)
      var values = URLResourceValues()
      values.isExcludedFromBackup = true
      try? root.setResourceValues(values)
      return root.absoluteString
    }

    Function("consumePendingUrl") { () -> String? in
      guard let defaults = self.defaults, let url = defaults.string(forKey: pendingUrlKey) else {
        return nil
      }
      defaults.removeObject(forKey: pendingUrlKey)
      return url
    }

    // Focus Live Activity. Start is synchronous (Activity.request is); update and end await ActivityKit.

    Function("startFocusActivity") { (todoId: String, todoText: String, minutes: Int) -> String? in
      guard #available(iOS 16.2, *), ActivityAuthorizationInfo().areActivitiesEnabled else { return nil }
      let now = Date()
      let state = FocusActivityAttributes.ContentState(
        startedAt: now, plannedEnd: now.addingTimeInterval(Double(max(1, minutes)) * 60)
      )
      do {
        // High relevance keeps the session ahead of other activities on the Lock Screen.
        let activity = try Activity.request(
          attributes: FocusActivityAttributes(todoId: todoId, todoText: todoText),
          content: ActivityContent(state: state, staleDate: nil, relevanceScore: 100),
          pushType: nil
        )
        self.setFocusActivity(activity.id)
        return activity.id
      } catch {
        return nil
      }
    }

    // Live Activities need no notification permission; present so JS can call it on both platforms.
    AsyncFunction("requestNotificationPermission") { () -> Bool in true }

    AsyncFunction("updateFocusActivity") { (activityId: String, plannedEndMs: Double) in
      guard #available(iOS 16.2, *),
            let activity = Activity<FocusActivityAttributes>.activities.first(where: { $0.id == activityId })
      else { return }
      var state = activity.content.state
      state.plannedEnd = Date(timeIntervalSince1970: plannedEndMs / 1000)
      await activity.update(ActivityContent(state: state, staleDate: nil, relevanceScore: 100))
    }

    AsyncFunction("endFocusActivity") { (activityId: String) in
      guard #available(iOS 16.2, *),
            let activity = Activity<FocusActivityAttributes>.activities.first(where: { $0.id == activityId })
      else {
        self.setFocusActivity(nil)
        return
      }
      await activity.end(nil, dismissalPolicy: .immediate)
      self.setFocusActivity(nil)
    }

    // Replaces our Core Spotlight items. Tapping one opens its deep link (KaihumanAppDelegate.swift).
    Function("indexSpotlight") { (json: String) in
      guard let data = json.data(using: .utf8),
            let rows = try? JSONDecoder().decode([SpotlightRow].self, from: data)
      else { return }
      let items = rows.map { row -> CSSearchableItem in
        let attributes = CSSearchableItemAttributeSet(contentType: UTType.text)
        attributes.title = row.title
        attributes.contentDescription = row.subtitle
        return CSSearchableItem(
          uniqueIdentifier: row.id, domainIdentifier: "kaihuman.\(row.kind)", attributeSet: attributes
        )
      }
      let index = CSSearchableIndex.default()
      index.deleteSearchableItems(withDomainIdentifiers: spotlightDomains) { _ in
        index.indexSearchableItems(items)
      }
      runAppLaunchHook() // spotlight-items.json just changed: re-index the app entities
    }
  }
}
