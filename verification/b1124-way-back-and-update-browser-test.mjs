// Build 1124 (Haiden, Dec 21): the app must never strand the lifter.
// Real app (index.html, bundled), fresh device profile:
//  - the new design shows "App update ready" with Restart when a release waits,
//    and Restart hands control to the waiting worker (SKIP_WAITING);
//    the bar follows the theme and swipes away until the app is next opened;
//  - Settings › Help and about shows the running build;
//  - the classic screens are no longer a choice; an old stored choice is cleared.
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

    // This page's own worker settles first: taking the page over makes the app
    // look again for a waiting release, and the stand-in below isn't one it finds.
    await page.evaluate(async()=>{const sw=navigator.serviceWorker;await sw.ready;for(let i=0;i<50&&!sw.controller;i++)await new Promise(r=>setTimeout(r,100));});await wait(300);

    // New design: update bar and Restart.
    await page.evaluate(announce);
    await page.waitForFunction(()=>!!document.querySelector('[data-app-update] button'),{timeout:10000});

    // The bar takes the theme's own colors, dark on dark and light on light, and
    // a swipe puts it away; opening the app again brings the way to update back.
    const light=()=>page.evaluate(()=>{const c=document.createElement('canvas').getContext('2d'),lum=v=>{c.fillStyle=v;c.fillRect(0,0,1,1);const [r,g,b]=c.getImageData(0,0,1,1).data;return (r*3+g*6+b)/2550;};
        const s=getComputedStyle(document.querySelector('.nx-snack'));return {bar:lum(s.backgroundColor),text:lum(s.color)};});
    const was=await page.evaluate(()=>document.querySelector('[data-ui-next]').dataset.mode);
    for(const mode of ['dark','light']){
        await page.evaluate(m=>{document.querySelector('[data-ui-next]').dataset.mode=m;},mode);
        const l=await light();assert.ok(mode==='dark'?l.bar<.35&&l.text>.8:l.bar>.8&&l.text<.2,mode+' '+JSON.stringify(l));
    }
    await page.evaluate(m=>{document.querySelector('[data-ui-next]').dataset.mode=m;},was);
    const swipe=async dx=>{const b=await page.evaluate(()=>{const r=document.querySelector('.nx-snack span').getBoundingClientRect();return {x:r.x+20,y:r.y+r.height/2};});
        await page.mouse.move(b.x,b.y);await page.mouse.down();await page.mouse.move(b.x+dx/2,b.y,{steps:4});await wait(200);await page.mouse.move(b.x+dx,b.y,{steps:4});await page.mouse.up();};
    await swipe(24);await wait(300);
    assert.ok(await page.evaluate(()=>!!document.querySelector('[data-app-update] button')),'a small nudge keeps the bar');
    await swipe(180);
    await page.waitForFunction(()=>!document.querySelector('[data-app-update]'),{timeout:3000});
    await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));await wait(200);
    await page.evaluate(announce);
    await page.waitForFunction(()=>!!document.querySelector('[data-app-update] button'),{timeout:5000});
    await page.evaluate(()=>[...document.querySelectorAll('[data-app-update] button')].find(b=>/Restart/.test(b.textContent)).click());
    await page.waitForFunction(()=>globalThis.__posted?.type==='SKIP_WAITING',{timeout:5000});
    assert.equal(await page.evaluate(()=>globalThis.__pursuitUpdateRequested),true);

    // Settings › Help and about shows the build.
    await page.evaluate(()=>globalThis.__nx.go('Settings'));
    await page.waitForFunction(b=>document.body.innerText.includes('Build '+b),{timeout:20000},build);

    // The classic screens are no longer a choice: an old stored choice is
    // cleared and the new design still opens.
    await page.evaluate(()=>localStorage.setItem('pi:ui-next','0'));
    await open();
    await page.waitForFunction(()=>!!document.querySelector('[data-ui-next]'),{timeout:60000});
    assert.equal(await page.evaluate(()=>localStorage.getItem('pi:ui-next')),null);
    assert.doesNotMatch(await page.evaluate(()=>{globalThis.__nx.go('Settings');return document.body.innerText;}),/Classic screens/);
    assert.deepEqual(errors,[]);
    console.log('B1124_WAY_BACK_AND_UPDATE',JSON.stringify({build,updateBar:true,updateBarSwipes:true,restartPostsSkipWaiting:true,settingsBuild:true,classicChoiceRemoved:true}));
}finally{await browser?.close();await new Promise(r=>server.close(r));}
