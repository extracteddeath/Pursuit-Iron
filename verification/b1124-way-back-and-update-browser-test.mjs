// Build 1124 (Haiden, Dec 21): the app must never strand the lifter.
// Real app (index.html, bundled), fresh device profile:
//  - the new design shows "App update ready" with Restart when a release waits,
//    and Restart hands control to the waiting worker (SKIP_WAITING);
//  - Settings › Help and about shows the running build;
//  - Classic screens always show "Use the new design", and it returns to the
//    new design; the classic update card still shows there too.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,relative,extname} from 'node:path';
import puppeteer from 'puppeteer-core';
const root=resolve('.');
const build=String(JSON.parse(await readFile(resolve(root,'RELEASE_MANIFEST.json'),'utf8')).build);
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.woff2':'font/woff2','.svg':'image/svg+xml','.webmanifest':'application/manifest+json','.png':'image/png'};
const server=createServer(async(req,res)=>{
    try{
        const pathname=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
        const file=resolve(root,'.'+(pathname==='/'?'/index.html':pathname)),rel=relative(root,file);
        if(req.method!=='GET'||rel.startsWith('..')||!rel){res.writeHead(404).end();return;}
        const b=await readFile(file);res.writeHead(200,{'content-type':mime[extname(file)]??'application/octet-stream'}).end(b);
    }catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const wait=ms=>new Promise(r=>setTimeout(r,ms));
// A stand-in for an installed worker: the app only reads its state and posts to it.
const announce=()=>{globalThis.__posted=null;dispatchEvent(new CustomEvent('wpb:update-ready',{detail:{waiting:{state:'installed',postMessage(m){globalThis.__posted=m;}}}}));};
let browser;
try{
    browser=await puppeteer.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
    const page=await browser.newPage();await page.setViewport({width:393,height:852,isMobile:true,hasTouch:true});
    const errors=[];page.on('pageerror',e=>errors.push(String(e)));
    const origin='http://127.0.0.1:'+server.address().port;
    const open=async()=>{await page.goto(origin+'/index.html',{waitUntil:'load',timeout:120000});
        await page.waitForFunction(()=>globalThis.__pursuitMounted===true,{timeout:120000});};
    await open();
    await page.waitForFunction(()=>!!document.querySelector('[data-ui-next]'),{timeout:60000});
    assert.equal(await page.evaluate(()=>globalThis.__pursuitRelease?.build),build,'index.html carries the stamped build');

    // New design: update bar and Restart.
    await page.evaluate(announce);
    await page.waitForFunction(()=>!!document.querySelector('[data-app-update] button'),{timeout:10000});
    await page.evaluate(()=>[...document.querySelectorAll('[data-app-update] button')].find(b=>/Restart/.test(b.textContent)).click());
    await page.waitForFunction(()=>globalThis.__posted?.type==='SKIP_WAITING',{timeout:5000});
    assert.equal(await page.evaluate(()=>globalThis.__pursuitUpdateRequested),true);

    // Settings › Help and about shows the build.
    await page.evaluate(()=>globalThis.__nx.go('Settings'));
    await page.waitForFunction(b=>document.body.innerText.includes('Build '+b),{timeout:20000},build);

    // Classic screens: the way back is on the first screen and works.
    await page.evaluate(()=>localStorage.setItem('pi:ui-next','0'));
    await open();
    await page.waitForFunction(()=>!!document.querySelector('[data-ui-next-return] button'),{timeout:60000});
    assert.equal(await page.evaluate(()=>!!document.querySelector('[data-ui-next]')),false,'classic screens are showing');
    await page.evaluate(announce);
    await page.waitForFunction(()=>!!document.querySelector('[data-rewrite-app-update]'),{timeout:10000});
    await Promise.all([page.waitForNavigation({waitUntil:'load',timeout:120000}),
        page.evaluate(()=>[...document.querySelectorAll('[data-ui-next-return] button')].find(b=>/new design/.test(b.textContent)).click())]);
    await page.waitForFunction(()=>globalThis.__pursuitMounted===true&&!!document.querySelector('[data-ui-next]'),{timeout:120000});
    assert.equal(await page.evaluate(()=>localStorage.getItem('pi:ui-next')),null);
    assert.deepEqual(errors,[]);
    console.log('B1124_WAY_BACK_AND_UPDATE',JSON.stringify({build,updateBar:true,restartPostsSkipWaiting:true,settingsBuild:true,classicWayBack:true,classicUpdateCard:true}));
}finally{await browser?.close();await new Promise(r=>server.close(r));}
