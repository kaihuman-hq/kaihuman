import { getCoreStorage } from '@kaihuman/core';
import { parseRecentProjects, rememberProject } from '@kaihuman/formats';

const KEY = 'kh_mobile_recent_projects';

/** Todo files used by quick capture, most recent first; the first is the next default. */
export function loadRecentProjects(): string[] {
  try {
    return parseRecentProjects(getCoreStorage().getItem(KEY));
  } catch {
    return [];
  }
}

export function rememberRecentProject(path: string): void {
  try {
    getCoreStorage().setItem(KEY, JSON.stringify(rememberProject(loadRecentProjects(), path)));
  } catch {
    // A preference is not worth failing a save over.
  }
}
