/* ---------- État ---------- */
const LS_KEY="wortwerk.v1", LS_DIRTY="wortwerk.dirty", LS_PLAN="wortwerk.plan", LS_DEV="wortwerk.dev", LS_BEFORE="wortwerk.before-restore";
// Lot 1 : identifiant de cet appareil (journal du jour compté par appareil, puis additionné).
const DEV=(()=>{try{let d=localStorage.getItem(LS_DEV);if(!d){d="d"+Date.now().toString(36)+Math.random().toString(36).slice(2,8);localStorage.setItem(LS_DEV,d);}return d;}catch(e){return "d0";}})();
const state={
  settings:{retention:0.9, chapter:2, newPerDay:{...DEFAULT_NEW}, enabled:{zweig:true,literatur:true,wirtschaft:true,alltag:true,journal:true,landwirtschaft:true,perso:true}, prod:{}, dir:{}, boost:null, minutes:15, budget:false, updated:0},
  cards:{},   // id -> état FSRS
  log:{},     // "AAAA-MM-JJ" -> {r:réponses hors nouvelles, n:nouvelles, v:révisions (cartes mûres), a:oublis parmi v}
  custom:[],  // cartes perso {id,d,f,e,u:dernière modification}
  deleted:{}, // id supprimé (mot perso, mot généré, texte) -> date (empêche la résurrection par la synchronisation)
  gen:{alltag:[],journal:[],landwirtschaft:[]}, // mots générés par Claude {id,d,f,e,th:thème,u}
  texts:[],   // index des lectures {id,title,kind,at,u,w:nombre de mots,read:jour}
  prio:{},    // clé de carte -> date : à présenter en premier
  // Lot 1 : state.log est la somme de logBase (journal d'avant, fusionné au maximum), logMine (cet appareil) et logDevs (les autres).
  logBase:{}, logMine:{}, logDevs:{}, devices:{},
  rl:{},      // lot 2 : journal par réponse de cet appareil, {jour: [[seconde, carte, étape 1-3, note 1-4, durée en s]]} ; 14 jours en local, tout sur le serveur (p-rl-<appareil>-<jour>)
  epoch:0,    // date de la dernière restauration complète : un document plus ancien n'est plus fusionné
};
const INIT_SETTINGS=JSON.stringify(state.settings);
// Premier passage en v3 : les réglages par défaut de la v2, s'ils n'ont jamais été touchés, cèdent la place à ceux de la v3.
function migrateDefaults(){
  const s=state.settings; if(s.v3)return;
  if(Object.keys(V2_NEW).every(k=>s.newPerDay[k]===V2_NEW[k])) s.newPerDay={...DEFAULT_NEW};
  s.v3=1;
}
// v4 : réglages par défaut de la v3 jamais touchés → 15 mots nouveaux par jour en mélange ; plus de plafond par le temps.
// v5 : objectif de 50 cartes par jour (révisions + nouvelles), nouvelles réparties à parts égales entre TOUS les decks.
const DAILY=30, EQUAL={zweig:50,literatur:50,wirtschaft:50,alltag:50,journal:50,landwirtschaft:50,perso:50};
function migrateV5(){const s=state.settings; if(s.v5)return; s.daily=DAILY; s.newPerDay={...EQUAL}; s.budget=false; s.v5=1; try{localStorage.removeItem(LS_PLAN);}catch(e){}}
// v6 : tous les decks actifs (demande explicite : mélange de TOUS les decks), objectif ≥ 50, plus de plafond par le temps.
function migrateV6(){const s=state.settings; if(s.v6)return; for(const id of ORDER) s.enabled[id]=true; s.newPerDay={...EQUAL}; s.daily=Math.max(DAILY,s.daily||0); s.budget=false; s.triage=s.triage||{}; s.v6=1; try{localStorage.removeItem(LS_PLAN);}catch(e){}}
// Une migration qui change les réglages les date de maintenant : sinon la copie synchronisée, plus récente, les écrase au chargement.
// v13 (lot 2) : révisions en Schreiben d'abord ; objectif du jour en minutes (10 min), converti en cartes chaque matin.
function migrateV13(){const s=state.settings; if(s.v13)return; s.recallFirst=true; s.goal="min"; s.goalMin=10; s.v13=1; try{localStorage.removeItem(LS_PLAN);}catch(e){}}
function migrateV9(){const s=state.settings; if(s.v9)return; s.daily=DAILY; s.v9=1; try{localStorage.removeItem(LS_PLAN);}catch(e){}} // 30 cartes par jour
function runMigrations(bump){const before=stable(state.settings); migrateDefaults(); migrateV4(); migrateV5(); migrateV6(); migrateV9(); migrateV13(); if(stable(state.settings)!==before&&bump){state.settings.updated=Date.now(); stampSettings(); return true;} return false;}
// Plafond de nouvelles du jour : ce qui manque pour atteindre l'objectif une fois les révisions comptées, figé au premier calcul.
// Plan du jour, figé au premier calcul : total de cartes et plafond de nouvelles.
// En minutes : révisions d'abord (≈ REV_PASSES passages chacune), le reste du temps aux nouvelles (NEW_PASSES passages) ;
// au moins 2 nouvelles tant que le retard reste sous 3 jours de révisions.
const REV_PASSES=()=>recallFirst()?1.5:3;
function dayPlan(dueNow,newToday){
  const day=dayKey(), st=state.settings, min=st.goal==="min", mode=min?"m"+(st.goalMin||10):"c"+(st.daily||30); let p=null;
  try{p=JSON.parse(localStorage.getItem(LS_PLAN)||"null");}catch(e){}
  if(p&&p.day===day&&p.mode===mode&&p.total!==undefined) return p;
  let total,cap;
  if(min){const sec=cardSecs(), B=(st.goalMin||10)*60, r=sec*REV_PASSES(), n=sec*NEW_PASSES, fit=Math.max(1,Math.floor(B/r)), R=Math.min(dueNow,fit); let N=Math.max(0,Math.floor((B-R*r)/n)); if(N<2&&dueNow<3*fit) N=2; total=R+N; cap=N+newToday;}
  else {total=st.daily||30; cap=Math.max(0,total-dueNow)+newToday;}
  p={day,mode,total,cap};
  try{localStorage.setItem(LS_PLAN,JSON.stringify(p));}catch(e){}
  return p;
}
const goalCap=(dueNow,newToday)=>dayPlan(dueNow,newToday).cap;
function migrateV4(){
  const s=state.settings; if(s.v4)return;
  if(Object.keys(DEFAULT_NEW_V3).every(k=>(s.newPerDay[k]||0)===DEFAULT_NEW_V3[k])) s.newPerDay={...DEFAULT_NEW};
  s.budget=false; if(s.minutes===10) s.minutes=15; s.dir=s.dir||{};
  s.v4=1; try{localStorage.removeItem(LS_PLAN);}catch(e){}
}
function dayKey(t=Date.now()){const d=new Date(t-4*3600e3);return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");}
function dayEnd(){const d=new Date(Date.now()-4*3600e3);d.setHours(28,0,0,0);return d.getTime();}

function allCards(){
  const out=[];
  for(const id of ORDER){
    const base = id==="perso" ? state.custom : (state.gen[id] ? [...(DECKS[id]?.cards||[]),...state.gen[id]] : (DECKS[id]?.cards||[]));
    for(const c of base){ out.push({...c,deck:id,key:c.id}); }
  }
  return out;
}
let CARDS=[], BYKEY={};
function rebuildIndex(){CARDS=allCards();BYKEY=Object.fromEntries(CARDS.map(c=>[c.key,c]));WIDX=null;}
