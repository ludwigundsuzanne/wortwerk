// Vérifie la version GitHub Pages : servir docs/ sur le port 8765 (python3 -m http.server 8765), puis node tests/pwa_probe.mjs
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); const p = await ctx.newPage();
const errs = []; p.on("pageerror", e => errs.push(String(e)));
await p.goto("http://localhost:8765/"); await p.waitForSelector("#view > *");
await p.waitForFunction(() => navigator.serviceWorker.controller || navigator.serviceWorker.ready, null, { timeout: 5000 });
await p.waitForTimeout(800);
const r = await p.evaluate(() => ({ sync: document.getElementById("sync").textContent, tabs: document.querySelectorAll("#tabs button").length, sw: !!navigator.serviceWorker.controller, man: !!document.querySelector('link[rel=manifest]') }));
await p.reload(); await ctx.setOffline(true); await p.reload(); await p.waitForSelector("#view > *"); const off = await p.evaluate(() => document.querySelectorAll("#tabs button").length);
await p.screenshot({ path: "/home/claude/pwa.png" });
console.log(JSON.stringify({ r, off, errs })); await b.close();
