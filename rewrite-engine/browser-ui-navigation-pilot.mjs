// Browser acceptance helper: use visible public controls, never injected route state.
const paths={Home:['home'],Plan:['plan'],Progress:['progress'],Exercises:['library'],Profile:['profile'],
    Program:['plan','Program'],History:['progress','History'],Lifts:['progress','Lifts'],Volume:['progress','Volume'],Body:['progress','Body'],Strength:['progress','Strength'],
    Settings:['profile','Settings'],Gyms:['profile','Gyms'],Recovery:['profile','Recovery'],Data:['profile','Data']};
export async function navigateTrainingPage(doc,destination){
    const route=paths[destination];if(!route)throw Error('Unknown destination '+destination);
    const wait=async fn=>{
        const deadline=Date.now()+30000;
        while(Date.now()<deadline){const value=fn();if(value)return value;await new Promise(r=>setTimeout(r,30));}
        throw Error('Navigation to '+destination+' did not settle: '+doc.body?.innerText?.slice(0,1000));
    };
    const current=()=>doc.querySelector('[data-rewrite-page]');
    if(current()?.dataset.rewritePage===destination){await wait(()=>current()?.getAttribute('aria-busy')==='false');return;}
    const visible=selector=>wait(()=>{const el=doc.querySelector(selector);return el&&!el.disabled&&el.getBoundingClientRect().width>0&&el.getBoundingClientRect().height>0?el:null;});
    const parent={home:'Home',plan:'Plan',progress:'Progress',library:'Exercises',profile:'Profile'}[route[0]];
    // An active logger owns the action dock. Leave via the real Back
    // control (suspends presentation only), then navigate the root shell.
    if(current()?.dataset.rewritePage==='Workout'&&doc.querySelector('[data-workout-navigation]')){
        (await visible('[data-rewrite-page="Workout"] .wpb-workout-close')).click();
        await wait(()=>current()?.dataset.rewritePage==='Home'&&current()?.getAttribute('aria-busy')==='false');
    }
    if(current()?.dataset.rewritePage!==parent){
        const primary=await visible('.wpb-tabbar [data-tab="'+route[0]+'"]');
        primary.click();
    }
    await wait(()=>current()?.dataset.rewritePage===parent&&current()?.getAttribute('aria-busy')==='false');
    if(route[1]){const child=await visible('[data-rewrite-destination="'+route[1]+'"]');child.click();}
    await wait(()=>current()?.dataset.rewritePage===destination&&current()?.getAttribute('aria-busy')==='false');
}
export function inspectOriginalNavigation(doc){
    const shell=doc.querySelector('[data-rewrite-app-shell]'),nav=shell?.querySelector('.wpb-tabbar');
    const buttons=[...(nav?.querySelectorAll('button[data-tab]')??[])];
    return {labels:buttons.map(b=>b.textContent.trim()),selected:buttons.find(b=>b.getAttribute('aria-current')==='page')?.dataset.tab,
        noPrototypeStrip:!doc.querySelector('.wpb-rewrite-nav'),icons:buttons.every(b=>!!b.querySelector('svg')),
        visible:buttons.every(b=>{const r=b.getBoundingClientRect();return r.left>=-1&&r.right<=doc.documentElement.clientWidth+1&&r.top>=0&&r.bottom<=doc.documentElement.clientHeight+1&&r.width>=47.9&&r.height>=47.9;}),
        belowContent:!!nav&&nav.getBoundingClientRect().top>=shell.querySelector('main').getBoundingClientRect().bottom-1};
}
