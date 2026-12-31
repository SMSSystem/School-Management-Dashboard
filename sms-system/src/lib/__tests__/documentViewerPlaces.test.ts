import { describe, expect, it } from "vitest";
import noteRaw from "../../components/forms/LessonNoteViewModal.tsx?raw";
import planRaw from "../../scenes/(dashboard)/lesson-plans/PlanFilesList.tsx?raw";
import { flat } from "./sourceText";

// Where View appears in V1a (DOCUMENT_VIEWER_SPEC.md section 4, DV33–DV35): a lesson note's file rows and a plan's
// files. The repo has no DOM test library and both need the signed-in user, so their source is checked.

const note = flat(noteRaw);
const plan = flat(planRaw);

describe("a lesson note's file rows (DV34, DV35)", () => {
  it("offer View only for a file the viewer can show, beside Download", () => {
    expect(note).toContain(
      flat("const canView = canViewRecordedType(file.mimeType);"),
    );
    expect(note).toContain(flat("{canView && (<button"));
    expect(note).toContain(flat("onClick={() => download(file)}"));
  });

  it("keep the visible words short and read the file's name after them", () => {
    // The whole name sits in the hidden span: one after visible text gets a space before it ("View : x.pdf").
    expect(note).toContain(
      flat(
        '<span aria-hidden="true">View</span> <span className="sr-only">View: {file.fileName}</span>',
      ),
    );
    expect(note).toContain(
      flat('{downloading ? "Downloading" : "Download"}: {file.fileName}'),
    );
    expect(note).not.toContain(
      flat('<span className="sr-only">: {file.fileName}</span>'),
    );
    expect(note).toContain(flat("title={`View: ${file.fileName}`}"));
    expect(note).toContain(flat("title={`Download: ${file.fileName}`}"));
    expect(note).not.toContain("aria-label={`Download ${file.fileName}`}");
  });

  it("say View opens a dialog, and open it on the pressed file", () => {
    expect(note).toContain(flat('aria-haspopup="dialog"'));
    expect(note).toContain(
      flat(
        "viewer.show(viewable, viewable.findIndex((v) => v.id === file.id))",
      ),
    );
    expect(note).toContain(flat("{viewer.viewer}"));
  });

  it("read the file as Download does, with the same loader and role", () => {
    expect(note).toContain(
      flat(
        'load: () => loadNoteFile(uid ?? "", institutionId ?? "", note.id, file, { role }),',
      ),
    );
  });

  it("put the two buttons side by side, half the width each, on a phone", () => {
    expect(note).toContain(
      flat('<div className="flex w-full gap-2 sm:w-auto">'),
    );
    expect(note).toContain("flex-1 sm:flex-none min-h-11");
  });
});

describe("both places' file buttons", () => {
  it("stay 44px on a touch screen from 768px, a tablet included; only a mouse gets the smaller button", () => {
    expect(note).toContain("md:min-h-0 pointer-coarse:min-h-11");
    expect(plan).toContain("md:min-h-0 pointer-coarse:min-h-11");
  });
});

describe("a plan's files (DV33, DV35)", () => {
  it("open a PDF or photo from its name, with a hidden ', view'", () => {
    expect(plan).toContain(flat("{canViewRecordedType(f.mimeType) ? (<button"));
    expect(plan).toContain(
      flat('<span className="sr-only">{f.fileName}, view</span>'),
    );
    expect(plan).toContain(
      flat('<span aria-hidden="true">{f.fileName}</span>'),
    );
    expect(plan).toContain(flat('aria-haspopup="dialog"'));
  });

  it("show any other file's name as plain text", () => {
    expect(plan).toContain(
      flat('<span className="break-all">{f.fileName}</span>'),
    );
  });

  it("give every file its own Download after the size, hidden when printed", () => {
    expect(plan).toContain(flat("onClick={() => void download(f)}"));
    expect(plan).toContain(flat("title={`Download: ${f.fileName}`}"));
    expect(plan).toMatch(/w-full[^"]*sm:w-auto[^"]*print:hidden/);
    expect(plan.indexOf(flat("formatBytes(f.size)"))).toBeLessThan(
      plan.indexOf(flat("onClick={() => void download(f)}")),
    );
  });

  it("read the file as Download does, through loadPlanFile", () => {
    expect(plan).toContain(
      flat(
        'load: () => loadPlanFile(uid ?? "", institutionId ?? "", planId, file),',
      ),
    );
  });
});
