import { build } from "esbuild";
import { cpSync, mkdirSync } from "node:fs";

mkdirSync("dist", { recursive: true });

await build({
  entryPoints: ["src/content.ts"],
  bundle: true,
  outdir: "dist",
  format: "iife",
  target: "chrome110",
  loader: { ".yaml": "text" },
});

cpSync("manifest.json", "dist/manifest.json");
cpSync("src/popup.html", "dist/popup.html");
for (const f of ["icon.png", "icon48.png", "icon16.png"]) cpSync(`src/${f}`, `dist/${f}`);
console.log("Built to dist/");
