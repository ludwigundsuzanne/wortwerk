// Tests rapides de la planification (sans navigateur) : node --test tests/unit/
// Fuseau fixé à Paris : la journée de Wortwerk commence à 4 h, heure locale.
process.env.TZ = "Europe/Paris";
import test from "node:test";
import assert from "node:assert/strict";
import { load } from "./load.mjs";

const H = 3600e3, DAY = 864e5, MIN = 6e4;
const T = Date.UTC(2026, 11, 10, 9, 0); // jeudi 10/12/2026, 10 h à Paris
const W = "wirtschaft-0000"; // une carte avec phrase à trou (vérifié plus bas)
const card = w => w.x(`BYKEY[${JSON.stringify(W)}]`);
// Réponse à l'étape Schreiben d'une carte dans l'état s, note g (1 Nochmal, 2 Schwer, 3 Gut, 4 Leicht).
const write = (w, s, g, now) => w.x(`schedule(${JSON.stringify(s)},${g},${now},BYKEY[${JSON.stringify(W)}])`);

test("la journée commence à 4 h (heure de Paris)", () => {
  const w = load({ now: T });
  assert.equal(w.x(`dayKey(${Date.UTC(2026, 11, 10, 2, 59)})`), "2026-12-09"); // 3 h 59 à Paris
  assert.equal(w.x(`dayKey(${Date.UTC(2026, 11, 10, 3, 0)})`), "2026-12-10");  // 4 h 00
  assert.equal(new Date(w.x("dayEnd()")).toISOString(), "2026-12-11T03:00:00.000Z"); // fin = demain 4 h
});

test("la carte de test a une phrase à trou (étape Schreiben)", () => {
  const w = load({ now: T });
  assert.ok(card(w), "carte " + W + " introuvable");
  assert.equal(w.x(`lastStage(BYKEY[${JSON.stringify(W)}])`), 2);
});

test("Wählen et Umdrehen ne fixent aucune date", () => {
  const w = load({ now: T });
  const a = w.x(`schedule(null,3,${T},BYKEY[${JSON.stringify(W)}])`); // Wählen juste
  assert.equal(a.lv, 1); assert.equal(a.due, T + MIN); assert.equal(a.ivl, 0);
  const b = w.x(`schedule(${JSON.stringify(a)},3,${T},BYKEY[${JSON.stringify(W)}])`); // Umdrehen
  assert.equal(b.lv, 2); assert.equal(b.due, T + MIN); assert.equal(b.ivl, 0);
});

test("SM-2, apprentissage : 1 min, 10 min, puis 1 jour (Leicht : 4 jours)", () => {
  const w = load({ now: T });
  const s0 = { st: 1, step: 0, lv: 2, lvDay: "2026-12-10", ivl: 0, ease: 2.5, reps: 2 };
  const a = write(w, s0, 3, T);
  assert.equal(a.st, 1); assert.equal(a.step, 1); assert.equal(a.due, T + 10 * MIN);
  const b = write(w, a, 3, T + 10 * MIN);
  assert.equal(b.st, 2); assert.equal(b.ivl, 1);
  assert.equal(b.due, w.x("dayEnd()") + 1, "révision demain, dès 4 h");
  const e = write(w, s0, 4, T);
  assert.equal(e.st, 2); assert.equal(e.ivl, 4); assert.equal(e.due, w.x("dayEnd()") + 1 + 3 * DAY);
  const f = write(w, a, 1, T);
  assert.equal(f.st, 1); assert.equal(f.step, 0); assert.equal(f.due, T + MIN);
});

test("SM-2, révision : Schwer ×1,2, Gut ×facilité, Leicht ×facilité×1,3, Nochmal −20 %", () => {
  const w = load({ now: T, local: { settings: { recallFirst: false } } });
  const s = { st: 2, ivl: 10, ease: 2.5, due: T, lv: 2, lvDay: "2026-12-10", reps: 5, lapses: 0 };
  const hard = write(w, s, 2, T), good = write(w, s, 3, T), easy = write(w, s, 4, T), again = write(w, s, 1, T);
  assert.deepEqual([hard.ivl, hard.ease], [12, 2.35]);
  assert.deepEqual([good.ivl, good.ease], [25, 2.5]);
  assert.deepEqual([easy.ivl, +easy.ease.toFixed(2)], [33, 2.65]);
  assert.deepEqual([again.st, again.ivl, +again.ease.toFixed(2), again.lapses], [3, 1, 2.3, 1]);
  assert.equal(good.due, w.x("dayEnd()") + 1 + 24 * DAY);
});

test("SM-2 : une carte en retard gagne la moitié du retard en Gut, tout le retard en Leicht", () => {
  const w = load({ now: T });
  const s = { st: 2, ivl: 10, ease: 2.5, due: T - 4 * DAY, lv: 2, lvDay: "2026-12-10", reps: 5 };
  assert.equal(write(w, s, 3, T).ivl, 30);           // (10 + 4/2) × 2,5
  assert.equal(write(w, s, 4, T).ivl, Math.round(14 * 2.5 * 1.3)); // 46
  assert.equal(write(w, s, 2, T).ivl, 12);           // Schwer ignore le retard (comme Anki)
});

test("SM-2 : facilité plancher 130 %, intervalle plafonné à 36 500 jours", () => {
  const w = load({ now: T });
  const low = write(w, { st: 2, ivl: 3, ease: 1.35, due: T, lv: 2, lvDay: "2026-12-10" }, 1, T);
  assert.equal(low.ease, 1.3);
  const big = write(w, { st: 2, ivl: 30000, ease: 2.5, due: T, lv: 2, lvDay: "2026-12-10" }, 3, T);
  assert.equal(big.ivl, 36500);
});

test("Schreiben d'abord : une révision du jour commence à l'écrit ; une faute renvoie à Wählen", () => {
  const w = load({ now: T });
  assert.equal(w.x("state.settings.recallFirst"), true);
  const s = { st: 2, ivl: 10, ease: 2.5, due: T - DAY, lv: 0, lvDay: "2026-12-01" };
  assert.equal(w.x(`stageIdx(BYKEY[${JSON.stringify(W)}],${JSON.stringify(s)},${T})`), 2);
  const again = write(w, s, 1, T);
  assert.equal(again.lv, 0); assert.equal(again.due, T + MIN);
});

test("file du jour : carte due ou en retard incluse, carte de demain exclue", () => {
  const cards = {
    [W]: { st: 2, ivl: 10, ease: 2.5, due: T - 3 * DAY, lvDay: "2026-12-01" },        // en retard de 3 jours
    "wirtschaft-0001": { st: 2, ivl: 5, ease: 2.5, due: Date.UTC(2026, 11, 11, 2, 0), lvDay: "2026-12-01" }, // demain 3 h Paris = encore aujourd'hui
    "wirtschaft-0002": { st: 2, ivl: 5, ease: 2.5, due: Date.UTC(2026, 11, 11, 3, 0) + 1, lvDay: "2026-12-01" }, // date fixée « demain » par schedule (dayEnd + 1)
  };
  const w = load({ now: T, local: { cards } });
  const q = w.x("buildQueue({all:true})");
  const all = [...q.main, ...q.learn];
  assert.ok(all.includes(W), "carte en retard");
  assert.ok(all.includes("wirtschaft-0001"), "due avant 4 h demain");
  assert.ok(!all.includes("wirtschaft-0002"), "due demain après 4 h");
});

test("file du jour : les révisions en retard passent par ordre d'ancienneté", () => {
  const cards = {
    "wirtschaft-0001": { st: 2, ivl: 5, ease: 2.5, due: T - 1 * DAY, lvDay: "2026-12-01" },
    "wirtschaft-0002": { st: 2, ivl: 5, ease: 2.5, due: T - 9 * DAY, lvDay: "2026-12-01" },
    "wirtschaft-0003": { st: 2, ivl: 5, ease: 2.5, due: T - 4 * DAY, lvDay: "2026-12-01" },
  };
  const w = load({ now: T, local: { cards } });
  const rev = w.x("buildQueue({all:true})").main.filter(k => k in cards);
  assert.deepEqual([...rev], ["wirtschaft-0002", "wirtschaft-0003", "wirtschaft-0001"]);
});
