/** Input types and the registration wrapper every tool shares. */
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import { ToolError } from '../errors.js';
import type { Workspace } from '../workspace.js';

const isRealDate = (value: string): boolean => {
  const at = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(at.getTime()) && at.toISOString().startsWith(value);
};

export const DATE = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD')
  .refine(isRealDate, 'That day does not exist');
export const TIME = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM, 24 hours');
/** One line: the formats are line-based, so a line break would start a new entry. */
export const LINE = z
  .string()
  .max(2000)
  .transform((value) => value.replace(/\s+/g, ' ').trim())
  .pipe(z.string().min(1));
export const TEXT = z.string().max(50_000);
export const TAGS = z
  .array(
    z
      .string()
      .transform((tag) => tag.trim().replace(/^#+/, '').replace(/\s+/g, '-'))
      .pipe(z.string().regex(/^[\w-]+$/, 'A tag is letters, digits, "_" and "-"')),
  )
  .max(30);
export const URL_INPUT = z.url({ protocol: /^https?$/, error: 'Enter an http(s) URL' }).max(4000);
export const ID = z.string().min(1).max(300).describe('Entry id from read_widget');
export const FILE = z
  .string()
  .max(500)
  .optional()
  .describe('Path or name from list_widgets. Leave out when there is only one of this kind.');
export const INBOX_FILE = z
  .string()
  .max(500)
  .optional()
  .describe('Path or name from list_widgets. Left out: the inbox.');
export const AMOUNT = z.number().finite();

/** `''` or null clears a field; left out keeps it. */
export const clearable = <T extends z.ZodType>(type: T) => type.nullable().optional();

/** The fields of `patch` the caller sent; null becomes `undefined`, which removes the field. */
export const patchOf = <T extends Record<string, unknown>>(
  patch: T,
): { [K in keyof T]?: Exclude<T[K], null> } =>
  Object.fromEntries(
    Object.entries(patch)
      .filter(([, value]) => value !== undefined)
      .map(([key, value]) => [key, value === null ? undefined : value]),
  ) as { [K in keyof T]?: Exclude<T[K], null> };

/** Throws when a field needed for a new entry is missing. */
export function required<T>(value: T, field: string): NonNullable<T> {
  if (value === undefined || value === null || value === '') {
    throw new ToolError(`A new entry needs "${field}".`);
  }
  return value;
}

/** `read` changes nothing, `write` adds or edits, `delete` removes something. */
type Effect = 'read' | 'write' | 'delete';

export interface ToolContext {
  server: McpServer;
  workspace: Workspace;
}

export function tool<S extends z.ZodRawShape>(
  { server }: ToolContext,
  name: string,
  effect: Effect,
  title: string,
  description: string,
  shape: S,
  run: (args: z.output<z.ZodObject<S>>) => Promise<unknown>,
): void {
  // Strict, so a misspelled field is reported instead of silently ignored.
  const inputSchema = z.strictObject(shape);
  const handler = async (args: unknown): Promise<CallToolResult> => {
    try {
      const result = await run(args as z.output<z.ZodObject<S>>);
      return { content: [{ type: 'text', text: JSON.stringify(result) }] };
    } catch (e) {
      if (e instanceof ToolError) {
        return { isError: true, content: [{ type: 'text', text: e.message }] };
      }
      // The message may quote the user's data, so only the tool and error type are logged.
      console.error(`mcp-worker: ${name} failed`, e instanceof Error ? e.name : typeof e);
      return { isError: true, content: [{ type: 'text', text: 'Something went wrong.' }] };
    }
  };
  server.registerTool(
    name,
    {
      title,
      description,
      inputSchema,
      annotations: {
        title,
        readOnlyHint: effect === 'read',
        destructiveHint: effect === 'delete',
        openWorldHint: false,
      },
    },
    handler as never,
  );
}
