/* ---------- Actu : la vidéo et trois articles de politique allemande du jour ---------- */
function newsSeen(){try{const o=JSON.parse(localStorage.getItem(NEWS_LS)||"{}");return o.day===dayKey()?o:{day:dayKey(),open:{}};}catch(e){return {day:dayKey(),open:{}};}}
function newsMark(k){const o=newsSeen();if(k)o.open[k]=1;try{localStorage.setItem(NEWS_LS,JSON.stringify(o));}catch(e){}}
function renderNews(){ lesenPane="presse"; setTab("lesen"); }
function newsPane(){
  newsMark(null);
  const o=newsSeen(), q0=buildQueue(), total=q0.main.length+q0.learn.length; // lot 1 : même total que Heute (plafond du jour compris)
  const ICON_PLAY='<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l13-7.5z"/></svg>';
  const done=k=>o.open[k]?'<span class="seen" aria-label="gelesen">✓</span>':'<span aria-hidden="true">↗</span>';
  return `
  <a class="ts" data-k="video" href="${VIDEO.url}" target="_blank" rel="noopener" aria-label="tagesschau in 100 Sekunden ansehen"><span class="tslogo">tagesschau</span><span class="tsline"><span class="play">${ICON_PLAY}</span><span><b>in 100 Sekunden</b><span>${esc(VIDEO.sub)}</span></span>${done("video")}</span></a>
  <h3>Deutsche Politik heute</h3>
  <div class="articles">${POLITIK.map((x,i)=>`<a class="art" data-k="a${i}" href="${x.u}" target="_blank" rel="noopener"><span class="anum num">${i+1}</span><span><b>${x.n}</b><span>${x.s}</span></span>${done("a"+i)}</a>`).join("")}</div>
  <p class="muted small">Jeder Link öffnet das heutige Ressort: Lies den ersten Artikel.</p>
  <button class="btn ghost" id="tocards" ${total?"":"disabled"}>${total?`Meine ${total} Karten für heute →`:"Alle Karten erledigt"}</button>
  <details class="more"><summary class="linkbtn">Weitere Zeitungen</summary><div class="press">${PRESS.map(x=>`<a href="${x.u}" target="_blank" rel="noopener"><b>${x.n}</b><span>${x.s}</span></a>`).join("")}</div></details>`;
}
function bindNews(){
  view.querySelectorAll("[data-k]").forEach(a=>a.addEventListener("click",()=>{newsMark(a.dataset.k);setTimeout(()=>{if(current==="lesen"&&lesenPane==="presse"&&!session)renderLesen();},300);}));
  $("#tocards")?.addEventListener("click",()=>setTab("heute"));
}

