import {createServer} from 'node:http';import {readFile,writeFile} from 'node:fs/promises';import {extname,resolve,join} from 'node:path';
import puppeteer from 'puppeteer-core';
const root=resolve(new URL('../..',import.meta.url).pathname);
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.woff2':'font/woff2'};
const server=createServer(async(req,res)=>{try{const p=join(root,decodeURIComponent(new URL(req.url,'http://x').pathname));const body=await readFile(p);res.writeHead(200,{'Content-Type':types[extname(p)]??'application/octet-stream'});res.end(body);}catch{res.writeHead(404);res.end();}});
await new Promise(r=>server.listen(Number(process.env.PORT??0),'127.0.0.1',r));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,protocolTimeout:0,userDataDir:process.env.PROFILE??undefined,args:['--no-sandbox']});
const p=await b.newPage();const logs=[];p.on('console',m=>{logs.push(m.text());if(m.text().startsWith('SIM'))console.log(m.text());});p.on('pageerror',e=>logs.push('ERR '+e));
await p.goto('http://127.0.0.1:'+server.address().port+'/ui-next/dev.html?today=2026-12-14&history='+(process.argv[2]??6));
await p.waitForFunction(()=>document.documentElement.dataset.devReady==='1'||document.body.textContent.includes('DEV BOOT FAILED'),{timeout:0,polling:2000});
const failed=await p.evaluate(()=>document.body.textContent.includes('DEV BOOT FAILED')?document.body.textContent:null);if(failed){console.log(failed.slice(0,3000));process.exit(1);}
const out=await p.evaluate(async()=>{const d=__dev,s=d.session;const r=await s.read();const w=r.workspaceRevision;
  const res={screen:r};
  for(const [k,f] of Object.entries({history:()=>s.readHistory({workspaceRevision:w}),perf:()=>s.readPerformanceDashboard({workspaceRevision:w}),
     strength:()=>s.readStrengthDashboard({workspaceRevision:w}),gyms:()=>s.readGymDashboard({workspaceRevision:w}),profile:()=>s.readProfileDashboard({workspaceRevision:w}),
     injury:()=>s.readInjuryDashboard({workspaceRevision:w}),freestyle:()=>s.readFreestyleDashboard({workspaceRevision:w}),search:()=>s.readWorkoutSearch({workspaceRevision:w,query:'bench'}),
     compare:()=>s.comparePlan({workspaceRevision:w}),volume:()=>s.readVolumeExperiment({workspaceRevision:w}),notes:()=>s.readArchivedNoteInventory({workspaceRevision:w})})){
     try{res[k]=await f();}catch(e){res[k]={error:String(e)};}}
  // Start the next workout and log a few rows, for logger fixtures.
  try{
    let x=await s.read();const ex=x.view.nextSession.session.exercises;
    const cal=ex.filter(e=>e.prescription?.loadStatus==='calibration_or_verified_history_required').map(e=>({slotId:e.slotId,load:50}));
    res.activeStart=await s.reviewStart({workspaceRevision:x.workspaceRevision,calibrations:cal});
    await s.acceptStart({});
    for(let k=0;k<3;k++){x=await s.read();const w=x.view.activeWorkout,row=w.rows.find(r=>r.status==='pending'),t=row.issuedTarget;
      await s.event({workspaceRevision:x.workspaceRevision,workoutRevision:w.revision,type:'complete',rowId:row.id,
        actual:{load:t.load,unit:t.unit,reps:Array.isArray(t.reps)?t.reps[1]:t.reps,rir:row.kind==='warmup'?null:2,...(row.kind==='warmup'?{}:{rirSource:'reported'})}});}
    res.active=await s.read();
    const w=res.active.view.activeWorkout,slot=w.rows.find(r=>r.status==='pending')?.identity.slotId;
    for(const [k,f] of Object.entries({advice:()=>s.reviewWorkoutAdvice({workspaceRevision:res.active.workspaceRevision,workoutRevision:w.revision,slotId:slot}),
      alternatives:()=>s.readExerciseAlternatives({workspaceRevision:res.active.workspaceRevision,slotId:slot}),
      liveAdd:()=>s.readLiveAdditionOptions({workspaceRevision:res.active.workspaceRevision,workoutRevision:w.revision}),
      equipment:()=>s.readWorkoutEquipment({workspaceRevision:res.active.workspaceRevision,workoutRevision:w.revision}),
      exNotes:()=>s.readExerciseNotes({workspaceRevision:res.active.workspaceRevision,exerciseId:w.rows[0].identity.exerciseId}),
      woNotes:()=>s.readWorkoutNotes({workspaceRevision:res.active.workspaceRevision,workoutId:w.workoutId})}))
      {try{res[k]=await f();}catch(e){res[k]={error:String(e)};}}
  }catch(e){res.activeError=String(e.stack||e);}
  return res;});
for(const [k,v] of Object.entries(out))await writeFile('/tmp/fx-'+k+'.json',JSON.stringify(v));
console.log(Object.entries(out).map(([k,v])=>k+':'+(v?.status??v?.reason??'?')+':'+JSON.stringify(v).length).join('\n'));
console.log(logs.filter(l=>/ERR|Error/.test(l)).slice(0,5).join('\n'));
await b.close();server.close();
