import { useState } from 'preact/hooks';

export interface Repository {
  id: string;
  name: string;
  full_name: string;
}

export interface RepositorySelectorProps {
  repositories: Repository[];
  onSelect: (repo: Repository) => void;
  isLoading?: boolean;
}

export const RepositorySelector = ({
  repositories,
  onSelect,
  isLoading,
}: RepositorySelectorProps) => {
  const [visibleCount, setVisibleCount] = useState(6);
  const visibleRepos = repositories.slice(0, visibleCount);

  return (
    <div className="h-screen w-full flex flex-col items-center justify-center bg-[var(--k-bg)] text-[var(--k-fg)] p-4 font-mono animate-in fade-in duration-500 overflow-y-auto">
      <div className="max-w-xl w-full flex flex-col items-center py-12">
        <div className="border border-[var(--k-line2)] rounded-full px-6 py-2 mb-8 bg-[var(--k-card)]">
          <span className="text-sm font-semibold text-[var(--los-accent)]">Welcome to Life OS</span>
        </div>

        <h1 className="text-4xl mb-2 font-semibold text-center">Select Repository</h1>
        <p className="text-[var(--k-mut)] mb-12 text-center text-sm max-w-lg">
          Choose a GitHub repository to mount as your file system. This will act as the root of your
          kaihuman instance.
        </p>

        {isLoading ? (
          <div className="text-[var(--los-muted)] animate-pulse">Loading repositories...</div>
        ) : (
          <div className="flex flex-col gap-4 w-full">
            {visibleRepos.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => onSelect(r)}
                className="flex flex-col items-start p-6 border border-[var(--k-line2)] bg-[var(--k-card)] hover:bg-[var(--k-pane)] hover:border-[var(--k-mut)] transition-all cursor-pointer group text-left w-full rounded-sm relative overflow-hidden"
              >
                <div className="flex justify-between w-full items-start relative z-10">
                  <span className="text-lg font-semibold group-hover:translate-x-1 transition-transform">
                    {r.name}
                  </span>
                  <span className="text-k-chip text-[var(--k-mut)] font-mono border border-[var(--k-line2)] px-1 rounded group-hover:border-[var(--k-mut)] transition-colors">
                    Repo
                  </span>
                </div>
                <span className="text-xs text-[var(--k-mut)] font-mono relative z-10 truncate w-full mt-1">
                  {r.full_name}
                </span>

                {/* Subtle Hover Effect Background */}
                <div className="absolute inset-0 bg-[var(--los-accent)] opacity-0 group-hover:opacity-5 transition-opacity z-0" />
              </button>
            ))}

            {visibleCount < repositories.length && (
              <button
                type="button"
                onClick={() => setVisibleCount((prev) => prev + 6)}
                className="mt-4 py-3 border border-dashed border-[var(--k-mut)] text-[var(--k-mut)] hover:text-[var(--los-fg)] hover:border-[var(--los-fg)] transition-colors text-xs w-full"
              >
                Load more repositories ({repositories.length - visibleCount} remaining)
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
