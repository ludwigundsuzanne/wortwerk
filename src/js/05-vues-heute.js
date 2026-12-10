/* ---------- Vues ---------- */
const $=s=>document.querySelector(s);
const view=$("#view");
const TABS=["heute","lesen","decks","neu"];
let current="heute";
function esc(s){return String(s??"").replace(/[&<>"]/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[ch]));}
function plural(n,w,ws){return n+" "+(n===1?w:(ws||w+"s"));}
function toast(msg){const t=$("#toast");t.textContent=msg;t.classList.add("on");clearTimeout(toast.t);toast.t=setTimeout(()=>t.classList.remove("on"),2400);}
function saved(msg){markDirty("meta");toast(msg||"Einstellung gespeichert");}
function syncTabs(){const cur=current==="einst"||current==="fort"?"heute":current;document.querySelectorAll("#tabs button").forEach(b=>{const on=b.dataset.v===cur;b.setAttribute("aria-selected",String(on));b.tabIndex=on?0:-1;});view.setAttribute("aria-labelledby","tab-"+cur);}
function setTab(v){
  if(triage){triage=null;document.body.classList.remove("insession");}
  if(session){session=null;document.body.classList.remove("insession");flush();} // quitter une session ne perd rien : la file se reconstruit à partir de l'état
  current=v;syncTabs();try{if(TABS.includes(v))localStorage.setItem("wortwerk.tab",v);}catch(e){}render();window.scrollTo(0,0);
}
$("#tabs").addEventListener("click",e=>{const b=e.target.closest("button");if(b)setTab(b.dataset.v);});
$("#tabs").addEventListener("keydown",e=>{
  if(!["ArrowLeft","ArrowRight","Home","End"].includes(e.key))return;
  e.preventDefault();let i=Math.max(0,TABS.indexOf(current));
  i=e.key==="Home"?0:e.key==="End"?TABS.length-1:(i+(e.key==="ArrowRight"?1:-1)+TABS.length)%TABS.length;
  setTab(TABS[i]);$("#tab-"+TABS[i]).focus();
});
function render(){ if(session)return renderReview(); if(triage)return renderTriage(); (({heute:renderHeute,lesen:renderLesen,decks:renderDecks,neu:renderNeu,einst:renderSettings,fort:renderFortschritt})[current]||renderHeute)(); }

function bestStreak(){const days=Object.keys(state.log).filter(k=>{const l=state.log[k];return l&&((l.r||0)+(l.n||0))>0;}).sort();let best=0,run=0,prev=null;for(const k of days){const t=Date.parse(k+"T12:00:00");run=prev!=null&&Math.round((t-prev)/DAY)===1?run+1:1;best=Math.max(best,run);prev=t;}return Math.max(best,streak());}
function streak(){let n=0,t=Date.now();const today=state.log[dayKey(t)];if(!today||!((today.r||0)+(today.n||0)))t-=DAY;for(;;){const l=state.log[dayKey(t)];if(l&&((l.r||0)+(l.n||0))>0){n++;t-=DAY;}else break;}return n;}
const fmtDate=(t,o)=>new Date(t).toLocaleDateString("de-DE",o);

function renderHeute(){
  const q=buildQueue(), qk=[...q.main,...q.learn];
  const due=q.nRev+q.learn.length, nw=q.nNew, total=qk.length;
  const st=streak(), tl=state.log[dayKey()]||{}, doneToday=(tl.r||0)+(tl.n||0), now=Date.now();
  const tomorrowN=tomorrowCount();
  // Durée : un passage dure cardSecs() ; une nouvelle carte ≈ 4 passages, une révision 3 (≈ 1,5 si Schreiben d'abord).
  const est=Math.max(1,Math.round((nw*NEW_PASSES+due*REV_PASSES())*cardSecs()/60));
  const DOW=["Mo","Di","Mi","Do","Fr","Sa","So"], week=[];
  for(let i=6;i>=0;i--){const t=now-i*DAY,l=state.log[dayKey(t)],d=(new Date(t-4*3600e3).getDay()+6)%7;week.push({on:!!(l&&((l.r||0)+(l.n||0))),today:i===0,l:DOW[d],label:fmtDate(t,{weekday:"long",day:"numeric"})});}
  const best=bestStreak(), pend=pendingTriage(), mins=state.settings.goal==="min";
  // Progression du jour : cartes terminées aujourd'hui sur (terminées + restantes de l'objectif).
  const inQ=new Set(qk), t0=dayKey(); let doneCards=0; for(const k in state.cards){const x=state.cards[k]; if(x&&x.st>0&&x.lvDay===t0&&BYKEY[k]&&!inQ.has(k))doneCards++;}
  const planN=doneCards+total, pct=planN?Math.round(doneCards/planN*100):100;
  const big=total?(mins?`${est}<small>Min.</small>`:`${total}<small>${total>1?"Karten":"Karte"}</small>`):`✓<small>${doneToday?"erledigt":"nichts fällig"}</small>`;
  const nseen=newsSeen(), nOpen=Object.keys(nseen.open).length;
  view.innerHTML=`
  <section class="hero">
    <div class="herotop"><div class="kicker">${fmtDate(now,{weekday:"long",day:"numeric",month:"long"})}${st?` · 🔥 ${st}`:""}</div><button class="iconbtn gear" id="gear" aria-label="Einstellungen" title="Einstellungen">${ICON_GEAR}</button></div>
    <div class="big num">${big}</div>
    <div class="streak">${total?`${mins?plural(total,"Karte","Karten")+" · ":""}${nw} neu · ${due} Wiederholungen${mins?"":` · ~${est} Min.`}`:q.extra?`Tagesziel erreicht. ${plural(q.extra,"weitere Wiederholung ist","weitere Wiederholungen sind")} fällig.`:(tomorrowN?`Alles erledigt. Morgen: ${tomorrowN}.`:"Alles erledigt.")}${total&&q.extra?` <span class="muted">+${q.extra} danach</span>`:""}</div>
    ${total||!q.extra?`<button class="btn go" id="go" ${total?"":"disabled"}>${doneToday&&total?"Weiter":total?"Los geht’s":"Nichts zu tun"}</button>`:`<button class="btn go ghost" id="more">Noch ${Math.min(q.extra,Math.max(10,dayPlan(0,0).total||30))} wiederholen</button>`}
    <div class="dayprog" aria-label="Heute ${doneCards} von ${planN} Karten"><span class="meter"><i style="width:${pct}%"></i></span><span class="num">${doneCards}/${planN}</span></div>
  </section>
  <div class="week" aria-label="Serie: ${plural(st,"Tag","Tage")}, Rekord ${best}">${week.map(w=>`<span class="${w.on?"on":""}${w.today?" today":""}" title="${w.label}"><i>${w.on?"✓":""}</i>${w.l}</span>`).join("")}</div>
  <p class="weeknote muted">${doneToday?"Serie für heute gesichert.":st?`Eine Karte heute hält deine Serie von ${st}.`:"Eine Karte heute startet deine Serie."} Rekord: ${best}.</p>
  ${(()=>{const P=progressStats(),r=P.r7.v>=10?P.r7:P.r30;return `<button class="pressline" id="fort"><span><b>Fortschritt</b> ${P.tot.sicher} sicher${r.v>=10?` · ${r.pct}\u00a0% richtig`:` · ${P.tot.lernen} im Lernen`}</span><span class="muted">→</span></button>`;})()}
  <button class="pressline" id="presse"><span><b>Presse</b> tagesschau in 100 Sekunden · Politik</span><span class="muted">${nOpen?`${nOpen}/4 ✓`:"→"}</span></button>
  ${(()=>{const n=hardKeys().length;return n?`<p class="hardlink"><button class="linkbtn" id="hard">${plural(n,"schwieriges Wort","schwierige Wörter")} üben →</button> <span class="muted">ändert keine Termine</span></p>`:"";})()}
  ${pend?`<p class="hardlink"><button class="linkbtn" id="tri">Zweig, Kapitel ${bk(pend.ch)}: ${plural(pend.n,"Wort","Wörter")} sortieren →</button></p>`:""}`;
  $("#go")?.addEventListener("click",()=>startSession());
  $("#gear").onclick=()=>setTab("einst");
  $("#presse").onclick=()=>renderNews();
  $("#fort").onclick=()=>setTab("fort");
  $("#hard")?.addEventListener("click",startPractice);
  $("#more")?.addEventListener("click",()=>startSession(extraQueue()));
  $("#tri")?.addEventListener("click",()=>openTriage(pend.ch));
}
function tomorrowCount(){const end=dayEnd();let n=0;for(const c of CARDS){const s=state.cards[c.key];if(!s||s.st<=0||!state.settings.enabled[c.deck])continue;if(s.due>end&&s.due<=end+DAY)n++;}return n;}
const ICON_GEAR='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 0 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 0 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 0 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 0 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>';

