#!/usr/bin/env node
// Writes rules-build/firestore.rules, the copy of firestore.rules that firebase.json deploys: without its whole-line
// comments, and with its own names shortened (scripts/stripRulesLogic.mjs says why). Also writes
// rules-build/names.json, the full name of each short one, for reading the deployed copy. Runs on its own before every
// `firebase deploy` (firebase.json predeploy) and before `npm run test:rules`. Fails when the copy passes
// DEPLOY_RULES_MAX_BYTES.
//
//   node scripts/build-deploy-rules.mjs

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import {
  DEPLOY_RULES_MAX_BYTES,
  shortenRuleNames,
  stripRuleComments,
} from "./stripRulesLogic.mjs";

const source = readFileSync(
  new URL("../firestore.rules", import.meta.url),
  "utf8",
);
const { text, names } = shortenRuleNames(stripRuleComments(source));
const bytes = Buffer.byteLength(text, "utf8");
mkdirSync(new URL("../rules-build/", import.meta.url), { recursive: true });
writeFileSync(new URL("../rules-build/firestore.rules", import.meta.url), text);
const fullNames = Object.fromEntries(
  Object.entries(names).map(([full, short]) => [short, full]),
);
writeFileSync(
  new URL("../rules-build/names.json", import.meta.url),
  `${JSON.stringify(fullNames, null, 2)}\n`,
);
console.log(
  `rules-build/firestore.rules: ${bytes} bytes (source ${Buffer.byteLength(source, "utf8")}, limit ${DEPLOY_RULES_MAX_BYTES}).`,
);
if (bytes > DEPLOY_RULES_MAX_BYTES) {
  console.error(
    "The deployed rules are too large: Firebase would refuse to release them (compiled rules over 256,000 bytes). Shorten firestore.rules before deploying.",
  );
  process.exit(1);
}
