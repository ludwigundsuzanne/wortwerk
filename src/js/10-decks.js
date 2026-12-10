/* ---------- Decks ---------- */
let findQ="", browseDeck=null, browseQ="", browseLimit=200, editing=null, armed=null;
function cardStatus(key){
  const s=state.cards[key]; if(!s) return {label:"",cls:""};
  if(s.st===-1) return {label:"bekannt",cls:""};
  const leech=(s.lapses||0)>=LEECH;
  const due=s.due<=Date.now()?"fällig":"in "+fmtIvl(s.due-Date.now());
  return {label:due,cls:"",leech};
}
function browseRows(list){
  return list.slice(0,browseLimit).map(c=>{
    if(editing===c.key) return `<div><form data-edit="${esc(c.key)}"><input name="d" value="${esc(c.d)}" aria-label="Deutsch" required><input name="f" value="${esc(c.f)}" aria-label="Französisch" required><input name="e" value="${esc(c.e)}" aria-label="Beispiel" placeholder="Beispielsatz (optional)"><div class="row"><button class="btn small" type="submit">Speichern</button><button class="btn ghost small" type="button" data-cancel>Rückgängig</button></div></form></div>`;
    const st=cardStatus(c.key), s=state.cards[c.key];
    const acts=[];
    if(c.deck==="perso"){acts.push(`<button class="linkbtn" data-editk="${esc(c.key)}">Bearbeiten</button>`,`<button class="linkbtn${armed===c.key?" danger":""}" data-del="${esc(c.key)}">${armed===c.key?"Bestätigen":"Löschen"}</button>`);}
    else if(isGen(c.key)) acts.push(`<button class="linkbtn${armed===c.key?" danger":""}" data-del="${esc(c.key)}">${armed===c.key?"Bestätigen":"Löschen"}</button>`);
    if(s&&s.st===-1) acts.push(`<button class="linkbtn" data-relearn="${esc(c.key)}" title="Diese Karte zurück zu den neuen">Neu lernen</button>`);
    return `<div class="${acts.length?"withacts":""}"><span class="de" lang="de">${esc(c.d)}${st.label?`<span class="pill">${st.label}</span>`:""}${st.leech?'<span class="pill warn" title="Mindestens '+LEECH+'-mal vergessen: umformulieren oder ein Beispiel ergänzen">schwierig</span>':""}</span><span>${esc(c.f)}</span>${acts.length?`<span class="acts">${acts.join("")}</span>`:""}</div>`;
  }).join("");
}
function renderDecks(){
  const per=todayStats(), qd=buildQueue(), byDeck={}; for(const k of [...qd.main,...qd.learn]){const d=BYKEY[k].deck; byDeck[d]=(byDeck[d]||0)+1;}
  const fq=findQ.trim().toLowerCase(), found=fq.length>=2?CARDS.filter(c=>!c.prod&&(c.d+" "+c.f).toLowerCase().includes(fq)).slice(0,60):[];
  const rows=ORDER.map(id=>{const p=per[id];return `<div class="drow" style="--c:var(--${id})"><span class="dot"></span>
    <div style="min-width:0"><div class="name">${META[id].label}</div><div class="sub">${[plural(p.total,"Karte","Karten"),p.seen?`${p.seen} gesehen`:"",p.mature?`${p.mature} sicher`:"",p.known?`${p.known} bekannt`:"",state.settings.enabled[id]?"":"Pause"].filter(Boolean).join(" · ")}${p.leech?` · <span style="color:var(--again)">${p.leech} schwierig</span>`:""}</div>
    <div class="row" style="margin-top:6px">${(byDeck[id]||0)?`<button class="btn ghost small" data-deck="${id}">${byDeck[id]} heute →</button>`:""}
    <button class="linkbtn" data-browse="${id}" aria-expanded="${browseDeck===id}">${browseDeck===id?"Karten ausblenden":"Karten ansehen"}</button></div></div>
    <label class="toggle" hidden title="Neue Karten pro Tag"><input class="numin num" type="number" inputmode="numeric" min="0" max="100" data-np="${id}" value="${state.settings.newPerDay[id]||0}" aria-label="Neue pro Tag, ${META[id].label}">/j</label></div>`;}).join("");
  let browse="";
  if(browseDeck){const q=browseQ.trim().toLowerCase();const list=CARDS.filter(c=>c.deck===browseDeck&&!c.prod&&(!q||(c.d+" "+c.f).toLowerCase().includes(q)));
    const empty=browseDeck==="perso"&&!state.custom.length?`<p class="muted empty">Noch keine eigenen Wörter. <button class="linkbtn" id="toadd">Ein Wort hinzufügen</button></p>`:list.length?"":`<p class="muted" style="padding:8px 0">Keine passende Karte.</p>`;
    browse=`<h3 id="browse">${META[browseDeck].label} <span class="aside">${list.length>browseLimit?`${browseLimit} von ${list.length} Karten`:plural(list.length,"Karte","Karten")}</span></h3>
    <input class="search" id="bq" type="search" placeholder="Filtern (Deutsch oder Französisch)" aria-label="Karten filtern" value="${esc(browseQ)}">
    <section class="gloss">${browseRows(list)}</section>${empty}
    ${list.length>browseLimit?`<div class="more"><button class="btn ghost small" id="moreb">${Math.min(200,list.length-browseLimit)} weitere anzeigen</button></div>`:""}`;}
  view.innerHTML=`<input class="search" id="fq" type="search" placeholder="Wort suchen (Deutsch oder Französisch, alle Decks)" aria-label="In allen Decks suchen" value="${esc(findQ)}">
  ${fq.length>=2?`<h3>Ergebnisse <span class="aside">${found.length>=60?"60+":plural(found.length,"Wort","Wörter")}</span></h3><section class="gloss">${found.length?browseRows(found):'<p class="muted empty">Nichts gefunden.</p>'}</section>`:""}
  <section class="panel decklist">${rows}</section>
  ${browse}`;
  view.querySelectorAll("[data-np]").forEach(i=>i.onchange=()=>{const v=Math.max(0,Math.min(100,Math.round(+i.value)||0));i.value=v;state.settings.newPerDay[i.dataset.np]=v;saved(`${META[i.dataset.np].label}: ${v} neue pro Tag`);});
  view.querySelectorAll("[data-browse]").forEach(b=>b.onclick=()=>{browseDeck=browseDeck===b.dataset.browse?null:b.dataset.browse;browseQ="";browseLimit=200;editing=null;renderDecks();if(browseDeck)$("#browse")?.scrollIntoView({behavior:"smooth",block:"start"});});
  $("#moreb")?.addEventListener("click",()=>{browseLimit+=200;renderDecks();});
  $("#toadd")?.addEventListener("click",()=>setTab("neu"));
  bindSearch("#bq",v=>{browseQ=v;browseLimit=200;},renderDecks);
  bindSearch("#fq",v=>{findQ=v;},renderDecks);
  view.querySelectorAll("[data-deck]").forEach(b=>b.onclick=()=>startSession(deckQueue(b.dataset.deck)));
  view.querySelectorAll("[data-editk]").forEach(b=>b.onclick=()=>{editing=b.dataset.editk;armed=null;renderDecks();view.querySelector("[data-edit] input")?.focus();});
  view.querySelectorAll("[data-cancel]").forEach(b=>b.onclick=()=>{editing=null;renderDecks();});
  view.querySelectorAll("[data-edit]").forEach(f=>f.onsubmit=ev=>{ev.preventDefault();const d=f.d.value.trim(),fr=f.f.value.trim();if(!d||!fr)return;updateCustom(f.dataset.edit,{d,f:fr,e:f.e.value.trim()});editing=null;toast("Karte geändert");renderDecks();});
  view.querySelectorAll("[data-del]").forEach(b=>b.onclick=()=>{const k=b.dataset.del;if(armed!==k){armed=k;renderDecks();clearTimeout(renderDecks.t);renderDecks.t=setTimeout(()=>{if(armed===k){armed=null;if(current==="decks"&&!session)renderDecks();}},4000);return;}armed=null;const c=BYKEY[k];deleteCustom(k);toast(`„${c?c.d:"Karte"}“ gelöscht`);renderDecks();});
  view.querySelectorAll("[data-relearn]").forEach(b=>b.onclick=()=>{const k=b.dataset.relearn;delete state.cards[k];markDirty(deckOfKey(k));toast("Zurück zu den neuen Karten");renderDecks();});
}
function renderSettings(){
  view.innerHTML=`<div class="rbar"><button class="linkbtn" id="back">← Heute</button></div>
  <h2 class="ptitle">Einstellungen</h2>
  <h3>Lernen</h3>
  <section class="panel"><div class="field"><label for="goal">Tagesziel</label>
    <select id="goal">${(()=>{const st=state.settings,cur=st.goal==="min"?"m"+(st.goalMin||10):"c"+(st.daily||30);return [5,10,15,20,30].map(m=>`<option value="m${m}" ${cur==="m"+m?"selected":""}>${m} Minuten</option>`).join("")+[...new Set([30,50,75,100,st.daily||30])].sort((a,b)=>a-b).map(n=>`<option value="c${n}" ${cur==="c"+n?"selected":""}>${n} Karten</option>`).join("");})()}</select>
    <span class="note">${state.settings.goal==="min"?`Jeden Morgen in Karten umgerechnet, nach deinem Tempo (${Math.round(cardSecs())} s pro Schritt). Wiederholungen zuerst, der Rest für neue Wörter.`:"Wiederholungen und neue Wörter zusammen, alle Decks gemischt."} Was darüber hinaus fällig ist, kommt danach auf Wunsch.</span></div>
  <label class="toggle" style="margin-bottom:14px"><input type="checkbox" id="rf" ${recallFirst()?"checked":""}> Wiederholungen: zuerst schreiben (Wählen und Umdrehen nur nach einem Fehler)</label></section>
  <h3>Darstellung</h3>
  <section class="panel"><div class="field" style="margin:0"><label for="theme">Erscheinungsbild</label><select id="theme">${[["dark","Dunkel"],["light","Hell"],["auto","Wie das iPhone"]].map(([v,l])=>`<option value="${v}" ${(()=>{try{return (localStorage.getItem(THEME_LS)||"dark")===v;}catch(e){return v==="dark";}})()?"selected":""}>${l}</option>`).join("")}</select></div></section>
  <h3>Aktive Decks</h3>
  <section class="panel">${ORDER.filter(id=>id!=="perso"||state.custom.length).map(id=>`<label class="toggle srow"><input type="checkbox" data-en="${id}" ${state.settings.enabled[id]?"checked":""}> ${META[id].label}</label>`).join("")}</section>
  <h3>Sicherung</h3>
  <section class="panel"><div class="row"><button class="btn ghost small" id="exp">Sicherung exportieren</button><button class="btn ghost small" id="impb">Sicherung zusammenführen</button><button class="btn ghost small" id="impr">Sicherung wiederherstellen</button><input type="file" id="imp" accept="application/json,.json" hidden><input type="file" id="imp2" accept="application/json,.json" hidden></div>
    <div id="restorebox" hidden></div>
    <p class="note" style="margin-top:8px">Zusammenführen löscht nichts und behält für jede Karte die neueste Fassung. Wiederherstellen ersetzt alles durch die Sicherung, auf allen Geräten.</p></section>`;
  $("#back").onclick=()=>setTab("heute");
  $("#theme").onchange=e=>{try{localStorage.setItem(THEME_LS,e.target.value);}catch(x){} applyTheme(); toast({dark:"Dunkel",light:"Hell",auto:"Wie das iPhone"}[e.target.value]);};
  view.querySelectorAll("[data-en]").forEach(i=>i.onchange=()=>{state.settings.enabled[i.dataset.en]=i.checked;saved(`${META[i.dataset.en].label} : ${i.checked?"aktiv":"pausiert"}`);});
  $("#rf").onchange=e=>{state.settings.recallFirst=e.target.checked;saved(e.target.checked?"Wiederholungen: zuerst schreiben":"Wiederholungen: Wählen → Umdrehen → Schreiben");};
  $("#goal").onchange=e=>{const v=e.target.value,n=+v.slice(1); if(v[0]==="m"){state.settings.goal="min";state.settings.goalMin=n;} else {state.settings.goal="cards";state.settings.daily=n;} state.settings.budget=false; try{localStorage.removeItem(LS_PLAN);}catch(x){} saved(v[0]==="m"?`Tagesziel: ${n} Minuten`:`Tagesziel: ${n} Karten`); renderSettings();};
  $("#exp").onclick=exportBackup;
  $("#impb").onclick=()=>$("#imp").click();
  $("#imp").onchange=importBackup;
  $("#impr").onclick=()=>$("#imp2").click();
  $("#imp2").onchange=importBackup;
}
function updateCustom(id,patch){const c=state.custom.find(x=>x.id===id);if(!c)return false;Object.assign(c,patch,{u:Date.now()});rebuildIndex();markDirty("meta");return true;}
const isGen=id=>/^[a-z]+-g[0-9a-z]+$/.test(id);
function deleteCustom(id){ // mot perso ou mot généré
  const deck=deckOfKey(id);
  state.custom=state.custom.filter(c=>c.id!==id); if(state.gen[deck]) state.gen[deck]=state.gen[deck].filter(c=>c.id!==id);
  state.deleted[id]=Date.now(); delete state.prio[id];
  delete state.cards[id]; delete state.cards[id+"~p"];
  rebuildIndex(); markDirty("meta",deck,...(state.gen[deck]?["gen-"+deck]:[]));
}
async function exportBackup(){
  const bodies={}; for(const t of state.texts){const b=txGet(t.id); if(b) bodies[t.id]=b;}
  return saveFile(`wortwerk-${dayKey()}.json`,backupData());
}
// v:4 (lot 1) : log = total (lisible par les anciennes versions) ; logParts = journal d'avant + un journal par appareil.
function backupData(){
  const bodies={}; for(const t of state.texts){const b=txGet(t.id); if(b) bodies[t.id]=b;}
  return JSON.stringify({app:"wortwerk",v:4,at:new Date().toISOString(),settings:state.settings,cards:state.cards,log:state.log,logParts:{base:state.logBase,devs:{...state.logDevs,[DEV]:state.logMine}},custom:state.custom,deleted:state.deleted,gen:state.gen,texts:state.texts,prio:state.prio,bodies});
}
async function saveFile(filename,data){
  const dl=window.claude&&window.claude.use?await window.claude.use("downloads"):null;
  if(dl){try{await dl.save({filename,data});toast("Sicherung bereit");return;}catch(e){toast("Download abgebrochen");return;}}
  try{const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([data],{type:"application/json"}));a.download=filename;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),1000);toast("Sicherung heruntergeladen");}
  catch(e){try{await navigator.clipboard.writeText(data);toast("Sicherung in die Zwischenablage kopiert");}catch(e2){toast("Export hier nicht möglich");}}
}
// Ne garde d'une sauvegarde que des champs bien formés : un fichier abîmé ne doit pas casser l'état.
function sanitizeBackup(d){
  if(!d||typeof d!=="object"||d.app!=="wortwerk") return null;
  const isObj=o=>o&&typeof o==="object"&&!Array.isArray(o), num=x=>typeof x==="number"&&isFinite(x);
  const out={cards:{},log:{},custom:[],deleted:{},gen:{},texts:[],prio:{},bodies:{}};
  const str=(x,n)=>String(x||"").slice(0,n);
  if(isObj(d.cards)) for(const [k,v] of Object.entries(d.cards)) if(isObj(v)&&num(v.st)&&(v.st===-1||num(v.due))) out.cards[k]=v; // v12 : les cartes SM-2 (sans champs FSRS s/d) étaient rejetées
  const logOf=l=>{const o={}; if(isObj(l)) for(const [k,v] of Object.entries(l)) if(/^\d{4}-\d\d-\d\d$/.test(k)&&isObj(v)) {o[k]={r:+v.r||0,n:+v.n||0,v:+v.v||0,a:+v.a||0}; for(const f of LOG_EXTRA) if(num(v[f])&&v[f]>0) o[k][f]=v[f]; if(num(v.u)) o[k].u=v.u;} return o;};
  if(isObj(d.logParts)){ out.log=logOf(d.logParts.base); out.logDevs={}; if(isObj(d.logParts.devs)) for(const [id,l] of Object.entries(d.logParts.devs)) if(/^[a-z0-9]+$/.test(id)) out.logDevs[id]=logOf(l); }
  else out.log=logOf(d.log);
  if(Array.isArray(d.custom)) for(const c of d.custom) if(isObj(c)&&typeof c.id==="string"&&c.id.startsWith("perso-")&&typeof c.d==="string") {const o={id:c.id,d:c.d,f:String(c.f||""),e:String(c.e||""),u:+c.u||0}; if(isObj(c.src)&&typeof c.src.title==="string") o.src={title:str(c.src.title,200),...(typeof c.src.t==="string"?{t:c.src.t}:{})}; out.custom.push(o);}
  if(isObj(d.gen)) for(const id of GEN_DECKS) if(Array.isArray(d.gen[id])) out.gen[id]=d.gen[id].filter(c=>isObj(c)&&typeof c.id==="string"&&c.id.startsWith(id+"-g")&&typeof c.d==="string").map(c=>({id:c.id,d:c.d,f:str(c.f,200),e:str(c.e,400),th:str(c.th,80),u:+c.u||0}));
  if(Array.isArray(d.texts)) for(const t of d.texts) if(isObj(t)&&typeof t.id==="string"&&/^tx[0-9a-z]+$/.test(t.id)&&typeof t.title==="string"){const o={id:t.id,title:str(t.title,200),kind:KINDS[t.kind]?t.kind:"autre",at:+t.at||0,u:+t.u||0,w:+t.w||0}; if(typeof t.read==="string") o.read=t.read; out.texts.push(o); if(isObj(d.bodies)&&typeof d.bodies[t.id]==="string") out.bodies[t.id]=d.bodies[t.id];}
  if(isObj(d.prio)) for(const [k,v] of Object.entries(d.prio)) if(num(v)) out.prio[k]=v;
  if(isObj(d.deleted)) for(const [k,v] of Object.entries(d.deleted)) if(num(v)) out.deleted[k]=v;
  if(isObj(d.settings)){
    const s=d.settings, o={updated:num(s.updated)?s.updated:0};
    if([0.85,0.88,0.9,0.92,0.95].includes(s.retention)) o.retention=s.retention;
    if(Number.isInteger(s.chapter)) o.chapter=s.chapter;
    if([5,10,15,20,30].includes(s.minutes)) o.minutes=s.minutes;
    if(typeof s.budget==="boolean") o.budget=s.budget;
    for(const f of ["v3","v4","v5","v6","v9","v13"]) if(s[f]) o[f]=1;
    if(Number.isInteger(s.daily)&&s.daily>0&&s.daily<=500) o.daily=s.daily;
    if(typeof s.recallFirst==="boolean") o.recallFirst=s.recallFirst;
    if(typeof s.write==="boolean") o.write=s.write;
    if(s.goal==="min"||s.goal==="cards") o.goal=s.goal;
    if([5,10,15,20,30].includes(s.goalMin)) o.goalMin=s.goalMin;
    if(isObj(s._t)){o._t={}; for(const [k,v] of Object.entries(s._t)) if(num(v)&&/^[A-Za-z0-9_.-]{1,40}$/.test(k)) o._t[k]=v;}
    if(isObj(s.triage)) o.triage=Object.fromEntries(Object.entries(s.triage).filter(([k,v])=>/^\d+$/.test(k)&&typeof v==="string"));
    for(const f of ["newPerDay","enabled","prod"]) if(isObj(s[f])){o[f]={};for(const id of ORDER) if(id in s[f]) o[f][id]=f==="newPerDay"?Math.max(0,Math.min(100,+s[f][id]||0)):!!s[f][id];}
    out.settings=o;
  }
  return out;
}
function importBackup(e){
  const inp=e.target, f=inp.files[0]; if(!f)return;
  const rd=new FileReader();
  rd.onload=()=>{inp.value="";let d;try{d=sanitizeBackup(JSON.parse(rd.result));}catch(err){d=null;}
    if(!d){toast("Diese Datei ist keine Wortwerk-Sicherung");return;}
    if(inp.id==="imp2"){askRestore(d);return;}
    const fresh=[];for(const [id,b] of Object.entries(d.bodies)) if(!txGet(id)){txPut(id,b);fresh.push("tx-"+id);}
    mergeInto(d);rebuildIndex();markDirty(...SYNC_NAMES,...fresh);toast(`Sicherung zusammengeführt: ${plural(Object.keys(d.cards).length,"Karte","Karten")}, ${plural(d.custom.length,"eigenes Wort","eigene Wörter")}`);render();};
  rd.onerror=()=>{inp.value="";toast("Datei nicht lesbar");};
  rd.readAsText(f);
}
// Lot 1 : restaurer = remplacer tout l'état par la sauvegarde. Le stand actuel est d'abord gardé (fichier + copie locale).
function askRestore(d){
  const box=$("#restorebox"); if(!box)return;
  const n=Object.keys(d.cards).length, at=d.at?fmtDate(Date.parse(d.at),{day:"numeric",month:"long",year:"numeric"}):"";
  box.hidden=false;
  box.innerHTML=`<div class="notice" role="alertdialog" aria-label="Sicherung wiederherstellen"><span>Dein ganzer Fortschritt wird durch diese Sicherung${at?` vom ${esc(at)}`:""} ersetzt (${plural(n,"Karte","Karten")}). Dein jetziger Stand wird vorher gespeichert.</span>
    <div class="row"><button class="btn small" id="rsok">Ersetzen</button><button class="btn ghost small" id="rsno">Abbrechen</button></div></div>`;
  $("#rsno").onclick=()=>{box.hidden=true;box.innerHTML="";};
  $("#rsok").onclick=async()=>{box.hidden=true;box.innerHTML="";await restoreBackup(d);};
}
async function restoreBackup(d){
  const before=backupData();
  try{localStorage.setItem(LS_BEFORE,before);}catch(e){}
  try{await saveFile(`wortwerk-vor-wiederherstellung-${dayKey()}.json`,before);}catch(e){}
  emptyState(); sync.forget.clear(); SNAP=null;
  // Les journaux par appareil de la sauvegarde rejoignent le journal commun (un appareil ne réécrit que le sien).
  const base=JSON.parse(JSON.stringify(d.log||{})); for(const l of Object.values(d.logDevs||{})) for(const [k,v] of Object.entries(l)){const o=base[k]=base[k]||{r:0,n:0}; for(const f of [...LOG_CORE,...LOG_EXTRA]) if(+v[f]) o[f]=(o[f]||0)+(+v[f]);}
  mergeInto({...d,log:base,logDevs:{}});
  const fresh=[]; for(const [id,b] of Object.entries(d.bodies||{})){txPut(id,b);fresh.push("tx-"+id);}
  state.epoch=Date.now(); state.settings.updated=state.epoch; SNAP=flatS(state.settings);
  combineLog(); rebuildIndex(); lsSave();
  markDirty(...SYNC_NAMES,...fresh);
  toast(`Sicherung wiederhergestellt: ${plural(Object.keys(state.cards).length,"Karte","Karten")}`); render();
}
