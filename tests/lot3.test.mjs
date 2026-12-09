// Lot 3 : parcours et écrans.
import assert from "node:assert/strict";
import { open } from "./harness.mjs";
const DAY = 864e5, now = Date.now();
const NONEW = { zweig: 0, literatur: 0, wirtschaft: 0, alltag: 0, journal: 0, landwirtschaft: 0, perso: 0 };
const S = { updated: 1, daily: 30, v3: 1, v4: 1, v5: 1, v6: 1, v9: 1, v13: 1, newPerDay: NONEW };
const rev = (o = {}) => ({ due: now - 1000, ease: 2.5, firstDay: "2026-11-20", ivl: 4, lapses: 0, last: now - 4 * DAY, lv: 0, lvDay: "2026-12-01", reps: 4, st: 2, step: 0, ...o });

export async function quatre_onglets_et_ouverture_sur_heute({ browser, pageUrl }) {
  const { page, ctx, errors } = await open(browser, pageUrl, {});
  const r = await page.evaluate(`({tabs:[...document.querySelectorAll("#tabs button")].map(b=>b.dataset.v), cur:current, go:!!document.querySelector("#go"), gear:!!document.querySelector("#gear"), presse:!!document.querySelector("#presse")})`);
  await page.evaluate(`localStorage.setItem("wortwerk.tab","news")`); await page.reload(); await page.waitForSelector("#view > *");
  const after = await page.evaluate(`current`); await ctx.close();
  assert.deepEqual(r, { tabs: ["heute", "lesen", "decks", "neu"], cur: "heute", go: true, gear: true, presse: true });
  assert.equal(after, "heute", "un ancien onglet « news » mémorisé ramène sur Heute");
  assert.deepEqual(errors, []);
}

export async function heute_en_minutes_affiche_les_minutes({ browser, pageUrl }) {
  const cards = {}; for (let i = 0; i < 10; i++) cards[`alltag-${String(i).padStart(4, "0")}`] = rev();
  const { page, ctx } = await open(browser, pageUrl, { local: { settings: { ...S, goal: "min", goalMin: 10, recallFirst: true }, cards } });
  const hero = await page.locator(".hero").innerText(); const prog = await page.locator(".dayprog").innerText(); await ctx.close();
  assert.match(hero, /Min\./); assert.match(hero, /10 Karten/); assert.match(prog, /0\/10/);
}

export async function presse_dans_lesen({ browser, pageUrl }) {
  const { page, ctx, errors } = await open(browser, pageUrl, {});
  await page.click("#presse");
  const r = await page.evaluate(`({cur:current, pane:document.querySelector('[data-pane="presse"]').getAttribute("aria-selected"), n:document.querySelectorAll(".articles a").length})`);
  await page.click('[data-pane="buch"]'); const book = await page.locator(".book").count();
  await ctx.close();
  assert.deepEqual(r, { cur: "lesen", pane: "true", n: 3 }); assert.equal(book, 1); assert.deepEqual(errors, []);
}

export async function reglages_depuis_heute({ browser, pageUrl }) {
  const { page, ctx, errors } = await open(browser, pageUrl, { local: { settings: { ...S, goal: "cards" } } });
  await page.click("#gear");
  const ids = await page.evaluate(`["#goal","#rf","#exp","#impb","#impr","[data-en=zweig]"].filter(s=>!document.querySelector(s))`);
  await page.selectOption("#goal", "m15"); await page.click('[data-en="alltag"]');
  const st = await page.evaluate(`({g:state.settings.goal,m:state.settings.goalMin,a:state.settings.enabled.alltag,tab:localStorage.getItem("wortwerk.tab")})`);
  await page.click("#back"); const cur = await page.evaluate(`current`);
  await page.click('[data-v="decks"]'); const inDecks = await page.locator("#exp").count();
  await ctx.close();
  assert.deepEqual(ids, [], "tous les réglages sont sur l'écran Einstellungen");
  assert.equal(st.g, "min"); assert.equal(st.m, 15); assert.equal(st.a, false); assert.notEqual(st.tab, "einst");
  assert.equal(cur, "heute"); assert.equal(inDecks, 0); assert.deepEqual(errors, []);
}

export async function corbeille_demande_confirmation({ browser, pageUrl }) {
  const { page, ctx } = await open(browser, pageUrl, { local: { settings: S, cards: { "alltag-0000": rev() } } });
  await page.click("#go");
  await page.click("#known"); const once = await page.evaluate(`state.cards["alltag-0000"].st`);
  const inTools = await page.locator(".tools #known").count();
  await page.click("#known"); const twice = await page.evaluate(`state.cards["alltag-0000"].st`);
  await ctx.close();
  assert.equal(once, 2, "un seul appui ne retire rien"); assert.equal(twice, -1); assert.equal(inTools, 0, "plus à côté du haut-parleur");
}

export async function ecran_de_fin_unique({ browser, pageUrl }) {
  const { page, ctx, errors } = await open(browser, pageUrl, { local: { settings: { ...S, recallFirst: true }, cards: { "alltag-0000": rev(), "alltag-0001": rev({ due: now + 1.5 * DAY }) } } });
  await page.click("#go");
  await page.evaluate(`submitWrite(BYKEY[session.cur].d.split(/;|\\//)[0].replace(/,.*$/,"").trim())`); await page.keyboard.press("3"); await page.waitForTimeout(80);
  const txt = await page.locator(".done").innerText(); await ctx.close();
  assert.match(txt, /Für heute geschafft/); assert.match(txt, /Dauer/); assert.match(txt, /Morgen/); assert.match(txt, /100 %/);
  assert.deepEqual(errors, []);
}

export async function recherche_dans_tous_les_decks({ browser, pageUrl }) {
  const { page, ctx, errors } = await open(browser, pageUrl, {});
  await page.click('[data-v="decks"]'); await page.fill("#fq", "Ungeduld"); await page.waitForTimeout(400);
  const n = await page.locator(".gloss > div").count(); const t = await page.locator(".gloss").first().innerText();
  await page.fill("#fq", "patience"); await page.waitForTimeout(400); const n2 = await page.locator(".gloss > div").count();
  await ctx.close();
  assert.ok(n >= 1, t); assert.ok(n2 >= 1, "recherche aussi en français"); assert.deepEqual(errors, []);
}

export async function decks_sans_compteurs_a_zero({ browser, pageUrl }) {
  const { page, ctx } = await open(browser, pageUrl, { local: { settings: S, cards: { "alltag-0000": rev() } } });
  await page.click('[data-v="decks"]');
  const subs = await page.locator(".drow .sub").allInnerTexts(); const start = await page.locator('[data-deck="alltag"]').innerText();
  await page.click('[data-deck="alltag"]'); const lab = await page.evaluate(`session&&session.label`);
  await ctx.close();
  assert.ok(subs.every(s => !/\b0 (gesehen|sicher|bekannt)/.test(s)), subs.join(" | "));
  assert.match(start, /1 heute/); assert.ok(lab);
}
