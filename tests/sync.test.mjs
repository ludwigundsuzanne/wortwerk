// Synchronisation : rien ne doit se perdre entre appareils.
import assert from "node:assert/strict";
import { open, mockClaude } from "./harness.mjs";
const wait = ms => new Promise(r => setTimeout(r, ms));

export async function ecritures_en_echec_sont_retentees({ browser, pageUrl }) {
  const claude = mockClaude({ store: {}, failWrites: true });
  const { page, ctx } = await open(browser, pageUrl, { claude });
  await page.waitForFunction(`document.getElementById("sync").textContent.length>0 && sync.db`);
  await page.click("#go"); await page.keyboard.press("Space"); await page.keyboard.press("3");
  await page.waitForTimeout(2200);
  const syncTxt = await page.locator("#sync").innerText();
  await page.evaluate(`window.__fail=false; window.dispatchEvent(new Event("online"))`);
  await page.waitForTimeout(1500);
  const stored = await page.evaluate(`Object.keys(window.__store)`);
  await ctx.close();
  assert.match(syncTxt, /connexion|hors ligne/i);
  assert.ok(stored.some(k => k.endsWith("p-meta")), "meta écrit après retour du réseau : " + stored);
}

export async function changements_hors_ligne_pousses_a_la_connexion({ browser, pageUrl }) {
  // Le serveur a déjà des données (autre appareil) ; cet appareil a révisé une carte hors ligne.
  const now = Date.now();
  const store = { "data/users/u1/p-meta": JSON.stringify({ settings: { updated: 1 }, log: {}, custom: [] }) };
  const local = { cards: { "alltag-0001": { st: 2, d: 5, s: 4, reps: 1, last: now - 1000, due: now + 4 * 864e5 } }, log: {}, custom: [] };
  const { page, ctx } = await open(browser, pageUrl, { claude: mockClaude({ store }), local });
  await page.waitForTimeout(2500);
  const remote = await page.evaluate(`window.__store["data/users/u1/p-alltag"]`);
  await ctx.close();
  assert.ok(remote && JSON.parse(remote).cards["alltag-0001"], "la révision locale doit atteindre le serveur");
}

export async function suppression_perso_ne_ressuscite_pas({ browser, pageUrl }) {
  const store = {};
  const card = { id: "perso-x1", d: "der Testfall", f: "le cas de test", e: "" };
  // Appareil A : ajoute puis supprime.
  const A = await open(browser, pageUrl, { claude: mockClaude({ store }), local: { custom: [card], settings: { updated: 1 } } });
  await A.page.waitForFunction(`!!sync.db`);
  await A.page.evaluate(`deleteCustom("perso-x1")`);
  await A.page.waitForTimeout(2200);
  Object.assign(store, await A.page.evaluate(`window.__store`)); // le « serveur » survit à l'appareil A
  await A.ctx.close();
  // Appareil B : avait encore la carte en cache local.
  const B = await open(browser, pageUrl, { claude: mockClaude({ store }), local: { custom: [card], settings: { updated: 1 } } });
  await B.page.waitForTimeout(1200);
  const has = await B.page.evaluate(`state.custom.some(c=>c.id==="perso-x1")`);
  await B.ctx.close();
  assert.equal(has, false);
}

export async function modification_perso_se_propage({ browser, pageUrl }) {
  const store = {};
  const card = { id: "perso-x2", d: "der Tippfeler", f: "la faute", e: "" };
  const A = await open(browser, pageUrl, { claude: mockClaude({ store }), local: { custom: [card], settings: { updated: 1 } } });
  await A.page.waitForFunction(`!!sync.db`);
  await A.page.evaluate(`updateCustom("perso-x2",{d:"der Tippfehler",f:"la faute de frappe",e:""})`);
  await A.page.waitForTimeout(2200);
  Object.assign(store, await A.page.evaluate(`window.__store`)); // le « serveur » survit à l'appareil A
  await A.ctx.close();
  const B = await open(browser, pageUrl, { claude: mockClaude({ store }), local: { custom: [card], settings: { updated: 1 } } });
  await B.page.waitForTimeout(1200);
  const d = await B.page.evaluate(`state.custom.find(c=>c.id==="perso-x2").d`);
  await B.ctx.close();
  assert.equal(d, "der Tippfehler");
}
