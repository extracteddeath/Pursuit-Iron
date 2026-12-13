// Screenshots compiled boards driven by their own demo logic, to check the
// compile against the prototype exports.  node ui-next/tools/protoshots.mjs out Main Workout …
import {createServer} from 'node:http';import {readFile,mkdir} from 'node:fs/promises';import {extname,resolve,join} from 'node:path';
import puppeteer from 'puppeteer-core';
const root=resolve(new URL('../..',import.meta.url).pathname),[outArg,...boards]=process.argv.slice(2),out=resolve(outArg);
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.woff2':'font/woff2'};
const server=createServer(async(req,res)=>{try{const p=join(root,decodeURIComponent(new URL(req.url,'http://x').pathname));const body=await readFile(p);res.writeHead(200,{'Content-Type':types[extname(p)]??'application/octet-stream'});res.end(body);}catch{res.writeHead(404);res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));await mkdir(out,{recursive:true});
const b=await puppeteer.launch({executablePath:process.env.CHROME_BIN??'/usr/bin/google-chrome',headless:true,args:['--no-sandbox']});
try{for(const name of boards)for(const mode of (process.env.MODES??'light').split(',')){
    const p=await b.newPage();const errs=[];p.on('pageerror',e=>errs.push(String(e)));p.on('console',m=>m.type()==='error'&&errs.push(m.text()));
    const [w,hh]=(process.env.SIZE??'390x844').split('x').map(Number);
    await p.setViewport({width:w,height:hh,deviceScaleFactor:2});
    await p.goto('http://127.0.0.1:'+server.address().port+'/ui-next/tools/proto.html?board='+name+'&mode='+mode);
    await p.waitForSelector('html[data-ready="1"]');await p.evaluate(()=>document.fonts.ready);await new Promise(r=>setTimeout(r,400));
    await p.screenshot({path:join(out,name+'-'+mode+'.png')});
    console.log(name,mode,errs.length?'ERRORS '+errs.slice(0,3).join(' | '):'ok');await p.close();
}}finally{await b.close();server.close();}
