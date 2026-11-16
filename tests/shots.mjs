import { buildPage, launch, open, mockClaude } from "./harness.mjs";
const DAY=864e5, now=Date.now();
const cards={}; for(let i=0;i<60;i++) cards[`zweig-${String(i).padStart(4,"0")}`]={st:2,d:5,s:5+i,reps:4,lapses:0,last:now-5*DAY,due:now+(i%9-2)*DAY,firstDay:"2026-11-01"};
const log={}; for(let i=1;i<40;i++){const d=new Date(now-i*DAY-4*3600e3);const k=d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"); if(i%6) log[k]={r:20+i%15,n:4+i%5,v:15,a:2,ms:(24+i%15)*8000,c:i%3};}
const ART="Die Koalition streitet über den Haushalt. Der Minister wies die Vorwürfe als haltlos zurück und sprach von einer gezielten Kampagne der Opposition.\n\nViele Bürger empfinden die Pläne als Zumutung. Laut einer aktuellen Umfrage lehnt eine Mehrheit die Kürzungen ab. Die Schuldenbremse begrenzt die Neuverschuldung, doch der Druck auf die Regierung wächst.";
const url=buildPage(), b=await launch(); const out=process.argv[2];
for(const [name,vp,scheme] of [["m",{width:390,height:844},"light"],["d",{width:1100,height:900},"dark"]]){
  const {page,ctx}=await open(b,url,{viewport:vp,claude:mockClaude({ai:[{d:"die Zumutung, -en",f:"l'exigence déraisonnable, l'affront",note:"Souvent dans « Das ist eine Zumutung! »."}]}),local:{cards,log,settings:{updated:1}}});
  await page.emulateMedia({colorScheme:scheme}); await page.waitForTimeout(400);
  await page.screenshot({path:`${out}/${name}-heute.png`,fullPage:true});
  await page.click('[data-v="lesen"]'); await page.waitForSelector("#exo"); await page.screenshot({path:`${out}/${name}-lire.png`,fullPage:true});
  await page.evaluate(t=>{const x=addText({title:"Streit um den Haushalt",kind:"presse",body:t});openText(x.id);},ART);
  await page.waitForSelector("#reader .w"); await page.screenshot({path:`${out}/${name}-reader.png`,fullPage:true});
  await page.click('#reader .w:text-is("Zumutung")'); await page.waitForFunction(`document.getElementById("shfr")&&document.getElementById("shfr").value.length>3`);
  await page.waitForTimeout(400); await page.screenshot({path:`${out}/${name}-sheet.png`});
  await page.keyboard.press("Escape"); await page.click('#reader .w:text-is("Haushalt")'); await page.waitForTimeout(400); await page.screenshot({path:`${out}/${name}-sheet2.png`}); await page.keyboard.press("Escape");
  await page.click('[data-v="decks"]'); await page.screenshot({path:`${out}/${name}-decks.png`,fullPage:true});
  await ctx.close();
}
await b.close();
