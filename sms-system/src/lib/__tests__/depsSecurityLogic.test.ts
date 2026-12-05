import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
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
} from "../../../../.github/scripts/depsSecurityLogic.mjs";
import workflowFile from "../../../../.github/workflows/dependency-security.yml?raw";

// The dependency security workflow (.github/workflows/dependency-security.yml, sms-system/docs/VERSIONING.md): what
// `npm audit fix` fixed, what is left, the changelog bullets and the pull request body. The reports below follow the
// shape `npm audit --json` gives (npm 7 and later).

// npm gives each advisory an id (`source`) and a URL; titles can repeat, so tests that need two with one title pass ids.
const advisory = (title: string, severity: string, source?: number) => ({
  title,
  severity,
  ...(source === undefined ? {} : { source }),
  url: `https://github.com/advisories/${source ?? encodeURIComponent(title)}`,
});

const before = {
  vulnerabilities: {
    zod: {
      severity: "high",
      isDirect: true,
      via: [advisory("Zod can exhaust memory", "high")],
      nodes: ["node_modules/zod"],
      fixAvailable: true,
    },
    vite: {
      severity: "moderate",
      isDirect: true,
      via: [advisory("Vite path issue", "moderate")],
      nodes: ["node_modules/vite"],
      fixAvailable: true,
    },
    minimatch: {
      severity: "moderate",
      isDirect: false,
      via: [advisory("minimatch ReDoS", "moderate")],
      nodes: ["node_modules/minimatch"],
      fixAvailable: true,
    },
    // A dependent, listed only because of minimatch: not vulnerable itself.
    eslint: {
      severity: "moderate",
      isDirect: true,
      via: ["minimatch"],
      nodes: ["node_modules/eslint"],
      fixAvailable: true,
    },
    "@grpc/grpc-js": {
      severity: "high",
      isDirect: false,
      via: [advisory("grpc-js certificates", "high")],
      nodes: ["node_modules/@grpc/grpc-js"],
      fixAvailable: {
        name: "firebase",
        version: "9.14.0",
        isSemVerMajor: true,
      },
    },
    firebase: {
      severity: "high",
      isDirect: true,
      via: ["@grpc/grpc-js"],
      nodes: ["node_modules/firebase"],
      fixAvailable: {
        name: "firebase",
        version: "9.14.0",
        isSemVerMajor: true,
      },
    },
  },
};

const after = {
  vulnerabilities: {
    "@grpc/grpc-js": before.vulnerabilities["@grpc/grpc-js"],
    firebase: before.vulnerabilities.firebase,
  },
};

const lockAfter = {
  packages: {
    "node_modules/zod": { version: "4.6.6" },
    "node_modules/vite": { version: "8.1.6", dev: true },
    "node_modules/minimatch": { version: "10.0.4", dev: true },
  },
};

describe("fixedPackages and remainingPackages", () => {
  it("lists the packages fixed, most severe first, leaving out dependents that were only listed because of them", () => {
    const fixed = fixedPackages(before, after, lockAfter);
    expect(fixed.map((p) => [p.name, p.version, p.dev])).toEqual([
      ["zod", "4.6.6", false],
      ["minimatch", "10.0.4", true],
      ["vite", "8.1.6", true],
    ]);
    expect(fixed[0].titles).toEqual(["Zod can exhaust memory"]);
  });

  it("lists what is left with the reason, never suggesting a breaking change as an upgrade to make", () => {
    const left = remainingPackages(after);
    expect(left.map((p) => p.name)).toEqual(["@grpc/grpc-js"]);
    expect(left[0].reason).toMatch(/^fix by hand: .*firebase 9\.14\.0/);
  });

  it("shows both versions of a package installed twice, in a way a list of packages can't misread", () => {
    const twice = {
      vulnerabilities: {
        "body-parser": {
          severity: "high",
          via: [advisory("body-parser DoS", "high")],
          nodes: [
            "node_modules/body-parser",
            "node_modules/express/node_modules/body-parser",
          ],
        },
      },
    };
    const lock = {
      packages: {
        "node_modules/body-parser": { version: "2.4.0", dev: true },
        "node_modules/express/node_modules/body-parser": {
          version: "1.20.9",
          dev: true,
        },
      },
    };
    expect(fixedPackages(twice, {}, lock)[0]).toMatchObject({
      version: "2.4.0/1.20.9",
      dev: true,
    });
  });

  it("counts only packages with an advisory of their own", () => {
    expect(vulnerabilityCount(before)).toBe(4);
    expect(vulnerabilityCount({})).toBe(0);
  });
});

// tar after an update that closed one of its two advisories (as with tar 7.5.24 on 2 December 2026).
const tarBefore = {
  vulnerabilities: {
    tar: {
      severity: "high",
      via: [
        advisory("tar path traversal", "high"),
        advisory("tar symlink race", "moderate"),
      ],
      nodes: ["node_modules/tar"],
      fixAvailable: true,
    },
  },
};
const tarAfter = {
  vulnerabilities: {
    tar: {
      severity: "moderate",
      via: [advisory("tar symlink race", "moderate")],
      nodes: ["node_modules/tar"],
      fixAvailable: false,
    },
  },
};
const tarLock = { packages: { "node_modules/tar": { version: "7.5.24" } } };

describe("partlyFixedPackages and fixCount", () => {
  it("counts a package that lost some of its advisories, with the ones that went away", () => {
    const partly = partlyFixedPackages(tarBefore, tarAfter, tarLock);
    expect(partly).toEqual([
      {
        name: "tar",
        severity: "moderate",
        titlesFixed: ["tar path traversal"],
        version: "7.5.24",
        dev: false,
      },
    ]);
    // It is not fixed: it stays under Still open.
    expect(fixedPackages(tarBefore, tarAfter, tarLock)).toEqual([]);
    expect(remainingPackages(tarAfter).map((p) => p.name)).toEqual(["tar"]);
    expect(fixCount({ fixed: [], partlyFixed: partly })).toBe(1);
  });

  it("gives the version of the copy that was updated, not of a copy still vulnerable (minimatch, SMS-069)", () => {
    const report = (ids: number[], nodes: string[]) => ({
      vulnerabilities: {
        minimatch: {
          severity: "moderate",
          via: ids.map((id) =>
            advisory(`minimatch advisory ${id}`, "moderate", id),
          ),
          nodes,
          fixAvailable: false,
        },
      },
    });
    const lock = {
      packages: {
        "node_modules/minimatch": { version: "11.0.10", dev: true },
        "node_modules/glob/node_modules/minimatch": {
          version: "9.0.9",
          dev: true,
        },
      },
    };
    const both = [
      "node_modules/minimatch",
      "node_modules/glob/node_modules/minimatch",
    ];
    const old = ["node_modules/glob/node_modules/minimatch"];
    expect(
      partlyFixedPackages(report([166, 140], both), report([140], old), lock),
    ).toEqual([
      {
        name: "minimatch",
        severity: "moderate",
        titlesFixed: ["minimatch advisory 166"],
        version: "11.0.10",
        dev: true,
      },
    ]);
  });

  it("doesn't count a package with the same advisories, or one that left the list (that is fixed)", () => {
    expect(partlyFixedPackages(tarAfter, tarAfter, tarLock)).toEqual([]);
    expect(partlyFixedPackages(before, after, lockAfter)).toEqual([]);
    expect(
      fixCount({
        fixed: fixedPackages(before, after, lockAfter),
        partlyFixed: [],
      }),
    ).toBe(3);
  });

  it("tells advisories apart by their id, so one of two with the same title going away still counts", () => {
    const report = (ids: number[]) => ({
      vulnerabilities: {
        minimatch: {
          severity: "high",
          via: ids.map((id) =>
            advisory("Regular Expression Denial of Service", "high", id),
          ),
          nodes: ["node_modules/minimatch"],
          fixAvailable: false,
        },
      },
    });
    const lock = {
      packages: { "node_modules/minimatch": { version: "9.0.9", dev: true } },
    };
    expect(
      partlyFixedPackages(report([101, 102]), report([102]), lock),
    ).toEqual([
      {
        name: "minimatch",
        severity: "high",
        titlesFixed: ["Regular Expression Denial of Service"],
        version: "9.0.9",
        dev: true,
      },
    ]);
    expect(
      partlyFixedPackages(report([101, 102]), report([101, 102]), lock),
    ).toEqual([]);
  });

  it("is zero when npm audit fix only moved packages within their ranges", () => {
    expect(
      fixCount({
        fixed: fixedPackages(after, after, lockAfter),
        partlyFixed: partlyFixedPackages(after, after, lockAfter),
      }),
    ).toBe(0);
  });
});

describe("auditError", () => {
  it("tells a failed audit from a report, so an outage never reads as 'nothing to fix'", () => {
    expect(
      auditError({
        error: {
          code: "ENOAUDIT",
          summary: "audit endpoint returned an error",
        },
      }),
    ).toBe(true);
    expect(auditError({})).toBe(true);
    expect(auditError(null)).toBe(true);
    expect(auditError(before)).toBe(false);
    expect(
      auditError({
        vulnerabilities: {},
        metadata: { vulnerabilities: { total: 0 } },
      }),
    ).toBe(false);
  });

  it("makes the workflow's script exit 1 on an error report", () => {
    const dir = mkdtempSync(join(tmpdir(), "deps-audit-"));
    const report = join(dir, "audit.json");
    writeFileSync(report, JSON.stringify({ error: { code: "ENOAUDIT" } }));
    const script = resolve(
      __dirname,
      "../../../../.github/scripts/deps-security.mjs",
    );
    let status = 0;
    try {
      execFileSync(process.execPath, [script, "count", report], {
        stdio: "pipe",
      });
    } catch (err) {
      status = (err as { status: number }).status;
    }
    expect(status).toBe(1);
    writeFileSync(report, JSON.stringify(before));
    expect(
      execFileSync(process.execPath, [script, "count", report], {
        encoding: "utf8",
      }).trim(),
    ).toBe("4");
  });

  it("makes the fixed count exit 1 on an error report too, and print the count otherwise", () => {
    const dir = mkdtempSync(join(tmpdir(), "deps-fixed-"));
    const good = join(dir, "before.json");
    const bad = join(dir, "after.json");
    writeFileSync(good, JSON.stringify(before));
    writeFileSync(bad, JSON.stringify({ error: { code: "ENOAUDIT" } }));
    const script = resolve(
      __dirname,
      "../../../../.github/scripts/deps-security.mjs",
    );
    let status = 0;
    try {
      execFileSync(process.execPath, [script, "fixed", good, bad], {
        stdio: "pipe",
      });
    } catch (err) {
      status = (err as { status: number }).status;
    }
    expect(status).toBe(1);
    writeFileSync(bad, JSON.stringify(before));
    expect(
      execFileSync(process.execPath, [script, "fixed", good, bad], {
        encoding: "utf8",
      }).trim(),
    ).toBe("0");
  });
});

describe("advisory titles in the pull request", () => {
  it("can't notify a GitHub user: an @name is broken with a zero-width space", () => {
    const report = {
      vulnerabilities: {
        pkg: {
          severity: "low",
          via: [advisory("Reported by @someone in @org/pkg", "low")],
          nodes: ["node_modules/pkg"],
        },
      },
    };
    const [fixed] = fixedPackages(report, {}, {});
    expect(fixed.titles).toEqual(["Reported by @​someone in @​org/pkg"]);
    expect(fixed.titles[0]).not.toMatch(/@[a-z]/);
  });
});

describe("securityBullets", () => {
  it("names each package the app ships, and groups the build and test tools in one bullet", () => {
    expect(securityBullets(fixedPackages(before, after, lockAfter))).toEqual([
      "Updated zod to 4.6.6, fixing a high-severity security issue.",
      "Updated build and test tools to fix known security issues: minimatch 10.0.4, vite 8.1.6.",
    ]);
  });

  it("says a partly fixed package fixed some of its issues, and groups partly fixed tools with the rest", () => {
    const partly = partlyFixedPackages(tarBefore, tarAfter, tarLock);
    expect(securityBullets([], partly)).toEqual([
      "Updated tar to 7.5.24, fixing some of its known security issues.",
    ]);
    const tool = [{ ...partly[0], dev: true }];
    expect(securityBullets([], tool)).toEqual([
      "Updated build and test tools to fix known security issues: tar 7.5.24.",
    ]);
  });
});

describe("addUnreleasedBullets", () => {
  const head = "# Changelog\n\n**Current version:** v2.57.0\n\n";
  const tail = "## 2.x — data nested\n\n<details>old</details>\n";

  it("replaces 'Nothing yet' with a Security block", () => {
    const raw = `${head}## Unreleased\n\n_Nothing yet._\n\n${tail}`;
    expect(addUnreleasedBullets(raw, ["Updated zod."])).toBe(
      `${head}## Unreleased\n\n**Security**\n\n- Updated zod.\n\n${tail}`,
    );
  });

  it("keeps bullets already under Unreleased, and appends to an existing Security block", () => {
    const raw = `${head}## Unreleased\n\n**Fixed**\n\n- A fix.\n\n**Security**\n\n- Earlier.\n\n${tail}`;
    expect(addUnreleasedBullets(raw, ["Updated zod."])).toBe(
      `${head}## Unreleased\n\n**Fixed**\n\n- A fix.\n\n**Security**\n\n- Earlier.\n- Updated zod.\n\n${tail}`,
    );
  });

  it("adds a Security block after other bullets, and keeps Windows line endings", () => {
    const raw =
      `${head}## Unreleased\n\n**Fixed**\n\n- A fix.\n\n${tail}`.replace(
        /\n/g,
        "\r\n",
      );
    expect(addUnreleasedBullets(raw, ["Updated zod."])).toBe(
      `${head}## Unreleased\n\n**Fixed**\n\n- A fix.\n\n**Security**\n\n- Updated zod.\n\n${tail}`.replace(
        /\n/g,
        "\r\n",
      ),
    );
  });

  it("changes nothing when there is nothing to add, and refuses a changelog with no Unreleased section", () => {
    const raw = `${head}## Unreleased\n\n_Nothing yet._\n\n${tail}`;
    expect(addUnreleasedBullets(raw, [])).toBe(raw);
    expect(() => addUnreleasedBullets(head + tail, ["x"])).toThrow(
      /Unreleased/,
    );
  });
});

describe("prBody", () => {
  it("lists what was fixed and what is left, and says a failed check made it a draft", () => {
    const body = prBody({
      fixed: fixedPackages(before, after, lockAfter),
      remaining: remainingPackages(after),
      checks: { "npm test": true, "npm run build": false },
    });
    expect(body).toContain("## Fixed (3)");
    expect(body).toContain(
      "**zod** 4.6.6 (high, runtime dependency): Zod can exhaust memory",
    );
    expect(body).toContain("## Still open (1)");
    expect(body).toContain("❌ `npm run build`");
    expect(body).toContain("this pull request is a draft");
    expect(body).toContain("It never merges");
    expect(body).not.toContain("## Partly fixed");
  });

  it("lists partly fixed packages, and shows the same Still open list as the run's summary", () => {
    const remaining = remainingPackages(tarAfter);
    const body = prBody({
      fixed: [],
      partlyFixed: partlyFixedPackages(tarBefore, tarAfter, tarLock),
      remaining,
      checks: { "npm test": true },
    });
    expect(body).toContain("## Partly fixed (1)");
    expect(body).toContain(
      "**tar** 7.5.24 (moderate, runtime dependency): tar path traversal",
    );
    expect(body).toContain(stillOpenMarkdown(remaining));
    expect(stillOpenMarkdown([])).toContain(
      "Nothing: every alert with a fix is fixed.",
    );
  });
});

// The workflow as the checks below read it: LF line endings. A Windows checkout with core.autocrlf gives CRLF, and a
// pattern such as /^permissions:\n/ would then fail on the owner's machine while passing on GitHub's Linux runner.
const normalise = (text: string) => text.replace(/\r\n/g, "\n");
const lfFile = normalise(workflowFile);
const crlfFile = lfFile.replace(/\n/g, "\r\n");

// The workflow's jobs, as text: everything from "  <name>:" up to the next job (two-space keys under `jobs:`).
function jobText(workflow: string, name: string): string {
  const lines = workflow.split("\n");
  const from = lines.findIndex((l) => l === `  ${name}:`);
  if (from === -1) throw new Error(`no job ${name}`);
  let to = lines.findIndex((l, i) => i > from && /^ {2}[a-z][\w-]*:$/.test(l));
  if (to === -1) to = lines.length;
  return lines.slice(from, to).join("\n");
}

// Every check runs on both line endings, so one that only works with LF fails here first.
describe.each([
  ["LF", lfFile],
  ["CRLF", crlfFile],
])("the workflow (%s)", (_endings, file) => {
  const workflow = normalise(file);
  const token = jobText(workflow, "token");
  const prepare = jobText(workflow, "prepare");
  const publish = jobText(workflow, "publish");

  it("is read with LF line endings whatever the checkout gave", () => {
    expect(workflow).not.toContain("\r");
  });

  it("never forces breaking upgrades and never merges", () => {
    expect(workflow).not.toMatch(/audit fix[^\n]*--force/);
    expect(workflow).not.toMatch(/gh pr merge|auto-merge|--auto/);
    expect(prepare).toContain("npm audit fix");
  });

  it("fails the run when an audit report is an error: the count and the fixed count are never excused with || true", () => {
    const counts = prepare
      .split("\n")
      .filter((l) => /deps-security\.mjs (count|fixed) /.test(l));
    expect(counts).toHaveLength(2);
    for (const line of counts) expect(line).not.toContain("|| true");
  });

  it("publishes only when something was fixed or partly fixed, and lists what is still open when it doesn't", () => {
    expect(prepare).toContain(
      'fixed=$(node ../.github/scripts/deps-security.mjs fixed "$RUNNER_TEMP/before.json" "$RUNNER_TEMP/after.json")',
    );
    const remaining =
      'node ../.github/scripts/deps-security.mjs remaining "$RUNNER_TEMP/after.json" >> "$GITHUB_STEP_SUMMARY"';
    const zero = prepare.indexOf('elif [ "$fixed" = "0" ]; then');
    const publish = prepare.indexOf('echo "changed=true"');
    expect(zero).toBeGreaterThan(-1);
    expect(zero).toBeLessThan(publish);
    expect(prepare.slice(zero, publish)).toContain('echo "changed=false"');
    // Still open goes to the summary in both changed=false branches, and not when publishing: the pull request's
    // description, which the summary gets later, already has it.
    const unchanged = prepare.indexOf("git diff --quiet -- package.json");
    expect(prepare.slice(unchanged, zero)).toContain(remaining);
    expect(prepare.slice(zero, publish)).toContain(remaining);
    expect(prepare.split(remaining)).toHaveLength(3);
    expect(prepare.slice(publish)).not.toContain(remaining);
    expect(prepare).toContain(
      "npm audit fix changed the lockfile but fixed no advisory, so nothing is published.",
    );
  });

  it("keeps the token away from package code: only the token check and publish see it, and publish runs no project code", () => {
    expect(prepare).not.toContain("secrets.");
    expect(token).toContain("secrets.DEPS_PR_TOKEN");
    expect(publish).toContain("secrets.DEPS_PR_TOKEN");
    expect(token).not.toMatch(/checkout|npm|node /);
    // Commands, not comments or the commit message: no Node set-up and no line that runs npm, npx or node.
    expect(publish).not.toContain("actions/setup-node@");
    expect(publish).not.toMatch(/^\s*(npm|npx|node)\s/m);
    expect(publish).not.toMatch(/\$\((npm|npx|node)\s/);
    expect(publish).not.toMatch(/run:\s*(npm|npx|node)\s/);
    expect(
      workflow.match(/^permissions:\n {2}contents: read$/m),
    ).not.toBeNull();
  });

  it("publishes only the three files it expects, with git hooks off", () => {
    expect(publish).toContain(
      'expected="CHANGELOG.md body.md package-lock.json package.json"',
    );
    expect(publish).toContain(
      "git add CHANGELOG.md sms-system/package.json sms-system/package-lock.json",
    );
    expect(publish).toMatch(
      /git -c core\.hooksPath=\/dev\/null commit --no-verify/,
    );
    expect(publish).toMatch(
      /git -c core\.hooksPath=\/dev\/null push --no-verify/,
    );
    expect(prepare).toContain("persist-credentials: false");
    expect(publish).toContain("persist-credentials: false");
  });

  it("pins every action by commit, and marks a passing rerun ready again", () => {
    for (const line of workflow.split("\n").filter((l) => /uses:/.test(l)))
      expect(line).toMatch(/uses: actions\/[\w-]+@[0-9a-f]{40} # v\d/);
    expect(publish).toContain('else gh pr ready "$existing"; fi');
    // It already succeeds when nothing has to change, so a failure must show.
    expect(publish).not.toMatch(/gh pr ready[^\n]*\|\| true/);
    // A second upload in the same run (Re-run all jobs) replaces the first instead of failing.
    expect(prepare).toContain("overwrite: true");
  });

  it("updates an open pull request with the token's own scope: gh pr edit would need read:org", () => {
    expect(publish).not.toMatch(/^\s*gh pr edit/m);
    expect(publish).toContain(
      'gh api --method PATCH "repos/$GITHUB_REPOSITORY/pulls/$existing" -F body=@"$body" --silent',
    );
    // An edit starts the Version check again, so an unchanged description isn't sent.
    expect(publish).toContain('if [ "$current" != "$(cat "$body")" ]; then');
  });

  it("pushes to an open pull request on a schedule only when the packages, the version or the changelog changed", () => {
    expect(publish).toContain(
      [
        "          push=true",
        '          if [ -n "$existing" ] && [ "$GITHUB_EVENT_NAME" = "schedule" ] \\',
        '            && git fetch --depth=1 origin "$BRANCH" \\',
        "            && git diff --quiet FETCH_HEAD -- sms-system/package.json sms-system/package-lock.json \\",
        "            && git diff --quiet -I '^\\*\\*Current version:' -I '^<summary>' FETCH_HEAD -- CHANGELOG.md; then",
        "            push=false",
        "          fi",
      ].join("\n"),
    );
    // The open pull request is looked up, and the push decided, before the branch is touched.
    const order = [
      "existing=$(gh pr list",
      "push=true",
      'if [ "$push" = "true" ]; then\n            git config',
      "push --no-verify --force",
    ].map((text) => publish.indexOf(text));
    expect(order).not.toContain(-1);
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it("runs every day off the hour, when GitHub is less busy", () => {
    expect(workflow.match(/cron: .*/g)).toEqual(['cron: "23 6 * * *"']);
  });
});
