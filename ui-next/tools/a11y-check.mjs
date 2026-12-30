// Accessibility check of the web screens (throwaway shots branch). PART picks the screens.
import {createServer} from 'node:http';import {readFile} from 'node:fs/promises';import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';import {extname,join} from 'node:path';
import puppeteer from 'puppeteer-core';
const PORT=Number(process.env.PORT??8783),root=process.env.ROOT??new URL('../../',import.meta.url).pathname,OUT=process.env.OUT??'/tmp',PART=process.env.PART??'main';mkdirSync(OUT,{recursive:true});
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.woff2':'font/woff2','.svg':'image/svg+xml'};
const server=createServer(async(req,res)=>{try{const p=join(root,decodeURIComponent(new URL(req.url,'http://x').pathname)),b=await readFile(p);res.writeHead(200,{'Content-Type':types[extname(p)]??'application/octet-stream'});res.end(b);}catch{res.writeHead(404);res.end();}});
await new Promise(r=>server.listen(PORT,'127.0.0.1',r));
const PAGE=readFileSync(new URL('./a11y-page.js',import.meta.url),'utf8');
const PALS=[...new Set([...readFileSync(join(root,'ui-next/palettes.css'),'utf8').matchAll(/data-pal="(\w+)"/g)].map(m=>m[1]))];
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,protocolTimeout:0,args:['--no-sandbox','--disable-dev-shm-usage','--enable-precise-memory-info']});
const wait=ms=>new Promise(r=>setTimeout(r,ms));let crashed=0;
const p=await b.newPage(),errs=[];p.on('pageerror',e=>errs.push(String(e.stack).slice(0,300)));p.on('console',m=>{if(m.type()==='error')errs.push(m.text().slice(0,200));});
const size=(h,w=393)=>p.setViewport({width:w,height:h,deviceScaleFactor:2,isMobile:w<840,hasTouch:true});
const load=async q=>{await size(852);await p.goto('http://127.0.0.1:'+PORT+'/ui-next/dev.html?today=2026-12-14&theme=ember&mode=dark'+q);
    await p.waitForFunction(()=>document.documentElement.dataset.devReady==='1'||document.body.textContent.includes('DEV BOOT FAILED'),{timeout:600000,polling:500});
    await p.waitForFunction(()=>globalThis.__nx,{timeout:60000,polling:200});await p.evaluate(PAGE);await p.addStyleTag({content:'*,*::before,*::after{transition:none!important;animation:none!important}'});await wait(1500);};
const settle=async(ms=8000)=>{await p.evaluate(ms=>new Promise(res=>{let t=setTimeout(done,600);const end=setTimeout(done,ms),o=new MutationObserver(()=>{clearTimeout(t);t=setTimeout(done,600);});function done(){o.disconnect();clearTimeout(t);clearTimeout(end);res();}o.observe(document.body,{subtree:true,childList:true,characterData:true});}),ms);};
const go=async(r,q)=>{await p.evaluate((r,q)=>globalThis.__nx.go(r,q),r,q);await wait(400);await settle();};
const press=re=>p.evaluate(s=>{const x=[...document.querySelectorAll('button,a,[role=button]')].find(b=>new RegExp(s).test((b.innerText||b.getAttribute('aria-label')||'').trim()));x?.click();return x?(x.innerText||x.getAttribute('aria-label')).slice(0,40):null;},re.source);
const shot=async n=>{await p.evaluate(()=>document.fonts.ready);await wait(150);await p.screenshot({path:join(OUT,PART+'-'+n+'.png')});};
const paint=(pal,mode)=>p.evaluate((pal,mode)=>{const e=document.querySelector('.nx');e.dataset.pal=pal;e.dataset.mode=mode;},pal,mode);
const KIND={},W={},C=new Map(),T=new Map(),N=new Map(),H={},S={},F={},D={};
const keep=(m,k,scr,v)=>{const x=m.get(k);if(x){if(!x.on.includes(scr))x.on.push(scr);x.n++;return x;}m.set(k,{...v,nm:v.n,on:[scr],n:1});return m.get(k);};
async function contrast(scr){
    for(const mode of ['dark','light'])for(const pal of PALS){await paint(pal,mode);
        for(const r of await p.evaluate(()=>__a11y.contrast())){if(r.off||r.c>=r.need)continue;const k=mode+' | '+r.w+' | '+r.px+'px '+r.wt+(r.o<1?' o'+r.o:'');const x=keep(C,k,scr,{...r,mode,pals:[pal],low:r.c,lowPal:pal});
            if(!x.pals.includes(pal))x.pals.push(pal);if(r.c<x.low){x.low=r.c;x.lowPal=pal;x.fg=r.fg;x.bg=r.bg;x.t=r.t;}}}
    await paint('ember','dark');}
const ST=new Map();const DUO=[['amethyst','dark'],['ember','light']];
async function steps(scr){for(const blur of ['on','off'])for(const mode of ['dark','light'])for(const pal of PALS){await paint(pal,mode);await p.evaluate(b=>{document.documentElement.dataset.blur=b;},blur);
    const r=await p.evaluate(()=>__a11y.steps());if(!r)continue;for(const x of r.out){const k=blur+' '+mode+' d'+x.d+' | '+x.w;const y=ST.get(k);if(!y)ST.set(k,{...x,pal,scr:[scr]});else{if(!y.scr.includes(scr))y.scr.push(scr);if(x.c<y.c)Object.assign(y,x,{pal});}}}
    await p.evaluate(()=>{delete document.documentElement.dataset.blur;});await paint('ember','dark');}
async function audit(scr,{height=4200}={}){
    if(process.env.STEPS){if(!scr.includes('-')||!(await dialog()))return;await size(852);await wait(200);await steps(scr);for(const [pal,mode] of DUO){await paint(pal,mode);await wait(80);await shot(scr+'-'+mode);}await paint('ember','dark');return;}
    try{await size(height);await wait(300);await contrast(scr);
    for(const r of await p.evaluate(()=>__a11y.targets()))keep(T,(r.lost?'lost ':'')+r.w+' | '+r.W+'x'+r.H,scr,r);
    for(const r of await p.evaluate(()=>__a11y.names()))keep(N,r.k+' | '+r.w,scr,r);
    W[scr]=await p.evaluate(()=>__a11y.wobble());H[scr]=await p.evaluate(()=>({...__a11y.marks(),h:__a11y.headings()}));
    await size(height,320);await wait(300);const s=await p.evaluate(()=>__a11y.spill());if(s.x>0||s.cut.length)S[scr]=s;
    await size(852);await wait(200);await shot(scr+'-dark');await paint('ember','light');await shot(scr+'-light');await paint('ember','dark');}catch(e){console.log('AUDIT FAIL',scr,String(e).slice(0,200));}}
async function tabs(scr,n=40){
    if(process.env.STEPS)return;
    await size(852);await p.evaluate(()=>document.activeElement?.blur());const bad=[];let k=0,seen=new Set();
    for(;k<n;k++){await p.keyboard.press('Tab');const f=await p.evaluate(()=>__a11y.focus());if(!f)break;const id=f.w+f.n;if(!f.ring||!f.seen||f.covered)if(!seen.has(id)){seen.add(id);bad.push((f.ring?'':'no ring ')+(f.seen?'':'off screen ')+(f.covered?'covered ':'')+f.w+' · '+f.n+' · '+f.outline);}}
    F[scr]={stops:k,bad:bad.slice(0,14)};}
const dialog=()=>p.evaluate(()=>{const d=[...document.querySelectorAll('[role=dialog]')].filter(__a11y.vis).at(-1);return d?(d.getAttribute('aria-label')||'(unnamed)'):null;});
// The guide's sheet checks: focus goes in, stays in, Escape closes, focus comes back.
async function sheet(scr,open){
    const lab=await dialog();if(!lab)return null;const key=scr+' › '+lab;if(D[key])return key;const kind=scr+(/details$/.test(lab)?' details':/this week$/.test(lab)?' week':'')+(scr==='TrainingTerms'?' term':'');if(kind!==scr){KIND[kind]=(KIND[kind]??0)+1;if(KIND[kind]>2)return key;}const r=D[key]={};
    r.modal=await p.evaluate(()=>[...document.querySelectorAll('[role=dialog]')].filter(__a11y.vis).at(-1).getAttribute('aria-modal'));
    r.focusIn=(await p.evaluate(()=>__a11y.focus()))?.inDialog??false;
    let out=0,k=0;for(;k<(process.env.STEPS?0:30);k++){await p.keyboard.press('Tab');const f=await p.evaluate(()=>__a11y.focus());if(!f||f.inDialog===false)out++;}r.tabsOutside=out+'/'+k;
    await audit(key.replace(/[^\w]+/g,'-').slice(0,60),{height:1600});
    if((await dialog())===lab){await p.keyboard.press('Escape');await wait(350);r.escape=(await dialog())!==lab;r.focusBack=await p.evaluate(()=>{const f=__a11y.focus();return f?f.n:null;});r.opener=open;}
    return key;}
const RISK=/delete|reset|discard|finish|restore|sign|start|resume|log set|^log|complete|undo|remove|export|download|share|back up|install|create|save|import|open file|choose a file|erase|clear/i;
async function explore(scr,back,max=45){
    const done=new Set();await size(852);
    for(let i=0;i<max;i++){
        const c=await p.evaluate((done,risk)=>{const R=new RegExp(risk,'i'),nav=e=>e.closest('nav[aria-label=Primary]');
            const cs=[...document.querySelectorAll('button,[role=button]')].filter(e=>__a11y.vis(e)&&!e.disabled&&!nav(e)&&!e.matches('[role=radio],[role=checkbox],[role=switch],[role=tab],.nx-scrim'));
            for(const e of cs){const n=__a11y.nameOf(e),k=__a11y.where(e)+'|'+(e.closest('[role=list],.nx-gr,.nx-grp')?n.split(' ')[0]:n.slice(0,30));if(done.includes(k)||/^back/i.test(n))continue;if(R.test(n))continue;e.scrollIntoView({block:'center'});e.focus();e.click();return {k,n};}return null;},[...done],RISK.source);
        if(!c)break;done.add(c.k);await wait(450);
        if(await dialog()){await sheet(scr,c.n);for(let j=0;j<4&&await dialog();j++){await p.keyboard.press('Escape');await wait(250);if(await dialog()){await p.evaluate(()=>document.querySelector('.nx-scrim,[aria-label=Close]')?.click());await wait(300);}}}
        await size(852);await back();
    }}
const at=async r=>{if(await p.evaluate(r=>document.querySelector('.nx')?.dataset.route!==r,r))await go(r);};
try{
    if(PART==='main'||PART==='more'){
        await load('&history=5');
        const routes=PART==='main'?[['Main'],['Plan'],['Progress'],['Exercises'],['You'],['Settings'],['ProgramEditor'],['ProgramDetail'],['Coach'],['Gyms']]
            :[['VolumeAnalytics'],['StrengthStandards'],['StrengthDetail'],['LiftDetail',{exerciseId:'barbell_bench'}],['Recap'],['HistoryList'],['Schedule'],['Body'],['Injuries'],['Tools'],['Search'],['Themes'],['About'],['TrainingTerms'],['Data'],['BackupRestore'],['GymEditor'],['Inventory'],['ProgramLibrary'],['QuickStart'],['CoachManage'],['CoachModes'],['SettingsDirectory'],['ExerciseEditor'],['ExerciseFilters'],['ImportProgram'],['HandProgram'],['BlockCompare'],['TrainingMaxes'],['OptimizeRefresh'],['PeakEvent'],['CycleExplorer'],['WorkoutPrep']];
        for(const [r,q] of routes){const t0=Date.now();await go(r,q);await audit(r);await tabs(r);
            if(r==='Progress')for(const t of ['Volume','Strength','Body']){if(await press(new RegExp('^'+t))){await wait(500);await settle();await audit('Progress-'+t);}}
            if(r==='ProgramDetail'&&await press(/^Muscles/)){await wait(500);await audit('ProgramDetail-Muscles');}
            await go(r,q);await explore(r,()=>at(r),PART==='main'?40:12);console.log('done',r,Math.round((Date.now()-t0)/1000)+'s',errs.splice(0).slice(0,3).join(' | '));}
    }
    if(PART==='look'){
        const pics=async(n,h=2600)=>{for(const m of ['dark','light']){await paint('ember',m);await size(h);await p.evaluate(()=>document.fonts.ready);await wait(250);await p.screenshot({path:join(OUT,n+'-'+m+'.png'),captureBeyondViewport:false});}await paint('ember','dark');};
        await load('&history=5');
        for(const [r,q] of ['Main','Plan','Progress','Exercises','You','Settings','ProgramEditor','ProgramDetail','Coach','Gyms','VolumeAnalytics','StrengthStandards','StrengthDetail','Recap','HistoryList','Schedule','Body','Injuries','Tools','Search','Themes','About','TrainingTerms','Data','BackupRestore','GymEditor','Inventory','ProgramLibrary','QuickStart','CoachManage','CoachModes','ExerciseEditor','ExerciseFilters','ImportProgram','HandProgram','BlockCompare','TrainingMaxes','OptimizeRefresh','PeakEvent','CycleExplorer','WorkoutPrep','Builder','CycleEditor','StrengthPriorities','BuilderEquipment','BuilderAdvanced'].map(r=>[r]).concat([['LiftDetail',{exerciseId:'barbell_bench'}]])){await go(r,q);await pics(r);}
        await go('Progress');if(await press(/^Volume/)){await wait(500);await settle();await pics('Progress-Volume');}
        await go('Main');await p.evaluate(()=>[...document.querySelectorAll('button')].find(b=>b.innerText.trim()==='Preview')?.click());await wait(700);await pics('Main-preview',852);await p.keyboard.press('Escape');
        await go('Exercises',{exerciseId:'barbell_bench'});await wait(700);await pics('Exercise-sheet',852);
        await go('Main');await p.evaluate(()=>document.querySelector('[data-nav-fab]')?.click());await p.waitForFunction(()=>document.querySelector('.nx').dataset.route==='Workout',{timeout:60000}).catch(()=>{});await wait(2500);
        await p.evaluate(()=>[...document.querySelectorAll('header button')].find(b=>/ause workout timer/.test(b.getAttribute('aria-label')))?.click());await wait(800);await pics('Workout');
        await p.evaluate(()=>document.querySelector('[aria-label^="Workout options"]')?.click());await wait(700);await pics('Workout-options',852);
    }
    if(PART==='bar'){
        console.log('CHROME',await b.version());
        await size(852);await p.goto('http://127.0.0.1:'+PORT+'/ui-next/dev.html?today=2026-12-14&theme=ember&history=2&mode=light');await p.waitForFunction(()=>globalThis.__nx&&document.querySelector('.nx-nav .bar'),{timeout:120000});await wait(2500);
        const snap=async(n,o={})=>{await p.screenshot({path:join(OUT,n+'.png'),...o});const c=await p.evaluate(()=>1);};
        await snap('1-today');await p.evaluate(()=>globalThis.__nx.go('You'));await wait(300);await snap('2-you-300ms');await wait(3000);await snap('3-you-3s');await snap('4-you-surface',{captureBeyondViewport:false});
        await p.evaluate(()=>document.querySelector('.nx-main').scrollBy(0,40));await wait(1500);await snap('5-you-scrolled',{captureBeyondViewport:false});
        const css=async(n,t)=>{const h=await p.addStyleTag({content:t});await wait(700);await snap(n,{captureBeyondViewport:false});await h.evaluate(e=>e.remove());await wait(300);};
        const V=(o,pre)=>'.nx .nx-nav .bar{background:none!important;backdrop-filter:none!important;position:relative}.nx .nx-nav .bar::before,.nx .nx-nav .bar::after{content:"";position:absolute;z-index:-1;inset:0;border-radius:32px;backdrop-filter:blur('+pre+'px)}.nx .nx-nav .bar::after{border-radius:0;inset:-'+o+'px;clip-path:inset('+o+'px round 32px);background:var(--g-bar);backdrop-filter:blur(32px)}';
        await p.evaluate(()=>document.querySelector('.nx-main').scrollBy(0,-40));await wait(800);
        await css('6-now','a{}');await css('7-pre8-0',V(0,8));await css('8-pre8-32',V(32,8));await css('9-pre12-32',V(32,12));await css('9b-pre8-16',V(16,8));
        await p.evaluate(()=>document.querySelector('.nx').dataset.mode='dark');await css('a-dark-now','a{}');await css('b-dark-pre8-32',V(32,8));
        await p.evaluate(()=>globalThis.__nx.go('Exercises'));await p.evaluate(()=>document.querySelector('.nx').dataset.mode='light');await wait(1500);await css('c-ex-now','a{}');await css('c-ex-pre8-0',V(0,8));await css('c-ex-pre8-32',V(32,8));
    }
    if(PART==='colors'){
        const N=process.env.NAME;await load('&history=5');if(process.env.CSS)await p.addStyleTag({content:process.env.CSS});
        const both=async n=>{for(const m of ['light','dark']){await paint('ember',m);await size(852);await p.evaluate(()=>document.fonts.ready);await wait(400);await shot(n+'-'+m+'-'+N);}};
        await go('Main');await both('today');await go('Exercises');await both('exercises');await go('You');await both('you');
        await go('Main');await p.evaluate(()=>document.querySelector('[data-nav-fab]')?.click());await p.waitForFunction(()=>document.querySelector('.nx').dataset.route==='Workout',{timeout:60000}).catch(()=>{});await wait(2500);
        await p.evaluate(()=>[...document.querySelectorAll('button')].find(b=>b.getAttribute('aria-label')==='Weight up 10 lb')?.click());await wait(300);await press(/^(Log set|Log)/);await wait(1500);await both('rest');
    }
    if(PART==='build'){
        await load('&empty=1');await go('Main');
        for(let i=0;i<9;i++){const h1=await p.evaluate(()=>(document.querySelector('h1,h2')?.innerText??'').slice(0,30));console.log('onboarding',i,h1);await audit('Onboarding-'+i);await tabs('Onboarding-'+i);await size(852);
            if(i===2||/gym/i.test(h1))console.log('preset',await press(/^(Home gym|Commercial gym|Full gym)/));await wait(500);
            if(i===0)await press(/^Start fresh/);await wait(300);const n=await press(/^(Continue|Save gym and continue|Skip for now|Next)/);console.log('press',n);if(!n)break;await wait(600);await settle();}
    }
    if(PART==='off'){
        await load('&history=2');
        await p.evaluate(async()=>{const m=await import('/ui-next/models/builder-draft.mjs');m.builderDraft.state={step:5,kind:0,goal:0,exp:1,days:4,len:60,split:'upper_lower',splitPicked:true,mus:{chest:1},review:null,msg:''};});
        await go('Main');await go('Builder');
        for(const [pal,mode] of [['amethyst','dark'],['ember','light'],['ember','dark']]){await paint(pal,mode);await wait(300);
            console.log('OFF',pal,mode,JSON.stringify(await p.evaluate(()=>{const b=[...document.querySelectorAll('footer button')].find(b=>/Create program/.test(b.innerText)),e=document.createElement('small');b.disabled=true;e.style.color='var(--err)';e.textContent='x';b.closest('.nx').append(e);const c=getComputedStyle(b);const r=[c.backgroundColor,c.color,c.opacity,getComputedStyle(e).color];e.remove();return r;})));await shot('off-'+pal+'-'+mode);}
    }
    if(PART==='builder'){
        await load('&history=2');
        for(let s=0;s<6;s++){await p.evaluate(async s=>{const m=await import('/ui-next/models/builder-draft.mjs');m.builderDraft.state={step:s,kind:0,goal:0,exp:1,days:4,len:60,split:'upper_lower',splitPicked:true,mus:{chest:1},review:null,msg:''};},s);
            await go('Main');await go('Builder');if(s===5)for(let i=0;i<120&&!/Sets by muscle/.test(await p.evaluate(()=>document.body.innerText));i++)await wait(1000);await audit('Builder-'+s);await tabs('Builder-'+s);await explore('Builder-'+s,async()=>{if(await p.evaluate(()=>document.querySelector('.nx').dataset.route!=='Builder'))await go('Builder',{resume:1});},s===5?20:10);console.log('builder',s,errs.splice(0).slice(0,3).join(' | '));}
        for(const r of ['CycleEditor','StrengthPriorities','BuilderEquipment','BuilderAdvanced']){await go(r);await audit(r);await tabs(r);await explore(r,()=>at(r),12);console.log('done',r);}
    }
    if(PART==='workout'){
        await load('&history=3');await go('Main');console.log('start',await p.evaluate(()=>{const e=document.querySelector('[data-nav-fab]');e?.click();return !!e;}));
        await p.waitForFunction(()=>document.querySelector('.nx').dataset.route==='Workout'||document.querySelector('[role=dialog]'),{timeout:60000}).catch(()=>{});await wait(2500);console.log('route',await p.evaluate(()=>document.querySelector('.nx').dataset.route),await dialog());
        await audit('Workout');await tabs('Workout',50);await explore('Workout',()=>at('Workout'),70);console.log('names seen',JSON.stringify(await p.evaluate(()=>[...document.querySelectorAll(__a11y.INTER)].filter(__a11y.vis).map(__a11y.nameOf))));
        console.log('logged',await press(/^(Log set|Log)/));await wait(1500);await audit('Workout-rest');await tabs('Workout-rest',50);await shot('rest');
        await go('Main');await audit('Main-active');
    }
    if(PART==='speed'){
        await load('&history=20');const cdp=await p.createCDPSession();await cdp.send('Performance.enable');
        const mem=async()=>{await cdp.send('HeapProfiler.collectGarbage');await wait(200);await cdp.send('HeapProfiler.collectGarbage');const m=Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(x=>[x.name,x.value]));return [(m.JSHeapUsedSize/1048576).toFixed(1)+' MB',m.Nodes+' nodes',m.JSEventListeners+' listeners'].join(' · ');};
        await size(852);const loop=['Main','Plan','Progress','Exercises','You','Settings','ProgramEditor','LiftDetail','Search','Gyms'];
        for(const r of loop)await go(r);await go('Main');await wait(9000);console.log('MEM start',await mem());
        for(let k=1;k<=6;k++){for(let j=0;j<5;j++)for(const r of loop){await p.evaluate(r=>globalThis.__nx.go(r),r);await wait(160);}await go('Main');await wait(1500);console.log('MEM after',k*5,'rounds',await mem());}
        for(let k=0;k<30;k++){await p.evaluate(()=>[...document.querySelectorAll('button')].find(x=>x.innerText.trim()==='Preview')?.click());await wait(150);await p.keyboard.press('Escape');await wait(80);}console.log('MEM after 30 sheets',await mem());
        await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
        for(const r of [...loop,'Recap','StrengthStandards','VolumeAnalytics','HistoryList','ProgramDetail','Coach']){const ms=[];for(let k=0;k<3;k++){await go('Main');await wait(400);ms.push(await p.evaluate(r=>new Promise(res=>{const t0=performance.now();let last=t0,long=0;const po=new PerformanceObserver(l=>{for(const e of l.getEntries())long=Math.max(long,e.duration);});po.observe({entryTypes:['longtask']});const o=new MutationObserver(()=>{last=performance.now();});o.observe(document.body,{subtree:true,childList:true,characterData:true});globalThis.__nx.go(r);const iv=setInterval(()=>{const n=performance.now();if(n-last>700||n-t0>12000){clearInterval(iv);o.disconnect();po.disconnect();res([Math.round(last-t0),Math.round(long)]);}},50);}),r));}
            console.log('SPEED',r.padEnd(18),'last change ms / longest block ms',ms.map(m=>m.join('/')).join('  '));}
        const boot=[];for(let k=0;k<2;k++){const t=Date.now();await p.reload();await p.waitForFunction(()=>document.querySelector('.nx h1'),{timeout:120000,polling:50});boot.push(Date.now()-t);}console.log('SPEED reload to first heading',boot.join(' '),'(source modules, 4x slower)');
    }
}catch(e){crashed=1;console.log('CRASH',e.stack);}
const sort=(m,f)=>[...m.values()].sort(f);
for(const [k,v] of [...ST].sort((a,b)=>a[1].c-b[1].c))if(v.c<1.3)console.log('STEP',v.c,k,'|',v.pal,v.bg,'on',v.on,v.line?'line':'','|',v.t,'|',v.scr.slice(0,3).join(','));console.log('=== CONTRAST');for(const x of sort(C,(a,b)=>a.low-b.low))console.log(JSON.stringify({c:x.low,need:x.need,mode:x.mode,pal:x.lowPal,pals:x.pals.length,w:x.w,px:x.px,wt:x.wt,o:x.o,t:x.t,fg:x.fg,bg:x.bg,img:x.image||undefined,blur:x.blur||undefined,hid:x.hid||undefined,on:x.on.slice(0,5)}));
console.log('=== TARGETS');for(const x of sort(T,(a,b)=>Math.min(a.W,a.H)-Math.min(b.W,b.H)))console.log(JSON.stringify({lost:x.lost,hit:x.W+'x'+x.H,box:x.bw+'x'+x.bh,w:x.w,n:x.nm??x.n,on:x.on.slice(0,5)}));
console.log('=== NAMES');for(const x of sort(N,(a,b)=>a.k<b.k?-1:1))console.log(JSON.stringify({k:x.k,w:x.w,d:x.d,on:x.on.slice(0,5)}));
console.log('=== HEADINGS');for(const [k,v] of Object.entries(H))console.log(k,JSON.stringify(v));
console.log('=== SPILL 320');for(const [k,v] of Object.entries(S))console.log(k,JSON.stringify(v));
console.log('=== WOBBLE');for(const [k,v] of Object.entries(W))if(v.length)console.log(k,JSON.stringify(v));
console.log('=== FOCUS');for(const [k,v] of Object.entries(F))console.log(k,JSON.stringify(v));
console.log('=== SHEETS');for(const [k,v] of Object.entries(D))console.log(k,JSON.stringify(v));
await b.close();server.close();process.exit(crashed);
