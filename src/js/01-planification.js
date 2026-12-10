/* ---------- FSRS-5 (paramètres par défaut) ---------- */
const W=[0.40255,1.18385,3.173,15.69105,7.1949,0.5345,1.4604,0.0046,1.54575,0.1192,1.01925,1.9395,0.11,0.29605,2.2698,0.2315,2.9898,0.51655,0.6621];
const DECAY=-0.5, FACTOR=19/81;
const clampD=d=>Math.min(10,Math.max(1,d));
const R=(t,s)=>Math.pow(1+FACTOR*t/s,DECAY);
const D0=g=>clampD(W[4]-Math.exp(W[5]*(g-1))+1);
const nextD=(d,g)=>{const damp=d-W[6]*(g-3)*(10-d)/9; return clampD(W[7]*D0(4)+(1-W[7])*damp);};
const recallS=(d,s,r,g)=>s*(1+Math.exp(W[8])*(11-d)*Math.pow(s,-W[9])*(Math.exp(W[10]*(1-r))-1)*(g===2?W[15]:1)*(g===4?W[16]:1));
const forgetS=(d,s,r)=>Math.min(s,W[11]*Math.pow(d,-W[12])*(Math.pow(s+1,W[13])-1)*Math.exp(W[14]*(1-r)));
const shortS=(s,g)=>s*Math.exp(W[17]*(g-3+W[18]));
function ivlDays(s){const r=state.settings.retention;const i=s/FACTOR*(Math.pow(r,1/DECAY)-1);return Math.min(MAX_IVL,Math.max(1,Math.round(i)));}
const LEARN=[1*MIN,10*MIN], RELEARN=[10*MIN];
const MAX_IVL=45; // jours : même un mot bien su revient au moins toutes les 6 semaines
const AGAIN=1*MIN; // retour dans la séance entre deux étapes d'un mot
const tomorrow=()=>dayEnd()+1; // demain, à la première séance

/* st : 0 nouveau, 1 apprentissage, 2 révision, 3 réapprentissage, -1 déjà connu */
/* Chaque jour où une carte revient (nouvelle ou en révision) : Wählen → Umdrehen → Schreiben, dans la même séance.
   La date suivante suit l'algorithme d'Anki (SM-2, réglages par défaut) appliqué à la réponse écrite :
   apprentissage 1 min puis 10 min, passage à 1 jour (Leicht : 4 jours), facilité de départ 250 % ;
   en révision Schwer ×1,2, Gut ×facilité, Leicht ×facilité×1,3 ; faute = Nochmal : facilité −20 %, réapprentissage 10 min, puis 1 jour.
   x.lv = étape du jour, x.lvDay = jour de cette étape ; x.ivl jours, x.ease facilité, x.step étape d'apprentissage. */
const STAGES=["choose","flip","write"];
const ANKI={learn:[1*MIN,10*MIN], relearn:[10*MIN], grad:1, easyGrad:4, ease0:2.5, minEase:1.3, hard:1.2, easyBonus:1.3, lapseMult:0, minIvl:1, maxIvl:36500};
// L'étape « écrire » se fait dans une phrase allemande à trou : un mot sans phrase où on le repère s'arrête à « retourner ».
const hasCloze=c=>{if(!c)return true; if(c._cz===undefined) c._cz=!!(c.e&&maskEx(c.e,c.d)); return c._cz;};
const lastStage=c=>state.settings.write!==false&&hasCloze(c)?2:1;
// v12 (réglage recallFirst) : un mot en révision commence par Schreiben, à froid ; Wählen et Umdrehen ne viennent qu'après une faute.
const recallFirst=()=>!!state.settings.recallFirst;
function stageIdx(c,s,now=Date.now()){if(!s||!(s.st>0))return 0; if(s.lvDay!==dayKey(now)) return recallFirst()&&s.st===2?lastStage(c):0; return Math.min(lastStage(c),s.lv||0);}
const dueDays=(now,n)=>tomorrow()+(n-1)*DAY; // « dans n jours » = au début de la journée J+n
function schedule(c, g, now, card){
  const stage=stageIdx(card,c,now), L=lastStage(card), today=dayKey(now);
  const x = c&&c.st>0 ? {...c} : {st:0,reps:0,lapses:0};
  if(x.ivl===undefined) x.ivl=x.st===2?Math.max(1,Math.round(x.s||1)):0; // cartes d'avant : l'ancien intervalle
  if(x.ease===undefined) x.ease=ANKI.ease0;
  x.reps=(x.reps||0)+1; x.last=now; x.lvDay=today;
  if(!x.st){x.st=1; x.step=0;}
  if(stage<L){ // Wählen (juste → Umdrehen) ; Umdrehen (Nochmal → la revoir, sinon → Schreiben) : pas de date
    x.lv=(stage===0?g>=3:g>=2)?stage+1:stage; x.due=now+AGAIN; return x;
  }
  const inLearn=(steps)=>{ // étapes d'apprentissage d'Anki, rejouées à l'écrit
    const k=x.step||0;
    if(g===1){x.step=0; x.lv=L; x.due=now+steps[0]; return true;}
    if(g===2){x.lv=L; x.due=now+(k===0&&steps.length>1?(steps[0]+steps[1])/2:steps[k]); return true;}
    if(g===3&&k+1<steps.length){x.step=k+1; x.lv=L; x.due=now+steps[k+1]; return true;}
    return false; // passe en révision
  };
  if(x.st===1){
    if(inLearn(ANKI.learn)) return x;
    x.ivl=g===4?ANKI.easyGrad:ANKI.grad;
  } else if(x.st===3){
    if(inLearn(ANKI.relearn)) return x;
    x.ivl=Math.max(ANKI.minIvl,x.ivl)+(g===4?1:0);
  } else { // révision
    const late=Math.max(0,Math.floor((now-(x.due||now))/DAY)), I=Math.max(1,x.ivl);
    if(g===1){
      x.lapses=(x.lapses||0)+1; x.ease=Math.max(ANKI.minEase,x.ease-0.2); x.ivl=Math.max(ANKI.minIvl,Math.round(I*ANKI.lapseMult));
      x.st=3; x.step=0; x.lv=recallFirst()?0:L; x.due=now+(recallFirst()?AGAIN:ANKI.relearn[0]); x.s=x.ivl; return x; // recallFirst : faute → Wählen, Umdrehen, puis Schreiben
    }
    const hard=Math.max(I+1,Math.round(I*ANKI.hard)), good=Math.max(hard+1,Math.round((I+late/2)*x.ease)), easy=Math.max(good+1,Math.round((I+late)*x.ease*ANKI.easyBonus));
    if(g===2){x.ease=Math.max(ANKI.minEase,x.ease-0.15); x.ivl=hard;}
    else if(g===3) x.ivl=good;
    else {x.ease+=0.15; x.ivl=easy;}
  }
  x.ivl=Math.min(ANKI.maxIvl,x.ivl); x.st=2; x.step=0; x.lv=0; x.s=x.ivl; x.due=dueDays(now,x.ivl);
  return x;
}
function fmtIvl(ms){const m=ms/MIN; if(m<60)return Math.max(1,Math.round(m))+" Min."; const toNight=dayEnd()-Date.now(); if(ms>toNight){const d=Math.round((ms-toNight)/DAY)+1; if(d<30)return d+(d>1?" Tage":" Tag"); if(d<365)return (d/30).toFixed(1).replace(".0","").replace(".",",")+" Mon."; return (d/365).toFixed(1).replace(".0","").replace(".",",")+" J.";} return Math.round(m/60)+" Std.";}
