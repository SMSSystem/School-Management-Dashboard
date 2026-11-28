// Types for contributionChecksLogic.mjs, for the tests.

export type PrCommit = {
  sha: string;
  message: string;
  verified: boolean;
  authorLogin?: string | null;
  authorName?: string | null;
  authorType?: string | null;
};

export type CommitFailure = {
  sha: string;
  subject: string;
  problems: string[];
};

export const COMMIT_TYPES: string[];
export const PR_KINDS: string[];
export const SUBJECT_MAX: number;

export function cleanMessage(message: string): string;
export function checkMessage(message: string): string[];
export function messageExample(): string;
export function hasSignOff(message: string): boolean;
export function isBot(
  commit: Pick<PrCommit, "authorLogin" | "authorName" | "authorType">,
): boolean;
export function checkCommits(commits: PrCommit[]): CommitFailure[];
export function guideDate(text: string | null | undefined): string | null;
export function checkGuideDate(
  baseText: string | null,
  headText: string,
): string[];
export function checkPrTitle(title: string): string | null;
export function scriptsNamedIn(markdown: string): string[];
