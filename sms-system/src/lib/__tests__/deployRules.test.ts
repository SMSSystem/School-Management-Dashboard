import { describe, expect, it } from "vitest";
import {
  DEPLOY_RULES_MAX_BYTES,
  stripRuleComments,
} from "../../../scripts/stripRulesLogic.mjs";
import rulesRaw from "../../../firestore.rules?raw";
import firebaseJsonRaw from "../../../firebase.json?raw";
import packageJsonRaw from "../../../package.json?raw";
import helpersRaw from "../../../rules-tests/helpers.ts?raw";

// The Firestore rules are deployed without their whole-line comments (scripts/stripRulesLogic.mjs): Firebase refuses
// a ruleset source over 256 KB, which firestore.rules passed in PR W2a. The comments stay in firestore.rules.

const codeLines = (text: string) =>
  text
    .split(/\r?\n/)
    .filter((line) => !/^\s*\/\//.test(line))
    .map((line) => line.trimEnd())
    .filter((line) => line !== "");

describe("stripRuleComments", () => {
  it("removes whole-line comments and extra blank lines, and keeps code and trailing comments", () => {
    const text = [
      "// header",
      "service cloud.firestore {",
      "",
      "",
      "    // why this check",
      "  allow read: if isParent(); // client-side filtered",
      "  allow write: if path.matches('^a//b$');",
      "}",
    ].join("\r\n");
    expect(stripRuleComments(text)).toBe(
      [
        "service cloud.firestore {",
        "",
        "  allow read: if isParent(); // client-side filtered",
        "  allow write: if path.matches('^a//b$');",
        "}",
        "",
      ].join("\n"),
    );
  });

  it("keeps every line of firestore.rules that isn't only a comment, in order", () => {
    expect(codeLines(stripRuleComments(rulesRaw))).toEqual(codeLines(rulesRaw));
  });

  it("keeps the deployed copy well under Firebase's 256 KB limit", () => {
    const bytes = new TextEncoder().encode(stripRuleComments(rulesRaw)).length;
    expect(DEPLOY_RULES_MAX_BYTES).toBeLessThan(256 * 1024);
    expect(bytes).toBeLessThan(DEPLOY_RULES_MAX_BYTES);
  });
});

describe("the deploy and the rules tests use the stripped copy", () => {
  it("deploys rules-build/firestore.rules, built before every deploy", () => {
    const firestore = JSON.parse(firebaseJsonRaw).firestore;
    expect(firestore.rules).toBe("rules-build/firestore.rules");
    expect(firestore.predeploy).toEqual([
      "node scripts/build-deploy-rules.mjs",
    ]);
  });

  it("builds it before the rules tests, which run the same text", () => {
    expect(JSON.parse(packageJsonRaw).scripts["test:rules"]).toMatch(
      /^node scripts\/build-deploy-rules\.mjs && firebase emulators:exec/,
    );
    expect(helpersRaw).toContain("rules: stripRuleComments(readFileSync(");
  });
});
