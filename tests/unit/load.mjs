// Charge la logique de Wortwerk (tous les fichiers de src/js sauf 12-demarrage, qui dessine l'interface)
// dans un contexte Node, sans navigateur. Horloge réglable : ctx.setNow(ms).
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../..");
export function load({ files = /^(0\d|1[01])-/, now: t0 = Date.now(), local = null } = {}) {
  const decks = {};
  for (const f of fs.readdirSync(path.join(ROOT, "data")).filter(f => f.endsWith(".json")).sort())
    decks[f.slice(0, -5)] = JSON.parse(fs.readFileSync(path.join(ROOT, "data", f), "utf8"));
  const store = new Map();
  const el = () => ({ textContent: "", className: "", style: {}, classList: { add() {}, remove() {}, toggle() {} }, setAttribute() {}, removeAttribute() {}, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [] });
  let now = t0;
  if (local) store.set("wortwerk.v1", JSON.stringify(local));
  const RealDate = Date;
  class FakeDate extends RealDate { constructor(...a) { super(...(a.length ? a : [now])); } static now() { return now; } }
  const sandbox = {
    console, Math, JSON, Object, Array, String, Number, Map, Set, Promise, setTimeout: () => 0, clearTimeout() {}, Date: FakeDate,
    document: { getElementById: id => id === "decks-data" ? { textContent: JSON.stringify(decks) } : el(), querySelector: () => el(), querySelectorAll: () => [], addEventListener() {}, activeElement: null, documentElement: el() },
    localStorage: { getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) },
    navigator: {}, location: { search: "" }, matchMedia: () => ({ matches: false }),
  };
  sandbox.window = sandbox; sandbox.addEventListener = () => {};
  const ctx = vm.createContext(sandbox);
  const js = fs.readdirSync(path.join(ROOT, "src/js")).filter(f => files.test(f)).sort()
    .map(f => fs.readFileSync(path.join(ROOT, "src/js", f), "utf8")).join("\n");
  // Les const/let du script ne sont pas des propriétés globales : on les expose par une fonction.
  // Même démarrage que src/js/12-demarrage.js, sans l'interface.
  vm.runInContext(js + "\n;mergeInto(lsLoad()); runMigrations(false); combineLog(); rebuildIndex();\nglobalThis.__x=(e)=>eval(e);", ctx);
  return { x: e => ctx.__x(e), setNow: t => { now = t; }, store };
}
