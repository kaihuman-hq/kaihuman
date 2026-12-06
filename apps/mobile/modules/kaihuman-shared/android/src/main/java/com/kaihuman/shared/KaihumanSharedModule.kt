package com.kaihuman.shared

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import expo.modules.interfaces.permissions.PermissionsStatus
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

// Names must match targets/android-widget/TodoGlanceWidget.kt and the plugin's receiver name.
private const val PREFS_NAME = "kaihuman_widget"
private const val GITHUB_TOKEN_KEY = "github-token"
private const val PENDING_URL_KEY = "pending-url"
// The JS bridge may only touch these keys; `name` must never reach the token entries.
private val ALLOWED_SHARED_FILES = setOf(
  "widget-todos.json",
  "pending-widget-mutations.json",
  "smart-captures.json",
  "notification-settings.json",
)
// Mirrors ANDROID_WIDGETS in plugins/with-kaihuman-widgets.ts (a test keeps them equal).
private val WIDGET_RECEIVER_CLASSES = listOf(
  ".TodoWidgetReceiver",
  ".QuickCaptureWidgetReceiver",
  ".WeeklyDoneWidgetReceiver",
  ".InboxWidgetReceiver",
  ".BoardColumnWidgetReceiver",
  ".MilestoneWidgetReceiver",
  ".IdeaPipelineWidgetReceiver",
  ".KnowledgeCardWidgetReceiver",
)

private const val POST_NOTIFICATIONS = "android.permission.POST_NOTIFICATIONS"
private const val FOCUS_ACTION_PREFIX = "com.kaihuman.app.focus."

class KaihumanSharedModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private val prefs
    get() = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

  override fun definition() = ModuleDefinition {
    Name("KaihumanShared")

    Function("readSharedFile") { name: String ->
      requireAllowedFile(name)
      prefs.getString(name, null)
    }

    Function("writeSharedFile") { name: String, content: String ->
      requireAllowedFile(name)
      prefs.edit().putString(name, content).apply()
    }

    // The receiver lives in the app module, so it is addressed by name instead of by class.
    Function("reloadWidgets") {
      val manager = AppWidgetManager.getInstance(context)
      for (receiver in WIDGET_RECEIVER_CLASSES) {
        val component = ComponentName(context.packageName, context.packageName + receiver)
        val ids = manager.getAppWidgetIds(component)
        if (ids.isNotEmpty()) {
          val intent = Intent(AppWidgetManager.ACTION_APPWIDGET_UPDATE)
            .setComponent(component)
            .putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids)
          context.sendBroadcast(intent)
        }
      }
    }

    // Focus session = ongoing notification owned by FocusActionReceiver (app module), addressed by name.
    Function("startFocusActivity") { todoId: String, todoText: String, minutes: Int ->
      if (!canPostNotifications()) return@Function null
      sendFocus("START") {
        putExtra("todoId", todoId)
        putExtra("todoText", todoText)
        putExtra("minutes", minutes)
      }
      todoId
    }

    // Android 13+ needs a runtime grant or the focus notification is silently dropped. Asked in
    // context (first "Start focus"); resolves false when denied, including "don't ask again".
    AsyncFunction("requestNotificationPermission") { promise: Promise ->
      if (canPostNotifications()) {
        promise.resolve(true)
        return@AsyncFunction
      }
      val permissions = appContext.permissions
      if (permissions == null) {
        promise.resolve(false)
        return@AsyncFunction
      }
      permissions.askForPermissions({ result ->
        promise.resolve(result[POST_NOTIFICATIONS]?.status == PermissionsStatus.GRANTED)
      }, POST_NOTIFICATIONS)
    }

    Function("updateFocusActivity") { id: String, plannedEndMs: Double ->
      sendFocus("UPDATE") {
        putExtra("todoId", id)
        putExtra("endMs", plannedEndMs.toLong())
      }
    }

    Function("endFocusActivity") { id: String ->
      sendFocus("END") { putExtra("todoId", id) }
    }

    Function("setSharedToken") { token: String? ->
      val editor = prefs.edit()
      // Older builds stored the token in plaintext; never keep that copy.
      editor.remove(GITHUB_TOKEN_KEY)
      val sealed = if (token != null) WidgetTokenVault.encrypt(token) else null
      if (sealed != null) editor.putString(WidgetTokenVault.STORED_KEY, sealed) else editor.remove(WidgetTokenVault.STORED_KEY)
      editor.apply()
    }

    Function("consumePendingUrl") {
      val url = prefs.getString(PENDING_URL_KEY, null)
      if (url != null) prefs.edit().remove(PENDING_URL_KEY).apply()
      url
    }
  }

  private fun requireAllowedFile(name: String) {
    require(name in ALLOWED_SHARED_FILES) { "Unknown shared file: $name" }
  }

  private fun canPostNotifications(): Boolean =
    Build.VERSION.SDK_INT < 33 ||
      context.checkSelfPermission(POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED

  private fun sendFocus(action: String, extras: Intent.() -> Unit) {
    val intent = Intent(FOCUS_ACTION_PREFIX + action)
      .setComponent(ComponentName(context.packageName, context.packageName + ".FocusActionReceiver"))
    intent.extras()
    context.sendBroadcast(intent)
  }
}

/**
 * AES-GCM wrapper for the GitHub token the widgets read. The key lives in the Android Keystore and
 * never leaves it; only `iv:ciphertext` (Base64) goes into SharedPreferences. There is no
 * plaintext fallback: when the Keystore fails, the token is dropped and the widget stays signed out.
 * The app module (targets/android-widget/TodoCommit.kt) carries a copy; a test keeps them in step.
 */
object WidgetTokenVault {
  private const val KEYSTORE = "AndroidKeyStore"
  private const val ALIAS = "kaihuman_widget_token"
  private const val TRANSFORMATION = "AES/GCM/NoPadding"
  const val STORED_KEY = "github-token-enc"

  private fun key(): SecretKey {
    val store = KeyStore.getInstance(KEYSTORE).apply { load(null) }
    (store.getKey(ALIAS, null) as? SecretKey)?.let { return it }
    val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, KEYSTORE)
    generator.init(
      KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
        .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
        .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
        .setKeySize(256)
        .build(),
    )
    return generator.generateKey()
  }

  fun encrypt(plain: String): String? = try {
    val cipher = Cipher.getInstance(TRANSFORMATION)
    cipher.init(Cipher.ENCRYPT_MODE, key())
    val sealed = cipher.doFinal(plain.toByteArray(Charsets.UTF_8))
    Base64.encodeToString(cipher.iv, Base64.NO_WRAP) + ":" + Base64.encodeToString(sealed, Base64.NO_WRAP)
  } catch (e: Exception) {
    null
  }

  fun decrypt(stored: String): String? = try {
    val parts = stored.split(":")
    if (parts.size != 2) {
      null
    } else {
      val cipher = Cipher.getInstance(TRANSFORMATION)
      cipher.init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128, Base64.decode(parts[0], Base64.NO_WRAP)))
      String(cipher.doFinal(Base64.decode(parts[1], Base64.NO_WRAP)), Charsets.UTF_8)
    }
  } catch (e: Exception) {
    null
  }
}
