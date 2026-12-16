import { AtomButton, Card, Kbd, PageHeader, Row, Segmented, StatusBar } from '@kaihuman/ui';
import { ExternalLink, Share2 } from 'lucide-preact';
import { useState } from 'preact/hooks';
import { route } from 'preact-router';

// ─── Quick-route registry ─────────────────────────────────────────────────────
// Add new quick routes here. The shortcuts page and Android manifest shortcuts
// should be kept in sync.

export interface QuickRoute {
  name: string;
  path: string;
  /** Suggested home-screen bookmark name for iOS */
  suggestedName: string;
  description: string;
}

export const QUICK_ROUTES: QuickRoute[] = [
  {
    name: 'Quick Todo',
    path: '/quick-todo',
    suggestedName: 'KH Inbox',
    description: 'Capture a task directly to your inbox',
  },
  {
    name: 'Quick Note',
    path: '/quick-note',
    suggestedName: 'KH Note',
    description: 'Capture a quick thought to your notes',
  },
  {
    name: 'Quick Knowledge',
    path: '/quick-knowledge',
    suggestedName: 'KH Learn',
    description: 'Capture something you learned to your knowledge base inbox',
  },
  {
    name: 'Quick Log',
    path: '/quick-log',
    suggestedName: 'KH Log',
    description: 'Capture a timestamped action log entry to your inbox',
  },
  {
    name: 'Quick Idea',
    path: '/quick-idea',
    suggestedName: 'KH Idea',
    description: 'Capture a product idea, or paste a kh-idea hand-off from a chat',
  },
  {
    name: 'New File',
    path: '/new',
    suggestedName: 'KH New',
    description: 'Open a blank editor and create a new file',
  },
  {
    name: 'Knowledge Base',
    path: '/knowledge',
    suggestedName: 'KH Knowledge',
    description: 'Pin, browse, and query your AI knowledge base',
  },
  {
    name: 'Ideas',
    path: '/ideas',
    suggestedName: 'KH Ideas',
    description: 'Overview of your ideas by status and recent activity',
  },
];

// ─── Platform detection ───────────────────────────────────────────────────────

type Platform = 'ios' | 'android' | 'desktop';

function detectPlatform(): Platform {
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua)) return 'ios';
  if (/Android/.test(ua)) return 'android';
  return 'desktop';
}

const PLATFORM_LABELS: Record<Platform, string> = {
  ios: 'iOS',
  android: 'Android',
  desktop: 'Desktop',
};

// ─── Step components ──────────────────────────────────────────────────────────

const Step = ({ n, children }: { n: number; children: preact.ComponentChildren }) => (
  <div class="flex gap-3 items-start">
    <span class="flex size-5 shrink-0 items-center justify-center rounded-full bg-[var(--k-pane)] text-k-meta text-[var(--k-fg2)]">
      {n}
    </span>
    <span class="text-k-body text-[var(--k-fg)]">{children}</span>
  </div>
);

const Code = ({ children }: { children: string }) => <Kbd>{children}</Kbd>;

// ─── Per-platform instruction blocks ─────────────────────────────────────────

const IosInstructions = ({ r }: { r: QuickRoute }) => {
  const fullUrl = `${window.location.origin}${r.path}`;
  return (
    <div class="flex flex-col gap-2.5 pt-3 border-t border-[var(--k-line2)]">
      <Step n={1}>
        Open Safari on your iPhone and navigate to{' '}
        <a
          href={fullUrl}
          class="text-[var(--k-acc-text)] underline underline-offset-2"
          target="_blank"
          rel="noreferrer"
        >
          {fullUrl}
        </a>
      </Step>
      <Step n={2}>
        Tap the <Share2 size={11} class="inline mb-0.5" /> Share button at the bottom of Safari
      </Step>
      <Step n={3}>
        Scroll down and tap <Code>Add to Home Screen</Code>
      </Step>
      <Step n={4}>
        Set the name to <Code>{r.suggestedName}</Code> — this is what appears below the icon
      </Step>
      <Step n={5}>Tap Add. Done.</Step>
      <p class="pl-8 text-k-meta text-[var(--k-mut)]">
        All shortcuts share the same app icon (iOS limitation). The name is what differentiates them
        — make sure to set it in step 4.
      </p>
    </div>
  );
};

const AndroidInstructions = ({ r }: { r: QuickRoute }) => {
  const fullUrl = `${window.location.origin}${r.path}`;
  return (
    <div class="flex flex-col gap-2.5 pt-3 border-t border-[var(--k-line2)]">
      <div class="mb-1 text-k-row text-[var(--k-fg)]">
        Option A — long-press the installed app icon
      </div>
      <Step n={1}>
        Find the <Code>kh</Code> icon on your home screen and long-press it
      </Step>
      <Step n={2}>
        A context menu appears — tap <Code>{r.name}</Code>
      </Step>
      <p class="pl-8 text-k-meta text-[var(--k-mut)]">
        This only works if you have already installed the app. The shortcuts are built into the
        installed app — no extra icon needed.
      </p>
      <div class="mt-2 mb-1 text-k-row text-[var(--k-fg)]">
        Option B — separate home screen icon
      </div>
      <Step n={1}>
        Open Chrome and navigate to{' '}
        <a
          href={fullUrl}
          class="text-[var(--k-acc-text)] underline underline-offset-2"
          target="_blank"
          rel="noreferrer"
        >
          {fullUrl}
        </a>
      </Step>
      <Step n={2}>
        Tap the ⋮ menu → <Code>Add to Home screen</Code>
      </Step>
      <Step n={3}>
        Name it <Code>{r.suggestedName}</Code> and confirm
      </Step>
    </div>
  );
};

const DesktopInstructions = ({ r }: { r: QuickRoute }) => {
  const fullUrl = `${window.location.origin}${r.path}`;
  return (
    <div class="flex flex-col gap-2.5 pt-3 border-t border-[var(--k-line2)]">
      <Step n={1}>
        Bookmark{' '}
        <a
          href={fullUrl}
          class="text-[var(--k-acc-text)] underline underline-offset-2"
          target="_blank"
          rel="noreferrer"
        >
          {fullUrl}
        </a>{' '}
        in your browser
      </Step>
      <Step n={2}>Or pin it to your browser toolbar for one-click access</Step>
    </div>
  );
};

// ─── Route card ───────────────────────────────────────────────────────────────

const RouteCard = ({ r, platform }: { r: QuickRoute; platform: Platform }) => {
  const [expanded, setExpanded] = useState(false);

  return (
    <li class="flex flex-col">
      <Row
        title={r.name}
        body={r.description}
        meta={
          <a
            href={r.path}
            onClick={(e) => {
              e.preventDefault();
              route(r.path);
            }}
            class="inline-flex items-center gap-1 hover:text-[var(--k-fg)]"
          >
            {r.path}
            <ExternalLink size={11} />
          </a>
        }
        right={
          <AtomButton size="sm" aria-expanded={expanded} onClick={() => setExpanded((v) => !v)}>
            {expanded ? 'Hide' : 'How to add'}
          </AtomButton>
        }
      />
      {expanded && (
        <div class="px-4 pb-3">
          {platform === 'ios' && <IosInstructions r={r} />}
          {platform === 'android' && <AndroidInstructions r={r} />}
          {platform === 'desktop' && <DesktopInstructions r={r} />}
        </div>
      )}
    </li>
  );
};

// ─── Page ─────────────────────────────────────────────────────────────────────

export const ShortcutsPage = () => {
  const detected = detectPlatform();
  const [platform, setPlatform] = useState<Platform>(detected);

  return (
    <>
      <div class="flex h-full w-full flex-col text-[var(--k-fg)]">
        <div class="flex-1 overflow-y-auto px-4 pt-4 pb-6 md:px-6 md:pt-6 min-[1280px]:px-10 min-[1280px]:pt-10">
          <div class="flex max-w-[720px] flex-col gap-6">
            <PageHeader title="Shortcuts" eyebrow="Quick capture" />
            <p class="-mt-2 text-k-body text-[var(--k-fg2)]">
              Add quick-capture shortcuts to your home screen for instant access, no need to open
              the full app first.
            </p>

            <div class="flex flex-col gap-2">
              <div class="flex flex-wrap items-center gap-3">
                <Segmented
                  label="Platform"
                  value={platform}
                  onChange={setPlatform}
                  options={(['ios', 'android', 'desktop'] as Platform[]).map((p) => ({
                    value: p,
                    label: p === detected ? `${PLATFORM_LABELS[p]} (detected)` : PLATFORM_LABELS[p],
                  }))}
                />
                {detected !== platform && (
                  <button
                    type="button"
                    onClick={() => setPlatform(detected)}
                    class="text-k-meta text-[var(--k-acc-text)] hover:underline"
                  >
                    Reset to detected
                  </button>
                )}
              </div>
              {platform === 'android' && (
                <p class="text-k-meta text-[var(--k-mut)]">
                  On Android, long-press the installed <span class="text-[var(--k-fg)]">kh</span>{' '}
                  icon to access all shortcuts directly, no separate icons needed.
                </p>
              )}
            </div>

            <Card as="section">
              <h2 class="mb-2 text-k-headline text-[var(--k-fg)]">Available shortcuts</h2>
              <ul class="flex flex-col">
                {QUICK_ROUTES.map((r) => (
                  <RouteCard key={r.path} r={r} platform={platform} />
                ))}
              </ul>
            </Card>

            {platform === 'ios' && (
              <Card as="section" class="gap-1.5">
                <h2 class="text-k-row text-[var(--k-fg)]">About icons on iOS</h2>
                <p class="text-k-body text-[var(--k-fg2)]">
                  iOS uses the same app icon for all bookmarks from the same site, an iOS
                  limitation. The <span class="text-[var(--k-fg)]">name</span> below the icon is
                  what differentiates your shortcuts, so set the suggested name when adding each
                  one.
                </p>
              </Card>
            )}
          </div>
        </div>
      </div>

      <StatusBar
        mode="SHORTCUTS"
        onDashboardClick={() => route('/')}
        onFilesClick={() => route('/')}
        onBoardClick={() => route('/stream')}
      />
    </>
  );
};
