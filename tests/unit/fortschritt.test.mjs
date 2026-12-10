// Lot 5 : statistiques de Fortschritt, calculées sur l'état (node --test tests/unit/*.test.mjs).
process.env.TZ = "Europe/Paris";
import test from "node:test";
import assert from "node:assert/strict";
import { load } from "./load.mjs";

const DAY = 864e5;
const T = Date.UTC(2026, 11, 10, 9, 0); // 10/12/2026, 10 h à Paris
const r = (o) => ({ st: 2, ease: 2.5, lv: 0, lvDay: "2026-12-01", reps: 5, ...o });
const NONEW = { zweig: 0, literatur: 0, wirtschaft: 0, alltag: 0, journal: 0, landwirtschaft: 0, perso: 0 };

test("Fortschritt : mots sicher / im Lernen / aussortiert / neu, réussite, minutes, prévision", () => {
  const cards = {
    "alltag-0000": r({ ivl: 30, due: T + 2 * DAY }),         // sicher, revient dans 2 jours
    "alltag-0001": r({ ivl: 21, due: T - 3 * DAY }),         // sicher (seuil inclus), en retard → aujourd'hui
    "alltag-0002": r({ ivl: 4, due: T + 6 * DAY }),          // im Lernen, dans 6 jours
    "alltag-0003": { st: 1, step: 1, due: T + 60e3, lv: 2 },  // im Lernen (apprentissage), aujourd'hui
    "alltag-0004": { st: -1 },                                // aussortiert
    "alltag-0005": r({ ivl: 5, due: T + 9 * DAY }),          // hors de la fenêtre de 7 jours
  };
  const log = {
    "2026-12-10": { r: 20, n: 2, v: 10, a: 1, ms: 300000 },   // 5 min
    "2026-12-09": { r: 30, n: 0, v: 10, a: 3, ms: 600000 },   // 10 min
    "2026-11-20": { r: 10, n: 0, v: 20, a: 0, ms: 120000 },   // hors de 7 jours, dans 30
  };
  const w = load({ now: T, local: { settings: { updated: 1, v3: 1, v4: 1, v5: 1, v6: 1, v9: 1, v13: 1, newPerDay: NONEW }, cards, log } });
  const P = w.x("progressStats()");
  const al = P.per.alltag;
  assert.deepEqual([al.sicher, al.lernen, al.bekannt, al.neu], [2, 3, 1, w.x(`CARDS.filter(c=>c.deck==="alltag").length`) - 6]);
  assert.deepEqual([P.r7.v, P.r7.a, P.r7.pct], [20, 4, 80]);
  assert.deepEqual([P.r30.v, P.r30.pct], [40, 90]);
  assert.equal(P.days.length, 14);
  assert.equal(P.days[13].day, "2026-12-10"); assert.equal(P.days[13].min, 5); assert.equal(P.days[12].min, 10);
  assert.equal(P.avgMin, 7.5);
  assert.deepEqual([...P.fc.map(d => d.n)], [2, 0, 1, 0, 0, 0, 1]);
  assert.equal(P.active30, 3);
});

test("Fortschritt : sans données, aucun chiffre inventé", () => {
  const w = load({ now: T });
  const P = w.x("progressStats()");
  assert.equal(P.r7.v, 0); assert.equal(P.r7.pct, null);
  assert.equal(P.avgMin, null); assert.equal(P.tot.sicher, 0);
  assert.deepEqual([...P.fc.map(d => d.n)], [0, 0, 0, 0, 0, 0, 0]);
});
