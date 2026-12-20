// Generate a local, self-contained comparison from actual PNGs.
// Usage: node rewrite-engine/compare-definitive-screens.mjs manifest.json comparison.html
// Do not commit the private designer PNGs, manifest paths, or resulting report.
import {readFile,writeFile} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';
const VERSION='1797152022-1eaf';
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const need=(ok,message)=>{if(!ok)throw Error(message);};
const integer=v=>Number.isInteger(v)&&v>0;
const hex=(v,n)=>typeof v==='string'&&v.length===n&&/^[a-f0-9]+$/i.test(v);
const [manifestPath,outputPath]=process.argv.slice(2);
need(manifestPath&&outputPath,'Provide manifest.json and local comparison.html');
const manifest=JSON.parse(await readFile(manifestPath,'utf8'));
need(manifest.prototypeVersion===VERSION,'Wrong definitive prototype revision');
need(hex(manifest.prototypeArchiveSha256,64)&&manifest.prototypeArchiveSha256.toLowerCase()==='0472b4c5641073328c1d38815ba183fc067a8846f4ef54963ee3036b02c2f31c','Wrong definitive archive digest');
need(hex(manifest.implementationSha,40),'Require exact implementation commit');
need(Array.isArray(manifest.pairs)&&manifest.pairs.length>0,'No matched screenshot pairs');
const keys=new Set(),sections=[];
async function load(asset,viewport,role){
    need(asset&&typeof asset.path==='string'&&Number.isFinite(asset.dpr)&&asset.dpr>0,role+': path and pixel ratio required');
    const bytes=await readFile(resolve(dirname(manifestPath),asset.path));
    need(bytes.length>33&&bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))&&bytes.toString('ascii',12,16)==='IHDR',role+': PNG required');
    const w=bytes.readUInt32BE(16),h=bytes.readUInt32BE(20);
    need(w===Math.round(viewport.width*asset.dpr)&&h===Math.round(viewport.height*asset.dpr),role+': logical viewport mismatch; no cropping or stretching');
    const sha=createHash('sha256').update(bytes).digest('hex');
    need(hex(asset.sha256,64)&&sha===asset.sha256.toLowerCase(),role+': screenshot digest mismatch');
    return {w,h,sha,src:'data:image/png;base64,'+bytes.toString('base64')};
}
for(const pair of manifest.pairs){
    const {screen,state,palette,viewport,prototype,rewrite}=pair;
    need([screen,state,palette].every(x=>typeof x==='string'&&x.trim()),'Screen, state and palette are required');
    need(viewport&&integer(viewport.width)&&integer(viewport.height),'Logical viewport required');
    const key=JSON.stringify([screen,state,palette,viewport.width,viewport.height]);
    need(!keys.has(key),'Duplicate comparison: '+key);keys.add(key);
    need(typeof prototype?.board==='string'&&prototype.board.trim(),'Require definitive board/state identifier');
    need(rewrite?.commit===manifest.implementationSha&&integer(rewrite.workflowRun)&&integer(rewrite.artifactId),'Require actual exact-head run and artifact provenance');
    const p=await load(prototype,viewport,'Prototype'),r=await load(rewrite,viewport,'Rewrite');
    need(p.sha!==r.sha,'Identical files cannot establish independent implementation capture');
    const figure=(name,a,meta)=>'<figure><figcaption>'+esc(name)+'</figcaption><img alt="'+esc(name+' '+screen+' '+state)+'" width="'+viewport.width+'" height="'+viewport.height+'" src="'+a.src+'"><small>'+esc(meta)+'<br>SHA-256 '+esc(a.sha)+'</small></figure>';
    sections.push('<section><h2>'+esc(screen)+' — '+esc(state)+'</h2><p>'+esc(palette)+' · '+viewport.width+' × '+viewport.height+' CSS px</p><div class="pair">'+figure('Definitive prototype',p,prototype.board)+figure('Implemented rewrite',r,'Workflow '+rewrite.workflowRun+' · artifact '+rewrite.artifactId)+'</div><p class="review">Visual verdict: pending independent review. Compare layout, type, spacing, controls, states, palette, and task efficiency. Matching dimensions do not establish acceptance.</p></section>');
}
const html='<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Pursuit Iron · Prototype comparison</title><style>*{box-sizing:border-box}body{font:16px system-ui,sans-serif;margin:0;padding:24px;background:#f1f2f4;color:#202124}main{max-width:1600px;margin:auto}h1{font-size:26px}h2{font-size:20px}section{background:white;padding:20px;margin:20px 0;border:1px solid #d8dade;border-radius:12px}.pair{display:flex;gap:20px;overflow:auto;align-items:flex-start}figure{margin:0;flex:none}figcaption{font-weight:650;margin:0 0 8px}img{display:block;border:1px solid #aaa;box-sizing:content-box}small{display:block;max-width:340px;overflow-wrap:anywhere;margin-top:8px;color:#555}.review{border-top:1px solid #ddd;padding-top:12px}code{overflow-wrap:anywhere}</style><main><h1>Pursuit Iron · Prototype comparison</h1><p>Definitive version '+VERSION+' · implementation <code>'+esc(manifest.implementationSha)+'</code></p><p>Independent source screenshots, displayed at the same logical pixel size. No automatic visual approval.</p>'+sections.join('')+'</main></html>';
await writeFile(outputPath,html,{flag:'wx'});
console.log('Wrote '+sections.length+' provenance-bound side-by-side comparison(s). Visual review pending.');
