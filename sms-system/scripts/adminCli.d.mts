// Types for adminCli.mjs, so the TypeScript tests can import it.
export function usageExit(usage: string): (code: number) => never;
export function requireKeyPath(optionPath: string | null | undefined): string;
export function optsOrExit<T>(
  parsed: { opts?: T; help?: true; error?: string },
  printUsageAndExit: (code: number) => never,
): T;
export function writeRunLog(
  name: string,
  live: boolean,
  data: Record<string, unknown>,
): void;
