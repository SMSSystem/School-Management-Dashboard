import { describe, expect, it } from "vitest";
import workflowRaw from "../../../../.github/workflows/maintenance-reminders.yml?raw";
import bodyRaw from "../../../../.github/maintenance/submission-sweep-reminder.md?raw";
import docRaw from "../../../docs/maintenance/RECURRING_TASKS.md?raw";

// .github/workflows/maintenance-reminders.yml (docs/maintenance/RECURRING_TASKS.md; owner, 2026-12-14): a monthly
// issue reminding someone to run the submission files sweep. It only reminds: no secrets, no project code, no Firebase.

const workflow = workflowRaw.split("\r\n").join("\n");
const body = bodyRaw.split("\r\n").join("\n");
// The workflow without its comment lines, so its header may say what it never does.
const steps = workflow
  .split("\n")
  .filter((line) => !line.trimStart().startsWith("#"))
  .join("\n");

describe("the maintenance reminders workflow", () => {
  it("runs on the 1st of each month, and by hand", () => {
    expect(workflow).toContain('- cron: "17 13 1 * *"');
    expect(workflow).toContain("  workflow_dispatch:");
  });

  it("may only read the code and write issues, and uses no secret", () => {
    expect(workflow).toContain(
      "permissions:\n  contents: read\n  issues: write\n\nconcurrency:",
    );
    expect(workflow).not.toContain("secrets.");
    expect(workflow).toContain("GH_TOKEN: ${{ github.token }}");
    expect(workflow).toContain("persist-credentials: false");
  });

  it("never installs or runs project code", () => {
    expect(steps).not.toMatch(/\bnpm\b|\bnode\b|setup-node/);
    expect(workflow).toContain("sparse-checkout: .github/maintenance");
  });

  it("comments on an open reminder instead of opening a second one", () => {
    const find = workflow.indexOf("gh issue list");
    expect(find).toBeGreaterThan(-1);
    expect(workflow.indexOf("gh issue comment")).toBeGreaterThan(find);
    expect(workflow.indexOf("gh issue create")).toBeGreaterThan(find);
    expect(workflow).toContain('if [ -n "$open" ]; then');
    expect(workflow).toContain(
      'TITLE: "Monthly: run the submission files sweep"',
    );
    expect(workflow).toContain("--label maintenance");
    expect(workflow).toContain(
      "--body-file .github/maintenance/submission-sweep-reminder.md",
    );
  });
});

describe("the reminder's checklist", () => {
  it("starts with the dry run, and asks for --live only after it", () => {
    const dry = body.indexOf(
      "`node scripts/sweep-submission-files.mjs --key=<path>`",
    );
    expect(dry).toBeGreaterThan(-1);
    expect(body.indexOf("--live")).toBeGreaterThan(dry);
    expect(body).toContain("never commit the key");
  });

  it("names no key file or school", () => {
    expect(body).not.toContain("service-account.json");
    expect(body).not.toMatch(/institutions\/[A-Za-z0-9]/);
  });

  it("is described on the recurring tasks page", () => {
    expect(docRaw).toContain(".github/workflows/maintenance-reminders.yml");
    expect(docRaw).toContain("Monthly: run the submission files sweep");
  });
});
