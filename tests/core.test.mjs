// Logique métier : planificateur FSRS, file du jour, annulation, préparation de chapitre.
import assert from "node:assert/strict";
import { open } from "./harness.mjs";

export async function fsrs_intervalles_coherents({ browser, pageUrl }) {
  const { page, ctx } = await open(browser, pageUrl);
  const r = await page.evaluate(`(()=>{const now=Date.now();
    const g=[1,2,3,4].map(x=>schedule(undefined,x,now));
    const rev={st:2,d:5,s:10,reps:3,lapses:0,last:now-10*DAY,due:now};
    const rv=[1,2,3,4].map(x=>schedule(rev,x,now));
    return {newSt:g.map(c=>c.st),newDue:g.map(c=>Math.round((c.due-now)/MIN)),revSt:rv.map(c=>c.st),revDays:rv.map(c=>Math.round((c.due-now)/DAY)),lapses:rv[0].lapses};})()`);
  await ctx.close();
  // v6 : un mot nouveau reste en apprentissage (choisir → retourner → écrire) et revient dans la séance.
  assert.deepEqual(r.newSt, [1, 1, 1, 1]);
  assert.deepEqual(r.newDue.slice(0, 3), [1, 1, 1]);
  // v6 : une faute en révision → demain, sans réapprentissage dans la séance.
  assert.deepEqual(r.revSt, [2, 2, 2, 2]);
  assert.ok(r.revDays[1] < r.revDays[2] && r.revDays[2] < r.revDays[3], "difficile < bien < facile : " + r.revDays);
  assert.equal(r.lapses, 1);
}

export async function compteur_du_jour_egal_a_la_file({ browser, pageUrl }) {
  // FR → DE activé sur Wirtschaft sans aucune carte vue : les cartes inverses ne sont pas servables.
  const { page, ctx } = await open(browser, pageUrl, { local: { settings: { prod: { wirtschaft: true }, newPerDay: { wirtschaft: 200 }, updated: 1 } } });
  const r = await page.evaluate(`(()=>{const per=todayStats();let n=0;for(const id of ORDER)n+=per[id].due+per[id].learn+per[id].newLeft;const q=buildQueue();return {shown:n,queue:q.main.length+q.learn.length};})()`);
  await ctx.close();
  assert.equal(r.shown, r.queue);
}

export async function annuler_retablit_le_journal({ browser, pageUrl }) {
  const { page, ctx } = await open(browser, pageUrl);
  await page.click("#go");
  await page.keyboard.press("1"); // v6 : un mot nouveau commence par un choix
  await page.keyboard.press("Space");
  const after = await page.evaluate(`(state.log[dayKey()]||{n:0}).n`);
  await page.click("#undo");
  const undone = await page.evaluate(`(state.log[dayKey()]||{n:0}).n`);
  await ctx.close();
  assert.equal(after, 1);
  assert.equal(undone, 0);
}

export async function preparer_chapitre_ne_vaut_que_pour_aujourdhui({ browser, pageUrl }) {
  const { page, ctx } = await open(browser, pageUrl);
  await page.click('[data-v="lesen"]');
  await page.click("#boost");
  const r = await page.evaluate(`({setting:state.settings.newPerDay.zweig, left:todayStats().zweig.newLeft, unseen:CARDS.filter(c=>c.deck==="zweig"&&!state.cards[c.key]&&c.c<=state.settings.chapter+1).length})`);
  await ctx.close();
  assert.equal(r.setting, 50, "le réglage permanent ne doit pas changer");
  assert.equal(r.left, r.unseen, "tous les mots jusqu'au chapitre suivant sont proposés aujourd'hui");
}

export async function onglet_pendant_revision_quitte_la_session({ browser, pageUrl }) {
  const { page, ctx } = await open(browser, pageUrl);
  await page.click("#go");
  await page.click('[data-v="decks"]');
  const inReview = await page.locator(".review").count();
  const sel = await page.getAttribute('[data-v="decks"]', "aria-selected");
  await ctx.close();
  assert.equal(inReview, 0, "la vue Decks doit s'afficher");
  assert.equal(sel, "true");
}

export async function toujours_allemand_vers_francais({ browser, pageUrl }) {
  // v8 : plus de cartes FR → DE, même si d'anciens réglages les demandaient.
  const { page, ctx } = await open(browser, pageUrl, { local: { settings: { prod: { wirtschaft: true }, dir: { wirtschaft: "fr" }, enabled: { zweig: false, literatur: false, alltag: false, journal: false, perso: false }, updated: 1 } } });
  const r = await page.evaluate(`({prod:CARDS.some(c=>c.prod), fr:CARDS.some(c=>frFirst(c))})`);
  await page.evaluate(`startSession()`);
  const c = await page.evaluate(`BYKEY[session.cur]`);
  const front = await page.locator(".card").innerText();
  const opts = await page.locator(".opt").allInnerTexts();
  await ctx.close();
  assert.deepEqual(r, { prod: false, fr: false });
  // Choisir : le mot français, la phrase allemande à trou, quatre propositions en allemand.
  assert.ok(front.includes(c.f), "le QCM montre le français : " + front);
  assert.ok(!front.includes(c.d.split(",")[0].replace(/^(der|die|das) /, "")), "mot allemand masqué : " + front);
  assert.ok(opts.some(o => o.includes(c.d)) && !opts.some(o => o.includes(c.f)), "propositions en allemand");
}

export async function compte_a_rebours_en_retard({ browser, pageUrl }) {
  const now = Date.now();
  const { page, ctx } = await open(browser, pageUrl, { local: { cards: { "alltag-0000": { st: 2, d: 5, s: 3, reps: 2, last: now - 9 * 864e5, due: now - 2 * 864e5 } } } });
  await page.click('[data-v="decks"]');
  await page.click('[data-browse="alltag"]');
  const txt = await page.locator(".gloss").first().innerText();
  await ctx.close();
  assert.ok(!/dans 1 min/.test(txt), "une carte en retard n'est pas « dans 1 min »");
  assert.match(txt, /fällig/);
}
