import puppeteer from 'puppeteer-core';
const page='<body style="margin:0;background:#fff"><div style="font:20px sans-serif;width:300px">'+'BLACK TEXT behind here '.repeat(40)+'</div><div style="position:fixed;left:20px;top:40px;width:200px;height:100px;backdrop-filter:blur(32px)"></div></body>';
for(const [name,args] of Object.entries({soft:[],angle:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'],vulkan:['--use-gl=angle','--use-angle=swiftshader-webgl','--ignore-gpu-blocklist']})){
 const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage',...args]});
 try{const p=await b.newPage();await p.setViewport({width:393,height:400});await p.setContent(page);await new Promise(r=>setTimeout(r,500));
 const png=await p.screenshot({clip:{x:60,y:60,width:100,height:50},encoding:'base64'});
 const spread=await p.evaluate(async d=>{const i=new Image();i.src='data:image/png;base64,'+d;await i.decode();const c=document.createElement('canvas');c.width=i.width;c.height=i.height;const x=c.getContext('2d');x.drawImage(i,0,0);const a=x.getImageData(0,0,i.width,i.height).data;let lo=255,hi=0;for(let k=0;k<a.length;k+=4){lo=Math.min(lo,a[k]);hi=Math.max(hi,a[k]);}return [lo,hi];},png);
 console.log('BLUR '+name,JSON.stringify(spread),await b.version());}catch(e){console.log('BLUR '+name,e.message);}await b.close();}
