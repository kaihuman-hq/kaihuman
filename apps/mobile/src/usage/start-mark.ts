// Imported first by the app entry (index.ts) and nothing else, so this is as close to JS start as
// the app gets. Imports nothing: it must not pull in core stores before storage is installed.
export const clock = (): number => globalThis.performance?.now?.() ?? Date.now();

export const jsStartedAt = clock();
