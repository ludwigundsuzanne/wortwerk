/* ---------- Démarrage ---------- */
mergeInto(lsLoad()); runMigrations(false); SNAP=flatS(state.settings); combineLog(); rebuildIndex(); // redaté seulement après lecture du serveur (connect)
// Première ouverture du jour : la page Actu ; ensuite, le dernier onglet utilisé.
try{const t=localStorage.getItem("wortwerk.tab");current=t&&TABS.includes(t)?t:"heute";}catch(e){current="heute";}
syncTabs();
setSync("local","Auf diesem Gerät");
render(); connect();
$("#backdrop").onclick=()=>closeSheet();
window.addEventListener("pagehide",flush);
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="hidden")flush();});