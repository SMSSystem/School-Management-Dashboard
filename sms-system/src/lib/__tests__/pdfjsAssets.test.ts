import { describe, expect, it } from "vitest";
import path from "node:path";
import { readFileSync } from "node:fs";
import {
  pdfAssetDir,
  pdfjsAssetFiles,
  pdfjsAssets,
  pdfjsVersion,
} from "../../../scripts/pdfjsAssets.mjs";
import { pdfAssetBase } from "../pdfLib";

// The build's copy of pdf.js's extra files (scripts/pdfjsAssets.mjs, DOCUMENT_VIEWER_SPEC.md section 6.1).

const root = process.cwd();
const packageDir = path.join(root, "node_modules/pdfjs-dist");
const files = pdfjsAssetFiles(packageDir);

describe("pdf.js's extra files", () => {
  it("copies the fonts, character maps, colour profile and the three image decoders", () => {
    expect(files).toContain("standard_fonts/LiberationSans-Regular.ttf");
    expect(files).toContain("cmaps/78-H.bcmap");
    expect(files).toContain("iccs/CGATS001Compat-v2-micro.icc");
    expect(files.filter((f) => f.startsWith("wasm/"))).toEqual([
      "wasm/jbig2.wasm",
      "wasm/openjpeg.wasm",
      "wasm/qcms_bg.wasm",
    ]);
  });

  it("never copies QuickJS, the engine that would run a PDF's own JavaScript", () => {
    expect(files.some((f) => /quickjs|sandbox|scripting/i.test(f))).toBe(false);
  });

  it("puts them where the loader looks: one folder per pdf.js version, under /assets/", () => {
    const version = pdfjsVersion(root);
    const pkg = JSON.parse(
      readFileSync(path.join(root, "package.json"), "utf8"),
    ) as {
      dependencies: Record<string, string>;
    };
    expect(version).toBe(pkg.dependencies["pdfjs-dist"]);
    expect(pdfAssetBase(version)).toBe(`/${pdfAssetDir(version)}/`);
    expect(pdfAssetDir(version)).toBe(`assets/pdfjs-${version}`);
  });

  it("emits exactly those files into the build", () => {
    const plugin = pdfjsAssets({ root }) as unknown as {
      generateBundle: (this: {
        emitFile: (file: { fileName: string }) => void;
      }) => void;
    };
    const emitted: string[] = [];
    plugin.generateBundle.call({
      emitFile: (file) => emitted.push(file.fileName),
    });
    const dir = pdfAssetDir(pdfjsVersion(root));
    expect(emitted).toEqual(files.map((f) => `${dir}/${f}`));
  });
});
