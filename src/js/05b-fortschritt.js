/* ---------- Lot 5 : Fortschritt (statistiques calculées sur les données réelles, rien d'estimé) ---------- */
const MATURE=21; // jours : seuil « sicher » (carte mûre d'Anki : intervalle ≥ 21 jours)
const ivlOf=s=>s.ivl!=null?s.ivl:(s.s||0); // cartes d'avant SM-2 : ancien intervalle FSRS
function progressStats(now=Date.now()){
  const per={}, tot={sicher:0,lernen:0,bekannt:0,neu:0,total:0};
  for(const id of ORDER) per[id]={sicher:0,lernen:0,bekannt:0,neu:0,total:0};
  for(const c of CARDS){
    const p=per[c.deck], s=state.cards[c.key]; if(!p)continue;
    const k=!s||!(s.st>0||s.st===-1)?"neu":s.st===-1?"bekannt":s.st===2&&ivlOf(s)>=MATURE?"sicher":"lernen";
    p[k]++; p.total++; tot[k]++; tot.total++;
  }
  const days=[]; // 14 derniers jours, du plus ancien à aujourd'hui
  for(let i=13;i>=0;i--){const t=now-i*DAY, k=dayKey(t), l=state.log[k]||{}; days.push({day:k,t,min:Math.round((l.ms||0)/6e3)/10,cards:(l.r||0)+(l.n||0)});}
  const active=days.filter(d=>d.cards>0);
  const avgMin=active.length?Math.round(active.reduce((a,d)=>a+d.min,0)/active.length*10)/10:null;
  let active30=0; for(let i=0;i<30;i++){const l=state.log[dayKey(now-i*DAY)]; if(l&&((l.r||0)+(l.n||0))>0)active30++;}
  // Prévision : cartes déjà vues qui reviennent (decks actifs). Jour 0 = aujourd'hui, retards compris.
  const end=dayEnd(), fc=Array.from({length:7},(_,i)=>({t:now+i*DAY,n:0}));
  for(const c of CARDS){const s=state.cards[c.key]; if(!s||!(s.st>0)||!state.settings.enabled[c.deck])continue;
    const i=s.due<=end?0:Math.ceil((s.due-end)/DAY); if(i<7)fc[i].n++;}
  return {per,tot,days,avgMin,active30,r7:recallRate(7),r30:recallRate(30),fc,streak:streak(),best:bestStreak()};
}
const DOW2=["So","Mo","Di","Mi","Do","Fr","Sa"];
const dow=t=>DOW2[new Date(t-4*3600e3).getDay()];
function rateCell(r,label){
  const ok=r.v>=10; // moins de 10 réponses : un pourcentage ne dit rien
  return `<div><dt>${label}</dt><dd class="num">${ok?r.pct+"\u00a0%":"–"}</dd><span class="muted small">${ok?plural(r.v,"Antwort","Antworten"):`erst ${plural(r.v,"Antwort","Antworten")}`}</span></div>`;
}
// Barres verticales, une seule série : hauteur ∝ valeur ; la valeur exacte est dans le titre et dans le tableau lu par les lecteurs d'écran.
function bars(items,{unit,show}){
  const max=Math.max(1,...items.map(x=>x.v));
  return `<div class="bars" aria-hidden="true">${items.map((x,i)=>`<span title="${esc(x.full)}: ${x.v} ${unit}"><b class="num">${show(x,i)?x.v:""}</b><i style="height:${x.v?Math.max(4,Math.round(x.v/max*100)):0}%"></i><small>${esc(x.l)}</small></span>`).join("")}</div>
  <table class="vh"><tbody>${items.map(x=>`<tr><th>${esc(x.full)}</th><td>${x.v} ${unit}</td></tr>`).join("")}</tbody></table>`;
}
function renderFortschritt(){
  const P=progressStats(), now=Date.now(), seen=P.tot.sicher+P.tot.lernen;
  const fd=t=>fmtDate(t,{weekday:"long",day:"numeric",month:"numeric"});
  const mins=P.days.map((d,i)=>({v:d.min,l:dow(d.t),full:fd(d.t)}));
  const maxI=mins.reduce((b,x,i)=>x.v>mins[b].v?i:b,0);
  const fc=P.fc.map((d,i)=>({v:d.n,l:i?dow(d.t):"Heute",full:i?fd(d.t):"Heute (mit Rückstand)"}));
  const deckRows=ORDER.filter(id=>P.per[id].total).map(id=>{const p=P.per[id], w=x=>p.total?(x/p.total*100).toFixed(1):0;
    return `<div class="dprow"><div class="dphead"><b>${esc(META[id]?.label||id)}</b><span class="muted small num">${p.sicher} sicher · ${p.lernen} im Lernen · ${p.total}</span></div>
      <span class="dpbar" aria-hidden="true"><i class="s" style="width:${w(p.sicher)}%"></i><i class="l" style="width:${w(p.lernen)}%"></i></span></div>`;}).join("");
  view.innerHTML=`<div class="rbar"><button class="linkbtn" id="back">← Heute</button></div>
  <h2 class="ptitle">Fortschritt</h2>
  <h3>Wörter</h3>
  <dl class="endstats fstats">
    <div><dt>Sicher <span class="muted">(≥ ${MATURE} Tage)</span></dt><dd class="num">${P.tot.sicher}</dd></div>
    <div><dt>Im Lernen</dt><dd class="num">${P.tot.lernen}</dd></div>
    <div><dt>Aussortiert</dt><dd class="num">${P.tot.bekannt}</dd></div>
    <div><dt>Noch neu</dt><dd class="num">${P.tot.neu}</dd></div>
  </dl>
  <h3>Schreiben richtig <span class="aside">Wiederholungen, erster Versuch</span></h3>
  <dl class="endstats fstats">${rateCell(P.r7,"7 Tage")}${rateCell(P.r30,"30 Tage")}</dl>
  <h3>Zeit pro Tag <span class="aside">${P.avgMin!=null?`Ø ${String(P.avgMin).replace(".",",")} Min. an Lerntagen`:"noch keine Daten"}</span></h3>
  <section class="panel">${bars(mins,{unit:"Min.",show:(x,i)=>x.v&&(i===13||i===maxI)})}</section>
  <h3>Serie</h3>
  <dl class="endstats fstats c3">
    <div><dt>Aktuell</dt><dd class="num">${P.streak}</dd></div>
    <div><dt>Rekord</dt><dd class="num">${P.best}</dd></div>
    <div><dt>Lerntage (30)</dt><dd class="num">${P.active30}</dd></div>
  </dl>
  <h3>Fällig in den nächsten 7 Tagen <span class="aside">ohne neue Wörter</span></h3>
  <section class="panel">${bars(fc,{unit:"Karten",show:x=>x.v>0})}</section>
  <h3>Decks</h3>
  <section class="panel dplist">${deckRows}<p class="muted small dpkey"><span class="sw s"></span>sicher <span class="sw l"></span>im Lernen <span class="sw n"></span>neu oder aussortiert</p></section>`;
  $("#back").onclick=()=>setTab("heute");
}
