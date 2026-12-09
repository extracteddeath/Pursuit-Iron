import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import puppeteer from 'puppeteer-core';
const fixturePath=process.env.PURSUIT_WAVE_RESTORATION_FIXTURE;
assert.ok(fixturePath,'actual source fixture required');
const fixture=JSON.parse(await readFile(fixturePath,'utf8')),root=resolve('.');
const screenshotDir=process.env.PURSUIT_UI_PARITY_SCREENSHOTS;
if(screenshotDir)await mkdir(screenshotDir,{recursive:true});
const server=createServer(async(req,res)=>{
    try{
        const path=new URL(req.url,'http://127.0.0.1').pathname;
        if(path==='/'){
            res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});
            res.end('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Native restoration acceptance</title><link rel="stylesheet" href="/app.css"><link rel="stylesheet" href="/modules/rewrite-training.css"><link rel="stylesheet" href="/modules/workout-machine-switch.css"><script type="importmap">{"imports":{"react":"/vendor/react.js","react/jsx-runtime":"/vendor/react-jsx-runtime.js","react-dom/client":"/vendor/react-dom-client.js","lucide-react":"/vendor/lucide-react.js"}}</script>');return;
        }
        const file=resolve(root,'.'+decodeURIComponent(path));if(!file.startsWith(root+sep))throw Error('path');
        const body=await readFile(file);
        res.writeHead(200,{'Content-Type':{'.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8'}[extname(file)]??'application/octet-stream','Cache-Control':'no-store'});res.end(body);
    }catch{res.writeHead(404);res.end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
try{
    browser=await puppeteer.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',headless:true,protocolTimeout:240000,args:['--no-sandbox','--disable-dev-shm-usage']});
    const page=await browser.newPage();await page.setViewport({width:393,height:852,deviceScaleFactor:2});
    const errors=[];page.on('pageerror',e=>errors.push(String(e?.stack??e)));
    await page.goto('http://127.0.0.1:'+server.address().port,{waitUntil:'networkidle0'});
    assert.equal(await page.evaluate(()=>[...document.querySelectorAll('link[rel="stylesheet"]')].every(e=>e.sheet)),true,'actual app styles loaded');
    if(screenshotDir)await page.exposeFunction('captureWaveRestoration',name=>page.screenshot({path:resolve(screenshotDir,name+'.png')}).then(()=>true));
    const evidence=await page.evaluate(async fixture=>{const {runMountedWaveRestoration}=await import('/rewrite-engine/browser-wave-restoration-pilot.mjs');return runMountedWaveRestoration(fixture);},fixture);
    assert.equal(evidence.actual,true);assert.deepEqual(errors,[]);
    console.log('M3E_NATIVE_WAVE_ACCESSORY_RESTORATION',JSON.stringify(evidence));
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
