import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("firebase/firestore", () => ({ getDoc: vi.fn() }));
vi.mock("../paths", () => ({ institutionSubdoc: () => ({}) }));
vi.mock("../blobStore", () => {
  class BlobStoreError extends Error {}
  class BlobBudgetError extends BlobStoreError {}
  class BlobStoppedError extends BlobStoreError {}
  class BlobMissingError extends BlobStoreError {}
  return {
    BlobStoreError,
    BlobBudgetError,
    BlobStoppedError,
    BlobMissingError,
    getBlobDataUrl: vi.fn(),
  };
});

import {
  BlobBudgetError,
  BlobMissingError,
  BlobStoppedError,
} from "../blobStore";
import { FileOfflineError } from "../fileOffline";
import { RecordFileRefusedError } from "../recordFiles/recordFileDownload";
import { describeViewerFailure } from "../documentViewer/viewerFailure";
import { ViewerError } from "../documentViewer/viewerLogic";

// What the document viewer says when a file won't show (DOCUMENT_VIEWER_SPEC.md section 10, DV13, DV15, DV19).

afterEach(() => vi.unstubAllGlobals());

describe("describeViewerFailure", () => {
  it("offers Download for a file the viewer can't show, and reports none of them", () => {
    for (const problem of [
      "password",
      "damaged",
      "no-pages",
      "too-slow",
      "unsupported",
    ] as const) {
      expect(
        describeViewerFailure(new ViewerError(problem)),
        problem,
      ).toMatchObject({
        download: true,
        tryAgain: false,
        report: false,
      });
    }
    expect(describeViewerFailure(new ViewerError("password")).message).toBe(
      "This PDF is password-protected and can't be shown here.",
    );
  });

  it("offers Try again for a read that took over 30 seconds (DV13)", () => {
    expect(describeViewerFailure(new ViewerError("read-timeout"))).toEqual({
      message: "This is taking too long.",
      tryAgain: true,
      download: false,
      report: false,
    });
  });

  it("says the device is offline, at once, with nothing to press (DV13)", () => {
    expect(describeViewerFailure(new FileOfflineError())).toEqual({
      message: "You're offline. Open this file again when you're back online.",
      tryAgain: false,
      download: false,
      report: false,
    });
  });

  it("says a removed file may have been removed", () => {
    expect(
      describeViewerFailure(
        new BlobMissingError("This note’s file is no longer available."),
      ).message,
    ).toBe("This file couldn't be opened. It may have been removed.");
  });

  it("uses the place's own words for a refusal, the download limit and the owner's pause, as Download does", () => {
    for (const error of [
      new RecordFileRefusedError(
        "This file is for another class. Ask your teacher if you need it.",
      ),
      new BlobBudgetError("This month's downloads have reached the limit."),
      new BlobStoppedError("Large files are paused."),
    ]) {
      expect(describeViewerFailure(error)).toEqual({
        message: error.message,
        tryAgain: false,
        download: false,
        report: false,
      });
    }
  });

  it("calls any other failure offline when the browser is, since a part of the viewer was never fetched (DV15)", () => {
    vi.stubGlobal("navigator", { onLine: false });
    expect(
      describeViewerFailure(
        new TypeError("Failed to fetch dynamically imported module"),
      ).message,
    ).toBe("You're offline. Open this file again when you're back online.");
  });

  it("reports anything nobody named, quietly, and offers Try again (DV19)", () => {
    expect(describeViewerFailure(new Error("boom"))).toEqual({
      message: "This file couldn't be opened.",
      tryAgain: true,
      download: false,
      report: true,
    });
    expect(describeViewerFailure("not even an error").report).toBe(true);
  });
});
