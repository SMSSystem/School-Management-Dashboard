import { describe, expect, it } from "vitest";
import modalRaw from "../../scenes/(dashboard)/list/gradebook/ColumnCreationModal.tsx?raw";
import bridgeRaw from "../../hooks/useGradebookTourBridge.ts?raw";
import stepsRaw from "../useTourSteps.ts?raw";
import writeRaw from "../../hooks/useDialogWrite.ts?raw";
import editRaw from "../../scenes/(dashboard)/list/gradebook/ColumnEditModal.tsx?raw";
import pageRaw from "../../scenes/(dashboard)/list/gradebook/index.tsx?raw";
import { flat } from "./sourceText";

// The gradebook tour walks through the Add column dialog, which is in the browser's top layer
// (docs/miscellaneous-specs/DIALOGS_SPEC.md). Its card for the five fields is drawn into a layer inside the dialog,
// and the tour bridge keeps the dialog and the tour's step in line. No e2e covers the tour, so these pin the wiring.

describe("the gradebook tour and the Add column dialog", () => {
  it("has five field steps right after the + Column step", () => {
    const steps = flat(stepsRaw);
    const order = [
      "add-column",
      "label",
      "type",
      "maxscore",
      "weight",
      "date",
    ].map((id, i) =>
      steps.indexOf(
        flat(
          i === 0
            ? "'#tour-gradebook-add-column'"
            : `'#tour-columnmodal-${id}'`,
        ),
      ),
    );
    expect(order.every((at) => at > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it("draws the field steps into the dialog's tour layer, and keeps arrow keys for the fields", () => {
    expect(flat(stepsRaw)).toContain(
      flat(
        "export const GRADEBOOK_COLUMN_TOUR_HOST = 'gradebook-column-tour';",
      ),
    );
    expect(flat(modalRaw)).toContain(
      flat("tourHostId={GRADEBOOK_COLUMN_TOUR_HOST}"),
    );
    const steps = flat(stepsRaw);
    for (const field of ["label", "type", "maxscore", "weight", "date"]) {
      const at = steps.indexOf(flat(`'#tour-columnmodal-${field}'`));
      const rest = steps.slice(at, steps.indexOf("showSkip", at));
      expect(rest, field).toContain(
        flat(
          "viewportID: GRADEBOOK_COLUMN_TOUR_HOST, blockKeyboardControl: true,",
        ),
      );
    }
  });

  it("moves on when the dialog opens on + Column, closes it outside the field steps, and steps back if it's closed", () => {
    const bridge = flat(bridgeRaw);
    expect(bridge).toContain(
      flat(
        "if (opened && currentStep === GRADEBOOK_ADD_COLUMN_STEP_INDEX) { setCurrentStep(GRADEBOOK_ADD_COLUMN_STEP_INDEX + 1); }",
      ),
    );
    expect(bridge).toContain(
      flat(
        "} else if (showColumnModal && !onFieldStep) { setShowColumnModal(false); }",
      ),
    );
    expect(bridge).toContain(
      flat(
        "} else if (closed && onFieldStep) { setCurrentStep(columnSaved ? GRADEBOOK_GRID_STEP_INDEX : GRADEBOOK_ADD_COLUMN_STEP_INDEX); }",
      ),
    );
    // only while the gradebook tour runs; a dialog opened in normal use is left alone
    expect(bridge).toContain(
      flat('isNextStepVisible && currentTour === "gradebook";'),
    );
  });
});

describe("saving a column during the tour", () => {
  it("moves on to the grid, the step after the fields; the note is dropped when the dialog next opens", () => {
    const steps = flat(stepsRaw);
    const date = steps.indexOf(flat("'#tour-columnmodal-date'"));
    const grid = steps.indexOf(flat("'#tour-gradebook-grid-header'"));
    expect(date).toBeGreaterThan(-1);
    expect(grid).toBeGreaterThan(date);
    expect(
      steps.slice(date + 1, grid).match(/selector:/g) ?? [],
      "only the grid step's own selector",
    ).toHaveLength(1);
    const bridge = flat(bridgeRaw);
    expect(bridge).toContain(
      flat("const columnSaved = closed && saved.current;"),
    );
    expect(bridge).toContain(
      flat("if (opened || closed) saved.current = false;"),
    );
    expect(flat(pageRaw)).toContain(
      flat("onSaved={() => { noteColumnSaved(); setShowColumnModal(false); }}"),
    );
    expect(flat(modalRaw)).toContain(flat("if (result === 'done') onSaved();"));
  });
});

describe("a column dialog that loses its connection", () => {
  it("can be closed while saving, but a write can't be started offline", () => {
    const write = flat(writeRaw);
    expect(write).toContain(flat("locked: saving && !offline"));
    const add = flat(modalRaw);
    expect(add).toContain(flat("busy={locked}"));
    expect(add).toContain(flat("if (submitting || offline) return;"));
    expect(add).toContain(
      flat('<button type="submit" disabled={submitting || offline}'),
    );
    expect(add).toContain(flat("onClick={onClose} disabled={locked}"));
    const edit = flat(editRaw);
    expect(edit).toContain(flat("busy={locked}"));
    expect(edit).toContain(flat("if (offline) return;"));
    expect(edit).toContain(
      flat("disabled={deleting || offline} onClick={handleConfirmDelete}"),
    );
    expect(edit).toContain(flat("onClick={onClose} disabled={locked}"));
  });

  it("says so as it closes with the write unsettled, and again when the write ends", () => {
    const write = flat(writeRaw);
    expect(write).toContain(
      flat("open.current = false; if (savingRef.current)"),
    );
    // warnings are sticky unless given a time
    expect(write).toContain(
      flat('message: pending, variant: "warning", durationMs: TOAST_MS'),
    );
    expect(write).toContain(
      flat(
        'message: ok ? done : failed, variant: ok ? "success" : "error", durationMs: TOAST_MS',
      ),
    );
    // a late result doesn't close a dialog opened since
    expect(write).toContain(flat('return "closed";'));
  });

  it("ignores a late result for a gradebook no longer shown, and doesn't add or renumber twice", () => {
    const page = flat(pageRaw);
    expect(page).toContain(
      flat("if (shownGradebookRef.current !== createdIn) return;"),
    );
    expect(page).toContain(
      flat("if (shownGradebookRef.current !== gradebookId) return;"),
    );
    expect(page).toContain(flat("prev.some((c) => c.id === col.id) ? prev"));
    expect(page).toContain(flat("prev.some((c) => c.id === colId)"));
  });
});
