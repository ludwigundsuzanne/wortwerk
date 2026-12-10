/* ---------- Ajouter ---------- */
// Clés de comparaison d'une entrée : chaque variante séparée par ; ou /, sans article ni ponctuation.
function wordKeys(d,keepCase){return (keepCase?String(d):String(d).toLowerCase()).split(/[;\/]/).map(p=>p.replace(/\(.*?\)/g,"").split(",")[0].replace(/^\s*(der|die|das|sich|jdm|jdn|etw\.?)\s+/gi,"").replace(/[^\p{L}\s-]/gu,"").replace(/\s+/g," ").trim()).filter(Boolean);}
function findDuplicate(d){const keys=new Set(wordKeys(d));if(!keys.size)return null;return CARDS.find(c=>!c.prod&&wordKeys(c.d).some(k=>keys.has(k)))||null;}
function parseLine(l){const sep=l.includes("|")?"|":l.includes("\t")?"\t":";";const parts=l.split(sep);return {d:(parts[0]||"").trim(),f:(parts[1]||"").trim(),e:parts.slice(2).join(sep).trim()};}
function addCustom(d,f,e,src){const c={id:newId("perso-"),d,f,e,u:Date.now()};if(src&&src.title)c.src=src;state.custom.push(c);return c;}
let dupOk=null;
function renderNeu(){
  const recent=state.custom.slice(-8).reverse();
  view.innerHTML=`<section class="panel"><h2>Ein Wort hinzufügen</h2><p class="note" style="margin-bottom:14px">Ein Wort aus einem Gespräch, Kurs oder Mail. Es kommt zu „Meine Wörter“. Für ein Wort aus einem Buch oder einer Zeitung nimm den Tab Lesen: Dort bleiben Satz und Quelle erhalten.</p>
  <form id="addf"><div class="field"><label for="ad">Deutsch</label><input id="ad" required autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="z. B. die Gewinnwarnung"></div>
  <div class="field"><label for="af">Französisch</label><input id="af" required autocomplete="off" placeholder="l'avertissement sur résultats (frz.)"></div>
  <div class="field"><label for="ae">Beispielsatz <span class="muted">(optional)</span></label><textarea id="ae" rows="2" placeholder="Der Konzern veröffentlichte eine Gewinnwarnung."></textarea></div>
  <div id="dupmsg"></div>
  <div class="row"><button class="btn" type="submit" id="addb">Hinzufügen</button></div></form></section>
  <h3>Mehrere auf einmal</h3>
  <section class="panel"><div class="field"><label for="bulk">Eine Zeile pro Wort: Deutsch | Französisch | Beispiel</label><textarea id="bulk" rows="5" placeholder="der Umbruch | le bouleversement | Die Branche steckt im Umbruch."></textarea><span class="note">Trennzeichen <code>|</code>, Tabulator (aus einer Tabelle kopiert) oder <code>;</code>. Doppelte Einträge und Zeilen ohne Übersetzung werden übersprungen.</span></div>
  <button class="btn ghost" id="bulkgo">Diese Wörter hinzufügen</button><p class="note" id="bulkres" role="status" style="margin-top:10px"></p></section>
  ${recent.length?`<h3>Zuletzt hinzugefügt <button class="linkbtn aside" id="manage">Eigene Wörter verwalten (${state.custom.length}) →</button></h3><section class="gloss">${recent.map(c=>`<div><span class="de" lang="de">${esc(c.d)}</span><span>${esc(c.f)}</span></div>`).join("")}</section>`:""}
  `;
  const ad=$("#ad");
  ad.oninput=()=>{dupOk=null;$("#dupmsg").innerHTML="";$("#addb").textContent="Hinzufügen";};
  $("#addf").onsubmit=ev=>{ev.preventDefault();
    const d=ad.value.trim(),f=$("#af").value.trim(),e=$("#ae").value.trim(); if(!d||!f)return;
    const dup=findDuplicate(d);
    if(dup&&dupOk!==d){dupOk=d;$("#dupmsg").innerHTML=`<div class="notice"><span>„${esc(dup.d)}“ gibt es schon in ${META[dup.deck].label}: ${esc(dup.f)}</span></div>`;$("#addb").textContent="Trotzdem hinzufügen";return;}
    addCustom(d,f,e);dupOk=null;rebuildIndex();markDirty("meta");toast(`„${d}“ zu deinen Wörtern hinzugefügt`);renderNeu();$("#ad").focus();};
  $("#bulkgo").onclick=()=>{
    let n=0;const dups=[],noFr=[];
    $("#bulk").value.split("\n").map(l=>l.trim()).filter(Boolean).forEach(l=>{const {d,f,e}=parseLine(l);if(!d)return;if(!f){noFr.push(d);return;}const dup=findDuplicate(d);if(dup){dups.push(d);return;}addCustom(d,f,e);rebuildIndex();n++;});
    if(n){markDirty("meta");toast(`${plural(n,"Wort hinzugefügt","Wörter hinzugefügt")}`);}
    const msg=[n?`${plural(n,"Wort hinzugefügt","Wörter hinzugefügt")}.`:"Kein Wort hinzugefügt.",dups.length?`Doppelt, übersprungen: ${dups.join(", ")}.`:"",noFr.length?`Ohne Übersetzung: ${noFr.join(", ")}.`:""].filter(Boolean).join(" ");
    if(n){renderNeu();}
    $("#bulkres").textContent=msg;
  };
  $("#manage")?.addEventListener("click",()=>{browseDeck="perso";browseQ="";browseLimit=200;setTab("decks");$("#browse")?.scrollIntoView({block:"start"});});
}
