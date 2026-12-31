import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import ViewerToolbar from "../../components/documentViewer/ViewerToolbar";
import ShortcutsDialog from "../../components/documentViewer/ShortcutsDialog";

// The document viewer's toolbar and "?" list as HTML (DOCUMENT_VIEWER_SPEC.md sections 9.2, 9.3 and 12.3): the repo
// has no DOM test library, so each is rendered on the server and its names, states and Tab stops are checked.

describe("the toolbar (sections 9.2 and 12.3, DV17)", () => {
  const html = renderToStaticMarkup(
    createElement(ViewerToolbar, {
      label: "Page and zoom",
      items: [
        { kind: "page", key: "page", page: 3, pages: 12, onGo: () => {} },
        {
          kind: "button",
          key: "fit",
          label: "Fit width",
          pressed: true,
          onPress: () => {},
        },
        { kind: "text", key: "level", text: "100%" },
        {
          kind: "button",
          key: "in",
          label: "Zoom in",
          disabledReason: "Zoomed in as far as it goes",
          onPress: () => {},
        },
      ],
    }),
  );

  it("is parted from the pages by a line: above it on a phone, below it from 768px (DV37)", () => {
    expect(html).toMatch(
      /role="toolbar"[^>]*class="[^"]*\bborder-t\b[^"]*\bmd:border-t-0\b[^"]*\bmd:border-b\b/,
    );
  });

  it("is one named toolbar with a single Tab stop", () => {
    expect(html).toContain('role="toolbar" aria-label="Page and zoom"');
    expect(html.match(/tabindex="0"/g)).toHaveLength(1);
    expect(html.match(/tabindex="-1"/g)).toHaveLength(2);
  });

  it("shows the page box as Page 3 of 12, named for what it takes", () => {
    expect(html).toContain('aria-label="Page number, 1 to 12"');
    expect(html).toContain('title="Page number, 1 to 12"');
    expect(html).toContain('value="3"');
    expect(html).toContain('inputMode="numeric"');
    expect(html).toContain(">of 12<");
  });

  it("marks the zoom in use as pressed, and a button that can't be pressed with its reason", () => {
    expect(html).toMatch(/title="Fit width" aria-pressed="true"/);
    expect(html).toContain('title="Zoomed in as far as it goes"');
    expect(html).toContain('aria-disabled="true"');
    expect(html).toContain('<span class="sr-only">Zoom in</span>');
  });
});

describe("the shortcut list (section 9.3)", () => {
  it("lists the keys and gestures in a dialog of its own, so Escape closes it first", () => {
    const html = renderToStaticMarkup(
      createElement(ShortcutsDialog, { onClose: () => {} }),
    );
    expect(html).toContain('role="dialog"');
    expect(html).toContain("Keyboard shortcuts");
    expect(html).toContain("<kbd");
    expect(html).toContain("+ or =");
    expect(html).toContain("Swipe left or right");
    expect(html).toContain("no key moves between files");
  });
});
