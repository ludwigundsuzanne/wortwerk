/* ---------- Persistance : cache local + stockage synchronisé ---------- */
function lsLoad(){try{const raw=localStorage.getItem(LS_KEY);return raw?JSON.parse(raw):null;}catch(e){return null;}}
function lsSave(){try{localStorage.setItem(LS_KEY,JSON.stringify({settings:state.settings,cards:state.cards,log:state.log,custom:state.custom,deleted:state.deleted,gen:state.gen,texts:state.texts,prio:state.prio}));}catch(e){}}
// Corps des textes : hors de l'état principal (un document par texte, chargé à l'ouverture).
const txKey=id=>"wortwerk.tx."+id;
function txGet(id){try{return localStorage.getItem(txKey(id))||"";}catch(e){return "";}}
function txPut(id,body){try{localStorage.setItem(txKey(id),body);}catch(e){}}
function txDel(id){try{localStorage.removeItem(txKey(id));}catch(e){}}
function unionById(a,b){const m=new Map((a||[]).map(c=>[c.id,c]));for(const c of b||[]){if(!c||typeof c.id!=="string")continue;const cur=m.get(c.id);if(!cur||(c.u||0)>(cur.u||0))m.set(c.id,c);}return [...m.values()];}
const LOG_CORE=["r","n","v","a"], LOG_EXTRA=["c","t","ms"];
function mergeInto(src){
  if(!src||typeof src!=="object")return;
  if(src.settings && (src.settings.updated||0)>=(state.settings.updated||0)) state.settings={...state.settings,...src.settings,newPerDay:{...state.settings.newPerDay,...(src.settings.newPerDay||{})},enabled:{...state.settings.enabled,...(src.settings.enabled||{})},prod:{...(src.settings.prod||state.settings.prod||{})}};
  for(const [k,v] of Object.entries(src.cards||{})){const cur=state.cards[k]; if(!cur||(v.last||0)>(cur.last||0)) state.cards[k]=v;}
  for(const [k,v] of Object.entries(src.log||{})){const cur=state.log[k]||{}; const o={}; for(const f of LOG_CORE) o[f]=Math.max(cur[f]||0,(v&&v[f])||0); for(const f of LOG_EXTRA){const m=Math.max(cur[f]||0,(v&&v[f])||0); if(m)o[f]=m;} state.log[k]=o;}
  for(const [k,v] of Object.entries(src.deleted||{})) state.deleted[k]=Math.max(state.deleted[k]||0,+v||0);
  for(const [k,v] of Object.entries(src.prio||{})) state.prio[k]=Math.max(state.prio[k]||0,+v||0);
  if(Array.isArray(src.custom)) state.custom=unionById(state.custom,src.custom);
  if(src.gen&&typeof src.gen==="object") for(const id of GEN_DECKS) if(Array.isArray(src.gen[id])) state.gen[id]=unionById(state.gen[id],src.gen[id]);
  if(Array.isArray(src.texts)) state.texts=unionById(state.texts,src.texts);
  const alive=c=>!state.deleted[c.id];
  state.custom=state.custom.filter(alive); state.texts=state.texts.filter(alive);
  for(const id of GEN_DECKS) state.gen[id]=state.gen[id].filter(alive);
}
const sync={db:null,uid:null,dirty:new Set(),inflight:new Set(),timer:null,chain:Promise.resolve(),fails:0};
try{(JSON.parse(localStorage.getItem(LS_DIRTY)||"[]")||[]).forEach(n=>sync.dirty.add(n));}catch(e){}
function saveDirty(){try{localStorage.setItem(LS_DIRTY,JSON.stringify([...new Set([...sync.dirty,...sync.inflight])]));}catch(e){}}
function deckOfKey(k){const id=k.split("~")[0];return id.startsWith("perso-")?"perso":id.split("-")[0];}
// Documents synchronisés : meta, un par deck (progression), texts (index des lectures), gen-<deck> (mots générés), tx-<id> (corps d'un texte).
const SYNC_NAMES=["meta",...ORDER,"texts",...GEN_DECKS.map(d=>"gen-"+d)];
const docPath=n=>`data/users/${sync.uid}/p-${n}`;
function docPayload(name){
  if(name==="meta") return {settings:state.settings,log:state.log,custom:state.custom,deleted:state.deleted,prio:state.prio};
  if(name==="texts") return {texts:state.texts};
  if(name.startsWith("gen-")) return {cards:state.gen[name.slice(4)]||[]};
  if(name.startsWith("tx-")) return {id:name.slice(3),body:txGet(name.slice(3))};
  const cards={}; for(const [k,v] of Object.entries(state.cards)) if(deckOfKey(k)===name) cards[k]=v;
  return {cards};
}
function remoteToState(name,d){
  if(name==="meta") return {settings:d.settings,log:d.log,custom:d.custom,deleted:d.deleted,prio:d.prio||{}};
  if(name==="texts") return {texts:d.texts||[]};
  if(name.startsWith("gen-")) return {gen:{[name.slice(4)]:d.cards||[]}};
  if(name.startsWith("tx-")){const id=name.slice(3); if(d.body&&!txGet(id)) txPut(id,String(d.body)); return {};}
  return {cards:d.cards||{}};
}
// Comparaison indépendante de l'ordre des clés (évite des écritures inutiles).
function stable(v){return JSON.stringify(v,(k,x)=>x&&typeof x==="object"&&!Array.isArray(x)?Object.keys(x).sort().reduce((o,kk)=>(o[kk]=x[kk],o),{}):x);}
function markDirty(...names){lsSave(); names.forEach(n=>sync.dirty.add(n)); saveDirty(); if(sync.db) scheduleFlush(1500);}
function scheduleFlush(ms){clearTimeout(sync.timer); sync.timer=setTimeout(flush,ms);}
function flush(){
  if(!sync.db||!sync.dirty.size)return sync.chain;
  const names=[...sync.dirty]; sync.dirty.clear(); names.forEach(n=>sync.inflight.add(n));
  sync.chain=sync.chain.then(async()=>{
    let failed=null;
    for(const n of names){
      try{
        const ref=sync.db.doc(docPath(n));
        if(n.startsWith("tx-")){
          // Corps d'un texte : écrit une fois, supprimé avec le texte.
          const id=n.slice(3);
          if(state.deleted[id]) await ref.delete(); else if(txGet(id)) await ref.set(docPayload(n));
        }else{
          // Lire avant d'écrire : un autre appareil a pu écrire entre-temps ; on fusionne au lieu d'écraser.
          const snap=await ref.get();
          if(snap.exists){mergeInto(remoteToState(n,snap.data()||{})); rebuildIndex(); lsSave();}
          await ref.set(docPayload(n));
        }
      }catch(e){sync.dirty.add(n); failed=e;}
      sync.inflight.delete(n);
    }
    saveDirty();
    if(!failed){sync.fails=0; if(!sync.dirty.size) setSync("ok"); return;}
    const code=failed&&failed.code;
    if(code==="quota_exceeded") return setSync("warn","Stockage plein — exporte une sauvegarde");
    if(code==="invalid_argument"||code==="transform_error") return setSync("warn","Écriture refusée — exporte une sauvegarde");
    if(code==="revoked"||code==="not_granted"||code==="capability_disabled"){sync.db=null; return setSync("local","Synchronisation coupée — gardé sur cet appareil");}
    sync.fails++; setSync("warn","Pas de connexion — gardé sur cet appareil");
    scheduleFlush(Math.min(60000,2000*2**(sync.fails-1)));
  });
  return sync.chain;
}
function setSync(kind,msg){const el=document.getElementById("sync");el.className="sync "+(kind==="ok"?"ok":kind==="warn"?"warn":"");el.textContent=msg||(kind==="ok"?"Synchronisé":kind==="warn"?"Hors ligne":"Sur cet appareil");}
const idle=()=>!document.activeElement||!document.activeElement.matches("input,textarea,select");
async function connect(){
  const use=window.claude&&window.claude.use;
  if(!use){setSync("local","Sur cet appareil uniquement");return;}
  let db=null,user=null,uid=null;
  try{[db,user]=await Promise.all([use("db"),use("user")]); uid=user?await user.id():null;}catch(e){}
  if(!db||!uid){setSync("local","Sur cet appareil uniquement");return;}
  setSync("local","Synchronisation…");
  const timeout=setTimeout(()=>setSync("warn","Synchronisation lente…"),10000);
  try{
    sync.uid=uid;
    const names=SYNC_NAMES;
    const snaps=await Promise.all(names.map(n=>db.doc(docPath(n)).get()));
    clearTimeout(timeout);
    const raw={};
    snaps.forEach((s,i)=>{if(s.exists) raw[names[i]]=s.data()||{};});
    for(const n of names) if(raw[n]) mergeInto(remoteToState(n,raw[n]));
    migrateDefaults(); rebuildIndex(); lsSave();
    // Pousse ce qui diffère du serveur : révisions faites hors ligne ou avant la fin de la connexion.
    const hasLocal=Object.keys(state.cards).length||state.custom.length||Object.keys(state.log).length||state.settings.updated;
    for(const n of names){
      const local=docPayload(n);
      if(raw[n]){ if(stable(remoteToState(n,local))!==stable(remoteToState(n,raw[n]))) sync.dirty.add(n); }
      else if(n==="meta"?hasLocal:n==="texts"?local.texts.length:Object.keys(local.cards).length) sync.dirty.add(n);
    }
    sync.db=db; saveDirty();
    if(sync.dirty.size) flush(); else setSync("ok");
    // Ne pas effacer une saisie en cours, ni une fiche ouverte.
    if(idle()&&!sheetCtx) render();
  }catch(e){clearTimeout(timeout);sync.db=db;setSync("warn","Pas de connexion — gardé sur cet appareil");}
}
window.addEventListener("online",()=>{sync.fails=0;flush();});
// Capacités facultatives de claude.ai : Claude (traduction, génération, photo) et voix.
let AI=null, AI_IMG=null, TTS=null;
function cap(name){try{return window.claude&&window.claude.use?window.claude.use(name).catch(()=>null):Promise.resolve(null);}catch(e){return Promise.resolve(null);}}
async function initCaps(){
  cap("tts").then(t=>{TTS=t;});
  const s=await cap("sample"); if(!s)return;
  AI=s; try{const l=await s.limits();AI_IMG=l&&l.images||null;}catch(e){}
  if(!session&&idle()&&!sheetCtx) render();
}
function aiError(e){const c=e&&e.code;return c==="not_granted"?"Accès à Claude refusé pour cette page":c==="rate_limited"?"Trop de demandes — réessaie dans une minute":c==="invalid_json"?"Réponse illisible — réessaie":"Claude est indisponible pour l'instant";}

