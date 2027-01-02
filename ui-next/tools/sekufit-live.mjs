// Run only from /ui-next/dev.html?noboot&empty on a disposable localhost origin.
// The browser must start with an empty workspace. No production app imports this file.
export async function exerciseApp({report,mode='cycle',shot=async()=>{}}){
    const q=new URLSearchParams(location.search);
    if(!['localhost','127.0.0.1'].includes(location.hostname)||!q.has('noboot')||!q.has('empty'))throw Error('Disposable dev origin required');
    const {openDevSession}=await import('../dev.mjs');
    const dev=await openDevSession();
    const {NextApp}=await import('../app.js');
    const {createElement:h}=await import('react'),{createRoot}=await import('react-dom/client');
    const {nextSet}=await import('../../rewrite-engine/sekufit.mjs');
    const {cycle}=await dev.session.cycleCommand();
    if(!sessionStorage.testStarted&&(cycle||dev.screen.library?.length))throw Error('Expected empty test workspace');
    sessionStorage.testStarted='1';
    const wait=ms=>new Promise(res=>setTimeout(res,ms)),find=s=>document.querySelector(s);
    const text=()=>document.body.innerText;
    const until=async(fn,why)=>{
        const t=Date.now();while(!fn()){
            if(Date.now()-t>10000)throw Error(why+' '+text().slice(0,460));
            await wait(8);
        }
    };
    const assert=(v,m)=>{if(!v)throw Error(m);};
    const button=s=>[...document.querySelectorAll('button,a,[role=button]')].find(e=>e.getClientRects().length&&s.test(e.innerText.trim())&&!e.matches(':disabled'));
    async function tap(s){
        const pick=()=>typeof s==='string'?find(s):button(s);
        await until(pick,String(s));
        const el=pick();el.scrollIntoView({block:'center'});el.click();
        await wait(24);
    }
    const fill=(s,v)=>{
        const e=find(s);if(!e)throw Error('Missing '+s);
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,String(v));
        e.dispatchEvent(new Event('input',{bubbles:true}));
    };
    const snap=async n=>{await wait(280);await shot(n);};
    const route=mode==='peak'&&cycle?'Main':mode==='manual'?'HandProgram':'ProgramLibrary';
    createRoot(find('#root')).render(h(NextApp,{session:dev.session,initial:dev.screen,initialRoute:route}));
    if(mode==='manual'){
        await until(()=>find('[data-hand-name]'),'creator');
        if(!sessionStorage.manual){
            fill('[data-hand-name]','Guided manual test');await wait(50);
            await tap('[data-hand-add]');await tap('[data-hand-pick="barbell_bench"]');await tap(/^Done$/);
            await tap('[data-hand-lift="barbell_bench"]');
            await tap('[data-step=sets] [aria-label^=More]');await tap(/^Done$/);
            await tap('[data-toggle=guided]');await tap(/^Advanced$/);
            await snap('guided');
            await tap(/direct · \+/);
            await tap('details[data-hand-volume] summary');
            await snap('balance');sessionStorage.manual='resume';location.reload();return;
        }
        await until(()=>text().includes('Picked up where'),'cold draft');
        await tap('[data-hand-save]');
        await until(()=>text().includes('Guided manual test is saved')||text().includes('Not saved'),'save');
        const ws=await dev.store.read(),ex=ws.plans[0]?.weeks[0].sessions[0].exercises;
        assert(ex?.length===2&&ex[0].sets===4&&ex[0].prescription.progressionMethod==='double','Lost manual edits '+text().slice(0,230));
        await report('PASS manual '+ex.map(x=>[x.exerciseId,x.sets,x.prescription.progressionMethod].join(' ')));
        return;
    }
    if(mode==='peak'&&cycle){
        await tap(/^Templates$/);
        await tap(/SekuFit Advanced/);
        await until(()=>button(/^Skip maxes/),'saved weight options');
        assert(!button(/^Log set$/),'template opened workout');
        await tap(/^Skip maxes/);
        await until(()=>button(/^Log set$/),'skip with open workout');
        fill('[name=load]',71);
        await tap(/^Peak$/);
        fill('input[name="barbell_bench"]',225);
        await tap(/^Update percentage targets$/);
        await until(()=>text().includes('Week 16 · 202.5 lb'),'peak estimate');
        assert(!button(/^Log set$/),'active logger took over');
        await tap(/^Train$/);
        await until(()=>button(/^Log set$/),'resume workout');
        assert(find('[name=load]').value==='71','lost draft after updating max');
        await tap(/^Peak$/);
        await until(()=>text().includes('Week 17 · 215 lb'),'peak targets');
        await tap(/^Train$/);
        assert(find('[name=load]').value==='71','lost unsaved set');
        await report('PASS template weights, skip, edit during active workout and tab switch');
        return;
    }
    if(!cycle){
        await tap(/^Templates$/);await snap('template');await tap(/SekuFit Advanced/);
        await until(()=>find('input[name="step"]'),'setup');await snap('setup');
        for(const [k,v] of Object.entries({barbell_bench:225,back_squat:315,conventional_deadlift:405,barbell_ohp:135}))fill('input[name="'+k+'"]',v);
        if(mode==='peak'||mode==='taper'){
            await tap(/^Skip maxes/);
            await until(()=>button(/^Start workout$/),'skip to training');
            assert(!Object.keys((await dev.store.read()).sekuFit.config.max).length,'skip saved maxes');
        }else await tap(/^Save SekuFit/);
    }else await tap(cycle.active?/^Resume$/:/^Open$/);
    await until(()=>find('[data-sekufit] fieldset'),'cycle');
    if(mode==='peak'){
        await tap(/^Start workout$/);
        await until(()=>button(/^Log set$/),'open logger');
        location.reload();return;
    }
    const start=cycle?.history.length??0;
    const limited=mode==='taper';
    const total=limited?1701:1707;
    for(let i=start;i<87;i++){
        const w=Math.floor(i/5)+1,d=i%5;
        globalThis.__devToday=new Date(Date.UTC(2027,0,1+7*(w-1)+(w===18?d*3:d))).toISOString().slice(0,10);
        if(i===86)await tap(/^Check date$/);
        if(i!==start||!cycle?.active){
            if(limited&&w===17&&d===4){
                await until(()=>button(/^Take a full rest day$/),'rest option');
                assert(!button(/^Start workout$/),'excess speed day available');
                await tap(/^Take a full rest day$/);
                await until(()=>text().includes('Early primer'),'rest completion');
                location.reload();return;
            }
            await until(()=>button(/^Start workout$/),'day '+i);
            if(i===0)await snap('day');
            if(w===3&&d===0){
                await tap('[name=recovered]');
                await until(()=>text().includes('31 scheduled sets'),'extra set preview');
                await tap('[name=fatigue]');
                assert(text().includes('30 scheduled sets')&&find('[name=recovered]').disabled,'fatigue override');
                await tap('[name=fatigue]');
            }
            document.querySelectorAll('input[name=recovered],input[name=single]').forEach(e=>e.click());
            await wait(30);
            if(w===14&&d===3)assert(text().includes('20 scheduled sets'),'singles preview');
            if(limited&&w===17&&d<3)document.querySelectorAll('input[name=extra]').forEach(e=>e.click());
            if(limited&&w===17&&d===3)assert(find('[name=extra]').disabled,'volume limit');
            if(limited&&w===16&&d===4){
                await tap(/^Take a full rest day$/);continue;
            }
            await tap(/^Start workout$/);
        }
        await until(()=>button(/^Log set$/)||button(/^Finish workout$/),'start');
        const s=(await dev.store.read()).sekuFit;
        assert(s.week===w&&s.day===d,'cursor');
        for(let j=s.active.logs.length;j<s.active.out.length;j++){
            const r=nextSet(s),old=find('input[name=load]');
            if(!old)throw Error('missing logger '+text().slice(0,250));
            const load=r.load??50;
            fill('[name=load]',load);fill('[name=reps]',r.hi);fill('[name=rir]',r.rir[0]??0);
            if(r.amp){fill('[name=more]',3);if(r.amp==='drop')fill('[name=drop]',load/2);}
            if(r.mode==='wave')find('input[name=speed]').click();
            if(i===0&&j===0||i===25&&r.amp==='drop'||i===86&&j===0)await snap('set'+i);
            const log=button(/^Log set$/);log.scrollIntoView({block:'center'});log.click();
            await until(()=>!old.isConnected,'set '+i+'/'+j);
            s.active.logs.push({id:r.id,mode:r.mode,load,reps:r.hi});
            if(i===0&&j===2&&!sessionStorage.reopen){sessionStorage.reopen='1';location.reload();return;}
        }
        await tap(/^Finish workout$/);
        await until(()=>!button(/^Finish workout$/)&&!find('fieldset:disabled'),'finish');
        if(i===0&&mode==='short'){await report('PASS first workout');return;}
        if(d===4){
            await report('week '+w+' saved');
            if([5,10,15,17].includes(w)){location.reload();return;}
        }
    }
    await until(()=>text().includes('PR tracker'),'PR results');
    const saved=(await dev.store.read()).sekuFit;
    assert(saved.history.length===87&&saved.history.flatMap(d=>d.logs).length===total,'cycle total');
    assert(saved.history.at(-1).logs.length===12,'test attempts');
    if(!sessionStorage.finished){sessionStorage.finished='yes';location.reload();return;}
    await snap('results');await report('PASS 18 weeks, '+saved.history.filter(x=>x.logs.length).length+' sessions, '+total+' sets');
}
