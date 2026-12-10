// Lot 5 : captures Fortschritt, Lesen (Buch, lecteur), 390 px, sombre puis clair. Usage : node tests/shots5.mjs <dossier>
import { buildPage, launch, open } from "./harness.mjs";
const url = buildPage(), out = process.argv[2];
const now = Date.now(), DAY = 864e5;
const dk = t => { const d = new Date(t - 4 * 3600e3); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
// Données d'exemple pour la capture (pas celles de la personne).
const cards = {}, decks = ["alltag", "wirtschaft", "zweig", "journal"];
for (let i = 0; i < 60; i++) { const ivl = [2, 5, 12, 25, 40][i % 5]; cards[`${decks[i % 4]}-${String(i).padStart(4, "0")}`] = { due: now + ((i % 9) - 1) * DAY, ease: 2.5, ivl, lapses: 0, last: now - 4 * DAY, lv: 0, lvDay: "2026-12-01", reps: 4, st: 2, step: 0 }; }
const log = {}; for (let i = 0; i < 14; i++) if (i % 4 !== 2) log[dk(now - i * DAY)] = { r: 20 + i, n: 3, v: 15, a: i % 3, ms: (6 + (i * 7) % 9) * 60000 };
const b = await launch();
for (const scheme of ["dark", "light"]) {
  const { page, ctx } = await open(b, url, { local: { settings: { updated: 1, v3: 1, v4: 1, v5: 1, v6: 1, v9: 1, v13: 1, chapter: 2 }, cards, log }, viewport: { width: 390, height: 844 } });
  await page.evaluate(t => { localStorage.setItem("wortwerk.theme", t); applyTheme(); }, scheme); await page.waitForTimeout(400);
  const n = `${out}/390-${scheme}`;
  await page.screenshot({ path: `${n}-1-heute.png` });
  await page.click("#fort"); await page.screenshot({ path: `${n}-2-fortschritt.png`, fullPage: true });
  await page.click('[data-v="lesen"]'); await page.click('[data-pane="buch"]'); await page.screenshot({ path: `${n}-3-buch.png`, fullPage: true });
  await page.evaluate(() => { const t = addText({ title: "Probe", kind: "autre", body: "Seine Ungeduld war groß, und das Mitleid wuchs. Der Arzt sprach von Ungeduld und Mitleid, vom Herzen und von der Schuld." }); openText(t.id); });
  await page.waitForSelector("#reader .w"); await page.screenshot({ path: `${n}-4-lecteur.png`, fullPage: true });
  await ctx.close();
}
await b.close();
