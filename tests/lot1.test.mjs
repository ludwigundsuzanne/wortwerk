// Lot 1 : données sûres (sauvegarde, restauration, journal et réglages entre appareils, délais d'apprentissage).
import assert from "node:assert/strict";
import fs from "node:fs";
import { open, mockClaude } from "./harness.mjs";
const DAY = 864e5, now = Date.now();
const NONEW = { updated: 1, daily: 30, v3: 1, v4: 1, v5: 1, v6: 1, v9: 1, newPerDay: { zweig: 0, literatur: 0, wirtschaft: 0, alltag: 0, journal: 0, landwirtschaft: 0, perso: 0 } };
// État proche des vraies données (v12.1) : SM-2 en révision, apprentissage, réapprentissage, ancienne carte FSRS, ~p, connue.
const REAL = {
  settings: { updated: now - 1000, daily: 30, chapter: 3, minutes: 15, budget: false, retention: 0.9, recallFirst: false, write: true, boost: null,
    enabled: { zweig: true, literatur: false, wirtschaft: true, alltag: true, journal: true, landwirtschaft: false, perso: true },
    newPerDay: { zweig: 50, literatur: 50, wirtschaft: 50, alltag: 50, journal: 50, landwirtschaft: 50, perso: 50 }, prod: { alltag: true }, dir: {}, triage: { "2": "2026-11-18" }, v3: 1, v4: 1, v5: 1, v6: 1, v9: 1 },
  cards: { "alltag-0001": { due: now + 13 * DAY, ease: 2.65, firstDay: "2026-11-18", ivl: 13, lapses: 0, last: now - DAY, lv: 0, lvDay: "2026-12-08", reps: 6, s: 13, st: 2, step: 0 },
    "alltag-0002": { due: now - 3 * DAY, ease: 2.5, firstDay: "2026-11-27", ivl: 4, lapses: 0, last: now - 8 * DAY, lv: 0, lvDay: "2026-11-27", reps: 3, st: 2, step: 0 },
    "zweig-0030": { d: 4.5, due: now + 60000, ease: 2.3, ivl: 1, lapses: 1, last: now - 5000, lv: 1, lvDay: "2026-12-09", reps: 7, s: 1, st: 3, step: 0 },
    "zweig-0010": { d: 3.2, due: now - 10 * DAY, firstDay: "2026-11-17", lapses: 0, last: now - 22 * DAY, reps: 1, s: 15.69, st: 2 },
    "journal-0000~p": { d: 4.5, due: now - 17 * DAY, lapses: 0, last: now - 30 * DAY, lv: 2, reps: 2, s: 7.5, st: 2 },
    "zweig-0022": { last: now - 20 * DAY, st: -1, tri: 1 } },
  log: { "2026-12-08": { a: 26, ms: 2274721, n: 0, r: 247, v: 77 }, "2026-11-24": { a: 15, ms: 2066261, n: 0, r: 257, v: 61, c: 2 } },
  custom: [{ id: "perso-abc", d: "die Ungeduld", f: "l'impatience", e: "Ungeduld des Herzens.", u: now - 5000, src: { title: "Zweig" } }],
  deleted: { "perso-old": now - 9000 }, prio: { "zweig-0040": now - 100 }, gen: { alltag: [], journal: [], landwirtschaft: [] },
  texts: [{ id: "txabc", title: "Das Warten", kind: "exercice", at: now - 1e6, u: now - 1e6, w: 223 }],
};
const SNAP = `JSON.parse(JSON.stringify({settings:(({_t,updated,...s})=>s)(state.settings),cards:state.cards,log:state.log,custom:state.custom,deleted:state.deleted,prio:state.prio,texts:state.texts,body:localStorage.getItem("wortwerk.tx.txabc")}))`;
async function exportFrom(page, file) {
  await page.click('[data-v="heute"]'); await page.click("#gear");
  const [dl] = await Promise.all([page.waitForEvent("download"), page.click("#exp")]);
  await dl.saveAs(file);
}
const tmp = n => { fs.mkdirSync("/tmp/claude-0", { recursive: true }); return "/tmp/claude-0/" + n; };

export async function export_puis_import_dans_une_base_vide_identique({ browser, pageUrl }) {
  const A = await open(browser, pageUrl, { local: REAL });
  await A.page.evaluate(`localStorage.setItem("wortwerk.tx.txabc","Es ist ein sonderbares Bild.")`);
  const before = await A.page.evaluate(SNAP);
  const f = tmp("ww-lot1.json"); await exportFrom(A.page, f); await A.ctx.close();
  const B = await open(browser, pageUrl, {});
  await B.page.click("#gear"); await B.page.setInputFiles("#imp", f); await B.page.waitForFunction(`Object.keys(state.cards).length>0`);
  await B.page.reload(); await B.page.waitForTimeout(500);
  const after = await B.page.evaluate(SNAP); await B.ctx.close();
  for (const k of Object.keys(after.settings)) if (!(k in before.settings)) delete after.settings[k]; // réglages absents de la sauvegarde : ceux de la nouvelle installation
  assert.equal(Object.keys(after.cards).length, Object.keys(before.cards).length);
  assert.deepEqual(after, before);
}

export async function restaurer_remplace_un_etat_plus_recent_et_garde_l_ancien({ browser, pageUrl }) {
  const A = await open(browser, pageUrl, { local: REAL });
  const f = tmp("ww-old.json"); await exportFrom(A.page, f);
  const backupCards = await A.page.evaluate(`JSON.parse(JSON.stringify(state.cards))`);
  // après la sauvegarde : une révision plus récente et un mot de plus
  await A.page.evaluate(`state.cards["alltag-0002"]={...state.cards["alltag-0002"],ivl:9,last:Date.now(),due:Date.now()+9*864e5}; addCustom("das Neue","le nouveau",""); rebuildIndex(); markDirty("alltag","meta")`);
  await A.page.click('[data-v="heute"]'); await A.page.click("#gear");
  await A.page.setInputFiles("#imp2", f); await A.page.waitForSelector("#rsok");
  const [kept] = await Promise.all([A.page.waitForEvent("download"), A.page.click("#rsok")]);
  await A.page.waitForTimeout(250);
  const r = await A.page.evaluate(`({cards:state.cards, custom:state.custom.map(c=>c.d), before:JSON.parse(localStorage.getItem("wortwerk.before-restore")).custom.map(c=>c.d), ep:state.epoch})`);
  await A.ctx.close();
  assert.deepEqual(r.cards, backupCards, "état de la sauvegarde rétabli, révision plus récente comprise");
  assert.deepEqual(r.custom, ["die Ungeduld"]);
  assert.ok(r.before.includes("das Neue"), "l'état remplacé est gardé localement");
  assert.match(kept.suggestedFilename(), /vor-wiederherstellung/);
  assert.ok(r.ep > now);
}

export async function restauration_propagee_aux_autres_appareils({ browser, pageUrl }) {
  const store = {};
  const A = await open(browser, pageUrl, { claude: mockClaude({ store }), local: REAL });
  await A.page.waitForFunction(`document.getElementById("sync").textContent==="Synchronisiert"`, null, { timeout: 5000 });
  const f = tmp("ww-prop.json"); await exportFrom(A.page, f);
  await A.page.setInputFiles("#imp2", f); await A.page.click("#rsok"); await A.page.waitForTimeout(300);
  await A.page.evaluate(`flush()`); await A.page.waitForTimeout(400);
  const restored = await A.page.evaluate(`JSON.parse(JSON.stringify(state.cards))`);
  Object.assign(store, await A.page.evaluate(`window.__store`)); await A.ctx.close();
  // B garde une copie locale plus récente (révision faite avant la restauration) : elle ne doit pas revenir.
  const stale = { ...REAL, cards: { ...REAL.cards, "alltag-0002": { ...REAL.cards["alltag-0002"], ivl: 40, last: Date.now(), due: Date.now() + 40 * DAY } } };
  const B = await open(browser, pageUrl, { claude: mockClaude({ store }), local: stale });
  await B.page.waitForFunction(`document.getElementById("sync").textContent==="Synchronisiert"`, null, { timeout: 5000 });
  const r = await B.page.evaluate(`({cards:state.cards, before:!!localStorage.getItem("wortwerk.before-restore")})`);
  await B.ctx.close();
  assert.deepEqual(r.cards, restored);
  assert.ok(r.before, "la copie locale de B est gardée avant d'être remplacée");
}

export async function journal_du_jour_additionne_entre_appareils({ browser, pageUrl }) {
  const store = {};
  const day = "2026-12-09";
  const A = await open(browser, pageUrl, { claude: mockClaude({ store }), local: { settings: { updated: 1 } } });
  await A.page.waitForFunction(`!!sync.db`);
  await A.page.evaluate(`for(let i=0;i<20;i++)logDay("${day}","r"); logDay("${day}","r",-1); markDirty("meta"); flush()`); await A.page.waitForTimeout(300);
  Object.assign(store, await A.page.evaluate(`window.__store`)); await A.ctx.close();
  const B = await open(browser, pageUrl, { claude: mockClaude({ store }), local: { settings: { updated: 1 } } });
  await B.page.waitForFunction(`!!sync.db`);
  await B.page.evaluate(`for(let i=0;i<10;i++)logDay("${day}","r"); markDirty("meta"); flush()`); await B.page.waitForTimeout(300);
  const rB = await B.page.evaluate(`state.log["${day}"].r`);
  Object.assign(store, await B.page.evaluate(`window.__store`)); await B.ctx.close();
  const A2 = await open(browser, pageUrl, { claude: mockClaude({ store }), local: { settings: { updated: 1 } } });
  await A2.page.waitForFunction(`!!sync.db`); await A2.page.waitForTimeout(200);
  const rA2 = await A2.page.evaluate(`state.log["${day}"].r`); await A2.ctx.close();
  assert.equal(rB, 29, "19 (A, dont une annulation) + 10 (B)");
  assert.equal(rA2, 29);
}

export async function journal_d_avant_compte_une_seule_fois({ browser, pageUrl }) {
  // Copie serveur au format v12.1 (journal dans p-meta) + même journal en local : pas de double compte.
  const store = { "data/users/u1/p-meta": JSON.stringify({ settings: REAL.settings, log: REAL.log, custom: [] }) };
  const { page, ctx } = await open(browser, pageUrl, { claude: mockClaude({ store }), local: { settings: REAL.settings, log: REAL.log } });
  await page.waitForFunction(`document.getElementById("sync").textContent==="Synchronisiert"`, null, { timeout: 5000 });
  await page.evaluate(`logDay("2026-12-08","r"); markDirty("meta"); flush()`); await page.waitForTimeout(300);
  const r = await page.evaluate(`({r:state.log["2026-12-08"].r, meta:JSON.parse(window.__store["data/users/u1/p-meta"]).log["2026-12-08"].r})`);
  await ctx.close();
  assert.equal(r.r, 248);
  assert.equal(r.meta, 247, "le journal d'avant reste lisible tel quel par une ancienne version");
}

export async function reglages_fusionnes_champ_par_champ({ browser, pageUrl }) {
  const store = {};
  const A = await open(browser, pageUrl, { claude: mockClaude({ store }), local: { settings: { ...NONEW, chapter: 2 } } });
  await A.page.waitForFunction(`document.getElementById("sync").textContent==="Synchronisiert"`, null, { timeout: 5000 });
  const base = await A.page.evaluate(`window.__store`);
  // B part de la même copie serveur, A change le chapitre, puis B (plus tard) l'objectif.
  await A.page.evaluate(`state.settings.chapter=6; saved(); flush()`); await A.page.waitForTimeout(300);
  const afterA = await A.page.evaluate(`window.__store`); await A.ctx.close();
  const B = await open(browser, pageUrl, { claude: mockClaude({ store: { ...base } }), local: { settings: { ...NONEW, chapter: 2 } } });
  await B.page.waitForFunction(`document.getElementById("sync").textContent==="Synchronisiert"`, null, { timeout: 5000 });
  await B.page.evaluate(`window.__store["data/users/u1/p-meta"]=${JSON.stringify(afterA["data/users/u1/p-meta"])}; state.settings.daily=50; saved(); flush()`);
  await B.page.waitForTimeout(400);
  const r = await B.page.evaluate(`({ch:state.settings.chapter, daily:state.settings.daily, srv:JSON.parse(window.__store["data/users/u1/p-meta"]).settings})`);
  await B.ctx.close();
  assert.equal(r.ch, 6, "le chapitre choisi sur A survit");
  assert.equal(r.daily, 50);
  assert.equal(r.srv.chapter, 6); assert.equal(r.srv.daily, 50);
}

export async function carte_en_apprentissage_attend_son_delai({ browser, pageUrl }) {
  const local = { settings: NONEW, cards: { "wirtschaft-0002": { due: now - 1000, firstDay: "2026-12-09", last: now - 11 * 60000, lv: 0, lvDay: "x", reps: 3, st: 1, step: 1 } } };
  const { page, ctx, errors } = await open(browser, pageUrl, { local });
  await page.click("#go"); await page.waitForTimeout(80);
  await page.evaluate(`pickOpt(session.q.right)`); await page.click("#next"); await page.waitForTimeout(80);
  const w = await page.evaluate(`({waiting:session.waiting, txt:document.querySelector("#view").innerText, card:!!document.querySelector("#fcard")})`);
  await page.keyboard.press("3"); await page.waitForTimeout(50);
  const still = await page.evaluate(`session.waiting`);
  await page.click("#wnow"); await page.waitForTimeout(80);
  const after = await page.evaluate(`({lv:session.q&&session.q.lv, card:!!document.querySelector("#fcard")})`);
  await ctx.close();
  assert.equal(w.waiting, true); assert.equal(w.card, false); assert.match(w.txt, /Nächste Karte in/);
  assert.equal(still, true, "les touches ne sautent pas l'attente");
  assert.deepEqual(after, { lv: 2, card: true });
  assert.deepEqual(errors, []);
}

export async function attente_reprend_seule_a_l_heure({ browser, pageUrl }) {
  const local = { settings: NONEW, cards: { "wirtschaft-0002": { due: now - 1000, firstDay: "2026-12-09", last: now - 11 * 60000, lv: 0, lvDay: "x", reps: 3, st: 1, step: 1 } } };
  const { page, ctx } = await open(browser, pageUrl, { local });
  await page.click("#go"); await page.waitForTimeout(80);
  await page.evaluate(`pickOpt(session.q.right)`); await page.click("#next"); await page.waitForTimeout(80);
  await page.evaluate(`state.cards[session.learn[0]].due=Date.now()+400; clearWait(); renderWait()`);
  await page.waitForTimeout(900);
  const r = await page.evaluate(`({waiting:session.waiting, lv:session.q&&session.q.lv})`); await ctx.close();
  assert.deepEqual(r, { waiting: false, lv: 2 });
}

export async function aktuell_et_heute_meme_compteur({ browser, pageUrl }) {
  const cards = {}; for (let i = 0; i < 44; i++) cards[`alltag-${String(i).padStart(4, "0")}`] = { st: 2, ivl: 3, ease: 2.5, s: 3, reps: 3, lapses: 0, last: now - 4 * DAY, due: now - DAY, firstDay: "2026-11-20" };
  const { page, ctx } = await open(browser, pageUrl, { local: { settings: NONEW, cards } });
  const heute = await page.evaluate(`(()=>{const q=buildQueue();return q.main.length+q.learn.length})()`);
  await page.click('[data-v="heute"]'); await page.click("#presse"); const txt = await page.locator("#tocards").innerText(); await ctx.close();
  assert.equal(heute, 30); assert.match(txt, /Meine 30 Karten/);
}

export async function anciennes_sauvegardes_toujours_lisibles({ browser, pageUrl }) {
  const f = tmp("ww-v3.json");
  fs.writeFileSync(f, JSON.stringify({ app: "wortwerk", v: 3, settings: { ...REAL.settings, updated: 5 }, cards: REAL.cards, log: REAL.log, custom: REAL.custom, texts: [], deleted: {}, prio: {} }));
  const { page, ctx } = await open(browser, pageUrl, {});
  await page.click("#gear"); await page.setInputFiles("#imp", f); await page.waitForFunction(`Object.keys(state.cards).length>0`);
  const r = await page.evaluate(`({n:Object.keys(state.cards).length, r:state.log["2026-12-08"].r, w:state.settings.write, en:state.settings.enabled.literatur})`);
  await ctx.close();
  assert.deepEqual(r, { n: 6, r: 247, w: true, en: false });
}
