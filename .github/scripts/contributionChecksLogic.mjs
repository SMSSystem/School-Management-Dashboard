// Pure decisions for the contribution checks (CONTRIBUTING.md): the commit message pattern, the DCO sign-off and
// signature on each pull-request commit, the "Last updated" line of CONTRIBUTING.md and the pull request title. No I/O,
// so the tests can import it (sms-system/src/lib/__tests__/contributionChecksLogic.test.ts). The file handling is in
// contribution-checks.mjs, which the workflow (.github/workflows/contribution-checks.yml), the Version check's title job
// and the local hook (.githooks/commit-msg) run.
//
// It lives in .github/scripts, not sms-system/scripts: files there ship (scripts/versionLogic.mjs), and this is tooling.

export const COMMIT_TYPES = [
  "feat",
  "fix",
  "docs",
  "refactor",
  "test",
  "chore",
  "perf",
  "build",
  "ci",
];

export const PR_KINDS = [
  "Feature Implementation",
  "Feature Enhancement",
  "Feature Groundwork",
  "Bug Fix",
  "Bug Sweep",
  "Security Hardening",
  "Maintenance",
  "Refactor",
  "Tooling",
  "Tooling Fix",
  "Documentation",
];

/** The one title that carries no kind: the Dependency security workflow writes it (docs/VERSIONING.md). */
const KINDLESS_TITLES = ["Dependency Security Updates"];

export const SUBJECT_MAX = 100;

const SUBJECT_RE = new RegExp(
  `^(${COMMIT_TYPES.join("|")})\\(([a-z0-9][a-z0-9./-]*)\\)!?: (.+)$`,
);
const TRAILER_RE = /^[A-Za-z][A-Za-z-]*: .+$/;
const SIGN_OFF_RE = /^Signed-off-by: .+ <[^<>\s]+@[^<>\s]+>$/m;
const DATE_LINE_RE = /^\*\*Last updated:\*\* (\S+)$/m;

const EXAMPLE = [
  "docs(readme): bring the app README up to date",
  "",
  "- Say seven roles, not six, counting the spectator",
  "- Why: the README described shipped features as missing",
].join("\n");

/** Lines git drops before it stores a message: comments, and everything below the scissors line of `commit -v`. */
export function cleanMessage(message) {
  const lines = [];
  for (const line of String(message).replace(/\r\n/g, "\n").split("\n")) {
    if (/^# -+ >8 -+$/.test(line)) break;
    if (line.startsWith("#")) continue;
    lines.push(line.replace(/\s+$/, ""));
  }
  return lines.join("\n").replace(/^\n+|\n+$/g, "");
}

/** Messages git writes itself (a local merge, a revert) aren't held to the pattern. */
function generatedByGit(subject) {
  return (
    /^Merge (branch|remote-tracking branch|pull request|commit) /.test(
      subject,
    ) || /^Revert "/.test(subject)
  );
}

/** The trailing block of `Key: value` lines (Signed-off-by, Co-Authored-By), which isn't part of the body. */
function withoutTrailers(lines) {
  let end = lines.length;
  while (end > 0 && lines[end - 1] === "") end--;
  let start = end;
  while (
    start > 0 &&
    TRAILER_RE.test(lines[start - 1]) &&
    !lines[start - 1].startsWith("- ")
  )
    start--;
  // Trailers count only as a paragraph of their own.
  if (start < end && (start === 0 || lines[start - 1] === "")) end = start;
  while (end > 0 && lines[end - 1] === "") end--;
  return lines.slice(0, end);
}

/**
 * What is wrong with a commit message, as plain sentences (none when it follows the pattern in CONTRIBUTING.md,
 * "Commits"): `type(scope): lowercase summary` of at most SUBJECT_MAX characters with no full stop, a blank line, then
 * `- ` bullets of which the last starts with `- Why: `.
 */
export function checkMessage(message) {
  const text = cleanMessage(message);
  const lines = text.split("\n");
  const subject = lines[0] ?? "";
  if (!subject) return ["The message is empty."];
  if (generatedByGit(subject)) return [];

  const problems = [];
  const m = SUBJECT_RE.exec(subject);
  if (!m) {
    problems.push(
      `The subject must be "type(scope): summary", with type one of ${COMMIT_TYPES.join(", ")} and a lowercase scope.`,
    );
  } else if (!/^[a-z0-9]/.test(m[3])) {
    problems.push(
      "The summary after the colon must start with a lowercase letter.",
    );
  }
  if (subject.length > SUBJECT_MAX) {
    problems.push(
      `The subject is ${subject.length} characters; keep it to ${SUBJECT_MAX}.`,
    );
  }
  if (/\.$/.test(subject))
    problems.push("The subject must not end with a full stop.");

  const body = withoutTrailers(lines.slice(1));
  if (body.length === 0) {
    problems.push(
      'Add a body: a blank line, then "- " bullets, the last starting with "- Why: ".',
    );
  } else {
    if (body[0] !== "")
      problems.push("Leave a blank line between the subject and the bullets.");
    const bullets = body.filter((l) => l.startsWith("- "));
    if (bullets.length === 0) {
      problems.push('The body must be "- " bullets, one per change.');
    } else if (!bullets[bullets.length - 1].startsWith("- Why: ")) {
      problems.push(
        'The last bullet must start with "- Why: " and give the reason for the change.',
      );
    }
  }
  return problems;
}

/** The example shown under a failure. */
export function messageExample() {
  return EXAMPLE;
}

/** Whether a message carries a DCO sign-off (`git commit -s`): `Signed-off-by: Name <email>`. */
export function hasSignOff(message) {
  return SIGN_OFF_RE.test(String(message).replace(/\r\n/g, "\n"));
}

/** Whether a commit's author is a bot (the Dependency security workflow, Dependabot): those commits are exempt. */
export function isBot(commit) {
  return (
    commit.authorType === "Bot" ||
    /\[bot\]$/.test(commit.authorLogin ?? "") ||
    /\[bot\]$/.test(commit.authorName ?? "")
  );
}

/**
 * The pull-request commits that break a rule, each with its problems: a DCO sign-off, a verified signature and the
 * message pattern. Commits are `{ sha, message, verified, authorLogin, authorName, authorType }`; bots are skipped.
 */
export function checkCommits(commits) {
  const failures = [];
  for (const c of commits) {
    if (isBot(c)) continue;
    const problems = [];
    if (!hasSignOff(c.message)) {
      problems.push(
        'No "Signed-off-by:" line: commit with `git commit -s` (or VS Code\'s "Git: Always Sign Off").',
      );
    }
    if (c.verified !== true) {
      problems.push(
        "The commit isn't signed with a key GitHub can verify (GPG or SSH).",
      );
    }
    problems.push(...checkMessage(c.message));
    if (problems.length)
      failures.push({
        sha: c.sha,
        subject: cleanMessage(c.message).split("\n")[0],
        problems,
      });
  }
  return failures;
}

const isRealDate = (s) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
};

/** The `**Last updated:** YYYY-MM-DD` date of a CONTRIBUTING.md text, or null. */
export function guideDate(text) {
  const m = DATE_LINE_RE.exec(String(text ?? "").replace(/\r\n/g, "\n"));
  return m ? m[1] : null;
}

/**
 * What is wrong with a changed CONTRIBUTING.md: it needs a real `**Last updated:**` date, later than the one on the
 * base branch (if the base has the file), and a row for that date in the "Changes to this guide" table.
 */
export function checkGuideDate(baseText, headText) {
  const head = String(headText ?? "").replace(/\r\n/g, "\n");
  const date = guideDate(head);
  if (!date)
    return [
      'CONTRIBUTING.md needs a "**Last updated:** YYYY-MM-DD" line under its title.',
    ];
  if (!isRealDate(date))
    return [`"${date}" isn't a real date in the form YYYY-MM-DD.`];
  const problems = [];
  const before = baseText == null ? null : guideDate(baseText);
  if (before && isRealDate(before) && date <= before) {
    problems.push(
      `CONTRIBUTING.md changed, but its Last updated date (${date}) is not later than before (${before}).`,
    );
  }
  if (!new RegExp(`^\\|\\s*${date}\\s*\\|`, "m").test(head)) {
    problems.push(
      `Add a row for ${date} to the "Changes to this guide" table.`,
    );
  }
  return problems;
}

/**
 * What is wrong with a pull request title (null when it's right): `SMS-<number> | <Kind>: <Title>`, the number at least
 * three digits, the kind from PR_KINDS and the title starting with a capital letter or a digit. The number's
 * uniqueness is checked by the Version check workflow itself.
 */
export function checkPrTitle(title) {
  const m = /^SMS-(\d{3,}) \| (.+)$/.exec(String(title));
  if (!m)
    return 'The title must start with "SMS-<number> | ", for example "SMS-001 | Feature Implementation: ...".';
  const rest = m[2];
  if (KINDLESS_TITLES.includes(rest)) return null;
  const k = /^([^:]+): (.+)$/.exec(rest);
  if (!k || !PR_KINDS.includes(k[1])) {
    return `After "SMS-${m[1]} | " give a kind and a colon, the kind one of: ${PR_KINDS.join(", ")}.`;
  }
  if (!/^[A-Z0-9]/.test(k[2]))
    return "The title after the kind must start with a capital letter.";
  return null;
}

/** The npm scripts a Markdown text tells people to run (`npm run <name>`), in order, without repeats. */
export function scriptsNamedIn(markdown) {
  return [
    ...new Set(
      [...String(markdown).matchAll(/npm run ([a-z][a-z0-9:-]*)/g)].map(
        (m) => m[1],
      ),
    ),
  ];
}
