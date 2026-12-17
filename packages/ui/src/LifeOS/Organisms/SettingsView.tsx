import type { PushSetupResult } from '@kaihuman/core';
import { isPushEnabled } from '@kaihuman/core';
import {
  ArrowDown,
  ArrowUp,
  Bell,
  BellOff,
  Check,
  Copy,
  Edit2,
  Plus,
  Trash2,
  X,
} from 'lucide-preact';
import { useEffect, useState } from 'preact/hooks';
import { Button, IconButton } from '../Atoms/Button';
import { Card } from '../Atoms/Card';
import { Field } from '../Atoms/Field';
import { PageHeader, SectionHead } from '../Atoms/PageHeader';
import { Row } from '../Atoms/Row';
import { Segmented } from '../Atoms/Segmented';
import { DEFAULT_NAVBAR, NAVBAR_ITEMS, type NavbarItemDef } from '../navbar-items';
import { choiceOf, storedOf, type ThemeChoice } from '../theme';
import type { DashboardConfig, DashboardWorkspace, NavItemId } from '../types';

const THEME_CHOICES: { value: ThemeChoice; label: string }[] = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'System' },
];

interface SettingsViewProps {
  config: DashboardConfig;
  onConfigChange: (newConfig: DashboardConfig) => void;
  onClose: () => void;
  /** Called when the user clicks "Enable notifications". Resolves with setup result, rejects with Error. */
  onSetupNotifications?: () => Promise<PushSetupResult>;
  /** Build info, shown at the foot of the dialog. */
  version?: { version: string; buildTime: string; gitHash?: string };
}

export const SettingsView = ({
  config,
  onConfigChange,
  onClose,
  onSetupNotifications,
  version,
}: SettingsViewProps) => {
  const [newDashboardName, setNewDashboardName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [error, setError] = useState<string | null>(null);

  // Notifications state
  const [pushEnabled, setPushEnabled] = useState(false);
  const [notifStatus, setNotifStatus] = useState<'idle' | 'loading' | 'done' | 'error'>('idle');
  const [notifError, setNotifError] = useState<string | null>(null);
  const [setupResult, setSetupResult] = useState<PushSetupResult | null>(null);
  const [yamlCopied, setYamlCopied] = useState(false);

  useEffect(() => {
    isPushEnabled().then(setPushEnabled);
  }, []);

  const handleEnableNotifications = async () => {
    if (!onSetupNotifications) return;
    setNotifStatus('loading');
    setNotifError(null);
    try {
      const result = await onSetupNotifications();
      setSetupResult(result);
      setPushEnabled(true);
      setNotifStatus('done');
    } catch (e: unknown) {
      setNotifStatus('error');
      setNotifError(e instanceof Error ? e.message : 'Setup failed. Please try again.');
    }
  };

  const handleAddWorkspace = () => {
    if (!newDashboardName.trim()) return;

    const newId = `d${Date.now()}`; // Simple ID generation
    const newWorkspace: DashboardWorkspace = {
      id: newId,
      name: newDashboardName.trim(),
    };

    onConfigChange({
      ...config,
      dashboards: [...config.dashboards, newWorkspace],
    });
    setNewDashboardName('');
  };

  const handleDeleteWorkspace = (id: string) => {
    if (config.dashboards.length <= 1) {
      setError('Cannot delete the last dashboard.');
      return;
    }
    if (
      !confirm(
        'Are you sure you want to delete this dashboard? Entries associated with it will be hidden.',
      )
    )
      return;

    onConfigChange({
      ...config,
      dashboards: config.dashboards.filter((d) => d.id !== id),
    });
  };

  const startEdit = (ws: DashboardWorkspace) => {
    setEditingId(ws.id);
    setEditName(ws.name);
  };

  const saveEdit = () => {
    if (!editingId || !editName.trim()) return;

    onConfigChange({
      ...config,
      dashboards: config.dashboards.map((d) =>
        d.id === editingId ? { ...d, name: editName.trim() } : d,
      ),
    });
    setEditingId(null);
    setEditName('');
  };

  const moveWorkspace = (index: number, direction: 'up' | 'down') => {
    const newDashboards = [...config.dashboards];
    if (direction === 'up') {
      if (index === 0) return;
      const item = newDashboards[index] as DashboardWorkspace;
      newDashboards.splice(index, 1);
      newDashboards.splice(index - 1, 0, item);
    } else {
      if (index === newDashboards.length - 1) return;
      const item = newDashboards[index] as DashboardWorkspace;
      newDashboards.splice(index, 1);
      newDashboards.splice(index + 1, 0, item);
    }
    onConfigChange({
      ...config,
      dashboards: newDashboards,
    });
  };

  // --- Bottom navbar configuration ---
  const navbar = config.navbar ?? DEFAULT_NAVBAR;
  const enabledNavItems = navbar
    .map((id) => NAVBAR_ITEMS.find((item) => item.id === id))
    .filter((item): item is NavbarItemDef => item !== undefined);
  const availableNavItems = NAVBAR_ITEMS.filter((item) => !navbar.includes(item.id));

  const toggleNavItem = (id: NavItemId) => {
    onConfigChange({
      ...config,
      navbar: navbar.includes(id) ? navbar.filter((n) => n !== id) : [...navbar, id],
    });
  };

  const moveNavItem = (index: number, direction: 'up' | 'down') => {
    const next = [...navbar];
    const target = direction === 'up' ? index - 1 : index + 1;
    if (target < 0 || target >= next.length) return;
    const item = next[index] as NavItemId;
    next.splice(index, 1);
    next.splice(target, 0, item);
    onConfigChange({ ...config, navbar: next });
  };

  return (
    <div className="fixed inset-0 z-[2000] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 animate-in fade-in zoom-in-95 duration-200">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Settings"
        className="flex max-h-[85vh] w-full max-w-[720px] flex-col overflow-y-auto rounded-[24px] border border-[var(--k-edge)] bg-[var(--k-bg)] p-6 shadow-[var(--k-lift-2)]"
      >
        <PageHeader
          title="Settings"
          actions={
            <IconButton label="Close settings" onClick={onClose}>
              <X size={20} />
            </IconButton>
          }
        />

        <div className="flex flex-col gap-4">
          <Card as="section">
            <SectionHead title="Appearance" />
            <div className="flex items-center justify-between gap-4 px-1">
              <div className="min-w-0">
                <div className="text-k-row text-[var(--k-fg)]">Theme</div>
                <div className="text-k-meta text-[var(--k-mut)]">Or follow the system.</div>
              </div>
              <Segmented
                label="Theme"
                options={THEME_CHOICES}
                value={choiceOf(config.theme)}
                onChange={(choice) => onConfigChange({ ...config, theme: storedOf(choice) })}
              />
            </div>
          </Card>

          <Card as="section">
            <SectionHead title="Dashboards" />
            <div className="flex flex-col">
              {config.dashboards.map((ws, index) =>
                editingId === ws.id ? (
                  <div key={ws.id} className="flex items-center gap-2 px-4 py-2">
                    <Field
                      aria-label="Dashboard name"
                      value={editName}
                      onInput={(e) => setEditName(e.currentTarget.value)}
                    />
                    <IconButton label="Save name" size={32} onClick={saveEdit}>
                      <Check size={16} />
                    </IconButton>
                    <IconButton label="Cancel rename" size={32} onClick={() => setEditingId(null)}>
                      <X size={16} />
                    </IconButton>
                  </div>
                ) : (
                  <Row
                    key={ws.id}
                    title={ws.name}
                    right={
                      <>
                        <IconButton
                          label="Move up"
                          size={28}
                          disabled={index === 0}
                          onClick={() => moveWorkspace(index, 'up')}
                        >
                          <ArrowUp size={14} />
                        </IconButton>
                        <IconButton
                          label="Move down"
                          size={28}
                          disabled={index === config.dashboards.length - 1}
                          onClick={() => moveWorkspace(index, 'down')}
                        >
                          <ArrowDown size={14} />
                        </IconButton>
                        <IconButton label="Rename" size={28} onClick={() => startEdit(ws)}>
                          <Edit2 size={14} />
                        </IconButton>
                        <IconButton
                          label="Delete"
                          size={28}
                          onClick={() => handleDeleteWorkspace(ws.id)}
                        >
                          <Trash2 size={14} />
                        </IconButton>
                      </>
                    }
                  />
                ),
              )}
            </div>

            <div className="mt-3 flex items-center gap-2 border-t border-[var(--k-line2)] pt-4">
              <Field
                aria-label="New dashboard name"
                placeholder="New dashboard name"
                value={newDashboardName}
                onInput={(e) => setNewDashboardName(e.currentTarget.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleAddWorkspace()}
              />
              <Button kind="secondary" onClick={handleAddWorkspace}>
                <Plus size={16} /> Add
              </Button>
            </div>

            {error && <p className="mt-2 text-k-meta text-[var(--k-bad)]">{error}</p>}
          </Card>

          <Card as="section">
            <SectionHead title="Bottom navbar" />
            <p className="mb-3 text-k-meta text-[var(--k-mut)]">
              Choose which items appear in the desktop bottom navbar and use the arrows to reorder
              them.
            </p>

            <div className="flex flex-col">
              {enabledNavItems.map((item, index) => {
                const Icon = item.icon;
                return (
                  <Row
                    key={item.id}
                    title={
                      <span className="flex items-center gap-3">
                        <Icon size={14} className="text-[var(--k-fg2)]" />
                        {item.label}
                      </span>
                    }
                    right={
                      <>
                        <IconButton
                          label={`Move ${item.label} up`}
                          size={28}
                          disabled={index === 0}
                          onClick={() => moveNavItem(index, 'up')}
                        >
                          <ArrowUp size={14} />
                        </IconButton>
                        <IconButton
                          label={`Move ${item.label} down`}
                          size={28}
                          disabled={index === enabledNavItems.length - 1}
                          onClick={() => moveNavItem(index, 'down')}
                        >
                          <ArrowDown size={14} />
                        </IconButton>
                        <IconButton
                          label={`Remove ${item.label} from navbar`}
                          size={28}
                          onClick={() => toggleNavItem(item.id)}
                        >
                          <X size={14} />
                        </IconButton>
                      </>
                    }
                  />
                );
              })}
              {enabledNavItems.length === 0 && (
                <p className="px-4 py-3 text-k-meta text-[var(--k-mut)]">
                  No items selected. The navbar will be empty.
                </p>
              )}
            </div>

            {availableNavItems.length > 0 && (
              <div className="mt-3 flex flex-col border-t border-[var(--k-line2)] pt-3">
                <p className="px-4 pb-1 text-k-meta text-[var(--k-mut)]">Available</p>
                {availableNavItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <Row
                      key={item.id}
                      title={
                        <span className="flex items-center gap-3 text-[var(--k-fg2)]">
                          <Icon size={14} />
                          {item.label}
                        </span>
                      }
                      right={
                        <Button
                          kind="secondary"
                          size="sm"
                          title="Add to navbar"
                          onClick={() => toggleNavItem(item.id)}
                        >
                          <Plus size={12} /> Add
                        </Button>
                      }
                    />
                  );
                })}
              </div>
            )}
          </Card>

          {onSetupNotifications && (
            <Card as="section">
              <SectionHead title="Notifications" />
              <div className="flex items-start justify-between gap-4 px-1">
                <div className="flex min-w-0 flex-col gap-1">
                  <div className="flex items-center gap-2 text-k-row text-[var(--k-fg)]">
                    {pushEnabled ? (
                      <Bell size={14} className="text-[var(--k-ok)]" />
                    ) : (
                      <BellOff size={14} className="text-[var(--k-mut)]" />
                    )}
                    {pushEnabled ? 'Enabled on this device' : 'Not enabled on this device'}
                  </div>
                  <p className="text-k-meta text-[var(--k-mut)]">
                    {pushEnabled
                      ? 'You will receive notifications for overdue todo milestones via a GitHub Action in your repo.'
                      : 'Get notified about overdue todo milestones. A GitHub Action workflow and secret will be created in your repo automatically.'}
                  </p>
                  {notifError && <p className="text-k-meta text-[var(--k-bad)]">{notifError}</p>}
                  {notifStatus === 'done' && setupResult?.workflowCreated && (
                    <p className="text-k-meta text-[var(--k-ok)]">
                      Notifications enabled. The workflow runs at 07:00, 12:00 and 17:00 UTC.
                    </p>
                  )}
                  {notifStatus === 'done' && setupResult && !setupResult.workflowCreated && (
                    <div className="mt-2 space-y-2">
                      <p className="text-k-meta text-[var(--k-warn)]">
                        Device registered. The GitHub token lacks the <code>workflow</code> scope,
                        so the Actions workflow could not be created automatically. Add it manually:
                      </p>
                      <p className="text-k-meta text-[var(--k-mut)]">
                        Path: <code>{setupResult.workflowPath}</code>
                      </p>
                      <div className="relative">
                        <pre className="max-h-40 overflow-x-auto rounded-xl border border-[var(--k-line2)] bg-[var(--k-paper2)] p-3 font-mono text-k-meta leading-relaxed text-[var(--k-fg)]">
                          {setupResult.workflowYaml}
                        </pre>
                        <Button
                          kind="secondary"
                          size="sm"
                          class="absolute top-1.5 right-1.5"
                          onClick={async () => {
                            await navigator.clipboard.writeText(setupResult.workflowYaml);
                            setYamlCopied(true);
                            setTimeout(() => setYamlCopied(false), 2000);
                          }}
                        >
                          {yamlCopied ? <Check size={12} /> : <Copy size={12} />}
                          {yamlCopied ? 'Copied' : 'Copy'}
                        </Button>
                      </div>
                    </div>
                  )}
                </div>

                <Button
                  kind="secondary"
                  onClick={handleEnableNotifications}
                  disabled={notifStatus === 'loading'}
                >
                  <Bell size={14} />
                  {notifStatus === 'loading' ? 'Setting up…' : pushEnabled ? 'Re-enable' : 'Enable'}
                </Button>
              </div>
            </Card>
          )}

          {version && (
            <p className="text-k-meta text-[var(--k-mut)]">
              Version {version.version}
              {version.gitHash ? ` (${version.gitHash})` : ''}
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
