import { describe, expect, it } from "vitest";
import faqSrc from "../content/faq.ts?raw";
import { DEMO_URL, faq, importData, nav } from "../content";

// The FAQ's copy (LANDING_REDESIGN_SPEC.md 7.2, LR10, LR21, LR23, LR43). The answers stay within what the page already
// claims; content/faq.ts names each source.

const answers = faq.items.map((i) => i.a);

describe("the FAQ", () => {
  it("has six to eight questions, each a question", () => {
    expect(faq.items.length).toBeGreaterThanOrEqual(6);
    expect(faq.items.length).toBeLessThanOrEqual(8);
    for (const { q } of faq.items) expect(q, q).toMatch(/^[A-Z].*\?$/);
    expect(new Set(faq.items.map((i) => i.q)).size).toBe(faq.items.length);
  });

  it("gives no figures, prices or promises it cannot keep", () => {
    for (const a of answers) {
      expect(a, a).not.toMatch(/\d/);
      expect(a, a).not.toMatch(/price|pricing|cost|fee|\bfree\b|\$/i);
      expect(a, a).not.toMatch(/all or nothing/i);
      // No promise of help with the move (LR21).
      expect(a, a).not.toMatch(
        /\b(we|our team)\b[^.]*\b(move|migrat|transfer|import)/i,
      );
    }
  });

  it("says offline registers keep working only for staff already signed in, never that one opens offline", () => {
    const item = faq.items.find((i) => /internet drops/.test(i.q));
    expect(item?.a).toContain("already signed in");
    expect(item?.a).toContain("the day's registers");
    expect(item?.a).not.toMatch(/open a register|with no connection/i);
  });

  it("describes imports as the Import section does", () => {
    const item = faq.items.find((i) => /existing records/.test(i.q));
    expect(item?.a).toContain("Every row is checked before anything is saved.");
    expect(importData.body).toContain(
      "Every row is checked before anything is saved.",
    );
    expect(item?.link?.href).toBe("#import");
  });

  it("links only to the demo and the Import section, each link inside its answer once", () => {
    const links = faq.items.flatMap((i) => (i.link ? [i] : []));
    expect(links.map((i) => i.link!.href)).toEqual([DEMO_URL, "#import"]);
    for (const { a, link } of links)
      expect(a.split(link!.text)).toHaveLength(2);
  });

  it("keeps the getting-started answer marked for the owner until the contact route is in", () => {
    expect(faqSrc.match(/OWNER REVIEW/g)).toHaveLength(1);
    const lines = faqSrc.split("\n");
    const marker = lines.findIndex((l) => l.includes("OWNER REVIEW"));
    expect(lines[marker - 1]).toContain('"How do we get started?"');
  });

  it("is the last menu link", () => {
    expect(nav[nav.length - 1]).toEqual({ label: "FAQ", href: "#faq" });
  });
});
