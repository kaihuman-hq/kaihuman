import type { ServiceStatus, StatusLevel } from '../background/service-status';
import { Chip } from '../components/atoms';

const DOT: Record<StatusLevel, string> = {
  operational: 'var(--k-ok)',
  degraded: 'var(--k-warn)',
  outage: 'var(--k-bad)',
  maintenance: 'var(--k-ring-mid)',
  unknown: 'var(--k-ring-mid)',
};

/**
 * One light per watched service; each opens that service's status page. A status page the
 * extension may not read yet asks for that permission instead.
 */
export function ServiceStatusStrip(props: {
  statuses: ServiceStatus[];
  error: string | null;
  onOpen: (url: string) => void;
  onAllow: (pattern: string) => void;
}) {
  const { statuses, error, onOpen, onAllow } = props;
  if (error) {
    return (
      <p class="text-nt-meta text-[var(--k-bad)] break-words" title={error}>
        Service status: {error}
      </p>
    );
  }
  if (statuses.length === 0) return null;
  return (
    <ul aria-label="Service status" class="flex flex-wrap items-center gap-2">
      {statuses.map((status) => (
        <li key={status.name}>
          <button
            type="button"
            onClick={() => (status.needsAccess ? onAllow(status.needsAccess) : onOpen(status.link))}
            title={`${status.description}${status.stale ? ' (last known — the latest check failed)' : ''}`}
            class="cursor-pointer border-0 bg-transparent p-0 text-inherit focus-visible:outline-2 focus-visible:outline-[var(--k-acc)] rounded-full"
          >
            <Chip>
              <span class="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  data-level={status.level}
                  class={`inline-block size-1.5 rounded-full ${status.stale ? 'opacity-50' : ''}`}
                  style={{ background: DOT[status.level] }}
                />
                {status.name}
              </span>
              <span class="sr-only">: {status.level}</span>
            </Chip>
          </button>
        </li>
      ))}
    </ul>
  );
}
