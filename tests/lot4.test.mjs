// Lot 4 : contraste du texte (WCAG AA, 4,5:1 ; 3:1 pour le grand texte) sur les écrans principaux, en clair et en sombre.
import assert from "node:assert/strict";
import { open } from "./harness.mjs";
const DAY = 864e5, now = Date.now();
const S = { updated: 1, v3: 1, v4: 1, v5: 1, v6: 1, v9: 1, v13: 1, goal: "min", goalMin: 10, recallFirst: true, chapter: 3 };
const cards = {}; for (let i = 0; i < 6; i++) cards[`alltag-${String(i).padStart(4, "0")}`] = { due: now - 1000, ease: 2.5, ivl: 4, lapses: i < 5 ? 5 : 0, last: now - 4 * DAY, lv: 0, lvDay: "2026-12-01", reps: 4, st: 2, step: 0, firstDay: "2026-11-20" };
const AUDIT = `(()=>{
  const rgb=s=>{const m=s.match(/[\\d.]+/g);if(!m)return [0,0,0,0];const v=m.map(Number);if(s.startsWith("color("))return [v[0]*255,v[1]*255,v[2]*255,v[3]===undefined?1:v[3]];return v;};
  const lum=([r,g,b])=>{const f=c=>{c/=255;return c<=.03928?c/12.92:((c+.055)/1.055)**2.4;};return .2126*f(r)+.7152*f(g)+.0722*f(b);};
  const mix=(top,bot)=>{const a=top[3]===undefined?1:top[3];return [0,1,2].map(i=>top[i]*a+bot[i]*(1-a)).concat(1);};
  const bgOf=el=>{const layers=[];for(let e=el;e;e=e.parentElement){const c=rgb(getComputedStyle(e).backgroundColor);if(c.length<4)c[3]=1;if(c[3]>0)layers.push(c);if(c[3]>=1)break;if(getComputedStyle(e).backgroundImage!=="none")return null;}
    let b=[255,255,255,1];for(let i=layers.length-1;i>=0;i--)b=mix(layers[i],b);return b;};
  const out=[];
  for(const el of document.querySelectorAll("#view *, #tabs *, header.top *")){
    const own=[...el.childNodes].some(n=>n.nodeType===3&&n.textContent.trim());
    if(!own||el.closest("[hidden],option,select,svg")||el.matches(":disabled,[aria-disabled=true]")||el.closest(":disabled"))continue;
    const cs=getComputedStyle(el); if(cs.visibility==="hidden"||cs.display==="none"||+cs.opacity<.99)continue;
    const r=el.getBoundingClientRect(); if(!r.width||!r.height)continue;
    const bg=bgOf(el); if(!bg)continue; const fg=mix(rgb(cs.color),bg); const L1=lum(fg),L2=lum(bg);
    const ratio=(Math.max(L1,L2)+.05)/(Math.min(L1,L2)+.05), size=parseFloat(cs.fontSize), big=size>=24||(size>=18.6&&+cs.fontWeight>=700);
    if(ratio<(big?3:4.5)) out.push(el.tagName+"."+el.className+" «"+el.textContent.trim().slice(0,30)+"» "+ratio.toFixed(2));
  }
  return [...new Set(out)];
})()`;
export async function contraste_du_texte_clair_et_sombre({ browser, pageUrl }) {
  const bad = [];
  for (const scheme of ["light", "dark"]) {
    const { page, ctx } = await open(browser, pageUrl, { local: { settings: S, cards }, viewport: { width: 390, height: 844 } });
    await page.evaluate(`localStorage.setItem("wortwerk.theme","auto");applyTheme()`); await page.emulateMedia({ colorScheme: scheme }); await page.waitForTimeout(500);
    const run = async n => { for (const x of await page.evaluate(AUDIT)) bad.push(`${scheme} ${n}: ${x}`); };
    await run("heute");
    await page.click('[data-v="lesen"]'); await run("lesen");
    await page.click('[data-pane="presse"]'); await run("presse");
    await page.click('[data-v="decks"]'); await run("decks");
    await page.click('[data-v="neu"]'); await run("neu");
    await page.click('[data-v="heute"]'); await page.click("#gear"); await run("einst");
    await page.click('[data-v="heute"]'); await page.click("#fort"); await run("fortschritt");
    await page.click('[data-v="heute"]'); await page.click("#go"); await page.waitForTimeout(80); await run("karte");
    await page.evaluate(`submitWrite(BYKEY[session.cur].d.split(/;|\\//)[0].replace(/,.*$/,"").trim())`); await page.waitForTimeout(50); await run("antwort");
    await page.keyboard.press("3"); await page.evaluate(`submitWrite("zzzz")`); await page.waitForTimeout(50); await run("fehler");
    await page.click("#quit"); await page.waitForTimeout(80); await run("ende");
    await ctx.close();
  }
  assert.deepEqual(bad, []);
}

export async function sombre_par_defaut_et_reglable({ browser, pageUrl }) {
  const { page, ctx, errors } = await open(browser, pageUrl, { local: { settings: S, cards } });
  const t0 = await page.evaluate(`document.documentElement.dataset.theme`);
  const bg0 = await page.evaluate(`getComputedStyle(document.body).backgroundColor`);
  await page.click("#gear"); await page.selectOption("#theme", "light");
  const t1 = await page.evaluate(`[document.documentElement.dataset.theme, localStorage.getItem("wortwerk.theme")]`);
  const t2 = await page.evaluate(`document.documentElement.removeAttribute("data-theme");applyTheme();document.documentElement.dataset.theme`); // relu depuis le stockage (le banc vide le stockage à chaque rechargement)
  await ctx.close();
  assert.equal(t0, "dark"); assert.match(bg0, /23, 18, 20/);
  assert.deepEqual(t1, ["light", "light"]); assert.equal(t2, "light"); assert.deepEqual(errors, []);
}
