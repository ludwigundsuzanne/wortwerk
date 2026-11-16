import pathlib,re
R=pathlib.Path(__file__).resolve().parent
src=(R.parent/'app.v2.html').read_text(encoding='utf-8')
def rep(old,new,count=1):
    global src
    assert src.count(old)==count,(src.count(old),old[:80])
    src=src.replace(old,new)
def between(a,b,new):
    global src
    i=src.index(a); j=src.index(b,i)
    src=src[:i]+new+src[j:]
J=lambda n:(R/n).read_text(encoding='utf-8')

# --- CSS
rep("@media (max-width:520px){.gloss", J('extra.css')+"@media (max-width:520px){.gloss")
# --- HTML
rep('aria-selected="false" tabindex="-1">Lecture</button>','aria-selected="false" tabindex="-1">Lire</button>')
rep('<div class="toast" id="toast" role="status" aria-live="polite"></div>','<div class="backdrop" id="backdrop" hidden></div>\n<aside class="sheet" id="sheet" role="dialog" aria-label="Fiche du mot" hidden></aside>\n<div class="toast" id="toast" role="status" aria-live="polite"></div>')
# --- Données
rep('const DEFAULT_NEW = {zweig:10, literatur:3, wirtschaft:5, alltag:4, journal:4, perso:5};',
 '''const V2_NEW = {zweig:10, literatur:3, wirtschaft:5, alltag:4, journal:4, perso:5}; // réglages par défaut de la v2
const DEFAULT_NEW = {zweig:10, literatur:2, wirtschaft:2, alltag:3, journal:4, perso:5}; // v3 : livre, presse et courant d'abord
const GEN_DECKS = ["alltag","journal"]; // decks renouvelables : Claude y ajoute des mots à la demande''')
rep('zweig:{label:"Lecture", sub:"Ungeduld des Herzens — Zweig"}','zweig:{label:"Zweig", sub:"Ungeduld des Herzens"}')
rep('alltag:{label:"Alltag", sub:"Allemand du quotidien"}','alltag:{label:"Courant", sub:"Allemand de tous les jours"}')
rep('journal:{label:"Journal", sub:"Langue de la presse"}','journal:{label:"Presse", sub:"Langue des journaux"}')
rep('perso:{label:"Perso", sub:"Tes mots ajoutés"}','perso:{label:"Mes mots", sub:"Capturés en lisant ou ajoutés à la main"}')
# --- État
rep('const LS_KEY="wortwerk.v1", LS_DIRTY="wortwerk.dirty";','const LS_KEY="wortwerk.v1", LS_DIRTY="wortwerk.dirty", LS_PLAN="wortwerk.plan";')
rep('prod:{}, boost:null, updated:0},','prod:{}, boost:null, minutes:10, budget:true, updated:0},')
rep('''  deleted:{}, // id perso supprimé -> date (empêche la résurrection par la synchronisation)
};''','''  deleted:{}, // id supprimé (mot perso, mot généré, texte) -> date (empêche la résurrection par la synchronisation)
  gen:{alltag:[],journal:[]}, // mots générés par Claude {id,d,f,e,th:thème,u}
  texts:[],   // index des lectures {id,title,kind,at,u,w:nombre de mots,read:jour}
  prio:{},    // clé de carte -> date : à présenter en premier
};
// Premier passage en v3 : les réglages par défaut de la v2, s'ils n'ont jamais été touchés, cèdent la place à ceux de la v3.
function migrateDefaults(){
  const s=state.settings; if(s.v3)return;
  if(Object.keys(V2_NEW).every(k=>s.newPerDay[k]===V2_NEW[k])) s.newPerDay={...DEFAULT_NEW};
  s.v3=1;
}''')
rep('const base = id==="perso" ? state.custom : (DECKS[id]?.cards||[]);','const base = id==="perso" ? state.custom : (state.gen[id] ? [...(DECKS[id]?.cards||[]),...state.gen[id]] : (DECKS[id]?.cards||[]));')
rep('function rebuildIndex(){CARDS=allCards();BYKEY=Object.fromEntries(CARDS.map(c=>[c.key,c]));}','function rebuildIndex(){CARDS=allCards();BYKEY=Object.fromEntries(CARDS.map(c=>[c.key,c]));WIDX=null;}')
between('/* ---------- Persistance','/* ---------- File du jour',J('persist.js'))
between('/* ---------- File du jour','/* ---------- Vues',J('queue.js'))
between('function renderHeute(){','/* ---------- Session de révision',J('heute.js'))
# --- Session
rep('session.cur=key; session.shown=false; renderReview();\n}','session.cur=key; session.shown=false; session.t0=Date.now(); renderReview();\n}')
rep('const src=c.deck==="zweig"?`<span class="src">Zweig, chapitre ${c.c}</span>`:"";','const src=c.deck==="zweig"?`<span class="src">Zweig, chapitre ${c.c}</span>`:c.src&&c.src.title?`<span class="src">Vu dans : ${esc(c.src.title)}</span>`:"";')
rep('''  try{const u=new SpeechSynthesisUtterance(c.d.replace(/\\(.*?\\)|;.*$|,\\s*-.*$/g,"")+(session&&session.shown&&c.e?". "+c.e:""));u.lang="de-DE";u.rate=.95;speechSynthesis.cancel();speechSynthesis.speak(u);}catch(e){toast("La synthèse vocale n'est pas disponible ici");}''',
'''  const text=c.d.replace(/\\(.*?\\)|;.*$|,\\s*-.*$/g,"")+(session&&session.shown&&c.e?". "+c.e:"");
  const local=()=>{try{const u=new SpeechSynthesisUtterance(text);u.lang="de-DE";u.rate=.95;speechSynthesis.cancel();speechSynthesis.speak(u);}catch(e){toast("La synthèse vocale n'est pas disponible ici");}};
  // Voix de Claude si la page y a droit, sinon celle de l'appareil.
  if(TTS) TTS.speak(text.slice(0,1900),{language:"de"}).catch(e=>{if(!e||(e.code!=="cancelled"&&e.code!=="busy"))local();}); else local();''')
rep('''  fields.forEach(f=>logDay(day,f));
  state.cards[key]=next;''','''  fields.forEach(f=>logDay(day,f));
  const ms=Math.min(60000,Math.max(0,now-(session.t0||now))); logDay(day,"ms",ms); // temps réel passé, plafonné à 1 min par carte
  if(state.prio[key]) delete state.prio[key];
  state.cards[key]=next;''')
rep('session.hist.push({key,prev,counted:!learning,day,fields,g});','session.hist.push({key,prev,counted:!learning,day,fields,g,ms});')
rep('(h.fields||[]).forEach(f=>logDay(h.day,f,-1));','(h.fields||[]).forEach(f=>logDay(h.day,f,-1)); if(h.ms) logDay(h.day,"ms",-h.ms);')
# --- Lecture
between('/* ---------- Lecture ---------- */','// Recherche avec rendu différé','let glossChap=null, glossQuery="";\n'+J('lesen.js'))
# --- Decks
rep('''view.innerHTML=`<p class="note" style="margin-bottom:12px">Le chiffre de droite fixe le nombre de mots nouveaux par jour pour chaque deck. Les révisions viennent en plus : compte environ 8 à 10 révisions quotidiennes par nouvelle carte au bout de quelques semaines.</p>
  <section class="panel decklist">${rows}</section>
  ${browse}
  <h3>Réglages</h3>
  <section class="panel"><div class="field">''','''const sec=cardSecs(), capNow=Math.floor(cardBudgetSecs()/(sec*NEW_COST));
  if(!GEN_DECKS.includes(genDeck))genDeck="journal";
  const gth=genTheme&&THEMES[genDeck].includes(genTheme)?genTheme:nextTheme(genDeck);
  const genBox=`<h3 id="genbox">Renouveler le vocabulaire</h3>
  <section class="panel">${AI?`<p class="note" style="margin-bottom:12px">Claude ajoute 15 mots nouveaux au deck choisi, sur un thème, en écartant ceux que tu as déjà. Réserve actuelle : Presse ${reserve("journal")}, Courant ${reserve("alltag")}.</p>
    <div class="row" style="margin-bottom:10px">${GEN_DECKS.map(id=>`<button class="chip" data-gd="${id}" aria-pressed="${genDeck===id}">${META[id].label}</button>`).join("")}</div>
    <div class="row" style="margin-bottom:14px">${THEMES[genDeck].map(t=>`<button class="chip" data-gt="${esc(t)}" aria-pressed="${gth===t}">${esc(t)}</button>`).join("")}</div>
    <button class="btn" id="gengo" ${busy?"disabled":""}>${busy==="gen"?"Claude rédige les cartes…":`Ajouter 15 mots : ${esc(gth)}`}</button>`
    :`<p class="note">Le renouvellement demande Claude, indisponible dans cette vue. Ouvre l'app depuis claude.ai, ou ajoute des mots à la main dans l'onglet Ajouter.</p>`}</section>`;
  view.innerHTML=`<p class="note" style="margin-bottom:12px">${state.settings.budget?`Tu disposes de ${state.settings.minutes} min par jour : l'app en déduit le nombre de mots nouveaux (${capNow} au plus un jour sans révisions, moins quand les révisions s'accumulent). Le chiffre de droite est le maximum de chaque deck et sert de clé de répartition.`:"Le chiffre de droite fixe le nombre de mots nouveaux par jour pour chaque deck. Les révisions viennent en plus : compte environ 8 à 10 révisions quotidiennes par nouvelle carte au bout de quelques semaines."}</p>
  <section class="panel decklist">${rows}</section>
  ${browse}
  ${genBox}
  <h3>Réglages</h3>
  <section class="panel"><div class="field"><label for="mins">Temps par jour</label>
    <select id="mins">${[5,10,15,20,30].map(m=>`<option value="${m}" ${state.settings.minutes===m?"selected":""}>${m} minutes</option>`).join("")}</select>
    <label class="toggle"><input type="checkbox" id="budget" ${state.settings.budget?"checked":""}> régler le nombre de mots nouveaux sur ce temps</label>
    <span class="note">Environ 70 % du temps va aux cartes, le reste à la lecture. Durée moyenne mesurée d'un passage de carte : ${Math.round(sec)} s.</span></div>
  <div class="field">''')
rep('''  $("#ret").onchange=''','''  const replan=()=>{try{localStorage.removeItem(LS_PLAN);}catch(e){}};
  $("#mins").onchange=e=>{state.settings.minutes=+e.target.value;replan();saved(`${state.settings.minutes} minutes par jour`);renderDecks();};
  $("#budget").onchange=e=>{state.settings.budget=e.target.checked;replan();saved(e.target.checked?"Mots nouveaux réglés sur ton temps":"Mots nouveaux fixés par deck");renderDecks();};
  view.querySelectorAll("[data-gd]").forEach(b=>b.onclick=()=>{genDeck=b.dataset.gd;genTheme=null;renderDecks();});
  view.querySelectorAll("[data-gt]").forEach(b=>b.onclick=()=>{genTheme=b.dataset.gt;renderDecks();});
  $("#gengo")?.addEventListener("click",async()=>{const d=genDeck,t=gth;busy="gen";renderDecks();let msg;
    try{const n=await generateWords(d,t);msg=n?`${plural(n,"mot ajouté","mots ajoutés")} à ${META[d].label}`:"Aucun mot nouveau — essaie un autre thème";genTheme=null;}catch(e){msg=aiError(e);}
    busy="";toast(msg);if(current==="decks"&&!session&&idle())renderDecks();});
  $("#ret").onchange=''')
rep('let browseDeck=null, browseQ="", browseLimit=200, editing=null, armed=null;','let browseDeck=null, browseQ="", browseLimit=200, editing=null, armed=null, genDeck="journal", genTheme=null;')
# cartes générées : supprimables comme les mots perso
rep('''    if(c.deck==="perso"){acts.push(`<button class="linkbtn" data-editk="${esc(c.key)}">Modifier</button>`,`<button class="linkbtn${armed===c.key?" danger":""}" data-del="${esc(c.key)}">${armed===c.key?"Confirmer":"Supprimer"}</button>`);}''',
'''    if(c.deck==="perso"){acts.push(`<button class="linkbtn" data-editk="${esc(c.key)}">Modifier</button>`,`<button class="linkbtn${armed===c.key?" danger":""}" data-del="${esc(c.key)}">${armed===c.key?"Confirmer":"Supprimer"}</button>`);}
    else if(isGen(c.key)) acts.push(`<button class="linkbtn${armed===c.key?" danger":""}" data-del="${esc(c.key)}">${armed===c.key?"Confirmer":"Supprimer"}</button>`);''')
rep('''const c=state.custom.find(x=>x.id===k);deleteCustom(k);''','''const c=BYKEY[k];deleteCustom(k);''')
rep('''function deleteCustom(id){
  state.custom=state.custom.filter(c=>c.id!==id); state.deleted[id]=Date.now();
  delete state.cards[id]; delete state.cards[id+"~p"];
  rebuildIndex(); markDirty("meta","perso");
}''','''const isGen=id=>/^[a-z]+-g[0-9a-z]+$/.test(id);
function deleteCustom(id){ // mot perso ou mot généré
  const deck=deckOfKey(id);
  state.custom=state.custom.filter(c=>c.id!==id); if(state.gen[deck]) state.gen[deck]=state.gen[deck].filter(c=>c.id!==id);
  state.deleted[id]=Date.now(); delete state.prio[id];
  delete state.cards[id]; delete state.cards[id+"~p"];
  rebuildIndex(); markDirty("meta",deck,...(state.gen[deck]?["gen-"+deck]:[]));
}''')
# --- Sauvegarde
rep('''const data=JSON.stringify({app:"wortwerk",v:2,at:new Date().toISOString(),settings:state.settings,cards:state.cards,log:state.log,custom:state.custom,deleted:state.deleted});''',
'''const bodies={}; for(const t of state.texts){const b=txGet(t.id); if(b) bodies[t.id]=b;}
  const data=JSON.stringify({app:"wortwerk",v:3,at:new Date().toISOString(),settings:state.settings,cards:state.cards,log:state.log,custom:state.custom,deleted:state.deleted,gen:state.gen,texts:state.texts,prio:state.prio,bodies});''')
rep('''const out={cards:{},log:{},custom:[],deleted:{}};''','''const out={cards:{},log:{},custom:[],deleted:{},gen:{},texts:[],prio:{},bodies:{}};
  const str=(x,n)=>String(x||"").slice(0,n);''')
rep('''out.log[k]={r:+v.r||0,n:+v.n||0,v:+v.v||0,a:+v.a||0};''','''{out.log[k]={r:+v.r||0,n:+v.n||0,v:+v.v||0,a:+v.a||0}; for(const f of LOG_EXTRA) if(num(v[f])&&v[f]>0) out.log[k][f]=v[f];}''')
rep('''out.custom.push({id:c.id,d:c.d,f:String(c.f||""),e:String(c.e||""),u:+c.u||0});''','''{const o={id:c.id,d:c.d,f:String(c.f||""),e:String(c.e||""),u:+c.u||0}; if(isObj(c.src)&&typeof c.src.title==="string") o.src={title:str(c.src.title,200),...(typeof c.src.t==="string"?{t:c.src.t}:{})}; out.custom.push(o);}
  if(isObj(d.gen)) for(const id of GEN_DECKS) if(Array.isArray(d.gen[id])) out.gen[id]=d.gen[id].filter(c=>isObj(c)&&typeof c.id==="string"&&c.id.startsWith(id+"-g")&&typeof c.d==="string").map(c=>({id:c.id,d:c.d,f:str(c.f,200),e:str(c.e,400),th:str(c.th,80),u:+c.u||0}));
  if(Array.isArray(d.texts)) for(const t of d.texts) if(isObj(t)&&typeof t.id==="string"&&/^tx[0-9a-z]+$/.test(t.id)&&typeof t.title==="string"){const o={id:t.id,title:str(t.title,200),kind:KINDS[t.kind]?t.kind:"autre",at:+t.at||0,u:+t.u||0,w:+t.w||0}; if(typeof t.read==="string") o.read=t.read; out.texts.push(o); if(isObj(d.bodies)&&typeof d.bodies[t.id]==="string") out.bodies[t.id]=d.bodies[t.id];}
  if(isObj(d.prio)) for(const [k,v] of Object.entries(d.prio)) if(num(v)) out.prio[k]=v;''')
rep('''    for(const f of ["newPerDay","enabled","prod"])''','''    if([5,10,15,20,30].includes(s.minutes)) o.minutes=s.minutes;
    if(typeof s.budget==="boolean") o.budget=s.budget;
    if(s.v3) o.v3=1;
    for(const f of ["newPerDay","enabled","prod"])''')
rep('''mergeInto(d);rebuildIndex();markDirty("meta",...ORDER);''','''const fresh=[];for(const [id,b] of Object.entries(d.bodies)) if(!txGet(id)){txPut(id,b);fresh.push("tx-"+id);}
    mergeInto(d);rebuildIndex();markDirty(...SYNC_NAMES,...fresh);''')
# --- Ajouter
rep('''function addCustom(d,f,e){state.custom.push({id:"perso-"+Date.now().toString(36)+Math.random().toString(36).slice(2,6),d,f,e,u:Date.now()});}''',
'''function addCustom(d,f,e,src){const c={id:newId("perso-"),d,f,e,u:Date.now()};if(src&&src.title)c.src=src;state.custom.push(c);return c;}''')
rep('Un mot croisé en lisant le journal, en cours ou dans un mail. Il rejoint le deck Perso.','Un mot entendu, vu en cours ou dans un mail. Il rejoint « Mes mots ». Pour un mot croisé dans un livre ou un journal, passe par l\'onglet Lire : il garde sa phrase et sa source.')
rep('toast(`« ${d} » ajouté au deck Perso`)','toast(`« ${d} » ajouté à tes mots`)')
rep('''(async()=>{const sample=window.claude&&window.claude.use?await window.claude.use("sample"):null;const b=$("#ai");''','''(async()=>{const sample=AI||await cap("sample");const b=$("#ai");''')
rep('''catch(e){toast(e&&e.code==="not_granted"?"Traduction refusée — remplis le champ à la main":"Traduction indisponible pour l'instant");}''','''catch(e){toast(aiError(e));}''')
rep('''<h3>Un nouveau livre</h3><p class="note">Quand tu attaques un autre roman, envoie l'EPUB à Claude : le script <code>tools/extract_book.py</code> en tire le vocabulaire par chapitre, et Claude écrit les traductions contextuelles.</p>`;''','''<h3>Un nouveau livre</h3><p class="note">Quand tu attaques un autre roman, envoie l'EPUB à Claude dans le projet : il en tire le vocabulaire par chapitre avec des traductions en contexte, comme pour Zweig.</p>`;''')
rep('function wordKeys(d){return String(d).toLowerCase().split(','function wordKeys(d,keepCase){return (keepCase?String(d):String(d).toLowerCase()).split(')
rep('.replace(/^\\s*(der|die|das|sich|jdm|jdn|etw\\.?)\\s+/g,"")','.replace(/^\\s*(der|die|das|sich|jdm|jdn|etw\\.?)\\s+/gi,"")')
# --- Démarrage
rep('mergeInto(lsLoad()); rebuildIndex();','mergeInto(lsLoad()); migrateDefaults(); rebuildIndex();')
rep('render(); connect();','render(); connect(); initCaps();\n$("#backdrop").onclick=()=>closeSheet();')
(R.parent/'app.html').write_text(src,encoding='utf-8')
print(len(src))
