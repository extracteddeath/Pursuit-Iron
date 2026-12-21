// Local-only mounted acceptance of the real Data board against a disposable
// browser workspace. No demo rows or production storage.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,relative,extname} from 'node:path';
import puppeteer from 'puppeteer-core';
const root=resolve('.');
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.woff2':'font/woff2','.svg':'image/svg+xml'};
const server=createServer(async(req,res)=>{
    try{
        const pathname=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
        const file=resolve(root,'.'+pathname),rel=relative(root,file);
        if(req.method!=='GET'||rel.startsWith('..')||!rel){res.writeHead(404).end();return;}
        const b=await readFile(file);res.writeHead(200,{'content-type':mime[extname(file)]??'application/octet-stream'}).end(b);
    }catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try{
    browser=await puppeteer.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
    const page=await browser.newPage();await page.setViewport({width:393,height:852,isMobile:true,hasTouch:true});
    const origin='http://127.0.0.1:'+server.address().port;
    await page.goto(origin+'/ui-next/dev.html?empty&today=2026-12-15',{waitUntil:'load'});
    await page.waitForFunction(()=>document.documentElement.dataset.devReady==='1'&&!!globalThis.__nx,{timeout:120000});
    const before=await page.evaluate(async()=>{
        const d=globalThis.__dev,s=d.session;
        // Actual reviewed reference import, no fabricated native workouts.
        const csv='date,workout,program,exercise,set,kind,status,load,unit,reps,rir,rpe_source\r\n2026-12-10,old-reference,Imported,Curl,1,working,performed,20,kg,8,,\r\n';
        // A cold-start command can still be in flight just after devReady; wait it out
        // exactly as ui-next/app.js and board.js do, never accepting another outcome.
        const settle=async fn=>{let x;for(let i=0;i<40;i++){x=await fn();if(x?.reason!=='TRAINING_COMMAND_PENDING')return x;await new Promise(res=>setTimeout(res,150));}return x;};
        const q={workspaceRevision:(await settle(()=>s.read())).workspaceRevision,csv};
        const r=await settle(()=>s.reviewCsvHistoryImport(q));
        if(r.status!=='csv_history_import_review')throw Error(JSON.stringify(r));
        const a=await s.acceptCsvHistoryImport({...q,fingerprint:r.approvalFingerprint,accepted:true});
        if(a.status!=='csv_history_import_committed')throw Error(JSON.stringify(a));
        const w=await d.store.read();
        globalThis.__nx.go('Data');
        return {revision:w.revision,workspace:JSON.stringify(w)};
    });
    await page.waitForFunction(()=>document.querySelector('[data-route="Data"]')&&[...document.querySelectorAll('button')].some(b=>b.textContent.includes('Export history as CSV')));
    // Capture the real Blob at the browser download boundary, not a mock
    // engine response. Existing visual layout and action remain unchanged.
    await page.evaluate(()=>{
        globalThis.__dataExports=[];
        const original=URL.createObjectURL.bind(URL);
        URL.createObjectURL=blob=>{globalThis.__dataExports.push(blob);return original(blob);};
    });
    const click=()=>page.evaluate(()=>[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Export history as CSV')).click());
    await click();
    await page.waitForFunction(()=>globalThis.__dataExports.length===1);
    const bytes=await page.evaluate(()=>globalThis.__dataExports[0].text());
    assert.equal(bytes,'date,workout,program,exercise,set,kind,status,load,unit,reps,rir,rpe_source\r\n');
    const after=await page.evaluate(async()=>JSON.stringify(await globalThis.__dev.store.read()));
    assert.equal(after,before.workspace);
    console.log('M3E_DATA_BOARD_CSV',JSON.stringify({actualBoard:true,actualEngine:true,emptyNativeHeader:true,referenceExcluded:true,sourceUnchanged:true}));
}finally{await browser?.close();await new Promise(r=>server.close(r));}
