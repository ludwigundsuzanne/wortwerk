// Banc d'essai : construit la page comme le ferait la publication (squelette artifact + app),
// injecte un faux window.claude (db en mémoire, user, downloads) et pilote Chromium.
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");
const SKELETON_HEAD = '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>:root{color-scheme:light;box-sizing:border-box}body{margin:0;padding:0;font:14px -apple-system,BlinkMacSystemFont,sans-serif;background:#fff;color:#000}img{max-width:100%}[hidden]:not([hidden=until-found i]){display:none!important}</style></head><body>';

export function buildPage() {
  execFileSync("python3", ["-I", path.join(ROOT, "tools", "build_app.py")], { stdio: "pipe" });
  const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  const out = path.join(ROOT, "tests", ".page.html");
  // Les polices Google ne sont pas joignables dans le bac à sable : on les retire du banc d'essai.
  fs.writeFileSync(out, SKELETON_HEAD + html.replace(/<link[^>]+fonts\.g[^>]+>/g, "") + "</body></html>");
  return url.pathToFileURL(out).href;
}

// Faux runtime claude.use : db en mémoire partagée entre pages d'un même "serveur".
export function mockClaude({ store = {}, uid = "u1", failWrites = false, withDb = true, ai = null } = {}) {
  // ai : liste de réponses JSON que le faux Claude renvoie dans l'ordre (null = pas de Claude dans cette vue).
  return { store, uid, failWrites, withDb, ai };
}
const INIT = (cfg) => {
  const store = cfg.store;
  window.__store = store; window.__writes = 0; window.__fail = cfg.failWrites;
  window.__wortwerkClaude = !!cfg.ai; // v5 : Claude désactivé dans l'app publiée, réactivé ici pour tester ces fonctions
  const snap = (p) => ({ exists: p in store, data: () => (p in store ? JSON.parse(store[p]) : undefined) });
  const db = { doc: (p) => ({
    get: async () => snap(p),
    delete: async () => { delete store[p]; },
    set: async (d) => { await new Promise(r => setTimeout(r, 5)); if (window.__fail) { const e = new Error("offline"); e.code = "unavailable"; throw e; } window.__writes++; store[p] = JSON.stringify(d); },
  }) };
  const user = { id: async () => cfg.uid };
  window.claude = { use: async (name) => {
    await new Promise(r => setTimeout(r, 20));
    if (name === "db") return cfg.withDb ? db : null;
    if (name === "user") return user;
    if (name === "sample" && cfg.ai) {
      window.__prompts = [];
      const next = async (input, opts) => { await new Promise(r => setTimeout(r, 30)); window.__prompts.push({ input, images: (opts && opts.images || []).length }); const r = cfg.ai.shift(); if (r && r.__error) throw { code: r.__error }; return r; };
      const sample = async (i, o) => ({ text: JSON.stringify(await next(i, o)), truncated: false });
      sample.json = next; sample.limits = async () => ({ images: { maxCount: 4, maxBytes: 5e6, mediaTypes: ["image/jpeg", "image/png"] } });
      return sample;
    }
    return null;
  } };
};

export async function launch() { return chromium.launch(); }

export async function open(browser, pageUrl, { claude = null, local = null, viewport = { width: 1100, height: 900 }, now = null } = {}) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", e => errors.push(String(e)));
  page.on("console", m => { if (m.type() === "error" && !/fonts|ERR_|net::/.test(m.text())) errors.push(m.text()); });
  if (now) await page.addInitScript(`(()=>{const off=${now}-Date.now();const D=Date;const N=D.now.bind(D);D.now=()=>N()+off;globalThis.Date=class extends D{constructor(...a){if(a.length)super(...a);else super(N()+off);} static now(){return N()+off;}};})()`);
  await page.addInitScript(`window.__noNewsLanding=true;`);
  // v6 réactive tous les decks une fois ; les états de test qui en mettent en pause l'ont déjà « vue », sauf v6:0 explicite.
  if (local && local.settings && !("v6" in local.settings)) local = { ...local, settings: { ...local.settings, v6: 1 } };
  // lot 2 : les états de test d'avant restent en objectif « cartes » et sans Schreiben d'abord, sauf v13 explicite.
  if (local && !("v13" in (local.settings || {}))) local = { ...local, settings: { ...(local.settings || {}), v13: 1 } };
  if (local) await page.addInitScript(`try{localStorage.clear();localStorage.setItem("wortwerk.v1", ${JSON.stringify(JSON.stringify(local))});}catch(e){}`);
  else await page.addInitScript(`try{if(!sessionStorage.getItem("__kept"))localStorage.clear();sessionStorage.setItem("__kept","1")}catch(e){}`);
  if (claude) await page.addInitScript(INIT, claude);
  await page.goto(pageUrl);
  await page.waitForSelector("#view > *");
  return { ctx, page, errors };
}
