/** Finds, reads and edits widget files in the connected repository. */
import { appFolderFor } from '@kaihuman/core/src/models/dashboard-config.js';
import type { Clock } from './clock.js';
import { ToolError } from './errors.js';
import type { RepoFiles, TreeFile } from './github.js';
import { assertReadable, KINDS, type Kind, kindOf, kindSpec, widgetName } from './kinds.js';

export interface Saved {
  file: string;
  /** Null when the file already said what was asked. */
  commit: string | null;
}

/** Captures without a file go to the inbox, which is created on first use, as in the apps. */
const INBOX_KINDS: ReadonlySet<Kind> = new Set(['todos', 'action_log']);

export class Workspace {
  private listing: Promise<{ files: TreeFile[]; truncated: boolean }> | undefined;

  constructor(
    readonly files: RepoFiles,
    readonly clock: Clock,
  ) {}

  tree() {
    this.listing ??= this.files.tree();
    return this.listing;
  }

  async paths(): Promise<string[]> {
    return (await this.tree()).files.map((f) => f.path);
  }

  /** The file a tool call means: a path, a widget's name, or the only one of its kind. */
  async resolve(kind: Kind, file?: string): Promise<string> {
    const wanted = file?.trim().replace(/^\/+/, '');
    if (wanted && kindOf(wanted) === kind) return wanted;
    const paths = await this.paths();
    const { suffix } = KINDS[kind];
    if (!wanted && INBOX_KINDS.has(kind)) return `${appFolderFor(paths)}/inbox${suffix}`;
    const all = paths.filter((p) => kindOf(p) === kind);
    const matches = wanted
      ? all.filter((p) => widgetName(p, kind).toLowerCase() === wanted.toLowerCase())
      : all;
    if (matches.length === 1) return matches[0] as string;
    if (all.length === 0) {
      throw new ToolError(`There is no ${kind} widget yet. Make one with create_widget.`);
    }
    const choices = (matches.length > 1 ? matches : all).slice(0, 30).join(', ');
    throw new ToolError(
      wanted && matches.length === 0
        ? `No ${kind} widget is called “${wanted}”. There is: ${choices}`
        : `Say which file you mean with "file": ${choices}`,
    );
  }

  async read(path: string, kind: Kind): Promise<string> {
    const file = await this.files.read(path);
    if (!file) throw new ToolError(`${path} does not exist. See list_widgets.`);
    assertReadable(path, kind, file.content);
    return file.content;
  }

  /**
   * Applies `change` to the widget's file as one commit. `change` may run again on newer text when
   * another device saved in between, so it must take everything from its argument.
   */
  async edit(
    kind: Kind,
    file: string | undefined,
    what: string,
    change: (content: string) => string,
  ): Promise<Saved> {
    const path = await this.resolve(kind, file);
    // A plain copy next to an encrypted inbox would leak what the user chose to encrypt.
    if (this.isInbox(path, kind) && (await this.paths()).includes(`${path}.enc`)) {
      throw new ToolError(`${path} is encrypted, so only the kaihuman app can change it.`);
    }
    const { commit } = await this.files.update(
      path,
      `kaihuman: ${what} (${widgetName(path, kind)})`,
      (current) => {
        if (current === null && !this.isInbox(path, kind)) {
          throw new ToolError(`${path} does not exist. Make it with create_widget.`);
        }
        const content = current ?? kindSpec(kind).starter;
        assertReadable(path, kind, content);
        try {
          return change(content);
        } catch (e) {
          // The shared format helpers throw plain errors written for the user.
          throw e instanceof ToolError ? e : new ToolError((e as Error).message);
        }
      },
    );
    return { file: path, commit };
  }

  private isInbox(path: string, kind: Kind): boolean {
    return INBOX_KINDS.has(kind) && /^\.(kh|lifeos)\/inbox\./.test(path);
  }
}
