import { PageHeader, StatusBar } from '@kaihuman/ui';
import type { ComponentChildren } from 'preact';
import { route } from 'preact-router';
import { enableErrorMessage } from '../../lib/business/enable-form';
import { PublicRepoError } from '../../lib/business/errors';
import { businessNotice } from '../../lib/business/notice';
import type { BusinessState } from '../../lib/business/use-business-repo';
import { BusinessNav, type BusinessSection } from './BusinessNav';
import { EnableCallout } from './EnableCallout';

const note = 'py-6 text-k-body text-[var(--k-mut)]';

/** Page frame and the non-ready states shared by the business pages. */
export function PageShell(props: {
  state: BusinessState;
  title: string;
  /** Show the business section nav with this section current. */
  section?: BusinessSection;
  children: (state: Extract<BusinessState, { status: 'ready' }>) => ComponentChildren;
}) {
  const { state } = props;
  return (
    <>
      <div class="h-[calc(100vh-2rem)] overflow-y-auto px-6 py-8 pb-24 text-[var(--k-fg)]">
        <div class="max-w-[1280px] mx-auto space-y-6">
          <PageHeader title={props.title} />
          {props.section && state.status === 'ready' && <BusinessNav current={props.section} />}
          {businessNotice.value && (
            <output class="flex flex-wrap items-start gap-2 rounded-[20px] border border-[var(--k-line2)] bg-[var(--k-card)] px-4 py-2 text-k-meta">
              <p class="min-w-0 flex-1 break-words">{businessNotice.value.text}</p>
              <button
                type="button"
                class="text-[var(--k-acc-text)] hover:underline"
                onClick={() => {
                  businessNotice.value = null;
                }}
              >
                Dismiss
              </button>
            </output>
          )}
          {state.status === 'no-repo' && <p class={note}>Select a repository</p>}
          {state.status === 'loading' && (
            <p class={`${note} animate-pulse`}>Loading business data...</p>
          )}
          {state.status === 'disabled' && <EnableCallout />}
          {state.status === 'error' && (
            <p role="alert" class="text-k-meta text-[var(--k-warn)]">
              {state.message}
            </p>
          )}
          {state.status === 'ready' && state.repo.private !== true && (
            <p role="alert" class="text-k-meta text-[var(--k-warn)]">
              {enableErrorMessage(new PublicRepoError(state.repo.full_name))}
            </p>
          )}
          {state.status === 'ready' && props.children(state)}
        </div>
      </div>
      <StatusBar
        mode="BUSINESS"
        onDashboardClick={() => route('/')}
        onFilesClick={() => route('/')}
        onBoardClick={() => route('/stream')}
        onWikiClick={() => route('/wiki')}
      />
    </>
  );
}
