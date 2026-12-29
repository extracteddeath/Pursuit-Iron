import {createServer} from 'node:http';import {readFile} from 'node:fs/promises';import {extname,join} from 'node:path';
import puppeteer from 'puppeteer-core';
const root=new URL('../../',import.meta.url).pathname;
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.woff2':'font/woff2','.svg':'image/svg+xml'};
const server=createServer(async(req,res)=>{try{const p=join(root,decodeURIComponent(new URL(req.url,'http://x').pathname)),b=await readFile(p);res.writeHead(200,{'Content-Type':types[extname(p)]??'application/octet-stream'});res.end(b);}catch{res.writeHead(404);res.end();}});
await new Promise(r=>server.listen(8784,'127.0.0.1',r));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,protocolTimeout:0,args:['--no-sandbox','--disable-dev-shm-usage']});
const p=await b.newPage();await p.setViewport({width:393,height:852,deviceScaleFactor:2,isMobile:true,hasTouch:true});
await p.goto('http://127.0.0.1:8784/ui-next/dev.html?today=2026-12-14&theme=ember&mode=dark');
await p.waitForFunction(()=>document.documentElement.dataset.devReady==='1',{timeout:240000,polling:500});
await p.evaluate(()=>globalThis.__nx.go('Main'));await new Promise(r=>setTimeout(r,5000));
console.log('CHAIN',await p.evaluate(()=>{const o=[];for(let e=document.querySelector('.nx-nav .bar');e;e=e.parentElement){const c=getComputedStyle(e);o.push([e.tagName,e.className,...['backdropFilter','filter','opacity','willChange','mixBlendMode','maskImage','clipPath','viewTransitionName','isolation','contain','zIndex','position','overflow','transform','backgroundColor'].map(k=>k+'='+c[k]).filter(x=>!/=(none|1|auto|normal|visible|static)$/.test(x))].join(' '));}return o.join('\n');}));
const box=await p.$eval('.nx-nav .bar',e=>{const r=e.getBoundingClientRect();return {x:r.x+110,y:r.y+2,width:200,height:10};});
const spread=async()=>{const d=await p.screenshot({clip:box,encoding:'base64'});return p.evaluate(async d=>{const i=new Image();i.src='data:image/png;base64,'+d;await i.decode();const c=document.createElement('canvas');c.width=i.width;c.height=i.height;const x=c.getContext('2d');x.drawImage(i,0,0);const a=x.getImageData(0,0,i.width,i.height).data;let m=0;for(let y=0;y<i.height;y++)for(let k=1;k<i.width;k++){const q=(y*i.width+k)*4;m=Math.max(m,Math.abs(a[q]-a[q-4]));}return m;},d);};
await p.evaluate(()=>{const s=document.createElement('div');s.style.cssText='position:absolute;left:0;right:0;font:16px sans-serif;color:#fff;top:0;z-index:0';s.id='probe';s.textContent='BUSY WORDS BEHIND '.repeat(400);document.querySelector('.nx-scroll').appendChild(s);});
await new Promise(r=>setTimeout(r,500));
console.log('BLUR as is',await spread());
const tries={'webkit off':()=>{document.querySelector('.nx-nav .bar').style.webkitBackdropFilter='';document.querySelector('.nx-nav .bar').style.backdropFilter='blur(32px)';},
 'no radius':()=>{document.querySelector('.nx-nav .bar').style.borderRadius='0';},'20px':()=>{document.querySelector('.nx-nav .bar').style.backdropFilter='blur(20px)';},
 'no shadow':()=>{document.querySelector('.nx-nav .bar').style.boxShadow='none';},'nav z':()=>{document.querySelector('.nx-nav').style.zIndex='auto';},
 'body isolate':()=>{document.querySelector('.nx').style.isolation='isolate';},'clear bg':()=>{document.querySelector('.nx-nav .bar').style.background='transparent';}};
for(const [n,f] of Object.entries(tries)){await p.evaluate(f);await new Promise(r=>setTimeout(r,400));console.log('BLUR + '+n,await spread());}
await b.close();server.close();
