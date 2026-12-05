// Pure decisions for the dependency security workflow (.github/workflows/dependency-security.yml, documented in
// sms-system/docs/VERSIONING.md): which packages `npm audit fix` fixed, what is left, the changelog bullets and the pull
// request body. No I/O, so the tests can import it (sms-system/src/lib/__tests__/depsSecurityLogic.test.ts).
//
// It lives in .github/scripts, not sms-system/scripts: files there ship (scripts/versionLogic.mjs), and this is tooling.
// Input is `npm audit --json` (npm 7 and later): { vulnerabilities: { [name]: { severity, isDirect, via, nodes,
// fixAvailable } }, metadata: { vulnerabilities: { total, ... } } }, and the lockfile's `packages` map.

const SEVERITY_ORDER = ["info", "low", "moderate", "high", "critical"];

const rank = (severity) => SEVERITY_ORDER.indexOf(severity);

/** Most severe first, then by name. */
const bySeverityThenName = (a, b) =>
  rank(b.severity) - rank(a.severity) || a.name.localeCompare(b.name);

/**
 * Whether `npm audit --json` failed rather than reported: npm prints `{ "error": ... }` when it can't reach the
 * advisory service, and nothing at all in some failures. Either way there is no report, so the run must not read it as
 * "no vulnerabilities".
 */
export function auditError(report) {
  if (!report || typeof report !== "object") return true;
  if ("error" in report) return true;
  return !("vulnerabilities" in report) && !("metadata" in report);
}

/** How many packages in an audit report have an advisory of their own (not just a vulnerable dependency). */
export function vulnerabilityCount(report) {
  return ownAdvisories(report).length;
}

/**
 * The plain advisory titles behind a package's entry (`via` mixes advisories and names of other vulnerable packages).
 * They come from the advisory database and end up in the pull request, so an "@name" in one is broken with a zero-width
 * space: GitHub would otherwise notify that user.
 */
function advisoryTitles(entry) {
  return [...new Set(advisories(entry).map(safeTitle))];
}

/** The advisory objects in a package's `via`, skipping the names of other vulnerable packages. */
const advisories = (entry) =>
  (entry.via ?? []).filter(
    (v) => typeof v === "object" && v !== null && v.title,
  );

const safeTitle = (advisory) => String(advisory.title).replace(/@/g, "@\u200b");

/**
 * Tells advisories apart: npm's advisory id (`source`), else its URL, else its title. Titles alone can repeat ("Regular
 * Expression Denial of Service"), so two advisories on one package can share one.
 */
const advisoryKey = (advisory) =>
  String(advisory.source ?? advisory.url ?? advisory.title);

/** The installed version and whether the package is only used to build and test, from the lockfile. */
function lockInfo(lock, entry, name) {
  const packages = lock?.packages ?? {};
  const paths = entry.nodes?.length ? entry.nodes : [`node_modules/${name}`];
  const found = paths.map((p) => packages[p]).filter(Boolean);
  const versions = [...new Set(found.map((p) => p.version).filter(Boolean))];
  return {
    // Two copies at different versions read "2.4.0/1.20.9", so a list of packages stays unambiguous.
    version: versions.join("/") || "?",
    dev: found.length > 0 && found.every((p) => p.dev === true),
  };
}

/**
 * The packages with an advisory of their own. npm also lists every package that depends on one (eslint because of
 * minimatch, firebase because of @grpc/grpc-js); those aren't vulnerable themselves and aren't what gets updated.
 */
const ownAdvisories = (report) =>
  Object.entries(report?.vulnerabilities ?? {}).filter(
    ([, entry]) => advisoryTitles(entry).length > 0,
  );

/**
 * The packages `npm audit fix` fixed: listed before, gone after. Each with its new version (from the lockfile after the
 * fix), its severity before, whether it is a build or test tool only, and the advisory titles. Most severe first.
 */
export function fixedPackages(before, after, lockAfter) {
  const left = after?.vulnerabilities ?? {};
  return ownAdvisories(before)
    .filter(([name]) => !(name in left))
    .map(([name, entry]) => ({
      name,
      severity: entry.severity,
      direct: entry.isDirect === true,
      titles: advisoryTitles(entry),
      ...lockInfo(lockAfter, entry, name),
    }))
    .sort(bySeverityThenName);
}

/**
 * The copies of a partly fixed package that the update took off the vulnerable list (in `nodes` before, not after), so
 * its version is the one it was updated to, not that of a copy still vulnerable: minimatch 11.0.9 went to 11.0.10 while
 * 9.0.9 stayed. If none dropped off (one copy fixed for some advisories only), the copies listed after.
 */
const updatedCopies = (beforeEntry, afterEntry) => {
  const stillListed = new Set(afterEntry.nodes ?? []);
  const dropped = (beforeEntry.nodes ?? []).filter((p) => !stillListed.has(p));
  return dropped.length ? { nodes: dropped } : afterEntry;
};

/**
 * The packages `npm audit fix` partly fixed: still listed after, but with fewer advisories of their own (an update that
 * closed some advisories and not others). Each with its new version, its severity after, whether it is a build or test
 * tool only, and the titles of the advisories that went away (compared by advisoryKey, not by title). They also stay
 * in remainingPackages.
 */
export function partlyFixedPackages(before, after, lockAfter) {
  const left = after?.vulnerabilities ?? {};
  return ownAdvisories(before)
    .filter(([name]) => name in left)
    .map(([name, entry]) => {
      const still = new Set(advisories(left[name]).map(advisoryKey));
      const gone = advisories(entry).filter((a) => !still.has(advisoryKey(a)));
      return {
        name,
        severity: left[name].severity,
        titlesFixed: [...new Set(gone.map(safeTitle))],
        ...lockInfo(lockAfter, updatedCopies(entry, left[name]), name),
      };
    })
    .filter((p) => p.titlesFixed.length > 0)
    .sort(bySeverityThenName);
}

/** How many packages were fixed or partly fixed: the workflow publishes only when this is above zero. */
export function fixCount({ fixed, partlyFixed }) {
  return fixed.length + partlyFixed.length;
}

/** The vulnerable packages `npm audit fix` couldn't fix within the declared version ranges, with the reason. */
export function remainingPackages(after) {
  return ownAdvisories(after)
    .map(([name, entry]) => {
      const fix = entry.fixAvailable;
      let reason;
      if (fix === false) reason = "no fixed version yet";
      else if (fix && typeof fix === "object" && fix.isSemVerMajor)
        reason = `fix by hand: npm's only suggestion is a breaking change (${fix.name} ${fix.version}); an \`overrides\` entry or a newer parent package may do`;
      else if (fix && typeof fix === "object")
        reason = `fixed by updating ${fix.name} to ${fix.version}`;
      else reason = "a fix exists but wasn't applied";
      return { name, severity: entry.severity, reason };
    })
    .sort(bySeverityThenName);
}

const severityWords = (severity) =>
  severity === "moderate" ? "moderate-severity" : `${severity}-severity`;

/**
 * Changelog bullets in plain words (AGENTS.md: no file paths): one per runtime dependency (not marked dev in the
 * lockfile; it may or may not reach the browser bundle), and one for all the
 * build and test tools.
 */
export function securityBullets(fixed, partlyFixed = []) {
  const tools = [...fixed, ...partlyFixed].filter((p) => p.dev);
  const bullets = [
    ...fixed
      .filter((p) => !p.dev)
      .map(
        (p) =>
          `Updated ${p.name} to ${p.version}, fixing a ${severityWords(p.severity)} security issue.`,
      ),
    ...partlyFixed
      .filter((p) => !p.dev)
      .map(
        (p) =>
          `Updated ${p.name} to ${p.version}, fixing some of its known security issues.`,
      ),
  ];
  if (tools.length > 0)
    bullets.push(
      `Updated build and test tools to fix known security issues: ${tools
        .map((p) => `${p.name} ${p.version}`)
        .join(", ")}.`,
    );
  return bullets;
}

const UNRELEASED = "## Unreleased";
const NOTHING_YET = "_Nothing yet._";

/**
 * Puts the bullets under `**Security**` in the Unreleased section of CHANGELOG.md, keeping what is already there:
 * "_Nothing yet._" is replaced, an existing Security block gets the bullets appended. Line endings are kept.
 */
export function addUnreleasedBullets(raw, bullets) {
  if (bullets.length === 0) return raw;
  const eol = raw.includes("\r\n") ? "\r\n" : "\n";
  const lines = raw.split(/\r?\n/);
  const start = lines.findIndex((l) => l.trim() === UNRELEASED);
  if (start === -1)
    throw new Error("CHANGELOG.md has no '## Unreleased' section");
  let end = lines.findIndex((l, i) => i > start && /^## /.test(l));
  if (end === -1) end = lines.length;
  const section = lines
    .slice(start + 1, end)
    .filter((l) => l.trim() !== NOTHING_YET);
  const items = bullets.map((b) => `- ${b}`);
  const securityAt = section.findIndex((l) => l.trim() === "**Security**");
  let next;
  if (securityAt === -1) {
    const body = section.join("\n").trim();
    next = ["", ...(body ? [body, ""] : []), "**Security**", "", ...items, ""];
    next = next.join("\n").split("\n");
  } else {
    let insertAt = securityAt + 1;
    while (insertAt < section.length && !/^\*\*/.test(section[insertAt].trim()))
      insertAt++;
    while (insertAt > securityAt + 1 && section[insertAt - 1].trim() === "")
      insertAt--;
    next = [
      ...section.slice(0, insertAt),
      ...items,
      ...section.slice(insertAt),
    ];
  }
  return [...lines.slice(0, start + 1), ...next, ...lines.slice(end)].join(eol);
}

const list = (rows) => rows.map((r) => `- ${r}`).join("\n");

/** The "Still open" list, shared by the pull request and the run's summary so the two never disagree. */
export function stillOpenMarkdown(remaining) {
  return [
    `## Still open (${remaining.length})`,
    "",
    remaining.length
      ? list(remaining.map((p) => `**${p.name}** (${p.severity}): ${p.reason}`))
      : "Nothing: every alert with a fix is fixed.",
  ].join("\n");
}

/** The pull request's description. */
export function prBody({ fixed, partlyFixed = [], remaining, checks }) {
  const failed = Object.entries(checks).filter(([, ok]) => !ok);
  const lines = [
    "## Summary",
    "",
    "Made by the **Dependency security** workflow (`.github/workflows/dependency-security.yml`), which ran `npm audit fix` " +
      "in `sms-system/`: only updates within the version ranges in `package.json`, never `--force`. It bumped the patch " +
      "version and wrote the changelog's Security bullets. It never merges: review and merge as usual.",
    "",
    `## Fixed (${fixed.length})`,
    "",
    fixed.length
      ? list(
          fixed.map(
            (p) =>
              `**${p.name}** ${p.version} (${p.severity}, ${p.dev ? "build and test tools" : "runtime dependency"})` +
              (p.titles.length ? `: ${p.titles.join("; ")}` : ""),
          ),
        )
      : "Nothing.",
    "",
    ...(partlyFixed.length
      ? [
          `## Partly fixed (${partlyFixed.length})`,
          "",
          "Updated, with some advisories closed; the rest are under Still open.",
          "",
          list(
            partlyFixed.map(
              (p) =>
                `**${p.name}** ${p.version} (${p.severity}, ${p.dev ? "build and test tools" : "runtime dependency"}): ${p.titlesFixed.join("; ")}`,
            ),
          ),
          "",
        ]
      : []),
    stillOpenMarkdown(remaining),
    "",
    "## Checks run by the workflow",
    "",
    list(
      Object.entries(checks).map(
        ([name, ok]) => `${ok ? "✅" : "❌"} \`${name}\``,
      ),
    ),
    "",
    failed.length
      ? "**A check failed, so this pull request is a draft.** Look at the workflow run's log before going on."
      : "All checks passed. The pull request's own checks run as well.",
    "",
    "## Firebase free tier",
    "",
    "No effect: only package versions change.",
  ];
  return lines.join("\n") + "\n";
}
