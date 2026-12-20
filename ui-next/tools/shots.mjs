// Local screenshots of ui-next against the real engine.
//   CHROME_BIN=/usr/bin/google-chrome node ui-next/tools/shots.mjs [outDir]
// Serves the repo, opens ui-next/dev.html in a fresh browser context per
// width/theme (fresh IndexedDB, so every run seeds the same program), walks
// Today → Review → 45-minute review, and saves PNGs. No CI needed.
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import {extname,resolve,join} from 'node:path';
import puppeteer from 'puppeteer-core';

const root=resolve(new URL('../..',import.meta.url).pathname),out=resolve(process.argv[2]??'ui-next-shots');
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2'};
const server=createServer(async(req,res)=>{
    try{const path=join(root,decodeURIComponent(new URL(req.url,'http://x').pathname));
        if(!path.startsWith(root))throw 0;
        const body=await readFile(path);res.writeHead(200,{'Content-Type':types[extname(path)]??'application/octet-stream','Cache-Control':'no-store'});res.end(body);}
    catch{res.writeHead(404);res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
await mkdir(out,{recursive:true});
const base='http://127.0.0.1:'+server.address().port+'/ui-next/dev.html?today=2026-12-14';
const browser=await puppeteer.launch({executablePath:process.env.CHROME_BIN??'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
const full=async(page,name)=>{
    await page.evaluate(()=>{const m=document.querySelector('.nx-main');if(!m)return;m.style.height=m.scrollHeight+'px';m.style.overflow='visible';
        for(const el of [document.querySelector('.nx'),document.getElementById('root'),document.body,document.documentElement]){el.style.height='auto';el.style.overflow='visible';}
        const n=document.querySelector('.nx-nav');if(n)n.style.position='static';});
    const vp=page.viewport(),hgt=await page.evaluate(()=>Math.ceil(document.querySelector('.nx').getBoundingClientRect().height));
    await page.setViewport({...vp,height:Math.max(vp.height,hgt)});await new Promise(r=>setTimeout(r,200));
    await page.screenshot({path:join(out,name+'.png')});
    await page.setViewport(vp);
    await page.evaluate(()=>{for(const el of [document.querySelector('.nx-main'),document.querySelector('.nx'),document.getElementById('root'),document.body,document.documentElement]){if(el){el.style.height='';el.style.overflow='';}}
        const n=document.querySelector('.nx-nav');if(n)n.style.position='';});
};
try{
    for(const [w,h,theme,mode] of [[393,852,'ember','light'],[393,852,'ember','dark'],[320,640,'ember','light'],[393,852,'sage','light'],[840,1000,'ember','light'],[1280,800,'ember','dark']]){
        const ctx=await browser.createBrowserContext(),page=await ctx.newPage();
        const errors=[];page.on('pageerror',e=>errors.push(String(e)));
        await page.setViewport({width:w,height:h,deviceScaleFactor:2,isMobile:w<840,hasTouch:w<840});
        await page.goto(base+'&theme='+theme+'&mode='+mode);await page.waitForSelector('html[data-dev-ready="1"]',{timeout:60000});
        const tag=w+'-'+theme+'-'+mode;
        await page.evaluate(()=>document.fonts.ready);
        await full(page,'today-'+tag);
        await page.click('[aria-label^="Session options"]');await page.waitForSelector('.nx-sheet');
        await page.screenshot({path:join(out,'menu-'+tag+'.png')});
        await page.click('.nx-scrim');
        await page.click('[data-today-primary="start"]');await page.waitForSelector('[data-prep-start]');
        for(const el of await page.$$('[data-calibration]'))await el.type('50');
        await page.waitForFunction(()=>{const b=document.querySelector('[data-prep-start]');return b.dataset.prepMinutes==='full'&&!b.disabled;},{timeout:20000});
        await full(page,'prep-'+tag);
        const [chip]=await page.$$('xpath/.//button[@role="radio"][.//span[contains(.,"45 min")]]');await chip.click();
        await page.waitForFunction(()=>{const b=document.querySelector('[data-prep-start]');return b.dataset.prepMinutes==='45'&&!b.disabled;},{timeout:20000});
        await full(page,'prep45-'+tag);
        if(errors.length)throw Error(tag+' page errors: '+errors.join('\n'));
        console.log('UI_NEXT_SHOTS',tag,'ok');
        await ctx.close();
    }
}finally{await browser.close();server.close();}
