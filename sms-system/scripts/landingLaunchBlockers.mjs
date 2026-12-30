// The landing page's launch guard (docs/miscellaneous-specs/LANDING_REDESIGN_SPEC.md, 7.8). Copy that is not yet true
// carries an "UNSHIPPED: <feature-id>" comment, and draft copy an "OWNER REVIEW" comment, anywhere in src/landing/.
// The production build fails while any remain (scripts/landingBuild.mjs), so the page can never go live describing
// something the app does not do, or with copy the owner has not signed off.
//
// Plain JavaScript, so landingBuild.mjs can import it in Node with no TypeScript step. It lives outside src/landing/,
// so its own text never counts.

import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";

/** The two markers. Any occurrence counts, in any comment form and mid-sentence. */
export const LAUNCH_MARKERS = ["UNSHIPPED", "OWNER REVIEW"];

/**
 * Every launch marker in the given files, with its file and 1-based line. Files under a `__tests__` folder are
 * skipped: tests may name the markers.
 * @param {{ path: string, text: string }[]} files
 * @returns {{ path: string, line: number, marker: string }[]}
 */
export function findLaunchBlockers(files) {
  const blockers = [];
  for (const { path, text } of files) {
    if (/(^|[\\/])__tests__[\\/]/.test(path)) continue;
    text.split(/\r?\n/).forEach((lineText, i) => {
      for (const marker of LAUNCH_MARKERS)
        if (lineText.includes(marker))
          blockers.push({ path, line: i + 1, marker });
    });
  }
  return blockers;
}

/**
 * Every text source file under src/landing/ (code and styles; fonts are skipped), as `{ path, text }` pairs with
 * paths relative to the project root.
 * @param {string} root
 * @returns {{ path: string, text: string }[]}
 */
export function readLandingSources(root) {
  const dir = join(root, "src", "landing");
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && /\.(tsx?|css|m?js)$/.test(e.name))
    .map((e) => {
      const full = join(e.parentPath, e.name);
      return {
        path: relative(root, full).replaceAll("\\", "/"),
        text: readFileSync(full, "utf8"),
      };
    });
}
