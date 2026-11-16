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
const KINDS={livre:"Livre",presse:"Presse",exercice:"Texte d'entraînement",autre:"Autre"};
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
const bookSrc=()=>({title:`Zweig, chap. ${state.settings.chapter}`});

let readerId=null, readerBody=null, pasteOpen=false, busy="", extract=null;
function renderLesen(){ if(readerId&&state.texts.some(t=>t.id===readerId)) return renderReader(); readerId=null; renderLibrary(); }

function renderLibrary(){
  const deck=DECKS.zweig, ch=state.settings.chapter, maxCh=deck.chapters+1;
  const chs=[]; for(let i=2;i<=maxCh;i++)chs.push(i);
  const byC={}; deck.cards.forEach(c=>{(byC[c.c]=byC[c.c]||[]).push(c);});
  const learned=c=>{const s=state.cards[c.id];return s&&(s.st===-1||s.st===2);};
  if(glossChap==null)glossChap=ch;
  const grid=chs.map(i=>{const l=byC[i]||[];const k=l.filter(learned).length;return `<button class="chap${i===ch?" reading":""}" data-c="${i}" aria-current="${i===glossChap}" aria-label="Chapitre ${i}, ${plural(l.length,"mot")}, ${k} acquis"><b>${i}</b>${plural(l.length,"mot")}<div class="bar"><i style="width:${l.length?Math.round(k/l.length*100):0}%"></i></div></button>`;}).join("");
  const q=glossQuery.trim().toLowerCase();
  const list=(q?deck.cards.filter(c=>(c.d+" "+c.f).toLowerCase().includes(q)):(byC[glossChap]||[]));
  const gl=list.map(c=>{const s=state.cards[c.id];const tag=!s?"":s.st===-1?"connu":s.st===2?"appris":"en cours";return `<div><span class="de" lang="de">${esc(c.d)}${tag?`<span class="pill">${tag}</span>`:""}${q?`<span class="pill">ch. ${c.c}</span>`:""}</span><span>${esc(c.f)}</span></div>`;}).join("")||`<p class="muted" style="padding:8px 0">${q?"Aucun mot trouvé.":"Aucun mot nouveau dans ce chapitre."}</p>`;
  // Mots encore jamais vus jusqu'au chapitre suivant (y compris les chapitres déjà lus : ils passent en premier)
  const unseen=deck.cards.filter(c=>c.c<=ch+1&&!state.cards[c.id]);
  const unseenNext=unseen.filter(c=>c.c===ch+1).length, before=unseen.length-unseenNext;
  const b=state.settings.boost, isBoost=boosted();
  const texts=[...state.texts].sort((a,b)=>b.at-a.at);
  const capOf=id=>state.custom.filter(c=>c.src&&c.src.t===id).length;
  const trow=t=>`<button class="trow" data-open="${esc(t.id)}"><span class="tt" lang="de">${esc(t.title)}</span><span class="sub">${KINDS[t.kind]||"Autre"} · ${fmtDate(t.at,{day:"numeric",month:"short"})} · ${plural(t.w||0,"mot")}${capOf(t.id)?` · ${plural(capOf(t.id),"capturé")}`:""}${t.read?" · lu":""}</span></button>`;
  view.innerHTML=`
  <section class="panel">
    <h2>Un mot croisé en lisant</h2>
    <p class="note" style="margin-bottom:12px">Tu lis sur papier : tape le mot. S'il est déjà dans tes decks, tu vois sa traduction tout de suite ; sinon ${AI?"Claude le traduit dans son contexte":"tu ajoutes sa traduction"}.</p>
    <form id="qf" class="quick"><input id="qw" autocomplete="off" autocapitalize="off" spellcheck="false" lang="de" placeholder="z. B. Ungeduld" aria-label="Mot allemand" required>
      <select id="qs" aria-label="Source"><option value="zweig">Zweig, chap. ${ch}</option><option value="presse">Journal</option><option value="autre">Autre</option></select>
      <button class="btn" type="submit">Chercher</button></form>
    <details class="ctx"><summary class="linkbtn">Ajouter la phrase où il apparaît</summary><textarea id="qc" rows="2" lang="de" placeholder="La phrase du livre ou de l'article (facultatif, améliore la traduction)" aria-label="Phrase de contexte"></textarea></details>
  </section>
  <h3>Lire un texte ici <span class="aside">chaque mot devient cliquable</span></h3>
  <section class="panel">
    <div class="row">
      ${AI_IMG?`<button class="btn ghost" id="photo" ${busy?"disabled":""}>${busy==="photo"?"Lecture de la photo…":"Photographier une page"}</button><input type="file" id="photoin" accept="${esc((AI_IMG.mediaTypes||["image/*"]).join(","))}" capture="environment" hidden>`:""}
      <button class="btn ghost" id="paste" aria-expanded="${pasteOpen}">Coller un texte</button>
      ${AI?`<button class="btn ghost" id="exo" ${busy?"disabled":""}>${busy==="exo"?"Rédaction…":"Texte d'entraînement"}</button>`:""}
    </div>
    ${AI?"":`<p class="note" style="margin-top:10px">La photo d'une page et le texte d'entraînement demandent Claude, indisponible dans cette vue.</p>`}
    ${AI?`<p class="note" style="margin-top:10px">Le texte d'entraînement est un court article fictif, écrit par Claude avec les mots que tu es en train d'apprendre.</p>`:""}
    ${pasteOpen?`<form id="pf" style="margin-top:14px"><div class="field"><label for="pt">Titre</label><input id="pt" autocomplete="off" placeholder="Titre de l'article, ou « Zweig, p. 84 »"></div>
      <div class="field"><label for="pk">Type</label><select id="pk"><option value="presse">Presse</option><option value="livre">Livre</option><option value="autre">Autre</option></select></div>
      <div class="field"><label for="pb">Texte allemand</label><textarea id="pb" rows="7" lang="de" required placeholder="Colle ici l'article ou le passage."></textarea></div>
      <button class="btn" type="submit">Enregistrer et lire</button></form>`:""}
  </section>
  ${texts.length?`<h3>Tes textes <span class="aside">${plural(texts.length,"texte")}</span></h3><section class="panel tlist">${texts.map(trow).join("")}</section>`:""}
  <h3>Livre en cours</h3>
  <section class="panel book">
    <div class="booktitle">${esc(deck.title)} <i>${esc(deck.author||"")}, 1939</i></div>
    <div><p class="muted" style="margin-bottom:8px">Je suis en train de lire le</p>
      <div class="stepper"><button id="cm" aria-label="Chapitre précédent" ${ch<=2?"disabled":""}>−</button><output class="num" aria-live="polite">chap. ${ch}</output><button id="cp" aria-label="Chapitre suivant" ${ch>=maxCh?"disabled":""}>+</button></div></div>
    <p class="note">Pour lire vite : garde le glossaire du chapitre ouvert pendant la lecture, sans chercher à tout mémoriser. Les cartes servent aux mots qui reviennent ; elles arrivent jusqu'au chapitre ${ch+1}, les plus fréquents d'abord. ${unseen.length?`Il reste <b>${unseen.length}</b> mot${unseen.length>1?"s":""} à découvrir${before?` (dont ${before} des chapitres précédents, qui passent en premier)`:""}.`:`Le chapitre ${ch+1} est prêt.`}</p>
    ${isBoost?`<div class="notice ok"><span>Aujourd'hui seulement : jusqu'à <b>${b.n}</b> nouvelles cartes Zweig.</span><button class="linkbtn" id="unboost">Revenir au rythme habituel</button></div>`
      :`<div class="row"><button class="btn ghost small" id="boost" ${unseen.length?"":"disabled"}>Tout préparer aujourd'hui</button><span class="note">${unseen.length?`Ajoute ${plural(unseen.length,"nouvelle carte","nouvelles cartes")} à la séance d'aujourd'hui, en plus de ton temps habituel${unseen.length>40?" — beaucoup de révisions à prévoir les jours suivants":""}.`:"Rien à préparer."}</span></div>`}
  </section>
  <h3>Glossaire par chapitre <span class="aside">à garder ouvert pendant la lecture</span></h3>
  <div class="chapgrid">${grid}</div>
  <h3>${q?`Résultats <span class="aside">${plural(list.length,"mot")}</span>`:`Chapitre ${glossChap} <span class="aside">${plural(list.length,"mot nouveau","mots nouveaux")}</span>`}</h3>
  <input class="search" id="gq" type="search" placeholder="Chercher un mot du livre (allemand ou français)" aria-label="Chercher dans le glossaire" value="${esc(glossQuery)}">
  <section class="gloss">${gl}</section>
  <p class="note" style="margin-top:20px">Texte : Projekt Gutenberg-DE. La numérotation des chapitres suit celle du site.</p>`;
  const setCh=v=>{state.settings.chapter=Math.max(2,Math.min(maxCh,v));glossChap=state.settings.chapter;saved(`Lecture : chapitre ${state.settings.chapter}`);renderLesen();};
  $("#cm").onclick=()=>setCh(ch-1); $("#cp").onclick=()=>setCh(ch+1);
  $("#boost")?.addEventListener("click",()=>{const per=todayStats().zweig;state.settings.boost={day:dayKey(),n:per.newToday+unseen.length};saved(`Aujourd'hui : ${unseen.length} nouvelles cartes Zweig`);setTab("heute");});
  $("#unboost")?.addEventListener("click",()=>{state.settings.boost=null;saved("Rythme habituel rétabli");renderLesen();});
  view.querySelectorAll(".chap").forEach(b=>b.onclick=()=>{glossChap=+b.dataset.c;glossQuery="";renderLesen();});
  bindSearch("#gq",v=>{glossQuery=v;},renderLesen);
  $("#qf").onsubmit=ev=>{ev.preventDefault();const w=$("#qw").value.trim();if(!w)return;const k=$("#qs").value;
    openSheet({token:w,sentence:$("#qc").value.trim(),src:k==="zweig"?bookSrc():{title:k==="presse"?"Journal":"Lecture"}});};
  view.querySelectorAll("[data-open]").forEach(b=>b.onclick=()=>openText(b.dataset.open));
  $("#paste").onclick=()=>{pasteOpen=!pasteOpen;renderLesen();$("#pt")?.focus();};
  $("#pf")?.addEventListener("submit",ev=>{ev.preventDefault();const body=$("#pb").value.trim();if(!body)return;const t=addText({title:$("#pt").value,kind:$("#pk").value,body});pasteOpen=false;toast("Texte enregistré");openText(t.id);});
  $("#photo")?.addEventListener("click",()=>$("#photoin").click());
  $("#photoin")?.addEventListener("change",photoToText);
  $("#exo")?.addEventListener("click",trainingText);
}
async function openText(id){readerId=id;readerBody=null;extract=null;renderLesen();window.scrollTo(0,0);readerBody=await loadBody(id);if(readerId===id&&current==="lesen"&&!session)renderLesen();}

function renderReader(){
  const t=state.texts.find(x=>x.id===readerId), body=readerBody;
  const mine=state.custom.filter(c=>c.src&&c.src.t===t.id);
  let html="";
  if(body==null) html=`<p class="muted">Chargement…</p>`;
  else if(!body) html=`<p class="muted">Le texte n'est pas disponible sur cet appareil pour l'instant (pas de connexion ?).</p>`;
  else html=body.split(/\n+/).filter(p=>p.trim()).map(p=>`<p>${splitSent(p.trim()).map(s=>`<span class="s">${wrapWords(s)}</span>`).join(" ")}</p>`).join("");
  const ex=extract;
  view.innerHTML=`<div class="rbar"><button class="linkbtn" id="back">← Tes textes</button><span>${KINDS[t.kind]||"Autre"} · ${fmtDate(t.at,{day:"numeric",month:"long"})}</span></div>
  <h2 lang="de" style="margin:10px 0 4px">${esc(t.title)}</h2>
  ${t.kind==="exercice"?`<p class="note">Texte d'entraînement fictif, écrit par Claude. Les faits et les noms ne renvoient à rien de réel.</p>`:""}
  <p class="note" style="margin:6px 0 14px">Touche un mot pour le traduire ou l'ajouter. <span class="w w-l">Surligné</span> : en cours d'apprentissage. <span class="w w-u">Pointillé</span> : dans tes decks, pas encore appris.</p>
  <article class="panel reader" lang="de" id="reader">${html}</article>
  <div class="row" style="margin-top:14px">
    ${AI&&body?`<button class="btn" id="ext" ${busy?"disabled":""}>${busy==="ext"?"Analyse…":"Proposer les mots utiles"}</button>`:""}
    <button class="btn ghost" id="readit" ${t.read?"disabled":""}>${t.read?"Lu":"J'ai lu ce texte"}</button>
    <button class="linkbtn${armed===t.id?" danger":""}" id="deltext">${armed===t.id?"Confirmer la suppression":"Supprimer le texte"}</button>
  </div>
  ${ex?`<h3>Mots proposés <span class="aside">${plural(ex.length,"mot")}</span></h3><section class="panel"><div class="gloss">${ex.map((c,i)=>`<div class="withacts"><span class="de" lang="de">${esc(c.d)}</span><span>${esc(c.f)}</span><span class="acts">${c.dup?`<span class="pill">déjà dans ${META[c.dup.deck].label}</span>`:c.added?`<span class="pill">ajouté</span>`:`<label class="toggle"><input type="checkbox" data-pick="${i}" ${c.pick?"checked":""}> garder</label>`}</span></div>`).join("")}</div>
    <div class="row" style="margin-top:12px"><button class="btn" id="addpick" ${ex.some(c=>c.pick&&!c.added&&!c.dup)?"":"disabled"}>Ajouter la sélection</button><span class="note">Garde peu de mots : ceux que tu veux vraiment retenir.</span></div></section>`:""}
  ${mine.length?`<h3>Capturés dans ce texte <span class="aside">${plural(mine.length,"mot")}</span></h3><section class="gloss">${mine.map(c=>`<div><span class="de" lang="de">${esc(c.d)}</span><span>${esc(c.f)}</span></div>`).join("")}</section>`:""}`;
  $("#back").onclick=()=>{readerId=null;armed=null;renderLesen();};
  $("#reader").onclick=ev=>{const w=ev.target.closest(".w");if(!w)return;const s=w.closest(".s");openSheet({token:w.textContent,sentence:s?s.textContent.trim():"",src:srcOf(t),key:w.dataset.k||null});};
  $("#readit").onclick=()=>{t.read=dayKey();t.u=Date.now();logDay(dayKey(),"t");markDirty("texts","meta");toast("Noté : lecture du jour faite");renderLesen();};
  $("#deltext").onclick=()=>{if(armed!==t.id){armed=t.id;renderLesen();return;}armed=null;deleteText(t.id);readerId=null;toast("Texte supprimé (tes mots capturés restent)");renderLesen();};
  $("#ext")?.addEventListener("click",()=>extractWords(t,body));
  view.querySelectorAll("[data-pick]").forEach(i=>i.onchange=()=>{extract[+i.dataset.pick].pick=i.checked;$("#addpick").disabled=!extract.some(c=>c.pick&&!c.added&&!c.dup);});
  $("#addpick")?.addEventListener("click",()=>{let n=0;for(const c of extract){if(!c.pick||c.added||c.dup)continue;captureWord(c.d,c.f,c.e,srcOf(t));c.added=true;n++;}toast(plural(n,"mot ajouté","mots ajoutés"));renderLesen();});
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
  if(!sheetCtx.key&&AI) translateInContext();
}
function closeSheet(changed){if(!sheetCtx)return;sheetCtx=null;sheetSeq++;$("#sheet").hidden=true;$("#backdrop").hidden=true;if(changed===true&&current==="lesen"&&!session)renderLesen();}
async function translateInContext(){
  const x=sheetCtx, seq=++sheetSeq; x.loading=true; x.err=""; renderSheet();
  try{
    const r=await AI.json(`Un francophone de niveau B2–C1 lit de l'allemand et bute sur « ${x.token} ».${x.sentence?`\nPhrase : « ${x.sentence.slice(0,600)} »`:""}${x.src&&x.src.title?`\nSource : ${x.src.title}.`:""}
Réponds uniquement par un JSON {"d":"forme de dictionnaire : nom avec article et pluriel (« die Verhandlung, -en »), verbe à l'infinitif avec sa particule séparable recollée et sa rection utile","f":"traduction française du sens ${x.sentence?"dans cette phrase":"le plus courant"}, concise ; un second sens courant éventuel après « ; »","note":"une remarque brève si elle aide (registre, faux ami, construction), sinon chaîne vide"}`,{modelTier:"quick"});
    if(seq!==sheetSeq||sheetCtx!==x)return;
    if(r&&typeof r.d==="string"&&r.d.trim()) x.ai={d:r.d.trim().slice(0,120),f:String(r.f||"").trim().slice(0,200),note:String(r.note||"").trim().slice(0,200)};
    else x.err="Réponse illisible — remplis à la main";
  }catch(e){if(seq!==sheetSeq||sheetCtx!==x)return;x.err=aiError(e);}
  x.loading=false; renderSheet();
}
function renderSheet(){
  const x=sheetCtx, el=$("#sheet"); if(!x)return;
  const card=x.key?BYKEY[x.key]:null, s=card?state.cards[card.key]:null;
  const sent=x.sentence?`<p class="ex" lang="de">${highlight(x.sentence,x.token)}</p>`:"";
  let bodyHtml;
  if(card&&!x.other){
    const status=!s?(state.prio[card.key]?"prévu en priorité":"pas encore appris"):s.st===-1?"marqué comme connu":s.st===2?"appris":"en cours d'apprentissage";
    bodyHtml=`<p class="shword" lang="de">${esc(card.d)}</p><p class="shfr">${esc(card.f)}</p>
      <p class="note">${META[card.deck].label}${card.deck==="zweig"?`, chapitre ${card.c}`:""} · ${status}</p>${sent}
      <div class="row">${!s&&!state.prio[card.key]?`<button class="btn" id="shprio">Apprendre en priorité</button>`:""}<button class="btn ghost" id="shclose2">Fermer</button>${AI?`<button class="linkbtn" id="shother">Autre sens ici ? Demander à Claude</button>`:""}</div>`;
  }else{
    const d=x.ai?x.ai.d:x.token, f=x.ai?x.ai.f:"";
    const dup=x.ai?findDuplicate(x.ai.d):null;
    bodyHtml=`${sent}${x.loading?`<p class="muted" role="status">Traduction en cours…</p>`:""}${x.err?`<p class="note" style="color:var(--again)">${esc(x.err)}</p>`:""}
      ${x.ai&&x.ai.note?`<p class="note">${esc(x.ai.note)}</p>`:""}
      ${dup?`<p class="note">« ${esc(dup.d)} » existe déjà dans ${META[dup.deck].label} : ${esc(dup.f)}</p>`:""}
      <form id="shf"><div class="field"><label for="shd">Allemand</label><input id="shd" lang="de" autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(d)}" required></div>
      <div class="field"><label for="shfr">Français</label><input id="shfr" autocomplete="off" value="${esc(f)}" required ${x.loading?'placeholder="…"':""}></div>
      <div class="row"><button class="btn" type="submit" ${x.loading?"disabled":""}>${dup?"Ajouter quand même":"Ajouter à mes mots"}</button><button class="btn ghost" type="button" id="shclose2">Fermer</button>${AI&&!x.loading&&(x.err||!x.ai)?`<button class="linkbtn" type="button" id="shretry">Traduire avec Claude</button>`:""}</div></form>`;
  }
  el.innerHTML=`<div class="shhead"><span class="shtoken" lang="de">${esc(x.token)}</span><button class="iconbtn" id="shclose" aria-label="Fermer">×</button></div>${bodyHtml}`;
  el.hidden=false; $("#backdrop").hidden=false;
  $("#shclose").onclick=()=>closeSheet(); $("#shclose2")?.addEventListener("click",()=>closeSheet());
  $("#shprio")?.addEventListener("click",()=>{state.prio[card.key]=Date.now();logDay(dayKey(),"c");markDirty("meta");toast(`« ${card.d} » passera en premier`);closeSheet(true);});
  $("#shother")?.addEventListener("click",()=>{x.other=true;translateInContext();});
  $("#shretry")?.addEventListener("click",translateInContext);
  $("#shf")?.addEventListener("submit",ev=>{ev.preventDefault();const d=$("#shd").value.trim(),f=$("#shfr").value.trim();if(!d||!f)return;captureWord(d,f,x.sentence,x.src);toast(`« ${d} » ajouté à tes mots`);closeSheet(true);});
  if(!x.loading&&!card) $("#shfr")?.focus({preventScroll:true});
}
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&sheetCtx)closeSheet();});

/* Claude : mots utiles d'un texte, photo d'une page, texte d'entraînement, renouvellement d'un deck. */
async function extractWords(t,body){
  busy="ext"; renderLesen();
  try{
    const r=await AI.json(`Voici un texte allemand lu par un francophone de niveau B2–C1.
Choisis les 8 à 12 mots ou expressions du texte les plus utiles à mémoriser pour lui : assez fréquents en allemand pour resservir, mais probablement pas encore maîtrisés à ce niveau. Écarte les mots de base, les noms propres et les mots transparents pour un francophone.
Pour chacun : "d" forme de dictionnaire (nom avec article et pluriel, verbe à l'infinitif avec rection utile), "f" traduction française du sens dans ce texte, concise, "e" la phrase exacte du texte où il apparaît (raccourcie si elle dépasse 25 mots).
Réponds uniquement par un tableau JSON [{"d":"…","f":"…","e":"…"}].

Texte :
${body.slice(0,9000)}`,{modelTier:"default"});
    extract=cleanEntries(r).map(c=>({...c,dup:findDuplicate(c.d),pick:false}));
    if(!extract.length){extract=null;toast("Aucun mot proposé");}
  }catch(e){toast(aiError(e));}
  busy=""; if(readerId===t.id&&current==="lesen"&&!session)renderLesen();
}
function cleanEntries(r){
  const out=[], seen=new Set();
  for(const c of Array.isArray(r)?r:[]){
    if(!c||typeof c.d!=="string"||typeof c.f!=="string")continue;
    const d=c.d.trim().slice(0,120), f=c.f.trim().slice(0,200); if(!d||!f)continue;
    const k=wordKeys(d)[0]; if(!k||seen.has(k))continue; seen.add(k);
    out.push({d,f,e:typeof c.e==="string"?c.e.trim().slice(0,400):""});
  }
  return out;
}
async function shrink(file,max){
  const bmp=await createImageBitmap(file), k=Math.min(1,2000/Math.max(bmp.width,bmp.height));
  const cv=document.createElement("canvas"); cv.width=Math.round(bmp.width*k); cv.height=Math.round(bmp.height*k);
  cv.getContext("2d").drawImage(bmp,0,0,cv.width,cv.height);
  for(const q of [0.85,0.7,0.5]){const b=await new Promise(r=>cv.toBlob(r,"image/jpeg",q)); if(b&&(!max||b.size<=max))return b;}
  throw {code:"too_big"};
}
async function photoToText(ev){
  const f=ev.target.files[0]; ev.target.value=""; if(!f||!AI)return;
  busy="photo"; renderLesen();
  try{
    const img=await shrink(f,AI_IMG&&AI_IMG.maxBytes);
    const r=await AI.json(`L'image est la photo d'une page imprimée en allemand (livre ou journal).
Transcris fidèlement le texte allemand lisible, dans l'ordre de lecture, sans rien ajouter ni corriger. Recolle les mots coupés en fin de ligne. Ignore numéros de page, en-têtes courants, légendes et publicités.
Réponds uniquement par un JSON {"title":"titre de l'article s'il est visible, sinon chaîne vide","text":"le texte, paragraphes séparés par une ligne vide"}. Si aucun texte allemand n'est lisible, renvoie {"title":"","text":""}.`,{images:[img],modelTier:"default"});
    const text=r&&typeof r.text==="string"?r.text.trim():"";
    if(text.length<20){toast("Texte illisible sur cette photo — rapproche-toi et évite les reflets");}
    else{const t=addText({title:(r.title&&String(r.title).trim())||`Page photographiée, ${fmtDate(Date.now(),{day:"numeric",month:"long"})}`,kind:r.title?"presse":"livre",body:text});busy="";toast("Page transcrite — vérifie le texte, une photo peut contenir des erreurs");return openText(t.id);}
  }catch(e){toast(e&&e.code==="too_big"?"Photo trop lourde":e&&e.code==="images_unavailable"?"L'envoi de photos n'est pas disponible ici":aiError(e));}
  busy=""; if(current==="lesen"&&!session)renderLesen();
}
function learningWords(n){
  const now=Date.now();
  return CARDS.filter(c=>{if(c.prod)return false;const s=state.cards[c.key];return s&&s.st>0&&(s.st!==2||s.s<10);})
    .sort((a,b)=>(state.cards[b.key].last||0)-(state.cards[a.key].last||0)).slice(0,n).map(c=>c.d.split(/[;,(]/)[0].trim());
}
async function trainingText(){
  busy="exo"; renderLesen();
  try{
    const words=learningWords(10), th=THEMES.journal[Math.floor(Math.random()*THEMES.journal.length)];
    const r=await AI.json(`Écris en allemand un court article d'entraînement à la lecture pour un francophone de niveau B2–C1, dans le style d'un quotidien allemand de qualité. Rubrique : ${th}.
180 à 230 mots, 3 ou 4 paragraphes, phrases de longueur variée, vocabulaire de presse authentique.
Le sujet est général et fictif : pas de personne réelle nommée, pas de citation attribuée, pas de chiffre présenté comme une statistique officielle.
${words.length?`Emploie naturellement autant de ces mots que possible (sans les forcer) : ${words.join(" ; ")}.`:""}
Réponds uniquement par un JSON {"title":"titre de l'article","text":"l'article, paragraphes séparés par une ligne vide"}.`,{modelTier:"default",cache:false});
    const text=r&&typeof r.text==="string"?r.text.trim():"";
    if(text.length<100) toast("Réponse illisible — réessaie");
    else{const t=addText({title:String(r.title||"Texte d'entraînement").trim(),kind:"exercice",body:text});busy="";return openText(t.id);}
  }catch(e){toast(aiError(e));}
  busy=""; if(current==="lesen"&&!session)renderLesen();
}
const THEMES={
  alltag:["Logement et voisinage","Santé et médecin","Administration et démarches","Travail et bureau","Courses et cuisine","Transports et voyages","Relations et émotions","Argent et banque","Loisirs et sorties","Expressions familières","Verbes à particule du quotidien","Téléphone et numérique"],
  journal:["Politique intérieure","Europe et international","Économie et entreprises","Climat et énergie","Justice et police","Société et migration","Santé publique","Numérique et technologie","Culture et médias","Éducation et recherche","Conflits et diplomatie","Élections et sondages"]
};
// Thème par défaut : celui qui a reçu le moins de mots générés, pour varier.
function nextTheme(deck){const n={};THEMES[deck].forEach(t=>n[t]=0);state.gen[deck].forEach(c=>{if(c.th in n)n[c.th]++;});return THEMES[deck].slice().sort((a,b)=>n[a]-n[b])[0];}
async function generateWords(deck,theme){
  const known=[...new Set(CARDS.filter(c=>!c.prod).map(c=>wordKeys(c.d)[0]).filter(Boolean))];
  const press=deck==="journal";
  const r=await AI.json(`Tu prépares des cartes de vocabulaire allemand pour un francophone de niveau B2–C1 qui ${press?"lit la presse allemande (Zeit, Süddeutsche, FAZ, Spiegel, Tagesschau)":"veut comprendre et parler l'allemand de tous les jours, naturel et idiomatique"}.
Thème : ${theme}.
Donne 15 entrées nouvelles, fréquentes ${press?"dans les articles de presse actuels":"dans la langue courante des natifs"} et vraiment utiles à ce niveau : noms, verbes avec leur rection, adjectifs, tournures figées. Pas de mots de débutant, pas de mots transparents pour un francophone.
N'inclus aucun mot de cette liste, déjà connue de lui : ${known.join(", ")}.
Pour chaque entrée : "d" forme de dictionnaire (nom avec article et pluriel, « die Verhandlung, -en » ; verbe à l'infinitif avec rection utile, « jdm etw. vorwerfen »), "f" traduction française concise (1 à 3 sens), "e" une phrase d'exemple allemande naturelle de 8 à 18 mots ${press?"au style d'un article de presse, sans personne réelle nommée":"telle qu'on la dirait à l'oral"}, contenant le mot.
Réponds uniquement par un tableau JSON [{"d":"…","f":"…","e":"…"}].`,{modelTier:"default",cache:false});
  const now=Date.now(); let n=0;
  for(const c of cleanEntries(r)){
    if(findDuplicate(c.d))continue;
    state.gen[deck].push({id:`${deck}-g${now.toString(36)}${(n++).toString(36)}`,d:c.d,f:c.f,e:c.e,th:theme,u:now}); rebuildIndex();
  }
  if(n) markDirty("gen-"+deck);
  return n;
}

