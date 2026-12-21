// B1114: an existing original-engine library starts on the new engine with no
// upgrade screen. The original saved data stays byte-identical as the archive,
// the hidden quick workout is not carried over, and the new screens open.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
import {automaticUpgradeLibrary} from './automatic-engine-upgrade-fixture.mjs';

const root=path.resolve(new URL('../',import.meta.url).pathname);
const mime={'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json',
    '.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2','.webmanifest':'application/manifest+json'};
const server=http.createServer((req,res)=>{const n=new URL(req.url,'http://x').pathname;const f=path.resolve(root,'.'+(n==='/'?'/index.html':n));
    if(!f.startsWith(root)||!fs.existsSync(f)||!fs.statSync(f).isFile()){res.writeHead(404);return res.end();}
    res.setHeader('Content-Type',mime[path.extname(f)]||'application/octet-stream');res.setHeader('Cache-Control','no-store');res.end(fs.readFileSync(f));});
await new Promise(done=>server.listen(0,'127.0.0.1',done));
const origin='http://127.0.0.1:'+server.address().port;
const {blob,quick}=automaticUpgradeLibrary();
const raw=JSON.stringify(blob);
// Only a hidden quick workout: nothing can become an active plan, so the
// automatic upgrade refuses and the original app must say so.
const refusedRaw=JSON.stringify({...blob,saved:[quick],cycles:[],history:[],pinnedId:null});
let browser;
try{
    browser=await puppeteer.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
    for(const mode of ['force','default','refused']){
        const context=await browser.createBrowserContext();
        const page=await context.newPage(),errors=[];
        page.on('pageerror',e=>errors.push(e.message));
        await page.setBypassServiceWorker(true);
        await page.setViewport({width:393,height:844,deviceScaleFactor:1,isMobile:true,hasTouch:true});
        await page.evaluateOnNewDocument((s,m)=>{if(!sessionStorage.getItem('auto-seeded')){sessionStorage.setItem('auto-seeded','1');
            localStorage.setItem('wpb:v1',s);if(m!=='default')localStorage.setItem('pi:auto-engine-upgrade-mode','force');}},mode==='refused'?refusedRaw:raw,mode);
        await page.goto(origin+'/',{waitUntil:'load'});
        if(mode==='refused'){
            await page.waitForSelector('[data-testid="automatic-upgrade-refused"]',{visible:true,timeout:90000});
            const banner=await page.$eval('[data-testid="automatic-upgrade-refused"]',el=>el.innerText);
            assert.match(banner,/still on the original engine/);
            assert.match(banner,/Your plans and history are unchanged/);
            assert.equal(await page.evaluate(()=>localStorage.getItem('wpb:engine-authority-v1')),null);
            assert.deepEqual(errors,[],'no page errors');
            console.log('AUTO_UPGRADE_REFUSAL_SHOWN',JSON.stringify(banner.slice(0,200)));
            // Review the upgrade opens the transfer page with the one-tap
            // automatic upgrade, which names what stops it.
            await page.$$eval('[data-testid="automatic-upgrade-refused"] button',bs=>bs.at(-1).click());
            await page.waitForSelector('[data-automatic-transfer] button',{visible:true,timeout:90000}).catch(async e=>{
                throw Error('transfer page did not open: '+JSON.stringify(await page.evaluate(()=>({href:location.href,text:document.body.innerText.slice(0,500)})).catch(()=>null))+' '+e.message);});
            await page.$eval('[data-automatic-transfer] button',b=>b.click());
            await page.waitForSelector('[data-automatic-transfer-refusal] li',{visible:true,timeout:120000});
            const why=await page.$eval('[data-automatic-transfer-refusal]',el=>el.innerText);
            assert.equal(await page.evaluate(()=>localStorage.getItem('wpb:engine-authority-v1')),null);
            assert.deepEqual(errors,[],'no page errors on the transfer page');
            console.log('AUTO_UPGRADE_MANUAL_REFUSAL_NAMED',JSON.stringify(why.slice(0,200)));
            await context.close();continue;
        }
        if(mode==='default'){
            // Automation without the request keeps the original start, which
            // the existing original-screen checks depend on.
            await page.waitForSelector('.wpb-home-hero',{timeout:90000});
            assert.equal(await page.evaluate(()=>localStorage.getItem('wpb:engine-authority-v1')),null);
            console.log('AUTO_UPGRADE_AUTOMATION_DEFAULT_KEPT_ORIGINAL');
            await context.close();continue;
        }
        await page.waitForFunction(()=>localStorage.getItem('wpb:engine-authority-v1')!==null,{timeout:180000})
            .catch(async e=>{throw Error('no automatic upgrade: '+JSON.stringify(await page.evaluate(()=>({
                reason:globalThis.__pursuitAutomaticUpgrade??null,attempt:localStorage.getItem('pi:auto-engine-upgrade'),
                text:document.body.innerText.slice(0,600)})).catch(()=>null))+' '+e.message);});
        await page.waitForFunction(()=>document.querySelector('link[data-ui-next-kit]')&&document.body.innerText.trim().length>40,{timeout:120000});
        const state=await page.evaluate(()=>({store:localStorage.getItem('wpb:v1'),fence:JSON.parse(localStorage.getItem('wpb:engine-authority-v1')),
            text:document.body.innerText,upgradePrompt:!!document.querySelector('[data-testid="engine-upgrade-available"]')}));
        assert.equal(state.store,raw,'the original saved data stays unchanged as the archive');
        assert.equal(state.fence.owner,'rewrite');
        assert.equal(state.upgradePrompt,false,'no upgrade screen or notice');
        // Today has its own Quick workout action, so look for the saved workout's own name.
        assert.ok(!/Hotel arm pump/.test(state.text),'the hidden quick workout is not shown as a plan');
        assert.deepEqual(errors,[],'no page errors');
        // A second start stays on the new engine and does not run again.
        await page.reload({waitUntil:'load'});
        await page.waitForFunction(()=>document.querySelector('link[data-ui-next-kit]')&&document.body.innerText.trim().length>40,{timeout:120000});
        assert.equal(await page.evaluate(()=>localStorage.getItem('wpb:v1')),raw);
        console.log('AUTO_UPGRADE_BROWSER_PASS',JSON.stringify({fence:state.fence.operationId}));
        await context.close();
    }
}finally{await browser?.close();server.close();}
