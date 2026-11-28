#!/usr/bin/env node
// The contribution checks' file handling (CONTRIBUTING.md); the decisions are in contributionChecksLogic.mjs. Run
// from the repository root:
//
//   node .github/scripts/contribution-checks.mjs message <file>
//       checks one commit message (the local hook, .githooks/commit-msg)
//   node .github/scripts/contribution-checks.mjs commits <file>
//       checks a pull request's commits; <file> holds one JSON object per line:
//       { sha, message, verified, authorLogin, authorName, authorType }
//   node .github/scripts/contribution-checks.mjs guide <base-ref>
//       when CONTRIBUTING.md differs from <base-ref>, checks its Last updated date and history row
//   node .github/scripts/contribution-checks.mjs title
//       checks the pull request title in the PR_TITLE environment variable
//
// Each command exits 1 with the problems on stderr, and 0 when there are none.

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import {
  checkCommits,
  checkGuideDate,
  checkMessage,
  checkPrTitle,
  messageExample,
} from "./contributionChecksLogic.mjs";

const GUIDE = "CONTRIBUTING.md";
const [command, arg] = process.argv.slice(2);

/** Prints the problems in the format GitHub Actions shows as annotations, or plainly outside Actions. */
function fail(lines) {
  const actions = process.env.GITHUB_ACTIONS === "true";
  for (const line of lines) console.error(actions ? `::error::${line}` : line);
  process.exit(1);
}

const git = (...args) => execFileSync("git", args, { encoding: "utf8" });

switch (command) {
  case "message": {
    const problems = checkMessage(readFileSync(arg, "utf8"));
    if (problems.length) {
      fail([
        "Commit message rejected (CONTRIBUTING.md, Commits):",
        ...problems.map((p) => `  - ${p}`),
        "For example:",
        ...messageExample()
          .split("\n")
          .map((l) => `    ${l}`),
      ]);
    }
    break;
  }
  case "commits": {
    const commits = readFileSync(arg, "utf8")
      .split("\n")
      .filter((l) => l.trim())
      .map((l) => JSON.parse(l));
    const failures = checkCommits(commits);
    if (failures.length) {
      fail(
        failures.map(
          (f) =>
            `${f.sha.slice(0, 8)} "${f.subject}": ${f.problems.join(" ")} Fix the commit (git commit --amend, or an interactive rebase) and push again; see CONTRIBUTING.md, Commits.`,
        ),
      );
    }
    console.log(`Commits OK: ${commits.length} checked.`);
    break;
  }
  case "guide": {
    const changed = git("diff", "--name-only", `${arg}...HEAD`)
      .split("\n")
      .includes(GUIDE);
    if (!changed) {
      console.log(`${GUIDE} unchanged.`);
      break;
    }
    let base = null;
    try {
      base = git("show", `${arg}:${GUIDE}`);
    } catch {
      base = null; // the base branch has no CONTRIBUTING.md yet
    }
    const problems = checkGuideDate(base, readFileSync(GUIDE, "utf8"));
    if (problems.length) fail(problems);
    console.log(`${GUIDE}: Last updated date and history row OK.`);
    break;
  }
  case "title": {
    const problem = checkPrTitle(process.env.PR_TITLE ?? "");
    if (problem) fail([problem]);
    console.log("Title format OK.");
    break;
  }
  default:
    fail([
      `Unknown command "${command ?? ""}". Use message, commits, guide or title.`,
    ]);
}
