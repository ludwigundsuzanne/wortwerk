"use strict";
/* ---------- Données ---------- */
const DECKS = JSON.parse(document.getElementById("decks-data").textContent);
const ORDER = ["zweig","literatur","wirtschaft","alltag","journal","landwirtschaft","perso"];
const V2_NEW = {zweig:10, literatur:3, wirtschaft:5, alltag:4, journal:4, perso:5}; // réglages par défaut de la v2
const DEFAULT_NEW_V3 = {zweig:10, literatur:2, wirtschaft:2, alltag:3, journal:4, landwirtschaft:3, perso:5};
// v4 : 15 mots nouveaux par jour, un mélange de tous les decks, Zweig en tête (≈ 40 %).
const SHARE = {zweig:6, literatur:1, wirtschaft:2, alltag:2, journal:2, landwirtschaft:2};
const DEFAULT_NEW = {...SHARE, perso:5};
function splitGoal(n){ // répartit n mots nouveaux par jour selon SHARE (méthode du plus fort reste)
  const tot=Object.values(SHARE).reduce((a,b)=>a+b,0), out={}, rest=[]; let used=0;
  for(const [k,v] of Object.entries(SHARE)){const x=n*v/tot; out[k]=Math.floor(x); used+=out[k]; rest.push([x-out[k],k]);}
  rest.sort((a,b)=>b[0]-a[0]); for(let i=0;used<n;i++,used++) out[rest[i%rest.length][1]]++;
  return out;
}
const goalOf=()=>Object.keys(SHARE).reduce((n,k)=>n+(state.settings.newPerDay[k]||0),0);
// Sens des cartes : choisir (QCM) = mot français + phrase allemande à trou, propositions en allemand ;
// retourner = mot français + phrase allemande à trou, verso allemand ; écrire = mot allemand dans une phrase allemande à trou.
const frFirst=()=>false;
const bk=c=>Math.max(1,(c||2)-1); // chapitre du livre = chapitre Gutenberg − 1 (le chapitre 1 de Gutenberg est la page de titre)
// Journaux en ligne gratuits : ouvre un article du jour, puis colle-le ici (« Coller un texte ») pour le lire avec tes cartes.
const PRESS=[
  {n:"tagesschau.de",s:"Nachrichten, kostenlos",u:"https://www.tagesschau.de/"},
  {n:"DW Top-Thema",s:"Artikel des Tages + Wortschatz",u:"https://www.dw.com/de/deutsch-lernen/top-thema/s-8031"},
  {n:"ZEIT ONLINE",s:"Politik, Wirtschaft",u:"https://www.zeit.de/index"},
  {n:"Handelsblatt",s:"Wirtschaft, Unternehmen",u:"https://www.handelsblatt.com/"},
  {n:"agrarheute",s:"Landwirtschaft",u:"https://www.agrarheute.com/"},
  {n:"nachrichtenleicht",s:"Nachrichten in einfacher Sprache",u:"https://www.nachrichtenleicht.de/"}
];
const VIDEO={url:"https://www.tagesschau.de/tagesschau_in_100_sekunden",title:"tagesschau in 100 Sekunden",sub:"Neueste Ausgabe, unter 2 Minuten"};
// Politique allemande : la rubrique « Inland » de chaque journal s'ouvre sur les articles du jour (le premier = la une politique).
const POLITIK=[
  {n:"DER SPIEGEL",s:"Politik · Deutschland",u:"https://www.spiegel.de/politik/deutschland/"},
  {n:"ZEIT ONLINE",s:"Politik · Deutschland",u:"https://www.zeit.de/politik/deutschland/index"},
  {n:"Frankfurter Allgemeine",s:"Politik · Inland",u:"https://www.faz.net/aktuell/politik/inland/"}
];
const NEWS_LS="wortwerk.news";
const GEN_DECKS = ["alltag","journal","landwirtschaft"]; // decks renouvelables : Claude y ajoute des mots à la demande
const META = {
  zweig:{label:"Zweig", sub:"Ungeduld des Herzens"},
  literatur:{label:"Literatur", sub:"Verben des Sprechens, Blicke, Gefühle"},
  wirtschaft:{label:"Wirtschaft", sub:"Unternehmen, Finanzen, Meetings"},
  landwirtschaft:{label:"Landwirtschaft", sub:"Betrieb, Anbau, Tierhaltung, Agrarpolitik"},
  alltag:{label:"Alltag", sub:"Deutsch für jeden Tag"},
  journal:{label:"Presse", sub:"Zeitungssprache"},
  perso:{label:"Meine Wörter", sub:"Beim Lesen erfasst oder selbst eingetragen"}
};
const DAY = 864e5, MIN = 6e4;
const LEECH = 6; // nombre d'oublis à partir duquel une carte est signalée « difficile »
const ICON_SPEAK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/></svg>';
