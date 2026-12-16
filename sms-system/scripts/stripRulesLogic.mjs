// The Firestore rules as they are deployed: firestore.rules without its whole-line comments. Firebase refuses a ruleset
// whose source is over 256 KB, and the comments (the why of each check, and its rule-call count) are about a third of
// the file. They stay in firestore.rules for whoever edits it; scripts/build-deploy-rules.mjs writes the copy that
// firebase.json deploys, and the rules tests run that same text (rules-tests/helpers.ts).

/** The deployed copy must stay under this many bytes, well below Firebase's 256 KB source limit. */
export const DEPLOY_RULES_MAX_BYTES = 240_000;

/**
 * Removes every line that holds only a comment, and turns runs of blank lines into one. A comment after code on the
 * same line stays, so nothing inside a rule (paths, strings, regular expressions) is ever touched.
 */
export function stripRuleComments(text) {
  const kept = text
    .split(/\r?\n/)
    .filter((line) => !/^\s*\/\//.test(line))
    .map((line) => line.replace(/\s+$/, ""));
  const out = [];
  for (const line of kept) {
    if (line === "" && out[out.length - 1] === "") continue;
    out.push(line);
  }
  return `${out.join("\n").trim()}\n`;
}
