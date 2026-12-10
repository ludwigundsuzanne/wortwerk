// Lot 5 : Fortschritt et Lesen (part apprise, mots à apprendre d'abord).
import assert from "node:assert/strict";
import { open } from "./harness.mjs";
const DAY = 864e5, now = Date.now();
const NONEW = { zweig: 0, literatur: 0, wirtschaft: 0, alltag: 0, journal: 0, landwirtschaft: 0, perso: 0 };
const S = { updated: 1, daily: 30, v3: 1, v4: 1, v5: 1, v6: 1, v9: 1, v13: 1, newPerDay: NONEW };
const rev = (o = {}) => ({ due: now + 2 * DAY, ease: 2.5, firstDay: "2026-11-20", ivl: 30, lapses: 0, last: now - 4 * DAY, lv: 0, lvDay: "2026-12-01", reps: 4, st: 2, step: 0, ...o });
const dk = t => { const d = new Date(t - 4 * 3600e3); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };

export async function fortschritt_depuis_heute({ browser, pageUrl }) {
  const cards = { "alltag-0000": rev(), "alltag-0001": rev({ ivl: 3 }), "alltag-0002": { st: -1 } };
  const log = { [dk(now)]: { r: 12, n: 0, v: 12, a: 3, ms: 240000 } };
  const { page, ctx, errors } = await open(browser, pageUrl, { viewport: { width: 360, height: 760 }, local: { settings: S, cards, log } });
  const line = await page.locator("#fort").innerText();
  await page.click("#fort");
  const r = await page.evaluate(`({cur:current, h:[...document.querySelectorAll("#view h3")].map(h=>h.firstChild.textContent.trim()), dd:[...document.querySelectorAll(".fstats dd")].map(d=>d.textContent), bars:document.querySelectorAll(".bars span").length, tab:document.querySelector("#tab-heute").getAttribute("aria-selected"), over:document.documentElement.scrollWidth-document.documentElement.clientWidth})`);
  await page.click("#back"); const back = await page.evaluate("current");
  await ctx.close();
  assert.match(line, /1 sicher · 75\u00a0% richtig/);
  assert.equal(r.cur, "fort"); assert.equal(r.tab, "true");
  assert.deepEqual(r.h, ["Wörter", "Schreiben richtig", "Zeit pro Tag", "Serie", "Fällig in den nächsten 7 Tagen", "Decks"]);
  assert.deepEqual(r.dd.slice(0, 3), ["1", "1", "1"]); assert.equal(r.dd[4], "75\u00a0%");
  assert.equal(r.bars, 21, "14 jours de minutes + 7 jours de prévision");
  assert.ok(r.over <= 0, "débordement horizontal de " + r.over + " px");
  assert.equal(back, "heute");
  assert.deepEqual(errors, []);
}

export async function fortschritt_sans_donnees_n_invente_rien({ browser, pageUrl }) {
  const { page, ctx, errors } = await open(browser, pageUrl, {});
  const line = await page.locator("#fort").innerText();
  await page.click("#fort");
  const rate = await page.locator(".fstats").nth(1).innerText(); await ctx.close();
  assert.doesNotMatch(line, /%/);
  assert.match(rate, /–/); assert.doesNotMatch(rate, /\d+ %/);
  assert.deepEqual(errors, []);
}

export async function lesen_part_apprise_et_mots_frequents_du_chapitre({ browser, pageUrl }) {
  const { page, ctx, errors } = await open(browser, pageUrl, { local: { settings: { ...S, chapter: 2 }, cards: { "zweig-0003": rev() } } });
  await page.click('[data-v="lesen"]');
  const info = await page.evaluate(`(()=>{const l=DECKS.zweig.cards.filter(c=>c.c===2);const top=l.filter(c=>!state.cards[c.id]).sort((a,b)=>(b.n||0)-(a.n||0))[0];return {n:l.length,k:l.filter(c=>state.cards[c.id]&&state.cards[c.id].st===2).length,prog:document.querySelector(".chapprog").textContent,first:document.querySelector(".book [data-prio]").dataset.prio,top:top.id};})()`);
  await page.click(".book [data-prio]");
  const prio = await page.evaluate(`Object.keys(state.prio)`);
  const q = await page.evaluate(`(state.settings.newPerDay.zweig=5, buildQueue().main)`);
  await ctx.close();
  assert.equal(info.prog, `${info.k}/${info.n}`); assert.equal(info.k, 1);
  assert.equal(info.first, info.top, "le mot le plus fréquent du chapitre est proposé en premier");
  assert.deepEqual(prio, [info.top]);
  assert.ok(q.includes(info.top), "le mot choisi entre dans la séance");
  assert.deepEqual(errors, []);
}

export async function lecteur_bilan_des_mots_des_decks({ browser, pageUrl }) {
  const { page, ctx, errors } = await open(browser, pageUrl, { local: { settings: S, cards: { "zweig-0003": rev() } } });
  await page.click('[data-v="lesen"]');
  await page.evaluate(() => { const t = addText({ title: "Test", kind: "autre", body: "Seine Ungeduld war groß. Die Ungeduld wuchs. Er sprach mit dem Arzt über das Mitleid und das Mitleid." }); openText(t.id); });
  await page.waitForSelector("#reader .w");
  const txt = await page.locator(".suggest").first().innerText().catch(() => "");
  const sum = await page.evaluate(`[...document.querySelectorAll("#view h3")].map(h=>h.textContent).join("|")`);
  const r = await page.evaluate(`textDeckWords("Seine Ungeduld war groß. Die Ungeduld wuchs. Er sprach mit dem Arzt über das Mitleid und das Mitleid.")`);
  await ctx.close();
  assert.match(sum, /Deine Decks in diesem Text/);
  assert.ok(r.learned >= 1, "Ungeduld est appris");
  assert.ok(r.unseen.every((x, i, a) => !i || a[i - 1].n >= x.n), "triés par fréquence");
  if (r.unseen.length) assert.match(txt, /Zuerst lernen|geplant/);
  assert.deepEqual(errors, []);
}
