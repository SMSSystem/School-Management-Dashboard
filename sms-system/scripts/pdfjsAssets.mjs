// pdf.js's extra files for the document viewer (docs/miscellaneous-specs/DOCUMENT_VIEWER_SPEC.md section 6.1): the
// standard fonts (for a PDF that doesn't embed its own), the character maps (for Chinese, Japanese and Korean text), the
// colour profile and the image decoders. A Vite plugin copies them into the build under assets/pdfjs-{version}/ and, in
// dev, serves the same paths from node_modules. src/lib/pdfLib.ts's pdfAssetBase() names the same folder.
//
// Why under /assets/: vercel.json rewrites every other path to the app's page, so a missing font would come back as
// HTML with a 200; under /assets/ it is a plain 404. The version folder keeps one pdf.js release's files apart from the
// next. Only an allow-list is copied: pdfjs-dist/wasm also holds QuickJS (`quickjs-eval.*`), the engine that runs a
// PDF's own JavaScript, which the viewer never loads (section 13), so it must never reach the build.

import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";

/** Folders copied whole, and the decoders copied by name from pdfjs-dist/wasm. */
const WHOLE_FOLDERS = ["standard_fonts", "cmaps", "iccs"];
const DECODERS = ["jbig2.wasm", "openjpeg.wasm", "qcms_bg.wasm"];

const CONTENT_TYPES = {
  ".wasm": "application/wasm",
  ".ttf": "font/ttf",
};

/** The build folder for one pdf.js version, without slashes at the ends ("assets/pdfjs-6.4.299"). */
export function pdfAssetDir(version) {
  return `assets/pdfjs-${version}`;
}

/** The pdf.js version installed under `root`'s node_modules. */
export function pdfjsVersion(root) {
  const pkg = JSON.parse(
    readFileSync(
      path.join(root, "node_modules/pdfjs-dist/package.json"),
      "utf8",
    ),
  );
  return pkg.version;
}

/** Every file to copy, as paths relative to the pdfjs-dist folder ("cmaps/78-H.bcmap"). Throws on anything unsafe. */
export function pdfjsAssetFiles(packageDir) {
  const files = [];
  for (const folder of WHOLE_FOLDERS) {
    for (const name of readdirSync(path.join(packageDir, folder)).sort())
      files.push(`${folder}/${name}`);
  }
  for (const name of DECODERS) {
    if (!existsSync(path.join(packageDir, "wasm", name)))
      throw new Error(`pdfjs-dist has no wasm/${name}`);
    files.push(`wasm/${name}`);
  }
  const unsafe = files.find((file) => /quickjs/i.test(file));
  if (unsafe)
    throw new Error(`Refusing to copy pdf.js's scripting engine: ${unsafe}`);
  return files;
}

/** The Vite plugin. `root` is the project folder holding node_modules. */
export function pdfjsAssets({ root }) {
  const packageDir = path.join(root, "node_modules/pdfjs-dist");
  const dir = pdfAssetDir(pdfjsVersion(root));
  const files = pdfjsAssetFiles(packageDir);
  const served = new Set(files);
  return {
    name: "pdfjs-assets",
    configureServer(server) {
      const prefix = `/${dir}/`;
      server.middlewares.use((req, res, next) => {
        const url = (req.url ?? "").split("?")[0];
        const file = url.startsWith(prefix) ? url.slice(prefix.length) : null;
        if (!file || !served.has(file)) return next();
        res.setHeader(
          "Content-Type",
          CONTENT_TYPES[path.extname(file)] ?? "application/octet-stream",
        );
        res.end(readFileSync(path.join(packageDir, file)));
      });
    },
    generateBundle() {
      for (const file of files) {
        this.emitFile({
          type: "asset",
          fileName: `${dir}/${file}`,
          source: readFileSync(path.join(packageDir, file)),
        });
      }
    },
  };
}
