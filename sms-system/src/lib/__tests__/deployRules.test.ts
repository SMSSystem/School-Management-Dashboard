import { describe, expect, it } from "vitest";
import {
  DEPLOY_RULES_MAX_BYTES,
  deployRulesText,
  shortenRuleNames,
  stripRuleComments,
} from "../../../scripts/stripRulesLogic.mjs";
import rulesRaw from "../../../firestore.rules?raw";
import firebaseJsonRaw from "../../../firebase.json?raw";
import packageJsonRaw from "../../../package.json?raw";
import helpersRaw from "../../../rules-tests/helpers.ts?raw";

// The Firestore rules are deployed without their whole-line comments and with their own names shortened
// (scripts/stripRulesLogic.mjs): Firebase refuses a ruleset source over 256 KB, which firestore.rules passed in PR W2a,
// and a release whose compiled rules pass 256,000 bytes, which SC-C1 passed (2026-12-24). Both stay in firestore.rules.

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

  it("keeps the deployed copy under the limit set for Firebase's compiled-rules limit", () => {
    const bytes = new TextEncoder().encode(deployRulesText(rulesRaw)).length;
    // About 1.55 compiled bytes per byte of the shortened copy: 161,000 ≈ 250,000 compiled, under 256,000.
    expect(DEPLOY_RULES_MAX_BYTES * 1.55).toBeLessThan(256_000);
    expect(bytes).toBeLessThan(DEPLOY_RULES_MAX_BYTES);
  });
});

describe("shortenRuleNames", () => {
  const sample = [
    "function isOwner(institutionId, studentId) {",
    "  let owner = get(/databases/$(database)/documents/institutions/$(institutionId)/students/$(studentId)).data;",
    "  return owner.studentId == studentId && request.auth.uid == 'studentId';",
    "}",
    "match /institutions/{institutionId}/students/{studentId} {",
    "  allow read: if isOwner(institutionId, studentId) && resource.data.institutionId == institutionId;",
    "}",
    "match /{path=**}/x/{id} { allow read: if path('/a/' + id) != null; }",
  ].join("\n");
  const { text, names } = shortenRuleNames(sample);

  it("shortens the rules' own names everywhere they're used", () => {
    expect(Object.keys(names).sort()).toEqual(
      ["institutionId", "isOwner", "owner", "studentId"].sort(),
    );
    for (const full of Object.keys(names)) {
      expect(text).not.toMatch(new RegExp(`(^|[^./\\w'])${full}\\b`));
    }
    expect(text).toContain(`function ${names.isOwner}(`);
    expect(text).toContain(`{${names.institutionId}}`);
    expect(text).toContain(`$(${names.studentId})`);
  });

  it("keeps fields, path segments, strings and words of the language", () => {
    expect(text).toContain(".studentId == ");
    expect(text).toContain("resource.data.institutionId == ");
    expect(text).toContain("/institutions/");
    expect(text).toContain("/students/");
    expect(text).toContain("'studentId'");
    expect(text).toContain("$(database)");
    expect(text).toContain("{path=**}");
    expect(text).toContain("path('/a/'");
    expect(text).toContain("request.auth.uid");
  });

  it("gives the same copy every time, with short names that clash with nothing", () => {
    expect(shortenRuleNames(sample).text).toBe(text);
    const shorts = Object.values(names);
    expect(new Set(shorts).size).toBe(shorts.length);
    for (const short of shorts)
      expect(sample).not.toMatch(new RegExp(`\\b${short}\\b`));
  });

  it("skips a comment after code, even with a quote in it", () => {
    const withComment = [
      "function isOwner(studentId) {",
      "  return studentId != null; // don't rename studentId here",
      "}",
      "match /a/{studentId} { allow read: if isOwner(studentId); }",
    ].join("\n");
    const out = shortenRuleNames(withComment);
    expect(out.text).toContain("// don't rename studentId here");
    expect(out.text).toContain(
      `if ${out.names.isOwner}(${out.names.studentId});`,
    );
  });

  it("never renames a type word such as set", () => {
    const withSet = "function isSet(set) { return set is set; }";
    const out = shortenRuleNames(withSet);
    expect(out.names.set).toBeUndefined();
    expect(out.text).toContain("return set is set;");
  });

  it("shortens firestore.rules without touching its strings or fields", () => {
    const stripped = stripRuleComments(rulesRaw);
    const strings = (t: string) => t.match(/'[^']*'/g) ?? [];
    const fields = (t: string) => t.match(/\.[A-Za-z_]\w*/g) ?? [];
    expect(strings(deployRulesText(rulesRaw))).toEqual(strings(stripped));
    expect(fields(deployRulesText(rulesRaw))).toEqual(fields(stripped));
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
    expect(helpersRaw).toContain("rules: deployRulesText(readFileSync(");
  });
});
