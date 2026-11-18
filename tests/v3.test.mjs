// Nouveautés v3 : budget temps, capture depuis la lecture, lecteur, photo, renouvellement.
import assert from "node:assert/strict";
import fs from "node:fs";
import { open, mockClaude } from "./harness.mjs";
const DAY = 864e5;
const due = (n, deck = "alltag") => Object.fromEntries(Array.from({ length: n }, (_, i) => [`${deck}-${String(i).padStart(4, "0")}`, { st: 2, d: 5, s: 8, reps: 3, lapses: 0, last: Date.now() - 9 * DAY, due: Date.now() - DAY }]));
const totals = `(()=>{const per=todayStats();let nw=0,due=0;for(const id of ORDER){nw+=per[id].newLeft;due+=per[id].due+per[id].learn;}return {nw,due,per};})()`;

export async function budget_regle_les_mots_nouveaux_sur_le_temps({ browser, pageUrl }) {
  // 10 min/jour, 70 % pour les cartes = 420 s ; 9 s par passage, 27 s par mot nouveau.
  // v4 : le plafond par le temps devient facultatif ; on le réactive pour ce test (10 min).
  const B10 = { settings: { budget: true, minutes: 10, v4: 1, v5: 1, updated: 1 } };
  const A = await open(browser, pageUrl, { local: B10 });
  const a = await A.page.evaluate(totals); await A.ctx.close();
  assert.equal(a.nw, 15, "jour sans révision : 420 / 27 = 15 mots nouveaux");
  const B = await open(browser, pageUrl, { local: { ...B10, cards: due(30) } });
  const b = await B.page.evaluate(totals); await B.ctx.close();
  assert.equal(b.due, 30); assert.equal(b.nw, 5, "30 révisions = 270 s, il reste 150 s = 5 mots nouveaux");
  const C = await open(browser, pageUrl, { local: { ...B10, cards: due(60) } });
  const c = await C.page.evaluate(totals);
  const txt = await C.page.locator(".hero").innerText(); await C.ctx.close();
  assert.equal(c.nw, 0, "révisions au-delà du temps du jour : aucun mot nouveau");
  assert.match(txt, /keine neuen Wörter/i);
  const D = await open(browser, pageUrl, { local: { cards: due(60), settings: { budget: false, updated: 1 } } });
  const d = await D.page.evaluate(totals); await D.ctx.close();
  assert.equal(d.nw, 0, "v5 : 60 révisions dépassent déjà l'objectif de 50 cartes, pas de mot nouveau");
}

export async function plafond_du_jour_stable_pendant_la_seance({ browser, pageUrl }) {
  // Réviser ne doit pas faire apparaître des mots nouveaux en plus en cours de journée.
  const { page, ctx } = await open(browser, pageUrl, { local: { cards: due(30) } });
  const before = await page.evaluate(totals);
  await page.click("#go");
  for (let i = 0; i < 12; i++) { await page.keyboard.press("Space"); await page.keyboard.press("3"); }
  const after = await page.evaluate(`(()=>{const per=todayStats();let nw=0,nt=0;for(const id of ORDER){nw+=per[id].newLeft;nt+=per[id].newToday;}return nw+nt;})()`);
  await ctx.close();
  assert.equal(after, before.nw, "mots nouveaux restants + déjà introduits = plafond initial");
}

export async function reglages_v2_intacts_remplaces_reglages_modifies_gardes({ browser, pageUrl }) {
  const v2 = { zweig: 10, literatur: 3, wirtschaft: 5, alltag: 4, journal: 4, perso: 5 };
  const A = await open(browser, pageUrl, { local: { settings: { newPerDay: v2, updated: 5 } } });
  const a = await A.page.evaluate(`state.settings.newPerDay`); await A.ctx.close();
  assert.deepEqual(a, { zweig: 50, literatur: 50, wirtschaft: 50, alltag: 50, journal: 50, landwirtschaft: 50, perso: 50 }, "v5 : poids égaux entre tous les decks");
  const B = await open(browser, pageUrl, { local: { settings: { newPerDay: { ...v2, wirtschaft: 8 }, updated: 5 } } });
  const b = await B.page.evaluate(`state.settings.newPerDay.wirtschaft`); await B.ctx.close();
  assert.equal(b, 50, "v5 : parts égales imposées, à la demande de l'utilisateur");
}

export async function mot_croise_deja_dans_un_deck_passe_en_priorite({ browser, pageUrl }) {
  const { page, ctx, errors } = await open(browser, pageUrl);
  await page.click('[data-v="lesen"]');
  await page.fill("#qw", "Ungeduld"); await page.click("#qf button[type=submit]");
  const sheet = await page.locator("#sheet").innerText();
  assert.match(sheet, /die Ungeduld/); assert.match(sheet, /l'impatience/); assert.match(sheet, /noch nicht gelernt/);
  await page.click("#shprio");
  const r = await page.evaluate(`(()=>{const k=CARDS.find(c=>c.d==="die Ungeduld").key;const q=buildQueue();return {prio:!!state.prio[k],first:q.main[0]===k,c:(state.log[dayKey()]||{}).c,hidden:document.getElementById("sheet").hidden};})()`);
  // Une forme fléchie retrouve aussi sa carte.
  await page.fill("#qw", "erschütterte"); await page.click("#qf button[type=submit]");
  const infl = await page.locator("#sheet").innerText();
  await ctx.close();
  assert.deepEqual(r, { prio: true, first: true, c: 1, hidden: true });
  assert.match(infl, /erschüttern/);
  assert.deepEqual(errors, []);
}

export async function mot_inconnu_traduit_par_claude_garde_phrase_et_source({ browser, pageUrl }) {
  const ai = [{ d: "die Zumutung, -en", f: "l'exigence déraisonnable, l'affront", note: "Registre courant." }];
  const { page, ctx, errors } = await open(browser, pageUrl, { claude: mockClaude({ ai }) });
  await page.click('[data-v="lesen"]');
  await page.waitForSelector("#exo"); // Claude disponible
  await page.fill("#qw", "Zumutung");
  await page.click(".ctx summary"); await page.fill("#qc", "Das ist doch eine Zumutung!");
  await page.click("#qf button[type=submit]");
  await page.waitForFunction(`document.getElementById("shfr")&&document.getElementById("shfr").value.length>3`);
  const prompt = await page.evaluate(`window.__prompts[0].input`);
  await page.click("#shf button[type=submit]");
  const r = await page.evaluate(`(()=>{const c=state.custom[0];const q=buildQueue();return {d:c.d,f:c.f,e:c.e,src:c.src,prio:!!state.prio[c.id],first:q.main[0]===c.id,log:(state.log[dayKey()]||{}).c};})()`);
  await page.waitForTimeout(2200);
  const meta = JSON.parse(await page.evaluate(`window.__store["data/users/u1/p-meta"]`));
  await ctx.close();
  assert.match(prompt, /Zumutung/); assert.match(prompt, /Das ist doch eine Zumutung!/);
  assert.deepEqual(r, { d: "die Zumutung, -en", f: "l'exigence déraisonnable, l'affront", e: "Das ist doch eine Zumutung!", src: { title: "Zweig, chap. 1" }, prio: true, first: true, log: 1 });
  assert.equal(meta.custom[0].src.title, "Zweig, chap. 1", "la source est synchronisée");
  assert.deepEqual(errors, []);
}

export async function sans_claude_la_capture_reste_possible_a_la_main({ browser, pageUrl }) {
  const { page, ctx, errors } = await open(browser, pageUrl);
  await page.click('[data-v="lesen"]');
  assert.equal(await page.locator("#exo").count(), 0, "pas de bouton Claude sans Claude");
  assert.equal(await page.locator("#photo").count(), 0);
  await page.fill("#qw", "Zumutung"); await page.selectOption("#qs", "presse"); await page.click("#qf button[type=submit]");
  await page.fill("#shfr", "l'affront"); await page.click("#shf button[type=submit]");
  const c = await page.evaluate(`state.custom[0]`);
  await ctx.close();
  assert.equal(c.d, "Zumutung"); assert.equal(c.f, "l'affront"); assert.equal(c.src.title, "Journal");
  assert.deepEqual(errors, []);
}

const ARTICLE = "Die Koalition streitet über den Haushalt. Der Minister wies die Vorwürfe als haltlos zurück.\n\nViele Bürger empfinden die Pläne als Zumutung. Die Opposition spricht von einem Offenbarungseid.";

export async function coller_un_texte_lire_et_capturer({ browser, pageUrl }) {
  const store = {};
  const A = await open(browser, pageUrl, { claude: mockClaude({ store }), local: { cards: { "journal-0000": { st: 1, d: 5, s: 1, reps: 1, last: Date.now(), due: Date.now() + 6e5, step: 0 } } } });
  const page = A.page;
  await page.waitForFunction(`!!sync.db`);
  await page.click('[data-v="lesen"]'); await page.click("#paste");
  await page.fill("#pt", "Streit um den Haushalt"); await page.fill("#pb", ARTICLE); await page.click("#pf button[type=submit]");
  await page.waitForSelector("#reader .w");
  const marks = await page.evaluate(`({learn:[...document.querySelectorAll("#reader .w-l")].map(e=>e.textContent),deck:[...document.querySelectorAll("#reader .w-u")].map(e=>e.textContent),paras:document.querySelectorAll("#reader p").length})`);
  assert.deepEqual(marks.learn, ["Koalition"], "mot en cours d'apprentissage surligné");
  assert.ok(marks.deck.includes("Haushalt") && marks.deck.includes("Opposition"), "mots des decks repérés : " + marks.deck);
  assert.equal(marks.paras, 2);
  assert.ok(!marks.deck.includes("Der") && !marks.deck.includes("über"), "pas d'article ni de mot-outil repéré : " + marks.deck);
  // Mot des decks : traduction immédiate, sans Claude.
  await page.click('#reader .w:text-is("Haushalt")');
  assert.match(await page.locator("#sheet").innerText(), /le budget/);
  await page.keyboard.press("Escape");
  // Mot inconnu : ajout à la main, la phrase du texte devient l'exemple.
  await page.click('#reader .w:text-is("Offenbarungseid")');
  await page.fill("#shd", "der Offenbarungseid"); await page.fill("#shfr", "l'aveu d'échec"); await page.click("#shf button[type=submit]");
  const c = await page.evaluate(`state.custom[0]`);
  assert.equal(c.e, "Die Opposition spricht von einem Offenbarungseid.");
  assert.equal(c.src.title, "Streit um den Haushalt"); assert.ok(c.src.t);
  assert.equal(await page.locator('#reader .w-u:text-is("Offenbarungseid")').count(), 1, "le mot capturé est maintenant repéré dans le texte");
  await page.click("#readit");
  assert.equal(await page.evaluate(`(state.log[dayKey()]||{}).t`), 1);
  await page.waitForTimeout(2300);
  const keys = Object.keys(await page.evaluate(`window.__store`));
  assert.ok(keys.some(k => k.endsWith("p-texts")) && keys.some(k => k.includes("p-tx-")), "index et corps du texte synchronisés : " + keys);
  Object.assign(store, await page.evaluate(`window.__store`)); // le « serveur » survit à l'appareil A
  await A.ctx.close();
  // Deuxième appareil, cache vide : le texte et son corps reviennent du serveur.
  const B = await open(browser, pageUrl, { claude: mockClaude({ store }), local: {} });
  await B.page.waitForFunction(`!!sync.db && state.texts.length===1`);
  await B.page.click('[data-v="lesen"]'); await B.page.click(".trow");
  await B.page.waitForSelector("#reader .w");
  const body = await B.page.locator("#reader").innerText();
  assert.match(body, /Offenbarungseid/);
  // Suppression : le texte part du serveur, le mot capturé reste.
  await B.page.click("#deltext"); await B.page.click("#deltext");
  await B.page.waitForTimeout(2300);
  const after = await B.page.evaluate(`({keys:Object.keys(window.__store),texts:state.texts.length,custom:state.custom.length})`);
  await B.ctx.close();
  assert.ok(!after.keys.some(k => k.includes("p-tx-")), "corps supprimé du serveur");
  assert.deepEqual([after.texts, after.custom], [0, 1]);
  assert.deepEqual([...A.errors, ...B.errors], []);
}

export async function claude_propose_les_mots_utiles_d_un_texte({ browser, pageUrl }) {
  const ai = [[{ d: "die Zumutung, -en", f: "l'affront", e: "Viele Bürger empfinden die Pläne als Zumutung." }, { d: "der Haushalt, -e", f: "le budget", e: "Die Koalition streitet über den Haushalt." }, { d: 5 }, { d: "haltlos", f: "sans fondement", e: "…" }]];
  const { page, ctx, errors } = await open(browser, pageUrl, { claude: mockClaude({ ai }) });
  await page.click('[data-v="lesen"]'); await page.waitForSelector("#exo");
  await page.evaluate(b => { const t = addText({ title: "Test", kind: "presse", body: b }); openText(t.id); }, ARTICLE);
  await page.click("#ext");
  await page.waitForSelector("[data-pick]");
  const rows = await page.locator(".gloss .withacts").allInnerTexts();
  assert.equal(rows.length, 3, "entrée mal formée écartée");
  assert.match(rows[1], /schon in Presse/);
  await page.check('[data-pick="0"]'); await page.click("#addpick");
  const r = await page.evaluate(`state.custom.map(c=>[c.d,c.e,c.src.title])`);
  await ctx.close();
  assert.deepEqual(r, [["die Zumutung, -en", "Viele Bürger empfinden die Pläne als Zumutung.", "Test"]], "seuls les mots cochés sont ajoutés");
  assert.deepEqual(errors, []);
}

export async function photo_d_une_page_devient_un_texte({ browser, pageUrl }) {
  const ai = [{ title: "", text: "Sofort erscheint der Diener – sonderbar, er scheint gar nicht erstaunt.\n\nIch war zu erregt." }];
  const { page, ctx, errors } = await open(browser, pageUrl, { claude: mockClaude({ ai }) });
  await page.click('[data-v="lesen"]'); await page.waitForSelector("#photo");
  const png = "/tmp/claude-0/ww-page.png"; fs.mkdirSync("/tmp/claude-0", { recursive: true });
  fs.writeFileSync(png, Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64"));
  await page.setInputFiles("#photoin", png);
  await page.waitForSelector("#reader .w");
  const r = await page.evaluate(`({n:state.texts.length,kind:state.texts[0].kind,images:window.__prompts[0].images,known:[...document.querySelectorAll("#reader .w-u")].map(e=>e.textContent)})`);
  await ctx.close();
  assert.equal(r.n, 1); assert.equal(r.kind, "livre"); assert.equal(r.images, 1, "la photo est envoyée à Claude");
  assert.ok(r.known.includes("sonderbar") && r.known.includes("erregt"), "mots du deck Zweig repérés : " + r.known);
  assert.deepEqual(errors, []);
}

export async function renouveler_un_deck_ajoute_des_mots_revisables({ browser, pageUrl }) {
  const store = {};
  const ai = [[{ d: "die Stichwahl, -en", f: "le second tour (scrutin)", e: "In der Stichwahl treten die beiden Bestplatzierten an." }, { d: "die Koalition", f: "doublon", e: "x" }, { d: "der Wahlkreis, -e", f: "la circonscription", e: "Sie gewann ihren Wahlkreis direkt." }]];
  const A = await open(browser, pageUrl, { claude: mockClaude({ store, ai }) });
  const page = A.page;
  await page.waitForFunction(`!!sync.db`);
  await page.click('[data-v="decks"]'); await page.waitForSelector("#gengo");
  const before = await page.evaluate(`reserve("journal")`);
  await page.click('[data-gt="Élections et sondages"]'); await page.click("#gengo");
  await page.waitForFunction(`state.gen.journal.length===2`);
  const r = await page.evaluate(`({ids:state.gen.journal.map(c=>c.id),th:state.gen.journal[0].th,res:reserve("journal"),deck:BYKEY[state.gen.journal[0].id].deck,known:/koalition/.test(window.__prompts[0].input)})`);
  assert.equal(r.res, before + 2, "le doublon est écarté"); assert.equal(r.deck, "journal"); assert.equal(r.th, "Élections et sondages");
  assert.ok(r.known, "Claude reçoit la liste des mots déjà présents");
  // Réviser un mot généré : sa progression va dans le document du deck.
  await page.evaluate(`state.cards[state.gen.journal[0].id]=schedule(undefined,3,Date.now());markDirty("journal");flush()`);
  await page.waitForTimeout(2300);
  const s = await page.evaluate(`window.__store`);
  assert.equal(JSON.parse(s["data/users/u1/p-gen-journal"]).cards.length, 2);
  assert.ok(JSON.parse(s["data/users/u1/p-journal"]).cards[r.ids[0]]);
  Object.assign(store, s);
  await A.ctx.close();
  // Autre appareil : les mots générés arrivent ; en supprimer un ne le fait pas revenir.
  const B = await open(browser, pageUrl, { claude: mockClaude({ store }), local: {} });
  await B.page.waitForFunction(`!!sync.db && state.gen.journal.length===2`);
  await B.page.evaluate(id => deleteCustom(id), r.ids[1]);
  await B.page.waitForTimeout(2300); for (const k of Object.keys(store)) delete store[k]; Object.assign(store, await B.page.evaluate(`window.__store`)); await B.ctx.close();
  const C = await open(browser, pageUrl, { claude: mockClaude({ store }), local: { gen: { journal: [{ id: r.ids[1], d: "der Wahlkreis, -e", f: "x", e: "", u: 1 }] } } });
  await C.page.waitForFunction(`!!sync.db`); await C.page.waitForTimeout(600);
  const left = await C.page.evaluate(`state.gen.journal.map(c=>c.id)`); await C.ctx.close();
  assert.deepEqual(left, [r.ids[0]]);
  assert.deepEqual([...A.errors, ...B.errors, ...C.errors], []);
}

export async function erreur_de_claude_ne_casse_rien({ browser, pageUrl }) {
  const ai = [{ __error: "rate_limited" }, { __error: "not_granted" }];
  const { page, ctx, errors } = await open(browser, pageUrl, { claude: mockClaude({ ai }) });
  await page.click('[data-v="decks"]'); await page.waitForSelector("#gengo");
  await page.click("#gengo");
  await page.waitForFunction(`/Zu viele Anfragen/.test(document.getElementById("toast").textContent)`);
  await page.click('[data-v="lesen"]'); await page.fill("#qw", "Zumutung"); await page.click("#qf button[type=submit]");
  await page.waitForFunction(`/verweigert/.test(document.getElementById("sheet").textContent)`);
  await page.fill("#shfr", "l'affront"); await page.click("#shf button[type=submit]");
  const n = await page.evaluate(`state.custom.length`);
  await ctx.close();
  assert.equal(n, 1, "la saisie manuelle reste possible après un refus");
  assert.deepEqual(errors, []);
}

export async function temps_passe_mesure_et_annulable({ browser, pageUrl }) {
  const { page, ctx } = await open(browser, pageUrl);
  await page.click("#go"); await page.waitForTimeout(300);
  await page.keyboard.press("1"); await page.keyboard.press("Space");
  const ms = await page.evaluate(`(state.log[dayKey()]||{}).ms||0`);
  await page.click("#undo");
  const back = await page.evaluate(`(state.log[dayKey()]||{}).ms||0`);
  await ctx.close();
  assert.ok(ms >= 250 && ms < 60000, "durée enregistrée : " + ms); assert.equal(back, 0);
}

export async function sauvegarde_v3_aller_retour({ browser, pageUrl }) {
  const { page, ctx } = await open(browser, pageUrl);
  const r = await page.evaluate(b => {
    const t = addText({ title: "T", kind: "presse", body: b });
    captureWord("die Zumutung", "l'affront", "Satz.", { t: t.id, title: "T" });
    state.gen.journal.push({ id: "journal-gabc0", d: "die Stichwahl", f: "le second tour", e: "", th: "x", u: 5 });
    const data = { app: "wortwerk", v: 3, settings: state.settings, cards: state.cards, log: state.log, custom: state.custom, deleted: state.deleted, gen: { ...state.gen, pirate: [{ id: "x" }] }, texts: [...state.texts, { id: "../evil", title: "x" }], prio: state.prio, bodies: { [t.id]: b, autre: "x" } };
    const s = sanitizeBackup(JSON.parse(JSON.stringify(data)));
    return { texts: s.texts.map(x => x.title), bodies: Object.values(s.bodies), gen: Object.keys(s.gen), g: s.gen.journal.map(c => c.id), src: s.custom[0].src.title, prio: Object.keys(s.prio).length, c: s.log[dayKey()].c, min: s.settings.minutes };
  }, ARTICLE);
  await ctx.close();
  assert.deepEqual(r, { texts: ["T"], bodies: [ARTICLE], gen: ["alltag", "journal", "landwirtschaft"], g: ["journal-gabc0"], src: "T", prio: 1, c: 1, min: 15 });
}

export async function lecteur_et_fiche_sans_debordement_mobile({ browser, pageUrl }) {
  const { page, ctx, errors } = await open(browser, pageUrl, { viewport: { width: 360, height: 760 } });
  await page.click('[data-v="lesen"]');
  await page.evaluate(b => { const t = addText({ title: "Bundesverfassungsgerichtsentscheidung zur Schuldenbremse", kind: "presse", body: b + " Donaudampfschifffahrtsgesellschaftskapitänsmütze." }); openText(t.id); }, ARTICLE);
  await page.waitForSelector("#reader .w");
  await page.click('#reader .w:text-is("Zumutung")');
  const over = await page.evaluate(`document.documentElement.scrollWidth - document.documentElement.clientWidth`);
  const box = await page.locator("#sheet").boundingBox();
  await ctx.close();
  assert.ok(over <= 0, "le lecteur déborde de " + over + "px");
  assert.ok(box.x >= 0 && box.x + box.width <= 360, "la fiche tient dans l'écran");
  assert.deepEqual(errors, []);
}

export async function deck_landwirtschaft_present_et_renouvelable({ browser, pageUrl }) {
  const ai = [[{ d: "die Hofübergabe, -n", f: "la transmission de la ferme", e: "Die Hofübergabe an die Tochter ist für 2027 geplant." }]];
  const { page, ctx, errors } = await open(browser, pageUrl, { claude: mockClaude({ ai }), local: { settings: { newPerDay: { zweig: 10, literatur: 3, wirtschaft: 5, alltag: 4, journal: 4, perso: 5 }, updated: 5 } } });
  const r = await page.evaluate(`({n:CARDS.filter(c=>c.deck==="landwirtschaft").length,np:state.settings.newPerDay.landwirtschaft,on:state.settings.enabled.landwirtschaft,left:todayStats().landwirtschaft.newLeft,ex:lookupKey("Gülle")&&BYKEY[lookupKey("Gülle")].deck})`);
  assert.ok(r.n >= 110); assert.equal(r.np, 50); assert.equal(r.on, true); assert.ok(r.left > 0, "des mots Landwirtschaft entrent dans la séance"); assert.equal(r.ex, "landwirtschaft");
  await page.click('[data-v="decks"]'); await page.waitForSelector("#gengo");
  await page.click('[data-gd="landwirtschaft"]'); await page.click("#gengo");
  await page.waitForFunction(`state.gen.landwirtschaft.length===1`);
  const p = await page.evaluate(`({deck:BYKEY[state.gen.landwirtschaft[0].id].deck,prompt:/agricole/.test(window.__prompts[0].input)})`);
  await ctx.close();
  assert.deepEqual(p, { deck: "landwirtschaft", prompt: true });
  assert.deepEqual(errors, []);
}

// ---------- v4 ----------
export async function v5_cinquante_cartes_par_jour_tous_decks_a_parts_egales({ browser, pageUrl }) {
  const { page, ctx } = await open(browser, pageUrl);
  const r = await page.evaluate(`(()=>{const q=buildQueue();const decks={};q.main.forEach(k=>{const d=BYKEY[k].deck;decks[d]=(decks[d]||0)+1;});return {n:q.main.length,decks};})()`);
  await ctx.close();
  assert.equal(r.n, 50);
  const v = ["zweig", "wirtschaft", "alltag", "journal", "landwirtschaft", "literatur"].map(d => r.decks[d] || 0);
  assert.ok(Math.max(...v) - Math.min(...v) <= 1, "parts égales : " + JSON.stringify(r.decks));
}

export async function v5_les_revisions_comptent_dans_l_objectif({ browser, pageUrl }) {
  const now = Date.now(), cards = {};
  for (let i = 0; i < 20; i++) cards[`alltag-${String(i).padStart(4, "0")}`] = { st: 2, d: 5, s: 3, reps: 2, last: now - 5 * 864e5, due: now - 864e5 };
  const { page, ctx } = await open(browser, pageUrl, { local: { cards } });
  const n = await page.evaluate(`(()=>{const q=buildQueue();return q.main.length+q.learn.length;})()`);
  await ctx.close();
  assert.equal(n, 50, "20 révisions + 30 nouvelles");
}

export async function v8_ecrire_en_allemand_dans_une_phrase_a_trou({ browser, pageUrl }) {
  const now = Date.now();
  const { page, ctx, errors } = await open(browser, pageUrl, { local: { settings: { enabled: { zweig: false, literatur: false, alltag: false, journal: false, landwirtschaft: false, perso: false }, updated: 1 } } });
  const key = await page.evaluate(`CARDS.find(c=>c.deck==="wirtschaft"&&hasCloze(c)&&/^die /.test(c.d)).key`);
  await page.evaluate(`(()=>{state.cards[${JSON.stringify(key)}]={st:2,d:5,s:12,reps:4,lv:2,last:${now}-13*DAY,due:${now}-1000};startSession({main:[${JSON.stringify(key)}],learn:[]});})()`);
  const c = await page.evaluate(`BYKEY[session.cur]`);
  const front = await page.locator(".card").innerText();
  const word = c.d.split(",")[0].replace(/^(der|die|das) /, "");
  assert.ok(!front.includes(c.f), "aucun indice en français : " + front);
  assert.ok(!front.includes(word), "le mot allemand est masqué : " + front);
  assert.match(front, new RegExp(word[0] + "…"), "première lettre en indice");
  assert.equal(await page.locator("#speak").count(), 0, "pas d'audio qui donnerait la réponse");
  await page.fill("#wi", word); await page.press("#wi", "Enter");
  const v = await page.locator(".verdict").innerText();
  assert.match(v, /Richtig/); assert.match(v, /die/, "rappel de l'article");
  assert.ok((await page.locator(".card").innerText()).includes(c.f), "après réponse : le sens français");
  // Retourner : français au recto, allemand au verso.
  await page.evaluate(`(()=>{const k=CARDS.find(c=>c.deck==="wirtschaft"&&c.key!==${JSON.stringify(key)}).key;state.cards[k]={st:1,d:5,s:1,reps:1,lv:1,last:Date.now(),due:Date.now()-1};session.cur=k;session.q=null;session.shown=false;renderReview();})()`);
  const c2 = await page.evaluate(`BYKEY[session.cur]`);
  const f2 = await page.locator(".card").innerText();
  assert.ok(f2.includes(c2.f) && !f2.includes(c2.d.split(",")[0].replace(/^(der|die|das) /, "")), "carte à retourner : français d'abord, allemand masqué");
  await page.click("#show");
  assert.ok((await page.locator(".card").innerText()).includes(c2.d), "verso : l'allemand");
  assert.deepEqual(errors, []); await ctx.close();
}

export async function v4_retirer_une_carte_trop_facile_et_annuler({ browser, pageUrl }) {
  const now = Date.now();
  const { page, ctx } = await open(browser, pageUrl, { local: { cards: { "alltag-0000": { st: 2, d: 5, s: 3, reps: 3, last: now - 5 * 864e5, due: now - 864e5 } } } });
  await page.click("#go");
  await page.evaluate(`(()=>{session.main=session.main.filter(k=>k!=="alltag-0000");session.main.unshift(session.cur);session.cur="alltag-0000";renderReview();})()`);
  await page.click("#known");
  assert.equal(await page.evaluate(`state.cards["alltag-0000"].st`), -1, "carte en révision retirée");
  await page.click("#undo");
  assert.equal(await page.evaluate(`state.cards["alltag-0000"].st`), 2, "annulation rétablit la carte");
  await ctx.close();
}

export async function v4_reviser_un_chapitre_passe({ browser, pageUrl }) {
  const { page, ctx } = await open(browser, pageUrl, { local: { settings: { chapter: 8, updated: 1 } } });
  await page.click('[data-v="lesen"]');
  await page.click('.chap[data-c="3"]');
  await page.click("#chapgo");
  const r = await page.evaluate(`({label:session.label,all:[session.cur,...session.main].every(k=>BYKEY[k].deck==="zweig"&&BYKEY[k].c===3),n:session.total})`);
  await ctx.close();
  assert.equal(r.label, "Zweig, Kapitel 2", "chapitre Gutenberg 3 = chapitre 2 du livre"); assert.ok(r.all); assert.ok(r.n > 5);
}

export async function v4_fiche_fresh2desk_dans_les_decks({ browser, pageUrl }) {
  const { page, ctx } = await open(browser, pageUrl);
  const r = await page.evaluate(`({w:DECKS.wirtschaft.cards.some(c=>c.d.startsWith("die Absichtserklärung")),l:DECKS.landwirtschaft.cards.some(c=>c.d.startsWith("die Mindestbestellmenge"))})`);
  await ctx.close();
  assert.ok(r.w && r.l);
}

export async function v5_niveaux_qcm_puis_ecriture({ browser, pageUrl }) {
  const now = Date.now();
  // wirtschaft-0000 « der Umsatz » en apprentissage → QCM ; wirtschaft-0002 en révision → écrire.
  const { page, ctx, errors } = await open(browser, pageUrl, { local: { settings: { enabled: { zweig: false, literatur: false, alltag: false, journal: false, landwirtschaft: false, perso: false }, daily: 2, v5: 1, v4: 1, updated: 1 },
    cards: { "wirtschaft-0000": { st: 1, d: 5, s: 1, reps: 1, step: 1, last: now - 864e5, due: now - 1000 }, "wirtschaft-0002": { st: 2, d: 5, s: 12, reps: 4, last: now - 13 * 864e5, due: now - 1000 } } } });
  await page.evaluate(`startSession({main:["wirtschaft-0000","wirtschaft-0002"],learn:[]})`);
  assert.equal(await page.locator(".opt").count(), 4, "QCM à 4 choix");
  const right = await page.evaluate(`session.q.right`);
  await page.click(`.opt[data-o="${right}"]`);
  assert.equal(await page.locator(".opt.right").count(), 1);
  await page.click("#next");
  assert.equal(await page.evaluate(`state.cards["wirtschaft-0000"].reps`), 2);
  const d = await page.evaluate(`BYKEY[session.cur].d`);
  assert.equal(d, "die Bilanz, -en");
  await page.fill("#wi", "Bilanz"); await page.press("#wi", "Enter");
  assert.match(await page.locator(".verdict").innerText(), /Richtig/);
  assert.match(await page.locator(".verdict").innerText(), /die/, "rappel de l'article");
  await page.click("#next");
  assert.ok(await page.evaluate(`state.cards["wirtschaft-0002"].due>Date.now()+5*864e5`), "réponse juste = intervalle long");
  assert.deepEqual(errors, []); await ctx.close();
}

export async function v5_correction_des_reponses_ecrites({ browser, pageUrl }) {
  const { page, ctx } = await open(browser, pageUrl);
  const r = await page.evaluate(`[["Bilanz",{d:"die Bilanz, -en"}],["der Bilanz",{d:"die Bilanz, -en"}],["Bilnaz",{d:"die Bilanz, -en"}],["Bauerin",{d:"der Bauer, -n ; die Bäuerin, -nen"}],["sich verabreden",{d:"sich verabreden ; die Verabredung"}],["Katze",{d:"die Bilanz, -en"}]].map(([a,c])=>checkAnswer(a,c).v)`);
  await ctx.close();
  assert.deepEqual(r, ["ok", "mid", "mid", "mid", "ok", "ko"]);
}

export async function v6_choisir_puis_retourner_puis_ecrire({ browser, pageUrl }) {
  const { page, ctx, errors } = await open(browser, pageUrl, { local: { settings: { enabled: { zweig: false, literatur: false, alltag: false, journal: false, landwirtschaft: false, perso: false }, updated: 1 } } });
  const r = await page.evaluate(`(()=>{const c=CARDS.find(x=>x.deck==="wirtschaft"&&!x.prod), now=Date.now(), out=[];
    let s=schedule(undefined,3,now,c); out.push(stageOf(c,s));          // choisi juste → retourner
    s=schedule(s,3,now,c); out.push(stageOf(c,s), s.st);               // retourné, su → écrire, encore en apprentissage
    s=schedule(s,1,now,c); out.push(stageOf(c,s));                     // écrit faux → on revient à retourner
    s=schedule(s,3,now,c); s=schedule(s,3,now,c); out.push(s.st, Math.round((s.due-now)/DAY)>=1); // écrit juste → révision
    out.push(stageOf(c,s));                                             // les révisions se font par écrit
    return out;})()`);
  assert.deepEqual(r, [2, 3, 1, 2, 2, true, 3]);
  assert.deepEqual(errors, []); await ctx.close();
}

export async function v6_fautes_d_ecriture_demain_sinon_loin_et_plafond({ browser, pageUrl }) {
  const { page, ctx } = await open(browser, pageUrl);
  const r = await page.evaluate(`(()=>{const c=CARDS.find(x=>x.deck==="wirtschaft"&&!x.prod), now=Date.now();
    const rev={st:2,d:4,s:200,reps:8,lapses:0,last:now-40*DAY,due:now,lv:2};
    const ko=schedule(rev,1,now,c), mid=schedule(rev,2,now,c), ok=schedule(rev,3,now,c), easy=schedule(rev,4,now,c);
    const after=schedule(ko,3,tomorrow()+1,c);
    return {ko:ko.due===tomorrow(), mid:mid.due===tomorrow(), okDays:Math.round((ok.due-now)/DAY), easyDays:Math.round((easy.due-now)/DAY), lapses:ko.lapses, afterDays:Math.round((after.due-tomorrow())/DAY)};})()`);
  await ctx.close();
  assert.ok(r.ko && r.mid, "une faute → demain");
  assert.ok(r.okDays <= 45 && r.easyDays <= 45 && r.okDays >= 20, "sans faute : loin, mais au plus 45 jours : " + JSON.stringify(r));
  assert.equal(r.lapses, 1);
  assert.ok(r.afterDays >= 1 && r.afterDays < r.okDays, "puis l'intervalle regrandit progressivement : " + r.afterDays);
}

export async function v6_tri_d_un_chapitre_de_zweig({ browser, pageUrl }) {
  const { page, ctx, errors } = await open(browser, pageUrl);
  await page.click("#tri");
  const n = await page.locator(".chips .chip:not(.easy)").count();
  assert.ok(n > 50, "beaucoup de mots à trier au chapitre 1 : " + n);
  const ids = await page.evaluate(`[...document.querySelectorAll(".chips .chip:not(.easy)")].slice(0,3).map(b=>b.dataset.id)`);
  for (const id of ids) await page.click(`.chip[data-id="${id}"]`);
  await page.click("#tok");
  const r = await page.evaluate(`({known:${JSON.stringify(ids)}.map(id=>state.cards[id]&&state.cards[id].st), tri:!!state.settings.triage[2], easy:triageWords(2).easy.length, kept:triageWords(2).hard.length})`);
  assert.deepEqual(r.known, [-1, -1, -1]);
  assert.ok(r.tri); assert.equal(r.easy, 0, "les mots transparents sont retirés d'office");
  assert.equal(r.kept, n - 3, "les autres mots restent à apprendre");
  assert.deepEqual(errors, []); await ctx.close();
}

export async function v6_reglages_migres_l_emportent_sur_la_copie_synchronisee({ browser, pageUrl }) {
  // Copie serveur v5 avec seul Zweig actif (cas réel) : la v6 réactive tous les decks et le serveur reçoit les nouveaux réglages.
  const store = { "data/users/u1/p-meta": JSON.stringify({ settings: { chapter: 2, budget: true, daily: 50, enabled: { zweig: true, alltag: false, journal: false, landwirtschaft: false, literatur: false, wirtschaft: false, perso: false }, newPerDay: { zweig: 10 }, v3: 1, v4: 1, v5: 1, updated: 1794933260938 } }) };
  const { page, ctx } = await open(browser, pageUrl, { claude: mockClaude({ store }) });
  await page.waitForFunction(`document.getElementById("sync").textContent==="Synchronisiert"`, null, { timeout: 5000 });
  await page.waitForTimeout(300);
  const meta = JSON.parse(await page.evaluate(`window.__store["data/users/u1/p-meta"]`));
  await ctx.close();
  assert.ok(Object.values(meta.settings.enabled).every(Boolean), JSON.stringify(meta.settings.enabled));
  assert.equal(meta.settings.budget, false); assert.equal(meta.settings.v6, 1);
}

export async function v6_page_actu_avec_trois_articles_du_jour({ browser, pageUrl }) {
  const { page, ctx, errors } = await open(browser, pageUrl);
  assert.equal(await page.evaluate(`TABS[0]`), "news", "Actu est le premier onglet");
  await page.click('[data-v="news"]');
  const links = await page.locator(".articles a").evaluateAll(a => a.map(x => x.href));
  const seen = await page.evaluate(`newsSeen().day===dayKey()`);
  await page.click("#tocards");
  const cur = await page.evaluate(`current`);
  await ctx.close();
  assert.equal(links.length, 3);
  assert.ok(links.some(u => u.includes("spiegel.de")) && links.some(u => u.includes("zeit.de")) && links.some(u => u.includes("faz.net")));
  assert.ok(seen, "la visite du jour est notée : la page ne s'ouvre d'office qu'une fois par jour");
  assert.equal(cur, "heute"); assert.deepEqual(errors, []);
}

export async function v7_carte_retournee_revient_dans_1_3_ou_5_jours({ browser, pageUrl }) {
  const { page, ctx, errors } = await open(browser, pageUrl);
  const r = await page.evaluate(`(()=>{const c=CARDS.find(x=>x.deck==="wirtschaft"&&!x.prod), now=Date.now();
    const flip=schedule(undefined,3,now,c);                       // choisi juste → carte à retourner
    const d=g=>{const s=schedule(flip,g,now,c); return [Math.round((s.due-tomorrow())/DAY)+1, stageOf(c,s)];};
    return {stage:stageOf(c,flip), ko:d(1), ok:d(3), easy:d(4), label:fmtIvl(schedule(flip,3,now,c).due-now)};})()`);
  assert.equal(r.stage, 2);
  assert.deepEqual(r.ko, [1, 2], "Nochmal : demain, toujours à retourner");
  assert.deepEqual(r.ok, [3, 3], "Gewusst : dans 3 jours, puis à écrire");
  assert.deepEqual(r.easy, [5, 3], "Leicht : dans 5 jours, puis à écrire");
  assert.equal(r.label, "3 Tage");
  assert.deepEqual(errors, []); await ctx.close();
}
