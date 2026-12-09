// Lot 3 : captures 375/390/430 px, clair et sombre. Usage : node tests/shots3.mjs <dossier>
import { buildPage, launch, open } from "./harness.mjs";
const url = buildPage(), out = process.argv[2];
const now = Date.now(), DAY = 864e5;
const cards = {}; for (let i = 0; i < 12; i++) cards[`alltag-${String(i).padStart(4, "0")}`] = { due: now - 1000, ease: 2.5, ivl: 4, lapses: i < 5 ? 5 : 0, last: now - 4 * DAY, lv: 0, lvDay: "2026-12-01", reps: 4, st: 2, step: 0, firstDay: "2026-11-20" };
const b = await launch();
for (const w of [375, 390, 430]) for (const scheme of ["light", "dark"]) {
  const { page, ctx } = await open(b, url, { local: { settings: { updated: 1, v3: 1, v4: 1, v5: 1, v6: 1, v9: 1, v13: 1, goal: "min", goalMin: 10, recallFirst: true, chapter: 3 }, cards }, viewport: { width: w, height: 844 } });
  await page.emulateMedia({ colorScheme: scheme });
  const n = `${out}/${w}-${scheme}`;
  await page.screenshot({ path: `${n}-1-heute.png` });
  await page.click('[data-v="lesen"]'); await page.screenshot({ path: `${n}-2-lesen.png`, fullPage: true });
  await page.click('[data-pane="presse"]'); await page.screenshot({ path: `${n}-3-presse.png` });
  await page.click('[data-v="decks"]'); await page.screenshot({ path: `${n}-4-decks.png` });
  await page.click('[data-v="heute"]'); await page.click("#gear"); await page.screenshot({ path: `${n}-5-einst.png`, fullPage: true });
  await page.click('[data-v="heute"]'); await page.click("#go"); await page.waitForTimeout(100); await page.screenshot({ path: `${n}-6-karte.png` });
  await page.click("#quit"); await page.waitForTimeout(100); await page.screenshot({ path: `${n}-7-ende.png` });
  await ctx.close();
}
await b.close();
