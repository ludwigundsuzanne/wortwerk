/* ---------- Tri des mots d'un chapitre de Zweig : je coche ce que je connais, le deck garde le reste ---------- */
// Mot « transparent » pour un francophone : sa forme ressemble à sa traduction (Nervosität ≈ nervosité). Heuristique, d'où la liste à part.
const frNorm=x=>String(x).normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase();
function deNorm(w){return deUml(String(w).toLowerCase()).replace(/sch/g,"ch").replace(/k/g,"c").replace(/z/g,"s").replace(/w/g,"v").replace(/ie/g,"i").replace(/ph/g,"f").replace(/th/g,"t").replace(/(ieren|ern|eln|en|e|n)$/,"");}
function guessable(c){
  const toks=coreOf(String(c.d).split(/;|\//)[0]).split(/[\s-]+/).filter(t=>t.length>=4);
  if(!toks.length)return false;
  const g=deNorm(toks.sort((a,b)=>b.length-a.length)[0]); if(g.length<4)return false;
  const frs=frNorm(String(c.f).split(";")[0]).replace(/\(.*?\)/g," ").split(/[^a-z]+/).filter(t=>t.length>=4).map(t=>t.replace(/(ement|er|ir|re|e|s)$/,""));
  return frs.some(t=>t.length>=4&&g.slice(0,2)===t.slice(0,2)&&(1-lev(g,t)/Math.max(g.length,t.length)>=0.6||(t.length>=6&&g.startsWith(t.slice(0,6)))));
}
function triageWords(ch){
  const l=DECKS.zweig.cards.filter(c=>c.c===ch&&!state.cards[c.id]).sort((a,b)=>(b.n||0)-(a.n||0));
  return {hard:l.filter(c=>!guessable(c)),easy:l.filter(guessable)};
}
// Chapitre ouvert à l'apprentissage (en cours ou suivant) dont les mots n'ont pas encore été triés.
function pendingTriage(){
  const t=state.settings.triage||{}, ch=state.settings.chapter;
  for(let i=2;i<=ch+1;i++){ if(t[i])continue; const w=triageWords(i); if(w.hard.length+w.easy.length>=5) return {ch:i,n:w.hard.length}; }
  return null;
}
let triage=null;
function openTriage(ch){const w=triageWords(ch);triage={ch,hard:w.hard,easy:w.easy,known:new Set(),keep:new Set()};document.body.classList.add("insession");render();window.scrollTo(0,0);}
function closeTriage(){triage=null;document.body.classList.remove("insession");render();window.scrollTo(0,0);}
function renderTriage(){
  const T=triage, kept=T.hard.length-T.known.size+T.keep.size;
  const chip=(c,easy)=>{const on=easy?!T.keep.has(c.id):T.known.has(c.id);return `<button class="chip${easy?" easy":""}" data-id="${esc(c.id)}" data-easy="${easy?1:0}" aria-pressed="${on}" lang="de">${esc(c.d.replace(/,\s*(¨?-\p{L}*|-)(?=\s|;|$)/gu,""))}</button>`;};
  view.innerHTML=`<section class="triage">
    <div class="rbar"><button class="linkbtn" id="tlater">← Später</button><span class="num">Zweig · Kap. ${bk(T.ch)}</span></div>
    <h2>Welche kennst du schon?</h2>
    <p class="muted">Tipp die Wörter an, die du kennst. Der Rest bleibt im Deck.</p>
    <div class="chips">${T.hard.map(c=>chip(c,false)).join("")||'<p class="muted">Keine schwierigen Wörter zu sortieren.</p>'}</div>
    ${T.easy.length?`<details class="more"><summary class="linkbtn">${plural(T.easy.length,"durchsichtiges Wort","durchsichtige Wörter")}, automatisch entfernt</summary><p class="muted small">Tipp ein Wort an, um es trotzdem zu behalten.</p><div class="chips" style="margin-bottom:110px">${T.easy.map(c=>chip(c,true)).join("")}</div></details>`:""}
    <div class="tribar"><button class="btn" id="tok">${plural(kept,"Wort","Wörter")} zum Lernen behalten</button></div>
  </section>`;
  view.querySelectorAll(".chip").forEach(b=>b.onclick=()=>{const id=b.dataset.id,S=b.dataset.easy==="1"?T.keep:T.known;S.has(id)?S.delete(id):S.add(id);const easy=b.dataset.easy==="1";b.setAttribute("aria-pressed",String(easy?!T.keep.has(id):T.known.has(id)));const k=T.hard.length-T.known.size+T.keep.size;$("#tok").textContent=`${plural(k,"Wort","Wörter")} zum Lernen behalten`;});
  $("#tlater").onclick=closeTriage;
  $("#tok").onclick=()=>{
    const now=Date.now(), out=[...T.known,...T.easy.filter(c=>!T.keep.has(c.id)).map(c=>c.id)];
    for(const id of out) if(!state.cards[id]) state.cards[id]={st:-1,last:now,tri:1};
    state.settings.triage={...(state.settings.triage||{}),[T.ch]:dayKey()};
    state.settings.updated=now; markDirty("zweig","meta");
    toast(`${plural(kept,"Wort behalten","Wörter behalten")}, ${plural(out.length,"entfernt","entfernt")}`);
    const nxt=pendingTriage(); if(nxt&&nxt.ch!==T.ch) openTriage(nxt.ch); else {current="heute";syncTabs();closeTriage();}
  };
}
