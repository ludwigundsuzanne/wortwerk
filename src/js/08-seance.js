/* ---------- Session de révision ---------- */
let session=null;
const HARD=4; // oublis à partir desquels un mot entre dans « Schwierige Wörter »
function hardKeys(){return Object.keys(state.cards).filter(k=>BYKEY[k]&&state.settings.enabled[BYKEY[k].deck]&&state.cards[k].st>0&&(state.cards[k].lapses||0)>=HARD).sort((a,b)=>(state.cards[b].lapses||0)-(state.cards[a].lapses||0)).slice(0,20);}
function startPractice(){const k=hardKeys(); if(!k.length){toast("Keine schwierigen Wörter");return;} startSession({main:k,learn:[],label:"Schwierige Wörter",practice:true});}
// Entraînement : chaque mot refait Wählen → Umdrehen → Schreiben jusqu'à une réponse juste ; ni date ni compteur SM-2 ne change.
function practiceGrade(g){
  const key=session.cur, c=BYKEY[key], st=session.pst[key]||0, L=lastStage(c), now=Date.now();
  const ok=st===1?g>=2:g>=3; logDay(dayKey(now),"ms",Math.min(60000,Math.max(0,now-(session.t0||now)))); session.tally[g]++;
  if(!ok){session.pst[key]=0; session.main.splice(Math.min(3,session.main.length),0,key);}
  else if(st<L){session.pst[key]=st+1; session.main.splice(Math.min(2,session.main.length),0,key);}
  else session.done++;
  markDirty("logd-"+DEV); nextCard();
}
function startSession(custom){const q=custom&&custom.main?custom:buildQueue();if(!q.main.length&&!q.learn.length){toast("Gerade nichts zu wiederholen");return;}session={start:Date.now(),practice:!!(custom&&custom.practice),pst:{},main:q.main,learn:q.learn,label:q.label||"",done:0,total:q.main.length+q.learn.length,shown:false,cur:null,hist:[],tally:{1:0,2:0,3:0,4:0}};document.body.classList.add("insession");nextCard();window.scrollTo(0,0);}
// Séance d'un seul deck : ses révisions du jour, puis ses mots nouveaux (ceux du jour, sinon 10 de plus).
function deckQueue(id){
  const end=dayEnd(), per=todayStats()[id], rev=[], learn=[];
  for(const c of CARDS){if(c.deck!==id)continue;const s=state.cards[c.key];if(s&&s.st>0&&s.due<=end)(s.st===2?rev:learn).push(c.key);}
  rev.sort((a,b)=>state.cards[a].due-state.cards[b].due);
  const n=per.newLeft||((rev.length+learn.length)?0:10);
  const fresh=newOrder(CARDS.filter(c=>c.deck===id&&canIntroduce(c))).slice(0,n).map(c=>c.key);
  return {main:[...rev,...fresh],learn,label:META[id].label};
}
// Revenir sur un chapitre de Zweig : toutes ses cartes, révisions d'abord, puis les mots déjà vus, puis les nouveaux (les plus fréquents d'abord).
function chapterQueue(ch){
  const cards=CARDS.filter(c=>c.deck==="zweig"&&c.c===ch&&!c.prod&&!(state.cards[c.key]&&state.cards[c.key].st===-1));
  const now=Date.now(), rank=c=>{const s=state.cards[c.key];return !s?2:s.due<=now?0:1;};
  cards.sort((a,b)=>rank(a)-rank(b)||(b.n||0)-(a.n||0));
  return {main:cards.map(c=>c.key),learn:[],label:`Zweig, Kapitel ${bk(ch)}`};
}
function clearWait(){if(session){clearTimeout(session.waitT);clearInterval(session.waitI);session.waiting=false;}}
function renderWait(){
  const due=state.cards[session.learn[0]].due, left=()=>Math.max(0,due-Date.now());
  const fmt=ms=>ms<60000?`${Math.ceil(ms/1000)} s`:`${Math.ceil(ms/60000)} Min.`;
  session.waiting=true; session.q=null;
  view.innerHTML=`<section class="panel done"><div class="big">Kurze Pause</div>
    <p class="muted" role="status">Nächste Karte in <b id="wleft">${fmt(left())}</b> · noch ${plural(session.learn.length,"Karte","Karten")} heute</p>
    <p class="note">Der Abstand gehört zum Lernen: so prüfst du, ob das Wort hängen bleibt.</p>
    <div class="row" style="justify-content:center"><button class="btn ghost" id="wnow">Jetzt weiter</button><button class="btn ghost" id="wquit">Beenden</button></div></section>`;
  session.waitI=setInterval(()=>{const el=$("#wleft"); if(el) el.textContent=fmt(left());},1000);
  session.waitT=setTimeout(()=>{clearWait();nextCard();},left()+250);
  $("#wnow").onclick=()=>{clearWait();session.ahead=true;nextCard();};
  $("#wquit").onclick=()=>{clearWait();finishSession();};
}
function nextCard(){
  clearWait();
  const now=Date.now();
  session.learn.sort((a,b)=>state.cards[a].due-state.cards[b].due);
  let key=null;
  const li=session.learn.findIndex(k=>state.cards[k].due<=now);
  if(li>=0) key=session.learn.splice(li,1)[0];
  else if(session.main.length) key=session.main.shift();
  else if(session.learn.length){ // lot 1 : plus de carte avant son délai ; on attend, ou on choisit « Jetzt »
    if(state.cards[session.learn[0]].due>now&&!session.ahead){renderWait();return;}
    key=session.learn.shift();
  }
  session.ahead=false;
  if(!key){finishSession();return;}
  session.cur=key; session.shown=false; session.q=null; session.t0=Date.now(); renderReview();
}
// Repère le mot de la carte dans sa phrase d'exemple, malgré la flexion, l'umlaut et les particules séparables.
const SKIPW=new Set(["der","die","das","den","dem","des","ein","eine","einen","sich","jdm","jdn","jds","etw","etwas","jemand","jemanden","jemandem","auf","aus","bei","mit","nach","von","zum","zur","für","über","unter","vor","und","oder","sein","haben","werden","ist","nicht","wie","was","pl","fam","milit"]);
const PREF=["zurück","hervor","zurecht","inne","heraus","herum","vorbei","weg","fest","los","auf","aus","ab","an","bei","ein","mit","nach","vor","zu","her","hin","um","dar"];
function targets(word){
  word=String(word);
  const verb=/^[a-zäöüß]+(n|en)\b/.test(word);
  const w0=word.replace(/\(([^)]*)\)/g,(m,x)=>(verb&&/^[a-zäöüß]/.test(x))||/^[A-ZÄÖÜ]{2,}$/.test(x)?" "+x+" ":" ");
  const toks0=w0.replace(/,\s*(¨?-\p{L}*|-)(?=\s|;|$)/gu," ").split(/[\s;\/,!?.…«»"„“]+/).map(t=>t.replace(/[^\p{L}-]/gu,"")).filter(t=>t.length>=3&&!SKIPW.has(t.toLowerCase()));
  const toks=[];
  for(const t of toks0){toks.push(t); if(/^[a-zäöüß]+$/.test(t)&&/(en|ern|eln)$/.test(t)) for(const p of PREF) if(t.startsWith(p)&&t.length-p.length>=4){toks.push(t.slice(p.length));toks.push("#"+p);break;}}
  return [...new Set(toks)];
}
const umlRe=s=>s.replace(/[aäAÄ]/g,"[aä]").replace(/[oöOÖ]/g,"[oö]").replace(/[uüUÜ]/g,"[uü]").replace(/ss|ß/g,"(?:ss|ß)");
function wordRe(word){
  const parts=targets(word).map(t=>{
    if(t[0]==="#") return "(?<!\\p{L})"+t.slice(1)+"(?=[.,!?;:»«“”]|\\s*$)";
    const st=t.replace(/(ieren|eln|ern|en|n|e)$/,"");
    const stem=st.length>=4?st.slice(0,Math.max(4,Math.min(st.length,8))):st.length>=3?st:t;
    return (stem.length<4?"(?<!\\p{L})":"\\p{L}*")+umlRe(stem.replace(/[.*+?^${}()|[\]\\]/g,"\\$&"))+"\\p{L}*";
  });
  return parts.length?new RegExp("("+parts.join("|")+")","giu"):null;
}
function highlight(ex,word){if(!ex)return "";const safe=esc(ex),re=wordRe(word);return re?safe.replace(re,"<b>$1</b>"):safe;}
// Masque le mot cible ; renvoie "" si le mot n'a pas été repéré (sinon l'exemple trahirait la réponse).
function maskEx(ex,word){const h=highlight(ex,word);return h.includes("<b>")?h.replace(/<b>.*?<\/b>/g,"<b>…</b>").replace(/(<b>…<\/b>)(\s*<b>…<\/b>)+/g,"$1"):"";}
const ICON_TRASH='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/></svg>';
/* Niveaux d'apprentissage, façon Quizlet : 1 découvrir (carte à retourner), 2 reconnaître (QCM), 3 écrire le mot. */
const LEVELS=["","Wählen","Umdrehen","Schreiben"];
function stageOf(c,s){return session&&session.practice?Math.min(lastStage(c),session.pst[c.key]||0)+1:stageIdx(c,s)+1;}
const shown=x=>String(x).trim();
// v12 : propositions de la même nature que la réponse (nom du même genre, verbe, autre), sinon la forme trahit la réponse
// dans la phrase à trou ; de longueur proche quand c'est possible.
function wordKind(d){d=String(d).trim();const m=d.match(/^(der|die|das)\s/);if(m)return "n-"+m[1];const w=d.split(/[;\/]/)[0].replace(/\(.*?\)/g," ").replace(/\b(sich|jdm|jdn|jds|etw)\.?\s+/g," ").trim().split(/\s+/).pop()||"";return /^[a-zäöüß]+(e?n|ern|eln)$/.test(w)&&w.length>3?"v":/^[A-ZÄÖÜ]/.test(w)?"N":"a";}
function qcmOptions(c){
  const right=c.d, kind=wordKind(c.d), core=coreOf(c.d), len=core.length;
  const ok=x=>!x.prod&&x.key!==c.key&&x.d!==right&&coreOf(x.d)!==core;
  let pool=CARDS.filter(x=>x.deck===c.deck&&ok(x)&&wordKind(x.d)===kind);
  if(pool.length<3) pool=CARDS.filter(x=>ok(x)&&wordKind(x.d)===kind);
  if(pool.length<3) pool=CARDS.filter(ok);
  // tirage pondéré : les longueurs proches d'abord (parmi 12 candidats tirés au hasard)
  const cand=[]; for(let i=0;i<40&&cand.length<12;i++){const x=pool[Math.floor(Math.random()*pool.length)];if(x&&!cand.includes(x))cand.push(x);}
  cand.sort((a,b)=>Math.abs(coreOf(a.d).length-len)-Math.abs(coreOf(b.d).length-len));
  const picks=[]; for(const x of cand){if(picks.length>=3)break;if(!picks.includes(x.d))picks.push(x.d);}
  const opts=[right,...picks].sort(()=>Math.random()-.5);
  return {opts,right:opts.indexOf(right)};
}
// Réponse écrite : formes acceptées = chaque variante (séparée par ; ou /), sans parenthèses, marques de pluriel ni jdm/jdn/etw./sich.
const ARTS=/^(der|die|das)\s+/i;
function coreOf(x){return String(x).toLowerCase().replace(/\(.*?\)/g," ").replace(/,\s*¨?-\p{L}*/gu," ").replace(/\b(jdm|jdn|jds|etw\.?|sich|jemandem|jemanden)\b/g," ").replace(/[^\p{L}\s-]/gu," ").replace(ARTS," ").replace(/\s+/g," ").trim();}
const deUml=x=>x.replace(/ä/g,"a").replace(/ö/g,"o").replace(/ü/g,"u").replace(/ß/g,"ss").replace(/ae/g,"a").replace(/oe/g,"o").replace(/ue/g,"u");
function lev(a,b){const m=a.length,n=b.length,d=[];for(let i=0;i<=m;i++){d[i]=[i];for(let j=1;j<=n;j++)d[i][j]=i?0:j;}
  for(let i=1;i<=m;i++)for(let j=1;j<=n;j++){d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+(a[i-1]===b[j-1]?0:1));if(i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1])d[i][j]=Math.min(d[i][j],d[i-2][j-2]+1);}
  return d[m][n];} // distance d'édition, inversion de deux lettres comptée comme une faute
function checkAnswer(input,c){
  const raw=String(input).trim(); if(!raw)return {v:"ko"};
  const alts=String(c.d).split(/;|\//).map(a=>a.trim()).filter(Boolean);
  const u=coreOf(raw), uArt=(raw.match(ARTS)||[])[1];
  let best={v:"ko"};
  for(const a of alts){
    const k=coreOf(a), art=(a.match(ARTS)||[])[1]; if(!k)continue;
    if(u===k){
      if(art&&uArt&&uArt.toLowerCase()!==art.toLowerCase()) return {v:"mid",k:"art",note:`Richtiges Wort, aber es heißt „${art}“. Zählt als „Schwer“.`};
      return {v:"ok",note:art&&!uArt?`Vergiss den Artikel nicht: ${art}.`:""};
    }
    if(deUml(u)===deUml(k)) best={v:"mid",k:"uml",note:"Achtung, Umlaute."};
    else if(best.v==="ko"&&lev(u,k)<=Math.max(1,Math.floor(k.length/6))) best={v:"mid",k:"typo",note:"Fast: ein Tippfehler."};
  }
  return best;
}
// Étape « écrire » : en allemand, sans traduire depuis le français. Phrase allemande à trou + première lettre.
function writeHint(c){
  const a=String(c.d).split(/;|\//)[0].replace(/\(.*?\)/g,"").replace(/,.*$/,"").trim();
  const m=a.match(/^(der|die|das)\s+(.+)$/i), w=(m?m[2]:a).replace(/^(sich|jdm\.?|jdn\.?|etw\.?)\s+/,"");
  return {first:w.charAt(0), noun:!!m, n:w.length};
}
function renderReview(){
  const c=BYKEY[session.cur]; if(!c){nextCard();return;}
  const s=state.cards[c.key]; const isNew=!s||!(s.st>0); const now=Date.now();
  const lv=stageOf(c,s);
  if(!session.q) session.q={lv, ...(lv===1?qcmOptions(c):{})};
  const Q=session.q;
  const src=c.deck==="zweig"?`<span class="src">Zweig, Kapitel ${bk(c.c)}</span>`:c.src&&c.src.title?`<span class="src">${esc(c.src.title)}</span>`:"";
  const fr=Q.lv!==3, sh=session.shown;
  const masked=fr&&c.e?maskEx(c.e,c.d):"";
  const writing=Q.lv===3&&!sh, H=writing?writeHint(c):null;
  const cloze=writing&&c.e?maskEx(c.e,c.d).replace("<b>…</b>",`<b>${esc(H.first)}…</b>`):"";
  const front=writing
    ? `<div class="wtask">Ergänze das Wort im Satz (Grundform)</div><div class="ex" lang="de">${cloze}${src}</div><p class="hint">Anfangsbuchstabe <b>${esc(H.first)}</b> · ${H.n} Buchstaben${H.noun?" · Nomen: Artikel nicht vergessen":""}</p>`
    : fr
    ? `<div class="word fr">${esc(c.f)}</div>${!sh&&masked?`<div class="ex" lang="de">${masked}${src}</div>`:""}`
    : `<div class="word" lang="de">${esc(c.d)}</div>${c.e?`<div class="ex" lang="de">${highlight(c.e,c.d)}${src}</div>`:""}`;
  const back=fr?`<div class="word" lang="de">${esc(c.d)}</div>${c.e?`<div class="ex" lang="de">${highlight(c.e,c.d)}${src}</div>`:""}`:`<div class="fr">${esc(c.f)}</div>`;
  const prev=session.practice?["","","",""]:[1,2,3,4].map(g=>fmtIvl(schedule(s,g,now,c).due-now));
  const left=session.main.length+session.learn.length+1;
  const pct=Math.round((1-left/Math.max(left,session.total))*100);
  const canSpeak=sh;
  const dots=[1,2,3].map(i=>`<i class="${i<=Q.lv?"on":""}"></i>`).join("");
  let below="";
  if(Q.lv===2){
    const toWrite=lastStage(c)>1; // Schreiben suit : un seul bouton pour y passer
    const sub=g=>toWrite?(g===1?"noch einmal":"weiter"):prev[g-1];
    const gs=toWrite?[[1,"Nochmal"],[3,"Schreiben"]]:[[1,"Nochmal"],[3,"Gewusst"],[4,"Leicht"]];
    below=sh?`<div class="grades ${toWrite?"two":"three"}">${gs.map(([g,l])=>`<button class="g${g}" data-g="${g}" aria-label="${l}, ${sub(g)}">${l}<small>${sub(g)}</small></button>`).join("")}</div>`
      :`<button class="btn reveal" id="show">Umdrehen</button>`;
  }else if(Q.lv===1){
    below=`<div class="opts">${Q.opts.map((o,i)=>`<button class="opt${sh?(i===Q.right?" right":i===Q.pick?" wrong":""):""}" data-o="${i}" ${sh?"disabled":""} lang="${fr?"de":"fr"}"><span class="k">${i+1}</span>${esc(o)}</button>`).join("")}</div>
      ${sh?`<button class="btn reveal" id="next" data-g="${Q.g}">Weiter</button>`:""}`;
  }else{
    const V={ok:["ok","Richtig!"],mid:["mid","Fast"],ko:["ko","Nicht ganz"]}[Q.res&&Q.res.v||"ko"];
    below=sh?`<p class="verdict ${V[0]}" role="status">${V[1]}${Q.typed?` · du hast „${esc(Q.typed)}“ geschrieben`:""}${Q.res&&Q.res.note?`<span>${esc(Q.res.note)}</span>`:""}${Q.g<2&&prev[0]?`<span>Wieder in ${prev[0]}</span>`:""}</p>
      ${Q.g<2?`<div class="twobtn"><button class="btn" id="next" data-g="1">Weiter</button><button class="btn ghost" id="overrule">Ich hatte recht</button></div>`
        :`<div class="grades three">${[[2,"Schwer"],[3,"Gut"],[4,"Leicht"]].map(([g,l])=>`<button class="g${g}" data-g="${g}" ${g===Q.g?'id="next"':""} aria-label="${l}${prev[g-1]?`, wieder in ${prev[g-1]}`:""}">${l}<small>${prev[g-1]}</small></button>`).join("")}</div>`}`
      :`<form class="write" id="wf"><input id="wi" lang="de" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="${writeHint(c).noun?"Mit Artikel schreiben":"Das deutsche Wort"}" aria-label="Das deutsche Wort"><div class="twobtn"><button class="btn" type="submit">Prüfen</button><button class="btn ghost" type="button" id="dunno">Weiß ich nicht</button></div></form>`;
  }
  view.innerHTML=`<section class="review">
    <div class="rbar"><button class="linkbtn" id="quit">← Beenden</button><span class="num">${session.label?esc(session.label)+" · ":""}${left}</span></div>
    <div class="progress" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100" aria-label="Fortschritt der Sitzung"><i style="width:${pct}%"></i></div>
    <article class="card lv${Q.lv}${sh||Q.lv!==2?" flipped":""}" id="fcard" style="--c:var(--${c.deck})" aria-live="polite" ${!sh&&Q.lv===2?'role="button" tabindex="0" aria-label="Karte umdrehen"':""}>
      <div class="tag">${META[c.deck].label}<span class="level" title="Stufe ${Q.lv}: ${LEVELS[Q.lv]}" aria-label="Stufe ${Q.lv} von 3, ${LEVELS[Q.lv]}">${dots}</span>${s&&(s.lapses||0)>=LEECH?'<span class="pill warn">schwierig</span>':""}</div>
      <div class="tools">${canSpeak?`<button class="iconbtn" id="speak" aria-label="Auf Deutsch anhören" title="Anhören (S)">${ICON_SPEAK}</button>`:""}</div>
      ${front}
      ${sh?`<div class="answer">${back}</div>`:""}
    </article>
    ${below}
    <div class="subacts"><button class="linkbtn known" id="known" aria-label="Zu leicht: Karte entfernen (gedrückt halten oder zweimal tippen)">${ICON_TRASH}<span>Zu leicht</span></button><button class="linkbtn" id="undo" ${session.hist.length?"":"hidden"}>Rückgängig</button></div>
  </section>`;
  $("#quit").onclick=finishSession;
  $("#speak")?.addEventListener("click",e=>{e.stopPropagation();speak(c);});
  $("#show")?.addEventListener("click",reveal);
  view.querySelectorAll("[data-g]").forEach(b=>b.onclick=()=>grade(+b.dataset.g));
  $("#overrule")?.addEventListener("click",overrule);
  view.querySelectorAll("[data-o]").forEach(b=>b.onclick=()=>pickOpt(+b.dataset.o));
  armKnown($("#known"));
  $("#undo").onclick=undo;
  $("#wf")?.addEventListener("submit",ev=>{ev.preventDefault();submitWrite($("#wi").value);});
  $("#dunno")?.addEventListener("click",()=>submitWrite(""));
  if(Q.lv===3&&!sh) $("#wi").focus({preventScroll:true});
  if(sh&&Q.lv!==2) $("#next")?.focus({preventScroll:true});
  const card=$("#fcard");
  if(Q.lv===2){ if(!sh){card.onclick=reveal;card.onkeydown=e=>{if(e.key==="Enter"){e.preventDefault();e.stopPropagation();reveal();}};} else swipeable(card); }
}
function pickOpt(i){const Q=session.q;if(session.shown||!Q||Q.lv!==1)return;Q.pick=i;Q.g=i===Q.right?3:1;session.shown=true;renderReview();}
function submitWrite(v){const Q=session.q;if(session.shown||!Q)return;Q.typed=String(v).trim();Q.res=checkAnswer(v,BYKEY[session.cur]);Q.g=Q.res.v==="ok"?3:Q.res.v==="mid"?(Q.res.k==="art"?2:3):1;session.shown=true;renderReview();}
function overrule(){const Q=session.q;if(!Q)return;Q.res={v:"ok",note:"Als richtig gezählt."};Q.g=3;renderReview();}
// Glisser la carte retournée : à droite = Su, à gauche = À revoir.
function swipeable(el){
  let x0=null,y0=0,dx=0;
  el.addEventListener("pointerdown",e=>{if(e.target.closest("button"))return;x0=e.clientX;y0=e.clientY;dx=0;});
  el.addEventListener("pointermove",e=>{if(x0==null)return;dx=e.clientX-x0;if(Math.abs(e.clientY-y0)>Math.abs(dx))return;el.style.transform=`translateX(${dx*.6}px) rotate(${dx/40}deg)`;el.classList.toggle("swipe-r",dx>60);el.classList.toggle("swipe-l",dx<-60);});
  const end=()=>{if(x0==null)return;x0=null;el.style.transform="";el.classList.remove("swipe-r","swipe-l");if(dx>90)grade(3);else if(dx<-90)grade(1);dx=0;};
  el.addEventListener("pointerup",end);el.addEventListener("pointercancel",()=>{x0=null;el.style.transform="";el.classList.remove("swipe-r","swipe-l");});
}
function reveal(){if(session.q&&session.q.lv!==2)return;session.shown=true;renderReview();$(".grades .g3")?.focus({preventScroll:true});}
function speak(c){
  if(!c||(session&&!session.shown))return; // pas d'audio qui donnerait la réponse
  const text=c.d.replace(/\(.*?\)|;.*$|,\s*-.*$/g,"")+(session&&session.shown&&c.e?". "+c.e:"");
  const local=()=>{try{const u=new SpeechSynthesisUtterance(text);u.lang="de-DE";u.rate=.95;speechSynthesis.cancel();speechSynthesis.speak(u);}catch(e){toast("Sprachausgabe hier nicht verfügbar");}};
  // Voix de Claude si la page y a droit, sinon celle de l'appareil.
  local();
}
function logAnswer(day,t,key,stage,g,ms){
  (state.rl[day]=state.rl[day]||[]).push([Math.round(t/1000),key,stage,g,Math.round(ms/100)/10]);
  const old=dayKey(Date.now()-14*DAY); for(const k of Object.keys(state.rl)) if(k<old) delete state.rl[k];
  sync.dirty.add(`rl-${DEV}-${day}`);
}
function logDay(k,field,delta=1){const m=state.logMine[k]=state.logMine[k]||{r:0,n:0}; m[field]=Math.max(0,(m[field]||0)+delta); m.u=Math.max(Date.now(),(m.u||0)+1); combineLog(); sync.dirty.add("logd-"+DEV);}
function grade(g){
  if(session.practice) return practiceGrade(g);
  const key=session.cur, prev=state.cards[key], now=Date.now(), day=dayKey(now);
  const card=BYKEY[key], wrote=stageIdx(card,prev,now)===lastStage(card);
  const next=schedule(prev,g,now,card), fields=[];
  if(!prev||!(prev.st>0)){next.firstDay=day;fields.push("n");}
  else{fields.push("r"); if(prev.st===2&&wrote){fields.push("v"); if(g===1)fields.push("a");}} // v12 : Schwer est une réussite (comme Anki), seul Nochmal compte comme oubli
  fields.forEach(f=>logDay(day,f));
  const ms=Math.min(60000,Math.max(0,now-(session.t0||now))); logDay(day,"ms",ms); // temps réel passé, plafonné à 1 min par carte
  if(state.prio[key]) delete state.prio[key];
  state.cards[key]=next;
  const learning=next.due<=dayEnd(); // encore une étape aujourd'hui
  session.hist.push({key,prev,counted:!learning,day,fields,g,ms});
  logAnswer(day,now,key,stageIdx(card,prev,now)+1,g,ms);
  session.tally[g]++;
  if(learning) session.learn.push(key);
  else session.done++;
  markDirty(deckOfKey(key),"meta","logd-"+DEV);
  nextCard();
}
// Lot 3 : retirer une carte demande un appui long ou un deuxième appui (plus de retrait par erreur à côté du haut-parleur).
function armKnown(b){
  let t=null, armed=false;
  const fire=()=>{clearTimeout(t);t=null;markKnown();};
  b.addEventListener("pointerdown",()=>{clearTimeout(t);t=setTimeout(()=>{t=null;armed=false;fire();},550);});
  ["pointerup","pointerleave","pointercancel"].forEach(ev=>b.addEventListener(ev,()=>{if(t){clearTimeout(t);t=null;}}));
  b.addEventListener("contextmenu",e=>e.preventDefault());
  b.addEventListener("click",e=>{e.stopPropagation(); if(!b.isConnected)return; if(armed){armed=false;markKnown();return;} armed=true;b.classList.add("armed");b.querySelector("span").textContent="Nochmal tippen zum Entfernen";setTimeout(()=>{if(b.isConnected){armed=false;b.classList.remove("armed");b.querySelector("span").textContent="Zu leicht";}},3000);});
}
function markKnown(){
  const key=session.cur; session.hist.push({key,prev:state.cards[key],counted:true,fields:[]});
  state.cards[key]={st:-1,last:Date.now()}; session.done++;
  markDirty(deckOfKey(key)); toast("Karte entfernt. Unter Decks kannst du sie zurückholen."); nextCard();
}
function undo(){
  const h=session.hist.pop(); if(!h)return;
  // v12 : la version annulée a peut-être déjà été synchronisée ; sans date plus récente, la synchro la rétablissait.
  const t=Date.now(); if(h.prev) state.cards[h.key]={...h.prev,last:Math.max(t,(h.prev.last||0)+1)}; else {delete state.cards[h.key]; sync.forget.set(h.key,t);}
  (h.fields||[]).forEach(f=>logDay(h.day,f,-1)); if(h.ms) logDay(h.day,"ms",-h.ms);
  {const e=state.rl[h.day]; if(e){for(let i=e.length-1;i>=0;i--) if(e[i][1]===h.key){e.splice(i,1);break;} sync.dirty.add(`rl-${DEV}-${h.day}`);}}
  if(h.g) session.tally[h.g]=Math.max(0,session.tally[h.g]-1);
  session.learn=session.learn.filter(k=>k!==h.key);
  if(session.cur&&session.cur!==h.key) session.main.unshift(session.cur);
  if(h.counted) session.done=Math.max(0,session.done-1);
  clearWait(); session.cur=h.key; session.shown=false; markDirty(deckOfKey(h.key),"meta","logd-"+DEV); renderReview();
}
function finishSession(){
  clearWait();
  const n=session?session.done:0, t=session?session.tally:{1:0,2:0,3:0,4:0}, t0start=session&&session.start; session=null; document.body.classList.remove("insession");
  const left=buildQueue(); const rest=left.main.length+left.learn.length, st=streak();
  const ok=t[2]+t[3]+t[4], graded=ok+t[1], mins=Math.max(0,Math.round((Date.now()-(t0start||Date.now()))/60000)), tom=tomorrowCount();
  view.innerHTML=`<section class="panel done"><div class="big">${rest?"Pause":"Für heute geschafft"}</div>
    ${st?`<div class="flame"><span class="num">${st}</span><small>${st>1?"Tage in Folge":"Tag in Folge"}</small></div>`:""}
    <dl class="endstats"><div><dt>Karten</dt><dd class="num">${n}</dd></div><div><dt>Dauer</dt><dd class="num">${mins<1?"<1":mins} Min.</dd></div>${graded?`<div><dt>Richtig</dt><dd class="num">${Math.round(ok/graded*100)} %</dd></div>`:""}<div><dt>Morgen</dt><dd class="num">${plural(tom,"Karte","Karten")}</dd></div></dl>
    ${rest?`<p class="muted">Noch ${rest} offen.</p>`:""}
    <div class="row" style="justify-content:center">${rest?`<button class="btn" id="again">Weiter</button>`:left.extra?`<button class="btn ghost" id="more">Noch ${Math.min(left.extra,Math.max(10,dayPlan(0,0).total||30))} fällige wiederholen</button>`:""}<button class="btn ${rest||left.extra?"ghost":""}" id="home">Fertig</button></div></section>`;
  $("#again")?.addEventListener("click",()=>startSession()); $("#more")?.addEventListener("click",()=>startSession(extraQueue())); $("#home").onclick=()=>setTab("heute");
  flush();
}
document.addEventListener("keydown",e=>{
  if(!session||e.target.matches("input,textarea,select"))return;
  if(session.waiting){ if(e.key==="Enter"&&!e.target.matches("button")){e.preventDefault();clearWait();session.ahead=true;nextCard();} return; }
  if(e.key==="z"&&(e.ctrlKey||e.metaKey)){e.preventDefault();undo();return;}
  if(e.ctrlKey||e.metaKey||e.altKey)return;
  if(e.key===" "||e.key==="Enter"){
    if(e.target.matches("button")&&e.key==="Enter")return; // Entrée sur un bouton : son action propre
    e.preventDefault(); const Q=session.q||{lv:2};
    if(Q.lv!==2){ if(session.shown) grade(Q.g); return; }
    if(!session.shown)reveal(); else if(e.key===" ")grade(3);
  }
  else if(session.q&&session.q.lv===1&&!session.shown&&["1","2","3","4"].includes(e.key)) pickOpt(+e.key-1);
  else if(session.shown&&["1","2","3","4"].includes(e.key)){ // v12 : après Wählen ou une faute écrite, les chiffres ne changent pas le résultat
    const Q=session.q||{lv:2};
    if(Q.lv===2) grade(+e.key); else if(Q.lv===3&&Q.g>=2&&e.key!=="1") grade(+e.key);
  }
  else if(e.key==="s"||e.key==="S") speak(BYKEY[session.cur]);
});

let glossChap=null, glossQuery="", glossAll=null, lesenPane="buch";