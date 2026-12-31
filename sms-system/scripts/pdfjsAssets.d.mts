// Types for pdfjsAssets.mjs, so vite.config.ts and the TypeScript tests can import it.

import type { Plugin } from "vite";

export function pdfAssetDir(version: string): string;
export function pdfjsVersion(root: string): string;
export function pdfjsAssetFiles(packageDir: string): string[];
export function pdfjsAssets(options: { root: string }): Plugin;
