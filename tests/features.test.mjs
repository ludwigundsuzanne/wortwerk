// Parcours utilisateur : ajout, doublons, édition, suppression, import, compatibilité, affichage.
import assert from "node:assert/strict";
import fs from "node:fs";
import { open, mockClaude } from "./harness.mjs";

export async function ajout_simple_et_doublon({ browser, pageUrl }) {
  const { page, ctx, errors } = await open(browser, pageUrl);
  await page.click('[data-v="neu"]');
  await page.fill("#ad", "der Umsatz"); await page.fill("#af", "le CA"); await page.click("#addb");
  const warn = await page.locator("#dupmsg").innerText();
  assert.match(warn, /gibt es schon in Wirtschaft/);
  assert.equal(await page.evaluate(`state.custom.length`), 0, "pas d'ajout au premier clic sur un doublon");
  await page.click("#addb"); // « Ajouter quand même »
  assert.equal(await page.evaluate(`state.custom.length`), 1);
  await page.fill("#ad", "die Gewinnwarnung"); await page.fill("#af", "l'avertissement sur résultats"); await page.click("#addb");
  assert.equal(await page.evaluate(`state.custom.length`), 2);
  await ctx.close();
  assert.deepEqual(errors, []);
}

export async function ajout_en_serie_rapporte_les_rejets({ browser, pageUrl }) {
  const { page, ctx } = await open(browser, pageUrl);
  await page.click('[data-v="neu"]');
  await page.fill("#bulk", "die Abmahnung | l'avertissement | Er bekam eine Abmahnung; danach war er vorsichtig.\nder Umsatz | le CA\nder Zwischenstand\nder Zwischenruf\tl'interjection");
  await page.click("#bulkgo");
  const res = await page.locator("#bulkres").innerText();
  const custom = await page.evaluate(`state.custom.map(c=>[c.d,c.f,c.e])`);
  await ctx.close();
  assert.equal(custom.length, 2);
  assert.deepEqual(custom[0], ["die Abmahnung", "l'avertissement", "Er bekam eine Abmahnung; danach war er vorsichtig."]);
  assert.deepEqual(custom[1], ["der Zwischenruf", "l'interjection", ""]);
  assert.match(res, /2 Wörter hinzugefügt/); assert.match(res, /Doppelt, übersprungen: der Umsatz/); assert.match(res, /Ohne Übersetzung: der Zwischenstand/);
}

export async function modifier_et_supprimer_une_carte_perso({ browser, pageUrl }) {
  const local = { custom: [{ id: "perso-a", d: "der Tippfeler", f: "faute", e: "" }, { id: "perso-b", d: "die Ausnahme", f: "l'exception", e: "" }],
    cards: { "perso-b": { st: 2, d: 5, s: 3, reps: 1, last: Date.now(), due: Date.now() + 864e5 } } };
  const { page, ctx, errors } = await open(browser, pageUrl, { local });
  await page.click('[data-v="neu"]');
  await page.click("#manage");
  await page.click('[data-editk="perso-a"]');
  await page.fill('[data-edit="perso-a"] input[name=d]', "der Tippfehler");
  await page.click('[data-edit="perso-a"] button[type=submit]');
  assert.equal(await page.evaluate(`state.custom.find(c=>c.id==="perso-a").d`), "der Tippfehler");
  await page.click('[data-del="perso-b"]');
  assert.equal(await page.evaluate(`state.custom.length`), 2, "premier clic = armement seulement");
  await page.click('[data-del="perso-b"]');
  const r = await page.evaluate(`({n:state.custom.length, st:!!state.cards["perso-b"], tomb:!!state.deleted["perso-b"]})`);
  await ctx.close();
  assert.deepEqual(r, { n: 1, st: false, tomb: true });
  assert.deepEqual(errors, []);
}

export async function reapprendre_une_carte_connue({ browser, pageUrl }) {
  const { page, ctx } = await open(browser, pageUrl, { local: { cards: { "alltag-0000": { st: -1, last: 1 } } } });
  await page.click('[data-v="decks"]'); await page.click('[data-browse="alltag"]');
  await page.click('[data-relearn="alltag-0000"]');
  const st = await page.evaluate(`state.cards["alltag-0000"]`);
  await ctx.close();
  assert.equal(st, undefined);
}

export async function import_rejette_les_fichiers_invalides_et_fusionne({ browser, pageUrl }) {
  const { page, ctx, errors } = await open(browser, pageUrl, { local: { cards: { "alltag-0001": { st: 2, d: 5, s: 4, reps: 1, last: 10, due: 20 } } } });
  await page.click('[data-v="decks"]');
  const bad = "/tmp/claude-0/ww-bad.json", good = "/tmp/claude-0/ww-good.json";
  fs.mkdirSync("/tmp/claude-0", { recursive: true });
  fs.writeFileSync(bad, JSON.stringify({ app: "autre" }));
  fs.writeFileSync(good, JSON.stringify({ app: "wortwerk", v: 1, cards: { "alltag-0002": { st: 2, d: 4, s: 9, reps: 2, last: 50, due: 99 }, "x": "corrompu", "y": { st: 2 } },
    custom: [{ id: "perso-z", d: "die Probe", f: "l'essai", e: "" }, { id: 5 }], log: { "2026-11-01": { r: 3, n: 2 }, "nope": 1 }, settings: { retention: 0.42, chapter: 4, updated: 9e15 } }));
  await page.setInputFiles("#imp", bad);
  await page.waitForTimeout(200);
  assert.match(await page.locator("#toast").innerText(), /keine Wortwerk-Sicherung/);
  await page.setInputFiles("#imp", good);
  await page.waitForTimeout(200);
  const r = await page.evaluate(`({keys:Object.keys(state.cards).sort(), custom:state.custom.map(c=>c.id), ret:state.settings.retention, ch:state.settings.chapter, log:Object.keys(state.log)})`);
  await ctx.close();
  assert.deepEqual(r.keys, ["alltag-0001", "alltag-0002"]);
  assert.deepEqual(r.custom, ["perso-z"]);
  assert.equal(r.ret, 0.9, "rétention invalide ignorée");
  assert.equal(r.ch, 4);
  assert.deepEqual(r.log, ["2026-11-01"]);
  assert.deepEqual(errors, []);
}

export async function compatible_avec_les_donnees_existantes({ browser, pageUrl }) {
  // Données au format d'origine (v1) côté serveur : pas de deleted, pas de u, journal {r,n} seulement.
  const store = {
    "data/users/u1/p-meta": JSON.stringify({ settings: { retention: 0.92, chapter: 5, newPerDay: { zweig: 12 }, enabled: { journal: false }, prod: {}, updated: 5 }, log: { "2026-11-01": { r: 40, n: 10 } }, custom: [{ id: "perso-old", d: "das Altwort", f: "le vieux mot", e: "" }] }),
    "data/users/u1/p-zweig": JSON.stringify({ cards: { "zweig-0001": { st: 2, d: 5, s: 12, reps: 4, lapses: 0, last: 1, due: 2, firstDay: "2026-10-01" } } }),
  };
  const { page, ctx, errors } = await open(browser, pageUrl, { claude: mockClaude({ store }) });
  await page.waitForFunction(`document.getElementById("sync").textContent==="Synchronisiert"`, null, { timeout: 5000 });
  const r = await page.evaluate(`({ret:state.settings.retention,ch:state.settings.chapter,np:state.settings.newPerDay.zweig,journal:state.settings.enabled.journal,custom:state.custom.map(c=>c.d),z:state.cards["zweig-0001"].s,log:state.log["2026-11-01"]})`);
  for (const v of ["heute", "lesen", "decks", "neu"]) await page.click(`[data-v="${v}"]`);
  await ctx.close();
  // v6 : tous les decks réactivés, nouvelles à parts égales ; le reste des réglages est gardé.
  assert.deepEqual(r, { ret: 0.92, ch: 5, np: 50, journal: true, custom: ["das Altwort"], z: 12, log: { r: 40, n: 10, v: 0, a: 0 } });
  assert.deepEqual(errors, []);
}

export async function deux_appareils_ouverts_ne_s_ecrasent_pas({ browser, pageUrl }) {
  // A écrit une révision ; B, chargé avant, écrit ensuite une autre carte du même deck : les deux doivent survivre.
  const store = {};
  const A = await open(browser, pageUrl, { claude: mockClaude({ store }) });
  const B = await open(browser, pageUrl, { claude: mockClaude({ store }) });
  await A.page.waitForFunction(`!!sync.db`); await B.page.waitForFunction(`!!sync.db`);
  await A.page.evaluate(`state.cards["alltag-0005"]={st:2,d:5,s:3,reps:1,last:Date.now(),due:Date.now()+864e5};markDirty("alltag");flush()`);
  await A.page.waitForTimeout(300);
  // B voit le serveur de A (dans la vraie vie, c'est la même base).
  await B.page.evaluate(s => Object.assign(window.__store, s), await A.page.evaluate(`window.__store`));
  await B.page.evaluate(`state.cards["alltag-0006"]={st:2,d:5,s:3,reps:1,last:Date.now(),due:Date.now()+864e5};markDirty("alltag");flush()`);
  await B.page.waitForTimeout(300);
  const doc = JSON.parse(await B.page.evaluate(`window.__store["data/users/u1/p-alltag"]`));
  await A.ctx.close(); await B.ctx.close();
  assert.ok(doc.cards["alltag-0005"] && doc.cards["alltag-0006"], Object.keys(doc.cards).join(","));
}

export async function aucune_erreur_et_pas_de_debordement_mobile({ browser, pageUrl }) {
  for (const viewport of [{ width: 360, height: 760 }, { width: 768, height: 1024 }, { width: 1280, height: 900 }]) {
    const { page, ctx, errors } = await open(browser, pageUrl, { viewport });
    for (const v of ["heute", "lesen", "decks", "neu"]) {
      await page.click(`[data-v="${v}"]`);
      if (v === "decks") await page.click('[data-browse="zweig"]');
      const over = await page.evaluate(`document.documentElement.scrollWidth - document.documentElement.clientWidth`);
      assert.ok(over <= 0, `${v} déborde de ${over}px à ${viewport.width}px`);
    }
    await page.click('[data-v="heute"]'); await page.click("#go"); await page.keyboard.press("Space");
    const over = await page.evaluate(`document.documentElement.scrollWidth - document.documentElement.clientWidth`);
    assert.ok(over <= 0, `révision déborde à ${viewport.width}px`);
    await ctx.close();
    assert.deepEqual(errors, [], `erreurs console à ${viewport.width}px`);
  }
}
