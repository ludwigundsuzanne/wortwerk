function renderHeute(){
  const per=todayStats();
  let due=0,nw=0; for(const id of ORDER){due+=per[id].due+per[id].learn;nw+=per[id].newLeft;}
  const st=streak(), tl=state.log[dayKey()]||{}, doneToday=(tl.r||0)+(tl.n||0);
  const rows=ORDER.filter(id=>id!=="perso"||state.custom.length).map(id=>{const p=per[id],on=state.settings.enabled[id];return `<div class="drow" style="--c:var(--${id})"><span class="dot"></span><div style="min-width:0"><div class="name">${META[id].label}${on?"":' <span class="pill">en pause</span>'}</div><div class="sub">${esc(META[id].sub)}</div></div><div class="counts" aria-label="${p.newLeft} nouvelles, ${p.learn} en cours, ${p.due} à revoir"><span class="n">${p.newLeft}</span><span class="l">${p.learn}</span><span class="r">${p.due}</span></div></div>`;}).join("");
  // carte d'activité : 15 semaines alignées lundi → dimanche, aujourd'hui en bas à droite de la dernière colonne
  const now=Date.now(), wd=(new Date(now-4*3600e3).getDay()+6)%7, back0=14*7+wd;
  const heat=[]; let active=0;
  for(let col=0;col<15;col++)for(let row=0;row<7;row++){
    const back=back0-(col*7+row);
    if(back<0){heat.push('<i class="future"></i>');continue;}
    const t=now-back*DAY, l=state.log[dayKey(t)], v=l?(l.r||0)+(l.n||0):0; if(v)active++;
    heat.push(`<i data-l="${v===0?0:v<20?1:v<60?2:3}" title="${fmtDate(t,{weekday:"short",day:"numeric",month:"short"})} : ${plural(v,"carte")}"></i>`);
  }
  // prévision 7 jours
  const end=dayEnd(), fc=[0,0,0,0,0,0,0];
  for(const c of CARDS){const s=state.cards[c.key];if(!s||s.st<=0||!state.settings.enabled[c.deck])continue;const k=Math.floor((s.due-end)/DAY)+1;if(k>=1&&k<=7)fc[k-1]++;}
  const mx=Math.max(1,...fc);
  const fcHtml=fc.map((v,i)=>`<div title="${fmtDate(end+i*DAY,{weekday:"long",day:"numeric",month:"long"})} : ${plural(v,"révision")}"><span class="num">${v}</span><b style="height:${Math.round(v/mx*40)+2}px"></b>${i===0?"demain":fmtDate(end+i*DAY+3600e3,{weekday:"short"})}</div>`).join("");
  const rr=recallRate(), seen=ORDER.reduce((n,id)=>n+per[id].seen,0), mature=ORDER.reduce((n,id)=>n+per[id].mature,0);
  const total=due+nw;
  // Routine du jour : cartes puis lecture, dans le temps que tu t'es fixé.
  const sec=cardSecs(), min=state.settings.minutes, est=Math.round((due+nw*NEW_COST)*sec/60), spent=Math.round((tl.ms||0)/6e4);
  const cardsDone=!total&&doneToday>0, readDone=(tl.c||0)+(tl.t||0)>0, over=state.settings.budget&&due*sec>cardBudgetSecs();
  const readMin=Math.max(1,Math.round(min*READ_SHARE));
  const step=(ok,n)=>`<span class="check${ok?" ok":""}" aria-hidden="true">${ok?"✓":n}</span>`;
  // Semaines : mots nouveaux appris par semaine (8 dernières, lundi → dimanche)
  const weeks=[]; for(let w=7;w>=0;w--){let n=0,c=0;for(let d=0;d<7;d++){const back=w*7+wd-d; if(back<0)continue; const l=state.log[dayKey(now-back*DAY)]; if(l){n+=l.n||0;c+=l.c||0;}} weeks.push({n,c,t:now-(w*7+wd)*DAY});}
  const wmx=Math.max(1,...weeks.map(w=>w.n));
  const weeksHtml=weeks.map((w,i)=>`<div title="Semaine du ${fmtDate(w.t,{day:"numeric",month:"long"})} : ${plural(w.n,"mot nouveau","mots nouveaux")}${w.c?`, dont ${w.c} tiré${w.c>1?"s":""} de tes lectures`:""}"><span class="num">${w.n}</span><b style="height:${Math.round(w.n/wmx*40)+2}px"></b>${i===7?"cette sem.":fmtDate(w.t,{day:"numeric",month:"numeric"})}</div>`).join("");
  const captured=state.custom.filter(c=>c.src).length;
  // Réserve des decks renouvelables : prévenir avant qu'ils soient vides.
  const low=GEN_DECKS.filter(id=>state.settings.enabled[id]&&(state.settings.newPerDay[id]||0)>0&&reserve(id)<10);
  view.innerHTML=`
  <section class="panel">
    <div class="today">
      <div><div class="big num">${total}<small>${total>1?"cartes":"carte"} aujourd'hui</small></div>
      <div class="streak">${total?`${plural(nw,"nouvelle")}, ${plural(due,"révision")} · environ ${Math.max(1,est)} min`:(fc[0]?`Tout est à jour. Demain : ${plural(fc[0],"révision")}.`:"Tout est à jour.")}${doneToday?` · ${doneToday} faite${doneToday>1?"s":""} aujourd'hui`:""}</div></div>
      <button class="btn" id="go" ${total?"":"disabled"}>${doneToday&&total?"Continuer":total?"Commencer":"Rien à réviser"}</button>
    </div>
    <ol class="steps" aria-label="Routine du jour">
      <li>${step(cardsDone,1)}<div><b>Cartes</b><span class="note">${cardsDone?"Fait.":total?`Révisions d'abord, mots nouveaux ensuite.${over?" Les révisions dépassent déjà ton temps du jour : pas de mot nouveau aujourd'hui.":""}`:"Rien à réviser pour l'instant."}</span></div></li>
      <li>${step(readDone,2)}<div><b>Lecture, ${readMin} min</b><span class="note">${readDone?`Fait : ${tl.c?plural(tl.c,"mot capturé","mots capturés"):"texte lu"}.`:"Quelques pages de Zweig ou un article. Note un ou deux mots sur lesquels tu butes : ils passent en tête de tes prochaines cartes."}</span></div>${readDone?"":`<button class="btn ghost small" id="toread">Lire</button>`}</li>
    </ol>
    <p class="note" style="margin-top:10px">Temps passé sur les cartes aujourd'hui : <b class="num">${spent} min</b> sur ${min} prévues en tout. <button class="linkbtn" id="tomin">Changer</button></p>
  </section>
  ${low.map(id=>`<div class="notice" style="margin-top:12px"><span>${META[id].label} : il reste ${plural(reserve(id),"mot nouveau","mots nouveaux")} en réserve.</span><button class="btn small" data-refill="${id}">Renouveler</button></div>`).join("")}
  <div class="kpis">
    <div><b>${st}</b><span>${st>1?"jours de suite":"jour de suite"}</span></div>
    <div><b>${rr.v>=10?rr.pct+" %":"—"}</b><span title="Part des révisions réussies sur 30 jours (objectif : ${Math.round(state.settings.retention*100)} %)">${rr.v>=10?"rappel sur 30 j":"rappel : pas encore assez de révisions"}</span></div>
    <div><b>${mature}<small class="muted" style="font-size:13px;font-family:var(--sans);font-weight:400"> / ${seen}</small></b><span>cartes solides / vues</span></div>
  </div>
  <h3>Mots nouveaux par semaine <span class="aside">${captured?`${plural(captured,"mot tiré","mots tirés")} de tes lectures en tout`:""}</span></h3><div class="forecast weeks">${weeksHtml}</div>
  <h3>Par deck <span class="aside legend"><span class="n">nouvelles</span><span class="l">en cours</span><span class="r">à revoir</span></span></h3>
  <section class="panel decklist">${rows}</section>
  <h3>Activité, 15 dernières semaines <span class="aside">${plural(active,"jour actif","jours actifs")}</span></h3>
  <div class="heatwrap" role="img" aria-label="${plural(active,"jour actif","jours actifs")} sur les 15 dernières semaines"><div class="heatdays" aria-hidden="true"><span>lun</span><span></span><span>mer</span><span></span><span>ven</span><span></span><span>dim</span></div><div class="heat" aria-hidden="true">${heat.join("")}</div></div>
  <div class="heatlegend" aria-hidden="true">moins <i></i><i style="background:color-mix(in srgb,var(--good) 35%,var(--line))"></i><i style="background:color-mix(in srgb,var(--good) 65%,var(--line))"></i><i style="background:var(--good)"></i> plus</div>
  <h3>Révisions prévues, 7 prochains jours</h3><div class="forecast">${fcHtml}</div>`;
  $("#go")?.addEventListener("click",startSession);
  $("#toread")?.addEventListener("click",()=>setTab("lesen"));
  $("#tomin").onclick=()=>{setTab("decks");$("#mins")?.scrollIntoView({block:"center"});$("#mins")?.focus();};
  view.querySelectorAll("[data-refill]").forEach(b=>b.onclick=()=>{genDeck=b.dataset.refill;setTab("decks");$("#genbox")?.scrollIntoView({block:"center"});});
}

