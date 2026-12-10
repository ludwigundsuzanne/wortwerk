/* ---------- Persistance : cache local + stockage synchronisé ---------- */
function lsLoad(){try{const raw=localStorage.getItem(LS_KEY);return raw?JSON.parse(raw):null;}catch(e){return null;}}
function lsSave(){try{localStorage.setItem(LS_KEY,JSON.stringify({settings:state.settings,cards:state.cards,logBase:state.logBase,logMine:state.logMine,logDevs:state.logDevs,devices:state.devices,epoch:state.epoch,rl:state.rl,custom:state.custom,deleted:state.deleted,gen:state.gen,texts:state.texts,prio:state.prio}));}catch(e){}}
// Corps des textes : hors de l'état principal (un document par texte, chargé à l'ouverture).
const txKey=id=>"wortwerk.tx."+id;
function txGet(id){try{return localStorage.getItem(txKey(id))||"";}catch(e){return "";}}
function txPut(id,body){try{localStorage.setItem(txKey(id),body);}catch(e){}}
function txDel(id){try{localStorage.removeItem(txKey(id));}catch(e){}}
function unionById(a,b){const m=new Map((a||[]).map(c=>[c.id,c]));for(const c of b||[]){if(!c||typeof c.id!=="string")continue;const cur=m.get(c.id);if(!cur||(c.u||0)>(cur.u||0))m.set(c.id,c);}return [...m.values()];}
const LOG_CORE=["r","n","v","a"], LOG_EXTRA=["c","t","ms"];
function mergeInto(src){
  if(!src||typeof src!=="object")return;
  if(src.settings) mergeSettings(src.settings);
  for(const [k,v] of Object.entries(src.cards||{})){const cur=state.cards[k]; if(!cur||(v.last||0)>(cur.last||0)) state.cards[k]=v;}
  for(const [k,v] of Object.entries(src.log||{})){const cur=state.logBase[k]||{}; const o={}; for(const f of LOG_CORE) o[f]=Math.max(cur[f]||0,(v&&v[f])||0); for(const f of LOG_EXTRA){const m=Math.max(cur[f]||0,(v&&v[f])||0); if(m)o[f]=m;} state.logBase[k]=o;}
  if(src.logBase) mergeInto({log:src.logBase});
  if(src.logMine) mergeDevLog(state.logMine,src.logMine);
  if(src.logDevs&&typeof src.logDevs==="object") for(const [id,l] of Object.entries(src.logDevs)){ if(id===DEV) mergeDevLog(state.logMine,l); else mergeDevLog(state.logDevs[id]=state.logDevs[id]||{},l); }
  if(src.devices&&typeof src.devices==="object") for(const [id,d] of Object.entries(src.devices)) if(typeof d==="string"&&(!state.devices[id]||d>state.devices[id])) state.devices[id]=d;
  if(+src.epoch>(state.epoch||0)) state.epoch=+src.epoch;
  if(src.rl&&typeof src.rl==="object") for(const [k,e] of Object.entries(src.rl)) if(/^\d{4}-\d\d-\d\d$/.test(k)&&Array.isArray(e)&&(!state.rl[k]||e.length>state.rl[k].length)) state.rl[k]=e.filter(Array.isArray);
  for(const [k,v] of Object.entries(src.deleted||{})) state.deleted[k]=Math.max(state.deleted[k]||0,+v||0);
  for(const [k,v] of Object.entries(src.prio||{})) state.prio[k]=Math.max(state.prio[k]||0,+v||0);
  if(Array.isArray(src.custom)) state.custom=unionById(state.custom,src.custom);
  if(src.gen&&typeof src.gen==="object") for(const id of GEN_DECKS) if(Array.isArray(src.gen[id])) state.gen[id]=unionById(state.gen[id],src.gen[id]);
  if(Array.isArray(src.texts)) state.texts=unionById(state.texts,src.texts);
  const alive=c=>!state.deleted[c.id];
  state.custom=state.custom.filter(alive); state.texts=state.texts.filter(alive);
  for(const id of GEN_DECKS) state.gen[id]=state.gen[id].filter(alive);
  combineLog();
}
// Journal d'un appareil : pour chaque jour, la version la plus récente (champ u) l'emporte ; Rückgängig y est donc conservé.
function mergeDevLog(dst,src){if(!src||typeof src!=="object")return; for(const [k,v] of Object.entries(src)){if(!/^\d{4}-\d\d-\d\d$/.test(k)||!v||typeof v!=="object")continue; const cur=dst[k]; if(!cur||(+v.u||0)>(+cur.u||0)){const o={u:+v.u||0}; for(const f of [...LOG_CORE,...LOG_EXTRA]) if(+v[f]>0) o[f]=+v[f]; dst[k]=o;}}}
function combineLog(){const out={}; const add=l=>{for(const [k,v] of Object.entries(l||{})){const o=out[k]=out[k]||{r:0,n:0,v:0,a:0}; for(const f of [...LOG_CORE,...LOG_EXTRA]) if(+v[f]) o[f]=(o[f]||0)+(+v[f]);}};
  add(state.logBase); add(state.logMine); for(const [id,l] of Object.entries(state.logDevs)) if(id!==DEV) add(l); state.log=out;}
// Réglages : chaque champ (ou sous-champ, ex. enabled.zweig) porte sa date dans settings._t ; le plus récent l'emporte.
const ATOMIC=new Set(["boost"]);
function flatS(st){const o={}; for(const [k,v] of Object.entries(st||{})){if(k==="_t"||k==="updated")continue; if(v&&typeof v==="object"&&!Array.isArray(v)&&!ATOMIC.has(k)) for(const [kk,vv] of Object.entries(v)) o[k+"."+kk]=JSON.stringify(vv); else o[k]=JSON.stringify(v===undefined?null:v);} return o;}
function setFlat(st,k,v){const i=k.indexOf("."); if(i<0){st[k]=v;return;} const a=k.slice(0,i),b=k.slice(i+1); st[a]=st[a]&&typeof st[a]==="object"&&!Array.isArray(st[a])?{...st[a]}:{}; st[a][b]=v;}
let SNAP=null;
function stampSettings(){const f=flatS(state.settings); if(SNAP){const now=Date.now(); let t=null; for(const k of new Set([...Object.keys(f),...Object.keys(SNAP)])) if(f[k]!==SNAP[k]){t=t||(state.settings._t={__base:state.settings.updated||0,...(state.settings._t||{})}); t[k]=now;} if(t) state.settings.updated=Math.max(state.settings.updated||0,now);} SNAP=f;}
function mergeSettings(S){
  if(!S||typeof S!=="object")return; stampSettings(); const L=state.settings;
  if(!S._t&&!L._t){ // deux copies d'avant le lot 1 : la plus récente en bloc, comme avant
    if((S.updated||0)>=(L.updated||0)){ state.settings={...L,...S,newPerDay:{...L.newPerDay,...(S.newPerDay||{})},enabled:{...L.enabled,...(S.enabled||{})},prod:{...(S.prod||L.prod||{})},dir:{...(S.dir||L.dir||{})}};
      for(const f of ["v3","v4","v5","v6","v9","v13"]) if(!S[f]) delete state.settings[f]; }
  } else {
    // Champ jamais daté : il date d'avant le premier changement daté (__base), ou de updated pour une copie d'avant le lot 1.
    const fs=flatS(S), fl=flatS(L), tS=S._t||{}, tL=L._t?{...L._t}:{__base:L.updated||0};
    const bS=S._t?(+tS.__base||0):(S.updated||0), bL=+tL.__base||0;
    for(const k of new Set([...Object.keys(fs),...Object.keys(fl)])){const ts=tS[k]??bS, tl=tL[k]??bL; if(ts>tl&&k in fs){setFlat(L,k,JSON.parse(fs[k])); tL[k]=ts;}}
    L._t=tL; L.updated=Math.max(L.updated||0,S.updated||0);
  }
  SNAP=flatS(state.settings);
}
const sync={db:null,uid:null,dirty:new Set(),inflight:new Set(),timer:null,chain:Promise.resolve(),fails:0,forget:new Map()}; // forget : cartes nouvelles annulées (clé → date)
function applyForget(){for(const [k,t] of sync.forget){const s=state.cards[k]; if(s&&(s.last||0)<=t) delete state.cards[k];}}
try{(JSON.parse(localStorage.getItem(LS_DIRTY)||"[]")||[]).forEach(n=>sync.dirty.add(n));}catch(e){}
function saveDirty(){try{localStorage.setItem(LS_DIRTY,JSON.stringify([...new Set([...sync.dirty,...sync.inflight])]));}catch(e){}}
function deckOfKey(k){const id=k.split("~")[0];return id.startsWith("perso-")?"perso":id.split("-")[0];}
// Documents synchronisés : meta, un par deck (progression), texts (index des lectures), gen-<deck> (mots générés), tx-<id> (corps d'un texte).
const SYNC_NAMES=["meta",...ORDER,"texts",...GEN_DECKS.map(d=>"gen-"+d),"devices","logd-"+DEV];
const docPath=n=>`data/users/${sync.uid}/p-${n}`;
function docPayload(name){const p=docPayload0(name); if(!name.startsWith("tx-")) p.ep=state.epoch||0; return p;}
function docPayload0(name){
  if(name==="meta") return {settings:state.settings,log:state.logBase,custom:state.custom,deleted:state.deleted,prio:state.prio};
  if(name==="devices") return {devs:{...state.devices,[DEV]:dayKey()}};
  if(name.startsWith("rl-")){const day=name.slice(-10); return {day,e:state.rl[day]||[]};}
  if(name.startsWith("logd-")) return {dev:name.slice(5),log:name.slice(5)===DEV?state.logMine:(state.logDevs[name.slice(5)]||{})};
  if(name==="texts") return {texts:state.texts};
  if(name.startsWith("gen-")) return {cards:state.gen[name.slice(4)]||[]};
  if(name.startsWith("tx-")) return {id:name.slice(3),body:txGet(name.slice(3))};
  const cards={}; for(const [k,v] of Object.entries(state.cards)) if(deckOfKey(k)===name) cards[k]=v;
  return {cards};
}
function remoteToState(name,d){
  if(name==="meta") return {settings:d.settings,log:d.log,custom:d.custom,deleted:d.deleted,prio:d.prio||{}};
  if(name==="texts") return {texts:d.texts||[]};
  if(name==="devices") return {devices:d.devs||{}};
  if(name.startsWith("logd-")) return {logDevs:{[name.slice(5)]:d.log||{}}};
  if(name.startsWith("rl-")) return {rl:{[name.slice(-10)]:d.e||[]}};
  if(name.startsWith("gen-")) return {gen:{[name.slice(4)]:d.cards||[]}};
  if(name.startsWith("tx-")){const id=name.slice(3); if(d.body&&!txGet(id)) txPut(id,String(d.body)); return {};}
  return {cards:d.cards||{}};
}
// Comparaison indépendante de l'ordre des clés (évite des écritures inutiles).
function stable(v){return JSON.stringify(v,(k,x)=>x&&typeof x==="object"&&!Array.isArray(x)?Object.keys(x).sort().reduce((o,kk)=>(o[kk]=x[kk],o),{}):x);}
function markDirty(...names){if(names.includes("meta"))stampSettings(); lsSave(); names.forEach(n=>sync.dirty.add(n)); saveDirty(); if(sync.db) scheduleFlush(1500);}
function scheduleFlush(ms){clearTimeout(sync.timer); sync.timer=setTimeout(flush,ms);}
function flush(){
  if(!sync.db||!sync.dirty.size)return sync.chain;
  const names=[...sync.dirty]; sync.dirty.clear(); names.forEach(n=>sync.inflight.add(n));
  sync.chain=sync.chain.then(async()=>{
    let failed=null, repull=false;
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
          const rd=snap.exists?snap.data()||{}:null;
          if(rd&&epochOf(rd)>(state.epoch||0)){resetLocal(epochOf(rd)); repull=true;} // un autre appareil a restauré une sauvegarde
          if(rd&&epochOf(rd)===(state.epoch||0)){mergeInto(remoteToState(n,rd)); applyForget(); rebuildIndex(); lsSave();}
          await ref.set(docPayload(n));
        }
      }catch(e){sync.dirty.add(n); failed=e;}
      sync.inflight.delete(n);
    }
    saveDirty();
    if(repull){setTimeout(()=>{connect();},0);}
    if(!failed){sync.fails=0; if(!sync.dirty.size) setSync("ok"); return;}
    const code=failed&&failed.code;
    if(code==="quota_exceeded") return setSync("warn","Speicher voll – exportiere eine Sicherung");
    if(code==="invalid_argument"||code==="transform_error") return setSync("warn","Schreiben abgelehnt – exportiere eine Sicherung");
    if(code==="revoked"||code==="not_granted"||code==="capability_disabled"){sync.db=null; return setSync("local","Synchronisierung aus – auf diesem Gerät gespeichert");}
    sync.fails++; setSync("warn","Keine Verbindung – auf diesem Gerät gespeichert");
    scheduleFlush(Math.min(60000,2000*2**(sync.fails-1)));
  });
  return sync.chain;
}
// Époque : une restauration complète date tous les documents qu'elle écrit (ep). Un document plus récent que la copie
// locale signifie qu'un autre appareil a restauré : on repart de zéro (copie locale gardée dans LS_BEFORE) ; un document plus ancien n'est plus fusionné.
const epochOf=d=>+(d&&d.ep)||0;
function epochGate(docs){const e=Math.max(0,...docs.map(epochOf)); if(e>(state.epoch||0)){resetLocal(e); return false;} return true;}
function emptyState(){Object.assign(state,{cards:{},log:{},logBase:{},logMine:{},logDevs:{},custom:[],deleted:{},gen:{alltag:[],journal:[],landwirtschaft:[]},texts:[],prio:{}}); state.settings=JSON.parse(INIT_SETTINGS);}
function resetLocal(e){try{localStorage.setItem(LS_BEFORE,backupData());}catch(x){} emptyState(); state.epoch=e; sync.forget.clear(); SNAP=flatS(state.settings); combineLog(); rebuildIndex(); lsSave();}
// Journaux des autres appareils : lus à la connexion (chaque appareil n'écrit que le sien).
async function pullDevices(db){
  const ids=Object.keys(state.devices).filter(id=>id!==DEV&&/^[a-z0-9]+$/.test(id));
  const snaps=await Promise.all(ids.map(id=>db.doc(docPath("logd-"+id)).get().catch(()=>null)));
  snaps.forEach((s,i)=>{if(s&&s.exists){const d=s.data()||{}; if(epochOf(d)===(state.epoch||0)) mergeInto({logDevs:{[ids[i]]:d.log||{}}});}});
}
function setSync(kind,msg){const el=document.getElementById("sync");el.className="sync "+(kind==="ok"?"ok":kind==="warn"?"warn":"");el.textContent=msg||(kind==="ok"?"Synchronisiert":kind==="warn"?"Offline":"Auf diesem Gerät");}
const idle=()=>!document.activeElement||!document.activeElement.matches("input,textarea,select");
async function connect(){
  const use=window.claude&&window.claude.use;
  if(!use){setSync("local","Nur auf diesem Gerät");return;}
  let db=null,user=null,uid=null;
  try{[db,user]=await Promise.all([use("db"),use("user")]); uid=user?await user.id():null;}catch(e){}
  if(!db||!uid){setSync("local","Nur auf diesem Gerät");return;}
  setSync("local","Synchronisierung…");
  const timeout=setTimeout(()=>setSync("warn","Synchronisierung langsam…"),10000);
  try{
    sync.uid=uid;
    const names=SYNC_NAMES;
    const snaps=await Promise.all(names.map(n=>db.doc(docPath(n)).get()));
    clearTimeout(timeout);
    const raw={};
    snaps.forEach((s,i)=>{if(s.exists) raw[names[i]]=s.data()||{};});
    epochGate(Object.keys(raw).filter(n=>!n.startsWith("tx-")).map(n=>raw[n]));
    for(const n of names) if(raw[n]&&epochOf(raw[n])===(state.epoch||0)) mergeInto(remoteToState(n,raw[n]));
    await pullDevices(db);
    if(runMigrations(true)) sync.dirty.add("meta"); rebuildIndex(); lsSave();
    // Pousse ce qui diffère du serveur : révisions faites hors ligne ou avant la fin de la connexion.
    const hasLocal=Object.keys(state.cards).length||state.custom.length||Object.keys(state.log).length||state.settings.updated;
    for(const n of names){
      const local=docPayload(n);
      if(raw[n]){ if(epochOf(raw[n])!==(state.epoch||0)||stable(remoteToState(n,local))!==stable(remoteToState(n,raw[n]))) sync.dirty.add(n); }
      else if(n==="meta"?hasLocal:n==="texts"?local.texts.length:n==="devices"?true:n.startsWith("logd-")?Object.keys(local.log).length:Object.keys(local.cards).length) sync.dirty.add(n);
    }
    sync.db=db; saveDirty();
    if(sync.dirty.size) flush(); else setSync("ok");
    // Ne pas effacer une saisie en cours, ni une fiche ouverte.
    if(idle()&&!sheetCtx) render();
  }catch(e){clearTimeout(timeout);sync.db=db;setSync("warn","Keine Verbindung – auf diesem Gerät gespeichert");}
}
window.addEventListener("online",()=>{sync.fails=0;flush();});
// Lot 6 : plus aucune fonction Claude (traduction, génération, photo) ; elles restent dans l'historique git (commit d271201).
function cap(name){try{return window.claude&&window.claude.use?window.claude.use(name).catch(()=>null):Promise.resolve(null);}catch(e){return Promise.resolve(null);}}
