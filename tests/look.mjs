// Captures d'écran iPhone des parcours principaux (audit visuel). Usage : node tests/look.mjs <dossier>
import { buildPage, launch, open } from "./harness.mjs";
const DAY=864e5, now=Date.now(), out=process.argv[2]||"/tmp/shots";
const cards={}; for(let i=0;i<40;i++) cards[`zweig-${String(i).padStart(4,"0")}`]={st:2,ivl:5+i,ease:2.5,s:5+i,reps:4,lapses:i%7?0:1,last:now-5*DAY,due:now-(i%3)*DAY,firstDay:"2026-11-01"};
for(let i=0;i<20;i++) cards[`wirtschaft-${String(i).padStart(4,"0")}`]={st:2,ivl:4,ease:2.5,s:4,reps:4,lapses:0,last:now-5*DAY,due:now+(i%5)*DAY,firstDay:"2026-11-01"};
const log={}; for(let i=1;i<20;i++){const d=new Date(now-i*DAY-4*3600e3);const k=d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"); if(i%6) log[k]={r:60,n:5,v:15,a:3,ms:600000};}
const url=buildPage(), b=await launch();
for(const [name,scheme] of [["m","light"],["n","dark"]]){
  const {page,ctx,errors}=await open(b,url,{viewport:{width:390,height:844},local:{cards,log,settings:{updated:1,chapter:3}}});
  await page.emulateMedia({colorScheme:scheme}); await page.waitForTimeout(300);
  await page.screenshot({path:`${out}/${name}-1-heute.png`,fullPage:true});
  await page.click("#go"); await page.waitForTimeout(200);
  await page.screenshot({path:`${out}/${name}-2-card.png`});
  for(let k=0;k<6;k++){ // avance jusqu'à voir les trois étapes
    const lv=await page.evaluate(()=>session&&session.q&&session.q.lv);
    if(lv===1){await page.click(".opt");await page.waitForTimeout(100);await page.screenshot({path:`${out}/${name}-3-qcm-${k}.png`});await page.click("#next");}
    else if(lv===2){await page.click("#fcard");await page.waitForTimeout(100);await page.screenshot({path:`${out}/${name}-4-flip-${k}.png`});await page.click(".grades .g3");}
    else if(lv===3){await page.screenshot({path:`${out}/${name}-5-write-${k}.png`});await page.fill("#wi","falsch");await page.click("#wf button[type=submit]");await page.waitForTimeout(100);await page.screenshot({path:`${out}/${name}-6-verdict-${k}.png`});break;}
    await page.waitForTimeout(120);
  }
  await page.click("#quit"); await page.waitForTimeout(150); await page.screenshot({path:`${out}/${name}-7-done.png`});
  for(const t of ["news","lesen","decks","neu"]){await page.click(`[data-v="${t}"]`);await page.waitForTimeout(150);await page.screenshot({path:`${out}/${name}-8-${t}.png`,fullPage:true});}
  console.log(name,"erreurs:",errors);
  await ctx.close(); if(name==="m") continue;
}
await b.close();
