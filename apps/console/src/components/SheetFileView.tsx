import { githubFileStore, Logger } from '@kaihuman/core';
import { useEffect, useState } from 'preact/hooks';
import { sheetEngine } from './sheet/engine';
import { SheetView } from './sheet/SheetView';

const logger = new Logger('SheetFileView');

/** `x.sheet.csv` -> `x.sheet.json`. */
export const sidecarPath = (csvPath: string) => csvPath.replace(/\.csv$/i, '.json');

interface Props {
  path: string;
  /** Decrypted or tile-supplied CSV. Without it the CSV is read from the file store. */
  contentOverride?: string;
  /** Saves the CSV through the caller (required for encrypted files). */
  onSaveOverride?: (csv: string) => void;
  /** Encrypted files never get a sidecar: its JSON would be plaintext in the repository. */
  encrypted: boolean;
  readOnly: boolean;
}

async function loadSidecar(path: string): Promise<string | null> {
  const side = sidecarPath(path);
  // Opening a path that is not in the tree would raise a store-wide error.
  if (!githubFileStore.tree.peek().some((t) => t.path === side)) return null;
  try {
    await githubFileStore.openFile(side);
  } catch (e) {
    logger.error('Failed to load sheet sidecar', e);
  }
  return githubFileStore.openFiles.peek()[side]?.content ?? null;
}

async function saveSidecar(path: string, json: string) {
  const side = sidecarPath(path);
  const store = githubFileStore;
  if (store.openFiles.peek()[side]) {
    store.updateFileContent(side, json);
    await store.saveFile(side);
  } else if (store.tree.peek().some((t) => t.path === side)) {
    await store.openFile(side);
    store.updateFileContent(side, json);
    await store.saveFile(side);
  } else {
    await store.createFile(side, json); // saves too
  }
}

export default function SheetFileView({
  path,
  contentOverride,
  onSaveOverride,
  encrypted,
  readOnly,
}: Props) {
  const [meta, setMeta] = useState<string | null | undefined>(encrypted ? null : undefined);

  // Read the CSV from the store only when nobody supplied it.
  useEffect(() => {
    if (contentOverride !== undefined || encrypted) return;
    void githubFileStore.openFile(path);
  }, [path, contentOverride, encrypted]);

  useEffect(() => {
    if (encrypted) return;
    let live = true;
    loadSidecar(path).then((m) => live && setMeta(m));
    return () => {
      live = false;
    };
  }, [path, encrypted]);

  const csv = contentOverride ?? githubFileStore.openFiles.value[path]?.content;
  if (csv === undefined || meta === undefined) {
    return <div className="p-4 text-xs font-mono text-[var(--los-muted)]">Loading…</div>;
  }

  // CSV first, then the sidecar; a failed sidecar must not lose the CSV.
  const save = async (newCsv: string, metaJson: string | null) => {
    try {
      if (onSaveOverride) onSaveOverride(newCsv);
      else if (!encrypted) {
        githubFileStore.updateFileContent(path, newCsv);
        await githubFileStore.saveFile(path);
      }
    } catch (e) {
      logger.error('Failed to save sheet', e);
    }
    if (encrypted || metaJson === null) return;
    try {
      await saveSidecar(path, metaJson);
    } catch (e) {
      logger.error('Failed to save sheet sidecar', e);
    }
  };

  return (
    <SheetView
      key={path}
      content={csv}
      meta={meta}
      locale={navigator.language}
      readOnly={readOnly}
      onSave={(c, m) => void save(c, m)}
      engine={sheetEngine}
    />
  );
}
