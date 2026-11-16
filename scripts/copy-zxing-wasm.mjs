// Copies the ZXing barcode reader WebAssembly file from node_modules into public/,
// so the barcode scanner fallback loads it from our own site instead of a CDN.
// Runs automatically before `next dev` and `next build`.
import { copyFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const source = require.resolve("zxing-wasm/reader/zxing_reader.wasm");
mkdirSync("public/wasm", { recursive: true });
copyFileSync(source, "public/wasm/zxing_reader.wasm");
console.log("Copied zxing_reader.wasm to public/wasm/");
