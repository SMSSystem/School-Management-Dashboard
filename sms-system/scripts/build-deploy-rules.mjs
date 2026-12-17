#!/usr/bin/env node
// Writes rules-build/firestore.rules, the copy of firestore.rules without its whole-line comments that firebase.json
// deploys (scripts/stripRulesLogic.mjs says why). Runs on its own before every `firebase deploy` (firebase.json
// predeploy) and before `npm run test:rules`. Fails when the copy passes DEPLOY_RULES_MAX_BYTES.
//
//   node scripts/build-deploy-rules.mjs

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import {
  DEPLOY_RULES_MAX_BYTES,
  stripRuleComments,
} from "./stripRulesLogic.mjs";

const source = readFileSync(
  new URL("../firestore.rules", import.meta.url),
  "utf8",
);
const stripped = stripRuleComments(source);
const bytes = Buffer.byteLength(stripped, "utf8");
mkdirSync(new URL("../rules-build/", import.meta.url), { recursive: true });
writeFileSync(
  new URL("../rules-build/firestore.rules", import.meta.url),
  stripped,
);
console.log(
  `rules-build/firestore.rules: ${bytes} bytes (source ${Buffer.byteLength(source, "utf8")}, limit ${DEPLOY_RULES_MAX_BYTES}).`,
);
if (bytes > DEPLOY_RULES_MAX_BYTES) {
  console.error(
    "The deployed rules are too large. Shorten firestore.rules before deploying.",
  );
  process.exit(1);
}
