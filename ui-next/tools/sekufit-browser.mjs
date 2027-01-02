// Local test server. Run with --android SERIAL to open an authorized Android
// device's browser over adb reverse, or open the printed URL on the same host.
// Each run has its own origin. Never uses a published site or training profile.
import {createServer} from 'node:http';
import {readFile,realpath} from 'node:fs/promises';
import {extname,resolve,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';

const [mode='cycle',flag,serial]=process.argv.slice(2);
if(!['manual','cycle','taper','short','peak'].includes(mode)||flag&&(flag!=='--android'||!serial))
    throw Error('Use node ui-next/tools/sekufit-browser.mjs [manual|cycle|taper|short|peak] [--android SERIAL]');
const root=await realpath(fileURLToPath(new URL('../../',import.meta.url)));
const types={'.js':'text/javascript','.mjs':'text/javascript','.woff2':'font/woff2','.woff':'font/woff','.css':'text/css','.json':'application/json'};
const key=randomUUID();
const runner=`<script type="module">
let finished=false;
async function report(message){
    if(message.startsWith('PASS '))await new Promise(res=>setTimeout(res,1500));
    if(finished)return;
    if(message.startsWith('PASS ')||message.startsWith('FAIL '))finished=true;
    try{await fetch('/result/${key}',{method:'POST',body:String(message)})}
    catch(e){console.error('Test report failed',e)}
}
window.addEventListener('error',e=>report('FAIL '+e.message));
window.addEventListener('unhandledrejection',e=>report('FAIL '+e.reason));
try{
    const {exerciseApp}=await import('./tools/sekufit-live.mjs');
    await report('Browser '+navigator.userAgent+' '+innerWidth+'x'+innerHeight);
    await exerciseApp({mode:'${mode}',report});
}catch(e){await report('FAIL '+e+' '+e.stack)}
</script>`;
const html=(await readFile(resolve(root,'ui-next/dev.html'),'utf8')).replace('<script type="module" src="./dev.mjs"></script>',runner);
const adb=(...args)=>execFileSync('adb',['-s',serial,...args],{encoding:'utf8'}).trim();
let androidPort,origin,closed=false;
const timeout=setTimeout(()=>finish(1,'Test timed out'),1800000);
function finish(status,reason){
    if(closed)return;
    closed=true;
    console.log(reason);
    clearTimeout(timeout);
    if(androidPort)try{adb('reverse','--remove','tcp:'+androidPort);}catch{console.error('Could not remove the test port');}
    server.close();
    process.exitCode=status;
}
const server=createServer(async(req,res)=>{
    try{
        if('http://'+req.headers.host!==origin)throw Error('Invalid test origin');
        const url=new URL(req.url,origin);
        if(req.method==='POST'&&url.pathname==='/result/'+key&&req.headers.origin===origin){
            let msg='';
            for await(const chunk of req){msg+=chunk;if(msg.length>4096)throw Error('Oversized report');}
            res.end('ok');
            if(/^(PASS|FAIL) /.test(msg))finish(msg.startsWith('PASS')?0:1,msg);
            else console.log(msg);
            return;
        }
        if(req.method!=='GET')throw Error('Unexpected request');
        if(url.pathname==='/ui-next/dev.html'&&url.searchParams.get('test')===key){
            res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});res.end(html);return;
        }
        const path=await realpath(resolve(root,'.'+decodeURIComponent(url.pathname)));
        const mime=types[extname(path)];
        if(!mime||!['ui-next','rewrite-engine','vendor','modules'].some(dir=>path.startsWith(resolve(root,dir)+sep))&&path!==resolve(root,'app.css'))
            throw Error('Unknown asset');
        const bytes=await readFile(path);
        res.writeHead(200,{'Content-Type':mime});res.end(bytes);
    }catch{console.error('Asset refused',req.url.split('?')[0]);res.writeHead(404);res.end();}
});
process.once('SIGINT',()=>finish(130,'Interrupted'));
process.once('SIGTERM',()=>finish(143,'Stopped'));
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
try{
    const port=server.address().port;
    if(serial){
        if(adb('get-state')!=='device')throw Error('Android device unavailable');
        androidPort=Number(adb('reverse','tcp:0','tcp:'+port));
        if(!androidPort)throw Error('Android port unavailable');
    }
    origin='http://127.0.0.1:'+(androidPort||port);
    const url=origin+'/ui-next/dev.html?noboot&empty&today=2027-01-01&test='+key;
    console.log(url);
    if(serial)adb('shell','am','start','-a','android.intent.action.VIEW','-d',"'"+url+"'");
}catch(e){finish(1,e.message);}
