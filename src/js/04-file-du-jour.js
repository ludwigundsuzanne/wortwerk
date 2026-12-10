/* ---------- File du jour ---------- */
function bookEligible(c){return c.deck!=="zweig"||(c.c||0)<=state.settings.chapter+1;}
// Une carte FR → DE n'arrive qu'une fois la carte DE → FR acquise (en révision ou déjà connue).
function canIntroduce(c){
  if(state.cards[c.key]||!bookEligible(c))return false;
  if(c.prod){const b=state.cards[c.id];return !!b&&(b.st===2||b.st===-1);}
  return true;
}
const boosted=()=>{const b=state.settings.boost;return !!(b&&b.day===dayKey());};
function newLimit(id){const b=state.settings.boost;let n=state.settings.newPerDay[id]||0;if(id==="zweig"&&boosted())n=Math.max(n,b.n||0);return n;}
// Mots marqués « à apprendre en priorité » d'abord ; pour le livre, chapitre par chapitre puis par fréquence.
function newOrder(list){return list.sort((a,b)=>((state.prio[b.key]?1:0)-(state.prio[a.key]?1:0))||(a.deck==="zweig"?((a.c-b.c)||((b.n||0)-(a.n||0))):0));}

/* Budget temps : le nombre de mots nouveaux du jour se déduit du temps disponible une fois les révisions comptées. */
const READ_SHARE=0.3;  // part du temps quotidien réservée à la lecture
const NEW_COST=3;      // une carte nouvelle coûte environ trois passages le premier jour
const NEW_PASSES=4;    // v12 : nouvelle carte le premier jour = Wählen, Umdrehen, Schreiben, puis Schreiben 10 min plus tard
function cardSecs(){ // durée moyenne réelle d'un passage de carte sur 14 jours, sinon 9 s
  let ms=0,n=0; for(let i=0;i<14;i++){const l=state.log[dayKey(Date.now()-i*DAY)]; if(l&&l.ms){ms+=l.ms;n+=(l.r||0)+(l.n||0);}}
  return n>=40?Math.min(30,Math.max(4,ms/n/1000)):9;
}
const cardBudgetSecs=()=>state.settings.minutes*60*(1-READ_SHARE);
function dayCap(dueNow,newToday){ // plafond de mots nouveaux pour aujourd'hui, figé au premier calcul de la journée
  const day=dayKey(), min=state.settings.minutes; let p=null;
  try{p=JSON.parse(localStorage.getItem(LS_PLAN)||"null");}catch(e){}
  if(p&&p.day===day&&p.min===min) return p.cap;
  const sec=cardSecs(), cap=Math.min(40,Math.max(0,Math.floor((cardBudgetSecs()-dueNow*sec)/(sec*NEW_COST)))+newToday);
  try{localStorage.setItem(LS_PLAN,JSON.stringify({day,min,cap}));}catch(e){}
  return cap;
}
function todayStats(){
  const end=dayEnd(), today=dayKey(), per={};
  for(const id of ORDER) per[id]={due:0,learn:0,newAvail:0,prioAvail:0,newToday:0,total:0,mature:0,known:0,seen:0,leech:0};
  for(const c of CARDS){
    const p=per[c.deck]; p.total++;
    const s=state.cards[c.key];
    if(!s){ if(canIntroduce(c)){p.newAvail++; if(state.prio[c.key])p.prioAvail++;} continue;}
    if(s.st===-1){p.known++;continue;}
    p.seen++; if(s.st===2&&s.s>21)p.mature++; if((s.lapses||0)>=LEECH)p.leech++;
    if(s.firstDay===today) p.newToday++;
    if(s.due<=end){ if(s.st===2)p.due++; else p.learn++; }
  }
  const on=id=>state.settings.enabled[id];
  let due=0,newToday=0;
  for(const id of ORDER){const p=per[id]; if(!on(id)){p.due=0;p.learn=0;} due+=p.due+p.learn; newToday+=p.newToday; p.want=on(id)?Math.max(0,Math.min(p.newAvail,newLimit(id)-p.newToday)):0; p.newLeft=p.want;}
  if(state.settings.budget||state.settings.daily||state.settings.goal==="min"){
    let left=Math.max(0,(state.settings.budget?dayCap(due,newToday):goalCap(due,newToday))-newToday);
    const give={}; ORDER.forEach(id=>give[id]=0);
    const take=(id,n)=>{n=Math.max(0,Math.min(n,per[id].want-give[id],left));give[id]+=n;left-=n;};
    for(const id of ORDER) take(id,per[id].prioAvail);   // 1. mots demandés explicitement
    take("perso",per.perso.want);                        // 2. mots capturés en lisant
    while(left>0){                                       // 3. le reste, au prorata des réglages par deck
      let best=null,bs=Infinity;
      for(const id of ORDER){const w=state.settings.newPerDay[id]||0; if(!w||give[id]>=per[id].want)continue; const sc=(give[id]+per[id].newToday+1)/w; if(sc<bs){bs=sc;best=id;}}
      if(!best)break; take(best,1);
    }
    for(const id of ORDER) per[id].newLeft=give[id];
    if(boosted()) per.zweig.newLeft=per.zweig.want; // « tout préparer aujourd'hui » passe outre le budget
  }
  return per;
}
// v12 : l'objectif du jour (30) compte aussi les révisions. Au-delà, les révisions en retard restent proposées
// après l'objectif (« weiter »), les plus anciennes d'abord : un retour après une absence ne fait plus une séance de 40 min.
function touchedToday(){const t=dayKey();let n=0;for(const k in state.cards){const s=state.cards[k];if(s&&s.st>0&&s.lvDay===t&&BYKEY[k])n++;}return n;}
function buildQueue(opt={}){
  const end=dayEnd(), per=todayStats(), rev=[], learn=[], fresh=[];
  for(const c of CARDS){
    if(!state.settings.enabled[c.deck])continue;
    const s=state.cards[c.key];
    if(s&&s.st>0&&s.due<=end){(s.st===2?rev:learn).push(c.key);}
  }
  rev.sort((a,b)=>state.cards[a].due-state.cards[b].due);
  // lot 2 : les nouvelles du jour ont leur place réservée ; les révisions prennent le reste du total.
  const newRest=ORDER.reduce((n,id)=>n+(per[id].newLeft||0),0), plan=state.settings.budget?null:dayPlan(0,0);
  const slots=plan?Math.max(0,plan.total-touchedToday()-learn.filter(k=>state.cards[k].lvDay!==dayKey()).length-newRest):rev.length;
  const extra=opt.all?[]:rev.splice(Math.min(rev.length,slots));
  for(const id of ORDER){
    if(!per[id].newLeft)continue;
    const pool=newOrder(CARDS.filter(c=>c.deck===id&&canIntroduce(c)));
    fresh.push(...pool.slice(0,per[id].newLeft).map(c=>c.key));
  }
  // entrelacer : une nouvelle toutes les 3 révisions, decks mélangés
  // les mots demandés ou capturés passent en tête des nouveautés
  const fr=[...fresh.filter(k=>state.prio[k]),...interleaveDecks(fresh.filter(k=>!state.prio[k]))], q=[];
  let i=0,j=0; while(i<rev.length||j<fr.length){ for(let k=0;k<3&&i<rev.length;k++)q.push(rev[i++]); if(j<fr.length)q.push(fr[j++]); }
  return {main:q, learn, extra:extra.length, nRev:rev.length, nNew:fr.length};
}
function extraQueue(){const q=buildQueue({all:true}), n=Math.max(10,dayPlan(0,0).total||30); return {main:q.main.filter(k=>state.cards[k]&&state.cards[k].st===2).slice(0,n),learn:q.learn,label:"Zusatz"};}
function interleaveDecks(keys){const by={};keys.forEach(k=>{const d=BYKEY[k].deck;(by[d]=by[d]||[]).push(k);});const out=[];let more=true;while(more){more=false;for(const d of ORDER){if(by[d]&&by[d].length){out.push(by[d].shift());more=true;}}}return out;}
function recallRate(days=30){let v=0,a=0;for(let i=0;i<days;i++){const l=state.log[dayKey(Date.now()-i*DAY)];if(l){v+=l.v||0;a+=l.a||0;}}return {v,a,pct:v?Math.round((1-a/v)*100):null};}
// Réserve : mots nouveaux encore disponibles dans un deck renouvelable.
function reserve(id){return CARDS.filter(c=>c.deck===id&&!c.prod&&!state.cards[c.key]).length;}
