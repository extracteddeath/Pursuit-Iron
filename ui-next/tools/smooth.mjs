import {createServer} from 'node:http';import {readFile} from 'node:fs/promises';import {extname,join} from 'node:path';
import puppeteer from 'puppeteer-core';
const root=new URL('../../',import.meta.url).pathname;
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.woff2':'font/woff2','.svg':'image/svg+xml'};
const asked=[];
const server=createServer(async(req,res)=>{try{const u=new URL(req.url,'http://x').pathname;if(/plan-worker/.test(u))asked.push(u);if(u==='/blank.html'){res.writeHead(200,{'Content-Type':'text/html'});return res.end('<!doctype html><title>x</title><body>x');}const p=join(root,decodeURIComponent(u)),b=await readFile(p);res.writeHead(200,{'Content-Type':types[extname(p)]??'application/octet-stream'});res.end(b);}catch{res.writeHead(404);res.end();}});
await new Promise(r=>server.listen(8786,'127.0.0.1',r));let bad=0;
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,protocolTimeout:0,args:['--no-sandbox','--disable-dev-shm-usage']});
const out={};
for(const [name,helper,rate] of [['bundled worker',true,1],['on the page x4',false,4],['bundled worker x4',true,4]]){
    const cx=await b.createBrowserContext(),p=await cx.newPage();p.on('console',m=>{if(m.type()==='error')console.log('console',m.text().slice(0,300));});
    await p.goto('http://127.0.0.1:8786/blank.html');await p.emulateCPUThrottling(rate);
    const r=await p.evaluate(async helper=>{
        const I=await import('/rewrite-engine/automatic-intent.mjs'),H=await import('/rewrite-engine/plan-helper.mjs'),{createSharedEngine}=await import('/rewrite-engine/shared-host.mjs'),{fingerprint}=await import('/rewrite-engine/plan-operations.mjs');
        globalThis.__pursuitRoot=location.origin+'/';let answered=0;if(helper)(await import('/rewrite-engine/page-breath.mjs')).letPageBreathe();
        if(helper){const ask=H.createPlanHelper();I.setPlanHelper(async(i,o)=>{const r=await ask(i,o);if(r)answered++;return r;});}
        let n=0,clock=Date.parse('2026-12-14T15:00:00Z');const e=await createSharedEngine({today:'2026-12-14',newId:()=>'id-'+(++n),now:()=>clock+=200});
        const call=async(m,a)=>{const r=JSON.parse(await e.call(m,a===undefined?null:JSON.stringify(a)));if(r.error)throw Error(m+' '+r.message);return r.result;};
        const B=(p,w)=>({phase:p,weeks:w,deload:true}),out={};
        const run=async(k,f)=>{const long=[],po=new PerformanceObserver(l=>long.push(...l.getEntries().map(e=>Math.round(e.duration))));po.observe({type:'longtask'});let gap=0,last=performance.now(),on=true;const c=new MessageChannel();c.port1.onmessage=()=>{const t=performance.now();gap=Math.max(gap,t-last);last=t;if(on)c.port2.postMessage(0);};c.port2.postMessage(0);
            const t=performance.now(),r=await f();const ms=performance.now()-t;await new Promise(r=>setTimeout(r,60));on=false;po.disconnect();out[k]={longTasks:long.sort((a,b)=>b-a).slice(0,5),ms:Math.round(ms),heldFor:Math.round(gap),status:r.status};return r;};
        await run('create',()=>call('createPlanFromDraft',{state:{kind:1,goal:0,exp:1,split:'ulppl',days:5,len:60,mus:{}},adv:{equipment:'full'},blocks:[B('hypertrophy_accumulation',6),B('strength_accumulation',5),B('peak',3)]}));
        const v=await call('programEditor');await call('startEditorDraft');const l=v.muscles.flatMap(m=>m.lifts).filter(l=>l.limits&&l.sets<l.limits[1])[0];
        const r=await run('setChange',()=>call('setProgramTargets',{weekId:v.weekId,dayId:l.dayId,slotId:l.slotId,sets:l.sets+1}));
        const q=await call('programEditor',{weekId:v.weekId});out.result=(await fingerprint([r.weeks,q.muscles,q.days])).slice(0,12);out.answered=answered;return out;},helper).catch(e=>({error:e.message}));
    out[name]=r;console.log('SMOOTH',name,JSON.stringify(r));await cx.close();
}
const ok=(n,v)=>{if(!v)bad++;console.log((v?'PASS ':'FAIL ')+n);},v=Object.values(out);if(!out['bundled worker'])out['bundled worker']=v[0];
ok('same program with and without the worker',v.every(x=>x.result&&x.result===v[0].result));ok('the worker answered',out['bundled worker'].answered>0&&asked.includes('/modules/bundle/plan-worker.js'));
await b.close();server.close();process.exit(bad?1:0);
