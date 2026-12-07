// B1036: spacing and sizing are measured, not eyeballed. One 12px rhythm between root cards,
// one 16px card inset, labels never pressed against their control's edge, one-line set rows under one header,
// section titles on the card edge, and 48px secondary actions.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
import { goTab } from './open-settings.mjs';

const root=path.resolve(new URL('../',import.meta.url).pathname);
const program={id:'home-entry',name:'My Program',custom:true,weeks:6,schedule:{'1':'upper','3':'lower','5':'upper'},
 config:{unit:'lb',goal:'both',experience:'intermediate',progression:'double',weeks:6,session:'s60',deload:false},
 days:[{id:'upper',label:'Upper',primaryIndex:0,exercises:['bb-bench','inc-curl']},{id:'lower',label:'Lower',primaryIndex:0,exercises:['back-squat','bb-bench','ohp','inc-curl']}]};
const D=86400000, now=Date.now();
const QE=["barbell","dumbbell","bench","cable","machine","smith","ezbar","pullup","dip","kettlebell","bands"];
const rt=(id,name,ex,c)=>({id,name,quick:true,artifactType:'freestyle',engineV:1,createdAt:c,config:{name,goal:'both',progression:'manual',split:null,days:1,session:'s60',experience:'intermediate',weeks:1,equipment:QE,focus:{},reduce:[],barbellCap:null,noBodyweight:false,deload:false,percentScheme:null},days:[{id:'d'+id,label:name,exercises:ex,primaryIndex:0}],overrides:{}});
const sess=(i,ago,w)=>({id:'s'+i,programId:program.id,programName:program.name,dayId:'upper',dayLabel:'Upper',weekIndex:1,date:now-ago*D-3600000,unit:'lb',durationMin:52,setsDone:6,totalSets:6,
 perf:{'bb-bench':{weight:w,reps:6,sets:[1,2,3].map(()=>({w,r:6,done:true,rir:2,rirReported:true}))},'inc-curl':{weight:30,reps:12,sets:[1,2,3].map(()=>({w:30,r:12,done:true,rir:2,rirReported:true}))}}});
const history=[{...sess(9,3,100),programId:'r2'},sess(1,23,165),sess(2,16,170),sess(3,9,175),sess(4,8,175),sess(5,2,185),sess(6,0,190)];
const state={v:13,savedAt:1,saved:[program,rt('r1','Arm pump',['inc-curl','lat-raise'],now-9*D),rt('r2','Hotel gym push',['bb-bench','ohp','lat-raise','inc-curl'],now-20*D)],pinnedId:program.id,cycles:[],history,perf:{},drafts:{},tombs:{},seenIntro:999,seenWhatsNew:999,unit:'lb',unitChosen:true,experience:'intermediate',bodyweight:185,installDismissedAt:now,lastBackup:now,theme:process.env.THEME||'amethyst'};
const mime={'.js':'text/javascript', '.mjs':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.svg':'image/svg+xml','.png':'image/png'};

const server=http.createServer((req,res)=>{const n=new URL(req.url,'http://x').pathname;const f=path.resolve(root,'.'+(n==='/'?'/index.html':n));
  if(!f.startsWith(root)||!fs.existsSync(f)||!fs.statSync(f).isFile()){res.writeHead(404);return res.end();}
  res.setHeader('Content-Type',mime[path.extname(f)]||'application/octet-stream');res.end(fs.readFileSync(f));});
await new Promise(done=>server.listen(0,'127.0.0.1',done));
const wait=ms=>new Promise(r=>setTimeout(r,ms));
let browser;
try{
  browser=await puppeteer.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  for(const width of [320,393]){
    // A completed viewport journey starts a workout and can leave an issued draft in IndexedDB.
    // Use independent browser storage for each width so the idle Home notice is tested twice.
    const context=await browser.createBrowserContext();
    const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.setBypassServiceWorker(true);
    console.log('B1036 viewport start: '+width+'px');
    await page.setViewport({width,height:844,deviceScaleFactor:1,isMobile:true,hasTouch:true});
    await page.evaluateOnNewDocument(s=>{if(!sessionStorage.getItem('b1036')){sessionStorage.setItem('b1036','1');localStorage.setItem('wpb:v1',JSON.stringify(s));}},state);
    await page.goto('http://127.0.0.1:'+server.address().port+'/',{waitUntil:'load'});
    await page.waitForSelector('.wpb-home-hero',{timeout:60000});await wait(900);
    const tab=async id=>{await goTab(page, id);await wait(700);};
    const ctx=JSON.stringify({width});

    // The older custom plan must exercise the actual new upgrade notice, not an empty Home.
    await page.waitForSelector('[data-testid="engine-upgrade-available"]',{visible:true,timeout:10000});
    console.log('B1036 upgrade notice visible: '+width+'px');
    // Home: every root card sits on the same 12px rhythm, and the hero's content shares the
    // 16px inset of the cards around it.
    const home=await page.evaluate(()=>{
      const blocks=[...document.querySelector('.wpb-home-content').children].filter(e=>e.getBoundingClientRect().height>0);
      const gaps=blocks.slice(1).map((b,i)=>Math.round(b.getBoundingClientRect().top-blocks[i].getBoundingClientRect().bottom));
      const inset=el=>{const r=el.getBoundingClientRect();return parseFloat(getComputedStyle(el).paddingLeft)+parseFloat(getComputedStyle(el).borderLeftWidth)+r.left;};
      const strip=document.querySelector('.wpb-home-strip-days').getBoundingClientRect();
      return {gaps,heroInset:inset(document.querySelector('.wpb-home-hero')),weekInset:inset(document.querySelector('.wpb-home-strip')),
        dates:[...document.querySelectorAll('.wpb-home-strip-date')].map(d=>{const r=d.getBoundingClientRect();return [r.left,r.right]}),strip:[strip.left,strip.right]};
    });
    assert.ok(home.gaps.length>=4&&home.gaps.every(g=>Math.abs(g-12)<=1),'Home root cards share one 12px rhythm '+JSON.stringify({width,gaps:home.gaps}));
    assert.ok(Math.abs(home.heroInset-home.weekInset)<=1,'Hero content shares the 16px card inset '+JSON.stringify({width,home}));
    for(let i=1;i<home.dates.length;i++)assert.ok(home.dates[i][0]-home.dates[i-1][1]>=6,'Week-strip days keep room for the today ring '+ctx);
    assert.ok(home.dates[0][0]>=home.strip[0]-.5&&home.dates.at(-1)[1]<=home.strip[1]+.5,'Week-strip days stay inside the card '+ctx);

    // Progress: section tabs fit without overflow and every label keeps an inset.
    await tab('progress');
    const tabs=await page.evaluate(()=>{const g=document.querySelector('.wpb-progress .wpb-premium-tabs');
      return {overflow:g.scrollWidth-g.clientWidth,insets:[...g.children].map(b=>{const r=b.getBoundingClientRect();const rg=document.createRange();rg.selectNodeContents(b);const t=rg.getBoundingClientRect();return Math.min(t.left-r.left,r.right-t.right);})};});
    assert.ok(tabs.overflow<=0,'Progress section tabs fit their row '+JSON.stringify({width,tabs}));
    assert.ok(tabs.insets.every(x=>x>=3.5),'Progress tab labels keep an inset '+JSON.stringify({width,tabs}));
    await page.$$eval('.wpb-progress-tab',t=>t.find(b=>b.textContent.trim()==='History').click()); // B1091: Overview leads
    await page.waitForSelector('.wpb-history-session-toggle');
    const rows=await page.$$eval('.wpb-history-session-toggle',bs=>bs.map(b=>b.getBoundingClientRect().height));
    assert.ok(rows.length&&rows.every(h=>h>=48),'Workout history rows are 48px targets '+ctx);

    // Settings: section titles sit on the card edge, segmented labels keep a 12px inset (2x2 on phones).
    await tab('settings');
    const settings=await page.evaluate(()=>{const t=document.querySelector('.wpb-settings-title');let card=t.nextElementSibling;
      const seg=document.querySelector('.wpb-experience-segmented');
      return {title:t.getBoundingClientRect().left,card:card.getBoundingClientRect().left,
        seg:[...seg.children].map(b=>{const r=b.getBoundingClientRect();const rg=document.createRange();rg.selectNodeContents(b);const x=rg.getBoundingClientRect();return Math.min(x.left-r.left,r.right-x.right);}),
        small:[...document.querySelectorAll('.wpb-settings .wpb-ghost-action, .wpb-settings .wpb-secondary-action')].filter(b=>b.getBoundingClientRect().height>0&&b.getBoundingClientRect().height<48).length};});
    assert.ok(Math.abs(settings.title-settings.card)<=1,'Settings section titles align with their cards '+JSON.stringify({width,settings}));
    assert.ok(settings.seg.every(x=>x>=11.5),'Training experience labels keep a 12px inset '+JSON.stringify({width,settings}));
    assert.equal(settings.small,0,'Secondary and ghost actions are 48px tall '+ctx);
    // B1097: Material 3 1.5 segmented list: adjacent segments keep small inner corners, sit 2px
    // apart and draw no divider; only the group's ends carry the card radius.
    const groups=await page.evaluate(()=>[...document.querySelectorAll('.wpb-settings .wpb-settings-card')].flatMap(card=>{
      const rows=[...card.children].filter(e=>e.matches('.wpb-settings-row,button:not(.pi-pad)')&&e.getBoundingClientRect().height>0);
      return rows.slice(1).flatMap((row,i)=>{const prev=rows[i];if(row.previousElementSibling!==prev)return [];
        const a=getComputedStyle(prev),b=getComputedStyle(row);
        return [{bottom:[a.borderBottomLeftRadius,a.borderBottomRightRadius],top:[b.borderTopLeftRadius,b.borderTopRightRadius],divider:b.borderTopWidth,
          gap:Math.round((row.getBoundingClientRect().top-prev.getBoundingClientRect().bottom)*10)/10}];
      });
    }));
    assert.ok(groups.length>=4,'Settings regression exercises several adjacent rows '+ctx);
    for(const edge of groups){
      assert.ok([...edge.bottom,...edge.top].every(r=>parseFloat(r)>0&&parseFloat(r)<=8),'Adjacent Settings segments keep small inner corners '+JSON.stringify({width,edge}));
      assert.ok(parseFloat(edge.divider)===0&&Math.abs(edge.gap-2)<=.6,'Settings segments sit 2px apart without a divider '+JSON.stringify({width,edge}));
    }

    // B1052: the library's chip rails bleed to the screen edge with the gutter as scroll padding, and
    // Exercise detail is a full-width top app bar over one 16px-gutter column.
    await tab('home');
    await page.click('[data-tab="library"]');await page.waitForSelector('.wpb-library-row');await wait(600);
    const rails=await page.evaluate(()=>[...document.querySelectorAll('.wpb-library-filter-strip')].map(r=>{const b=r.getBoundingClientRect(),cs=getComputedStyle(r);
      r.scrollLeft=r.scrollWidth;const last=[...r.children].pop().getBoundingClientRect();return {left:Math.round(b.left),right:Math.round(innerWidth-b.right),pad:parseFloat(cs.paddingLeft),endGap:Math.round(b.right-last.right)};}));
    const inset=await page.evaluate(()=>parseFloat(getComputedStyle(document.querySelector('.wpb')).getPropertyValue('--pi-page-inset')));
    assert.ok(rails.length&&rails.every(r=>r.left<=1&&r.right<=1&&r.pad===inset&&r.endGap>=inset-1),'Library chip rails bleed with the page gutter at both ends '+JSON.stringify({width,rails}));
    // B1053: the Library header is a one-row small top app bar with uncontained 48px icon buttons.
    const bar=await page.evaluate(()=>{const h=document.querySelector('.wpb-library-header');const cs=x=>getComputedStyle(x);
      return {h:h.getBoundingClientRect().height,icons:[...h.querySelectorAll('.wpb-library-calc,.wpb-library-find')].map(b=>({bg:cs(b).backgroundColor,border:cs(b).borderTopWidth,w:b.getBoundingClientRect().width,ht:b.getBoundingClientRect().height})),
    // B1091: Exercises is a root tab; the calculators are its Tools tiles, leaving Find and Compare.
        compare:h.querySelector('.wpb-library-compare')?.getBoundingClientRect().height};});
    assert.ok(bar.h<=72&&bar.icons.length===1&&bar.icons.every(b=>b.bg==='rgba(0, 0, 0, 0)'&&b.border==='0px'&&b.w===48&&b.ht===48)&&bar.compare>=48,'Library header is one flat top-app-bar row '+JSON.stringify({width,bar}));
    await page.evaluate(()=>document.querySelector('.wpb-library-row').click());await page.waitForSelector('.wpb-exercise-detail-header');await wait(700);
    const detail=await page.evaluate(()=>{const h=document.querySelector('.wpb-exercise-detail-header').getBoundingClientRect(),hc=getComputedStyle(document.querySelector('.wpb-exercise-detail-header'));
      const back=document.querySelector('.wpb-exercise-detail-back'),bc=getComputedStyle(back),br=back.getBoundingClientRect();
      const body=document.querySelector('.wpb-exercise-detail-body');const kids=[...body.children].filter(e=>e.getBoundingClientRect().height>0);
      return {hLeft:Math.round(h.left),hWidth:Math.round(h.width),radius:hc.borderTopLeftRadius,backBg:bc.backgroundColor,backBorder:bc.borderTopWidth,backSize:[Math.round(br.width),Math.round(br.height)],
        lefts:[...new Set(kids.map(k=>Math.round(k.getBoundingClientRect().left)))]};});
    assert.ok(detail.hLeft===0&&detail.hWidth===width&&detail.radius==='0px','Exercise detail header is a full-width top app bar '+JSON.stringify({width,detail}));
    assert.ok(detail.backBg==='rgba(0, 0, 0, 0)'&&detail.backBorder==='0px'&&detail.backSize.every(v=>v===48),'Back is a standard 48px icon button '+JSON.stringify(detail));
    assert.deepEqual(detail.lefts,[inset],'Every exercise-detail block starts on the page gutter '+JSON.stringify({width,detail}));
    await page.evaluate(()=>[...document.querySelectorAll('.wpb-exercise-tab')].find(b=>b.textContent.trim()==='Charts')?.click());await wait(700);
    const metric=await page.evaluate(()=>{const r=document.querySelector('.wpb-exercise-metric-tabs');if(!r)return null;const b=r.getBoundingClientRect();r.scrollLeft=r.scrollWidth;const last=[...r.children].pop().getBoundingClientRect();
      return {left:Math.round(b.left),right:Math.round(innerWidth-b.right),first:Math.round(r.children[0].getBoundingClientRect().left+r.scrollLeft-r.scrollLeft),endGap:Math.round(b.right-last.right)};});
    if(metric)assert.ok(metric.left===0&&metric.right===0&&metric.endGap>=inset-1,'Chart metric chips bleed and end on the gutter '+JSON.stringify({width,metric}));
    await page.evaluate(()=>document.querySelector('.wpb-exercise-detail-back').click());await wait(500);
    await page.evaluate(()=>document.querySelector('[aria-label="Back"]')?.click());await wait(500);

    // Workout: the active set does not shift its controls against the other rows.
    await tab('home');
    await page.evaluate(()=>document.querySelector('.wpb-home-hero .wpb-primary-action').click());await wait(1500);
    await page.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Skip');b&&b.click();});await wait(900);
    const set=await page.evaluate(()=>{
      const rows=[...document.querySelectorAll('[data-testid^="set-0-"]')].filter(r=>r.getClientRects().length);
      const box=n=>n.getBoundingClientRect();
      const head=document.querySelector('.wpb-set-head'),labels=[...head.querySelectorAll(':scope>span')];
      const center=b=>b.left+b.width/2;
      const first=rows[0].querySelector('input[aria-label="weight"]'),reps=rows[0].querySelector('input[aria-label="reps"]');
      return {left:rows.map(r=>Math.round(box(r.querySelector('input[aria-label="weight"]')).left)),
        idle:rows.filter(r=>r.dataset.active!=='1'&&r.dataset.done!=='1').map(r=>{
          const i=box(r.querySelector('.wpb-set-index')),w=box(r.querySelector('input[aria-label="weight"]')),c=box(r.querySelector('.wpb-set-complete'));
          return {h:Math.round(box(r).height),line:Math.abs(i.top-w.top)<=1&&Math.abs(c.top-w.top)<=1,steppers:r.querySelectorAll('.wpb-set-stepper').length};}),
        activeSteppers:rows[0].querySelectorAll('.wpb-set-stepper').length,
        loadHead:Math.abs(center(box(labels[1]))-center(box(first))),repsHead:Math.abs(center(box(labels[2]))-center(box(reps)))};
    });
    assert.ok(set.left.length>=2&&set.left.every(x=>x===set.left[0]),'Set rows keep one left edge, active or not '+JSON.stringify({width,set}));
    assert.ok(set.idle.length&&set.idle.every(r=>r.line&&r.h<=58&&r.steppers===0),'Waiting sets are one line with no steppers '+JSON.stringify({width,set}));
    assert.equal(set.activeSteppers,4,'The working set carries the -/+ tier '+ctx);
    assert.ok(set.loadHead<=2&&set.repsHead<=2,'Column labels sit once over their fields '+JSON.stringify({width,set}));
    assert.deepEqual(errors,[],'No page errors '+ctx);
    console.log('PASS B1036 viewport: '+width+'px');
    await context.close();
  }
  console.log('PASS B1036 spacing: 12px root rhythm, 16px card insets, one-line set rows under one header, aligned section titles, inset labels, 48px secondary actions at 320 and 393px.');
}finally{await browser?.close();server.close();}
