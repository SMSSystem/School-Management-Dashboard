import { describe, expect, it } from "vitest";
import {
  checkCommits,
  checkGuideDate,
  checkMessage,
  checkPrTitle,
  cleanMessage,
  guideDate,
  hasSignOff,
  isBot,
  scriptsNamedIn,
} from "../../../../.github/scripts/contributionChecksLogic.mjs";
import contributing from "../../../../CONTRIBUTING.md?raw";
import packageJson from "../../../package.json";
import hook from "../../../../.githooks/commit-msg?raw";
import workflow from "../../../../.github/workflows/contribution-checks.yml?raw";
import versionCheck from "../../../../.github/workflows/version-check.yml?raw";

// The contribution checks (CONTRIBUTING.md): the commit message pattern, the DCO sign-off and signature on pull-request
// commits, CONTRIBUTING.md's Last updated date and the pull request title.

const GOOD = [
  "docs(readme): bring the app README up to date",
  "",
  "- Say seven roles, not six, counting the spectator",
  "- Why: the README described shipped features as missing",
].join("\n");
const SIGNED = `${GOOD}\n\nSigned-off-by: A Person <a.person@example.com>`;

describe("checkMessage", () => {
  it("accepts the pattern, with or without trailers and CRLF line ends", () => {
    expect(checkMessage(GOOD)).toEqual([]);
    expect(checkMessage(SIGNED)).toEqual([]);
    expect(
      checkMessage(`${SIGNED}\nCo-Authored-By: Bot <bot@example.com>`),
    ).toEqual([]);
    expect(checkMessage(GOOD.replace(/\n/g, "\r\n"))).toEqual([]);
  });

  it("accepts a breaking-change mark, dotted and hyphenated scopes and a digit after the colon", () => {
    expect(
      checkMessage(GOOD.replace("docs(readme):", "feat(brand-data)!:")),
    ).toEqual([]);
    expect(
      checkMessage(
        GOOD.replace("docs(readme): bring", "chore(release): 2.66.1 bring"),
      ),
    ).toEqual([]);
  });

  it("requires a known type and a scope", () => {
    expect(checkMessage(GOOD.replace("docs(readme)", "docs"))).toHaveLength(1);
    expect(
      checkMessage(GOOD.replace("docs(readme)", "update(readme)")),
    ).toHaveLength(1);
    expect(
      checkMessage(GOOD.replace("docs(readme)", "docs(README)")),
    ).toHaveLength(1);
  });

  it("requires a lowercase summary with no full stop, at most 100 characters", () => {
    expect(checkMessage(GOOD.replace("bring", "Bring"))[0]).toMatch(
      /lowercase/,
    );
    expect(checkMessage(GOOD.replace("up to date", "up to date."))[0]).toMatch(
      /full stop/,
    );
    const long = GOOD.replace("up to date", "x".repeat(80));
    expect(checkMessage(long)[0]).toMatch(/keep it to 100/);
  });

  it("requires a blank line, bullets and a Why bullet last", () => {
    expect(checkMessage("docs(readme): bring it up to date")[0]).toMatch(
      /Add a body/,
    );
    expect(checkMessage(GOOD.replace("date\n\n", "date\n"))[0]).toMatch(
      /blank line/,
    );
    expect(checkMessage("docs(readme): x\n\nSome prose.")[0]).toMatch(
      /bullets/,
    );
    expect(checkMessage("docs(readme): x\n\n- Why: y\n- Say z")[0]).toMatch(
      /Why/,
    );
    // a sign-off alone is not a body
    expect(
      checkMessage("docs(readme): x\n\nSigned-off-by: A <a@b.c>")[0],
    ).toMatch(/Add a body/);
  });

  it("ignores comment lines and the scissors section, and messages git writes itself", () => {
    expect(
      checkMessage(
        `${GOOD}\n# Please enter the commit message\n# ------------------------ >8 ------------------------\ndiff`,
      ),
    ).toEqual([]);
    expect(cleanMessage("# only a comment\n")).toBe("");
    expect(checkMessage("")).toEqual(["The message is empty."]);
    expect(checkMessage("Merge branch 'main' into docs-refresh")).toEqual([]);
    expect(checkMessage('Revert "docs(readme): bring it up to date"')).toEqual(
      [],
    );
  });
});

describe("hasSignOff and isBot", () => {
  it("finds a Signed-off-by trailer with a name and email", () => {
    expect(hasSignOff(SIGNED)).toBe(true);
    expect(hasSignOff(SIGNED.replace(/\n/g, "\r\n"))).toBe(true);
    expect(hasSignOff(GOOD)).toBe(false);
    expect(hasSignOff(`${GOOD}\n\nSigned-off-by: A Person`)).toBe(false);
  });

  it("knows bot authors by type, login or name", () => {
    expect(isBot({ authorType: "Bot" })).toBe(true);
    expect(isBot({ authorLogin: "dependabot[bot]" })).toBe(true);
    expect(
      isBot({ authorLogin: null, authorName: "github-actions[bot]" }),
    ).toBe(true);
    expect(
      isBot({
        authorType: "User",
        authorLogin: "someone",
        authorName: "Someone",
      }),
    ).toBe(false);
  });
});

describe("checkCommits", () => {
  const commit = (over: Record<string, unknown>) => ({
    sha: "4ffe04723bb8289b",
    message: SIGNED,
    verified: true,
    authorLogin: "someone",
    authorName: "Someone",
    authorType: "User",
    ...over,
  });

  it("passes signed, signed-off commits that follow the pattern", () => {
    expect(checkCommits([commit({}), commit({ sha: "b" })])).toEqual([]);
  });

  it("reports a missing sign-off, a missing signature and the message problems, per commit", () => {
    const [f] = checkCommits([commit({ message: GOOD, verified: false })]);
    expect(f.subject).toBe("docs(readme): bring the app README up to date");
    expect(f.problems).toHaveLength(2);
    expect(f.problems[0]).toMatch(/Signed-off-by/);
    expect(f.problems[1]).toMatch(/verify/);
    expect(
      checkCommits([commit({ message: "Fix stuff" })])[0].problems.length,
    ).toBeGreaterThan(1);
  });

  it("skips bot commits such as the Dependency security workflow's", () => {
    const bot = commit({
      message: "chore(deps): apply npm audit fix",
      verified: false,
      authorLogin: "github-actions[bot]",
      authorType: "Bot",
    });
    expect(checkCommits([bot])).toEqual([]);
  });
});

describe("checkGuideDate", () => {
  const guide = (date: string, rows: string[] = [date]) =>
    `# Contributing\n\n**Last updated:** ${date}\n\n## Changes to this guide\n\n| Date | Change |\n| --- | --- |\n${rows.map((r) => `| ${r} | x |`).join("\n")}\n`;

  it("accepts a new date with its row, and a first version", () => {
    expect(
      checkGuideDate(
        guide("2026-11-28"),
        guide("2026-12-01", ["2026-12-01", "2026-11-28"]),
      ),
    ).toEqual([]);
    expect(checkGuideDate(null, guide("2026-11-28"))).toEqual([]);
  });

  it("rejects an unchanged or earlier date", () => {
    expect(checkGuideDate(guide("2026-11-28"), guide("2026-11-28"))[0]).toMatch(
      /not later/,
    );
    expect(checkGuideDate(guide("2026-11-28"), guide("2026-11-27"))[0]).toMatch(
      /not later/,
    );
  });

  it("rejects a missing or impossible date, and a missing history row", () => {
    expect(checkGuideDate(null, "# Contributing\n")[0]).toMatch(/Last updated/);
    expect(checkGuideDate(null, guide("2026-02-30"))[0]).toMatch(/real date/);
    expect(
      checkGuideDate(null, guide("2026-11-28", ["2026-11-01"]))[0],
    ).toMatch(/Add a row/);
  });
});

describe("checkPrTitle", () => {
  it("accepts SMS-<n> | <Kind>: <Title> and the workflow's kindless title", () => {
    expect(
      checkPrTitle(
        "SMS-042 | Documentation: Docs Refresh and Realtime Database Deploy Script",
      ),
    ).toBeNull();
    expect(
      checkPrTitle("SMS-041 | Feature Implementation: Schedule Page Tour"),
    ).toBeNull();
    expect(checkPrTitle("SMS-1000 | Tooling Fix: 3 Scripts")).toBeNull();
    expect(checkPrTitle("SMS-030 | Dependency Security Updates")).toBeNull();
  });

  it("rejects a missing prefix, an unknown kind and a lowercase title", () => {
    expect(checkPrTitle("Docs refresh")).toMatch(/SMS-<number>/);
    expect(checkPrTitle("SMS-42 | Documentation: X")).toMatch(/SMS-<number>/);
    expect(checkPrTitle("SMS-043 | Docs: X")).toMatch(/kind/);
    expect(checkPrTitle("SMS-043 | Schedule Page Tour")).toMatch(/kind/);
    expect(checkPrTitle("SMS-043 | Bug Fix: fix the tour")).toMatch(/capital/);
  });
});

describe("CONTRIBUTING.md and its wiring", () => {
  it("has a real Last updated date with a history row", () => {
    const date = guideDate(contributing);
    expect(date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(checkGuideDate(null, contributing)).toEqual([]);
  });

  it("names only npm scripts that package.json has", () => {
    const named = scriptsNamedIn(contributing);
    expect(named.length).toBeGreaterThan(5);
    const missing = named.filter((s) => !(s in packageJson.scripts));
    expect(missing).toEqual([]);
  });

  it("lists every allowed commit type and pull request kind", () => {
    for (const t of [
      "feat",
      "fix",
      "docs",
      "refactor",
      "test",
      "chore",
      "perf",
      "build",
      "ci",
    ]) {
      expect(contributing).toContain(`\`${t}\``);
    }
    for (const k of [
      "Feature Implementation",
      "Bug Sweep",
      "Tooling Fix",
      "Documentation",
    ]) {
      expect(contributing).toContain(k);
    }
  });

  it("runs the same checks from the hook, the workflow and the Version check", () => {
    expect(hook).toContain('contribution-checks.mjs" message');
    expect(workflow).toContain("contribution-checks.mjs commits");
    expect(workflow).toContain("contribution-checks.mjs guide");
    expect(versionCheck).toContain("contribution-checks.mjs title");
  });
});
