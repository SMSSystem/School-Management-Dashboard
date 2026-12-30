// Types for landingLaunchBlockers.mjs, so the TypeScript tests can import it.

export interface LandingSource {
  /** Relative to the project root, with forward slashes, e.g. "src/landing/content.ts". */
  path: string;
  text: string;
}

export interface LaunchBlocker {
  path: string;
  /** 1-based. */
  line: number;
  marker: string;
}

export const LAUNCH_MARKERS: string[];
export function findLaunchBlockers(files: LandingSource[]): LaunchBlocker[];
export function readLandingSources(root: string): LandingSource[];
