// Lance tous les fichiers tests/*.test.mjs ; chaque test exporte des fonctions async.
import fs from "node:fs"; import path from "node:path"; import url from "node:url";
import { buildPage, launch } from "./harness.mjs";
const dir = path.dirname(url.fileURLToPath(import.meta.url));
const pageUrl = buildPage();
const browser = await launch();
let pass = 0, fail = 0; const only = process.argv[2];
for (const f of fs.readdirSync(dir).filter(f => f.endsWith(".test.mjs")).sort()) {
  const mod = await import(url.pathToFileURL(path.join(dir, f)).href);
  for (const [name, fn] of Object.entries(mod)) {
    if (only && !name.includes(only) && !f.includes(only)) continue;
    try { await fn({ browser, pageUrl }); pass++; console.log("  ok  ", f, "›", name); }
    catch (e) { fail++; console.log("  FAIL", f, "›", name, "\n       ", String(e.message || e).split("\n").slice(0, 24).join("\n        ")); }
  }
}
await browser.close();
console.log(`\n${pass} réussis, ${fail} en échec`);
process.exit(fail ? 1 : 0);
