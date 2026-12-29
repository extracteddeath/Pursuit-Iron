import {createServer} from 'node:http';import {readFile} from 'node:fs/promises';import {extname,join} from 'node:path';
import puppeteer from 'puppeteer-core';
const root=new URL('../../',import.meta.url).pathname;
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.woff2':'font/woff2','.svg':'image/svg+xml'};
const server=createServer(async(req,res)=>{try{const p=join(root,decodeURIComponent(new URL(req.url,'http://x').pathname)),b=await readFile(p);res.writeHead(200,{'Content-Type':types[extname(p)]??'application/octet-stream'});res.end(b);}catch{res.writeHead(404);res.end();}});
await new Promise(r=>server.listen(8784,'127.0.0.1',r));

const meas=`async d=>{const i=new Image();i.src='data:image/png;base64,'+d;await i.decode();const c=document.createElement('canvas');c.width=i.width;c.height=i.height;const x=c.getContext('2d');x.drawImage(i,0,0);const a=x.getImageData(0,0,i.width,i.height).data;let m=0;for(let y=0;y<i.height;y++)for(let k=1;k<i.width;k++){const q=(y*i.width+k)*4;m=Math.max(m,Math.abs(a[q]-a[q-4]));}return m;}`;
const simple='<body style="margin:0;background:#fff"><div style="font:20px sans-serif;width:393px">'+'BLACK TEXT behind here '.repeat(90)+'</div><div id="g" style="position:fixed;left:20px;top:300px;width:300px;height:100px;backdrop-filter:blur(32px)"></div></body>';
for(const [an,args] of Object.entries({soft:[],angle:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--enable-gpu-rasterization']})){
 const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,protocolTimeout:0,args:['--no-sandbox','--disable-dev-shm-usage',...args]});
 for(const [vn,v] of Object.entries({plain:{},dsf2:{deviceScaleFactor:2},mobile:{isMobile:true,hasTouch:true},both:{deviceScaleFactor:2,isMobile:true,hasTouch:true}})){
  const p=await b.newPage();await p.setViewport({width:393,height:852,...v});await p.setContent(simple);await new Promise(r=>setTimeout(r,500));
  const d=await p.screenshot({clip:{x:60,y:320,width:200,height:50},encoding:'base64'});console.log('BLUR simple',an,vn,await p.evaluate('('+meas+')('+JSON.stringify(d)+')'));
  const f=await p.screenshot({encoding:'base64'});console.log('BLUR simple full',an,vn,f.length);await p.close();
 }
 for(const [vn,v] of Object.entries({plain:{},both:{deviceScaleFactor:2,isMobile:true,hasTouch:true}})){
  const p=await b.newPage();await p.setViewport({width:393,height:852,...v});
  await p.goto('http://127.0.0.1:8784/ui-next/dev.html?today=2026-12-14&theme=ember&mode=dark');
  await p.waitForFunction(()=>document.documentElement.dataset.devReady==='1',{timeout:240000,polling:500});
  await p.evaluate(()=>globalThis.__nx.go('Main'));await new Promise(r=>setTimeout(r,4000));
  await p.evaluate(()=>{const s=document.createElement('div');s.style.cssText='position:absolute;left:0;right:0;font:16px sans-serif;color:#fff;top:0;z-index:0';s.textContent='BUSY WORDS BEHIND '.repeat(400);document.querySelector('.nx-scroll').appendChild(s);});await new Promise(r=>setTimeout(r,400));
  const spread=async()=>{const box=await p.$eval('.nx-nav .bar',e=>{const r=e.getBoundingClientRect();return {x:r.x+110,y:r.y+2,width:200,height:8};});const d=await p.screenshot({clip:box,encoding:'base64'});return p.evaluate('('+meas+')('+JSON.stringify(d)+')');};
  console.log('BLUR app',an,vn,await spread());
  await p.evaluate(()=>{const g=document.createElement('div');g.id='g';g.style.cssText='position:fixed;left:0;right:0;bottom:0;height:120px;z-index:99;backdrop-filter:blur(32px)';document.body.appendChild(g);});await new Promise(r=>setTimeout(r,400));
  console.log('BLUR app + body glass',an,vn,await spread());
  await p.evaluate(()=>{document.querySelector('#g').remove();const n=document.querySelector('.nx-frame');const g=document.createElement('div');g.id='g';g.style.cssText='position:absolute;left:0;right:0;bottom:0;height:120px;z-index:99;backdrop-filter:blur(32px)';n.appendChild(g);});await new Promise(r=>setTimeout(r,400));
  console.log('BLUR app + frame glass',an,vn,await spread());await p.close();
 }
 await b.close();}
server.close();
