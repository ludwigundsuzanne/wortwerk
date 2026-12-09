// Lot 2 : Schreiben d'abord, objectif en minutes, « Fast », mots difficiles, journal par réponse.
import assert from "node:assert/strict";
import { open, mockClaude } from "./harness.mjs";
const DAY = 864e5, now = Date.now();
const NONEW = { zweig: 0, literatur: 0, wirtschaft: 0, alltag: 0, journal: 0, landwirtschaft: 0, perso: 0 };
const OLD = { updated: 1, daily: 30, v3: 1, v4: 1, v5: 1, v6: 1, v9: 1, newPerDay: NONEW };
const rev = (o = {}) => ({ due: now - 1000, ease: 2.5, firstDay: "2026-11-20", ivl: 4, lapses: 0, last: now - 4 * DAY, lv: 0, lvDay: "2026-12-01", reps: 4, st: 2, step: 0, ...o });

export async function migration_v13_passe_en_minutes_et_schreiben_d_abord({ browser, pageUrl }) {
  const { page, ctx, errors } = await open(browser, pageUrl, { local: { settings: { ...OLD, v13: 0 }, cards: { "wirtschaft-0002": rev() } } });
  const s = await page.evaluate(`({rf:state.settings.recallFirst, goal:state.settings.goal, min:state.settings.goalMin, v:state.settings.v13, cards:Object.keys(state.cards)})`);
  await ctx.close();
  assert.deepEqual(s, { rf: true, goal: "min", min: 10, v: 1, cards: ["wirtschaft-0002"] });
  assert.deepEqual(errors, []);
}

export async function installation_neuve_en_minutes({ browser, pageUrl }) {
  const { page, ctx } = await open(browser, pageUrl, {});
  const s = await page.evaluate(`({rf:state.settings.recallFirst, goal:state.settings.goal, min:state.settings.goalMin})`);
  await ctx.close();
  assert.deepEqual(s, { rf: true, goal: "min", min: 10 });
}

export async function plan_en_minutes_proportionnel_et_fige_dans_la_journee({ browser, pageUrl }) {
  const { page, ctx } = await open(browser, pageUrl, { local: { settings: { ...OLD, v13: 1, recallFirst: true, goal: "min", goalMin: 10 } } });
  const r = await page.evaluate(`(()=>{const L="wortwerk.plan";localStorage.removeItem(L);const a=dayPlan(200,0).total, a2=dayPlan(5,0).total;
    localStorage.removeItem(L);state.settings.goalMin=20;const b=dayPlan(200,0).total;
    localStorage.removeItem(L);state.settings.goalMin=10;const few=dayPlan(3,0);return {a,a2,b,few,sec:cardSecs()};})()`);
  await ctx.close();
  assert.ok(r.a > 0 && r.a < 200, "10 min ne couvrent pas 200 révisions");
  assert.equal(r.a2, r.a, "plan figé pour la journée");
  assert.ok(Math.abs(r.b - 2 * r.a) <= 2, `20 min ≈ 2 × 10 min (${r.a} → ${r.b})`);
  assert.ok(r.few.total >= 5, "peu de révisions : il reste du temps pour des nouvelles");
}

async function writeStage(browser, pageUrl, answer) {
  const local = { settings: { ...OLD, v13: 1, recallFirst: true, goal: "c", daily: 30 }, cards: { "wirtschaft-0002": rev() } };
  const o = await open(browser, pageUrl, { local });
  await o.page.click("#go"); await o.page.waitForTimeout(80);
  const lv = await o.page.evaluate(`session.q.lv`);
  const typed = await o.page.evaluate(answer);
  await o.page.evaluate(`submitWrite(${JSON.stringify(typed)})`); await o.page.waitForTimeout(50);
  return { ...o, lv, typed };
}

export async function revision_commence_par_schreiben({ browser, pageUrl }) {
  const { page, ctx, lv, errors } = await writeStage(browser, pageUrl, `BYKEY["wirtschaft-0002"].d.split(/;|\\//)[0].trim()`);
  const g = await page.evaluate(`session.q.g`); await ctx.close();
  assert.equal(lv, 3, "révision : Schreiben à froid"); assert.equal(g, 3); assert.deepEqual(errors, []);
}

export async function fast_faute_de_frappe_compte_gut({ browser, pageUrl }) {
  const { page, ctx, typed } = await writeStage(browser, pageUrl, `(()=>{const a=BYKEY["wirtschaft-0002"].d.split(/;|\\//)[0].replace(/,.*$/,"").trim(); const i=a.length-2; return a.slice(0,i)+(a[i]==="q"?"z":"q")+a.slice(i+1);})()`);
  const r = await page.evaluate(`({g:session.q.g, k:session.q.res.k, next:document.querySelector("#next")?.className||"", gradeBtns:document.querySelectorAll(".grades button").length})`);
  await page.keyboard.press("3"); await page.waitForTimeout(80);
  const c = await page.evaluate(`state.cards["wirtschaft-0002"]`); await ctx.close();
  assert.equal(r.k, "typo", `réponse « ${typed} »`); assert.equal(r.g, 3);
  assert.ok(c.ivl > 4, "Gut : l'intervalle grandit (SM-2 inchangé)");
}

export async function fast_mauvais_article_compte_schwer({ browser, pageUrl }) {
  const r = await (async () => {
    const { page, ctx } = await open(browser, pageUrl, {});
    const x = await page.evaluate(`({a:checkAnswer("die Tisch",{d:"der Tisch"}), b:checkAnswer("Tish",{d:"der Tisch"}), c:checkAnswer("Tasch",{d:"der Tasch"})})`);
    await ctx.close(); return x;
  })();
  assert.equal(r.a.k, "art"); assert.equal(r.b.k, "typo");
  const local = { settings: { ...OLD, v13: 1, recallFirst: true, goal: "c" }, cards: { "wirtschaft-0002": rev() } };
  const { page, ctx } = await open(browser, pageUrl, { local });
  await page.click("#go"); await page.waitForTimeout(80);
  const g = await page.evaluate(`(()=>{const d=BYKEY["wirtschaft-0002"].d; const m=d.match(/^(der|die|das)\\s/i); if(!m) return "pas d'article"; const other={der:"die",die:"das",das:"der"}[m[1].toLowerCase()]; submitWrite(other+d.slice(m[1].length).split(/;|\\//)[0]); return session.q.g;})()`);
  await ctx.close();
  if (g !== "pas d'article") assert.equal(g, 2);
}

export async function mots_difficiles_ne_changent_aucune_date({ browser, pageUrl }) {
  const cards = { "wirtschaft-0002": rev({ lapses: 6, due: now + 5 * DAY }), "wirtschaft-0003": rev({ lapses: 4, due: now + 2 * DAY }), "wirtschaft-0004": rev({ lapses: 1 }) };
  const { page, ctx, errors } = await open(browser, pageUrl, { local: { settings: { ...OLD, v13: 1, recallFirst: true, goal: "c" }, cards } });
  const before = await page.evaluate(`JSON.stringify(state.cards)`);
  const keys = await page.evaluate(`hardKeys()`);
  const link = await page.evaluate(`!!document.querySelector("#hard")`);
  await page.evaluate(`startPractice()`); await page.waitForTimeout(60);
  for (let i = 0; i < 12 && await page.evaluate(`!!(session&&session.cur)`); i++) { await page.evaluate(`grade(i=>i)`.replace("i=>i", String(i % 4 === 0 ? 1 : 3))); await page.waitForTimeout(20); }
  const after = await page.evaluate(`({cards:JSON.stringify(state.cards), rl:Object.values(state.rl).flat().length})`);
  await ctx.close();
  assert.deepEqual(keys, ["wirtschaft-0002", "wirtschaft-0003"]);
  assert.ok(link, "lien « schwierige Wörter » sur Heute");
  assert.equal(after.cards, before, "aucune donnée SM-2 modifiée");
  assert.equal(after.rl, 0, "l'entraînement n'entre pas dans le journal des réponses");
  assert.deepEqual(errors, []);
}

export async function journal_par_reponse_enregistre_et_synchronise({ browser, pageUrl }) {
  const store = {};
  const local = { settings: { ...OLD, v13: 1, recallFirst: true, goal: "c" }, cards: { "wirtschaft-0002": rev(), "wirtschaft-0003": rev() } };
  const { page, ctx, errors } = await open(browser, pageUrl, { claude: mockClaude({ store }), local });
  await page.waitForFunction(`document.getElementById("sync").textContent==="Synchronisiert"`, null, { timeout: 5000 });
  await page.click("#go"); await page.waitForTimeout(80);
  const k1 = await page.evaluate(`session.cur`);
  await page.evaluate(`submitWrite(BYKEY[session.cur].d.split(/;|\\//)[0].trim())`); await page.keyboard.press("3"); await page.waitForTimeout(60);
  await page.evaluate(`submitWrite("xxxxx")`); await page.waitForTimeout(30); await page.keyboard.press("1"); await page.waitForTimeout(60);
  const day = await page.evaluate(`dayKey()`);
  const e = await page.evaluate(`state.rl[dayKey()]`);
  await page.evaluate(`undo()`); await page.waitForTimeout(30);
  const e2 = await page.evaluate(`state.rl[dayKey()].length`);
  await page.evaluate(`flush()`); await page.waitForTimeout(500);
  const st = await page.evaluate(`window.__store`); const dev = await page.evaluate(`DEV`);
  await ctx.close();
  assert.equal(e.length, 2);
  assert.equal(e[0][1], k1); assert.equal(e[0][2], 3); assert.equal(e[0][3], 3); assert.ok(e[0][4] >= 0);
  assert.equal(e[1][3], 1);
  assert.equal(e2, 1, "Rückgängig retire la réponse annulée");
  const doc = Object.entries(st).find(([p]) => p.endsWith(`p-rl-${dev}-${day}`));
  assert.ok(doc, "doc p-rl-<appareil>-<jour> écrit sur le serveur");
  const v = typeof doc[1] === "string" ? JSON.parse(doc[1]) : doc[1];
  assert.equal((v.e || v.value?.e).length, 1);
  assert.deepEqual(errors, []);
}

export async function journal_garde_14_jours_en_local({ browser, pageUrl }) {
  const old = new Date(now - 20 * DAY).toISOString().slice(0, 10), recent = new Date(now - 3 * DAY).toISOString().slice(0, 10);
  const local = { settings: { ...OLD, v13: 1, recallFirst: true, goal: "c" }, cards: { "wirtschaft-0002": rev() }, rl: { [old]: [[1, "x", 3, 3, 2]], [recent]: [[2, "y", 3, 1, 4]] } };
  const { page, ctx } = await open(browser, pageUrl, { local });
  const loaded = await page.evaluate(`Object.keys(state.rl).sort()`);
  await page.click("#go"); await page.waitForTimeout(80);
  await page.evaluate(`submitWrite(BYKEY[session.cur].d.split(/;|\\//)[0].trim())`); await page.keyboard.press("3"); await page.waitForTimeout(60);
  const r = await page.evaluate(`Object.keys(state.rl).sort()`); await ctx.close();
  assert.deepEqual(loaded, [old, recent].sort(), "chargé tel quel");
  assert.ok(!r.includes(old) && r.includes(recent) && r.length === 2);
}
