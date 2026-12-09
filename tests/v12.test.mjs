// v12 : objectif du jour révisions comprises, Schreiben d'abord (réglage), Rückgängig malgré la synchro, QCM de même nature.
import assert from "node:assert/strict";
import { open, mockClaude } from "./harness.mjs";
const DAY = 864e5;
const due = (n, deck = "alltag", ago = 1) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`${deck}-${String(i).padStart(4, "0")}`, { st: 2, ivl: 8, ease: 2.5, s: 8, reps: 3, lapses: 0, last: Date.now() - 9 * DAY, due: Date.now() - (ago + i % 5) * DAY }]));

export async function v12_objectif_compte_les_revisions_le_reste_apres({ browser, pageUrl }) {
  const { page, ctx, errors } = await open(browser, pageUrl, { local: { cards: due(70), settings: { updated: 1 } } });
  const r = await page.evaluate(`(()=>{const q=buildQueue();return {n:q.main.length+q.learn.length,extra:q.extra,newN:q.nNew};})()`);
  assert.equal(r.n, 30, "30 cartes par jour, révisions comprises"); assert.equal(r.extra, 40); assert.equal(r.newN, 0);
  const hero = await page.locator(".hero").innerText();
  assert.match(hero, /^30/m); assert.match(hero, /\+40 danach/);
  const oldest = await page.evaluate(`(()=>{const q=buildQueue(), all=buildQueue({all:true}).main; return q.main.every(k=>all.indexOf(k)<30);})()`);
  assert.ok(oldest, "les plus en retard d'abord");
  // Objectif fait : proposer le reste, par paquets de 30
  await page.evaluate(`(()=>{const t=dayKey();const q=buildQueue();for(const k of q.main){state.cards[k]={...state.cards[k],lvDay:t,due:dayEnd()+5*DAY};}render();})()`);
  const hero2 = await page.locator(".hero").innerText();
  assert.match(hero2, /Tagesziel erreicht/); assert.match(hero2, /Noch 30 wiederholen/);
  await page.click("#more");
  const s = await page.evaluate(`({n:session.main.length+session.learn.length+1,label:session.label})`);
  assert.equal(s.n, 30); assert.equal(s.label, "Zusatz");
  assert.deepEqual(errors, []); await ctx.close();
}

export async function v12_schreiben_d_abord_pour_les_revisions({ browser, pageUrl }) {
  const { page, ctx, errors } = await open(browser, pageUrl, { local: { cards: due(3), settings: { updated: 1, recallFirst: true } } });
  await page.click("#go");
  let lv = await page.evaluate("session.q.lv");
  assert.equal(lv, 3, "une révision commence par Schreiben");
  const word = await page.evaluate("BYKEY[session.cur].d");
  await page.fill("#wi", word); await page.click("#wf button[type=submit]");
  await page.click(".grades .g3");
  const s1 = await page.evaluate(`(()=>{const k=Object.keys(state.cards).find(k=>state.cards[k].lvDay===dayKey());return state.cards[k];})()`);
  assert.equal(s1.st, 2); assert.ok(s1.due > Date.now() + DAY, "juste : prochaine date d'Anki, sans Wählen ni Umdrehen");
  const key2 = await page.evaluate("session.cur");
  await page.fill("#wi", "falsch"); await page.click("#wf button[type=submit]"); await page.click("#next");
  const s2 = await page.evaluate(`state.cards[${JSON.stringify(key2)}]`);
  assert.equal(s2.st, 3); assert.equal(s2.lv, 0, "faute : retour par Wählen");
  assert.equal(await page.evaluate(`stageIdx(BYKEY[${JSON.stringify(key2)}],state.cards[${JSON.stringify(key2)}])`), 0);
  const log = await page.evaluate("state.log[dayKey()]");
  assert.equal(log.v, 2); assert.equal(log.a, 1);
  assert.deepEqual(errors, []); await ctx.close();
}

export async function v12_schwer_n_est_pas_un_oubli({ browser, pageUrl }) {
  const { page, ctx } = await open(browser, pageUrl, { local: { cards: due(1), settings: { updated: 1, recallFirst: true } } });
  await page.click("#go");
  const word = await page.evaluate("BYKEY[session.cur].d");
  await page.fill("#wi", word); await page.click("#wf button[type=submit]"); await page.click(".grades .g2");
  const log = await page.evaluate("state.log[dayKey()]");
  assert.equal(log.v, 1); assert.equal(log.a || 0, 0); await ctx.close();
}

export async function v12_annuler_une_carte_deja_synchronisee({ browser, pageUrl }) {
  const claude = mockClaude();
  const { page, ctx, errors } = await open(browser, pageUrl, { claude, local: { settings: { updated: 1 } } });
  await page.waitForFunction("sync.db"); await page.click("#go");
  const key = await page.evaluate("session.cur");
  await page.click(".opt"); await page.click("#next");
  await page.evaluate("flush()"); await page.waitForTimeout(100);
  assert.ok(await page.evaluate(`!!JSON.parse(window.__store["data/users/u1/p-"+deckOfKey(${JSON.stringify(key)})]).cards[${JSON.stringify(key)}]`), "la carte est en ligne");
  await page.click("#undo"); await page.evaluate("flush()"); await page.waitForTimeout(150);
  const local = await page.evaluate(`state.cards[${JSON.stringify(key)}]`);
  const remote = await page.evaluate(`JSON.parse(window.__store["data/users/u1/p-"+deckOfKey(${JSON.stringify(key)})]).cards[${JSON.stringify(key)}]`);
  assert.equal(local, undefined, "l'annulation tient malgré la copie en ligne"); assert.equal(remote, undefined);
  assert.deepEqual(errors, []); await ctx.close();
}

export async function v12_qcm_propositions_de_meme_nature({ browser, pageUrl }) {
  const { page, ctx } = await open(browser, pageUrl);
  const r = await page.evaluate(`(()=>{let bad=0,n=0;for(const c of CARDS.filter(x=>x.deck!=="perso").slice(0,400)){const k=wordKind(c.d);const q=qcmOptions(c);n++;if(q.opts.length!==4||q.opts[q.right]!==c.d)return {err:c.d};if(q.opts.some(o=>wordKind(o)!==k))bad++;}return {bad,n,v:wordKind("sich etw. vornehmen"),n2:wordKind("die Zumutung, -en"),a:wordKind("aufmerksam")};})()`);
  assert.equal(r.err, undefined);
  assert.equal(r.v, "v"); assert.equal(r.n2, "n-die"); assert.equal(r.a, "a");
  assert.ok(r.bad / r.n < 0.02, `propositions de nature différente : ${r.bad}/${r.n}`);
  await ctx.close();
}

export async function v12_import_garde_les_cartes_sm2_et_l_objectif({ browser, pageUrl }) {
  const { page, ctx } = await open(browser, pageUrl);
  const r = await page.evaluate(`(()=>{const d=sanitizeBackup({app:"wortwerk",cards:{"alltag-0001":{st:2,ivl:13,ease:2.5,due:Date.now()+DAY,last:1,lv:0}},settings:{daily:50,v9:1,recallFirst:true,triage:{"2":"2026-11-18"}}});return {n:Object.keys(d.cards).length,daily:d.settings.daily,v9:d.settings.v9,rf:d.settings.recallFirst,tri:d.settings.triage["2"]};})()`);
  assert.deepEqual(r, { n: 1, daily: 50, v9: 1, rf: true, tri: "2026-11-18" }); await ctx.close();
}

export async function v12_touches_chiffres_ne_changent_pas_une_faute({ browser, pageUrl }) {
  const { page, ctx } = await open(browser, pageUrl, { local: { cards: { "alltag-0000": { st: 2, ivl: 8, ease: 2.5, s: 8, reps: 3, lapses: 0, last: 1, due: Date.now() - DAY } }, settings: { updated: 1, recallFirst: true } } });
  await page.click("#go");
  await page.fill("#wi", "falsch"); await page.click("#wf button[type=submit]");
  await page.locator("body").focus(); await page.evaluate("document.activeElement.blur()");
  await page.keyboard.press("3");
  const s = await page.evaluate(`state.cards["alltag-0000"]`);
  assert.equal(s.ivl, 8, "la touche 3 ne note pas Gut une réponse fausse"); await ctx.close();
}
