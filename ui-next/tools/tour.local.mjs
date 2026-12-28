// Screenshots ui-next routes against a persistent seeded profile (dev only).
//   PROFILE=/tmp/nx-profile node ui-next/tools/look.mjs out Main Workout Plan …
// Env: SIZE=393x852 (default), MODE=light|dark, PAL=ember, ACTIONS='js;js' run in page before the shot.
import {createServer} from 'node:http';import {readFile,mkdir} from 'node:fs/promises';import {extname,resolve,join} from 'node:path';
import puppeteer from 'puppeteer-core';
const root=resolve(new URL('../..',import.meta.url).pathname),[outArg,...routes]=process.argv.slice(2),out=resolve(outArg);
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.woff2':'font/woff2'};
const server=createServer(async(req,res)=>{try{const p=join(root,decodeURIComponent(new URL(req.url,'http://x').pathname));const body=await readFile(p);res.writeHead(200,{'Content-Type':types[extname(p)]??'application/octet-stream','Cache-Control':'no-store'});res.end(body);}catch{res.writeHead(404);res.end();}});
await new Promise(r=>server.listen(Number(process.env.PORT??8765),'127.0.0.1',r));await mkdir(out,{recursive:true});
const b=await puppeteer.launch({executablePath:process.env.CHROME_BIN??'/usr/bin/google-chrome',headless:true,protocolTimeout:0,userDataDir:process.env.PROFILE,args:['--no-sandbox']});
const [w,hh]=(process.env.SIZE??'393x852').split('x').map(Number);
try{
    const p=await b.newPage();const errs=[];p.on('pageerror',e=>errs.push(process.env.STACK?String(e.stack):String(e)));p.on('console',m=>{if(m.type()==='error')errs.push(m.text());});
    await p.setViewport({width:w,height:hh,deviceScaleFactor:2,isMobile:w<840,hasTouch:w<840});
    await p.goto('http://127.0.0.1:'+server.address().port+'/ui-next/dev.html?today='+(process.env.TODAY??'2026-12-14')+'&theme='+(process.env.PAL??'ember')+'&mode='+(process.env.MODE??'light')+(process.env.QS??''));
    await p.waitForFunction(()=>document.documentElement.dataset.devReady==='1'||document.body.textContent.includes('DEV BOOT FAILED'),{timeout:0,polling:500});
    const failed=await p.evaluate(()=>document.body.textContent.includes('DEV BOOT FAILED')?document.body.textContent:null);if(failed){console.log(failed.slice(0,2000));process.exit(1);}
    if(process.env.EVAL)console.log(JSON.stringify(await p.evaluate(async src=>{try{return await (0,eval)(src);}catch(e){return String(e);}},process.env.EVAL)).slice(0,Number(process.env.EVAL_MAX??3000)));
    for(const spec of routes){
        const [route,...acts]=spec.split('|');
        await p.evaluate(r=>globalThis.__nx.go(r),route);await new Promise(r=>setTimeout(r,1500));
        for(const a of acts){await p.evaluate(a);await new Promise(r=>setTimeout(r,900));}
        await p.evaluate(()=>document.fonts.ready);
        const name=spec.replace(/[^A-Za-z0-9]+/g,'-').slice(0,60);
        await p.screenshot({path:join(out,name+'.png')});if(process.env.TEXT){const t=await p.evaluate(()=>document.body.innerText.replace(/\s+/g,' ').slice(0,8000));console.log('TEXT',name,t);}
        console.log(name,errs.length?'ERRORS '+errs.splice(0).slice(0,Number(process.env.ERRS??3)).join(' | '):'ok');
    }
}finally{await b.close();server.close();}
