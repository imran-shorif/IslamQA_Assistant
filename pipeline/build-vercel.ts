/**
 * Builds the hosted site in Vercel's Build Output format (.vercel/output), on this machine:
 *   static/                  the Vite build
 *   functions/api/ask.func/  the server bundled to one file, the ONNX runtime for Linux, the two
 *                            small models and the compact index from pipeline/build-deploy-data.ts
 * Then upload it with: vercel deploy --prebuilt --archive=tgz   (a preview; add --prod to publish)
 * (--archive=tgz: single files over 100 MB are refused; on a dropped connection just run it again)
 * Run: node node_modules/tsx/dist/cli.mjs pipeline/build-vercel.ts
 */
import { build as viteBuild } from "vite";
import { build } from "esbuild";
import { cpSync, existsSync, linkSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { COUNTRIES_BY_LANGUAGE, LANGUAGE_COOKIE } from "../src/lib/defaultLanguage";

const ROOT = process.cwd();
const OUT = path.join(ROOT, ".vercel", "output");
const FN = path.join(OUT, "functions", "api", "ask.func");
const DATA = path.join(ROOT, "pipeline", "data");
if (!existsSync(path.join(DATA, "deploy", "index", "corpus.db"))) throw new Error("run pipeline/build-deploy-data.ts first");

rmSync(OUT, { recursive: true, force: true });
mkdirSync(FN, { recursive: true });

await viteBuild({ build: { outDir: path.join(OUT, "static"), emptyOutDir: true } });

await build({
  stdin: { contents: `import app from "./server.ts"; export default app;`, resolveDir: ROOT, loader: "ts" },
  outfile: path.join(FN, "index.mjs"),
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node24",
  external: ["onnxruntime-node", "vite"],
  // transformers.js imports sharp for images only; the site handles text
  plugins: [{ name: "no-sharp", setup(b) {
    b.onResolve({ filter: /^sharp$/ }, () => ({ path: "sharp", namespace: "stub" }));
    b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({ contents: "export default {};" }));
  } }],
  banner: { js: `process.env.VERCEL ??= "1"; import { createRequire as __cr } from "node:module"; const require = __cr(import.meta.url);` },
});

/** Hard links, so the large files are not stored twice */
function link(from: string, to: string) {
  mkdirSync(to, { recursive: true });
  for (const e of readdirSync(from, { withFileTypes: true })) {
    if (e.isDirectory()) link(path.join(from, e.name), path.join(to, e.name));
    else linkSync(path.join(from, e.name), path.join(to, e.name));
  }
}
const nm = (p: string) => path.join(ROOT, "node_modules", p);
const ort = path.join(FN, "node_modules", "onnxruntime-node");
cpSync(nm("onnxruntime-node/package.json"), path.join(ort, "package.json"));
cpSync(nm("onnxruntime-node/dist"), path.join(ort, "dist"), { recursive: true });
cpSync(nm("onnxruntime-node/bin/napi-v6/linux/x64"), path.join(ort, "bin/napi-v6/linux/x64"), { recursive: true });
cpSync(nm("onnxruntime-common/package.json"), path.join(FN, "node_modules/onnxruntime-common/package.json"));
cpSync(nm("onnxruntime-common/dist"), path.join(FN, "node_modules/onnxruntime-common/dist"), { recursive: true });

link(path.join(DATA, "deploy", "index"), path.join(FN, "pipeline/data/index"));
for (const m of ["multilingual-e5-small", "ms-marco-MiniLM-L-6-v2"]) link(path.join(DATA, "models/Xenova", m), path.join(FN, "pipeline/data/models/Xenova", m));

writeFileSync(path.join(FN, "package.json"), JSON.stringify({ type: "module" }));
writeFileSync(path.join(FN, ".vc-config.json"), JSON.stringify({ runtime: "nodejs24.x", handler: "index.mjs", launcherType: "Nodejs", shouldAddHelpers: false, maxDuration: 120 }, null, 2));

// Send each visitor's default language with the page, from the country Vercel sees
const languageRoutes = Object.entries(COUNTRIES_BY_LANGUAGE).map(([language, countries]) => ({
  src: "/(?!api/|assets/).*",
  has: [{ type: "header", key: "x-vercel-ip-country", value: `^(${countries.join("|")})$` }],
  headers: { "set-cookie": `${LANGUAGE_COOKIE}=${language}; Path=/; Max-Age=86400; SameSite=Lax; Secure` },
  continue: true,
}));
writeFileSync(path.join(OUT, "config.json"), JSON.stringify({ version: 3, routes: [...languageRoutes, { handle: "filesystem" }, { src: "/(?!api/).*", dest: "/index.html" }] }, null, 2));
console.log("built", OUT);
