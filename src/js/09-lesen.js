/* ---------- Lire : livre en cours, textes capturés, lecteur relié aux cartes ---------- */
// Index des formes : retrouve la carte d'un mot rencontré dans un texte malgré la flexion.
const SUFFIXES=["ern","est","ten","end","en","er","es","em","te","et","st","nd","e","n","s","t"];
function forms(w){w=w.toLowerCase();const out=[w];for(const s of SUFFIXES) if(w.length-s.length>=4&&w.endsWith(s)) out.push(w.slice(0,-s.length));return out;}
const STOP=new Set(["etwas","jemand","jemandem","jemanden","machen","werden","haben","lassen","gehen","kommen","stehen","nehmen","geben","halten","bringen","setzen","stellen","liegen","ziehen","einen","einem","einer","nicht","unter","gegen","durch","zwischen"]);
let WIDX=null;
function wordIndex(){
  if(WIDX)return WIDX;
  // Un nom (majuscule en allemand) ne répond qu'à un mot écrit avec une majuscule : « sprach » n'est pas « die Sprache ».
  const idx=new Map(), late=[], put=(w,key)=>{const noun=isUpper(w); for(const f of forms(w)) if(!idx.has(f)) idx.set(f,{key,noun});};
  for(const c of CARDS){ if(c.prod)continue;
    for(const k of wordKeys(c.d,true)){
      const parts=k.split(" ");
      if(parts.length===1){ if(k.length>=4&&!STOP.has(k.toLowerCase())) put(k,c.key); }
      else for(const p of parts) if(p.length>=6&&!STOP.has(p.toLowerCase())) late.push([p,c.key]);
    }
  }
  for(const [p,key] of late) put(p,key);
  return WIDX=idx;
}
const isUpper=w=>w[0]!==w[0].toLowerCase();
function lookupKey(token){const idx=wordIndex(), up=isUpper(token);for(const f of forms(token)){const e=idx.get(f);if(e&&(up||!e.noun))return e.key;}return null;}
function wordClass(key){const s=state.cards[key];return !s?"w-u":(s.st===2||s.st===-1)?"w-k":"w-l";}
function splitSent(p){return p.split(/(?<=[.!?…»“"])\s+(?=[»«„"A-ZÄÖÜ0-9])/);}
function wrapWords(s){
  let out="",last=0;
  for(const m of s.matchAll(/\p{L}+(?:-\p{L}+)*/gu)){
    out+=esc(s.slice(last,m.index)); const w=m[0], k=w.length>2?lookupKey(w):null;
    out+=`<span class="w${k?" "+wordClass(k):""}"${k?` data-k="${esc(k)}"`:""}>${esc(w)}</span>`; last=m.index+w.length;
  }
  return out+esc(s.slice(last));
}
function countWords(s){return (String(s).match(/\p{L}+/gu)||[]).length;}
const KINDS={livre:"Buch",presse:"Presse",exercice:"Übungstext",autre:"Sonstiges"};
const newId=p=>p+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
function addText({title,kind,body}){
  body=String(body).replace(/\r/g,"").trim(); const id=newId("tx");
  const t={id,title:(title||"").trim()||body.slice(0,48).replace(/\s+/g," ")+"…",kind:KINDS[kind]?kind:"autre",at:Date.now(),u:Date.now(),w:countWords(body)};
  txPut(id,body); state.texts.push(t); markDirty("texts","tx-"+id); return t;
}
function deleteText(id){state.texts=state.texts.filter(t=>t.id!==id);state.deleted[id]=Date.now();txDel(id);markDirty("texts","meta","tx-"+id);}
async function loadBody(id){
  let b=txGet(id); if(b||!sync.db)return b;
  try{const snap=await sync.db.doc(docPath("tx-"+id)).get(); if(snap.exists){b=String((snap.data()||{}).body||""); if(b)txPut(id,b);}}catch(e){}
  return b;
}
const srcOf=t=>t?{t:t.id,title:t.title}:null;
const bookSrc=()=>({title:`Zweig, Kapitel ${bk(state.settings.chapter)}`});

let readerId=null, readerBody=null, pasteOpen=false, busy="";
function renderLesen(){ if(readerId&&state.texts.some(t=>t.id===readerId)) return renderReader(); readerId=null; renderLibrary(); }

function renderLibrary(){
  const deck=DECKS.zweig, ch=state.settings.chapter, maxCh=deck.chapters+1;
  const chs=[]; for(let i=2;i<=maxCh;i++)chs.push(i);
  const byC={}; deck.cards.forEach(c=>{(byC[c.c]=byC[c.c]||[]).push(c);});
  const learned=c=>{const s=state.cards[c.id];return s&&(s.st===-1||s.st===2);};
  if(glossChap==null)glossChap=ch;
  const grid=chs.map(i=>{const l=byC[i]||[];const k=l.filter(learned).length;return `<button class="chap${i===ch?" reading":""}" data-c="${i}" aria-current="${i===glossChap}" aria-label="Kapitel ${bk(i)}, ${plural(l.length,"Wort","Wörter")}, ${k} gelernt"><b>${bk(i)}</b>${l.length}<div class="bar"><i style="width:${l.length?Math.round(k/l.length*100):0}%"></i></div></button>`;}).join("");
  const q=glossQuery.trim().toLowerCase();
  const list=(q?deck.cards.filter(c=>(c.d+" "+c.f).toLowerCase().includes(q)):(byC[glossChap]||[]));
  const GL_MAX=25, glList=q||glossAll===glossChap?list:list.slice(0,GL_MAX);
  const gl=glList.map(c=>{const s=state.cards[c.id];const tag=!s?"":s.st===-1?"bekannt":s.st===2?"gelernt":"im Lernen";return `<div><span class="de" lang="de">${esc(c.d)}${tag?`<span class="pill">${tag}</span>`:""}${q?`<span class="pill">Kap. ${bk(c.c)}</span>`:""}</span><span>${esc(c.f)}</span></div>`;}).join("")||`<p class="muted" style="padding:8px 0">${q?"Kein Wort gefunden.":"Keine Wörter in diesem Kapitel."}</p>`;
  const unseen=deck.cards.filter(c=>c.c<=ch+1&&!state.cards[c.id]);
  const b=state.settings.boost, isBoost=boosted();
  const texts=[...state.texts].sort((a,b)=>b.at-a.at);
  const capOf=id=>state.custom.filter(c=>c.src&&c.src.t===id).length;
  const trow=t=>`<button class="trow" data-open="${esc(t.id)}"><span class="tt" lang="de">${esc(t.title)}</span><span class="sub">${KINDS[t.kind]||"Sonstiges"} · ${fmtDate(t.at,{day:"numeric",month:"short"})} · ${plural(t.w||0,"Wort","Wörter")}${capOf(t.id)?` · ${plural(capOf(t.id),"erfasst","erfasst")}`:""}${t.read?" · gelesen":""}</span></button>`;
  view.innerHTML=`<div class="seg" role="tablist" aria-label="Lesen">${[["buch","Buch"],["presse","Presse"],["texte","Texte"]].map(([k,l])=>`<button role="tab" data-pane="${k}" aria-selected="${lesenPane===k}">${l}</button>`).join("")}</div>
  ${lesenPane==="buch"?`  <section class="panel book">
    <div class="booktitle">${esc(deck.title)}</div>
    <div class="row" style="justify-content:space-between"><span class="muted">Ich bin bei</span>
      <div class="stepper"><button id="cm" aria-label="Vorheriges Kapitel" ${ch<=2?"disabled":""}>−</button><output class="num" aria-live="polite">Kap. ${bk(ch)}</output><button id="cp" aria-label="Nächstes Kapitel" ${ch>=maxCh?"disabled":""}>+</button></div></div>
    ${chapInfo(byC[ch]||[],ch)}
    ${isBoost?`<div class="notice ok"><span>Heute: <b>${b.n}</b> Zweig-Karten.</span><button class="linkbtn" id="unboost">Rückgängig</button></div>`
      :unseen.length?`<button class="btn ghost small" id="boost">Bis Kap. ${bk(ch+1)} heute vorbereiten (${unseen.length})</button>`:""}
  </section>
`:""}
  <h3>Ein unbekanntes Wort?</h3>
  <section class="panel">
    <form id="qf" class="quick"><input id="qw" autocomplete="off" autocapitalize="off" spellcheck="false" lang="de" placeholder="z. B. Ungeduld" aria-label="Deutsches Wort" required>
      <select id="qs" aria-label="Quelle"><option value="zweig">Zweig, Kap. ${bk(ch)}</option><option value="presse">Zeitung</option><option value="autre">Sonstiges</option></select>
      <button class="btn" type="submit">Suchen</button></form>
    <details class="ctx"><summary class="linkbtn">+ Satz</summary><textarea id="qc" rows="2" lang="de" placeholder="Der Satz, in dem es vorkommt" aria-label="Kontextsatz"></textarea></details>
  </section>
  ${lesenPane==="presse"?newsPane():lesenPane==="texte"?`  <h3>Einen Text lesen</h3>
  <div class="row">
      <button class="btn ghost small" id="paste" aria-expanded="${pasteOpen}">Text einfügen</button>
  </div>
  ${pasteOpen?`<form id="pf" class="panel" style="margin-top:12px"><div class="field"><label for="pt">Titel</label><input id="pt" autocomplete="off"></div>
      <div class="field"><label for="pk">Art</label><select id="pk"><option value="presse">Presse</option><option value="livre">Buch</option><option value="autre">Sonstiges</option></select></div>
      <div class="field"><label for="pb">Deutscher Text</label><textarea id="pb" rows="7" lang="de" required></textarea></div>
      <button class="btn" type="submit">Lesen</button></form>`:""}
  ${texts.length?`<section class="panel tlist" style="margin-top:12px">${texts.map(trow).join("")}</section>`:""}`:`  <details class="allchaps"${glossChap!==ch?" open":""}><summary class="linkbtn">Alle Kapitel</summary><div class="chapgrid">${grid}</div></details>
  ${q?`<h3>Ergebnisse <span class="aside">${plural(list.length,"Wort","Wörter")}</span></h3>`:`<div class="chapbar"><h3>Kapitel ${bk(glossChap)} <span class="aside">${plural(list.length,"Wort","Wörter")}</span></h3><span class="row">${triageWords(glossChap).hard.length+triageWords(glossChap).easy.length?`<button class="btn ghost small" id="chaptri">Sortieren</button>`:""}${list.length?`<button class="btn small" id="chapgo" data-ch="${glossChap}">Kapitel wiederholen</button>`:""}</span></div>`}
  <input class="search" id="gq" type="search" placeholder="Ein Wort im Buch suchen" aria-label="Im Glossar suchen" value="${esc(glossQuery)}">
  <section class="gloss">${gl}</section>${glList.length<list.length?`<div class="glmore"><button class="btn ghost small" id="glall">Alle ${list.length} Wörter zeigen</button></div>`:""}
`}`;
  const setCh=v=>{const up=v>ch;state.settings.chapter=Math.max(2,Math.min(maxCh,v));glossChap=state.settings.chapter;saved(`Kapitel ${bk(state.settings.chapter)}`);const p=up&&pendingTriage();if(p)openTriage(p.ch);else renderLesen();};
  if($("#cm")){$("#cm").onclick=()=>setCh(ch-1); $("#cp").onclick=()=>setCh(ch+1);}
  $("#boost")?.addEventListener("click",()=>{const per=todayStats().zweig;state.settings.boost={day:dayKey(),n:per.newToday+unseen.length};saved(`Heute: ${unseen.length} neue Zweig-Karten`);setTab("heute");});
  $("#unboost")?.addEventListener("click",()=>{state.settings.boost=null;saved("Normales Tempo wieder aktiv");renderLesen();});
  bindPrio();
  view.querySelectorAll(".chap").forEach(b=>b.onclick=()=>{glossChap=+b.dataset.c;glossQuery="";renderLesen();$("#chapgo")?.scrollIntoView({block:"center",behavior:"smooth"});});
  $("#chapgo")?.addEventListener("click",()=>startSession(chapterQueue(+$("#chapgo").dataset.ch)));
  $("#chaptri")?.addEventListener("click",()=>openTriage(glossChap));
  bindSearch("#gq",v=>{glossQuery=v;},renderLesen);
  $("#glall")?.addEventListener("click",()=>{glossAll=glossChap;renderLesen();});
  view.querySelectorAll("[data-pane]").forEach(b=>b.onclick=()=>{lesenPane=b.dataset.pane;renderLesen();});
  if(lesenPane==="presse")bindNews();
  $("#qf").onsubmit=ev=>{ev.preventDefault();const w=$("#qw").value.trim();if(!w)return;const k=$("#qs").value;
    openSheet({token:w,sentence:$("#qc").value.trim(),src:k==="zweig"?bookSrc():{title:k==="presse"?"Zeitung":"Lektüre"}});};
  view.querySelectorAll("[data-open]").forEach(b=>b.onclick=()=>openText(b.dataset.open));
  if($("#paste"))$("#paste").onclick=()=>{pasteOpen=!pasteOpen;lesenPane="texte";renderLesen();$("#pt")?.focus();};
  $("#pf")?.addEventListener("submit",ev=>{ev.preventDefault();const body=$("#pb").value.trim();if(!body)return;const t=addText({title:$("#pt").value,kind:$("#pk").value,body});pasteOpen=false;toast("Text gespeichert");openText(t.id);});
}
async function openText(id){readerId=id;readerBody=null;renderLesen();window.scrollTo(0,0);readerBody=await loadBody(id);if(readerId===id&&current==="lesen"&&!session)renderLesen();}

function renderReader(){
  const t=state.texts.find(x=>x.id===readerId), body=readerBody;
  const mine=state.custom.filter(c=>c.src&&c.src.t===t.id);
  let html="";
  if(body==null) html=`<p class="muted">Wird geladen…</p>`;
  else if(!body) html=`<p class="muted">Der Text ist auf diesem Gerät gerade nicht verfügbar (keine Verbindung?).</p>`;
  else html=body.split(/\n+/).filter(p=>p.trim()).map(p=>`<p>${splitSent(p.trim()).map(s=>`<span class="s">${wrapWords(s)}</span>`).join(" ")}</p>`).join("");
  view.innerHTML=`<div class="rbar"><button class="linkbtn" id="back">← Deine Texte</button><span>${KINDS[t.kind]||"Sonstiges"} · ${fmtDate(t.at,{day:"numeric",month:"long"})}</span></div>
  <h2 lang="de" style="margin:10px 0 4px">${esc(t.title)}</h2>
  ${t.kind==="exercice"?`<p class="note">Erfundener Übungstext, von Claude geschrieben.</p>`:""}
  <p class="note" style="margin:6px 0 14px">Tipp ein Wort an, um es zu übersetzen oder hinzuzufügen. <span class="w w-l">Markiert</span>: wird gerade gelernt. <span class="w w-u">Gepunktet</span>: in deinen Decks, noch nicht gelernt.</p>
  <article class="panel reader" lang="de" id="reader">${html}</article>
  ${body?textInfo(body):""}
  <div class="row" style="margin-top:14px">
    <button class="btn ghost" id="readit" ${t.read?"disabled":""}>${t.read?"Gelesen":"Ich habe den Text gelesen"}</button>
    <button class="linkbtn${armed===t.id?" danger":""}" id="deltext">${armed===t.id?"Löschen bestätigen":"Text löschen"}</button>
  </div>
  ${mine.length?`<h3>In diesem Text erfasst <span class="aside">${plural(mine.length,"Wort","Wörter")}</span></h3><section class="gloss">${mine.map(c=>`<div><span class="de" lang="de">${esc(c.d)}</span><span>${esc(c.f)}</span></div>`).join("")}</section>`:""}`;
  $("#back").onclick=()=>{readerId=null;armed=null;renderLesen();};
  bindPrio();
  $("#reader").onclick=ev=>{const w=ev.target.closest(".w");if(!w)return;const s=w.closest(".s");openSheet({token:w.textContent,sentence:s?s.textContent.trim():"",src:srcOf(t),key:w.dataset.k||null});};
  $("#readit").onclick=()=>{t.read=dayKey();t.u=Date.now();logDay(dayKey(),"t");markDirty("texts","meta");toast("Notiert: Lektüre des Tages erledigt");renderLesen();};
  $("#deltext").onclick=()=>{if(armed!==t.id){armed=t.id;renderLesen();return;}armed=null;deleteText(t.id);readerId=null;toast("Text gelöscht (deine erfassten Wörter bleiben)");renderLesen();};
}

/* Fiche d'un mot : traduction hors ligne si le mot est déjà dans un deck, sinon Claude ou saisie manuelle. */
let sheetCtx=null, sheetSeq=0;
function captureWord(d,f,e,src){
  const c=addCustom(d,f,e||"",src); state.prio[c.id]=Date.now(); logDay(dayKey(),"c"); rebuildIndex(); markDirty("meta"); return c;
}
function openSheet(ctx){
  sheetCtx={ai:null,loading:false,err:"",...ctx};
  if(!sheetCtx.key) sheetCtx.key=lookupKey(sheetCtx.token.replace(/^(der|die|das)\s+/i,""));
  renderSheet();
}
function closeSheet(changed){if(!sheetCtx)return;sheetCtx=null;sheetSeq++;$("#sheet").hidden=true;$("#backdrop").hidden=true;if(changed===true&&current==="lesen"&&!session)renderLesen();}
// Dictionnaires en ligne gratuits (s'ouvrent dans Safari).
function dictLinks(w){const q=encodeURIComponent(String(w).trim());return `<div class="dicts"><a href="https://dict.leo.org/allemand-français/${q}" target="_blank" rel="noopener">LEO</a><a href="https://fr.pons.com/traduction/allemand-français/${q}" target="_blank" rel="noopener">PONS</a><a href="https://www.linguee.fr/francais-allemand/search?query=${q}" target="_blank" rel="noopener">Linguee</a><a href="https://www.dwds.de/wb/${q}" target="_blank" rel="noopener">DWDS</a></div>`;}
function renderSheet(){
  const x=sheetCtx, el=$("#sheet"); if(!x)return;
  const card=x.key?BYKEY[x.key]:null, s=card?state.cards[card.key]:null;
  const sent=x.sentence?`<p class="ex" lang="de">${highlight(x.sentence,x.token)}</p>`:"";
  let bodyHtml;
  if(card&&!x.other){
    const status=!s?(state.prio[card.key]?"mit Vorrang geplant":"noch nicht gelernt"):s.st===-1?"als bekannt markiert":s.st===2?"gelernt":"im Lernen";
    bodyHtml=`<p class="shword" lang="de">${esc(card.d)}</p><p class="shfr">${esc(card.f)}</p>
      <p class="note">${META[card.deck].label}${card.deck==="zweig"?`, Kapitel ${bk(card.c)}`:""} · ${status}</p>${sent}
      <div class="row">${!s&&!state.prio[card.key]?`<button class="btn" id="shprio">Mit Vorrang lernen</button>`:""}<button class="btn ghost" id="shclose2">Schließen</button></div>`;
  }else{
    const d=x.ai?x.ai.d:x.token, f=x.ai?x.ai.f:"";
    const dup=x.ai?findDuplicate(x.ai.d):null;
    bodyHtml=`${sent}${x.loading?`<p class="muted" role="status">Übersetze…</p>`:""}${x.err?`<p class="note" style="color:var(--again)">${esc(x.err)}</p>`:""}
      ${x.ai&&x.ai.note?`<p class="note">${esc(x.ai.note)}</p>`:""}
      ${dup?`<p class="note">„${esc(dup.d)}“ gibt es schon in ${META[dup.deck].label}: ${esc(dup.f)}</p>`:""}
      <form id="shf"><div class="field"><label for="shd">Deutsch</label><input id="shd" lang="de" autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(d)}" required></div>
      <div class="field"><label for="shfr">Französisch</label><input id="shfr" autocomplete="off" value="${esc(f)}" required ${x.loading?'placeholder="…"':""}></div>
      <div class="row"><button class="btn" type="submit" ${x.loading?"disabled":""}>${dup?"Trotzdem hinzufügen":"Zu meinen Wörtern"}</button><button class="btn ghost" type="button" id="shclose2">Schließen</button></div></form>`;
  }
  el.innerHTML=`<div class="shhead"><span class="shtoken" lang="de">${esc(x.token)}</span><button class="iconbtn" id="shclose" aria-label="Schließen">×</button></div>${bodyHtml}${dictLinks(x.token)}`;
  el.hidden=false; $("#backdrop").hidden=false;
  $("#shclose").onclick=()=>closeSheet(); $("#shclose2")?.addEventListener("click",()=>closeSheet());
  $("#shprio")?.addEventListener("click",()=>{state.prio[card.key]=Date.now();logDay(dayKey(),"c");markDirty("meta");toast(`„${card.d}“ kommt zuerst dran`);closeSheet(true);});
  $("#shf")?.addEventListener("submit",ev=>{ev.preventDefault();const d=$("#shd").value.trim(),f=$("#shfr").value.trim();if(!d||!f)return;captureWord(d,f,x.sentence,x.src);toast(`„${d}“ zu deinen Wörtern hinzugefügt`);closeSheet(true);});
  if(!x.loading&&!card) $("#shfr")?.focus({preventScroll:true});
}
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&sheetCtx)closeSheet();});

// Recherche avec rendu différé et curseur conservé
function bindSearch(sel,set,rerender){const el=$(sel);if(!el)return;el.oninput=()=>{set(el.value);clearTimeout(bindSearch.t);bindSearch.t=setTimeout(()=>{const pos=el.selectionStart;rerender();const n=$(sel);n.focus();n.setSelectionRange(pos,pos);},250);};}

/* Lot 5 : ce que je sais déjà d'un chapitre ou d'un texte, et les mots à apprendre d'abord.
   Seuls les mots des decks comptent : pour un mot absent des decks, l'app ne sait pas si je le connais. */
const isLearned=s=>!!s&&(s.st===-1||s.st===2);
function prioList(items,label){ // items : [{key, n, unit}]
  if(!items.length)return "";
  return `<div class="suggest"><div class="sugtitle">${label}</div>${items.map(x=>{const c=BYKEY[x.key];return `<div class="sugrow"><span><span class="de" lang="de">${esc(c.d)}</span><span class="muted small">${esc(c.f)} · ${x.n}×</span></span>${state.prio[x.key]?`<span class="pill">geplant</span>`:`<button class="linkbtn" data-prio="${esc(x.key)}">Zuerst lernen</button>`}</div>`;}).join("")}</div>`;
}
function chapInfo(list,ch){
  if(!list.length)return "";
  const k=list.filter(c=>isLearned(state.cards[c.id])).length, pct=Math.round(k/list.length*100);
  const top=list.filter(c=>!state.cards[c.id]).sort((a,b)=>(b.n||0)-(a.n||0)).slice(0,3).map(c=>({key:c.id,n:c.n||0}));
  return `<div class="dayprog chapprog" aria-label="Kapitel ${bk(ch)}: ${k} von ${list.length} Wörtern gelernt"><span class="meter"><i style="width:${pct}%"></i></span><span class="num">${k}/${list.length}</span></div>
    <p class="muted small" style="margin:4px 0 0">Wortschatz von Kapitel ${bk(ch)}: ${pct} % gelernt.</p>
    ${prioList(top,"Häufig im Kapitel, noch nicht gelernt")}`;
}
function textDeckWords(body){
  const cnt=new Map();
  for(const m of String(body).matchAll(/\p{L}+(?:-\p{L}+)*/gu)){const w=m[0]; if(w.length<=2)continue; const k=lookupKey(w); if(k)cnt.set(k,(cnt.get(k)||0)+1);}
  const out={learned:0,learning:0,unseen:[]};
  for(const [key,n] of cnt){const s=state.cards[key]; if(isLearned(s))out.learned++; else if(s&&s.st>0)out.learning++; else if(!s)out.unseen.push({key,n});}
  out.unseen.sort((a,b)=>b.n-a.n||(BYKEY[b.key].n||0)-(BYKEY[a.key].n||0));
  out.total=cnt.size; return out;
}
function textInfo(body){
  const t=textDeckWords(body); if(!t.total)return "";
  return `<h3>Deine Decks in diesem Text <span class="aside">${plural(t.total,"Wort","Wörter")}</span></h3>
  <section class="panel"><p class="small" style="margin:0">${t.learned} gelernt · ${t.learning} im Lernen · ${t.unseen.length} noch nicht gelernt</p>
  ${prioList(t.unseen.slice(0,6),"Noch nicht gelernt, nach Häufigkeit im Text")}</section>`;
}
function bindPrio(){view.querySelectorAll("[data-prio]").forEach(b=>b.onclick=()=>{const k=b.dataset.prio;state.prio[k]=Date.now();markDirty("meta");toast(`„${BYKEY[k].d}“ kommt zuerst dran`);renderLesen();});}
