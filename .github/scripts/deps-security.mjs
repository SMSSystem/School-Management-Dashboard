#!/usr/bin/env node
// The dependency security workflow's file handling (.github/workflows/dependency-security.yml); the decisions are in
// depsSecurityLogic.mjs. Run from sms-system/:
//
//   node ../.github/scripts/deps-security.mjs count <audit.json>
//       prints how many packages have an advisory of their own
//
//   node ../.github/scripts/deps-security.mjs fixed <before.json> <after.json>
//       prints how many packages npm audit fix fixed or partly fixed; the workflow publishes only when it is above 0
//   node ../.github/scripts/deps-security.mjs remaining <after.json>
//       prints the "Still open" list, for the run's summary
//
// Every command exits 1 when an audit report is an error (npm couldn't reach the advisory service), so the run fails.
//   node ../.github/scripts/deps-security.mjs changelog <before.json> <after.json>
//       adds Security bullets for what was fixed under "## Unreleased" in ../CHANGELOG.md; prints how many
//   node ../.github/scripts/deps-security.mjs body <before.json> <after.json> <checks.json>
//       prints the pull request body; checks.json is { "npm test": true, ... }

import { readFileSync, writeFileSync } from "node:fs";
import {
  addUnreleasedBullets,
  auditError,
  fixCount,
  fixedPackages,
  partlyFixedPackages,
  prBody,
  remainingPackages,
  securityBullets,
  stillOpenMarkdown,
  vulnerabilityCount,
} from "./depsSecurityLogic.mjs";

const readJson = (path) => {
  const text = readFileSync(path, "utf8").trim();
  return text ? JSON.parse(text) : {};
};

/** An audit report, or exit 1 when npm audit failed (an outage must turn the run red, not read as "nothing to fix"). */
const readAudit = (path) => {
  let report;
  try {
    report = readJson(path);
  } catch {
    report = null;
  }
  if (auditError(report)) {
    console.error(
      `npm audit couldn't produce a report (${path}): the advisory service may be down. Check status.npmjs.org and run the workflow again.`,
    );
    process.exit(1);
  }
  return report;
};

const CHANGELOG = "../CHANGELOG.md";
const LOCKFILE = "package-lock.json";

/** What npm audit fix fixed and partly fixed, from the reports before and after and the lockfile after. */
const fixes = (beforePath, afterPath) => {
  const before = readAudit(beforePath);
  const after = readAudit(afterPath);
  const lock = readJson(LOCKFILE);
  return {
    fixed: fixedPackages(before, after, lock),
    partlyFixed: partlyFixedPackages(before, after, lock),
  };
};

const [command, ...args] = process.argv.slice(2);

switch (command) {
  case "count": {
    console.log(vulnerabilityCount(readAudit(args[0])));
    break;
  }
  case "fixed": {
    console.log(fixCount(fixes(args[0], args[1])));
    break;
  }
  case "remaining": {
    console.log(stillOpenMarkdown(remainingPackages(readAudit(args[0]))));
    break;
  }
  case "changelog": {
    // Only called when something was fixed or partly fixed, so there is always at least one bullet.
    const { fixed, partlyFixed } = fixes(args[0], args[1]);
    const bullets = securityBullets(fixed, partlyFixed);
    writeFileSync(
      CHANGELOG,
      addUnreleasedBullets(readFileSync(CHANGELOG, "utf8"), bullets),
    );
    console.log(bullets.length);
    break;
  }
  case "body": {
    process.stdout.write(
      prBody({
        ...fixes(args[0], args[1]),
        remaining: remainingPackages(readAudit(args[1])),
        checks: readJson(args[2]),
      }),
    );
    break;
  }
  default:
    console.error(
      "usage: deps-security.mjs count <audit> | fixed <before> <after> | remaining <after> | changelog <before> <after> | body <before> <after> <checks>",
    );
    process.exit(2);
}
