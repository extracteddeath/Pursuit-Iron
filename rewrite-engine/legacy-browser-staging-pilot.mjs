import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import puppeteer from 'puppeteer-core';
// B1114 makes the new design the default. These pilots cover the classic
// replacement screens, which stay one switch away.
const classicScreens=async page=>{await page.evaluateOnNewDocument(()=>{try{localStorage.setItem('pi:ui-next','0');}catch{}});return page;};

const root=resolve('.');
// Production loads the startup bundle (scripts/build-bundle.mjs). Startup
// evidence names the files actually served: the bundle entry, the chunk that
// holds the rewritten training route, and the chunk that holds the incumbent.
const SERVED=await (async()=>{
    const bundle=JSON.parse(await readFile(resolve(root,'modules/bundle/manifest.json'),'utf8'));
    return {main:'/'+bundle.entry,entryRoute:'/'+bundle.routes['rewrite-engine/browser-training-entry.mjs'],incumbent:'/'+bundle.incumbent};
})();
const verifyStartup=process.env.PURSUIT_VERIFY_APP_STARTUP==='1';
const uiBatchOnly=process.env.PURSUIT_UI_BATCH_ONLY==='1';
if(uiBatchOnly&&!verifyStartup)throw Error('UI batch checks require actual startup');
const screenshotDir=process.env.PURSUIT_UI_PARITY_SCREENSHOTS||
    (process.env.PURSUIT_RENEWED_TOPOLOGY_ONLY==='1'&&process.env.PURSUIT_ROLLING_TOPOLOGY==='1'?'artifacts/renewed-topology':undefined);
if(screenshotDir)await mkdir(screenshotDir,{recursive:true});
const navigate=(page,destination)=>page.evaluate(async destination=>{
    const {navigateTrainingPage}=await import('/rewrite-engine/browser-ui-navigation-pilot.mjs');
    await navigateTrainingPage(document,destination);
},destination);
const capture=(page,name)=>screenshotDir?page.screenshot({path:resolve(screenshotDir,name+'.png')}):Promise.resolve();
// Responsive geometry is checked on the actual mounted review, while
// its existing browser fixture owns the proposal and all training actions.
async function auditMountedReviewGeometry(page,name,theme){
    const selector=name.endsWith('-start')?'[data-scheduled-start-review]':'[data-settings-review]';
    const original=page.viewport(),rows=[],programFocusRows=[];
    try{
        for(const width of [320,393,840,1280]){
            await page.setViewport({...original,width,height:width>=840?900:852});
            const row=await page.evaluate(async selector=>{
                const root=document.querySelector('.wpb-rewrite-training'),body=document.querySelector(selector);
                if(!root||!body||!body.classList.contains('wpb-ui-review-body'))throw Error('Shared mounted review body unavailable');
                await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
                const rect=body.getBoundingClientRect(),bounds=root.getBoundingClientRect(),style=getComputedStyle(body);
                const buttons=[...body.querySelectorAll(':scope > button.wpb-ui-action')];
                if(buttons.length!==2)throw Error('Expected explicit primary and cancel actions');
                const actions=buttons.map(button=>{
                    button.scrollIntoView({block:'center',behavior:'instant'});
                    const b=button.getBoundingClientRect(),chrome=root.querySelector('.wpb-rewrite-chrome')?.getBoundingClientRect();
                    return {height:b.height,width:b.width,contained:b.left>=rect.left-1&&b.right<=rect.right+1,
                        reachable:b.top>=(chrome?.bottom??bounds.top)-1&&b.bottom<=bounds.bottom+1};
                });
                const surface=body.closest('section.wpb-rewrite-card');
                // Focused workout confirmation uses the app-bar title and a real
                // session heading instead of a redundant section heading.
                const scheduled=selector==='[data-scheduled-start-review]';
                const heading=scheduled?body.querySelector(':scope > [data-scheduled-review-overview] > h3'):surface?.querySelector(':scope > h2');
                if(!surface||!heading||!heading.textContent.trim()||(scheduled&&surface.getAttribute('aria-label')!=='Confirm workout'))throw Error('Review section heading unavailable: '+selector);
                surface.scrollIntoView({block:'start',behavior:'instant'});
                await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
                const h=heading.getBoundingClientRect(),chrome=root.querySelector('.wpb-rewrite-chrome')?.getBoundingClientRect();
                const programEdit=root.dataset.rewritePage==='Program'&&!!body.querySelector('[data-program-prescription-review],[data-program-rest-review],[data-exercise-order-review],[data-pair-edit-review]');
                let programFocus=null;
                if(programEdit){
                    const back=root.querySelector('.wpb-root-back'),editor=root.querySelector('[data-program-section="week"]');
                    const competing=[...root.children].filter(el=>el!==surface&&!el.classList.contains('wpb-rewrite-chrome')&&el.getAttribute('role')!=='status');
                    const comparisons=[...body.querySelectorAll('[data-program-change-comparison]')].map(group=>{
                        const g=group.getBoundingClientRect(),before=group.querySelector('[data-program-change-before]'),after=group.querySelector('[data-program-change-after]');
                        return {label:group.getAttribute('aria-label'),contained:[before,after].every(el=>{
                            if(!el)return false;const b=el.getBoundingClientRect();return b.width>0&&b.left>=g.left-1&&b.right<=g.right+1&&el.scrollWidth<=el.clientWidth+1&&el.scrollHeight<=el.clientHeight+1;
                        })};
                    });
                    programFocus={width:innerWidth,focused:root.hasAttribute('data-program-focused-review'),title:root.querySelector('.wpb-root-header h1')?.textContent,
                        back:!!back&&back.getBoundingClientRect().height>=47.9&&back.getBoundingClientRect().width>=47.9,
                        editorRetained:!!editor&&getComputedStyle(editor).display==='none',competingHidden:competing.every(el=>getComputedStyle(el).display==='none'),
                        noDirectory:!root.querySelector('[data-program-directory-shortcut]'),comparisons};
                }
                return {programFocus,width:innerWidth,bodyWidth:rect.width,overflow:body.scrollWidth>body.clientWidth+1||rect.left<bounds.left-1||rect.right>bounds.right+1,
                    headingReachable:h.top>=(chrome?.bottom??bounds.top)-1&&h.bottom<=bounds.bottom+1,
                    headingUnclipped:heading.scrollWidth<=heading.clientWidth+1&&heading.scrollHeight<=heading.clientHeight+1,
                    sharedLayout:scheduled?style.display==='grid'&&getComputedStyle(body).gridTemplateColumns.trim().split(/\s+/).length===1:style.display==='flex'&&style.flexDirection==='column',actions};
            },selector);
            assert.equal(row.width,width);
            assert.equal(row.overflow,false,name+' horizontal overflow '+JSON.stringify(row));
            assert.equal(row.sharedLayout,true,name+' shared layout');
            assert.ok(row.headingReachable&&row.headingUnclipped,name+' complete section heading '+JSON.stringify(row));
            for(const action of row.actions){
                assert.ok(action.height>=47.9&&action.width>=47.9,name+' 48px action '+JSON.stringify(action));
                assert.ok(action.contained&&action.reachable,name+' reachable action '+JSON.stringify(action));
            }
            const {programFocus,...existingGeometry}=row;
            if(programFocus){
                assert.ok(programFocus.focused&&programFocus.title==='Review changes'&&programFocus.back&&programFocus.editorRetained&&programFocus.competingHidden&&programFocus.noDirectory,name+' focused Program task '+JSON.stringify(programFocus));
                assert.ok(programFocus.comparisons.every(c=>c.contained),name+' exact comparison geometry '+JSON.stringify(programFocus));
                programFocusRows.push(programFocus);
            }
            rows.push(existingGeometry);await capture(page,name+'-'+theme+'-'+width);
        }
    }finally{
        await page.setViewport(original);
        await page.evaluate(selector=>document.querySelector(selector)?.scrollIntoView({block:'center',behavior:'instant'}),selector);
    }
    console.log('M3E_MOUNTED_REVIEW_GEOMETRY',JSON.stringify({name,theme,rows}));
    if(programFocusRows.length)console.log('M3E_PROGRAM_FOCUSED_REVIEW_GEOMETRY',JSON.stringify({name,theme,rows:programFocusRows}));
}
// Audit the real installed destination, not a parallel component demo.
// Only the existing recommended migration journey calls this helper.
async function auditMountedDestinationGeometry(page,destination){
    const original=page.viewport(),results=[];
    try{
        for(const width of [320,393,840,1280]){
            await page.setViewport({...original,width,height:width>=840?900:852});
            const row=await page.evaluate(async destination=>{
                await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
                const main=document.querySelector('[data-rewrite-page]'),title=main?.querySelector('.wpb-root-header h1'),nav=document.querySelector('[aria-label="Primary"]');
                if(!main||main.dataset.rewritePage!==destination||!title||!nav)throw Error('Mounted destination not ready: '+destination);
                const bounds=main.getBoundingClientRect(),t=title.getBoundingClientRect();
                const tools=[...main.querySelectorAll('.wpb-library-tool')].map(button=>{
                    const rect=button.getBoundingClientRect(),desc=button.querySelector('span'),s=getComputedStyle(desc);
                    return {id:button.dataset.tool,description:desc.textContent,width:rect.width,height:rect.height,
                        readable:s.whiteSpace==='normal'&&desc.scrollWidth<=desc.clientWidth+1&&desc.scrollHeight<=desc.clientHeight+1,
                        inside:rect.left>=bounds.left-1&&rect.right<=bounds.right+1};
                });
                const search=main.querySelector('[data-settings-search]');
                const librarySearch=main.querySelector('input[aria-label="Search exercises"]'),management=main.querySelector('[data-library-custom-management]'),customSummary=management?.querySelector('summary');
                const customRect=customSummary?.getBoundingClientRect();
                const exerciseDiscovery=destination==='Exercises'?{
                    searchFirst:!!(librarySearch&&management&&(librarySearch.compareDocumentPosition(management)&Node.DOCUMENT_POSITION_FOLLOWING)),
                    shared:!!customSummary?.classList.contains('wpb-ui-disclosure-summary'),height:customRect?.height??0,
                    contained:!!customRect&&customRect.left>=bounds.left-1&&customRect.right<=bounds.right+1,
                    collapsed:management?.querySelector('details')?.open===false,
                    unique:main.querySelectorAll('[data-custom-exercise-library]').length===1
                }:null;
                const outline=main.querySelector('[data-today-outline-toggle]'),outlineRect=outline?.getBoundingClientRect();
                const start=main.querySelector('[data-today-start-review]'),hero=start?.closest('[data-rewrite-today-hero]');
                const workoutHeading=hero?.querySelector('[data-today-session-heading]');
                const homeStart=start?{label:start.textContent.trim(),count:hero.querySelectorAll('[data-today-start-review]').length,
                    staticHeading:!!workoutHeading?.querySelector('h2')&&!workoutHeading.closest('button,[role="button"],a')&&!workoutHeading.querySelector('button,a,[role="button"]'),
                    headingReadable:!!workoutHeading&&workoutHeading.scrollWidth<=workoutHeading.clientWidth+1,
                    planRoute:!!main.querySelector('[data-home-week-strip] button[aria-label="Open this week in Plan"]'),
                    duplicate:[...hero.querySelectorAll('button')].some(b=>b.textContent.trim()==='Review workout'),
                    described:document.getElementById(start.getAttribute('aria-describedby'))?.textContent,height:start.getBoundingClientRect().height,
                    taskFirst:!!(main.querySelector('[data-home-week-strip]')&&(hero.compareDocumentPosition(main.querySelector('[data-home-week-strip]'))&Node.DOCUMENT_POSITION_FOLLOWING)),
                    outlineSeparate:!!main.querySelector('[data-today-outline-surface]')&&!hero.contains(outline),
                    metricsReadable:[...hero.querySelectorAll('[data-today-task-metrics] dd')].length>=2&&[...hero.querySelectorAll('[data-today-task-metrics] dd')].every(n=>n.scrollWidth<=n.clientWidth+1)}:null;
                const progressNav=destination==='Progress'?{
                    history:main.querySelectorAll('[data-rewrite-destination="History"]').length,
                    strength:main.querySelectorAll('[data-rewrite-destination="Strength"]').length,
                    historyTab:!!main.querySelector('[data-rewrite-destination="History"][role="tab"]'),
                    emptyAction:main.querySelector('[data-progress-empty-action]')?.textContent??null
                }:null;
                const settingsShortcut=main.querySelector('[data-profile-settings-shortcut]'),shortcutRect=settingsShortcut?.getBoundingClientRect();
                const profileSettings=shortcutRect?{label:settingsShortcut.getAttribute('aria-label'),width:shortcutRect.width,height:shortcutRect.height,inside:shortcutRect.left>=bounds.left-1&&shortcutRect.right<=bounds.right+1,aboveFold:shortcutRect.top>=bounds.top-1&&shortcutRect.bottom<=bounds.bottom+1}:null;
                const programDirectory=destination==='Program'?(()=>{
                    const directory=main.querySelector('[data-program-section-directory]'),shortcut=main.querySelector('[data-program-directory-shortcut]');
                    const rows=[...directory.querySelectorAll('[data-program-section-link]')].map(b=>{
                        const rect=b.getBoundingClientRect(),content=b.querySelector('.wpb-ui-list-content'),c=content.getBoundingClientRect();
                        return {key:b.dataset.programSectionLink,width:rect.width,height:rect.height,textWidth:c.width,readable:content.scrollWidth<=content.clientWidth+1,inside:rect.left>=bounds.left-1&&rect.right<=bounds.right+1};
                    });
                    const overview=main.querySelector('[data-program-training-overview]'),grid=directory.querySelector('.wpb-program-directory-grid');
                    const available=directory.clientWidth-parseFloat(getComputedStyle(directory).paddingLeft)-parseFloat(getComputedStyle(directory).paddingRight);
                    const columns=grid?getComputedStyle(grid).gridTemplateColumns.split(' ').length:0;
                    const r=shortcut?.getBoundingClientRect();return {rows,overviewFirst:!!overview&&!!(overview.compareDocumentPosition(directory)&Node.DOCUMENT_POSITION_FOLLOWING),available,columns,shortcut:r?{width:r.width,height:r.height,label:shortcut.getAttribute('aria-label'),inside:r.left>=bounds.left-1&&r.right<=bounds.right+1,aboveFold:r.top>=bounds.top-1&&r.bottom<=bounds.bottom+1}:null};
                })():null;
                const planSessionSummary=destination==='Plan'?[...main.querySelectorAll('[data-plan-task-summary]')].map(summary=>{
                    const dose=summary.querySelector('.wpb-plan-session-dose-summary'),lead=summary.querySelector('.wpb-plan-session-lead'),link=summary.closest('button');
                    const readable=el=>!!el&&el.scrollWidth<=el.clientWidth+1&&el.scrollHeight<=el.clientHeight+1;
                    return {dose:dose?.textContent??'',doseReadable:readable(dose),leadReadable:!lead||readable(lead),doseFirst:!lead||!!(dose.compareDocumentPosition(lead)&Node.DOCUMENT_POSITION_FOLLOWING),
                        touch:link.getBoundingClientRect().height>=47.5};
                }):null;
                const selected=[...nav.querySelectorAll('[aria-current="page"]')].map(b=>b.dataset.tab);
                return {width:innerWidth,heading:title.textContent,headingInside:t.left>=bounds.left-1&&t.right<=bounds.right+1,
                    headingUnclipped:title.scrollWidth<=title.clientWidth+1&&title.scrollHeight<=title.clientHeight+1,
                    headingSingleLine:title.getBoundingClientRect().height<=parseFloat(getComputedStyle(title).lineHeight)+1,
                    overflow:main.scrollWidth>main.clientWidth+1,selected,tools,progressNav,homeStart,exerciseDiscovery,profileSettings,programDirectory,planSessionSummary,
                    homeOutline:outline?{height:outlineRect.height,inside:outlineRect.left>=bounds.left-1&&outlineRect.right<=bounds.right+1,
                        expanded:outline.getAttribute('aria-expanded')==='true',count:outline.querySelector('span')?.textContent,
                        rows:main.querySelectorAll('[data-today-outline-content] li').length}:null,
                    settingsSearch:search?{label:search.labels?.[0]?.textContent,shared:!!search.closest('.wpb-ui-search')}:null};
            },destination);
            const tab={Home:'home',Plan:'plan',Program:'plan',Progress:'progress',Exercises:'library',Profile:'profile',Settings:'profile'}[destination];
            assert.equal(row.width,width);assert.equal(row.overflow,false,JSON.stringify({destination,row}));
            assert.ok(row.headingInside&&row.headingUnclipped,JSON.stringify({destination,row}));
            if(destination==='Program')assert.ok(row.headingSingleLine,'Program app bar must not split its short title '+JSON.stringify(row));
            assert.deepEqual(row.selected,[tab],destination+' selected navigation');
            if(destination==='Exercises'){
                assert.deepEqual(row.tools.map(t=>[t.id,t.description]),[['plates','Load the bar'],['orm','Estimate a max'],['rir','Weight by reps']]);
                assert.ok(row.tools.every(t=>t.readable&&t.inside&&t.width>=47.9&&t.height>=47.9),JSON.stringify(row));
                assert.ok(row.exerciseDiscovery?.searchFirst&&row.exerciseDiscovery.shared&&row.exerciseDiscovery.height>=47.9&&row.exerciseDiscovery.contained&&row.exerciseDiscovery.collapsed&&row.exerciseDiscovery.unique,JSON.stringify(row));
            }
            if(destination==='Plan')assert.ok(row.planSessionSummary?.length&&row.planSessionSummary.every(s=>/\d+ sets/.test(s.dose)&&s.doseReadable&&s.leadReadable&&s.doseFirst&&s.touch),JSON.stringify(row));
            if(destination==='Program'){
                const d=row.programDirectory;
                assert.ok(d?.rows.length&&d.rows.every(r=>r.readable&&r.inside&&r.width>=47.9&&r.height>=47.9&&r.textWidth>=100),JSON.stringify(row));
                assert.ok(d.overviewFirst&&d.columns===(d.available>=640?2:1),JSON.stringify(row));
                assert.ok(d.shortcut?.label==='Program sections'&&d.shortcut.width>=47.9&&d.shortcut.height>=47.9&&d.shortcut.inside&&d.shortcut.aboveFold,JSON.stringify(row));
            }
            if(destination==='Settings')assert.deepEqual(row.settingsSearch,{label:'Find a setting',shared:true});
            if(destination==='Profile')assert.ok(row.profileSettings?.label==='Settings'&&row.profileSettings.width>=47.9&&row.profileSettings.height>=47.9&&row.profileSettings.inside&&row.profileSettings.aboveFold,JSON.stringify(row));
            if(destination==='Home')assert.ok(row.homeOutline?.height>=47.9&&row.homeOutline.inside&&row.homeOutline.expanded&&
                row.homeOutline.count===row.homeOutline.rows+' exercises',JSON.stringify(row));
            if(destination==='Home')assert.ok(row.homeStart?.label==='Start workout'&&row.homeStart.count===1&&!row.homeStart.duplicate&&
                row.homeStart.described==='Review equipment and working sets before starting.'&&row.homeStart.height>=47.9&&
                row.homeStart.staticHeading&&row.homeStart.headingReadable&&row.homeStart.planRoute&&row.homeStart.taskFirst&&row.homeStart.outlineSeparate&&row.homeStart.metricsReadable,JSON.stringify(row));
            if(destination==='Progress')assert.ok(row.progressNav.history===1&&row.progressNav.historyTab&&row.progressNav.strength===1&&
                (!row.progressNav.emptyAction||['View next workout','Return to Today','Go to Today'].includes(row.progressNav.emptyAction)),JSON.stringify(row));
            results.push(row);
            if(width!==393)await capture(page,'m3e-destination-'+destination.toLowerCase()+'-'+width);
        }
    }finally{await page.setViewport(original);}
    console.log('M3E_MOUNTED_DESTINATION_GEOMETRY',JSON.stringify({destination,results}));
}
function assertBarbellFigures(figure){
    assert.equal(figure.supported,15);
    for(const key of ['actual','defaultVideo','explicitOptIn','noAutoplay','illustrationFilter',
        'exactBarbellBench','benchFixedSupport','benchFixedLengths','benchAnimation',
        'exactBackSquat','squatFixedFoot','squatFixedLengths','squatBarContact','squatAnimation',
        'exactConventionalDeadlift','exactRomanianDeadlift','exactOverheadPress',
        'barbellReducedMotion','barbellImmutable','variantNotGuessed','barbellResume','libraryReturnFocus',
        'exactInclineDumbbellPress','inclineFixedSupport','inclineFixedLengths','inclineAnimation','inclineReducedMotion'])
        assert.equal(figure[key],true,'barbell figure '+key);
    for(const key of ['actual','exactCanonical','collapsed','externalReference','explicitOptIn',
        'staticPose','readOnly','originalLogger','closeStopsPlayback','noReopenAutoplay'])
        assert.equal(figure.workoutFormEvidence?.[key],true,'workout form '+key);
}
// Only standalone fixture documents use this helper. Installed startup
// continues to own its real root, theme and motion lifecycle.
const prepareStandaloneFixture=page=>page.evaluate(async()=>{
    if(document.getElementById('root'))throw Error('Standalone fixture must not replace an installed root');
    const root=document.createElement('div');root.id='root';root.dataset.standalonePilotRoot='true';document.body.append(root);
    const {readPresentationTheme,applyPresentationTheme}=await import('/modules/presentation-theme.js');
    applyPresentationTheme(readPresentationTheme(),{storage:{setItem(){}}});
    const {installAppMotion}=await import('/modules/ui-motion.js'),{installNoticeLayout}=await import('/modules/ui-layout.js');
    const disposeMotion=installAppMotion(root),disposeLayout=installNoticeLayout(root);
    window.addEventListener('pagehide',()=>{disposeLayout();disposeMotion();},{once:true});
});
let startupNetworkBlocked=false;
const server=createServer(async(req,res)=>{
    try{
        const url=new URL(req.url,'http://127.0.0.1'),pathname=url.pathname;
        if(verifyStartup&&req.method==='POST'&&pathname==='/__startup-network'){
            startupNetworkBlocked=url.searchParams.get('blocked')==='1';
            res.writeHead(204,{'Cache-Control':'no-store'});res.end();return;
        }
        // Scope the real installed shell to a subdirectory. The fixture
        // document shares origin storage but is outside the worker scope,
        // so registration cannot accidentally replace its test entry.
        const startup=verifyStartup&&pathname.startsWith('/startup/');
        if(startup&&startupNetworkBlocked){
            res.writeHead(503,{'Cache-Control':'no-store'});res.end('Startup network disabled for cold-cache verification');return;
        }
        const path=startup?pathname.slice('/startup'.length):pathname;
        if(path==='/'){
            res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});
            res.end('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Isolated migration browser acceptance</title><script type="importmap">{"imports":{"react":"/vendor/react.js","react/jsx-runtime":"/vendor/react-jsx-runtime.js","react-dom/client":"/vendor/react-dom-client.js","lucide-react":"/vendor/lucide-react.js"}}</script>');
            return;
        }
        const file=resolve(root,'.'+decodeURIComponent(path));
        if(!file.startsWith(root+sep))throw Error('path');
        const body=await readFile(file);
        const types={'.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8',
            '.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png',
            '.ico':'image/x-icon','.webmanifest':'application/manifest+json'};
        res.writeHead(200,{'Content-Type':types[extname(file)]??'application/json','Cache-Control':'no-store'});
        res.end(body);
    }catch{res.writeHead(404);res.end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
try{
    browser=await puppeteer.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',
        headless:true,protocolTimeout:process.env.PURSUIT_FREESTYLE_ONLY==='1'?2400000:uiBatchOnly||process.env.PURSUIT_SPECIALIZED_RECOVERY==='1'||process.env.PURSUIT_ADVANCED_TOPOLOGY==='1'?1080000:600000,args:['--no-sandbox','--disable-dev-shm-usage']});
    if(process.env.PURSUIT_GENERAL_PHUL_ONLY==='1'||process.env.PURSUIT_GENERAL_PHAT_ONLY==='1'||process.env.PURSUIT_GENERAL_531_ONLY==='1'||process.env.PURSUIT_GENERAL_TEXAS_ONLY==='1'){
        const split=process.env.PURSUIT_GENERAL_TEXAS_ONLY==='1'?'texas':process.env.PURSUIT_GENERAL_531_ONLY==='1'?'five_three_one':process.env.PURSUIT_GENERAL_PHAT_ONLY==='1'?'phat':'phul';
        const context=await browser.createBrowserContext(),page=await classicScreens(await context.newPage());
        try{
            await page.setViewport({width:393,height:852,deviceScaleFactor:2,isMobile:true,hasTouch:true});
            await page.goto('http://127.0.0.1:'+server.address().port+'/',{waitUntil:'load'});
            for(const url of ['/app.css','/modules/rewrite-training.css'])await page.addStyleTag({url});
            const report=await page.evaluate(async split=>{
                const {runMountedPhulBuilder}=await import('/rewrite-engine/mounted-phul-builder.mjs');
                return runMountedPhulBuilder({split});
            },split);
            console.log('M3E_MOUNTED_GENERAL_'+split.toUpperCase(),JSON.stringify(report));
        }finally{await context.close();}
    }else if(process.env.PURSUIT_DEFINITIVE_COMPACT_ONLY==='1'){
        const context=await browser.createBrowserContext(),page=await classicScreens(await context.newPage());
        try{
            await page.setViewport({width:393,height:852,deviceScaleFactor:2,isMobile:true,hasTouch:true});
            await page.goto('http://127.0.0.1:'+server.address().port+'/',{waitUntil:'load'});
            let stylesReady=false;
            await page.exposeFunction('prepareVerifiedOverviewStyles',async()=>{
                if(!stylesReady){for(const url of ['/app.css','/modules/rewrite-training.css','/modules/workout-machine-switch.css'])await page.addStyleTag({url});stylesReady=true;}
                return true;
            });
            await page.exposeFunction('setDefinitiveCompactViewport',(width,height)=>page.setViewport({width,height,deviceScaleFactor:2,isMobile:true,hasTouch:true}).then(()=>true));
            if(screenshotDir)await page.exposeFunction('captureVerifiedOverview',name=>capture(page,name).then(()=>true));
            const markers=new Map();
            page.on('console',message=>{const line=message.text(),match=/^(M3E_DEFINITIVE_EIGHT_SET_FIT|M3E_COMPACT_NOTES_SAVE|M3E_MOUNTED_TUNING_REST_UNDO|M3E_PREPARATION_GYM_SWITCH) (.+)$/.exec(line);if(match){markers.set(match[1],JSON.parse(match[2]));console.log(line);}});
            const result=await page.evaluate(async()=>{const {runDefinitiveCompactLoggerPilot}=await import('/rewrite-engine/browser-workspace-pilot.mjs');return runDefinitiveCompactLoggerPilot();});
            assert.deepEqual(result,{actual:true,coldReplay:true,legacyUnchanged:true});
            const fit=markers.get('M3E_DEFINITIVE_EIGHT_SET_FIT');
            assert.ok(fit?.actual&&fit.geometry.width===360&&fit.geometry.height===640&&fit.geometry.rows===8&&fit.geometry.heights.every(h=>h>=51&&h<=54)&&fit.geometry.contained&&fit.geometry.nonoverlap&&fit.geometry.touch&&fit.geometry.rest&&fit.geometry.footerInFlow&&fit.keyboardHeightRetained&&fit.readOnly&&fit.receiptDose);
            assert.deepEqual(markers.get('M3E_COMPACT_NOTES_SAVE'),{actual:true,pinned:true,exactScope:true,activeUnchanged:true,timerUnchanged:true,historyUnchanged:true,returned:true});
            assert.deepEqual(markers.get('M3E_MOUNTED_TUNING_REST_UNDO'),{actual:true,keepReadOnly:true,rest:true,target:true,exactRows:true,exactDeadline:true,history:true});
            assert.deepEqual(markers.get('M3E_PREPARATION_GYM_SWITCH'),{actual:true,exactBinding:true,calibrationCleared:true,durationRetained:true,readOnly:true});
            console.log('M3E_FOCUSED_COMPACT_LOGGER',JSON.stringify(result));
        }finally{await context.close();}
    }else if(process.env.PURSUIT_SHORT_BODYWEIGHT_DOSE_ONLY==='1'){
        const context=await browser.createBrowserContext(),page=await classicScreens(await context.newPage());
        try{
            page.on('pageerror',e=>console.error('SHORT_BODYWEIGHT_DOSE_PAGE_ERROR',e.stack??String(e)));
            await page.setViewport({width:393,height:852,deviceScaleFactor:2,isMobile:true,hasTouch:true});
            await page.goto('http://127.0.0.1:'+server.address().port+'/',{waitUntil:'load'});
            for(const url of ['/app.css','/modules/rewrite-training.css','/modules/workout-machine-switch.css'])await page.addStyleTag({url});
            if(screenshotDir)await page.exposeFunction('captureShortBodyweight',name=>capture(page,name).then(()=>true));
            const result=await page.evaluate(async()=>{const {runBrowserShortBodyweightDosePilot}=await import('/rewrite-engine/browser-short-bodyweight-dose-pilot.mjs');return runBrowserShortBodyweightDosePilot();});
            assert.deepEqual(result,{actual:true,workouts:2,sets:12,receipts:4,sourcePerformed:2,sourceOmitted:2,nextSets:2,zeroAddedLoad:true,nextReps:15,exactReference:true,exactOmissionReference:true,cancel:true,history:true,coldReplay:true,immutable:true});
            if(screenshotDir)for(const pose of ['short-bodyweight-review','short-bodyweight-logger','short-bodyweight-history','short-bodyweight-held-preview','short-bodyweight-held-logger','short-bodyweight-held-history']){
                const png=await readFile(resolve(screenshotDir,pose+'.png'));assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a',pose);
            }
            console.log('M3E_MOUNTED_SHORT_BODYWEIGHT_REDUCED_DOSE',JSON.stringify(result));
        }finally{await context.close();}
    }else if(process.env.PURSUIT_SHORT_PAIR_ONLY==='1'){
        const context=await browser.createBrowserContext(),page=await classicScreens(await context.newPage());
        try{
            page.on('pageerror',e=>console.error('SHORT_PAIR_PAGE_ERROR',e.stack??String(e)));
            await page.setViewport({width:393,height:852,deviceScaleFactor:2,isMobile:true,hasTouch:true});
            await page.goto('http://127.0.0.1:'+server.address().port+'/',{waitUntil:'load'});
            for(const url of ['/app.css','/modules/rewrite-training.css','/modules/workout-machine-switch.css'])await page.addStyleTag({url});
            if(screenshotDir)await page.exposeFunction('captureShortPair',name=>capture(page,name).then(()=>true));
            const result=await page.evaluate(async()=>{const {runBrowserShortPairPilot}=await import('/rewrite-engine/browser-short-pair-pilot.mjs');return runBrowserShortPairPilot();});
            assert.deepEqual(result,{actual:true,workouts:2,sets:22,receipts:6,pairedSets:16,omittedSets:2,publicDisclosure:true,
                savedSeconds:365,estimatedSeconds:1170,exactAlternation:true,exactReferences:3,cancel:true,history:true,coldReplay:true,immutable:true});
            if(screenshotDir)for(const pose of ['short-review','short-logger','short-history','full-return']){
                const png=await readFile(resolve(screenshotDir,pose+'.png'));assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a',pose);
            }
            console.log('M3E_MOUNTED_SHORT_VERIFIED_SUPERSET',JSON.stringify(result));
        }finally{await context.close();}
    }else if(process.env.PURSUIT_REDUCED_DOSE_ONLY==='1'){
        for(const method of ['double','dynamic']){
            const context=await browser.createBrowserContext(),page=await classicScreens(await context.newPage());
            try{
                page.on('pageerror',e=>console.error('REDUCED_DOSE_PAGE_ERROR',e.stack??String(e)));
                await page.setViewport({width:393,height:852,deviceScaleFactor:2,isMobile:true,hasTouch:true});
                await page.goto('http://127.0.0.1:'+server.address().port+'/',{waitUntil:'load'});
                for(const url of ['/app.css','/modules/rewrite-training.css','/modules/workout-machine-switch.css'])await page.addStyleTag({url});
                if(screenshotDir)await page.exposeFunction('captureReducedDose',name=>capture(page,name).then(()=>true));
                const result=await page.evaluate(async method=>{
                    const {runBrowserReducedDosePilot}=await import('/rewrite-engine/browser-reduced-dose-pilot.mjs');
                    return runBrowserReducedDosePilot(method);
                },method);
                assert.deepEqual(result,{method,actual:true,workouts:3,sets:8,receipts:3,heldLoads:method==='dynamic'?[40,35]:[40,40],
                    earnedLoads:method==='dynamic'?[42.5,37.5]:[42.5,42.5],exactReferences:2,timers:5,
                    readOnlyReview:true,history:true,coldReplay:true,immutable:true});
                if(screenshotDir)for(const pose of ['hold-preview','hold-logger','earned-preview','earned-history']){
                    const png=await readFile(resolve(screenshotDir,method+'-'+pose+'.png'));
                    assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a',pose);
                }
                console.log('M3E_MOUNTED_REDUCED_DOSE_CONTINUITY',JSON.stringify(result));
            }finally{await context.close();}
        }
    }else if(process.env.PURSUIT_WEEK_TEXT_ONLY==='1'){
        const context=await browser.createBrowserContext(),page=await classicScreens(await context.newPage());
        try{
            const origin='http://127.0.0.1:'+server.address().port;
            await context.overridePermissions(origin,['clipboard-read','clipboard-write','clipboard-sanitized-write']);
            await page.bringToFront();
            await page.exposeFunction('clickWeekTextCopy',()=>page.click('[data-saved-week-text] button'));
            await page.goto(origin+'/');
            const result=await page.evaluate(async()=>{
                const {runSavedWeekTextPilot}=await import('/rewrite-engine/browser-saved-week-text-pilot.mjs');
                return runSavedWeekTextPilot();
            });
            assert.deepEqual(result,{selectedWeek:true,exactClipboard:true,visibleFallback:true,staleCleared:true,workspaceUnchanged:true});
            console.log('M3E_SAVED_WEEK_PLAIN_TEXT',JSON.stringify(result));
        }finally{await context.close();}
    }else if(process.env.PURSUIT_CONTINUOUS_PERSONAL_REST_ONLY==='1'){
        const context=await browser.createBrowserContext(),page=await classicScreens(await context.newPage());
        try{
            page.on('pageerror',e=>console.error('CONTINUOUS_PERSONAL_REST_PAGE_ERROR',e.stack??String(e)));
            await page.setViewport({width:393,height:852,deviceScaleFactor:2,isMobile:true,hasTouch:true});
            await page.goto('http://127.0.0.1:'+server.address().port+'/',{waitUntil:'load'});
            for(const url of ['/app.css','/modules/rewrite-training.css','/modules/workout-machine-switch.css'])await page.addStyleTag({url});
            if(screenshotDir)await page.exposeFunction('captureCustomShort',name=>capture(page,name).then(()=>true));
            const result=await page.evaluate(async()=>{const {runBrowserPersonalRestPilot}=await import('/rewrite-engine/browser-personal-rest-pilot.mjs');return runBrowserPersonalRestPilot({continuous:true});});
            assert.deepEqual(result,{actual:true,workouts:3,sets:9,receipts:3,publicReview:true,staleRefused:true,undo:true,reapply:true,
                identityLock:true,renewalUnchanged:true,permissionsUnchanged:true,boundaryProtected:true,addedSeconds:60,exactTimers:4,
                priorReferences:2,exactCatalog:true,optimize:true,refresh:true,nextWeekRest:90,history:true,coldReplay:true,immutable:true});
            if(screenshotDir)for(const pose of ['review','timer','history','return-timer','return-history']){
                const png=await readFile(resolve(screenshotDir,'continuous-personal-rest-'+pose+'.png'));
                assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a',pose);
            }
            console.log('M3E_MOUNTED_CONTINUOUS_PERSONAL_INTERIOR_REST',JSON.stringify(result));
        }finally{await context.close();}
    }else if(process.env.PURSUIT_CONTINUOUS_METHOD_RESET_ONLY==='1'){
        for(const direction of ['rest-then-prescription','prescription-then-rest']){
            const context=await browser.createBrowserContext(),page=await classicScreens(await context.newPage());
            try{
                page.on('pageerror',e=>console.error('CONTINUOUS_METHOD_RESET_PAGE_ERROR',e.stack??String(e)));
                await page.setViewport({width:393,height:852,deviceScaleFactor:2,isMobile:true,hasTouch:true});
                await page.goto('http://127.0.0.1:'+server.address().port+'/',{waitUntil:'load'});
                for(const url of ['/app.css','/modules/rewrite-training.css','/modules/workout-machine-switch.css'])await page.addStyleTag({url});
                if(screenshotDir)await page.exposeFunction('captureCustomShort',name=>capture(page,name).then(()=>true));
                const result=await page.evaluate(async composition=>{
                    const {runBrowserPersonalPrescriptionPilot}=await import('/rewrite-engine/browser-personal-prescription-pilot.mjs');
                    return runBrowserPersonalPrescriptionPilot({methodSwitch:true,continuousMethod:true,composition,canonicalReset:true});
                },direction);
                assert.deepEqual(result,{direction,actual:true,workouts:2,sets:6,receipts:2,publicMethodReset:true,staleRefused:true,
                    undo:true,reapply:true,canonicalMethod:true,exactRest:120,exactDose:true,identityLock:true,referenceIssuance:true,
                    priorReference:true,renewalUnchanged:true,permissionsUnchanged:true,boundaryProtected:true,optimize:true,refresh:true,
                    exactTimers:2,history:true,coldReplay:true,immutable:true});
                if(screenshotDir)for(const pose of ['method-reset-review','personal-prescription-start','personal-prescription-logger','personal-prescription-history']){
                    const png=await readFile(resolve(screenshotDir,'continuous-method-reset-'+direction+'-'+pose+'.png'));
                    assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a',pose);
                }
                console.log('M3E_MOUNTED_CONTINUOUS_PERSONAL_METHOD_RESET',JSON.stringify(result));
            }finally{await context.close();}
        }
    }else if(process.env.PURSUIT_CONTINUOUS_REST_METHOD_ONLY==='1'){
        for(const direction of ['rest-then-prescription','prescription-then-rest']){
            const context=await browser.createBrowserContext(),page=await classicScreens(await context.newPage());
            try{
                page.on('pageerror',e=>console.error('CONTINUOUS_REST_METHOD_PAGE_ERROR',e.stack??String(e)));
                await page.setViewport({width:393,height:852,deviceScaleFactor:2,isMobile:true,hasTouch:true});
                await page.goto('http://127.0.0.1:'+server.address().port+'/',{waitUntil:'load'});
                for(const url of ['/app.css','/modules/rewrite-training.css','/modules/workout-machine-switch.css'])await page.addStyleTag({url});
                if(screenshotDir)await page.exposeFunction('captureCustomShort',name=>capture(page,name).then(()=>true));
                let renewal=null;
                if(direction==='rest-then-prescription')await page.exposeFunction('reportComposedRenewal',result=>{renewal=result;});
                const result=await page.evaluate(async composition=>{
                    const {runBrowserPersonalPrescriptionPilot}=await import('/rewrite-engine/browser-personal-prescription-pilot.mjs');
                    return runBrowserPersonalPrescriptionPilot({methodSwitch:true,continuousMethod:true,composition,exerciseRenewal:composition==='rest-then-prescription'});
                },direction);
                assert.deepEqual(result,{direction,actual:true,workouts:3,sets:9,receipts:3,publicRest:true,publicMethod:true,
                    staleRefused:true,undo:true,reapply:true,exactDose:true,exactCatalog:true,identityLock:true,renewalUnchanged:true,
                    permissionsUnchanged:true,boundaryProtected:true,heldLoad:25,priorReferences:2,optimize:true,refresh:true,
                    exactTimers:4,addedSeconds:60,reset:true,canonicalReturn:true,history:true,coldReplay:true,immutable:true});
                if(screenshotDir)for(const pose of ['rest-review','personal-prescription-review','rest-reset-review','personal-prescription-start','personal-prescription-logger','personal-prescription-history','return-start','return-logger','return-history']){
                    const png=await readFile(resolve(screenshotDir,'continuous-method-'+direction+'-'+pose+'.png'));
                    assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a',pose);
                }
                if(direction==='rest-then-prescription'){
                    assert.deepEqual(renewal,{workouts:6,sets:18,receipts:6,cancel:true,commit:true,canonicalNext:true,optimize:true,refresh:true,priorReference:true,exactTimers:2,coldReplay:true,immutable:true});
                    console.log('M3E_MOUNTED_CONTINUOUS_COMPOSED_RENEWAL',JSON.stringify(renewal));
                }
                console.log('M3E_MOUNTED_CONTINUOUS_REST_METHOD_COMPOSITION',JSON.stringify(result));
            }finally{await context.close();}
        }
    }else if(process.env.PURSUIT_CONTINUOUS_PERSONAL_METHOD_ONLY==='1'){
        const context=await browser.createBrowserContext(),page=await classicScreens(await context.newPage());
        try{
            page.on('pageerror',e=>console.error('CONTINUOUS_PERSONAL_METHOD_PAGE_ERROR',e.stack??String(e)));
            await page.setViewport({width:393,height:852,deviceScaleFactor:2,isMobile:true,hasTouch:true});
            await page.goto('http://127.0.0.1:'+server.address().port+'/',{waitUntil:'load'});
            for(const url of ['/app.css','/modules/rewrite-training.css','/modules/workout-machine-switch.css'])await page.addStyleTag({url});
            if(screenshotDir)await page.exposeFunction('captureCustomShort',name=>capture(page,name).then(()=>true));
            const result=await page.evaluate(async()=>{
                const {runBrowserPersonalPrescriptionPilot}=await import('/rewrite-engine/browser-personal-prescription-pilot.mjs');
                return runBrowserPersonalPrescriptionPilot({methodSwitch:true,continuousMethod:true});
            });
            assert.deepEqual(result,{actual:true,workouts:3,sets:9,receipts:3,publicReview:true,staleRefused:true,undo:true,reapply:true,
                exactDose:true,exactCatalog:true,identityLock:true,renewalUnchanged:true,permissionsUnchanged:true,boundaryProtected:true,
                heldLoad:25,priorReferences:2,optimize:true,refresh:true,exactTimers:4,canonicalReturn:true,history:true,coldReplay:true,immutable:true});
            if(screenshotDir)for(const pose of ['personal-prescription-review','personal-prescription-start','personal-prescription-logger','personal-prescription-history','return-start','return-logger','return-history']){
                const png=await readFile(resolve(screenshotDir,'continuous-method-'+pose+'.png'));
                assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a',pose);
            }
            console.log('M3E_MOUNTED_CONTINUOUS_PERSONAL_INTERIOR_METHOD',JSON.stringify(result));
        }finally{await context.close();}
    }else if(process.env.PURSUIT_PERSONAL_ALTERNATING_METHOD_ONLY==='1'){
        for(const direction of ['pair-first','method-first']){
            const context=await browser.createBrowserContext(),page=await classicScreens(await context.newPage());
            try{
                page.on('pageerror',e=>console.error('PERSONAL_ALTERNATING_METHOD_PAGE_ERROR',e.stack??String(e)));
                await page.setViewport({width:393,height:852,deviceScaleFactor:2,isMobile:true,hasTouch:true});
                await page.goto('http://127.0.0.1:'+server.address().port+'/',{waitUntil:'load'});
                for(const url of ['/app.css','/modules/rewrite-training.css','/modules/workout-machine-switch.css'])await page.addStyleTag({url});
                const geometry=process.env.PURSUIT_M3E_REVIEW_GEOMETRY==='1',theme=direction==='pair-first'?'graphite':'light';
                if(geometry)await page.evaluate(async theme=>{
                    const {applyPresentationTheme}=await import('/modules/presentation-theme.js');applyPresentationTheme(theme);
                },theme);
                if(screenshotDir||geometry)await page.exposeFunction('captureCustomShort',async name=>{
                    await capture(page,name);
                    if(geometry&&(name.endsWith('-review')||name.endsWith('-start')))await auditMountedReviewGeometry(page,name,theme);
                    return true;
                });
                const result=await page.evaluate(async direction=>{
                    const {runBrowserPersonalPrescriptionPilot}=await import('/rewrite-engine/browser-personal-prescription-pilot.mjs');
                    return runBrowserPersonalPrescriptionPilot({methodSwitch:true,sequential:direction,alternating:true});
                },direction);
                assert.deepEqual(result,{direction,actual:true,workouts:2,sets:12,receipts:4,publicPair:true,publicMethod:true,retainedDisclosure:direction==='pair-first',staleRefused:true,
                    undo:true,reapply:true,exactEqualSets:true,exactOrder:true,exactDose:true,exactCatalog:true,heldLoad:25,
                    priorReferences:2,optimize:true,refresh:true,exactTimers:5,history:true,coldReplay:true,immutable:true});
                if(screenshotDir)for(const pose of ['pair-review','personal-prescription-review','personal-prescription-start','personal-prescription-logger','personal-prescription-history']){
                    const png=await readFile(resolve(screenshotDir,'alternating-'+direction+'-'+pose+'.png'));
                    assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a',pose);
                }
                console.log('M3E_MOUNTED_PERSONAL_ALTERNATING_METHOD_COMPOSITION',JSON.stringify(result));
            }finally{await context.close();}
        }
    }else if(process.env.PURSUIT_PERSONAL_SEQUENTIAL_METHOD_ONLY==='1'){
        for(const direction of ['pair-first','method-first']){
            const context=await browser.createBrowserContext(),page=await classicScreens(await context.newPage());
            try{
                page.on('pageerror',e=>console.error('PERSONAL_SEQUENTIAL_METHOD_PAGE_ERROR',e.stack??String(e)));
                await page.setViewport({width:393,height:852,deviceScaleFactor:2,isMobile:true,hasTouch:true});
                await page.goto('http://127.0.0.1:'+server.address().port+'/',{waitUntil:'load'});
                for(const url of ['/app.css','/modules/rewrite-training.css','/modules/workout-machine-switch.css'])await page.addStyleTag({url});
                if(screenshotDir)await page.exposeFunction('captureCustomShort',name=>capture(page,name).then(()=>true));
                const result=await page.evaluate(async direction=>{
                    const {runBrowserPersonalPrescriptionPilot}=await import('/rewrite-engine/browser-personal-prescription-pilot.mjs');
                    return runBrowserPersonalPrescriptionPilot({methodSwitch:true,sequential:direction});
                },direction);
                assert.deepEqual(result,{direction,actual:true,workouts:2,sets:10,receipts:4,publicPair:true,publicMethod:true,staleRefused:true,
                    undo:true,reapply:true,exactUnequalSets:true,exactOrder:true,exactDose:true,exactCatalog:true,heldLoad:25,
                    priorReferences:2,optimize:true,refresh:true,exactTimers:3,history:true,coldReplay:true,immutable:true});
                if(screenshotDir)for(const pose of ['pair-review','personal-prescription-review','personal-prescription-start','personal-prescription-logger','personal-prescription-history']){
                    const png=await readFile(resolve(screenshotDir,direction+'-'+pose+'.png'));
                    assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a',pose);
                }
                console.log('M3E_MOUNTED_PERSONAL_SEQUENTIAL_METHOD_COMPOSITION',JSON.stringify(result));
            }finally{await context.close();}
        }
    }else if(process.env.PURSUIT_PERSONAL_METHOD_ONLY==='1'){
        for(const methodSwitch of [true,'reverse']){
        const context=await browser.createBrowserContext(),page=await classicScreens(await context.newPage());
        try{
            page.on('pageerror',e=>console.error('PERSONAL_METHOD_PAGE_ERROR',e.stack??String(e)));
            await page.setViewport({width:393,height:852,deviceScaleFactor:2,isMobile:true,hasTouch:true});
            await page.goto('http://127.0.0.1:'+server.address().port+'/',{waitUntil:'load'});
            for(const url of ['/app.css','/modules/rewrite-training.css','/modules/workout-machine-switch.css'])await page.addStyleTag({url});
            if(screenshotDir)await page.exposeFunction('captureCustomShort',name=>capture(page,name).then(()=>true));
            const result=await page.evaluate(async methodSwitch=>{const {runBrowserPersonalPrescriptionPilot}=await import('/rewrite-engine/browser-personal-prescription-pilot.mjs');return runBrowserPersonalPrescriptionPilot({methodSwitch});},methodSwitch);
            assert.deepEqual(result,{actual:true,workouts:2,sets:6,receipts:2,publicReview:true,staleRefused:true,undo:true,reapply:true,
                exactDose:true,exactCatalog:true,conservativeHold:true,priorReference:true,optimize:true,refresh:true,exactTimers:2,history:true,coldReplay:true,immutable:true});
            if(screenshotDir)for(const pose of ['review','start','logger','history']){
                const png=await readFile(resolve(screenshotDir,(methodSwitch==='reverse'?'method-reverse-':'method-switch-')+'personal-prescription-'+pose+'.png'));
                assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a',pose);
            }
            console.log(methodSwitch==='reverse'?'M3E_MOUNTED_PERSONAL_METHOD_TRANSITION_REVERSE':'M3E_MOUNTED_PERSONAL_METHOD_TRANSITION',JSON.stringify(result));
        }finally{await context.close();}
        }
    }else if(process.env.PURSUIT_PERSONAL_REST_COMPOSITION_ONLY==='1'){
        for(const composition of ['rest-then-prescription','prescription-then-rest']){
            const context=await browser.createBrowserContext(),page=await classicScreens(await context.newPage());
            try{
                page.on('pageerror',e=>console.error('PERSONAL_REST_COMPOSITION_PAGE_ERROR',e.stack??String(e)));
                const resetEvidence=[];
                page.on('console',message=>{
                    const prefix='M3E_MOUNTED_PERSONAL_REST_RESET_REVIEW ';
                    if(message.text().startsWith(prefix))resetEvidence.push(JSON.parse(message.text().slice(prefix.length)));
                });
                await page.setViewport({width:393,height:852,deviceScaleFactor:2,isMobile:true,hasTouch:true});
                await page.goto('http://127.0.0.1:'+server.address().port+'/',{waitUntil:'load'});
                for(const url of ['/app.css','/modules/rewrite-training.css','/modules/workout-machine-switch.css'])await page.addStyleTag({url});
                if(screenshotDir)await page.exposeFunction('captureCustomShort',name=>capture(page,name).then(()=>true));
                const result=await page.evaluate(async composition=>{
                    const {runBrowserPersonalPrescriptionPilot}=await import('/rewrite-engine/browser-personal-prescription-pilot.mjs');
                    return runBrowserPersonalPrescriptionPilot({composition});
                },composition);
                assert.deepEqual(result,{direction:composition,actual:true,workouts:2,sets:6,receipts:2,priorReference:true,exactCatalog:true,
                    methodRetained:true,exactTargets:true,restSeconds:120,addedSeconds:60,exactTimers:2,publicReviews:true,staleRefused:true,
                    undo:true,reapply:true,optimize:true,refresh:true,history:true,coldReplay:true,immutable:true});
                assert.deepEqual(resetEvidence,[{direction:composition,publicControl:true,review:true,staleRefused:true,commit:true,
                    exactRow:true,lockRetained:true,durationRestored:true,undo:true,immutable:true}]);
                console.log('M3E_MOUNTED_PERSONAL_REST_RESET_REVIEW',JSON.stringify(resetEvidence[0]));
                if(screenshotDir)for(const name of ['rest-review','personal-prescription-review','personal-prescription-start','personal-prescription-logger','personal-prescription-history','rest-reset-review']){
                    const png=await readFile(resolve(screenshotDir,composition+'-'+name+'.png'));
                    assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a',composition+' '+name);
                }
                console.log('M3E_MOUNTED_PERSONAL_REST_PRESCRIPTION_COMPOSITION',JSON.stringify(result));
            }finally{await context.close();}
        }
    }else if(process.env.PURSUIT_PERSONAL_EDITS_ONLY==='1'){
        // Focused isolated acceptance uses the very same mounted journey,
        // but avoids waiting for the unrelated whole-browser batch.
        for(const sameWeek of [false,true]){
            const context=await browser.createBrowserContext(),page=await classicScreens(await context.newPage());
            try{
                page.on('pageerror',e=>console.error('PERSONAL_EDIT_PAGE_ERROR',e.stack??String(e)));
                await page.setViewport({width:393,height:852,deviceScaleFactor:2,isMobile:true,hasTouch:true});
                await page.goto('http://127.0.0.1:'+server.address().port+'/',{waitUntil:'load'});
                for(const url of ['/app.css','/modules/rewrite-training.css','/modules/workout-machine-switch.css'])await page.addStyleTag({url});
                if(screenshotDir)await page.exposeFunction('captureCustomShort',name=>capture(page,name).then(()=>true));
                const result=await page.evaluate(async sameWeek=>{
                    const {runBrowserPersonalOrderPilot}=await import('/rewrite-engine/browser-personal-order-pilot.mjs');
                    return runBrowserPersonalOrderPilot({combined:true,sameWeek});
                },sameWeek);
                const expected={actual:true,workouts:2,sets:12,receipts:4,priorReferences:2,exactCatalog:true,methodRetained:true,
                    exactTargets:true,firstOrder:true,secondOrder:true,publicReview:true,staleRefused:true,optimize:true,refresh:true,
                    exactTimer:true,history:true,coldReplay:true,immutable:true};
                if(sameWeek)Object.assign(expected,{exactAuthoredRow:true,orderCancelled:true,orderUndo:true,orderReapply:true});
                assert.deepEqual(result,expected);
                if(screenshotDir){
                    const prefix=sameWeek?'same-week-':'combined-';
                    for(const name of ['personal-order-review','personal-order-logger','personal-order-history',
                        'prescription-review','prescription-start','prescription-logger','prescription-history',...(sameWeek?['order-review']:[])]){
                        const png=await readFile(resolve(screenshotDir,prefix+name+'.png'));assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a',prefix+name);
                    }
                }
                console.log(sameWeek?'M3E_MOUNTED_PERSONAL_PRESCRIPTION_THEN_ORDER':'M3E_MOUNTED_PERSONAL_ORDER_THEN_PRESCRIPTION',JSON.stringify(result));
            }finally{await context.close();}
        }
    }else if(process.env.PURSUIT_BARBELL_FIGURES==='1'){
        const context=await browser.createBrowserContext(),page=await classicScreens(await context.newPage());
        try{
            page.on('pageerror',error=>console.error('M3E_BARBELL_PAGE_ERROR',error.stack??String(error)));
            page.on('console',msg=>{if(msg.type()==='error')console.error('M3E_BARBELL_CONSOLE_ERROR',msg.text());});
            await page.setViewport({width:393,height:852,deviceScaleFactor:2,isMobile:true,hasTouch:true});
            await page.goto('http://127.0.0.1:'+server.address().port+'/');
            for(const url of ['/app.css','/modules/rewrite-training.css','/modules/workout-machine-switch.css'])await page.addStyleTag({url});
            await page.exposeFunction('setFreestyleReducedMotion',enabled=>page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:enabled?'reduce':'no-preference'}]).then(()=>true));
            await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'no-preference'}]);
            if(screenshotDir)await page.exposeFunction('captureFreestyle',name=>capture(page,name).then(()=>true));
            const evidence=await page.evaluate(async()=>{
                const {runFreestyleBrowserPilot}=await import('/rewrite-engine/freestyle-browser-pilot.mjs');
                return runFreestyleBrowserPilot({kind:'barbell-figures',date:'2026-12-11',weekIndex:0});
            });
            assertBarbellFigures(evidence);
            assert.equal(evidence.actualWorkoutCompletion,true);
            assert.equal(evidence.freestyleCloseConsentRevoked,true);assert.equal(evidence.freestyleCancelConsentRevoked,true);
            for(const key of ['actual','library','attachmentDisambiguation','exactStartChoices','exactWorkoutInfo','distinctReceipts','originalWorkoutUnchanged','registryUnchanged',
                'visualAttachments','unknownAttachmentNotGuessed','actualRegistration','registrationCancel','exactSharedStock','pulleyRegistration','unknownSettingsPreserved','actualEncryptedRestore','coldSetupReplay','restoredReceipts',
                'scheduledAngleSwitch','scheduledAttachmentSwitch','visualPicker','compactAnglePicker','groupedSetupChoices','angleRegistrationPreset','preWorkoutAnglePicker','preWorkoutAttachmentPicker','sharedAttachmentReferences','freestyleExactSetupDraft','mixedSetupDisclosure','selectionPermissionReset','switchConsentRevoked','switchNavigationRevoked','calibrationReset','exactSelectedHistory','noBorrowedHistory','switchCancel','mixedReceiptPartition','coldSwitchReplay'])
                assert.equal(evidence.setupEvidence?.[key],true,'registered setup '+key);
            assert.equal(evidence.setupEvidence.angleWorkouts,2);
            assert.equal(evidence.setupEvidence.workingSets,4);
            assert.equal(evidence.setupEvidence.scheduledWorkingSets,6);
            assert.equal(evidence.setupEvidence.scheduledReceipts,3);
            console.log('M3E_MOUNTED_REGISTERED_SETUP',JSON.stringify(evidence.setupEvidence));
            console.log('M3E_WORKOUT_FORM_REFERENCE',JSON.stringify(evidence.workoutFormEvidence));
            console.log('M3E_BARBELL_EXERCISE_ILLUSTRATION',JSON.stringify(evidence));
        }finally{await context.close();}
    }else if(process.env.PURSUIT_ARNOLD_CHAIN_FIXTURE){
        let fixture=JSON.parse(await readFile(process.env.PURSUIT_ARNOLD_CHAIN_FIXTURE,'utf8'));
        const totals=fixture.kind==='advanced'?[163,163,160,157,165,159,160,107,87]:[131,133,130,130],weeks=[];
        assert.equal(fixture.weekIndex,0);assert.equal(fixture.workspace.finishedWorkouts?.length??0,0);
        for(let i=0;i<totals.length;i++){
            const context=await browser.createBrowserContext(),page=await classicScreens(await context.newPage());
            try{
                await page.setViewport({width:393,height:852,deviceScaleFactor:2,isMobile:true,hasTouch:true});
                await page.goto('http://127.0.0.1:'+server.address().port+'/');
                for(const url of ['/app.css','/modules/rewrite-training.css','/modules/workout-machine-switch.css'])await page.addStyleTag({url});
                if(screenshotDir)await page.exposeFunction('captureFreestyle',name=>capture(page,name).then(()=>true));
                const result=await page.evaluate(async fixture=>{
                    const {runFreestyleBrowserPilot}=await import('/rewrite-engine/freestyle-browser-pilot.mjs');
                    return runFreestyleBrowserPilot(fixture);
                },fixture);
                const evidence=result.evidence;
                for(const key of ['actual','exactStock','exactPrior','independentReview','originalLogger','history','coldReplay','immutable','datesConsistent'])assert.equal(evidence[key],true,key);
                assert.equal(evidence.week,i+1);assert.equal(evidence.mountedWorkouts,6);assert.equal(evidence.workingSets,totals[i]);
                assert.equal(evidence.stockReviewed,fixture.kind==='advanced'&&i===8);
                assert.equal(evidence.terminalCalendar,i===totals.length-1);
                assert.deepEqual(result.workspace.finishedWorkouts.slice(0,i*6),fixture.workspace.finishedWorkouts??[]);
                assert.deepEqual(result.workspace.coachingReceipts.slice(0,fixture.workspace.coachingReceipts?.length??0),fixture.workspace.coachingReceipts??[]);
                console.log('M3E_ARNOLD_MOUNTED_CHAIN_WEEK',JSON.stringify(evidence));
                weeks.push(evidence);
                fixture={...fixture,workspace:result.workspace,weekIndex:i+1,date:new Date(Date.UTC(2026,11,1+7*(i+1))).toISOString().slice(0,10)};
            }finally{await context.close();}
        }
        const last=weeks.at(-1),expectedReceipts=fixture.kind==='advanced'?330:129;
        assert.equal(last.totalWorkouts,totals.length*6);assert.equal(last.totalWorkingSets,totals.reduce((a,b)=>a+b,0));assert.equal(last.totalReceipts,expectedReceipts);
        console.log('M3E_ARNOLD_MOUNTED_FULL_CHAIN',JSON.stringify({kind:fixture.kind,sourcePredecessors:0,mountedWorkouts:last.totalWorkouts,workingSets:last.totalWorkingSets,totalReceipts:last.totalReceipts,terminalCalendar:true,weeklySets:totals,allWeeksMounted:true}));
    }else if(process.env.PURSUIT_ARNOLD_MOUNT_FIXTURE){
        const fixture=JSON.parse(await readFile(process.env.PURSUIT_ARNOLD_MOUNT_FIXTURE,'utf8'));
        const context=await browser.createBrowserContext(),page=await classicScreens(await context.newPage());
        try{
            await page.setViewport({width:393,height:852,deviceScaleFactor:2,isMobile:true,hasTouch:true});
            await page.goto('http://127.0.0.1:'+server.address().port+'/');
            for(const url of ['/app.css','/modules/rewrite-training.css','/modules/workout-machine-switch.css'])await page.addStyleTag({url});
            if(screenshotDir)await page.exposeFunction('captureFreestyle',name=>capture(page,name).then(()=>true));
            const evidence=await page.evaluate(async fixture=>{
                const {runFreestyleBrowserPilot}=await import('/rewrite-engine/freestyle-browser-pilot.mjs');
                return runFreestyleBrowserPilot(fixture);
            },fixture);
            assert.equal(evidence.mountedWorkouts,6);
            assert.equal(evidence.inlineRefusalFocused,true);assert.equal(evidence.exactReducedLoadExplanation,true);
            console.log('M3E_ARNOLD_MOUNTED_PEAK_STOCK_RECOVERY',JSON.stringify(evidence));
        }finally{await context.close();}
    }else if(process.env.PURSUIT_FREESTYLE_ONLY==='1'){
        const context=await browser.createBrowserContext(),page=await classicScreens(await context.newPage());
        const startedAt=Date.now();
        try{
            page.on('pageerror',error=>console.error('M3E_FREESTYLE_PAGE_ERROR',error.stack??String(error)));
            page.on('console',msg=>{if(msg.type()==='error')console.error('M3E_FREESTYLE_CONSOLE_ERROR',msg.text());});
            await page.setViewport({width:393,height:852,deviceScaleFactor:2,isMobile:true,hasTouch:true});
            await page.goto('http://127.0.0.1:'+server.address().port+'/',{waitUntil:'load'});
            for(const url of ['/app.css','/modules/rewrite-training.css','/modules/workout-machine-switch.css'])await page.addStyleTag({url});
            await page.exposeFunction('setFreestyleReducedMotion',enabled=>page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:enabled?'reduce':'no-preference'}]).then(()=>true));
            await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'no-preference'}]);
            if(screenshotDir)await page.exposeFunction('captureFreestyle',async name=>{await capture(page,name);console.log('M3E_FREESTYLE_CAPTURE',name);return true;});
            console.log('M3E_FREESTYLE_FULL_EVALUATION_BEGIN');
            const result=await page.evaluate(async()=>{const {runFreestyleBrowserPilot}=await import('/rewrite-engine/freestyle-browser-pilot.mjs');return runFreestyleBrowserPilot();});
            console.log('M3E_FREESTYLE_FULL_EVALUATION_END',JSON.stringify({elapsedMs:Date.now()-startedAt}));
            for(const field of ['actual','noPlan','reviewCancel','freestyleCloseConsentRevoked','freestyleCancelConsentRevoked','freestyleRoutineNavigationRevoked','clocked','originalLogger','coldResume','history','progress','recap','routineSave','routineReuse','routineRemove','encryptedRestore','immutableActuals','originalStorageUnchanged','liveAddition','liveAdditionColdReplay','liveAdditionRoutineSource'])assert.equal(result[field],true,field);
            assert.equal(result.completedWorkouts,2);assert.equal(result.workingSets,8);
            const recovery=result.recoveryEvidence;
            for(const field of ['actual','exactDirectSets','exactCompletion','distinctWorkouts','uncertainty','readOnly','encryptedColdReplay'])assert.equal(recovery?.[field],true,'recovery '+field);
            assert.equal(recovery.firstDirectSets,3);assert.equal(recovery.restoredDirectSets,8);assert.equal(recovery.restoredWorkoutCount,2);
            const supplemental=result.supplementalEvidence;
            for(const field of ['actual','reviewCancel','pendingRemoval','coldReplay','exactReceipt','originalActuals','routineSource','history'])assert.equal(supplemental?.[field],true,'Freestyle set '+field);
            assert.equal(supplemental.baseSets,3);assert.equal(supplemental.actualSets,4);
            const multi=result.multiSlotEvidence;
            for(const field of ['actual','liveAddedSlot','distinctSlots','duplicateRefused','exactReceipts','coldReplay','routineSource','history','immutableActuals'])assert.equal(multi?.[field],true,'Freestyle multi slot '+field);
            assert.equal(multi.baseSets,5);assert.equal(multi.actualSets,7);
            const gallery=result.galleryEvidence;
            for(const field of ['actual','search','filter','exactMapping','draftProtected','canonicalReview','cancel','immutableActuals'])assert.equal(gallery?.[field],true,'gallery '+field);
            assert.equal(gallery.inventory,12);assert.equal(gallery.supported,12);assert.equal(gallery.unsupported,0);assert.equal(gallery.dumbbellStarter,true);assert.equal(gallery.dumbbellEquipmentExact,true);assert.equal(gallery.dumbbellReviewedDays,12);
            assert.equal(gallery.calfCoverageRepair,false);assert.equal(gallery.calfWeeks.length,4);assert.ok(gallery.calfWeeks.every(n=>n>=1));
            console.log('M3E_EQUIPMENT_LIMITED_CALF_COVERAGE',JSON.stringify(gallery.calfWeeks));
            assert.equal(gallery.reviewedWeeks,4);assert.equal(gallery.reviewedDays,16);
            const hybrid=result.hybridEvidence;
            for(const field of ['actual','exactSeedIdentity','editableChoices','mixedPhase','canonicalReview','earlyAnchors','lateHypertrophy','canonicalIds','productiveSets','timeCap','cancel','readOnly'])assert.equal(hybrid?.[field],true,'hybrid gallery '+field);
            assert.equal(hybrid.weeks,4);assert.equal(hybrid.sessions,20);assert.equal(hybrid.weeklySets.length,4);assert.ok(hybrid.weeklySets.every(n=>Number.isSafeInteger(n)&&n>0));
            console.log('M3E_HYBRID_STRENGTH_SIZE_GALLERY',JSON.stringify(hybrid));
            const hybridCommit=result.hybridCommitEvidence;
            for(const field of ['actual','exactRepeatedReview','actualCommit','exactRoster','exactAnchors','exactAudits','canonicalRecipe','strictReconstruction','coldReplay','optimize','refresh','immutablePredecessors'])assert.equal(hybridCommit?.[field],true,'hybrid durable '+field);
            assert.equal(hybridCommit.weeks,4);assert.equal(hybridCommit.sessions,20);assert.equal(hybridCommit.weeklySets.length,4);assert.equal(hybridCommit.workingSets,hybridCommit.weeklySets.reduce((a,b)=>a+b,0));
            console.log('M3E_HYBRID_STRENGTH_SIZE_COMMIT',JSON.stringify(hybridCommit));
            const hybridExecution=result.hybridExecutionEvidence;
            for(const field of ['actual','missingGymRefused','physicalStock','overrideRefused','unregisteredRefused','exactHome','earlyStrength','realWarmups','lateHypertrophy','independentDays','readOnlyReview','exactIssuance','originalLogger','coldActiveReplay','actualCompletion','exactReceipts','history','immutablePredecessors','coldReplay'])assert.equal(hybridExecution?.[field],true,'hybrid execution '+field);
            assert.equal(hybridExecution.workouts,5);assert.equal(hybridExecution.workingSets,hybridCommit.weeklySets[0]);assert.equal(hybridExecution.days.length,5);assert.equal(hybridExecution.days[0].anchor,'barbell_bench');assert.equal(hybridExecution.days[1].anchor,'back_squat');
            console.log('M3E_HYBRID_STRENGTH_SIZE_EXECUTION',JSON.stringify(hybridExecution));
            const hybridProgression=result.hybridProgressionEvidence;
            for(const field of ['actual','exactSameDay','exactPhysicalScope','knownReceipts','newSlotIsolation','earlyStrength','lateHypertrophy','priorActualDisclosure','priorPrescriptionDisclosure','canonicalMountedReview','readOnly','exactIssuance','actualCompletion','exactReceipts','immutablePredecessors','coldActiveReplay','coldReplay'])assert.equal(hybridProgression?.[field],true,'hybrid progression '+field);
            assert.equal(hybridProgression.workouts,5);assert.equal(hybridProgression.days.length,5);
            assert.deepEqual(hybridProgression.days.map(d=>d.anchor),['barbell_bench','back_squat',null,null,null]);
            assert.ok(hybridProgression.days.every(d=>d.references.length>0&&d.workingSets>0));
            console.log('M3E_HYBRID_STRENGTH_SIZE_PROGRESSION',JSON.stringify(hybridProgression));
            const hybridFull=result.hybridFullCycleEvidence;
            for(const key of ['actual','terminalCalendar','coldReplay','exactPrior','exactStock','immutable'])assert.equal(hybridFull?.[key],true,'Hybrid full cycle '+key);
            assert.equal(hybridFull.mountedWorkouts,20);assert.equal(hybridFull.workingSets,hybridCommit.weeklySets.reduce((a,b)=>a+b,0));assert.equal(hybridFull.finalWeeksWorkingSets,hybridCommit.weeklySets[2]+hybridCommit.weeklySets[3]);
            assert.deepEqual(hybridFull.weeklySets,hybridCommit.weeklySets);assert.ok(Number.isSafeInteger(hybridFull.totalReceipts)&&hybridFull.totalReceipts>0);
            console.log('M3E_HYBRID_STRENGTH_SIZE_FULL_CYCLE',JSON.stringify(hybridFull));
            const phul=result.phulEvidence;
            for(const field of ['actual','exactIdentity','editableChoices','canonicalReview','earlyAnchors','lateHypertrophy','productiveSets','timeCap','cancel','exactRepeatedReview','actualCommit','exactRoster','canonicalRecipe','strictReconstruction','coldReplay','optimize','refresh','immutablePredecessors'])assert.equal(phul?.[field],true,'PHUL '+field);
            assert.equal(phul.weeks,4);assert.equal(phul.sessions,16);assert.equal(phul.workingSets,357);assert.deepEqual(phul.weeklySets,[87,90,90,90]);
            console.log('M3E_PHUL_GALLERY_COMMIT',JSON.stringify(phul));
            const phulExecution=result.phulExecutionEvidence;
            for(const field of ['actual','missingGymRefused','physicalStock','overrideRefused','unregisteredRefused','exactHome','primaryStrength','secondaryStrength','realWarmups','lateHypertrophy','independentDays','readOnlyReview','exactIssuance','originalLogger','coldActiveReplay','actualCompletion','exactReceipts','history','immutablePredecessors','coldReplay'])assert.equal(phulExecution?.[field],true,'PHUL actual execution '+field);
            assert.equal(phulExecution.workouts,4);assert.equal(phulExecution.workingSets,80);assert.equal(phulExecution.warmupSets,10);assert.deepEqual(phulExecution.days.map(d=>d.anchors.length),[2,2,0,0]);
            console.log('M3E_PHUL_GALLERY_EXECUTION',JSON.stringify(phulExecution));
            const phulProgression=result.phulProgressionEvidence;
            for(const field of ['actual','exactSameDay','exactPhysicalScope','knownReceipts','newSlotIsolation','earlyStrength','lateHypertrophy','priorActualDisclosure','priorPrescriptionDisclosure','canonicalMountedReview','readOnly','exactIssuance','actualCompletion','exactReceipts','immutablePredecessors','coldActiveReplay','coldReplay','primaryStrength','secondaryStrength'])assert.equal(phulProgression?.[field],true,'PHUL progression '+field);
            assert.equal(phulProgression.workouts,4);assert.equal(phulProgression.workingSets,84);assert.equal(phulProgression.days.length,4);
            assert.deepEqual(phulProgression.days.map(d=>d.anchors.map(a=>a.exerciseId)),[['barbell_bench','barbell_row'],['back_squat','rdl'],[],[]]);
            assert.ok(phulProgression.days.every(d=>d.references.length>0&&d.workingSets>0));
            console.log('M3E_PHUL_GALLERY_PROGRESSION',JSON.stringify(phulProgression));
            assert.equal(result.phulFullCycleEvidence.mountedWorkouts,16);
            console.log('M3E_PHUL_GALLERY_FULL_CYCLE',JSON.stringify(result.phulFullCycleEvidence));
            const bands=result.bandsEvidence;
            for(const field of ['actual','setupDisclosure','exactPhysicalEligibility','exactExclusions','floorBridge','exactIdentity','editableChoices','exactEquipment','usesBodyweight','usesBands','productiveSets','timeCap','cancel','exactRepeatedReview','actualCommit','exactRoster','canonicalRecipe','strictReconstruction','coldReplay','optimize','refresh','immutablePredecessors'])assert.equal(bands?.[field],true,'Bodyweight & Bands gallery '+field);
            assert.equal(bands.weeks,4);assert.equal(bands.sessions,12);assert.equal(bands.workingSets,293);assert.deepEqual(bands.weeklySets,[74,74,73,72]);
            console.log('M3E_BODYWEIGHT_BANDS_GALLERY_COMMIT',JSON.stringify(bands));
            const bandsExecution=result.bandsExecutionEvidence;
            for(const field of ['actual','missingGymRefused','physicalStock','overrideRefused','positiveBodyweightRefused','zeroBandRefused','unregisteredBandRefused','exactHome','independentDays','visibleLoadConvention','readOnlyReview','exactIssuance','originalLogger','coldActiveReplay','actualCompletion','exactReceipts','history','immutablePredecessors','coldReplay'])assert.equal(bandsExecution?.[field],true,'mixed execution '+field);
            assert.equal(bandsExecution.workouts,3);assert.equal(bandsExecution.workingSets,74);assert.equal(bandsExecution.bodyweightSets+bandsExecution.bandSets,74);assert.ok(bandsExecution.bodyweightSets>0&&bandsExecution.bandSets>0&&bandsExecution.receipts>0);
            assert.deepEqual(bandsExecution.days.map(d=>d.workingSets),[24,25,25]);
            console.log('M3E_BODYWEIGHT_BANDS_GALLERY_EXECUTION',JSON.stringify(bandsExecution));
            const bandsProgression=result.bandsProgressionEvidence;
            for(const field of ['actual','exactSameDay','exactPhysicalScope','knownReceipts','newSlotIsolation','zeroBodyweight','registeredBandStock','priorActualDisclosure','priorPrescriptionDisclosure','canonicalMountedReview','readOnly','exactIssuance','actualCompletion','exactReceipts','immutablePredecessors','coldActiveReplay','coldReplay'])assert.equal(bandsProgression?.[field],true,'mixed progression '+field);
            assert.equal(bandsProgression.workouts,3);assert.equal(bandsProgression.workingSets,74);assert.equal(bandsProgression.bodyweightSets+bandsProgression.bandSets,74);assert.ok(bandsProgression.bodyweightSets>0&&bandsProgression.bandSets>0&&bandsProgression.receipts>0&&bandsProgression.exactReferences>0);assert.equal(bandsProgression.newCalibrations,6);
            console.log('M3E_BODYWEIGHT_BANDS_GALLERY_PROGRESSION',JSON.stringify(bandsProgression));
            const bandsFull=result.bandsFullCycleEvidence;
            for(const field of ['actual','allWeeksCompleted','exactSameDay','exactPhysicalScope','latestVerifiedReference','newSlotIsolation','zeroBodyweight','registeredBandStock','exactReceipts','coldReplay','immutablePredecessors','immutablePrescriptions','terminalCalendar'])assert.equal(bandsFull?.[field],true,'mixed full mounted cycle '+field);
            assert.equal(bandsFull.workouts,12);assert.equal(bandsFull.workingSets,293);assert.equal(bandsFull.additionalWorkouts,6);assert.equal(bandsFull.additionalSets,145);assert.equal(bandsFull.bodyweightSets+bandsFull.bandSets,145);assert.ok(bandsFull.bodyweightSets>0&&bandsFull.bandSets>0&&bandsFull.exactReferences>0);assert.ok(bandsFull.newCalibrations>=0);assert.ok(bandsFull.totalReceipts>0);assert.deepEqual(bandsFull.finalWeeks.map(w=>w.workingSets),[73,72]);
            console.log('M3E_BODYWEIGHT_BANDS_GALLERY_FULL_CYCLE',JSON.stringify(bandsFull));
            const garage=result.garageEvidence;
            for(const field of ['actual','exactIdentity','setupDisclosure','editableChoices','exactEquipment','exactExclusions','physicalEligibility','pullupWork','productiveSets','timeCap','exactAnchors','lateHypertrophy','cancel','exactRepeatedReview','actualCommit','exactRoster','canonicalRecipe','strictReconstruction','coldReplay','optimize','refresh','immutablePredecessors'])assert.equal(garage?.[field],true,'Garage Gym gallery '+field);
            assert.equal(garage.weeks,4);assert.equal(garage.sessions,16);assert.equal(garage.workingSets,357);assert.deepEqual(garage.weeklySets,[88,90,89,90]);assert.deepEqual(garage.pullupWeeks,[4,4,4,4]);
            console.log('M3E_GARAGE_GYM_GALLERY_COMMIT',JSON.stringify(garage));
            const garageExecution=garage.execution;
            for(const field of ['actual','missingGymRefused','physicalStock','overrideRefused','positivePullupRefused','exactHome','earlyStrength','realWarmups','lateHypertrophy','readOnlyReview','exactIssuance','originalLogger','coldActiveReplay','actualCompletion','exactReceipts','history','immutablePredecessors','coldReplay','exactSameDay','exactPhysicalScope','priorActualDisclosure','newSlotIsolation'])assert.equal(garageExecution?.[field],true,'Garage actual execution '+field);
            assert.equal(garageExecution.workouts,8);assert.equal(garageExecution.workingSets,178);
            assert.equal(garageExecution.firstWeek.workingSets,88);assert.ok(garageExecution.firstWeek.receiptCount>0);assert.equal(garageExecution.firstWeek.warmupSets,6);assert.equal(garageExecution.firstWeek.pullupSets,4);
            assert.equal(garageExecution.secondWeek.workingSets,90);assert.equal(garageExecution.secondWeek.pullupSets,4);assert.ok(garageExecution.secondWeek.references>0);
            console.log('M3E_GARAGE_GYM_GALLERY_EXECUTION_PROGRESSION',JSON.stringify(garageExecution));
            const garageFull=garage.fullCycle;
            for(const field of ['actual','allWeeksCompleted','exactSameDay','exactPhysicalScope','latestVerifiedReference','newSlotIsolation','zeroBodyweight','registeredStock','exactReceipts','exactWarmupReceipts','coldReplay','immutablePredecessors','immutablePrescriptions','terminalCalendar'])assert.equal(garageFull?.[field],true,'Garage full cycle '+field);
            assert.equal(garageFull.workouts,16);assert.equal(garageFull.workingSets,357);assert.equal(garageFull.warmupSets,24);assert.equal(garageFull.pullupSets,16);assert.equal(garageFull.additionalWorkouts,8);assert.equal(garageFull.additionalSets,179);assert.deepEqual(garageFull.finalWeeks.map(w=>w.workingSets),[89,90]);assert.ok(garageFull.exactReferences>0);
            console.log('M3E_GARAGE_GYM_GALLERY_FULL_CYCLE',JSON.stringify(garageFull));
            const twoDay=result.twoDayEvidence;
            for(const field of ['actual','exactIdentity','setupDisclosure','editableChoices','exactEquipment','exactExclusions','physicalEligibility','wholeBodyDirectCoverage','productiveSets','timeCap','exactTopology','minimalistIntent','cancel','exactRepeatedReview','actualCommit','exactRoster','canonicalRecipe','strictReconstruction','coldReplay','optimize','refresh','immutablePredecessors'])assert.equal(twoDay?.[field],true,'Two-day gallery '+field);
            assert.equal(twoDay.weeks,4);assert.equal(twoDay.sessions,8);assert.equal(twoDay.workingSets,190);assert.deepEqual(twoDay.weeklySets,[47,47,48,48]);assert.deepEqual(twoDay.daySets,[[26,21],[26,21],[27,21],[27,21]]);
            console.log('M3E_TWO_DAY_DUMBBELL_GALLERY_COMMIT',JSON.stringify(twoDay));
            const twoFull=twoDay.fullCycle;
            for(const field of ['actual','allWeeksCompleted','missingGymRefused','overrideRefused','unregisteredLoadRefused','exactHome','exactSameDay','exactPhysicalScope','latestVerifiedReference','newSlotIsolation','priorPrescription','priorActuals','exactStock','readOnlyReview','exactIssuance','originalLogger','exactReceipts','history','coldReplay','immutablePredecessors','immutablePrescriptions','terminalCalendar'])assert.equal(twoFull?.[field],true,'Two-day full mounted cycle '+field);
            assert.equal(twoFull.workouts,8);assert.equal(twoFull.workingSets,190);assert.equal(twoFull.totalReceipts,56);assert.equal(twoFull.exactReferences,42);assert.equal(twoFull.newCalibrations,0);assert.deepEqual(twoFull.completedWeeks.map(w=>w.workingSets),[47,47,48,48]);
            console.log('M3E_TWO_DAY_DUMBBELL_GALLERY_FULL_CYCLE',JSON.stringify(twoFull));
            const arnold=result.arnoldEvidence;
            for(const field of ['actual','exactIdentity','setupDisclosure','editableChoices','exactEquipment','barbellCap','physicalEligibility','directDayCoverage','productiveSets','timeCap','exactTopology','highVolumeIntent','cancel','exactRepeatedReview','actualCommit','exactRoster','canonicalRecipe','strictReconstruction','coldReplay','optimize','refresh','immutablePredecessors'])assert.equal(arnold?.[field],true,'Arnold gallery '+field);
            assert.equal(arnold.weeks,4);assert.equal(arnold.sessions,24);assert.equal(arnold.workingSets,524);assert.deepEqual(arnold.weeklySets,[131,133,130,130]);assert.deepEqual(arnold.daySets,[[16,25,22,18,25,25],[19,25,22,16,25,26],[16,22,22,19,25,26],[17,21,23,18,25,26]]);
            console.log('M3E_ARNOLD_GALLERY_COMMIT',JSON.stringify(arnold));
            const arnoldExecution=arnold.execution;
            for(const field of ['actual','firstTwoWeeksCompleted','missingGymRefused','overrideRefused','unregisteredLoadRefused','exactHome','exactSameDay','exactPhysicalScope','latestVerifiedReference','newSlotIsolation','priorPrescription','priorActuals','exactStock','readOnlyReview','exactIssuance','originalLogger','exactReceipts','history','coldReplay','immutablePredecessors','immutablePrescriptions','exactNextWeek'])assert.equal(arnoldExecution?.[field],true,'Arnold mounted execution '+field);
            assert.equal(arnoldExecution.workouts,12);assert.equal(arnoldExecution.workingSets,264);assert.equal(arnoldExecution.firstWeek.receiptCount,32);assert.equal(arnoldExecution.firstWeek.workingSets,131);assert.equal(arnoldExecution.secondWeek.workingSets,133);assert.ok(arnoldExecution.exactReferences>0);
            console.log('M3E_ARNOLD_GALLERY_EXECUTION_PROGRESSION',JSON.stringify(arnoldExecution));
            const empty=result.emptyEvidence;
            for(const field of ['actual','zeroIssuance','clocked','coldResume','finishDisabled','discardCancel','discardNoHistory','firstAddition','originalLogger','completion','immutableActuals'])assert.equal(empty?.[field],true,'empty Freestyle '+field);
            assert.equal(empty.workingSets,2);
            const figure=result.figureEvidence;
            for(const field of ['actual','exactDumbbell','exactCable','defaultVideo','explicitOptIn','staticPoses','animated','pause','unsupportedNotGuessed','readOnly','reducedMotion','visibilityEvent','noAutoplay'])assert.equal(figure?.[field],true,'figure '+field);
            assert.equal(figure.hideReopen,true);
            assertBarbellFigures(figure);
            for(const field of ['exactPullup','pullupFixedGrip','pullupAnimation','exactCalfRaise','calfFixedToe','calfAnimation','newReducedMotion','newImmutable'])assert.equal(figure[field],true,'new figure '+field);for(const field of ['exactHipHinge','hipHingeAnimation','exactFloorPress','floorPressAnimation','compoundReducedMotion','compoundImmutable'])assert.equal(figure[field],true,'compound figure '+field);assert.equal(figure.exactCableTriceps,true);assert.equal(figure.pushdownAnimation,true);assert.equal(figure.exactCableLateralRaise,true);assert.equal(figure.cableLateralAnimation,true);assert.equal(figure.exactLateralRaise,true);assert.equal(figure.lateralAnimation,true);
            console.log('M3E_WORKOUT_FORM_REFERENCE',JSON.stringify(figure.workoutFormEvidence));
            const progression=result.progressionEvidence;
            for(const field of ['actual','exactScope','verifiedReceipts','supplementalExcluded','conservativeReps','largeJumpAvoided','tamperedRefused','missingConsentRefused','cancel','ordinaryReuse','issued','coldReplay','completion','immutableRoutine','immutableActuals'])assert.equal(progression?.[field],true,'progression '+field);
            assert.equal(progression.sourceSets,3);assert.equal(progression.previousReps,8);assert.equal(progression.issuedReps,9);assert.equal(progression.nextReps,10);assert.equal(progression.load,25);
            for(const field of ['stockDisclosure','smallLoadIssued','stockRevisionRefusal','loadColdReplay','loadCompletion','loadContinuity'])assert.equal(progression?.[field],true,'progression '+field);
            assert.equal(progression.smallLoad,27);assert.equal(progression.resetReps,8);assert.equal(progression.actualAfterLoad,9);
            for(const field of ['durableApproval','provenanceReceipt','provenanceTamperRefused','provenanceHistory','provenanceBackupReview','provenanceColdReplay'])assert.equal(progression?.[field],true,'progression '+field);
            for(const field of ['removedRoutineProof','restoreConsentRefused','actualEncryptedProgressionRestore','restoredExactReceipts','restoredProgressionContinuity'])assert.equal(progression?.[field],true,'progression '+field);
            const bodyweight=result.bodyweightEvidence;
            for(const field of ['actual','exactZeroStock','mixedRefused','loadedZeroRefused','positiveRefused','originalLogger','coldActiveReplay','exactReceipts','history','routine','repOnly','approvedProgression','durableProof','immutablePriorActuals','immutablePlan','coldReplay','actualEncryptedRestore','restoredContinuity'])assert.equal(bodyweight?.[field],true,'bodyweight '+field);
            assert.equal(bodyweight.load,0);assert.equal(bodyweight.initialReps,10);assert.equal(bodyweight.issuedReps,11);assert.equal(bodyweight.actualReps,12);
            const bodyLive=result.bodyweightLiveEvidence;
            for(const field of ['actual','exactStock','mixedRefused','additionCancel','additionCommit','baseRowsPreserved','extraReview','extraCancel','pendingRemoval','coldReplay','duplicateRefused','separateReceipts','routineSource','history','immutablePriorActuals','immutablePlan'])assert.equal(bodyLive?.[field],true,'bodyweight live '+field);
            assert.equal(bodyLive.baseSets,5);assert.equal(bodyLive.actualSets,6);assert.equal(bodyLive.load,0);
            const custom=result.customEvidence;
            for(const field of ['actual','canonicalSnapshot','namedReview','originalLogger','tamperRefused','coldReplay','exactReceipts','history','routineSave','ordinaryReuse','reviewedProgression','progressionReceipt','definitionTamperRefused','liveAddition','liveCancel','liveColdReplay','liveReceipt','distinctSlotRefused','archiveRefused','archiveHistory','actualEncryptedRestore','restoredPicker','immutablePriorActuals','immutablePlan'])assert.equal(custom?.[field],true,'custom Freestyle '+field);
            assert.equal(custom.load,30);assert.equal(custom.initialReps,10);assert.equal(custom.issuedReps,11);assert.equal(custom.actualReps,12);
            const deferred=result.deferredEvidence;
            for(const field of ['actual','missingRefused','boundsRefused','incrementRefused','unitRefused','loadedZeroRefused','verifiedOverrideRefused','exactReview','cancel','issued','durableProof','tamperRefused','coldReplay','supplemental','exactReceipt','routineStockNotPersisted','routineReuseRefused','progressionRefused','liveReview','liveIssued','liveColdReplay','liveReceipt','immutableRegistry','immutableActuals','immutablePlan'])assert.equal(deferred?.[field],true,'deferred Freestyle '+field);
            assert.equal(deferred.load,30);assert.deepEqual(deferred.confirmedLoads,[25,30,35]);
            const warmPair=result.warmPairEvidence;
            for(const field of ['actual','encryptedReconfirmRestore','restoredContinuity','removedRoutineHistory','warmupStockRefused','warmupAdd','warmupRemove','warmupColdReplay','warmupReceipt','warmupRoutineExclusion','pairReview','pairCancel','pairUnequal','pairOrder','pairNormalRest','pairColdReplay','pairReceipts','pairedRoutinePreserved','immutablePlan','immutableRegistry','immutablePriorActuals'])assert.equal(warmPair?.[field],true,'Freestyle warmup/pair '+field);
            assert.deepEqual(warmPair.pairSets,[3,2]);assert.equal(warmPair.warmupLoad,20);assert.equal(warmPair.warmupReps,6);
            const onePairProgression=result.onePairProgressionEvidence;
            for(const field of ['actual','threeAdditionalSessions','dayIndependent','exactStock','actualRepeat','verifiedReceipt','noExtraCalibration','positionDisclosure','exactRepContinuity','actualUpperRange','maximumHeld','immutableHistory','coldReplay'])assert.equal(onePairProgression?.[field],true,'one pair fixed progression '+field);
            assert.equal(onePairProgression.roundResults.length,3);assert.ok(onePairProgression.roundResults[2].repeatProof.maximumRows>0);console.log('M3E_ONE_PAIR_DUMBBELL_PROGRESSION',JSON.stringify(onePairProgression));
            const onePairExecution=result.onePairExecutionEvidence;
            for(const field of ['actual','missingGymRefused','registeredFixedStock','overrideRefused','exactHomeDose','stockDisclosure','readOnlyReview','exactIssuance','originalLogger','coldReplay','actualCompletion','exactReceipts','history','immutablePredecessors'])assert.equal(onePairExecution?.[field],true,'one pair execution '+field);
            assert.equal(onePairExecution.physicalWeight,20);assert.equal(onePairExecution.workingSets,27);assert.ok(onePairExecution.receiptCount>0);console.log('M3E_ONE_PAIR_DUMBBELL_EXECUTION',JSON.stringify(onePairExecution));
            const onePairCommit=result.onePairCommitEvidence;
            for(const field of ['actual','finalEquipmentDisclosure','exactRepeatedReview','actualCommit','exactRoster','canonicalRecipe','strictReconstruction','coldReplay','optimize','refresh','scopeAndTime','cancel','immutablePredecessors'])assert.equal(onePairCommit?.[field],true,'one pair commit '+field);
            assert.equal(onePairCommit.weeks,4);assert.equal(onePairCommit.sessions,12);assert.equal(onePairCommit.workingSets,311);console.log('M3E_ONE_PAIR_DUMBBELL_COMMIT',JSON.stringify(onePairCommit));
            const onePairGallery=result.onePairGalleryEvidence;
            for(const field of ['actual','exactCanonicalIds','fixedStockDisclosure','exactChoices','canonicalReview','noBenchOrRack','productiveSets','weeklyMovementCoverage','timeCap','cancel','readOnly'])assert.equal(onePairGallery?.[field],true,'one pair gallery '+field);
            assert.equal(onePairGallery.weeks,4);assert.equal(onePairGallery.sessions,12);console.log('M3E_ONE_PAIR_DUMBBELL_GALLERY',JSON.stringify(onePairGallery));
            const archiveRecap=result.archiveRecapEvidence;
            for(const field of ['actual','verifiedArchive','referenceOnly','exactEarlierActuals','workoutWithheld','estimateRetained','weeklyTotalsRetained','weeklyClaimsWithheld','completeCoverageVerified','identifiersExcluded','actualWorkoutPng','actualWeeklyPng','discard','readOnly'])assert.equal(archiveRecap?.[field],true,'archive recap '+field);
            assert.equal(archiveRecap.archiveRows,1);assert.ok(archiveRecap.withheldWorkout>0);assert.ok(archiveRecap.withheldWeekly>=archiveRecap.withheldWorkout);console.log('M3E_ARCHIVE_PR_RECAP',JSON.stringify(archiveRecap));
            const prRecap=result.prRecapEvidence;
            for(const field of ['actual','firstExposureNoRecord','exactHeaviestLoad','fullHistory','filteredPageInvariant','unknownCoverageRefused','identifiersExcluded','unusedUnitOmitted','singularGrammar','actualPng','discard','readOnly'])assert.equal(prRecap?.[field],true,'verified PR recap '+field);
            assert.equal(prRecap.previousLoad,2500);assert.equal(prRecap.newLoad,2700);console.log('M3E_VERIFIED_PR_RECAP',JSON.stringify(prRecap));
            const richRecap=result.richRecapEvidence;
            for(const field of ['actual','exactWorkingRows','exactTimer','exactStrength','estimateDisclosure','identifiersExcluded','weeklyTrainedDays','actualPng','discard','readOnly'])assert.equal(richRecap?.[field],true,'rich recap '+field);
            assert.equal(richRecap.durationMs,300000);assert.equal(richRecap.estimated1RM,3250);console.log('M3E_RICH_RECAP',JSON.stringify(richRecap));
            const liveSuperDeferred=result.liveSuperDeferredEvidence;
            for(const field of ['actual','encryptedRestore','removedReuseRefused','removedHistoryRetained','restoredExactReceipts','restoredFreshConsent','restoredReview','restoredCancel','initialStockReview','initialUnpaired','exactSchedule','tamperRefused','liveReview','liveCancel','topologyOnly','recovery','coldReplay','actualReceipts','savableSource','immutableHistory','immutableRoutine','immutableGym','immutablePlan'])assert.equal(liveSuperDeferred?.[field],true,'live local alternating '+field);
            assert.deepEqual(liveSuperDeferred.sets,[3,3]);assert.deepEqual(liveSuperDeferred.confirmedLoads,[20,25,30]);console.log('M3E_FREESTYLE_LIVE_SUPERSET_DEFERRED_STOCK',JSON.stringify(liveSuperDeferred));
            const superDeferred=result.superDeferredEvidence;
            for(const field of ['actual','silentReuseRefused','wrongStockRefused','progressionRefused','combinedLineage','flatteningRefused','oneMemberConfirmation','exactReview','cancel','exactIssuance','transition','recovery','coldReplay','actualReceipts','savedLocalSource','confirmationNotPersisted','freshReuse','immutableRoutine','immutableGym','immutablePlan','immutableHistory'])assert.equal(superDeferred?.[field],true,'local alternating '+field);
            assert.deepEqual(superDeferred.sets,[3,3]);assert.deepEqual(superDeferred.confirmedLoads,[20,25,30]);assert.equal(superDeferred.restSeconds,180);assert.equal(superDeferred.transitionSeconds,20);console.log('M3E_FREESTYLE_SUPERSET_DEFERRED_STOCK',JSON.stringify(superDeferred));
            const superProgress=result.supersetProgressEvidence;
            for(const field of ['actual','latestSameSource','missingReceiptRefused','doseTamperRefused','intervalDisclosure','reviewImmutable','cancel','exactIssuance','topologyProtected','midGroupColdReplay','actualReceipts','nextContinuity','shortIntervalActualRetained','shortIntervalRefused','immutableRoutine','immutableRegistry','immutablePlan','immutableHistory'])assert.equal(superProgress?.[field],true,'superset progression '+field);
            assert.deepEqual(superProgress.sets,[3,3]);assert.deepEqual(superProgress.issuedReps,[9,11]);assert.deepEqual(superProgress.actualReps,[10,12]);assert.equal(superProgress.restSeconds,180);console.log('M3E_FREESTYLE_SUPERSET_PROGRESSION',JSON.stringify(superProgress));
            const superset=result.supersetEvidence;
            for(const field of ['encryptedRestore','removedReuseRefused','removedHistoryRetained','restoredExactReceipts','restoredReview','restoredCancel','midGroupColdReplay','restoredActualCompletion','correctConsentLabel','actual','compatible','interferenceRefused','unequalRefused','consentRequired','reviewImmutable','cancel','exactAlternation','coldReplay','transition','recovery','actualReceipts','savedSource','savedReview','durableRoutine','savedReuse','scheduleTamperRefused','progressionReviewed','actualRepeat','immutableHistory','immutableRegistry','immutablePlan'])assert.equal(superset?.[field],true,'Freestyle superset '+field);
            assert.deepEqual(superset.sets,[3,3]);assert.equal(superset.restSeconds,180);assert.equal(superset.transitionSeconds,20);console.log('M3E_FREESTYLE_SUPERSET',JSON.stringify(superset));
            const pairedDeferred=result.pairedDeferredEvidence;
            for(const field of ['actual','unpairedSourceRefused','silentReuseRefused','wrongStockRefused','progressionRefused','flatteningRefused','exactCombinedReview','oneMemberConfirmation','cancel','exactIssuance','coldReplay','actualReceipts','savedLocalSource','confirmationNotPersisted','freshReuse','immutableRoutine','immutableGym','immutablePlan','immutableHistory'])assert.equal(pairedDeferred?.[field],true,'paired deferred stock '+field);
            assert.deepEqual(pairedDeferred.sets,[3,2]);assert.deepEqual(pairedDeferred.confirmedLoads,[20,30,40]);console.log('M3E_FREESTYLE_PAIRED_DEFERRED_STOCK',JSON.stringify(pairedDeferred));
            const pairedProgress=result.pairedProgressEvidence;
            for(const field of ['actual','sameSource','missingReceiptRefused','doseTamperRefused','reviewImmutable','cancel','exactIssuance','topologyProtected','coldReplay','actualReceipts','nextContinuity','immutableRoutine','immutableRegistry','immutablePlan','immutableHistory'])assert.equal(pairedProgress?.[field],true,'paired progression '+field);
            assert.deepEqual(pairedProgress.sets,[3,2]);assert.deepEqual(pairedProgress.issuedReps,[9,11]);assert.deepEqual(pairedProgress.actualReps,[10,12]);console.log('M3E_FREESTYLE_PAIRED_PROGRESSION',JSON.stringify(pairedProgress));
            const savedPair=result.savedPairEvidence;
            for(const field of ['actual','encryptedRestore','removedReuseRefused','removedHistoryRetained','restoredReceipts','restoredExactReview','restoredCancel','exactSource','saveReview','durableRoutine','progressionReviewed','orderTamperRefused','doseTamperRefused','exactReuse','unpairReview','unpairWorkoutOnly','reapply','coldReplay','completion','immutableHistory','immutableRoutine','immutablePlan','immutableRegistry','lineageTamperRefused'])assert.equal(savedPair?.[field],true,'saved pair '+field);
            assert.deepEqual(savedPair.sets,[3,2]);console.log('M3E_FREESTYLE_SAVED_SEQUENCE',JSON.stringify(savedPair));
            console.log('M3E_FREESTYLE_WARMUP_SEQUENCE',JSON.stringify(warmPair));
            const reconfirm=result.reconfirmEvidence;
            for(const field of ['actual','invalidConfirmationRefused','progressionRefused','targetTamperRefused','missingConsentRefused','exactReview','missingLoadRefused','cancel','issued','durableLineage','coldReplay','exactReceipt','lineageTamperRefused','immutableRoutine','immutableRegistry','immutableActuals','immutablePlan'])assert.equal(reconfirm?.[field],true,'routine stock '+field);
            assert.deepEqual(reconfirm.confirmedLoads,[20,30,40]);assert.equal(reconfirm.workingLoad,30);assert.equal(reconfirm.savedSets,3);assert.equal(reconfirm.actualSets,3);
            console.log('M3E_FREESTYLE_ROUTINE_RECONFIRMATION',JSON.stringify(reconfirm));
            console.log('M3E_FREESTYLE_DEFERRED_STOCK',JSON.stringify(deferred));
            console.log('M3E_FREESTYLE_CUSTOM',JSON.stringify(custom));
            console.log('M3E_FREESTYLE_BODYWEIGHT_LIVE',JSON.stringify(bodyLive));
            console.log('M3E_FREESTYLE_BODYWEIGHT',JSON.stringify(bodyweight));
            console.log('M3E_FREESTYLE_PROGRESSION',JSON.stringify(progression));
            console.log('M3E_EXERCISE_ILLUSTRATION',JSON.stringify(figure));
            console.log('M3E_EMPTY_FREESTYLE',JSON.stringify(empty));
            assert.equal(gallery.hamstringStarter,true);assert.equal(gallery.hamstringCanonicalReview,true);assert.equal(gallery.hamstringReviewedDays,24);
            for(const field of ['galleryCommit','exactCommittedRoster','canonicalRecipe','commitColdReplay','commitImmutableActuals'])assert.equal(gallery[field],true,'gallery '+field);
            console.log('M3E_PROGRAM_GALLERY',JSON.stringify(gallery));
            console.log('M3E_FREESTYLE_MULTI_SLOT_EXTRA',JSON.stringify(multi));
            console.log('M3E_FREESTYLE_SUPPLEMENTAL_SET',JSON.stringify(supplemental));
            console.log('M3E_MUSCLE_RECOVERY_EVIDENCE',JSON.stringify(recovery));
            console.log('M3E_FREESTYLE_MOUNTED',JSON.stringify(result));
        }finally{await context.close();}
    }else if(process.env.PURSUIT_RENEWED_TOPOLOGY_ONLY==='1'){
        const context=await browser.createBrowserContext(),page=await classicScreens(await context.newPage());
        try{
            await page.setViewport({width:393,height:852,deviceScaleFactor:2,isMobile:true,hasTouch:true});
            await page.goto('http://127.0.0.1:'+server.address().port+'/',{waitUntil:'load'});
            for(const url of ['/app.css','/modules/rewrite-training.css','/modules/workout-machine-switch.css'])await page.addStyleTag({url});
            if(screenshotDir)await page.exposeFunction('captureRenewedTopology',name=>capture(page,name).then(()=>true));
            const anchored=process.env.PURSUIT_RENEWED_TOPOLOGY_ANCHORED==='1',initialReplay=process.env.PURSUIT_INITIAL_TOPOLOGY_REPLAY==='1',
                rolling=process.env.PURSUIT_ROLLING_TOPOLOGY==='1',advancedTopology=process.env.PURSUIT_ADVANCED_TOPOLOGY==='1',observedRecovery=process.env.PURSUIT_SPECIALIZED_RECOVERY==='1';
            const result=await page.evaluate(async options=>{const {runRenewedTopologyBrowserPilot}=await import('/rewrite-engine/browser-workspace-pilot.mjs');return runRenewedTopologyBrowserPilot(options);},{anchored,initialReplay,rolling,advancedTopology,observedRecovery});
            assert.equal(result.actual,true);assert.equal(result.actualWorkouts,advancedTopology?10:initialReplay?6:9);assert.equal(result.renewedTopologyDecisionReplayed,true);assert.equal(result.missingActualRefused,true);assert.equal(result.tamperedSourceRefused,true);assert.equal(result.coldReplay,true);
            if(initialReplay)assert.equal(result.initialTopologyDecisionReplayed,true);
            else{
                assert.equal(result.destination.actualWorkouts,13);assert.equal(result.destination.actualDestinationWorkouts,4);assert.equal(result.destination.exactDestinationDose,true);
                if(anchored){assert.equal(result.authoredContinuation.actual,true);assert.equal(result.authoredContinuation.retainedActualAnchors.length,2);assert.equal(result.authoredContinuation.coldReplay,true);}
            }
            if(rolling){assert.equal(result.rollingHistoryReplayed,true);assert.equal(result.archivedWeeks,104);assert.equal(result.historicalSkippedSessions,306);assert.equal(result.actualBoundaryWorkouts,6);assert.equal(result.tamperedLayoutRefused,true);}
            if(rolling&&anchored){
                // Assert the additional exposure at the external runner boundary;
                // the generic rolling marker alone is not sufficient evidence.
                const e=result.additionalStrengthExposure;
                assert.equal(e?.actual,true);assert.equal(e.actualPredecessors,6);assert.equal(e.actualWorkouts,9);assert.equal(e.actualDestinationWorkouts,3);
                assert.deepEqual(e.retained,[{dayId:'d1',exerciseId:'barbell_bench',sets:3,role:'primary_strength'},{dayId:'d3',exerciseId:'back_squat',sets:3,role:'primary_strength'}]);
                assert.deepEqual(e.added,{dayId:'d2',exerciseId:'incline_db_press',sets:3,role:'secondary_strength'});
                assert.deepEqual(e.workingSets,[53,53]);assert.equal(e.registeredNewMovements,1,JSON.stringify({added:e.addedMovements,source:e.sourceRoster,applied:e.appliedRoster}));
                assert.deepEqual(e.operations,['Optimize','Refresh']);
                for(const field of ['separateConsent','exactCanonicalReview','undo','missingActualRefused','tamperedSourceRefused','exactReceipts','historyUnchanged','coldReplay'])assert.equal(e[field],true,field);
                if(screenshotDir){const png=await readFile(resolve(screenshotDir,'additional-strength-exposure-consent.png'));assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a','additional exposure screenshot captured');}
                console.log('M3E_ADDITIONAL_STRENGTH_EXPOSURE_EXECUTION',JSON.stringify(e));
                const c=result.additionalStrengthContinuation;
                assert.equal(c?.actual,true);assert.equal(c.actualPredecessors,9);assert.equal(c.actualWorkouts,12);assert.equal(c.actualDestinationWorkouts,3);
                assert.equal(c.absoluteWeek,106);assert.equal(c.archivedWeeks,104);assert.equal(c.historyMatches,2);
                assert.deepEqual(c.anchors,[...e.retained,e.added]);assert.deepEqual(c.workingSets,[53,53]);assert.equal(c.evidenceWeeks.length,2);
                assert.deepEqual(c.operations,['Optimize','Refresh']);
                for(const field of ['retainedRoster','canonicalLedgers','cancel','mountedApproval','exactIssuedRows','exactReceipts','historyUnchanged','coldReplay'])assert.equal(c[field],true,field);
                if(screenshotDir){for(const name of ['additional-strength-exposure-history','additional-strength-exposure-history-matching-sets','additional-strength-exposure-maintenance']){
                    const png=await readFile(resolve(screenshotDir,name+'.png'));assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a',name+' captured');
                }}
                console.log('M3E_ADDITIONAL_STRENGTH_EXPOSURE_CONTINUATION',JSON.stringify(c));
                const h=result.historyMatchingSets;
                assert.equal(h?.actual,true);assert.equal(h.matchingRows,3);assert.equal(h.allRows,20);
                for(const field of ['exactIds','focus','specificSetFocus','exactActualSummary','nonoverlappingNavigation','opaqueChrome','measuredScrollClearance','rootStyles','readOnly'])assert.equal(h[field],true,field);
                console.log('M3E_HISTORY_MATCHING_SETS',JSON.stringify(h));
                const equipment=result.historyEquipmentContext;
                for(const field of ['actual','exactCurrentLabels','exactRecordedIds','exactScope','wrongScopeRefused','mountedFilter','fullScopeLabel','oneStepFilter','allRowsRetained','readOnly'])assert.equal(equipment?.[field],true,field);
                if(screenshotDir){const png=await readFile(resolve(screenshotDir,'additional-strength-exposure-history-equipment-filter.png'));assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');}
                console.log('M3E_HISTORY_EQUIPMENT_CONTEXT',JSON.stringify(equipment));
                const inline=result.inlineHistoryEvidence;
                for(const field of ['actual','exactEquipmentScope','closed','readOnly','scopedPagination','normalClock'])assert.equal(inline?.[field],true,field);
                assert.equal(inline.matchingRows,3);assert.equal(inline.priorWorkouts,1);assert.equal(inline.completedScopeWorkouts,2);
                if(screenshotDir){const png=await readFile(resolve(screenshotDir,'additional-strength-exposure-inline-history.png'));assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');}
                console.log('M3E_INLINE_EXACT_EQUIPMENT_HISTORY',JSON.stringify(inline));
            }
            if(advancedTopology){assert.equal(result.advancedHighVolume,true);assert.equal(result.exactCapacityDisclosure,true);assert.equal(result.exactDirectDoseDisclosure,true);assert.ok(result.nextSets>=result.previousSets);}
            if(observedRecovery){
                const recovered=result.specializedObservedRecovery;
                assert.equal(recovered.actualWorkouts,95);assert.equal(recovered.actualRecoveryWorkouts,5);
                assert.equal(recovered.actualRestorationWorkouts,5);assert.equal(recovered.coldReplay,true);
                assert.deepEqual(recovered.doseTrace,[165,101,165]);
                const reduction=recovered.nativeHardMissReduction;
                // The reduced Day 2 slot follows the generated roster; its
                // dose and loads come from the reviewed hard miss itself.
                for(const k of ['actual','exactReference','completed','immutable','missingSnapshotRefused','tamperedReceiptRefused','unreviewedBlockRefused','readOnlyReview'])assert.equal(reduction?.[k],true,k);
                assert.equal(reduction.previousRir,0);assert.equal(reduction.nextSets,reduction.previousSets-1);
                assert.equal(reduction.nextLoads.length,reduction.nextSets);assert.ok(reduction.nextLoads.every(l=>l===reduction.nextLoads[0]&&l<reduction.previousLoad));
                assert.ok(typeof reduction.slotId==='string'&&reduction.slotId.startsWith('d2:'));
                console.log('M3E_NATIVE_REVIEWED_HARD_MISS_REDUCTION',JSON.stringify(reduction));
            }
            console.log(advancedTopology?'M3E_ADVANCED_HIGH_VOLUME_TOPOLOGY':rolling?'M3E_ROLLING_TOPOLOGY_RECONSTRUCTION':initialReplay?'M3E_INITIAL_TOPOLOGY_RECONSTRUCTION':'M3E_RENEWED_FUTURE_TOPOLOGY',JSON.stringify(result));
        }finally{await context.close();}
    }else if(process.env.PURSUIT_NATIVE_PHASE_ONLY==='1'){
        const context=await browser.createBrowserContext(),page=await classicScreens(await context.newPage());
        try{
            await page.setViewport({width:393,height:852,deviceScaleFactor:2,isMobile:true,hasTouch:true});
            await page.goto('http://127.0.0.1:'+server.address().port+'/',{waitUntil:'load'});
            const errors=[];page.on('pageerror',e=>errors.push(String(e?.stack??e)));
            for(const url of ['/app.css','/modules/rewrite-training.css','/modules/workout-machine-switch.css'])await page.addStyleTag({url});
            await prepareStandaloneFixture(page);
            assert.equal(await page.evaluate(()=>[...document.querySelectorAll('link[rel="stylesheet"]')].every(e=>e.sheet)),true,'actual phase styles loaded');
            if(screenshotDir)await page.exposeFunction('captureWaveRestoration',name=>capture(page,name).then(()=>true));
            const result=await page.evaluate(async()=>{const {runNativePhaseBrowserPilot}=await import('/rewrite-engine/native-phase-browser-pilot.mjs');return runNativePhaseBrowserPilot();});
            assert.deepEqual(errors,[]);
            assert.equal(result.actualChainWorkouts,46);assert.equal(result.mountedPostPeak.actual,true);
            assert.equal(result.mountedPostPeak.sourceWorkouts,45);assert.equal(result.mountedPostPeak.restoredSlots,8);
            assert.equal(result.mountedPostPeak.revocation,true);assert.equal(result.mountedPostPeak.actualCompletion,true);
            assert.equal(result.mountedCrossPeak.crossCycle,true);assert.equal(result.mountedCrossPeak.actualCompletion,true);
            assert.equal(result.mountedCrossPeak.sourceWorkouts,45);assert.equal(result.mountedCrossPeak.restoredSlots,8);
            assert.equal(result.actual,true);assert.equal(result.actualPredecessors,20);assert.equal(result.actualDestinationWorkouts,1);
            assert.deepEqual(result.destinationSets,[127,139,145]);assert.deepEqual(result.operations,['Optimize','Refresh']);
            assert.equal(result.coldReplay,true);console.log('M3E_NATIVE_PHASE_RECONSTRUCTION',JSON.stringify(result));
        }finally{await context.close();}
    }else if(process.env.PURSUIT_NATIVE_RECOVERY_ONLY==='1'||process.env.PURSUIT_ROLLING_RECOVERY_ONLY==='1'){
        const rolling=process.env.PURSUIT_ROLLING_RECOVERY_ONLY==='1';
        const context=await browser.createBrowserContext(),page=await classicScreens(await context.newPage());
        try{
            await page.setViewport({width:393,height:852,deviceScaleFactor:2,isMobile:true,hasTouch:true});
            await page.goto('http://127.0.0.1:'+server.address().port+'/',{waitUntil:'load'});
            for(const url of ['/app.css','/modules/rewrite-training.css','/modules/workout-machine-switch.css'])await page.addStyleTag({url});
            await prepareStandaloneFixture(page);
            if(screenshotDir)await page.exposeFunction('captureOrdinaryRestoration',name=>capture(page,name).then(()=>true));
            const result=await page.evaluate(async rolling=>{const {runNativeRecoveryBrowserPilot}=await import('/rewrite-engine/native-recovery-browser-pilot.mjs');return runNativeRecoveryBrowserPilot({rolling});},rolling);
            assert.equal(result.actual,true);assert.deepEqual(result.workingSets,[8,8,4,8]);assert.equal(result.coldReplay,true);
            assert.deepEqual(result.operations,['Optimize','Refresh','Optimize','Refresh']);
            assert.equal(result.actualWorkouts,rolling?106:4);
            assert.equal(result.ordinaryRestorationConsent.actualCompletion,true);assert.equal(result.ordinaryRestorationConsent.wrongRefused,true);assert.equal(result.ordinaryRestorationConsent.revocation,true);
            if(rolling){assert.equal(result.archivedWeeks,104);assert.equal(result.activeWeeks,2);}
            console.log(rolling?'M3E_ROLLING_NATIVE_RECOVERY_RECONSTRUCTION':'M3E_NATIVE_RECOVERY_RECONSTRUCTION',JSON.stringify(result));
        }finally{await context.close();}
    }else if(process.env.PURSUIT_ROLLING_HISTORY_ONLY==='1'||process.env.PURSUIT_ROLLING_FUTURE_ONLY==='1'){
        const futureOnly=process.env.PURSUIT_ROLLING_FUTURE_ONLY==='1';
        const context=await browser.createBrowserContext(),page=await classicScreens(await context.newPage());
        try{
            await page.setViewport({width:393,height:852,deviceScaleFactor:2,isMobile:true,hasTouch:true});
            await page.goto('http://127.0.0.1:'+server.address().port+'/',{waitUntil:'load'});
            const result=await page.evaluate(async futureOnly=>{const {runRollingMaintenanceBrowserPilot}=await import('/rewrite-engine/rolling-maintenance-browser-pilot.mjs');return runRollingMaintenanceBrowserPilot({futureOnly});},futureOnly);
            assert.equal(result.actual,true);assert.equal(result.actualWorkouts,106);
            assert.equal(result.archivedWeeks,104);assert.equal(result.activeWeeks,2);
            assert.equal(result.coldReplay,true);assert.deepEqual(result.operations,['Optimize','Refresh','Optimize','Refresh']);
            if(futureOnly){assert.equal(result.actualConsent,true);assert.equal(result.reviews.length,2);assert.equal(result.tamperedLayoutRefused,true);assert.equal(result.missingActualRefused,true);}
            console.log(futureOnly?'M3E_ROLLING_FUTURE_INTENT_RECONSTRUCTION':'M3E_ROLLING_NATIVE_MAINTENANCE',JSON.stringify(result));
        }finally{await context.close();}
    }else if(process.env.PURSUIT_COACH_BOUNDARY_ONLY==='1'){
        const context=await browser.createBrowserContext(),page=await classicScreens(await context.newPage());
        try{
            await page.setViewport({width:393,height:852,deviceScaleFactor:2,isMobile:true,hasTouch:true});
            await page.goto('http://127.0.0.1:'+server.address().port+'/',{waitUntil:'load'});
            for(const url of ['/app.css','/modules/rewrite-training.css','/modules/workout-machine-switch.css'])await page.addStyleTag({url});
            const result=await page.evaluate(async()=>{const {runVolumeExperimentBrowserPilot}=await import('/rewrite-engine/volume-experiment-pilot.mjs');return runVolumeExperimentBrowserPilot({boundaryOnly:true});});
            const evidence=result.M3E_COACH_BOUNDARY_DRAFT_DISCOVERY;
            assert.equal(evidence.actual,true);assert.equal(evidence.actualWorkouts,5);assert.equal(evidence.actualCommit,true);assert.equal(evidence.actualCompletion,true);assert.equal(evidence.coldReplay,true);
            console.log('M3E_COACH_BOUNDARY_DRAFT_DISCOVERY',JSON.stringify(evidence));
            assert.equal(result.M3E_FUTURE_SUPERSET_ELIGIBILITY?.actual,true);assert.equal(result.M3E_FUTURE_SUPERSET_ELIGIBILITY.actualWorkouts,6);
            console.log('M3E_FUTURE_SUPERSET_ELIGIBILITY',JSON.stringify(result.M3E_FUTURE_SUPERSET_ELIGIBILITY));
        }finally{await context.close();}
    }else if(process.env.PURSUIT_HIGH_VOLUME_FUTURE_ONLY==='1'){
        const context=await browser.createBrowserContext(),page=await classicScreens(await context.newPage());
        try{
            await page.setViewport({width:393,height:852,deviceScaleFactor:2,isMobile:true,hasTouch:true});
            await page.goto('http://127.0.0.1:'+server.address().port+'/',{waitUntil:'load'});
            const result=await page.evaluate(async()=>{const {runHighVolumeFutureBrowserPilot}=await import('/rewrite-engine/high-volume-future-browser-pilot.mjs');return runHighVolumeFutureBrowserPilot();});
            assert.equal(result.actual,true);assert.equal(result.actualWorkouts,20);assert.deepEqual(result.workingSets,[120,120,120,120]);assert.equal(result.mountedCapacityRefusal,true);assert.equal(result.ordinaryCarry,true);assert.equal(result.exactCarriedCapacity,true);assert.equal(result.mountedMaintenance,true);assert.equal(result.maintenanceReconstruction,true);assert.equal(result.coldReplay,true);
            console.log('M3E_HIGH_VOLUME_FUTURE_INTENT',JSON.stringify(result));
        }finally{await context.close();}
    }else if(process.env.PURSUIT_HIGH_VOLUME_RECOVERY_ONLY==='1'){
        const context=await browser.createBrowserContext(),page=await classicScreens(await context.newPage());
        try{
            await page.setViewport({width:393,height:852,deviceScaleFactor:2,isMobile:true,hasTouch:true});
            await page.goto('http://127.0.0.1:'+server.address().port+'/',{waitUntil:'load'});
            for(const url of ['/app.css','/modules/rewrite-training.css','/modules/workout-machine-switch.css'])await page.addStyleTag({url});
            await prepareStandaloneFixture(page);
            assert.equal(await page.evaluate(()=>[...document.querySelectorAll('link[rel="stylesheet"]')].every(e=>e.sheet)),true,'actual recovery styles loaded');
            if(screenshotDir)await page.exposeFunction('captureHighVolumeReview',name=>capture(page,name).then(()=>true));
            const result=await page.evaluate(async()=>{const {runHighVolumeFutureBrowserPilot}=await import('/rewrite-engine/high-volume-future-browser-pilot.mjs');return runHighVolumeFutureBrowserPilot({recoveryChain:true});});
            assert.equal(result.actual,true);assert.equal(result.actualWorkouts,30);assert.deepEqual(result.workingSets,[120,120,120,120,60,120]);assert.equal(result.actualRecoveryLoads,true);assert.equal(result.actualRestoredIssuance,true);assert.equal(result.exactObservedCoachingEvidence,true);assert.equal(result.coldReplay,true);
            const {postRecoveryBridge,resumedProgression,...recovery}=result;
            console.log('M3E_HIGH_VOLUME_FUTURE_RECOVERY',JSON.stringify(recovery));
            assert.equal(postRecoveryBridge?.actual,true);assert.equal(postRecoveryBridge.actualWorkouts,35);assert.deepEqual(postRecoveryBridge.workingSets,[120,120,120,120,60,120,120]);
            assert.equal(postRecoveryBridge.exactUnchangedPrescription,true);assert.equal(postRecoveryBridge.coldReplay,true);assert.equal(postRecoveryBridge.missingActualRefused,true);assert.equal(postRecoveryBridge.tamperedTemplateRefused,true);
            console.log('M3E_HIGH_VOLUME_POST_RECOVERY_BRIDGE',JSON.stringify(postRecoveryBridge));
            assert.equal(resumedProgression?.actual,true);assert.equal(resumedProgression.actualWorkouts,40);assert.deepEqual(resumedProgression.workingSets,[120,120,120,120,60,120,120,120]);
            assert.equal(resumedProgression.earnedIncrementLb,5);assert.equal(resumedProgression.exactMountedEvidence,true);assert.equal(resumedProgression.coldReplay,true);
            console.log('M3E_HIGH_VOLUME_RESUMED_PROGRESSION',JSON.stringify(resumedProgression));
        }finally{await context.close();}
    }else if(process.env.PURSUIT_PAIRED_FUTURE_ONLY==='1'){
        for(const kind of ['ordered_sequence','superset']){
            const context=await browser.createBrowserContext(),page=await classicScreens(await context.newPage());
            try{
                await page.setViewport({width:393,height:852,deviceScaleFactor:2,isMobile:true,hasTouch:true});
                await page.goto('http://127.0.0.1:'+server.address().port+'/',{waitUntil:'load'});
                const result=await page.evaluate(async kind=>{const {runPairedMaintenanceBrowserPilot}=await import('/rewrite-engine/volume-experiment-pilot.mjs');return runPairedMaintenanceBrowserPilot(kind,{futureOnly:true});},kind);
                assert.equal(result.actual,true);assert.equal(result.actualWorkouts,3);assert.equal(result.kind,kind);assert.equal(result.actualExecutionOrder,true);assert.equal(result.actualConsent,true);assert.equal(result.coldReplay,true);
                console.log('M3E_PAIRED_FUTURE_INTENT',JSON.stringify(result));
            }finally{await context.close();}
        }
    }else if(process.env.PURSUIT_ORDINARY_RECONSTRUCTION_ONLY==='1'){
        const context=await browser.createBrowserContext(),page=await classicScreens(await context.newPage());
        try{
            await page.setViewport({width:393,height:852,deviceScaleFactor:2,isMobile:true,hasTouch:true});
            await page.goto('http://127.0.0.1:'+server.address().port+'/',{waitUntil:'load'});
            const result=await page.evaluate(async()=>{const {runVolumeExperimentBrowserPilot}=await import('/rewrite-engine/volume-experiment-pilot.mjs');return runVolumeExperimentBrowserPilot({ordinaryOnly:true});});
            assert.equal(result.M3E_RENEWED_ORDINARY_OPTIMIZE_REFRESH?.actual,true);
            console.log('M3E_RENEWED_ORDINARY_OPTIMIZE_REFRESH',JSON.stringify(result.M3E_RENEWED_ORDINARY_OPTIMIZE_REFRESH));
        }finally{await context.close();}
        const highContext=await browser.createBrowserContext(),highPage=await classicScreens(await highContext.newPage());
        try{
            await highPage.setViewport({width:393,height:852,deviceScaleFactor:2,isMobile:true,hasTouch:true});
            await highPage.goto('http://127.0.0.1:'+server.address().port+'/',{waitUntil:'load'});
            const high=await highPage.evaluate(async()=>{const {runHighVolumeOrdinaryBrowserPilot}=await import('/rewrite-engine/volume-experiment-pilot.mjs');return runHighVolumeOrdinaryBrowserPilot();});
            assert.equal(high.actual,true);assert.deepEqual(high.workingSets,[120,120,120]);assert.equal(high.renewedCompletions,5);
            const {chain,...first}=high;
            console.log('M3E_RENEWED_HIGH_VOLUME_ULPPL',JSON.stringify(first));
            assert.equal(chain?.actual,true);assert.equal(chain.actualWorkouts,20);assert.deepEqual(chain.workingSets,[120,120,120,120]);
            console.log('M3E_RENEWED_HIGH_VOLUME_ULPPL_CHAIN',JSON.stringify(chain));
        }finally{await highContext.close();}
        for(const kind of ['ordered_sequence','superset']){
            const pairContext=await browser.createBrowserContext(),pairPage=await classicScreens(await pairContext.newPage());
            try{
                await pairPage.setViewport({width:393,height:852,deviceScaleFactor:2,isMobile:true,hasTouch:true});
                await pairPage.goto('http://127.0.0.1:'+server.address().port+'/',{waitUntil:'load'});
                const result=await pairPage.evaluate(async kind=>{const {runPairedMaintenanceBrowserPilot}=await import('/rewrite-engine/volume-experiment-pilot.mjs');return runPairedMaintenanceBrowserPilot(kind);},kind);
                assert.equal(result.actual,true);assert.equal(result.actualWorkouts,3);assert.equal(result.kind,kind);
                assert.deepEqual(result.workingSets,kind==='ordered_sequence'?[7,7,7]:[8,8,8]);
                console.log('M3E_RENEWED_PAIRED_MAINTENANCE',JSON.stringify(result));
            }finally{await pairContext.close();}
        }
    }else{
    // Real mobile shell: no physical stock list, one final consent, exact
    // source archive, deferred machine identity and cold workout recovery.
    if(verifyStartup)for(const route of ['recommended','reviewed-programming']){
        const context=await browser.createBrowserContext(),page=await classicScreens(await context.newPage());
        const origin='http://127.0.0.1:'+server.address().port;
        const startupPageErrors=[];
        page.on('pageerror',error=>{if(startupPageErrors.length<20)startupPageErrors.push(String(error?.stack??error));});
        const click=async title=>{
            await page.waitForFunction(t=>[...document.querySelectorAll('button')].some(b=>b.textContent.trim()===t&&!b.disabled),{timeout:30000},title);
            await page.evaluate(t=>[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===t&&!b.disabled).click(),title);
        };
        const visible=s=>page.waitForSelector(s,{visible:true,timeout:30000});
        const workoutViewport=(width,height=852)=>page.setViewport({width,height,deviceScaleFactor:2,isMobile:true,hasTouch:true});
        const snapshot=()=>page.evaluate(async()=>{
            const {inspectExistingEngineWorkspace,ENGINE_AUTHORITY_FENCE_KEY}=await import('/modules/app-storage-ownership.js');
            return {workspace:await inspectExistingEngineWorkspace(indexedDB),fence:localStorage.getItem(ENGINE_AUTHORITY_FENCE_KEY),raw:localStorage.getItem('wpb:v1')};
        });
        try{
            await workoutViewport(393);
            await page.goto(origin+'/',{waitUntil:'load'});
            const raw=await page.evaluate(async route=>{
                const api=await import('/modules/engine-api.js');
                const {config,ids}=await import('/verification/m265-generation-fixture.mjs');
                const p=api.generateNextProgramForShell({legacyExercises:api.EXERCISES,seed:7010,
                    config:{...config,goal:'hypertrophy',weeks:2,deload:false,progressionStyle:'double',noSupersets:true,noBodyweight:true},
                    makeId:ids('automatic-stock-upgrade')}).program;
                // Disposable reviewed-programming fixture: use canonical movement IDs
                // so whichever ordinary exercise is issued has an original goal.
                const {EXERCISES}=await import('/modules/next-engine/exercise-db.js');
                const goals=route==='reviewed-programming'?Object.fromEntries(EXERCISES.map(e=>[e.id,45])):{db_curl:45};
                const archive=route==='reviewed-programming'?[
                    {id:'archive-a',programId:'deleted-program',date:1000},
                    {id:'archive-missing-reference',date:2000},
                    {id:'archive-b',programId:'deleted-program',date:3000},
                    {id:'archive-c',programId:'other-deleted-program',date:4000}
                ]:[];
                // A saved source with an explicitly archived unsaved draft must
                // remain eligible for later reviewed reconstruction.
                const drafts=route==='reviewed-programming'?{[p.id]:{...structuredClone(p),name:'Unsaved draft — not the saved prescription'}}:{};
                const bytes=JSON.stringify({v:api.STORE_VERSION,savedAt:1000,saved:[p],cycles:[],history:archive,drafts,custom:[],
                    pinnedId:p.id,unit:'lb',unitChosen:true,experience:'advanced',theme:'graphite',seenIntro:999,seenWhatsNew:999,goals,
                    ...(route==='reviewed-programming'?{exNotes:{...Object.fromEntries(EXERCISES.map(e=>[e.id,'Original cue for '+e.id])),'retired-original-exercise':'Keep this original cue'},exSetup:{...Object.fromEntries(EXERCISES.map(e=>[e.id,{seat:'4',old_field:'Unmapped original'}])),'retired-original-exercise':{old_field:'Original retired setup'}},bodyweight:'188.5',measurements:{waist:[{date:Date.parse('2026-11-22T12:00Z'),v:32,unit:'in'}]}}:{}),
                    activeGymId:'automatic-gym',gyms:[{id:'automatic-gym',name:'Saved fixture gym',equipment:config.equipment,
                        limitUnit:'lb',limits:{machine:200},barWeights:{unit:'lb'},platePairs:{lb:{5:2,25:1}},
                        machineVariants:{'seated-curl':{defaultId:'saved-curl-A',legacyHistoryMachineId:'saved-curl-A',
                            instances:[{id:'saved-curl-A',label:'Machine A',active:true,loading:{increment:5}}]}}}]});
                localStorage.setItem('wpb:v1',bytes);return bytes;
            },route);
            // Capture the incumbent on a separate disposable origin with the same input bytes.
            if(screenshotDir&&route==='recommended'){
                const baseline=await browser.createBrowserContext();
                try{
                    const original=await classicScreens(await baseline.newPage());
                    await original.setViewport({width:393,height:852,deviceScaleFactor:2,isMobile:true,hasTouch:true});
                    await original.goto(origin+'/',{waitUntil:'load'});
                    await original.evaluate(bytes=>localStorage.setItem('wpb:v1',bytes),raw);
                    await original.goto(origin+'/startup/index.html',{waitUntil:'load'});
                    await original.waitForSelector('.wpb-tabbar [data-tab="home"]',{visible:true,timeout:30000});
                    for(const tab of ['home','plan','progress','library','profile']){
                        await original.click('.wpb-tabbar [data-tab="'+tab+'"]');
                        await original.waitForFunction(tab=>document.querySelector('.wpb-tabbar [data-tab="'+tab+'"]')?.getAttribute('aria-current')==='page',{timeout:30000},tab);
                        await capture(original,'incumbent-'+tab);
                    }
                }finally{await baseline.close();}
            }
            await page.goto(origin+'/startup/index.html#engine-transfer-review',{waitUntil:'load'});
            await visible('[data-exclusive-transfer-review]');
            await click('Review saved training');
            if(route==='recommended')await click('Review recommended upgrade');
            else{
                if(route==='reviewed-programming'){
                    await visible('[data-draft-archive-choice] input[type="checkbox"]');
                    await page.click('[data-draft-archive-choice] input[type="checkbox"]');
                    assert.equal(await page.$eval('[data-draft-archive-choice] input[type="checkbox"]',e=>e.checked),true);
                }
                await page.waitForFunction(()=>[...document.querySelectorAll('[data-engine-transfer-inventory] fieldset select')].some(e=>e.parentElement.textContent.startsWith('Engine effort ranges')),{timeout:30000});
                await page.evaluate(()=>{
                    const fields=[...document.querySelectorAll('[data-engine-transfer-inventory] fieldset select')];
                    const set=(label,value)=>{const el=fields.find(e=>e.parentElement.textContent.startsWith(label));if(!el)throw Error('Missing '+label);
                        Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(el,value);
                        el.dispatchEvent(new Event('change',{bubbles:true}));};
                    set('Engine effort ranges','upper');set('Warm-up checklist','no');
                });
                await click('Review candidate programming');
                await click('Use flexible scheduling for remaining unreviewed plans');
                await click('Review calendar continuity');
                await click('Review saved settings');
            }
            await visible('[data-compact-upgrade-review]');
            await visible('[data-deferred-stock-summary]');
            await visible('[data-initial-assembly-review]');
            const before=await snapshot();
            assert.equal(before.raw,raw);assert.equal(before.fence,null);assert.equal(before.workspace,null);
            assert.equal(await page.evaluate(()=>document.querySelectorAll('[data-transfer-machine]').length),0,'technical machine form is not mounted until requested');
            await click('Upgrade engine');
            await visible('[data-next-session]');
            let saved=await snapshot(),w=saved.workspace;
            if(route==='reviewed-programming'){
                const evidence=await page.evaluate(async()=>{
                    const {inspectExistingEngineWorkspace}=await import('/modules/app-storage-ownership.js');
                    const {captureLegacyAppSource}=await import('/rewrite-engine/legacy-app-source.mjs');
                    const {reviewMigratedConstruction}=await import('/rewrite-engine/migrated-construction-inputs.mjs');
                    const {verifyLibraryMaterialization}=await import('/rewrite-engine/legacy-library-stage.mjs');
                    const {EXERCISES:legacy}=await import('/modules/engine-api.js');
                    const {EXERCISES}=await import('/modules/next-engine/exercise-db.js');
                    const {fingerprint}=await import('/rewrite-engine/plan-operations.mjs');
                    const w=await inspectExistingEngineWorkspace(indexedDB),stage=w.legacyLibraryStage;
                    const result=stage.batch.results.find(r=>r.status==='suffix_reviewed');
                    const plan=w.plans.find(p=>p.id===result.newPlanId);
                    const storage={getItem:k=>k==='wpb:v1'?stage.archive.store:k==='wpb:live'?stage.archive.live:null};
                    const args={sourceId:result.sourceId,kind:result.kind,baseCatalog:legacy};
                    const without=await captureLegacyAppSource(storage,args);
                    const wrong=await captureLegacyAppSource(storage,{...args,archiveDraftIds:['unapproved-id']});
                    const exact=await captureLegacyAppSource(storage,{...args,archiveDraftIds:stage.batch.archivedDraftIds});
                    const mapped=await reviewMigratedConstruction(w,{planId:plan.id,expectedWorkspaceRevision:w.revision,volumeApproach:'balanced',allowTricepsOnLower:false},EXERCISES);
                    return {approvedIds:stage.batch.archivedDraftIds,sourceId:result.sourceId,
                        noConsentRefused:without.reason==='LEGACY_UNSAVED_PROGRAM_DRAFT',wrongConsentRefused:wrong.reason==='EXACT_DRAFT_ARCHIVE_CONSENT_REQUIRED',
                        exactSource:exact.status==='legacy_app_source_ready'&&exact.sourceFingerprint===result.sourceFingerprint,
                        mappingStatus:mapped.status,mappingReason:mapped.reason??null,mappingDetail:mapped.detail??null,
                        sourceBound:mapped.evidence?.sourceFingerprint===stage.inventory.rawFingerprint,
                        planBound:mapped.evidence?.planFingerprint===await fingerprint(plan),
                        archiveVerified:await verifyLibraryMaterialization(w)};
                });
                assert.deepEqual(evidence.approvedIds,[evidence.sourceId]);
                assert.ok(evidence.noConsentRefused&&evidence.wrongConsentRefused&&evidence.exactSource&&evidence.archiveVerified,JSON.stringify(evidence));
                assert.equal(evidence.mappingStatus,'migrated_construction_ready',JSON.stringify(evidence));
                assert.ok(evidence.sourceBound&&evidence.planBound,JSON.stringify(evidence));
                assert.deepEqual(await snapshot(),saved,'draft archive reconstruction review is read-only');
                console.log('M3E_MIGRATED_DRAFT_RECONSTRUCTION',JSON.stringify({...evidence,sourceUnchanged:true,readOnly:true}));
                await navigate(page,'Program');
                const migrated=await visible('[data-migrated-reconstruction]');
                const source=w.plans.find(p=>p.id===w.selectedTrainingPlanId)??w.plans[0];
                const last=source.weeks.at(-1);
                assert.ok(last.status==='planned'&&source.weeks.length>=2);
                const expected=source.weeks.filter((week,i)=>week.status==='planned'&&source.weeks.slice(i).every(x=>x.status==='planned')).map(week=>week.id);
                assert.deepEqual(await page.evaluate(()=>Array.from(document.querySelectorAll('[data-migrated-reconstruction-start-week] option'),o=>o.value)),['',...expected]);
                await page.select('[data-migrated-reconstruction-start-week]',last.id);
                await page.waitForFunction(()=>document.querySelector('[data-migrated-reconstruction-count]')?.dataset.migratedReconstructionCount==='1',{timeout:30000});
                assert.equal(await migrated.$eval('button',b=>b.disabled),true,'missing explicit mapping choices cannot be approved');
                // Build the expected request using the existing authoritative
                // review owner. If infeasible, the real UI must show refusal,
                // never broaden the selected suffix or change training.
                const readExpected=async(operation)=>page.evaluate(async({lastId,operation})=>{
                    const {inspectExistingEngineWorkspace}=await import('/modules/app-storage-ownership.js');
                    const {createBrowserTrainingController}=await import('/rewrite-engine/browser-training-controller.mjs');
                    const {EXERCISES}=await import('/modules/next-engine/exercise-db.js');
                    const w=await inspectExistingEngineWorkspace(indexedDB),plan=w.plans.find(p=>p.id===w.selectedTrainingPlanId)??w.plans[0];
                    const controller=createBrowserTrainingController({read:async()=>structuredClone(w),compareAndSwap:async()=>{throw Error('READ_ONLY_REVIEW_FIXTURE');}});
                    const request={planId:plan.id,expectedWorkspaceRevision:w.revision,volumeApproach:'balanced',allowTricepsOnLower:false,fromWeekId:lastId};
                    const invalid=await controller.reviewMigratedPlan({...request,operation:'optimize',fromWeekId:'missing-week'},EXERCISES);
                    const r=await controller.reviewMigratedPlan({...request,operation},EXERCISES);
                    return {invalid:invalid.reason,operation,status:r.status,reason:r.reason??null,scope:r.proposal?.scopeWeekIds??null,
                        proposedWeeks:r.proposal?.plan.weeks??null,fingerprint:r.approvalFingerprint??null,
                        protected:r.status==='operation_review'?plan.weeks.slice(0,-1).every((week,i)=>JSON.stringify(week)===JSON.stringify(r.proposal.plan.weeks[i])):null};
                },{lastId:last.id,operation});
                const chooseMigrationScope=async()=>{
                    await visible('[data-migrated-reconstruction]');
                    await page.evaluate(lastId=>{
                        const fields=[...document.querySelectorAll('[data-migrated-reconstruction] select')];
                        const set=(field,value)=>{Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(field,value);field.dispatchEvent(new Event('change',{bubbles:true}));};
                        set(fields[0],'balanced');set(fields[1],'no');set(fields[2],lastId);
                    },last.id);
                    await page.waitForFunction(lastId=>document.querySelector('[data-migrated-reconstruction-start-week]')?.value===lastId&&
                        document.querySelector('[data-migrated-reconstruction-count]')?.dataset.migratedReconstructionCount==='1',{timeout:30000},last.id);
                };
                const reviewed=[],commits=[];
                const protectedWorkspace=(workspace)=>Object.fromEntries(Object.entries(workspace).filter(([k])=>!['revision','plans','operationJournal','operationUndo','selectedTrainingPlanId'].includes(k)));
                const cards=()=>page.evaluate(()=>Array.from(document.querySelectorAll('[data-reviewed-week-card]'),e=>e.dataset.reviewedWeekCard));
                for(const operation of ['optimize','refresh']){
                    const result=await readExpected(operation),before=await snapshot();
                    assert.equal(result.invalid,'INVALID_RECONSTRUCTION_SUFFIX');
                    assert.deepEqual(before,saved);
                    const title=operation[0].toUpperCase()+operation.slice(1);
                    const reviewButton='Review '+title;
                    await chooseMigrationScope();
                    await click(reviewButton);
                    await page.waitForFunction(()=>document.querySelector('main')?.getAttribute('aria-busy')==='false',{timeout:60000});
                    if(result.status==='operation_review'){
                        assert.deepEqual(result.scope,[last.id]);assert.equal(result.protected,true);
                        await visible('[data-reconstruction-overview]');
                        assert.deepEqual(await cards(),[String(last.absoluteWeek)]);
                        await click('Cancel review');
                        await page.waitForSelector('[data-settings-review]',{hidden:true});
                    }else if(result.status==='operation_unchanged'){
                        assert.equal(await page.$('[data-settings-review]'),null);
                        assert.ok(await page.evaluate(()=>document.body.textContent.includes('already up to date')));
                    }else{
                        assert.equal(await page.$('[data-settings-review]'),null);
                        assert.ok(result.reason,'explicit authoritative refusal');
                        const message=result.reason.replace(/[_:-]+/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
                        assert.ok(await page.evaluate(message=>document.body.textContent.includes(message),message),'visible exact refusal: '+result.reason);
                    }
                    assert.deepEqual(await snapshot(),before,'scoped migrated review/cancel leaves all data unchanged');
                    reviewed.push({operation,status:result.status,reason:result.reason,scope:result.scope,protected:result.protected});
                    if(result.status!=='operation_review')continue;
                    // Re-review the identical scope and actually apply the
                    // exact proposal. An unchanged or refused proposal never
                    // counts as a successful reconstruction commit.
                    await click(reviewButton);
                    await visible('[data-reconstruction-overview]');
                    await page.waitForFunction(()=>document.querySelector('main')?.getAttribute('aria-busy')==='false',{timeout:60000});
                    assert.deepEqual(await cards(),[String(last.absoluteWeek)]);
                    assert.deepEqual(await snapshot(),before);
                    await click('Apply reviewed plan');
                    await page.waitForFunction(()=>document.querySelector('main')?.getAttribute('aria-busy')==='false'&&
                        [...document.querySelectorAll('button')].some(b=>b.textContent==='Undo last settings change'&&!b.disabled),{timeout:60000});
                    const applied=await snapshot(),prior=before.workspace.plans.find(p=>p.id===source.id),next=applied.workspace.plans.find(p=>p.id===source.id);
                    assert.equal(applied.workspace.revision,before.workspace.revision+1);
                    assert.deepEqual(next.weeks,result.proposedWeeks);
                    assert.deepEqual(next.weeks.slice(0,-1),prior.weeks.slice(0,-1));
                    assert.deepEqual(protectedWorkspace(applied.workspace),protectedWorkspace(before.workspace));
                    assert.equal(applied.raw,before.raw);assert.equal(applied.fence,before.fence);
                    const receipt=applied.workspace.operationJournal.at(-1);
                    assert.equal(receipt.kind,'commit');assert.equal(receipt.operation,operation);assert.equal(receipt.approvalFingerprint,result.fingerprint);
                    const recipeReady=await page.evaluate(async planId=>{
                        const {inspectExistingEngineWorkspace}=await import('/modules/app-storage-ownership.js');
                        const {restoreSavedConstruction}=await import('/rewrite-engine/plan-operations.mjs');
                        const {EXERCISES}=await import('/modules/next-engine/exercise-db.js');
                        const current=await inspectExistingEngineWorkspace(indexedDB);
                        return (await restoreSavedConstruction(current.plans.find(p=>p.id===planId),EXERCISES)).status==='saved_construction_ready';
                    },source.id);
                    assert.equal(recipeReady,true,'scoped migrated reconstruction must preserve usable recipe');
                    await click('Undo last settings change');
                    await page.waitForFunction(()=>document.querySelector('main')?.getAttribute('aria-busy')==='false'&&
                        ![...document.querySelectorAll('button')].some(b=>b.textContent==='Undo last settings change'),{timeout:60000});
                    const undone=await snapshot(),restored=undone.workspace.plans.find(p=>p.id===source.id);
                    assert.equal(undone.workspace.revision,applied.workspace.revision+1);
                    assert.deepEqual({...restored,revision:prior.revision},prior);
                    assert.deepEqual(protectedWorkspace(undone.workspace),protectedWorkspace(before.workspace));
                    assert.equal(undone.raw,before.raw);assert.equal(undone.fence,before.fence);
                    assert.deepEqual(undone.workspace.selectedTrainingPlanId,before.workspace.selectedTrainingPlanId);
                    assert.equal(undone.workspace.operationJournal.at(-1).kind,'undo');
                    assert.equal(undone.workspace.operationJournal.at(-1).commitId,receipt.id);
                    commits.push({operation,week:last.absoluteWeek,actualCommit:true,exactProposal:true,recipeReady:true,undo:true,outsideUnchanged:true,archiveAndAuthorityUnchanged:true});
                    saved=undone;w=undone.workspace;
                }
                assert.deepEqual(commits.map(c=>c.operation),['optimize','refresh'],'this exact reviewed-programming fixture must actually commit and undo both operations');
                console.log('M3E_MIGRATED_SCOPED_RECONSTRUCTION',JSON.stringify({selectedWeek:last.absoluteWeek,invalidRefused:true,reviewed,commits,readOnlyReviews:true,sourceUnchangedAfterUndo:true}));
                await navigate(page,'Home');
            }
            const navigation=await page.evaluate(async()=>{
                const {inspectOriginalNavigation}=await import('/rewrite-engine/browser-ui-navigation-pilot.mjs');
                return inspectOriginalNavigation(document);
            });
            assert.deepEqual(navigation.labels,['Today','Plan','Progress','Exercises','You']);
            assert.equal(navigation.selected,'home');
            assert.ok(navigation.noPrototypeStrip&&navigation.icons&&navigation.visible&&navigation.belowContent,JSON.stringify(navigation));
            await capture(page,route+'-activated-today');
            if(route==='recommended'){
                await auditMountedDestinationGeometry(page,'Home');
                const beforeOutline=await snapshot();
                await page.$eval('[data-today-outline-toggle]',el=>el.scrollIntoView({block:'center',behavior:'instant'}));
                await page.click('[data-today-outline-toggle]');
                await page.waitForFunction(()=>document.querySelector('[data-today-outline-toggle]')?.getAttribute('aria-expanded')==='false'&&
                    document.querySelector('[data-today-outline-content]')?.hidden===true);
                await capture(page,route+'-today-outline-collapsed');
                await page.click('[data-today-outline-toggle]');
                await page.waitForFunction(()=>document.querySelector('[data-today-outline-toggle]')?.getAttribute('aria-expanded')==='true'&&
                    document.querySelector('[data-today-outline-content]')?.hidden===false);
                assert.deepEqual(await snapshot(),beforeOutline,'Today outline toggle is presentation only');
                console.log('M3E_TODAY_OUTLINE_CONTEXT',JSON.stringify({actual:true,collapse:true,expand:true,taskFirst:true,independentOutline:true,geometry:true,immutable:true}));
                for(const destination of ['Plan','Program','Progress','Exercises','Profile','Settings']){
                    await navigate(page,destination);
                    await auditMountedDestinationGeometry(page,destination);
                    await capture(page,route+'-'+destination.toLowerCase());
                    if(destination==='Program'){
                        const before=await snapshot(),original=page.viewport();
                        const selectedWeek=await page.$eval('[data-program-edit-week]',el=>({original:el.value,planned:[...el.options].find(o=>/· Planned$/i.test(o.textContent.trim()))?.value}));
                        assert.ok(selectedWeek.planned,'recommended fixture includes an unissued week');
                        const geometry=[];
                        try{
                            await page.select('[data-program-edit-week]',selectedWeek.planned);
                            await page.waitForSelector('[data-program-day-scope]:not(:disabled)');
                            const day=await page.$eval('[data-program-day-scope]',el=>[...el.options].find(o=>o.value)?.value);
                            assert.ok(day);await page.select('[data-program-day-scope]',day);
                            await page.waitForSelector('[data-program-exercise-scope]:not(:disabled)');
                            const slot=await page.$eval('[data-program-exercise-scope]',el=>[...el.options].find(o=>o.value)?.value);
                            assert.ok(slot);await page.select('[data-program-exercise-scope]',slot);
                            await page.waitForFunction(slot=>document.querySelector('[data-program-exercise-scope]')?.value===slot&&document.querySelector('.wpb-rewrite-program-edit-heading')?.textContent==='Exercise settings',{},slot);
                            await page.evaluate(()=>{window.__adaptiveProgramPane=document.querySelector('[data-program-edit-pane]');});
                            for(const width of [320,393,840,1280]){
                                await page.setViewport({...original,width,height:width>=840?900:852});
                                const row=await page.$eval('[data-program-adaptive-workspace]',async el=>{
                                    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
                                    const context=el.querySelector('[data-program-day-context]'),pane=el.querySelector('[data-program-edit-pane]'),bounds=el.getBoundingClientRect(),a=context.getBoundingClientRect(),b=pane.getBoundingClientRect();
                                    const available=el.clientWidth,split=b.left>=a.right-1&&Math.abs(b.top-a.top)<=2;
                                    return {available,split,samePane:window.__adaptiveProgramPane===pane,contained:[a,b].every(r=>r.left>=bounds.left-1&&r.right<=bounds.right+1),overflow:el.scrollWidth>available+1,
                                        scope:context.querySelector('[data-program-exercise-scope]').value,touch:context.querySelector('[data-program-exercise-scope]').getBoundingClientRect().height};
                                });
                                assert.ok(row.samePane&&row.contained&&!row.overflow&&row.scope===slot&&row.touch>=47.9&&row.split===(row.available>=640),JSON.stringify(row));
                                geometry.push({width,...row});
                                await page.$eval('[data-program-adaptive-workspace]',el=>el.scrollIntoView({block:'start',behavior:'instant'}));
                                await capture(page,route+'-program-adaptive-editor-'+width);
                            }
                            assert.ok(geometry.some(row=>row.split),'expanded viewport must make the actual Program pane wide enough for two columns');
                            assert.deepEqual(await snapshot(),before,'adaptive Program geometry and selection are read-only');
                            console.log('M3E_PROGRAM_ADAPTIVE_GEOMETRY',JSON.stringify({actual:true,geometry,immutable:true}));
                        }finally{
                            await page.setViewport(original);
                            await page.evaluate(()=>{delete window.__adaptiveProgramPane;});
                            await page.select('[data-program-day-scope]','');
                            await page.select('[data-program-edit-week]',selectedWeek.original);
                        }
                    }
                    if(destination==='Exercises'){
                        await page.waitForSelector('.wpb-library-filter-strip--muscles button',{timeout:30000});
                        const filters=await page.evaluate(async()=>{
                            const {EXERCISES}=await import('/modules/next-engine/exercise-db.js');
                            const scope=document.querySelector('.wpb-library');
                            const rows=()=>Array.from(scope.querySelectorAll('[data-exercise-id]')).map(e=>e.dataset.exerciseId).sort();
                            const tick=()=>new Promise(r=>setTimeout(r,50));
                            const choose=async(strip,title)=>{
                                const b=Array.from(scope.querySelectorAll('.wpb-library-filter-strip--'+strip+' button')).find(e=>e.textContent.trim()===title);
                                if(!b)throw Error('Missing original library '+title+' control');
                                b.click();await tick();
                            };
                            const initial=rows();
                            await choose('muscles','Chest');await choose('equipment','Barbell');
                            const actual=rows(),expected=EXERCISES.filter(e=>e.muscles?.chest?.role==='primary'&&e.equipment?.includes('barbell')).map(e=>e.id).sort();
                            const segments=Array.from(scope.querySelectorAll('[data-exercise-id]')).map(e=>e.dataset.seg);
                            const selected=Array.from(scope.querySelectorAll('.wpb-library-filter-strip [aria-pressed="true"]')).map(e=>e.textContent.trim());
                            await choose('muscles','All muscles');await choose('equipment','Any equipment');
                            const reset=rows();
                            return {initial,actual,expected,segments,selected,reset,canonical:EXERCISES.map(e=>e.id).sort()};
                        });
                        assert.deepEqual(filters.initial,filters.canonical);
                        assert.deepEqual(filters.actual,filters.expected);
                        assert.ok(filters.actual.length>1&&filters.actual.length<filters.initial.length);
                        assert.deepEqual(filters.selected,['Chest','Barbell']);
                        assert.equal(filters.segments[0],'start');assert.equal(filters.segments.at(-1),'end');
                        assert.deepEqual(filters.reset,filters.initial);
                        await page.type('input[aria-label="Search exercises"]','zz-no-matching-exercise-zz');
                        await page.waitForSelector('.wpb-library-empty-action',{timeout:10000});
                        await page.click('.wpb-library-empty-action');
                        await page.waitForFunction(count=>document.querySelectorAll('.wpb-library [data-exercise-id]').length===count,{},filters.initial.length);
                        await page.evaluate(()=>document.querySelector('.wpb-library [data-exercise-id="db_curl"]').click());
                        await page.waitForSelector('[data-library-exercise-detail="db_curl"]');
                        const detailBefore=await snapshot(),detailViewport=page.viewport(),detailGeometry=[];
                        const sectionKeys=await page.$$eval('[data-exercise-detail-jump]',els=>els.map(el=>el.dataset.exerciseDetailJump));
                        assert.ok(sectionKeys.includes('equipment')&&sectionKeys.includes('notes')&&sectionKeys.includes('history'));
                        await page.evaluate(()=>{window.__exerciseDetailFormReference=document.querySelector('[data-exercise-form-reference="db_curl"]');});
                        assert.equal(await page.$eval('[data-exercise-detail-navigation]',el=>el.open),false,'secondary navigation is quiet by default');
                        for(const key of sectionKeys){
                            await page.$eval('[data-exercise-detail-navigation] summary',el=>el.click());
                            await page.waitForFunction(()=>document.querySelector('[data-exercise-detail-navigation]')?.open===true);
                            await page.$eval('[data-exercise-detail-jump="'+key+'"]',el=>el.click());
                            await page.waitForFunction(key=>document.activeElement?.dataset.exerciseDetailSection===key&&!document.querySelector('[data-exercise-detail-navigation]')?.open,{},key);
                            assert.equal(await page.evaluate(()=>window.__exerciseDetailFormReference===document.querySelector('[data-exercise-form-reference="db_curl"]')),true);
                        }
                        await page.$eval('[data-exercise-detail-overview-return]',el=>el.click());
                        await page.waitForFunction(()=>document.activeElement?.dataset.exerciseDetailSection==='overview');
                        try{
                            for(const width of [320,393,840,1280]){
                                await page.setViewport({...detailViewport,width,height:width>=840?900:852});
                                await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
                                await page.$eval('[data-exercise-detail-navigation] summary',el=>el.click());
                                await page.waitForFunction(()=>document.querySelector('[data-exercise-detail-navigation]')?.open===true);
                                const record=await page.$eval('[data-exercise-detail-section="overview"]',el=>{
                                    const rect=el.getBoundingClientRect(),controls=[...el.querySelectorAll('[data-exercise-detail-jump]')],muscles=el.querySelector('.wpb-rewrite-exercise-muscles'),form=el.querySelector('.wpb-rewrite-exercise-form-section');
                                    return {width:innerWidth,links:controls.length,touch:controls.every(b=>b.getBoundingClientRect().height>=47.5&&b.getBoundingClientRect().width>=47.5),
                                        contained:controls.every(b=>{const r=b.getBoundingClientRect();return r.left>=rect.left-1&&r.right<=rect.right+1&&b.scrollWidth<=b.clientWidth+1;}),
                                        muscleFirst:!!(muscles.compareDocumentPosition(form)&Node.DOCUMENT_POSITION_FOLLOWING),roleCount:muscles.querySelectorAll('[data-library-muscle-role]').length,noOverflow:el.scrollWidth<=el.clientWidth+1};
                                });
                                assert.ok(record.width===width&&record.links===sectionKeys.length&&record.touch&&record.contained&&record.muscleFirst&&record.roleCount>0&&record.noOverflow,JSON.stringify(record));
                                detailGeometry.push(record);
                                await page.$eval('[data-exercise-detail-navigation] summary',el=>el.click());
                                await page.waitForFunction(()=>document.querySelector('[data-exercise-detail-navigation]')?.open===false);
                                await page.$eval('[data-exercise-detail-section="overview"]',el=>el.scrollIntoView({block:'start',behavior:'instant'}));
                                await capture(page,route+'-exercise-detail-overview-'+width);
                            }
                        }finally{await page.setViewport(detailViewport);}
                        assert.deepEqual(await snapshot(),detailBefore,'exercise detail task navigation is read only');
                        console.log('M3E_EXERCISE_DETAIL_TASK_NAVIGATION',JSON.stringify({actual:true,sections:sectionKeys,focus:true,overviewReturn:true,formRetained:true,collapsedByDefault:true,geometry:detailGeometry,readOnly:true}));
                        const loadArchiveGoal=await page.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(b=>b.textContent==='Load verified exercise history');if(b){b.click();return true;}return false;});
                        await page.waitForSelector('[data-archived-exercise-goal="db_curl"]');
                        const goalRef=await page.$eval('[data-archived-exercise-goal="db_curl"]',el=>({text:el.textContent,copy:!!el.querySelector('[data-copy-archived-goal]')}));
                        assert.ok(goalRef.text.includes('45 lb')&&goalRef.text.includes('No equipment or attachment was recorded'));
                        assert.equal(goalRef.copy,false,'cannot assign a legacy goal to an invented scope');
                        assert.deepEqual(await snapshot(),saved,'archived goal reference read only');
                        console.log('M3E_ARCHIVED_EXERCISE_GOAL',JSON.stringify({reference:true,load:45,unit:'lb',unscopedRefused:true,sourceUnchanged:true}));
                        await click('Back to exercises');
                        await page.waitForSelector('.wpb-library-tool[data-tool="plates"]');
                        await page.click('.wpb-library-tool[data-tool="plates"]');
                        await page.waitForSelector('[data-calculator-inventory-unavailable]',{timeout:10000});
                        assert.equal(await page.$eval('#calculator-target',el=>el.disabled),true,'deferred bar cannot fabricate plate layout');
                        const calculatorPlateContext=await page.$eval('[data-calculator-task-context="plates"]',el=>({gym:el.querySelector('[aria-label="Calculator gym"]').value,unit:el.querySelector('[aria-label="Calculator unit"]').value,taskFirst:!!(el.parentElement.querySelector('.wpb-calculator-tabs').compareDocumentPosition(el)&Node.DOCUMENT_POSITION_FOLLOWING)}));
                        assert.equal(calculatorPlateContext.taskFirst,true);
                        await page.click('[aria-label="Close Calculators"]');
                        await page.waitForSelector('.wpb-loading-calculator',{hidden:true});
                        await page.click('.wpb-library-tool[data-tool="rir"]');
                        await page.waitForSelector('#calculator-orm-weight');
                        await page.type('#calculator-orm-weight','200');await page.type('#calculator-orm-reps','8');
                        await page.waitForSelector('[data-estimated-max]');
                        assert.equal(await page.$eval('[data-estimated-max]',el=>Number(el.dataset.estimatedMax)),253);
                        assert.equal(await page.evaluate(()=>document.querySelectorAll('[data-rir-load]').length),24);
                        const calculatorRirContext=await page.$eval('[data-calculator-task-context="orm"]',el=>({gymHidden:!el.querySelector('[aria-label="Calculator gym"]'),unit:el.querySelector('[aria-label="Calculator unit"]').value,taskFirst:!!(el.parentElement.querySelector('.wpb-calculator-tabs').compareDocumentPosition(el)&Node.DOCUMENT_POSITION_FOLLOWING),rirFirst:!!(el.parentElement.querySelector('.wpb-calculator-rir').compareDocumentPosition(el.parentElement.querySelector('.wpb-calculator-percentages'))&Node.DOCUMENT_POSITION_FOLLOWING)}));
                        assert.deepEqual(calculatorRirContext,{gymHidden:true,unit:calculatorPlateContext.unit,taskFirst:true,rirFirst:true});
                        await page.waitForFunction(()=>{const el=document.querySelector('.wpb-loading-calculator');return !!el&&Number(getComputedStyle(el).opacity)>=.99&&[el,el.parentElement].every(node=>node.getAnimations().every(a=>a.playState!=='running'||a.effect?.getTiming().iterations===Infinity));});
                        const calculatorViewport=page.viewport(),calculatorGeometry=[];
                        try{
                            for(const width of [320,393,840,1280]){
                                await page.setViewport({...calculatorViewport,width,height:width>=840?900:852});
                                const record=await page.$eval('.wpb-loading-calculator',el=>{
                                    const context=el.querySelector('[data-calculator-task-context="orm"]'),tabs=[...el.querySelectorAll('.wpb-calculator-tabs button')],unit=context.querySelector('select'),rects=[...tabs,unit].map(e=>e.getBoundingClientRect());
                                    const frame=el.getBoundingClientRect();
                                    return {width:document.documentElement.clientWidth,tabs:tabs.length,touch:rects.every(r=>r.height>=47.5),contained:rects.every(r=>r.left>=frame.left-1&&r.right<=frame.right+1&&r.width>0),gymHidden:!context.querySelector('[aria-label="Calculator gym"]'),rirCells:el.querySelectorAll('[data-rir-load]').length};
                                });
                                assert.ok(record.tabs===2&&record.touch&&record.contained&&record.gymHidden&&record.rirCells===24,JSON.stringify(record));
                                calculatorGeometry.push({...record,requestedWidth:width});
                                await capture(page,route+'-calculator-rir-'+width);
                            }
                        }finally{await page.setViewport(calculatorViewport);}
                        await capture(page,route+'-calculator-rir');
                        const percentLoad=await page.$eval('[data-calculator-percent]',el=>el.querySelector('strong').textContent.split(' ')[0]);
                        await page.click('[data-calculator-percent]');
                        await page.waitForSelector('[data-calculator-task-context="plates"]');
                        assert.equal(await page.$eval('#calculator-target',el=>el.value),percentLoad);
                        assert.equal(await page.$eval('[aria-label="Calculator gym"]',el=>el.value),calculatorPlateContext.gym);
                        assert.equal(await page.$eval('#calculator-target',el=>el.disabled),true,'percent transfer must not fabricate deferred stock');
                        await capture(page,route+'-calculator-percent-plate-context');
                        await page.click('.wpb-calculator-tabs button:nth-child(2)');
                        await page.waitForSelector('[data-estimated-max]');
                        assert.equal(await page.$eval('#calculator-orm-weight',el=>el.value),'200');
                        assert.equal(await page.$eval('#calculator-orm-reps',el=>el.value),'8');
                        assert.equal(await page.$eval('[data-estimated-max]',el=>Number(el.dataset.estimatedMax)),253);
                        assert.deepEqual(await snapshot(),saved,'calculator task navigation and estimate remain read-only');
                        console.log('M3E_CALCULATOR_TASK_CONTEXT',JSON.stringify({plateContext:calculatorPlateContext,rirContext:calculatorRirContext,geometry:calculatorGeometry,percentTransfer:true,deferredRefused:true,retainedEstimate:253,readOnly:true}));
                        await page.click('[aria-label="Close Calculators"]');
                        await page.waitForSelector('.wpb-loading-calculator',{hidden:true});
                        console.log('ORIGINAL_DEFERRED_CALCULATOR_ACCEPTANCE',JSON.stringify({deferredRefused:true,estimatedMax:253,rirCells:24,workspaceReadOnly:true}));
                        console.log('ORIGINAL_LIBRARY_FILTER_ACCEPTANCE',JSON.stringify({catalog:filters.initial.length,filtered:filters.actual.length,segments:filters.segments,selected:filters.selected,reset:true}));
                    }
                    if(destination==='Profile'){
                        await page.waitForSelector('[data-original-profile] [data-profile-level]');
                        const identity=await page.evaluate(async()=>{
                            const {ACHIEVEMENT_DEFINITIONS}=await import('/rewrite-engine/achievements.mjs');
                            const root=document.querySelector('[data-original-profile]'),level=root.querySelector('[data-profile-level]');
                            return {name:root.querySelector('.wpb-profile-name').textContent,level:Number(level.dataset.profileLevel),
                                earned:Number(level.dataset.profileMilestoneEarned),total:Number(level.dataset.profileMilestoneTotal),
                                expected:ACHIEVEMENT_DEFINITIONS.length,shareDisabled:root.querySelector('[aria-label="Share profile"]').disabled,
                                strength:!!root.querySelector('.wpb-profile-strength-link')};
                        });
                        assert.ok(identity.name&&identity.strength&&!identity.shareDisabled);
                        assert.equal(identity.level,1);assert.equal(identity.earned,0);assert.equal(identity.total,identity.expected);
                        await page.evaluate(()=>[...document.querySelectorAll('[data-original-profile] button')].find(b=>b.textContent==='Edit display name').click());
                        await page.waitForSelector('[data-profile-name-editor] input');
                        await page.type('[data-profile-name-editor] input','Pursuit Test Athlete');
                        await page.click('[data-profile-name-editor] button[type=submit]');
                        await page.waitForFunction(()=>document.querySelector('.wpb-profile-name')?.textContent==='Pursuit Test Athlete');
                        assert.deepEqual(await snapshot(),saved,'display name must not change training or legacy authority');
                        // Exercise the real saved identity, not just the placeholder.
                        // Restore viewport even when a geometry assertion fails.
                        const identityViewport=page.viewport(),identityGeometry=[];
                        try{
                            for(const width of [320,393,840,1280]){
                                await page.setViewport({...identityViewport,width,height:width>=840?900:852});
                                const row=await page.$eval('[data-original-profile] .wpb-profile-person',async header=>{
                                    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
                                    const name=header.querySelector('.wpb-profile-name'),edit=header.querySelector('.wpb-profile-edit'),share=header.querySelector('.wpb-profile-share-action');
                                    const bounds=header.getBoundingClientRect(),nr=name.getBoundingClientRect(),er=edit.getBoundingClientRect(),sr=share.getBoundingClientRect();
                                    const inside=r=>r.left>=bounds.left-1&&r.right<=bounds.right+1;
                                    return {width:innerWidth,name:name.textContent,readable:getComputedStyle(name).whiteSpace==='normal'&&name.scrollWidth<=name.clientWidth+1&&name.scrollHeight<=name.clientHeight+1,
                                        contained:[nr,er,sr].every(inside),editHeight:er.height,shareWidth:sr.width,shareHeight:sr.height,nonoverlap:nr.right<=sr.left+1,
                                        overflow:header.scrollWidth>header.clientWidth+1};
                                });
                                assert.ok(row.name==='Pursuit Test Athlete'&&row.readable&&row.contained&&row.nonoverlap&&!row.overflow&&row.editHeight>=47.9&&row.shareWidth>=47.9&&row.shareHeight>=47.9,JSON.stringify(row));
                                identityGeometry.push(row);
                                await capture(page,route+'-profile-saved-name-'+width);
                            }
                        }finally{await page.setViewport(identityViewport);}
                        console.log('M3E_PROFILE_IDENTITY_GEOMETRY',JSON.stringify({rows:identityGeometry,immutable:true}));
                        assert.deepEqual(await snapshot(),saved,'identity layout must not change training or legacy authority');
                        await navigate(page,'Plan');await navigate(page,'Profile');
                        await page.waitForFunction(()=>document.querySelector('.wpb-profile-name')?.textContent==='Pursuit Test Athlete');
                        await page.evaluate(()=>[...document.querySelectorAll('[data-original-profile] button')].find(b=>b.textContent==='Edit display name').click());
                        await page.$eval('[data-profile-name-editor] input',el=>{
                            Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,'');
                            el.dispatchEvent(new Event('input',{bubbles:true}));
                        });
                        await page.click('[data-profile-name-editor] button[type=submit]');
                        await page.waitForFunction(()=>document.querySelector('.wpb-profile-name')?.textContent==='Your profile');
                        const savedShare=await page.evaluate(()=>localStorage.getItem('wpb:profile-layout-v1'));
                        await page.click('[data-original-profile] [aria-label="Share profile"]');
                        await page.waitForSelector('[data-verified-profile-share]');
                        await page.click('[data-profile-share-choice="favorites"]');
                        await page.waitForSelector('[data-profile-favorite="0"]');
                        const favorite=await page.evaluate(()=>document.querySelector('[data-profile-favorite="0"] option[value="db_curl"]')?.value);
                        assert.equal(favorite,'db_curl');
                        await page.select('[data-profile-favorite="0"]',favorite);
                        await page.waitForFunction(()=>document.querySelector('[data-card-metric="favorites"]')?.textContent.includes('Curl'));
                        await page.evaluate(()=>[...document.querySelectorAll('[data-verified-profile-share] button')].find(b=>b.textContent==='Save share choices').click());
                        await page.waitForFunction(()=>JSON.parse(localStorage.getItem('wpb:profile-layout-v1')).favorites.includes('db_curl'));
                        const exported=await page.evaluate(()=>{
                            const old=HTMLAnchorElement.prototype.click;let result=null;
                            HTMLAnchorElement.prototype.click=function(){if(this.download==='pursuit-iron-profile.png')result={name:this.download,png:this.href.startsWith('data:image/png;base64,'),length:this.href.length};};
                            try{[...document.querySelectorAll('[data-verified-profile-share] button')].find(b=>b.textContent==='Download profile card').click();return result;}
                            finally{HTMLAnchorElement.prototype.click=old;}
                        });
                        assert.ok(exported?.png&&exported.length>1000);
                        await page.evaluate(()=>[...document.querySelectorAll('[data-verified-profile-share] button')].find(b=>b.textContent==='Close share card').click());
                        await navigate(page,'Plan');await navigate(page,'Profile');
                        await page.waitForSelector('[data-original-profile] [aria-label="Share profile"]:not(:disabled)');
                        await page.click('[data-original-profile] [aria-label="Share profile"]');
                        await page.waitForFunction(()=>document.querySelector('[data-profile-favorite="0"]')?.value==='db_curl');
                        await page.evaluate(raw=>{if(raw===null)localStorage.removeItem('wpb:profile-layout-v1');else localStorage.setItem('wpb:profile-layout-v1',raw);},savedShare);
                        await navigate(page,'Plan');await navigate(page,'Profile');
                        await page.waitForSelector('[data-original-profile]');
                        assert.deepEqual(await snapshot(),saved,'share preferences and export do not change training or legacy authority');
                        console.log('M3E_VERIFIED_PROFILE_SHARE',JSON.stringify({png:exported.png,retained:true,sourceUnchanged:true}));
                        await page.click('.wpb-profile-edit');
                        assert.equal(await page.evaluate(()=>!!document.activeElement?.closest('[data-profile-settings]')),true);
                        await page.evaluate(()=>document.querySelector('.wpb-profile-achievement-glance').click());
                        await page.waitForSelector('.wpb-profile-achievement-board .wpb-profile-achievement-tile');
                        await page.evaluate(()=>document.querySelector('.wpb-profile-achievement-tile').click());
                        await page.waitForSelector('[role="dialog"][aria-labelledby="profile-achievement-detail-title"]');
                        const closeAchievement='[role="dialog"][aria-labelledby="profile-achievement-detail-title"] [aria-label="Close"]';
                        await page.waitForFunction(selector=>{
                            const button=document.querySelector(selector);
                            const rect=button?.getBoundingClientRect();
                            return !!rect?.width&&!!rect.height&&button.contains(document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2));
                        },{},closeAchievement);
                        await page.click(closeAchievement);
                        await page.waitForSelector('[role="dialog"][aria-labelledby="profile-achievement-detail-title"]',{hidden:true});
                        await page.evaluate(()=>document.querySelector('.wpb-profile-achievement-glance').click());
                        await page.evaluate(()=>document.querySelector('[data-rewrite-page]').scrollTop=0);
                        await capture(page,route+'-original-profile');
                        console.log('ORIGINAL_PROFILE_ACCEPTANCE',JSON.stringify({...identity,detail:true,edit:true}));
                        const settings=await page.evaluate(()=>{
                            const hub=document.querySelector('.wpb-you-settings');
                            return {headings:[...hub.querySelectorAll('[role="heading"]')].map(e=>e.textContent.trim()),
                                groups:[...hub.querySelectorAll('.wpb-you-settings-group')].map(g=>[...g.querySelectorAll('button')].map(b=>({title:b.querySelector('.wpb-ui-list-headline').textContent,disabled:b.disabled})))};
                        });
                        assert.deepEqual(settings.headings,['Training','App']);
                        assert.deepEqual(settings.groups.map(g=>g.map(r=>r.title)),[['Gyms & equipment','Training preferences','During a workout','Injuries'],['Training reminders','Appearance','Training engine','Data & backup','About Pursuit Iron','All settings']]);
                        assert.deepEqual(settings.groups.flat().filter(r=>r.disabled).map(r=>r.title),[]);
                        await page.click('[data-profile-settings-shortcut]:not(:disabled)');
                        await page.waitForSelector('[data-rewrite-page="Settings"] [data-rewrite-settings-directory]');
                        await page.click('[data-rewrite-page="Settings"] .wpb-root-back');
                        await page.waitForSelector('[data-rewrite-page="Profile"] [data-profile-settings-shortcut]');
                        assert.deepEqual(await snapshot(),saved,'profile settings shortcut and return are presentation only');
                        console.log('M3E_PROFILE_SETTINGS_SHORTCUT',JSON.stringify({direct:true,back:true,immutable:true}));
                        await navigate(page,'Gyms');await page.waitForSelector('[data-gym-dashboard]');
                        await navigate(page,'Recovery');await page.waitForSelector('[data-injury-dashboard]');
                        await navigate(page,'Data');
                        await navigate(page,'Profile');
                        await page.click('[data-original-settings-key="reminders"]');
                        await page.waitForSelector('[data-training-calendar-export]');
                        assert.ok(await page.$('[data-calendar-export-unavailable]'));
                        assert.equal(await page.$('[data-calendar-export-ready]'),null);
                        assert.deepEqual(await snapshot(),saved,'flexible calendar export does not assign dates or modify workspace');
                        await navigate(page,'Profile');
                        await page.click('[data-original-settings-key="appearance"]');
                        await page.waitForSelector('[data-rewrite-appearance]');
                        await page.waitForFunction(()=>document.querySelector('[data-rewrite-page]')?.getAttribute('aria-busy')==='false');
                        await navigate(page,'Profile');
                        await page.click('[data-original-settings-key="engine"]');
                        await page.waitForSelector('[data-rewrite-engine-management]');
                        await navigate(page,'Profile');
                        await page.click('[data-original-settings-key="preferences"]');
                        await page.waitForSelector('[data-rewrite-training-preferences] [data-coach-preference-summary]');
                        assert.ok(await page.$eval('[data-rewrite-training-preferences]',el=>el.textContent.includes('Manage program')));
                        await navigate(page,'Profile');
                        await page.click('[data-original-settings-key="workout"]');
                        await page.waitForSelector('[data-rewrite-workout-preferences]');
                        assert.ok(await page.$eval('[data-rewrite-workout-preferences]',el=>el.textContent.includes('Rest alerts')));
                        await navigate(page,'Profile');
                        await page.click('[data-original-settings-key="about"]');
                        await page.waitForSelector('[data-rewrite-about]');
                        assert.ok(await page.$eval('[data-rewrite-about]',el=>el.textContent.includes('Workspace revision')));
                        const releaseBefore=await snapshot();
                        const methodology=await page.waitForSelector('[data-rewrite-methodology]');
                        assert.ok((await methodology.evaluate(el=>el.textContent)).includes('same physical equipment'));
                        assert.equal(await page.$('[data-engine-self-check-result]'),null);
                        await page.click('[data-engine-self-check]');
                        await page.waitForSelector('[data-engine-self-check-result]');
                        const selfCheck=await page.evaluate(()=>Array.from(document.querySelectorAll('[data-engine-self-check-id]'),el=>({id:el.dataset.engineSelfCheckId,pass:el.dataset.engineSelfCheckPass})));
                        assert.deepEqual(selfCheck,['exact-stock','unregistered-stock','calibration','maximum','scope','calendar'].map(id=>({id,pass:'true'})));
                        assert.ok(await page.$eval('[data-engine-self-check-result]',el=>el.textContent.includes('6 of 6 checks passed')));
                        assert.deepEqual(await snapshot(),releaseBefore,'local synthetic self-check leaves workspace untouched');
                        await page.click('[data-engine-self-check-clear]');
                        await page.waitForFunction(()=>!document.querySelector('[data-engine-self-check-result]'));
                        assert.deepEqual(await snapshot(),releaseBefore,'clear self-check is presentation only');
                        console.log('M3E_ENGINE_METHODOLOGY_SELF_CHECK',JSON.stringify({actual:true,methodology:true,explicitOptIn:true,exactStock:true,unregisteredRefused:true,calibration:true,maximumHeld:true,scopeIsolated:true,calendar:true,clear:true,readOnly:true,checks:6}));
                        assert.equal(await page.$('[data-engine-extended-result]'),null);
                        await page.click('[data-engine-extended-check]');
                        await page.waitForSelector('[data-engine-extended-result]');
                        const extended=await page.evaluate(()=>Array.from(document.querySelectorAll('[data-engine-extended-check-id]'),el=>({id:el.dataset.engineExtendedCheckId,pass:el.dataset.engineExtendedPass})));
                        assert.deepEqual(extended,['plates','actual-separation','pending-finish','receipts-replay','revision-refusal','earned-increment'].map(id=>({id,pass:'true'})));
                        assert.ok(await page.$eval('[data-engine-extended-result]',el=>el.textContent.includes('6 of 6 checks passed')));
                        assert.deepEqual(await snapshot(),releaseBefore,'extended synthetic workout remains outside actual workspace');
                        await page.click('[data-engine-extended-clear]');await page.waitForFunction(()=>!document.querySelector('[data-engine-extended-result]'));
                        assert.deepEqual(await snapshot(),releaseBefore,'clear extended results read-only');
                        console.log('M3E_ENGINE_EXTENDED_SELF_CHECK',JSON.stringify({actual:true,explicitOptIn:true,plates:true,actualSeparation:true,pendingFinishRefused:true,receiptReplay:true,revisionRefused:true,earnedIncrement:true,clear:true,readOnly:true,checks:6}));
                        // Exercise both already-accepted local authorities while
                        // Chromium actually has network disabled. This is
                        // separate from installed-shell/device cold startup.
                        await page.setOfflineMode(true);
                        try{
                            assert.equal(await page.evaluate(()=>navigator.onLine),false,'actual Chromium offline mode');
                            await page.click('[data-engine-self-check]');
                            await page.waitForSelector('[data-engine-self-check-result]');
                            await page.click('[data-engine-extended-check]');
                            await page.waitForSelector('[data-engine-extended-result]');
                            const offlineChecks=await page.evaluate(()=>({
                                basic:Array.from(document.querySelectorAll('[data-engine-self-check-id]'),el=>({id:el.dataset.engineSelfCheckId,pass:el.dataset.engineSelfCheckPass})),
                                extended:Array.from(document.querySelectorAll('[data-engine-extended-check-id]'),el=>({id:el.dataset.engineExtendedCheckId,pass:el.dataset.engineExtendedPass}))
                            }));
                            assert.deepEqual(offlineChecks.basic,selfCheck);
                            assert.deepEqual(offlineChecks.extended,extended);
                            assert.deepEqual(await snapshot(),releaseBefore,'offline synthetic checks cannot change workspace');
                            await page.$eval('[data-engine-self-check-result]',el=>el.scrollIntoView({block:'center',behavior:'instant'}));
                            await capture(page,route+'-offline-local-self-check');
                            await page.$eval('[data-engine-extended-result]',el=>el.scrollIntoView({block:'center',behavior:'instant'}));
                            await capture(page,route+'-offline-extended-self-check');
                            // Clear one mounted control at a time; clearing changes
                            // layout and can move the other control before a pointer click.
                            for(const [button,result] of [['[data-engine-self-check-clear]','[data-engine-self-check-result]'],['[data-engine-extended-clear]','[data-engine-extended-result]']]){
                                await page.$eval(button,el=>{el.scrollIntoView({block:'center',behavior:'instant'});el.click();});
                                await page.waitForFunction(selector=>!document.querySelector(selector),{},result);
                            }
                            await page.waitForFunction(()=>!document.querySelector('[data-engine-self-check-result]')&&!document.querySelector('[data-engine-extended-result]'));
                            assert.deepEqual(await snapshot(),releaseBefore,'offline clear leaves workspace unchanged');
                            console.log('M3E_ENGINE_OFFLINE_SELF_CHECK',JSON.stringify({actual:true,chromiumOffline:true,allTwelve:true,identicalResults:true,clear:true,immutableWorkspace:true,checks:12}));
                        }finally{await page.setOfflineMode(false);}
                        const releaseInfo=await page.waitForSelector('[data-rewrite-release-information]');
                        const currentNotes=await page.$eval('[data-rewrite-current-highlights]',el=>({count:el.children.length,disclaimer:el.previousElementSibling.textContent}));
                        assert.equal(currentNotes.count,4);assert.ok(currentNotes.disclaimer.includes('not a production release announcement'));
                        console.log('M3E_REWRITE_CURRENT_HIGHLIGHTS',JSON.stringify({actual:true,previewDisclosure:true,concise:true,highlights:currentNotes.count}));
                        const links=await releaseInfo.evaluate(el=>['email','link'].map(key=>el.querySelector('[data-rewrite-support-'+key+']')?.getAttribute('href')).concat(el.querySelector('[data-rewrite-privacy-link]')?.getAttribute('href')));
                        assert.ok(links[0]?.startsWith('mailto:pursuitiron@gmail.com?'));
                        assert.equal(links[1],'https://ko-fi.com/extracteddeath');
                        assert.equal(links[2],'./privacy.html');
                        assert.equal(await page.$('[data-rewrite-changelog]'),null);
                        const editorial=await page.evaluate(async()=>{
                            const {CHANGELOG,CHANGELOG_HIGHLIGHTS}=await import('/modules/release-notes.js');
                            const builds=new Set(CHANGELOG.map(x=>String(x.build))),list=document.querySelector('[data-rewrite-changelog-highlights]');
                            return {count:CHANGELOG_HIGHLIGHTS.length,sourceBuilds:CHANGELOG_HIGHLIGHTS.every(x=>x.builds.length>0&&x.builds.every(b=>builds.has(b))),
                                rendered:[...list.querySelectorAll('[data-release-highlight]')].map(x=>[x.querySelector('strong').textContent,x.querySelector('p').textContent]),
                                expected:CHANGELOG_HIGHLIGHTS.map(x=>[x.title,x.text]),archiveHidden:!document.querySelector('[data-rewrite-changelog-release]'),
                                concise:CHANGELOG_HIGHLIGHTS.every(x=>x.text.length<=260)};
                        });
                        assert.equal(editorial.count,8);assert.equal(editorial.sourceBuilds,true);assert.equal(editorial.concise,true);
                        assert.equal(editorial.archiveHidden,true);assert.deepEqual(editorial.rendered,editorial.expected);
                        await page.click('[data-rewrite-changelog-toggle]');
                        await page.waitForSelector('[data-rewrite-changelog-items]');
                        const expectedRelease=await page.evaluate(async()=>{const {CHANGELOG}=await import('/modules/release-notes.js');return {count:CHANGELOG.length,first:CHANGELOG[0].items.length,last:CHANGELOG.at(-1).items.length,lastBuild:CHANGELOG.at(-1).build};});
                        const releasePicker='[data-rewrite-changelog-release]';
                        assert.equal(await page.$eval(releasePicker,el=>el.options.length),expectedRelease.count);
                        assert.equal(await page.$eval('[data-rewrite-changelog-items]',el=>el.children.length),expectedRelease.first);
                        await page.select(releasePicker,String(expectedRelease.count-1));
                        await page.waitForFunction(build=>document.querySelector('[data-rewrite-changelog-heading]')?.textContent.includes('build '+build),{},expectedRelease.lastBuild);
                        assert.equal(await page.$eval('[data-rewrite-changelog-items]',el=>el.children.length),expectedRelease.last);
                        await page.click('[data-rewrite-changelog-toggle]');
                        await page.waitForFunction(()=>!document.querySelector('[data-rewrite-changelog]'));
                        assert.deepEqual(await snapshot(),releaseBefore,'read-only release archive and support links do not change workspace');
                        console.log('M3E_RELEASE_INFORMATION',JSON.stringify({actual:true,allReleases:expectedRelease.count,firstAndLast:true,closed:true,explicitSupport:true,privacy:true,readOnly:true}));
                        console.log('M3E_CURATED_CHANGELOG',JSON.stringify({actual:true,highlights:editorial.count,sourceBuilds:true,concise:true,archiveHidden:true,allReleases:expectedRelease.count,firstAndLast:true,readOnly:true}));
                        const diagnostics=await page.evaluate(async()=>{
                            const host=document.querySelector('[data-local-diagnostics]');
                            [...host.querySelectorAll('button')].find(b=>b.textContent==='Prepare diagnostic report').click();
                            let link=null;
                            const deadline=performance.now()+5000;
                            while(performance.now()<deadline&&!link){
                                link=host.querySelector('a[download="pursuit-iron-diagnostics.json"]');
                                if(!link)await new Promise(r=>setTimeout(r,20));
                            }
                            if(!link)throw Error('diagnostic download missing');
                            const report=await (await fetch(link.href)).json();
                            [...host.querySelectorAll('button')].find(b=>b.textContent==='Discard report').click();
                            return report;
                        });
                        assert.deepEqual(Object.keys(diagnostics).sort(),['schemaVersion','product','authority','workspaceRevision','policyVersion','counts','activeWorkout','selectedPlan','archiveReference'].sort());
                        assert.equal(diagnostics.authority,'rewritten');
                        assert.ok(Number.isSafeInteger(diagnostics.workspaceRevision));
                        assert.deepEqual(Object.keys(diagnostics.counts).sort(),['plans','plannedWeeks','issuedWeeks','completedWeeks'].sort());
                        await page.waitForFunction(()=>!document.querySelector('[data-diagnostic-report-ready]'));
                        console.log('M3E_LOCAL_DIAGNOSTICS_ACCEPTANCE',JSON.stringify({actualBlob:true,allowlist:true,discard:true}));
                        await navigate(page,'Profile');
                        await navigate(page,'Settings');
                        const directory=await page.waitForSelector('[data-rewrite-settings-directory]');
                        const sections=await directory.evaluate(el=>[...el.querySelectorAll('section')].map(group=>({
                            title:group.querySelector('h2').textContent,
                            keys:[...group.querySelectorAll('[data-settings-directory-key]')].map(row=>row.getAttribute('data-settings-directory-key'))
                        })));
                        assert.deepEqual(sections,[
                            {title:'Training',keys:['preferences','gyms','exercises','injuries']},
                            {title:'Workout experience',keys:['workout','reminders']},
                            {title:'App preferences',keys:['appearance','engine']},
                            {title:'Data & support',keys:['data','about']}
                        ]);
                        assert.equal(await page.$('[data-rewrite-appearance]'),null);
                        assert.equal(await page.$('[data-rewrite-workout-preferences]'),null);
                        await page.type('[data-settings-search]','equipment');
                        await page.waitForFunction(()=>document.querySelectorAll('[data-settings-directory-key]').length===1&&document.querySelector('[data-settings-directory-key="gyms"]'));
                        await page.click('[data-rewrite-settings-directory] .wpb-ui-search button[aria-label="Clear settings search"]');
                        assert.equal(await page.evaluate(()=>document.activeElement?.hasAttribute('data-settings-search')),true,'clear returns focus to settings search');
                        await page.waitForFunction(()=>document.querySelectorAll('[data-settings-directory-key]').length===10&&document.querySelector('[data-settings-search]').value==='');
                        assert.deepEqual(await snapshot(),saved,'search and clear preserve exact workspace');
                        const originalViewport=page.viewport(),settingsGeometry=[];
                        for(const width of [320,393,840]){
                            await page.setViewport({...originalViewport,width});
                            const geometry=await page.evaluate(()=>{
                                const root=document.querySelector('[data-rewrite-page="Settings"]'),host=root.querySelector('[data-rewrite-settings-directory]');
                                const bounds=host.getBoundingClientRect();
                                return {viewport:innerWidth,scrollWidth:root.scrollWidth,clientWidth:root.clientWidth,
                                    rows:[...host.querySelectorAll('[data-settings-directory-key]')].map(row=>{
                                        const r=row.getBoundingClientRect();
                                        const content=row.querySelector('.wpb-ui-list-content');
                                        return {key:row.dataset.settingsDirectoryKey,width:r.width,height:r.height,inside:r.left>=bounds.left-1&&r.right<=bounds.right+1,
                                            textWidth:content?.getBoundingClientRect().width??0,textUnclipped:!!content&&content.scrollWidth<=content.clientWidth+1};
                                    })};
                            });
                            assert.equal(geometry.rows.length,10);
                            assert.ok(geometry.scrollWidth<=geometry.clientWidth+1&&geometry.rows.every(r=>r.inside&&r.width>=48&&r.height>=48),JSON.stringify(geometry));
                            assert.ok(geometry.rows.every(r=>r.textUnclipped&&r.textWidth>=100),JSON.stringify(geometry));
                            settingsGeometry.push({width,minHeight:Math.min(...geometry.rows.map(r=>r.height)),minTextWidth:Math.min(...geometry.rows.map(r=>r.textWidth)),overflow:false});
                            await capture(page,route+'-settings-directory-'+width);
                        }
                        await page.setViewport(originalViewport);
                        console.log('M3E_SETTINGS_DIRECTORY_GEOMETRY',JSON.stringify(settingsGeometry));
                        await page.click('[data-settings-directory-key="appearance"]');
                        await page.waitForSelector('[data-rewrite-appearance]');
                        assert.equal(await page.$('[data-rewrite-about]'),null);
                        assert.equal(await page.$('[data-rewrite-settings-directory]'),null);
                        await page.click('header button[aria-label="Back"]');
                        await page.waitForSelector('[data-rewrite-settings-directory]');
                        await page.waitForFunction(()=>document.activeElement?.dataset.settingsDirectoryKey==='appearance');
                        await page.click('[data-settings-directory-key="gyms"]');
                        await page.waitForSelector('[data-gym-dashboard]');
                        await page.click('header button[aria-label="Back"]');
                        await page.waitForSelector('[data-rewrite-settings-directory]');
                        await page.waitForFunction(()=>document.activeElement?.dataset.settingsDirectoryKey==='gyms');
                        await page.click('[data-settings-directory-key="exercises"]');
                        await page.waitForSelector('section[data-rewrite-custom-settings]');
                        await page.waitForFunction(()=>[...document.querySelectorAll('[data-rewrite-custom-settings] button')].some(b=>b.textContent==='Create custom definition'));
                        assert.equal(await page.$('[data-rewrite-settings-directory]'),null);
                        await page.click('header button[aria-label="Back"]');
                        await page.waitForSelector('[data-rewrite-settings-directory]');
                        await page.waitForFunction(()=>document.activeElement?.dataset.settingsDirectoryKey==='exercises');
                        assert.deepEqual(await snapshot(),saved,'original settings navigation is read-only');
                        console.log('M3E_SETTINGS_DIRECTORY_ACCEPTANCE',JSON.stringify({sections,isolatedPanel:true,back:true,gymBack:true,readOnly:true,focusReturn:true,personalExercises:true}));
                        console.log('ORIGINAL_YOU_SETTINGS_ACCEPTANCE',JSON.stringify({settings,gyms:true,recovery:true,data:true,appearance:true,engine:true,readOnly:true}));
                    }
                    if(destination==='Progress'){
                        const tabs=await page.evaluate(()=>[...document.querySelectorAll('[aria-label="Progress sections"] [role="tab"]')].map(e=>e.textContent.trim()));
                        assert.deepEqual(tabs,['Overview','History','Lifts','Volume','Body']);
                        await navigate(page,'Volume');
                        await page.waitForSelector('[data-logged-volume]');
                        assert.equal(await page.$eval('[data-logged-volume]',el=>Number(el.dataset.loggedVolume)),0);
                        await navigate(page,'Body');
                        await page.waitForSelector('[data-profile-dashboard]');
                        await navigate(page,'Lifts');
                        await page.waitForSelector('[data-performance-dashboard]');
                        await navigate(page,'History');
                        await navigate(page,'Progress');
                        console.log('ORIGINAL_PROGRESS_TABS_ACCEPTANCE',JSON.stringify({tabs,emptyVerifiedVolume:0,body:true,lifts:true,history:true}));
                    }
                    if(destination==='Plan'){
                        await page.waitForSelector('[aria-label="Direct sets"] [role="meter"]',{timeout:30000});
                        const expectedWeek=w.plans[0].weeks[0];
                        const dose=await page.evaluate(async week=>{
                            const {projectOriginalWeekVolume}=await import('/rewrite-engine/original-plan-read-model.mjs');
                            const {EXERCISES}=await import('/modules/next-engine/exercise-db.js');
                            const model=projectOriginalWeekVolume(week,EXERCISES);
                            const values=group=>[...document.querySelectorAll('[aria-label="'+group+'"] [role="meter"]')].map(el=>Number(el.getAttribute('aria-valuenow')));
                            return {status:model.status,workingSets:model.workingSets,
                                expectedDirect:model.direct?.map(r=>r.sets),expectedCredited:model.credited?.map(r=>r.sets),
                                direct:values('Direct sets'),credited:values('Estimated muscle credits')};
                        },expectedWeek);
                        assert.equal(dose.status,'ready');
                        assert.equal(dose.workingSets,expectedWeek.sessions.flatMap(s=>s.exercises).reduce((n,e)=>n+e.sets,0));
                        assert.deepEqual(dose.direct,dose.expectedDirect);
                        assert.deepEqual(dose.credited,dose.expectedCredited);
                        assert.ok(dose.direct.length>0&&dose.credited.length>0);
                        const names=await page.evaluate(()=>[...document.querySelectorAll('.wpb-original-plan-embedded .wpb-plan-ex-name')].filter(e=>e.getClientRects().length&&e.clientWidth>0).map(e=>({name:e.textContent,wrap:getComputedStyle(e).whiteSpace,inside:e.scrollWidth<=e.clientWidth+1})));
                        assert.ok(names.length>0&&names.every(e=>e.wrap==='normal'&&e.inside),'full Plan exercise names wrap without horizontal clipping');
                        console.log('M3E_PLAN_EXERCISE_NAMES',JSON.stringify({route,names}));
                        await page.evaluate(()=>document.querySelector('[aria-label="Direct sets"]')?.scrollIntoView({block:'start'}));
                        await capture(page,route+'-plan-volume');
                        console.log('ORIGINAL_PLAN_VOLUME_ACCEPTANCE',JSON.stringify(dose));
                    }
                }
                await navigate(page,'Home');
                assert.deepEqual(await snapshot(),saved,'read-only public navigation preserves the exact migrated workspace and source');
                console.log('ORIGINAL_APP_NAVIGATION_ACCEPTANCE',JSON.stringify({...navigation,readOnlyNavigation:true}));
            }
            assert.equal(saved.raw,raw);assert.ok(saved.fence);assert.equal(w.engineAuthority.owner,'rewrite');
            assert.ok(w.initialTransferAssembly&&w.plans.length===1);
            const gym=w.gymRegistry.gyms.find(g=>g.id==='automatic-gym');
            const curl=gym.movements.find(m=>m.exerciseId==='seated_leg_curl');
            assert.equal(curl.defaultId,'saved-curl-A');assert.equal(curl.legacyHistoryMachineId,'saved-curl-A');
            const inventory=gym.stocks.find(s=>s.id===curl.variants[0].stockId).inventory;
            assert.equal(inventory.kind,'deferred');assert.equal(inventory.loads,undefined);
            assert.ok(gym.stocks.some(s=>s.inventory.kind==='deferred'&&s.inventory.scope==='bar:barbell'));
            assert.equal(await page.evaluate(async w=>{
                const {verifyLegacyGymArchive}=await import('/rewrite-engine/captured-gym-import.mjs');
                return verifyLegacyGymArchive(w);
            },w),true);
            console.log('REWRITE_AUTOMATIC_UPGRADE',JSON.stringify({route,oneConfirmation:true,sourceUnchanged:true,archiveVerified:true,
                machineIdentity:curl.defaultId,deferredStocks:gym.stocks.filter(s=>s.inventory.kind==='deferred').length}));
            // The actual migrated installed shell must be able to open
            // the gallery after a cold reload from its finalized worker.
            // Verify the exact cached source, and disable both network
            // access at the server and Chromium before opening the UI.
            if(route==='recommended'){
                const offlineBefore=await snapshot();
                const gallerySource=JSON.parse(await readFile(resolve(root,'gallery.json'),'utf8'));
                await page.waitForFunction(()=>!!navigator.serviceWorker.controller,{timeout:30000});
                const cachedGallery=await page.evaluate(async()=>{
                    const registration=await navigator.serviceWorker.getRegistration();
                    if(!registration?.active||!navigator.serviceWorker.controller)return null;
                    const response=await caches.match(new URL('./gallery.json',registration.scope).href);
                    return response?.ok?await response.json():null;
                });
                assert.deepEqual(cachedGallery,gallerySource,'exact finalized gallery cached before going offline');
                startupNetworkBlocked=true;
                try{
                    await page.setOfflineMode(true);
                    await page.reload({waitUntil:'load',timeout:30000});
                    await visible('[data-next-session]');
                    const boot=await page.evaluate(()=>({offline:!navigator.onLine,controlled:!!navigator.serviceWorker.controller,
                        modules:performance.getEntriesByType('resource').map(e=>new URL(e.name).pathname)}));
                    assert.equal(boot.offline,true);assert.equal(boot.controlled,true);
                    assert.ok(boot.modules.some(p=>p.endsWith(SERVED.entryRoute))&&!boot.modules.some(p=>p.endsWith(SERVED.incumbent)),'cold cached shell uses exclusive rewritten authority');
                    assert.deepEqual(await snapshot(),offlineBefore,'offline cold startup preserves exact migrated workspace');
                    await navigate(page,'Exercises');
                    const listFilter='[data-library-saved-filters] select:not(:disabled)';
                    await visible(listFilter);
                    await page.select(listFilter,'illustrated');
                    await page.waitForFunction(()=>document.querySelectorAll('.wpb-library [data-exercise-id]').length===15);
                    // The long list can put a row under the fixed navigation
                    // during the tab transition. Check the actual hit target
                    // before sending a real browser pointer click.
                    const activateVisible=async(selector,label=null)=>{
                        // Focus restoration and nested scroll containers can
                        // finish layout on different animation frames. A
                        // one-frame hit test is not proof of the later click.
                        const target=await page.waitForFunction(async(s,label)=>{
                            const el=label===null?document.querySelector(s):[...document.querySelectorAll(s)].find(e=>e.textContent===label);
                            if(!el||el.matches(':disabled'))return false;
                            el.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
                            let stable=null;
                            for(let i=0;i<3;i++){
                                await new Promise(resolve=>requestAnimationFrame(resolve));
                                if(!el.isConnected)return false;
                                const r=el.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
                                if(!r.width||!r.height||!el.contains(document.elementFromPoint(x,y)))return false;
                                if(stable&&(Math.abs(stable.x-x)>.5||Math.abs(stable.y-y)>.5))return false;
                                stable={x,y};
                            }
                            return stable;
                        },{polling:'raf',timeout:10000},selector,label);
                        const {x,y}=await target.jsonValue();await target.dispose();
                        await page.mouse.move(x,y);
                        // Observe actual trusted pointer delivery at the
                        // requested target. Never substitute DOM .click()
                        // or accept an unrelated row opening.
                        await page.evaluate((s,label)=>{
                            const el=label===null?document.querySelector(s):[...document.querySelectorAll(s)].find(e=>e.textContent===label);
                            const evidence={pointerdown:false,pointerup:false,click:false};
                            window.__m3eOfflinePointerEvidence=evidence;
                            for(const type of Object.keys(evidence))document.addEventListener(type,e=>{
                                evidence[type]=!!el&&e.isTrusted&&el.contains(e.target);
                            },{capture:true,once:true});
                        },selector,label);
                        await page.mouse.click(x,y);
                        const evidence=await page.evaluate(()=>window.__m3eOfflinePointerEvidence);
                        assert.deepEqual(evidence,{pointerdown:true,pointerup:true,click:true},'exact trusted offline pointer delivery: '+selector+' '+(label??''));
                    };
                    await activateVisible('.wpb-library [data-exercise-id="conventional_deadlift"]');
                    await visible('[data-exercise-illustration="conventional_deadlift"]');
                    await activateVisible('[data-figure-toggle]');
                    await visible('[data-figure-motion="conventional_deadlift"][data-figure-phase="0.000"]');
                    await activateVisible('[data-figure-end]');
                    await visible('[data-figure-motion="conventional_deadlift"][data-figure-phase="1.000"]');
                    await page.$eval('[data-figure-motion]',svg=>svg.scrollIntoView({block:'center',behavior:'instant'}));
                    await capture(page,route+'-offline-conventional-deadlift');
                    // Return using the actual Back button, retaining the exact
                    // selected list and focus even in the installed offline shell.
                    await activateVisible('[data-library-exercise-detail] button','Back to exercises');
                    await page.waitForFunction(()=>document.querySelector('[data-library-saved-filters] select')?.value==='illustrated'&&
                        document.activeElement?.dataset.exerciseId==='conventional_deadlift');
                    await activateVisible('.wpb-library [data-exercise-id="incline_db_press"]');
                    await visible('[data-exercise-illustration="incline_db_press"]');
                    await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
                    await activateVisible('[data-figure-toggle]');
                    await visible('[data-figure-motion="incline_db_press"][data-figure-equipment="dumbbell_bench"][data-figure-phase="0.000"]');
                    await visible('[data-figure-reduced-motion]');
                    assert.equal(await page.$('[data-figure-play]'),null,'offline reduced motion has no playback control');
                    await activateVisible('[data-figure-end]');
                    await visible('[data-figure-motion="incline_db_press"][data-figure-phase="1.000"]');
                    assert.equal(await page.$eval('[data-figure-motion]',svg=>!!svg.querySelector('[data-figure-incline-backrest]')&&
                        !!svg.querySelector('[data-figure-dumbbell]')&&!svg.querySelector('[data-figure-barbell-end]')),true,'offline exact incline apparatus');
                    await page.$eval('[data-figure-motion]',svg=>svg.scrollIntoView({block:'center',behavior:'instant'}));
                    await capture(page,route+'-offline-incline-db-press');
                    await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'no-preference'}]);
                    assert.deepEqual(await snapshot(),offlineBefore,'offline exercise illustrations preserve exact workspace');
                    console.log('M3E_OFFLINE_EXERCISE_ILLUSTRATION',JSON.stringify({workerControlled:true,chromiumOffline:true,illustrated:15,staticPoses:true,immutable:true,exactIncline:true,inclineStaticPoses:true,reducedMotion:true,libraryReturnFocus:true,actualPointer:true}));
                    await navigate(page,'Program');
                    await visible('[data-gallery-open]');
                    await page.$eval('[data-gallery-open]',el=>el.click());
                    await visible('[data-program-gallery] [data-gallery-count="12"]');
                    const actual=await page.evaluate(()=>[...document.querySelectorAll('[data-gallery-entry]')].map(e=>({code:e.dataset.galleryEntry,title:e.querySelector('h3')?.textContent,supported:e.dataset.gallerySupported,use:!!e.querySelector('[data-gallery-use]'),legacy:!!e.querySelector('[data-gallery-legacy-disclosure]')})));
                    assert.deepEqual(actual.map(({code,title})=>({code,title})),gallerySource.programs.map(({code,title})=>({code,title})));
                    assert.ok(actual.every(e=>e.supported==='true'?e.use&&!e.legacy:!e.use&&e.legacy),'exact supported and withheld affordances offline');
                    assert.ok(actual.length===12&&actual.every(e=>e.supported==='true'&&e.use&&!e.legacy),'all twelve audited new starter mappings; no legacy execution');
                    await page.$eval('[data-program-gallery]',el=>el.scrollIntoView({block:'start',behavior:'instant'}));
                    await capture(page,route+'-offline-cold-gallery');
                    await page.type('[data-gallery-search]','Upper / Lower — 4 day');
                    await page.waitForFunction(()=>document.querySelectorAll('[data-gallery-entry]').length===1);
                    assert.equal(await page.$eval('[data-gallery-entry]',el=>el.dataset.galleryEntry),'PI-6RCM-C60F-ZR00-000E-JF50-4M');
                    await capture(page,route+'-offline-cold-gallery-search');
                    // Reuse the real cold-installed gallery journey: confirm the shared
                    // presentation without creating a second gallery fixture or writes.
                    const galleryViewport=page.viewport();
                    const galleryGeometry=[];
                    try{
                        for(const width of [320,393,840,1280]){
                            await page.setViewport({...galleryViewport,width});
                            await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
                            const geometry=await page.$eval('[data-program-gallery]',panel=>{
                                const field=panel.querySelector('[data-gallery-search]'),search=field.closest('.wpb-ui-search');
                                const clear=search?.querySelector('[aria-label="Clear gallery search"]');
                                const entry=panel.querySelector('[data-gallery-entry]'),summary=entry?.querySelector('summary');
                                const action=entry?.querySelector('[data-gallery-use]'),starter=entry?.querySelector('[data-gallery-starter-summary]');
                                const bounds=panel.getBoundingClientRect();
                                const within=el=>{if(!el)return false;const b=el.getBoundingClientRect();return b.width>0&&b.left>=bounds.left-1&&b.right<=bounds.right+1;};
                                const touch=el=>{if(!el)return false;const b=el.getBoundingClientRect();return b.width>=47.5&&b.height>=47.5;};
                                const explanation=panel.querySelector('[data-gallery-starter-explanation]'),explanationSummary=explanation?.querySelector('summary');
                                return {searchBeforeExplanation:!!(explanation&&field.compareDocumentPosition(explanation)&Node.DOCUMENT_POSITION_FOLLOWING),
                                    explanationCollapsed:explanation?.open===false,explanationTouch:touch(explanationSummary),
                                    sharedSearch:!!search&&search.getAttribute('role')==='search',
                                    labeled:!!field.labels?.length&&field.labels[0].textContent==='Search gallery',
                                    heading:!!entry?.querySelector('h3.wpb-ui-section-title'),
                                    sharedDisclosure:!!summary?.classList.contains('wpb-ui-disclosure-summary'),
                                    starter:!!starter?.textContent.startsWith('New starter:'),
                                    contained:[field,clear,summary,action,starter].every(within),
                                    touch:[clear,summary,action].every(touch),
                                    noOverflow:panel.scrollWidth<=panel.clientWidth+1};
                            });
                            assert.ok(Object.values(geometry).every(Boolean),'shared gallery geometry '+width+' '+JSON.stringify(geometry));
                            galleryGeometry.push({width,...geometry});
                            await page.$eval('[data-program-gallery]',el=>el.scrollIntoView({block:'start',behavior:'instant'}));
                            await capture(page,route+'-offline-gallery-shared-'+width);
                        }
                    }finally{await page.setViewport(galleryViewport);}
                    await activateVisible('[data-gallery-starter-explanation] summary');
                    await page.waitForFunction(()=>document.querySelector('[data-gallery-starter-explanation]')?.open===true);
                    assert.ok(await page.$eval('[data-gallery-starter-explanation]',el=>el.textContent.includes('not exact copies of the old seed programs')));
                    assert.equal(await page.$eval('[data-gallery-search]',el=>el.value),'Upper / Lower — 4 day');
                    await activateVisible('[data-gallery-starter-explanation] summary');
                    await page.waitForFunction(()=>document.querySelector('[data-gallery-starter-explanation]')?.open===false);
                    await activateVisible('[data-program-gallery] [aria-label="Clear gallery search"]');
                    await page.waitForFunction(()=>document.querySelector('[data-gallery-search]')?.value===''&&document.querySelectorAll('[data-gallery-entry]').length===12);
                    assert.equal(await page.$('[data-program-gallery] [aria-label="Clear gallery search"]'),null);
                    assert.deepEqual(await snapshot(),offlineBefore,'shared gallery search and clear are read-only');
                    await page.type('[data-gallery-search]','Upper / Lower — 4 day');
                    await page.waitForFunction(()=>document.querySelectorAll('[data-gallery-entry]').length===1);
                    console.log('M3E_OFFLINE_GALLERY_SHARED_PRESENTATION',JSON.stringify({actual:true,chromiumOffline:true,workerControlled:true,geometry:galleryGeometry,clearRestoresTwelve:true,immutable:true}));
                    // The new audited starter must also be independently
                    // discoverable using actual cold cached modules.
                    await page.click('[data-gallery-search]');
                    await page.keyboard.down('Control');await page.keyboard.press('A');await page.keyboard.up('Control');
                    await page.keyboard.press('Backspace');
                    await page.type('[data-gallery-search]','Bodyweight & Bands');
                    await page.waitForFunction(()=>document.querySelectorAll('[data-gallery-entry]').length===1&&
                        document.querySelector('[data-gallery-entry]')?.dataset.galleryEntry==='PI-6R32-C408-0000-000F-AJP0-H4');
                    const bands=await page.$eval('[data-gallery-entry]',el=>({supported:el.dataset.gallerySupported==='true',
                        title:el.querySelector('h3')?.textContent,use:!!el.querySelector('[data-gallery-use]'),
                        disclosure:el.querySelector('[data-gallery-bodyweight-bands]')?.textContent,equipment:el.querySelector('[data-gallery-equipment]')?.textContent}));
                    assert.equal(bands.title,'Bodyweight & Bands');assert.equal(bands.supported,true);assert.equal(bands.use,true);
                    assert.ok(bands.disclosure.includes('secure band anchor')&&bands.disclosure.includes('load-bearing doorway')&&bands.disclosure.includes('nominal resistance'));
                    assert.ok(bands.equipment.includes('Bands'));assert.equal(actual.filter(e=>e.supported==='true').length,12);
                    await page.$eval('[data-gallery-bodyweight-bands]',el=>el.scrollIntoView({block:'center',behavior:'instant'}));
                    await capture(page,route+'-offline-cold-gallery-bands');
                    assert.deepEqual(await snapshot(),offlineBefore,'offline bands search and disclosure are read-only');
                    console.log('M3E_OFFLINE_COLD_BANDS_STARTER',JSON.stringify({actual:true,chromiumOffline:true,serverBlocked:true,workerControlled:true,
                        exactIdentity:true,supported:true,editableAffordance:true,physicalDisclosure:true,nominalResistance:true,immutableWorkspace:true,entries:12,supportedEntries:12}));
                    await page.click('[data-gallery-search]');
                    await page.keyboard.down('Control');await page.keyboard.press('A');await page.keyboard.up('Control');
                    await page.keyboard.press('Backspace');await page.type('[data-gallery-search]','Garage Gym');
                    await page.waitForFunction(()=>document.querySelectorAll('[data-gallery-entry]').length===1&&document.querySelector('[data-gallery-entry]')?.dataset.galleryEntry==='PI-6RCM-G601-1R00-000F-THR0-24');
                    const garage=await page.$eval('[data-gallery-entry]',el=>({supported:el.dataset.gallerySupported==='true',title:el.querySelector('h3')?.textContent,
                        use:!!el.querySelector('[data-gallery-use]'),disclosure:el.querySelector('[data-gallery-garage-setup]')?.textContent,equipment:el.querySelector('[data-gallery-equipment]')?.textContent}));
                    assert.equal(garage.title,'Garage Gym');assert.equal(garage.supported,true);assert.equal(garage.use,true);
                    assert.ok(garage.disclosure.includes('load-rated pull-up bar')&&garage.disclosure.includes('No rack or incline bench is assumed')&&garage.equipment.includes('Pullup Bar'));
                    await page.$eval('[data-gallery-garage-setup]',el=>el.scrollIntoView({block:'center',behavior:'instant'}));await capture(page,route+'-offline-cold-gallery-garage');
                    assert.deepEqual(await snapshot(),offlineBefore,'offline garage search and disclosure read-only');
                    console.log('M3E_OFFLINE_COLD_GARAGE_STARTER',JSON.stringify({actual:true,chromiumOffline:true,serverBlocked:true,workerControlled:true,exactIdentity:true,supported:true,editableAffordance:true,physicalDisclosure:true,immutableWorkspace:true,entries:12,supportedEntries:12}));
                    await page.click('[data-gallery-search]');
                    await page.keyboard.down('Control');await page.keyboard.press('A');await page.keyboard.up('Control');
                    await page.keyboard.press('Backspace');await page.type('[data-gallery-search]','Dumbbell Upper / Lower — 2 day');
                    await page.waitForFunction(()=>document.querySelectorAll('[data-gallery-entry]').length===1&&document.querySelector('[data-gallery-entry]')?.dataset.galleryEntry==='PI-6RAJ-C400-1G00-000F-EW90-4M');
                    const twoDay=await page.$eval('[data-gallery-entry]',el=>({supported:el.dataset.gallerySupported==='true',title:el.querySelector('h3')?.textContent,
                        use:!!el.querySelector('[data-gallery-use]'),disclosure:el.querySelector('[data-gallery-two-day-setup]')?.textContent,equipment:el.querySelector('[data-gallery-equipment]')?.textContent}));
                    assert.equal(twoDay.title,'Dumbbell Upper / Lower — 2 day');assert.equal(twoDay.supported,true);assert.equal(twoDay.use,true);
                    assert.ok(twoDay.disclosure.includes('stable flat bench')&&twoDay.disclosure.includes('Two weekly sessions')&&twoDay.equipment.includes('Dumbbell, Bench'));
                    await page.$eval('[data-gallery-two-day-setup]',el=>el.scrollIntoView({block:'center',behavior:'instant'}));await capture(page,route+'-offline-cold-gallery-two-day');
                    assert.deepEqual(await snapshot(),offlineBefore,'offline two-day gallery search and disclosure read-only');
                    console.log('M3E_OFFLINE_COLD_TWO_DAY_STARTER',JSON.stringify({actual:true,chromiumOffline:true,serverBlocked:true,workerControlled:true,exactIdentity:true,supported:true,editableAffordance:true,physicalDisclosure:true,immutableWorkspace:true,entries:12,supportedEntries:12}));
                    await page.click('[data-gallery-search]');
                    await page.keyboard.down('Control');await page.keyboard.press('A');await page.keyboard.up('Control');
                    await page.keyboard.press('Backspace');await page.type('[data-gallery-search]','Arnold Split');
                    await page.waitForFunction(()=>document.querySelectorAll('[data-gallery-entry]').length===1&&document.querySelector('[data-gallery-entry]')?.dataset.galleryEntry==='PI-6T66-C60F-ZR00-000F-VP70-RW');
                    const arnold=await page.$eval('[data-gallery-entry]',el=>({supported:el.dataset.gallerySupported==='true',title:el.querySelector('h3')?.textContent,use:!!el.querySelector('[data-gallery-use]'),disclosure:el.querySelector('[data-gallery-arnold-setup]')?.textContent}));
                    assert.equal(arnold.title,'Arnold Split — 6 day');assert.equal(arnold.supported,true);assert.equal(arnold.use,true);
                    assert.ok(arnold.disclosure.includes('Chest + Back / Shoulders + Arms / Legs')&&arnold.disclosure.includes('not a copy of the original seed'));
                    await page.$eval('[data-gallery-arnold-setup]',el=>el.scrollIntoView({block:'center',behavior:'instant'}));await capture(page,route+'-offline-cold-gallery-arnold');
                    assert.deepEqual(await snapshot(),offlineBefore,'offline Arnold search and disclosure read-only');
                    console.log('M3E_OFFLINE_COLD_ARNOLD_STARTER',JSON.stringify({actual:true,chromiumOffline:true,serverBlocked:true,workerControlled:true,exactIdentity:true,supported:true,editableAffordance:true,exactTopologyDisclosure:true,immutableWorkspace:true,entries:12,supportedEntries:12}));
                    await page.$eval('[data-gallery-close]',el=>el.click());
                    await page.waitForFunction(()=>!document.querySelector('[data-program-gallery]'));
                    await navigate(page,'Home');await visible('[data-next-session]');
                    assert.deepEqual(await snapshot(),offlineBefore,'offline gallery and search leave workspace and source unchanged');
                    console.log('M3E_OFFLINE_COLD_GALLERY',JSON.stringify({actual:true,chromiumOffline:true,serverBlocked:true,workerControlled:true,exactCachedSource:true,exclusiveAuthority:true,actualGallery:true,exactSearch:true,immutableWorkspace:true,entries:actual.length,supported:actual.filter(e=>e.supported==='true').length}));
                }finally{startupNetworkBlocked=false;await page.setOfflineMode(false);}
            }
            await page.reload({waitUntil:'load'});await visible('[data-next-session]');
            const cold=await snapshot();assert.equal(cold.raw,raw);assert.equal(cold.fence,saved.fence);
            assert.deepEqual(cold.workspace.gymRegistry,w.gymRegistry);
            const originalReview=await page.evaluate(async revision=>{
                const {reviewOriginalAppRecovery}=await import('/rewrite-engine/original-app-recovery.mjs');
                const {inspectExistingEngineWorkspace}=await import('/modules/app-storage-ownership.js');
                // The real app holds its origin lease. Exercise the actual
                // review through the rendered session below instead of a second writer.
                return (await inspectExistingEngineWorkspace(indexedDB)).revision===revision;
            },cold.workspace.revision);
            assert.equal(originalReview,true);
            await navigate(page,'Data');await visible('[data-original-app-recovery]');
            await visible('[data-migration-inventory]');await click('Review original migration inventory');
            await visible('[data-migration-inventory-ready]');
            const inventoryActual=await page.evaluate(()=>({
                fingerprint:document.querySelector('[data-migration-inventory-ready]').dataset.migrationSourceFingerprint,
                sources:Array.from(document.querySelectorAll('[data-migration-source-id]'),e=>({
                    sourceId:e.dataset.migrationSourceId,kind:e.dataset.migrationSourceKind,disposition:e.dataset.migrationDisposition,
                    planId:e.querySelector('[data-migration-mapped-plan]')?.dataset.migrationMappedPlan??null})),
                drafts:Array.from(document.querySelectorAll('[data-migration-draft-id]'),e=>e.dataset.migrationDraftId)}));
            const inventoryStage=cold.workspace.legacyLibraryStage,inventoryReceipt=cold.workspace.legacyLibraryMaterialization;
            assert.equal(inventoryActual.fingerprint,inventoryReceipt.sourceFingerprint);
            assert.deepEqual(inventoryActual.sources,inventoryStage.inventory.sources.map(source=>{
                const result=inventoryStage.batch.results.find(r=>r.sourceId===source.id&&r.kind===source.kind);
                const link=inventoryReceipt.plans.find(r=>r.sourceId===source.id&&r.kind===source.kind);
                return {sourceId:source.id,kind:source.kind,disposition:result.status,planId:link?.planId??null};
            }));
            assert.deepEqual(inventoryActual.drafts,inventoryStage.batch.archivedDraftIds??[]);
            assert.deepEqual(await snapshot(),cold,'migration inventory leaves exact workspace, archive and authority unchanged');
            await page.$eval('[data-migration-inventory-ready]',e=>e.scrollIntoView({block:'center',behavior:'instant'}));
            await capture(page,route+'-migration-inventory');
            await click('Close migration inventory');
            await page.waitForFunction(()=>!document.querySelector('[data-migration-inventory-ready]'));
            assert.deepEqual(await snapshot(),cold,'closing migration inventory is read only');
            console.log('M3E_MIGRATION_INVENTORY',JSON.stringify({route,actual:true,exactSource:true,exactMappings:true,archivedDraftIds:inventoryActual.drafts,closed:true,readOnly:true}));
            await click('Review original app recovery');
            // The scoped reconstruction journey above deliberately writes two
            // commits and two undo receipts. Undo restores the plan, not the
            // activation revision; the recovery boundary must remain conservative.
            if(route==='reviewed-programming'){
                assert.equal(cold.workspace.revision,cold.workspace.engineAuthority.activatedAtRevision+4,'exact two reconstruction commits and two undo revisions survive cold reopen');
                await visible('[data-original-app-recovery] [data-original-recovery-result="POST_ACTIVATION_CHANGE_REQUIRES_REVERSE_REVIEW"]');
                assert.equal(await page.$eval('[data-original-recovery-result]',el=>Number(el.dataset.reviewedRevision)),cold.workspace.revision);
                assert.equal(await page.$eval('[data-original-recovery-revisions]',el=>Number(el.dataset.originalRecoveryRevisions)),4);
                assert.ok(await page.$eval('[data-original-recovery-result]',el=>el.textContent.includes('a reverse migration review is required.')&&el.textContent.includes('An undo does not reset the activation boundary.')));
                assert.deepEqual(cold.workspace.operationJournal,saved.workspace.operationJournal,'exact transaction receipts survive cold reopen');
                assert.deepEqual(cold.workspace.plans,saved.workspace.plans,'exact restored prescriptions survive cold reopen');
                assert.equal(await page.$('[data-original-app-recovery] input[type=checkbox]'),null,'post-activation reconstruction cannot authorize direct original restore');
                assert.equal(await page.$('[data-original-app-recovery] a[download]'),null,'post-activation changes must withhold original archive');
                assert.deepEqual(await snapshot(),cold,'reverse review refusal must preserve all training, receipts, archive and authority');
                console.log('M3E_MIGRATED_RECONSTRUCTION_RECOVERY_FENCE',JSON.stringify({actualCommitUndoPairs:2,activationRevision:cold.workspace.engineAuthority.activatedAtRevision,revision:cold.workspace.revision,coldReplay:true,reverseReviewRequired:true,originalDownloadWithheld:true,sourceUnchanged:true}));
                await page.$eval('[data-original-recovery-result]',el=>el.scrollIntoView({block:'center',behavior:'instant'}));
                await capture(page,route+'-reconstruction-recovery-fence');
            }else{
                await visible('[data-original-app-recovery] [data-original-recovery-result="ORIGINAL_ARCHIVE_VERIFIED_NO_POST_ACTIVATION_WRITES"]');
                assert.ok(await page.$eval('[data-original-recovery-result]',el=>el.textContent.includes('No committed post-activation changes detected')));
                assert.equal(await page.$('[data-original-recovery-revisions]'),null,'unchanged workspace must not display a post-activation warning');
            }
            assert.deepEqual(await snapshot(),cold,'original recovery review is read only');
            assert.equal(await page.$('[data-original-app-recovery] a[download]'),null,'original download needs current encrypted safety copy');
            if(route==='reviewed-programming'){
                // The recommended fixture intentionally has no original
                // history. Prove nonzero archived/deleted-source coverage
                // independently on the reviewed-programming migration.
                const password='reviewed migration archive verification passphrase';
                const setPass=async (label,value)=>page.evaluate(({label,value})=>{
                    const input=[...document.querySelectorAll('[data-workspace-backup] label')].find(e=>e.firstChild?.textContent===label)?.querySelector('input');
                    if(!input)throw Error('Missing backup field '+label);
                    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,value);
                    input.dispatchEvent(new Event('input',{bubbles:true}));
                },{label,value});
                await setPass('Backup passphrase (12 or more characters)',password);
                await click('Prepare encrypted backup');await visible('[data-encrypted-backup-ready] a[download]');
                const bytes=await page.$eval('[data-encrypted-backup-ready] a[download]',async e=>(await fetch(e.href)).text());
                await page.evaluate(bytes=>{
                    const input=document.querySelector('[data-workspace-backup] input[type=file]'),transfer=new DataTransfer();
                    transfer.items.add(new File([bytes],'reviewed-migration-archive.json',{type:'application/json'}));
                    input.files=transfer.files;input.dispatchEvent(new Event('change',{bubbles:true}));
                },bytes);
                await page.waitForFunction(()=>document.querySelector('[data-workspace-backup]')?.textContent.includes('Encrypted file loaded locally.'));
                await setPass('Passphrase for selected file',password);
                await click('Verify backup without restoring');await visible('[data-backup-verification="encrypted_backup_verified"]');
                const actual=await page.$eval('[data-backup-verification]',e=>Object.fromEntries([...e.querySelectorAll('[data-backup-summary-field]')].map(row=>[row.dataset.backupSummaryField,row.querySelector('dd').textContent])));
                assert.deepEqual([actual.originalHistoryRecords,actual.originalHistorySavedSource,actual.originalHistoryDeletedOrUnknownSource,actual.originalHistoryAmbiguousSource,actual.originalArchivedDrafts],['4','0','4','0','1']);
                assert.equal(actual.finishedWorkouts,String((cold.workspace.finishedWorkouts??[]).length));
                assert.equal(actual.originalArchivePresent,'Yes');assert.ok(await page.$('[data-backup-copy-match]'));
                assert.equal(await page.$('[data-restore-review]'),null);
                assert.equal(await page.$('[data-original-app-recovery] a[download]'),null,'post-activation fence remains intact');
                assert.deepEqual(await snapshot(),cold,'nonempty archive verification retains original bytes and post-activation receipts');
                await page.$eval('[data-backup-verification] [data-backup-summary-field="originalHistoryRecords"]',e=>e.scrollIntoView({block:'center',behavior:'instant'}));
                await capture(page,'reviewed-programming-backup-nonempty-archive');
                console.log('M3E_MIGRATED_BACKUP_NONEMPTY_ARCHIVE',JSON.stringify({actualBlob:true,originalRecords:4,deletedOrUnknown:4,archivedDrafts:1,referenceOnly:true,exactPreparedBytes:true,noRestoreApproval:true,postActivationFence:true,immutable:true}));
            }
            if(route==='recommended'){
                const recoveryPassword='original restore fixture safety copy';
                await page.evaluate(password=>{
                    const field=[...document.querySelectorAll('label')].find(l=>l.textContent==='Backup passphrase (12 or more characters)').querySelector('input');
                    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(field,password);
                    field.dispatchEvent(new Event('input',{bubbles:true}));
                },recoveryPassword);
                await click('Prepare encrypted backup');await visible('[data-encrypted-backup-ready] a[download]');
                // Use the exact actual encrypted Blob from the migrated
                // workspace, not a reconstructed or synthetic summary.
                const migratedBackupBytes=await page.$eval('[data-encrypted-backup-ready] a[download]',async e=>(await fetch(e.href)).text());
                await page.evaluate(bytes=>{
                    const input=document.querySelector('[data-workspace-backup] input[type=file]'),transfer=new DataTransfer();
                    transfer.items.add(new File([bytes],'migrated-local-copy.json',{type:'application/json'}));
                    input.files=transfer.files;input.dispatchEvent(new Event('change',{bubbles:true}));
                },migratedBackupBytes);
                await page.waitForFunction(()=>document.querySelector('[data-workspace-backup]')?.textContent.includes('Encrypted file loaded locally.'));
                const setBackupPass=async password=>page.evaluate(value=>{
                    const field=[...document.querySelectorAll('[data-workspace-backup] label')].find(l=>l.firstChild?.textContent==='Passphrase for selected file').querySelector('input');
                    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(field,value);
                    field.dispatchEvent(new Event('input',{bubbles:true}));
                },password);
                await setBackupPass('incorrect migrated passphrase');
                await click('Verify backup without restoring');
                await visible('[data-backup-verification="backup_unresolved"]');
                assert.equal(await page.$('[data-restore-review]'),null);
                assert.deepEqual(await snapshot(),cold,'wrong migrated backup passphrase leaves source workspace and archive unchanged');
                await page.$eval('[data-backup-verification]',e=>e.scrollIntoView({block:'center',behavior:'instant'}));
                await capture(page,'migrated-backup-verification-refused');
                await setBackupPass(recoveryPassword);
                await click('Verify backup without restoring');
                await visible('[data-backup-verification="encrypted_backup_verified"]');
                const verifiedCoverage=await page.$eval('[data-backup-verification]',e=>Object.fromEntries([...e.querySelectorAll('[data-backup-summary-field]')].map(row=>[row.dataset.backupSummaryField,row.querySelector('dd').textContent])));
                const originalHistory=inventoryStage.inventory.history;
                const expectedCoverage={originalArchivePresent:'Yes',originalHistoryRecords:String(originalHistory.total),
                    originalHistorySavedSource:String(originalHistory.savedSource),originalHistoryDeletedOrUnknownSource:String(originalHistory.deletedOrUnknownSource),
                    originalHistoryAmbiguousSource:String(originalHistory.ambiguousSource),originalArchivedDrafts:String((inventoryStage.batch.archivedDraftIds??[]).length),
                    originalArchivedCycles:String(inventoryStage.batch.results.filter(r=>['completed_cycle_archived','inactive_cycle_archived'].includes(r.status)).length),
                    finishedWorkouts:String((cold.workspace.finishedWorkouts??[]).length),stagedLegacySources:String(inventoryStage.batch.results.length)};
                for(const [key,value] of Object.entries(expectedCoverage))assert.equal(verifiedCoverage[key],value,'verified migrated backup '+key);
                assert.ok(await page.$('[data-backup-copy-match]'),'reselected bytes match exact current prepared snapshot');
                assert.equal(await page.$('[data-restore-review]'),null,'verification never opens restore approval');
                assert.ok(await page.$eval('[data-backup-verification]',e=>e.textContent.includes('Original archived history is preserved for reference')));
                assert.deepEqual(await snapshot(),cold,'migrated encrypted copy verification preserves source and engine authority');
                await page.$eval('[data-backup-verification]',e=>e.scrollIntoView({block:'start',behavior:'instant'}));
                await capture(page,'migrated-backup-verification-success');
                await page.$eval('[data-backup-verification] [data-backup-summary-field="originalHistoryRecords"]',e=>e.scrollIntoView({block:'center',behavior:'instant'}));
                await capture(page,'migrated-backup-original-coverage');
                console.log('M3E_MIGRATED_BACKUP_COVERAGE',JSON.stringify({actualBlob:true,wrongPasswordRefused:true,exactOriginalCoverage:true,exactPreparedBytes:true,referenceOnly:true,noRestoreApproval:true,immutable:true,coverage:expectedCoverage}));
                await click('Review restore');await visible('[data-restore-impact]');
                const identicalImpact=await page.$eval('[data-restore-impact]',e=>({rows:e.querySelectorAll('[data-restore-impact-row]').length,
    feedback:!!e.querySelector('[data-restore-impact-row="exerciseFeedbackEvents"]'),
                    plans:Number(e.querySelector('[data-restore-impact-row="plans"] [data-restore-impact-identical]').dataset.restoreImpactIdentical),
                    differences:e.querySelectorAll('[data-restore-impact-current],[data-restore-impact-replacement]').length}));
                assert.deepEqual(identicalImpact,{rows:9,feedback:true,plans:cold.workspace.plans.length,differences:0});
                assert.equal(await page.$eval('[data-restore-review]',e=>[...e.querySelectorAll('button')].find(b=>b.textContent==='Replace workspace with reviewed backup').disabled),true);
                assert.deepEqual(await snapshot(),cold,'migrated restore impact review cannot write');
                await page.$eval('[data-restore-impact]',e=>e.scrollIntoView({block:'start',behavior:'instant'}));
                await capture(page,'migrated-restore-impact');
                await click('Cancel restore review');
                await page.waitForFunction(()=>!document.querySelector('[data-restore-impact]'));
                assert.deepEqual(await snapshot(),cold,'cancelled migration restore impact review cannot write');
                console.log('M3E_MIGRATED_RESTORE_IMPACT',JSON.stringify({actual:true,exactIdenticalPlans:true,noInventedDifferences:true,safetyCopyRequired:true,cancel:true,immutable:true}));
                await page.click('[data-encrypted-backup-ready] a[download]');
                await page.click('[data-original-app-recovery] input[type=checkbox]');
                await visible('[data-original-app-recovery] a[download]');
                const archive=await page.$eval('[data-original-app-recovery] a[download]',async el=>(await fetch(el.href)).text());
                assert.equal(archive,raw,'actual offered original archive is byte exact');
                const isolated=await browser.createBrowserContext(),target=await classicScreens(await isolated.newPage());
                try{
                    await target.setViewport({width:393,height:852,deviceScaleFactor:2,isMobile:true,hasTouch:true});
                    await target.goto(origin+'/startup/index.html#restore-original-app',{waitUntil:'load'});
                    await target.waitForSelector('[data-original-isolated-restore] input[type=file]',{visible:true,timeout:30000});
                    await target.evaluate(bytes=>{
                        const transfer=new DataTransfer();transfer.items.add(new File([bytes],'original-archive.json',{type:'application/json'}));
                        const input=document.querySelector('[data-original-isolated-restore] input[type=file]');
                        input.files=transfer.files;input.dispatchEvent(new Event('change',{bubbles:true}));
                    },archive);
                    await target.waitForSelector('[data-original-restore-summary]',{visible:true,timeout:30000});
                    assert.equal(await target.evaluate(()=>localStorage.getItem('wpb:v1')),null,'preview does not save');
                    await target.click('[data-original-restore-summary] button');
                    await target.waitForSelector('[data-tab="home"]',{visible:true,timeout:30000});
                    const readOriginal=()=>target.evaluate(async()=>{
                        const {inspectExistingEngineWorkspace}=await import('/modules/app-storage-ownership.js');
                        return {data:JSON.parse(localStorage.getItem('wpb:v1')),fence:localStorage.getItem('wpb:engine-authority-v1'),workspace:await inspectExistingEngineWorkspace(indexedDB)};
                    });
                    const restored=await readOriginal(),expected=JSON.parse(raw);
                    assert.equal(restored.fence,null);assert.equal(restored.workspace,null);
                    assert.equal(restored.data.pinnedId,expected.pinnedId);
                    assert.deepEqual(restored.data.saved.map(p=>p.id),expected.saved.map(p=>p.id));
                    assert.deepEqual(restored.data.history,expected.history);
                    await target.reload({waitUntil:'load'});await target.waitForSelector('[data-tab="home"]',{visible:true,timeout:30000});
                    const coldOriginal=await readOriginal();
                    assert.equal(coldOriginal.data.pinnedId,expected.pinnedId);assert.deepEqual(coldOriginal.data.history,expected.history);
                    assert.equal(coldOriginal.fence,null);assert.equal(coldOriginal.workspace,null);
                    const clickOriginal=async title=>{
                        await target.waitForFunction(t=>[...document.querySelectorAll('button')].some(b=>b.textContent.trim()===t&&!b.disabled),{timeout:30000},title);
                        await target.evaluate(t=>[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===t&&!b.disabled).click(),title);
                    };
                    await clickOriginal('Start workout');
                    await target.waitForSelector('.wpb-workout-header',{visible:true,timeout:30000});
                    const progress=()=>target.$eval('[aria-label="Workout completion"]',el=>Number(el.getAttribute('aria-valuenow')));
                    const initialDone=await progress();
                    // The ordinary original set table is the daily-training path.
                    // The previous pilot reached Workout but timed out on the
                    // optional Focus footer; use the existing working-set owner.
                    if(await target.$('.wpb-workout[data-focus-mode="true"] [aria-label="Exit focused mode"]'))
                        await target.click('[aria-label="Exit focused mode"]');
                    // Close the real initial readiness and per-session warm-up surfaces using
                    // their public controls, without permanently hiding the warm-up preference.
                    // This disposable original workspace is isolated from the activated source.
                    if(await target.$('.wpb-readiness-skip')){
                        await target.click('.wpb-readiness-skip');
                        await target.waitForSelector('.wpb-readiness-dialog',{hidden:true,timeout:30000});
                    }
                    if(await target.$('.wpb-warmup-finish')){
                        await target.click('.wpb-warmup-finish');
                        await target.waitForSelector('.wpb-warmup-card',{hidden:true,timeout:30000});
                    }
                    // Capture the actual isolated original using the same recovered archive
                    // and viewport flags as the activated comparison. No mock UI.
                    if(screenshotDir){
                        for(const width of [393,320,840]){
                            await target.setViewport({width,height:852,deviceScaleFactor:2,isMobile:true,hasTouch:true});
                            await target.waitForSelector('.wpb-workout-header',{visible:true,timeout:30000});
                            assert.equal(await target.$('.wpb-readiness-dialog'),null,'readiness must not obscure comparison');
                            assert.equal(await target.$('.wpb-warmup-card'),null,'session warm-up must not obscure the set table');
                            await capture(target,'recovered-original-workout-'+width);
                        }
                        await target.setViewport({width:393,height:852,deviceScaleFactor:2,isMobile:true,hasTouch:true});
                    }
                    const working='.wpb-set-controls:has([aria-label^="Options for working set"]):has([aria-label="Mark set done"])';
                    await target.waitForSelector(working,{visible:true,timeout:30000});
                    const row=await target.$(working);
                    await row.evaluate(el=>{
                        for(const [name,value] of [['weight','20'],['reps','8']]){
                            const input=el.querySelector('input[aria-label="'+name+'"]');
                            if(!input||input.readOnly)throw Error('Original editable field unavailable: '+name);
                            Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,value);
                            input.dispatchEvent(new Event('input',{bubbles:true}));
                        }
                    });
                    assert.equal(await row.$eval('input[aria-label="weight"]',el=>Number(el.value)),20);
                    assert.equal(await row.$eval('input[aria-label="reps"]',el=>Number(el.value)),8);
                    await row.$eval('[aria-label="Mark set done"]',el=>el.click());
                    await target.waitForFunction(n=>Number(document.querySelector('[aria-label="Workout completion"]')?.getAttribute('aria-valuenow'))===n+1,{timeout:30000},initialDone);
                    const logged=await progress();
                    const durable=()=>target.evaluate(()=>JSON.parse(localStorage.getItem('wpb:live')||'null'));
                    await target.waitForFunction(n=>{
                        const w=JSON.parse(localStorage.getItem('wpb:live')||'null');
                        const sets=(w?.data??[]).flatMap(e=>e.sets??[]).filter(s=>s.done&&!s.warm&&!s.sub);
                        return sets.length===n&&sets.some(s=>Number(s.weight)===20&&Number(s.reps)===8);
                    },{timeout:30000},logged);
                    if(screenshotDir){
                        await target.waitForSelector('.wpb-rest-card',{visible:true,timeout:30000});
                        for(const width of [393,320,840]){
                            await target.setViewport({width,height:852,deviceScaleFactor:2,isMobile:true,hasTouch:true});
                            // On wide production layouts the contextual dock intentionally owns active rest.
                            // Capture its real default, then use its public Close action for footer parity.
                            if(width===840){
                                await target.waitForSelector('.wpb-set-dock-prototype[data-mode="rest"]',{visible:true,timeout:30000});
                                await capture(target,'recovered-original-rest-dock-840');
                                await target.click('.wpb-set-dock-prototype [aria-label="Close set dock prototype"]');
                                await target.waitForSelector('.wpb-set-dock-prototype',{hidden:true,timeout:30000});
                            }
                            await target.waitForSelector('.wpb-workout-footer .wpb-rest-card',{visible:true,timeout:30000});
                            assert.equal(await target.$('.wpb-readiness-dialog'),null);
                            assert.equal(await target.$('.wpb-warmup-card'),null);
                            await capture(target,'recovered-original-rest-'+width);
                        }
                        await target.setViewport({width:393,height:852,deviceScaleFactor:2,isMobile:true,hasTouch:true});
                    }
                    const savedOriginalWorkout=await durable();
                    assert.equal(savedOriginalWorkout.programId,expected.pinnedId);
                    await target.reload({waitUntil:'load'});
                    await target.waitForFunction(()=>!!document.querySelector('.wpb-workout-header')||!!document.querySelector('[aria-label="Resume workout"]'),{timeout:30000});
                    if(!await target.$('.wpb-workout-header'))await target.click('[aria-label="Resume workout"]');
                    await target.waitForSelector('.wpb-workout-header',{visible:true,timeout:30000});
                    assert.equal(await progress(),logged,'original set count survives cold reopen');
                    const recoveredOriginalWorkout=await durable();
                    assert.equal(recoveredOriginalWorkout.programId,savedOriginalWorkout.programId);
                    assert.equal(recoveredOriginalWorkout.dayId,savedOriginalWorkout.dayId);
                    assert.equal(recoveredOriginalWorkout.weekIndex,savedOriginalWorkout.weekIndex);
                    assert.deepEqual(recoveredOriginalWorkout.data,savedOriginalWorkout.data,'exact original exercise actuals survive cold reopen');
                    assert.equal((await readOriginal()).fence,null);assert.equal((await readOriginal()).workspace,null);
                    assert.deepEqual(await snapshot(),cold,'separate restored app leaves activated source intact');
                    console.log('ORIGINAL_ISOLATED_RESTORE',JSON.stringify({byteExactArchive:true,safetyCopyOffered:true,originalMounted:true,selectedProgramPreserved:true,coldReopen:true,loggedSets:logged-initialDone,workoutColdRecovery:true,sourceUnchanged:true}));
                }finally{await isolated.close();}
            }
            await navigate(page,'Home');
            await click('Start workout');
            await visible('[data-deferred-stock-review]');
            const fields=await page.evaluate(()=>{
                const form=[...document.querySelectorAll('form')].find(f=>f.querySelector('[name="sessionDuration"]'));
                if(!form)throw Error('Missing workout form');
                const set=(el,value)=>{
                    const proto=el instanceof HTMLSelectElement?HTMLSelectElement.prototype:HTMLInputElement.prototype;
                    Object.getOwnPropertyDescriptor(proto,'value').set.call(el,value);
                    el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));
                };
                const deferred=[...form.querySelectorAll('[data-deferred-stock-review]')];
                // This disposable gym fixture explicitly confirms 10 and
                // 20 lb available for each exercise. No user data is guessed.
                const shared=form.querySelector('[name="manualStockUnit"]');if(shared)set(shared,'lb');
                for(const d of deferred){
                    const extra=d.querySelector('input');if(extra)set(extra,'10, 20');
                }
                const starts=[...form.querySelectorAll('input[type="number"]')];
                for(const el of starts)set(el,'20');
                return {deferred:deferred.length,starts:starts.length};
            });
            assert.ok(fields.deferred>0&&fields.starts>0);
            await click('Review prescribed sets');await visible('[data-preview-row]');
            assert.deepEqual((await snapshot()).workspace,cold.workspace,'preview has no training write');
            await click('Start reviewed workout');await visible('[data-row-id]');
            await capture(page,route+'-active-workout');
            const started=await snapshot();
            assert.equal(started.raw,raw);assert.deepEqual(started.workspace.gymRegistry,w.gymRegistry);
            assert.ok(started.workspace.activeWorkout?.rows.some(r=>r.kind==='working'));
            assert.ok(started.workspace.activeWorkout.rows.filter(r=>r.kind==='working').every(r=>[10,20].includes(r.target.load)));
            if(route==='recommended'){
                const measure=()=>page.evaluate(()=>{
                    const logger=document.querySelector('.wpb-m3-workout-logger');
                    const header=logger.querySelector('.wpb-m3-set-header');
                    const row=header.parentElement.querySelector('.wpb-rewrite-set-inputs');
                    const title=document.querySelector('.wpb-rewrite-chrome h1');
                    const topbar=document.querySelector('[data-workout-header]');
                    const headerControls=[...topbar.querySelectorAll('[data-workout-header-control]')];
                    const box=el=>el.getBoundingClientRect();
                    const firstFour=[...header.children].map((el,i)=>Math.abs(
                        (box(el).left+box(el).right)/2-(box(row.children[i]).left+box(row.children[i]).right)/2));
                    const dock=document.querySelector('[data-workout-navigation]');
                    const controls=[header.querySelector('button'),...row.querySelectorAll('input,button'),
                        ...row.closest('form').querySelectorAll('[data-effort-picker] button'),...dock.querySelectorAll('button'),...headerControls];
                    const exact=row.closest('form').querySelector('[data-effort-picker] input[name="rir"]');
                    if(exact&&!exact.closest('[hidden]'))controls.push(exact);
                    const lineup=logger.querySelector('.wpb-workout-side');
                    const lineupShown=!!lineup&&getComputedStyle(lineup).display!=='none';
                    const canvas=logger.querySelector('[data-selected-workout-slot]');
                    const shown=[...canvas.querySelectorAll('[data-workout-slot]')].filter(el=>box(el).height>0);
                    return {singleExercise:shown.length>0&&shown.every(el=>el.dataset.workoutSlot===canvas.dataset.selectedWorkoutSlot),
                        hiddenRows:[...canvas.querySelectorAll('[data-workout-slot][hidden]')].every(el=>box(el).height===0),
                        lineupShown,lineupInside:!lineupShown||box(lineup).right<=innerWidth+1,
                        lineupMatches:!!lineup&&lineup.querySelectorAll('button').length===logger.querySelectorAll('.wpb-ex-nav-step').length&&lineup.querySelector('[aria-current="step"]')?.getAttribute('aria-label')?.includes('working sets completed'),
                        firstFour,minimumTouch:Math.min(...controls.map(el=>Math.min(box(el).width,box(el).height))),
                        undersizedControls:controls.filter(el=>Math.min(box(el).width,box(el).height)<48).map(el=>({name:el.getAttribute('aria-label')||el.name||el.textContent,classes:el.className,width:box(el).width,height:box(el).height})),
                        aligned:getComputedStyle(row).display==='grid',inside:box(row).right<=box(logger).right+1,
                        firstSetBottom:box(row).bottom,viewportHeight:window.innerHeight,titleFits:title.textContent==='Workout'&&headerControls.every(el=>box(el).left>=box(topbar).left-1&&box(el).right<=box(topbar).right+1),
                        finishInHeader:!!document.querySelector('.wpb-rewrite-chrome button[data-action="primary"]:disabled'),
                        clockInHeader:!!document.querySelector('.wpb-rewrite-chrome [data-workout-session-age]'),
                        compactHeader:headerControls.length===4&&headerControls.map(el=>el.dataset.workoutHeaderControl).join(',')==='leave,focus,options,finish'&&headerControls.every(el=>Math.abs((box(el).top+box(el).bottom)/2-(box(document.querySelector('[data-workout-session-age]')).top+box(document.querySelector('[data-workout-session-age]')).bottom)/2)<=4),
                        noIdleRest:!document.querySelector('.wpb-rewrite-rest-card'),
                        nextExerciseNamed:!!dock.querySelector('[data-workout-next-exercise] strong')?.textContent,
                        dockInFlow:box(dock).top>=box(document.querySelector('main')).bottom-1&&box(dock).bottom<=innerHeight+1,
                        noCompetingPrimaryNav:!document.querySelector('[aria-label="Primary"]')};
                });
                const layouts=[];
                for(const width of [393,320,840]){
                    await workoutViewport(width);
                    const layout=await measure();
                    assert.ok(layout.aligned&&layout.inside&&layout.titleFits&&layout.finishInHeader&&layout.clockInHeader&&layout.compactHeader&&layout.noIdleRest&&layout.nextExerciseNamed&&layout.dockInFlow&&layout.noCompetingPrimaryNav,JSON.stringify({width,layout}));
                    assert.ok(layout.firstFour.every(offset=>offset<=1)&&layout.minimumTouch>=48,JSON.stringify({width,layout}));
                    assert.ok(layout.lineupMatches&&layout.lineupInside&&layout.lineupShown===(width>=800),JSON.stringify({width,layout}));
                    assert.ok(layout.singleExercise&&layout.hiddenRows,JSON.stringify({width,layout}));
                    assert.ok(layout.firstSetBottom<=layout.viewportHeight,JSON.stringify({width,layout}));
                    const steps=await page.evaluate(()=>{
                        const container=document.querySelector('[data-workout-slot]:not([hidden]) [data-row-id][data-active="1"] [data-actual-steppers]');
                        if(!container)return {groups:0,targets:0,inside:false,minimum:0};
                        const b=container.getBoundingClientRect(),groups=[...container.querySelectorAll('.wpb-m3-actual-step-group')],buttons=[...container.querySelectorAll('button')];
                        const inside=(r,p)=>r.left>=p.left-1&&r.right<=p.right+1&&r.top>=p.top-1&&r.bottom<=p.bottom+1;
                        const groupsFit=groups.every(g=>{const r=g.getBoundingClientRect();return inside(r,b)&&[...g.children].every(el=>inside(el.getBoundingClientRect(),r));});
                        return {groups:groups.length,targets:buttons.length,inside:groupsFit,minimum:Math.min(...buttons.map(el=>Math.min(el.getBoundingClientRect().width,el.getBoundingClientRect().height)))};
                    });
                    assert.ok(steps.groups===2&&steps.targets===4&&steps.inside&&steps.minimum>=48,JSON.stringify({width,steps}));
                    const effort=await page.evaluate(()=>{
                        const root=document.querySelector('[data-workout-slot]:not([hidden]) [data-row-id][data-active="1"] [data-effort-picker]');
                        if(!root)return null;
                        const exact=root.querySelector('input[name="rir"]'),choices=[...root.querySelectorAll('[aria-label="Reps in reserve"] button')];
                        const toggle=root.querySelector('[data-effort-exact-toggle]');
                        const bounds=root.getBoundingClientRect(),targets=[toggle,...choices].filter(Boolean);
                        const rects=targets.map(el=>el.getBoundingClientRect());
                        const contained=rects.every(r=>r.left>=bounds.left-1&&r.right<=bounds.right+1&&r.top>=bounds.top-1&&r.bottom<=bounds.bottom+1);
                        const nonoverlap=rects.every((r,i)=>rects.slice(i+1).every(s=>r.right<=s.left+1||s.right<=r.left+1||r.bottom<=s.top+1||s.bottom<=r.top+1));
                        const stepGroups=[...root.closest('[data-row-id]').querySelectorAll('.wpb-m3-actual-step-group')].map(el=>el.getBoundingClientRect());
                        return {choices:choices.length,unknown:choices.some(b=>b.getAttribute('aria-label')==='Unknown effort'),capped:choices.some(b=>b.textContent==='4+'),planned:!!root.querySelector('[data-planned-effort]'),exact:!!exact,exactHidden:exact?.getBoundingClientRect().height===0,contained,nonoverlap,minimum:Math.min(...rects.map(r=>Math.min(r.width,r.height))),height:bounds.height,sideBySide:stepGroups.length===2&&Math.abs(stepGroups[0].top-stepGroups[1].top)<=1};
                    });
                    assert.ok(effort?.choices===6&&effort.unknown&&effort.capped&&effort.planned&&effort.exact&&effort.exactHidden&&effort.contained&&effort.nonoverlap&&effort.minimum>=48,JSON.stringify({width,effort}));
                    if(width===320)assert.ok(effort.sideBySide,JSON.stringify({width,effort}));
                    const stepAlignment=await page.evaluate(()=>{
                        const pane=document.querySelector('.wpb-rewrite-workout-rows'),row=pane.querySelector('[data-workout-slot]:not([hidden]) [data-active="1"]');
                        const inputs=[row.querySelector('input[name="load"]'),row.querySelector('input[name="reps"]')],groups=[...row.querySelectorAll('.wpb-m3-actual-step-group')];
                        const center=r=>(r.left+r.right)/2;
                        const offsets=groups.map((g,i)=>Math.abs(center(g.getBoundingClientRect())-center(inputs[i].getBoundingClientRect())));
                        return {paneWidth:pane.clientWidth,aligned:offsets.every(n=>n<=2),offsets};
                    });
                    if(stepAlignment.paneWidth>=448)assert.ok(stepAlignment.aligned,JSON.stringify({width,stepAlignment}));
                    const extraActions=await page.evaluate(()=>{const bar=document.querySelector('[data-workout-slot]:not([hidden]) .wpb-m3-supplemental-actions');const buttons=[...(bar?.querySelectorAll('button')??[])];const rects=buttons.map(b=>b.getBoundingClientRect());return {count:buttons.length,minWidth:Math.min(...rects.map(r=>r.width)),minHeight:Math.min(...rects.map(r=>r.height)),sameLine:rects.every(r=>Math.abs(r.top-rects[0].top)<=1),nowrap:buttons.every(b=>getComputedStyle(b).whiteSpace==='nowrap'&&b.scrollWidth<=b.clientWidth+1)};});
                    assert.ok(extraActions.count===3&&extraActions.minWidth>=48&&extraActions.minHeight>=48&&extraActions.sameLine&&extraActions.nowrap,JSON.stringify({width,extraActions}));
                    const nextDock=await page.evaluate(()=>{
                        const button=document.querySelector('[data-workout-next-exercise]'),name=button?.querySelector('strong'),label=button?.querySelector('.wpb-m3-workout-next-label'),previous=document.querySelector('[aria-label="Previous exercise"]');
                        if(!button||!name||!label||!previous)return null;
                        const b=button.getBoundingClientRect(),n=name.getBoundingClientRect(),p=previous.getBoundingClientRect(),style=getComputedStyle(name);
                        return {fullName:button.getAttribute('aria-label')==='Next exercise: '+name.textContent,singleLine:style.whiteSpace==='nowrap'&&n.height<=parseFloat(style.lineHeight)+1,ellipsis:style.textOverflow==='ellipsis'&&style.overflow==='hidden',inside:n.left>=b.left-1&&n.right<=b.right+1,minimum:Math.min(b.width,b.height,p.width,p.height),aligned:Math.abs(b.top-p.top)<=1&&Math.abs(b.bottom-p.bottom)<=1,rects:{next:{top:b.top,bottom:b.bottom,height:b.height},previous:{top:p.top,bottom:p.bottom,height:p.height}}};
                    });
                    assert.ok(nextDock?.fullName&&nextDock.singleLine&&nextDock.ellipsis&&nextDock.inside&&nextDock.minimum>=48&&nextDock.aligned,JSON.stringify({width,nextDock}));
                    layouts.push({width,...layout,steps,effort,stepAlignment,extraActions,nextDock});
                    if(width!==393)await capture(page,route+'-active-workout-'+width);
                }
                await workoutViewport(393);
                // Original keyboard Next and Done must never implicitly submit an issued set.
                const numeric='[data-workout-slot]:not([hidden]) [data-row-id][data-active="1"]';
                const loadSelector=numeric+' input[name="load"]',repsSelector=numeric+' input[name="reps"]';
                await page.focus(loadSelector);
                await page.keyboard.press('Enter');
                await page.waitForFunction(selector=>document.activeElement===document.querySelector(selector),{},repsSelector);
                await page.keyboard.press('Enter');
                await page.waitForFunction(selector=>document.activeElement!==document.querySelector(selector),{},repsSelector);
                assert.deepEqual((await snapshot()).workspace,started.workspace,'numeric Next and Done do not log or edit a set');
                const stepButtons=numeric+' [data-actual-steppers] button';
                const geometry=await page.evaluate(selector=>Array.from(document.querySelectorAll(selector),el=>({label:el.getAttribute('aria-label'),width:el.getBoundingClientRect().width,height:el.getBoundingClientRect().height})),stepButtons);
                assert.equal(geometry.length,4);assert.ok(geometry.every(g=>g.width>=48&&g.height>=48),JSON.stringify(geometry));
                const repsBefore=Number(await page.$eval(repsSelector,el=>el.value));
                const direction=repsBefore<100?'Increase':'Decrease';
                await page.click(numeric+' [aria-label="'+direction+' reps"]');
                assert.equal(Number(await page.$eval(repsSelector,el=>el.value)),repsBefore+(direction==='Increase'?1:-1));
                await page.click(numeric+' [aria-label="'+(direction==='Increase'?'Decrease':'Increase')+' reps"]');
                assert.equal(Number(await page.$eval(repsSelector,el=>el.value)),repsBefore);
                // Real pointer hold must repeat, and release must stop all repeat
                // callbacks. Use a bounded disposable draft so the cap cannot mask it.
                await page.$eval(repsSelector,el=>{el.value='20';});
                const holdSelector=numeric+' [aria-label="Increase reps"]';
                const holdButton=await page.waitForSelector(holdSelector,{visible:true});
                await holdButton.evaluate(el=>el.scrollIntoView({block:'center'}));
                const holdBox=await holdButton.boundingBox();
                assert.ok(holdBox,'hold control must be visible');
                await page.mouse.move(holdBox.x+holdBox.width/2,holdBox.y+holdBox.height/2);
                await page.mouse.down();
                try{await page.waitForFunction(selector=>Number(document.querySelector(selector)?.value)>21,{timeout:3000},repsSelector);}
                finally{await page.mouse.up();}
                const released=Number(await page.$eval(repsSelector,el=>el.value));
                await new Promise(resolve=>setTimeout(resolve,350));
                assert.equal(Number(await page.$eval(repsSelector,el=>el.value)),released,'pointer release stops repeat');
                await page.$eval(repsSelector,(el,value)=>{el.value=String(value);},repsBefore);
                assert.deepEqual((await snapshot()).workspace,started.workspace,'physical steppers do not log or edit a set');
                // Real effort choices and the exact editor remain independent
                // draft inputs, including values beyond the quick choice scale.
                const rirSelector=numeric+' [data-effort-picker] input[name="rir"]';
                const originalRir=await page.$eval(rirSelector,el=>el.value);
                assert.equal(originalRir,'','new actual effort starts blank');
                const choices=numeric+' [aria-label="Reps in reserve"] button';
                assert.equal(await page.$$eval(choices,els=>els.filter(el=>el.getAttribute('aria-pressed')==='true').length),0);
                const effortContext=()=>page.$eval(numeric,el=>({plan:el.querySelector('[data-planned-effort]').textContent,
                    estimate:el.querySelector('[data-draft-set-effort]').textContent}));
                const contextBefore=await effortContext();assert.match(contextBefore.plan,/^Plan: /);
                await page.click(choices+':nth-child(3)');
                await page.waitForFunction((selector,choices)=>document.querySelector(selector)?.value==='2'&&document.querySelectorAll(choices)[2]?.getAttribute('aria-pressed')==='true',{},rirSelector,choices);
                // Connected toggle group: keyboard navigation follows the same
                // transient selection path as a tap, never the submit path.
                const checkEffortKey=async(key,index)=>{
                    await page.keyboard.press(key);
                    await page.waitForFunction((selector,choices,index)=>{
                        const buttons=[...document.querySelectorAll(choices)];
                        return document.querySelector(selector)?.value===(index===5?'':String(index))&&
                            buttons[index]===document.activeElement&&
                            buttons.filter(b=>b.getAttribute('aria-pressed')==='true').length===1&&
                            buttons[index].getAttribute('aria-pressed')==='true';
                    },{},rirSelector,choices,index);
                };
                await page.focus(choices+':nth-child(3)');
                await checkEffortKey('ArrowRight',3);
                await checkEffortKey('Home',0);
                await checkEffortKey('ArrowLeft',5);
                await checkEffortKey('ArrowLeft',4);
                await checkEffortKey('End',5);
                await checkEffortKey('ArrowRight',0);
                // Wait for the existing 140ms paint transition and the
                // interruptible shape spring, then verify exact semantic roles.
                // Compare a middle button to itself before/after selection;
                // outer connected corners alone cannot satisfy this gate.
                const settledEffort=async(index,round)=>page.waitForFunction((choices,index,round)=>{
                    const buttons=[...document.querySelectorAll(choices)];
                    if(buttons.length!==6)return false;
                    const ctx=document.createElement('canvas').getContext('2d');
                    const normalize=color=>{ctx.fillStyle='#010203';ctx.fillStyle=color.trim();return ctx.fillStyle;};
                    return buttons.every((b,i)=>{
                        const css=getComputedStyle(b),selected=i===index,box=b.getBoundingClientRect();
                        const bg=css.getPropertyValue(selected?'--pi-m3-primary':'--pi-m3-surface-container-high');
                        const fg=css.getPropertyValue(selected?'--pi-m3-on-primary':'--pi-m3-on-surface-container-high');
                        return !!bg.trim()&&!!fg.trim()&&normalize(css.backgroundColor)===normalize(bg)&&
                            normalize(css.color)===normalize(fg)&&box.width>=48&&box.height>=48&&
                            (i!==2||(round?parseFloat(css.borderTopLeftRadius)>=18:parseFloat(css.borderTopLeftRadius)<=6));
                    });
                },{timeout:4000},choices,index,round);
                await settledEffort(0,false);
                await checkEffortKey('ArrowRight',1);
                await checkEffortKey('ArrowRight',2);
                await settledEffort(2,true);
                await checkEffortKey('ArrowRight',3);
                await settledEffort(3,false);
                assert.deepEqual((await snapshot()).workspace,started.workspace,'keyboard effort selection is a draft only');
                console.log('M3E_CONNECTED_EFFORT_KEYBOARD',JSON.stringify({arrows:true,homeEnd:true,wrap:true,focus:true,shape:true,tone:true,exactRoles:true,reversibleMiddleShape:true,readOnly:true}));
                const typeRir=async value=>{
                    await page.focus(rirSelector);
                    await page.keyboard.press('Home');
                    await page.keyboard.down('Shift');await page.keyboard.press('End');await page.keyboard.up('Shift');
                    await page.keyboard.press('Backspace');
                    if(value!=='')await page.keyboard.type(value);
                    await page.waitForFunction((selector,value)=>document.querySelector(selector)?.value===value,{},rirSelector,value);
                };
                await page.click(numeric+' [data-effort-exact-toggle]');
                await visible(rirSelector);
                const exactGeometry=await page.$eval(rirSelector,el=>{const r=el.getBoundingClientRect();return {width:r.width,height:r.height};});
                assert.ok(exactGeometry.width>=48&&exactGeometry.height>=48,JSON.stringify(exactGeometry));
                await typeRir('5');
                assert.deepEqual(await page.$$eval(choices,els=>els.filter(el=>el.getAttribute('aria-pressed')==='true').map(el=>el.textContent)),['4+']);
                assert.deepEqual(await effortContext(),contextBefore,'reporting actual effort preserves plan and estimate');
                await typeRir(originalRir);
                await page.keyboard.press('Enter');
                await page.waitForFunction(selector=>document.querySelector(selector)?.getBoundingClientRect().height===0,{},rirSelector);
                assert.deepEqual((await snapshot()).workspace,started.workspace,'RIR draft controls do not log or edit a set');
                console.log('M3E_WORKOUT_EFFORT_DRAFT',JSON.stringify({quickChoice:true,exactBeyondScale:true,restored:true,readOnly:true}));
                console.log('M3E_WORKOUT_ACTUAL_STEPPERS',JSON.stringify({geometry,reps:true,hold:true,released,sourceUnchanged:true}));
                console.log('M3E_WORKOUT_NUMERIC_KEYBOARD',JSON.stringify({sameRow:true,doneDismissed:true,sourceUnchanged:true}));
                await page.click('[data-workout-header-control="options"]');
                await visible('[data-workout-rest-preferences]');
                assert.deepEqual((await snapshot()).workspace,started.workspace,'workout options leave durable state untouched');
                await page.click('[data-workout-header-control="options"]');
                assert.ok(await page.$eval('[data-workout-header-control="focus"]',el=>el.getAttribute('aria-label')==='Focus mode'),'focus action is in header');
                await page.click('.wpb-m3-set-reference-toggle');await visible('[data-last-performance]');
                await page.click('.wpb-m3-set-reference-toggle');
                const option='[data-row-status="pending"] .wpb-m3-set-index[aria-expanded]';
                const optionPanel=await page.$eval(option,button=>button.getAttribute('aria-controls'));
                await page.click(option);
                await page.waitForFunction(id=>!document.getElementById(id).hidden,{},optionPanel);
                await page.click(option);
                await page.waitForFunction(id=>document.getElementById(id).hidden,{},optionPanel);
                const activeOption='[data-workout-slot]:not([hidden]) [data-active="1"] .wpb-m3-set-index';
                const activePanel=await page.$eval(activeOption,b=>b.getAttribute('aria-controls'));
                await page.click(activeOption);
                await page.waitForFunction(id=>!document.getElementById(id).hidden&&document.getElementById(id).textContent.includes('Skip set'),{},activePanel);
                await page.click(activeOption);
                await page.waitForFunction(id=>document.getElementById(id).hidden,{},activePanel);
                console.log('M3E_ORIGINAL_SET_OPTIONS',JSON.stringify({active:true,disclosure:true,compact:true}));
                assert.deepEqual((await snapshot()).workspace,started.workspace,'Reference mode, resizing, and opening set options leave training data intact');
                console.log('M3E_WORKOUT_GEOMETRY',JSON.stringify(layouts));
                const list='[data-live-exercise-order]',trigger='[data-workout-lineup-trigger]';
                // Scroll real original progress link into view before hit
                // testing (the preceding row controls can scroll the pane).
                await page.$eval(trigger,el=>el.scrollIntoView({block:'center'}));
                const listHit=await page.$eval(trigger,el=>{const r=el.getBoundingClientRect(),hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return {w:r.width,h:r.height,hit:hit===el||el.contains(hit),underline:getComputedStyle(el).textDecorationLine.includes('underline'),text:el.innerText};});
                assert.ok(listHit.w>=48&&listHit.h>=48&&listHit.hit&&listHit.underline&&listHit.text==='Exercise 1 of 7',JSON.stringify({listHit}));
                await page.click(trigger);await visible(list);
                // The shared expressive dialog animates scale and opacity. Measure and
                // capture the settled surface, never a transient 47.94px transform.
                await page.waitForFunction(selector=>{
                    const list=document.querySelector(selector),dialog=list?.closest('[role="dialog"]');
                    const buttons=[...(list?.querySelectorAll('[data-live-order-slot] button')??[])];
                    return !!dialog&&buttons.length>0&&buttons.every(b=>{
                        const r=b.getBoundingClientRect();return b.offsetWidth>=48&&b.offsetHeight>=48&&Math.round(r.width*1024)/1024>=48&&Math.round(r.height*1024)/1024>=48;
                    })&&dialog.getAnimations({subtree:true}).every(a=>a.playState!=='running');
                },{timeout:5000},list);
                await capture(page,route+'-full-workout-lineup');
                const fullList=await page.$$eval(list+' [data-live-order-slot]',els=>els.map(el=>({
                    id:el.dataset.liveOrderSlot,name:el.querySelector('[data-workout-lineup-select]').innerText,
                    selectors:el.querySelectorAll('[data-workout-lineup-select]').length,order:[...el.querySelectorAll('[data-live-order-direction]')].map(b=>b.dataset.liveOrderDirection),pair:el.querySelectorAll('[data-lineup-pair-action]').length,
                    buttons:[...el.querySelectorAll('button')].map(b=>({w:Math.round(b.getBoundingClientRect().width*1024)/1024,h:Math.round(b.getBoundingClientRect().height*1024)/1024,layoutW:b.offsetWidth,layoutH:b.offsetHeight}))
                })));
                assert.deepEqual(fullList.map(x=>x.id),[...new Set(started.workspace.activeWorkout.rows.map(r=>r.identity.slotId))]);
                assert.ok(fullList.every(x=>x.name&&x.selectors===1&&x.order.join(',')==='-1,1'&&x.pair<=1&&x.buttons.length===3+x.pair&&x.buttons.every(b=>b.w>=48&&b.h>=48&&b.layoutW>=48&&b.layoutH>=48)),JSON.stringify({fullList}));
                await page.click('[aria-label="Close Today’s exercises"]');
                await page.waitForFunction(selector=>!document.querySelector(selector),{timeout:5000},list);
                await page.focus(trigger);await page.keyboard.press('Enter');await visible(list);
                await page.keyboard.press('Escape');
                await page.waitForFunction(selector=>!document.querySelector(selector),{timeout:5000},list);
                console.log('M3E_COMPACT_LINEUP_INTERACTION',JSON.stringify({pointer:true,keyboard:true,hit:listHit,rows:fullList.length,readOnly:true}));
                const anatomy=await page.evaluate(()=>{
                    const row=document.querySelector('[data-workout-slot]:not([hidden]) .wpb-rewrite-logger-row');
                    const wrap=row.closest('.wpb-rewrite-logger-item'),css=getComputedStyle(row);
                    const tools=[...document.querySelectorAll('[data-workout-slot]:not([hidden]) .wpb-workout-tools button')];
                    return {flat:parseFloat(css.borderRadius)===0&&parseFloat(css.paddingInlineStart)===0,
                        full:Math.abs(row.getBoundingClientRect().width-wrap.getBoundingClientRect().width)<1&&
                            Math.abs(row.getBoundingClientRect().width-row.closest('.wpb-rewrite-training').clientWidth)<1,
                        labels:tools.length>0&&tools.every(b=>b.getAttribute('aria-label')?.trim()&&b.querySelector('.wpb-m3-tool-label')?.innerText.trim()&&b.getBoundingClientRect().height>=48&&b.getBoundingClientRect().width>=48),
                        history:!!document.querySelector('[data-workout-slot]:not([hidden]) [data-workout-exercise-heading] [data-workout-tool="history"]')};
                });
                assert.deepEqual(anatomy,{flat:true,full:true,labels:true,history:true});
                const noRedundantRir=await page.evaluate(()=>!document.querySelector('[data-workout-slot]:not([hidden]) [data-target-effort]')&&
                    document.querySelector('[data-workout-slot]:not([hidden]) [data-active="1"] input[name="rir"]')?.getBoundingClientRect().height===0);
                assert.ok(noRedundantRir,'no redundant visible RIR box or target badge');
                console.log('M3E_ORIGINAL_FULL_PANE',JSON.stringify({fullPane:true,originalProgressLink:true,noRedundantRir:true,exactDisclosure:true}));
                console.log('M3E_LABELED_WORKOUT_TOOLS',JSON.stringify({visibleLabels:anatomy.labels,minimumTouch:48}));
                const heading='[data-workout-slot]:not([hidden]) [data-workout-exercise-heading]';
                const headingGeometry=await page.evaluate(selector=>Array.from(document.querySelectorAll(selector),b=>({kind:b.dataset.workoutTool,w:b.offsetWidth,h:b.offsetHeight})),heading+' .wpb-m3-heading-action');
                assert.deepEqual(headingGeometry.map(b=>b.kind),['info','history','skip-exercise']);
                assert.ok(headingGeometry.every(b=>b.w>=48&&b.h>=48));
                await page.click(heading+' [data-workout-tool="info"]');
                await visible('[data-workout-exercise-info]');
                await click('Close exercise info');
                await page.waitForFunction(()=>!document.querySelector('[data-workout-exercise-info]'));
                assert.deepEqual((await snapshot()).workspace,started.workspace,'original info dialog is read-only');
                console.log('M3E_ORIGINAL_HEADING_ACTIONS',JSON.stringify({geometry:headingGeometry,info:true,readOnly:true}));
                const quickHistory='[data-workout-slot]:not([hidden]) [data-workout-tool="history"]';
                await page.click(quickHistory);
                await visible('[data-workout-inline-history]');
                await page.waitForFunction(()=>document.querySelector('main')?.getAttribute('aria-busy')==='false');
                assert.ok((await page.$eval('[data-workout-inline-history]',el=>el.textContent)).includes('No verified completed exercise history yet.'));
                await click('Close history');
                assert.equal(await page.$('[data-workout-inline-history]'),null);
                assert.equal(await page.evaluate(()=>[...document.querySelectorAll('main [role="status"]')].some(el=>el.textContent.trim()==='History Exercise Unavailable')),false,'empty inline history must not leak a global error banner');
                console.log('M3E_INLINE_HISTORY_EMPTY',JSON.stringify({localEmpty:true,closed:true,noGlobalError:true,readOnly:true}));
                assert.deepEqual((await snapshot()).workspace,started.workspace,'full lineup and workout history are read-only');
                console.log('M3E_ORIGINAL_WORKOUT_LAYOUT',JSON.stringify({flat:true,fullWidth:true,labels:true,lineup:fullList.length,reorderTargets:true,history:true,readOnly:true}));
                const exerciseRail='[aria-label="Workout exercises"]';
                const railCount=await page.evaluate(selector=>document.querySelectorAll(selector+' button').length,exerciseRail);
                const expectedSlots=new Set(started.workspace.activeWorkout.rows.map(r=>r.identity.slotId)).size;
                assert.equal(railCount,expectedSlots,'real exercise rail matches all issued slots');
                assert.ok(railCount>1,'recommended migration fixture must exercise real multi-slot navigation');
                {
                    const initial=await page.$eval(exerciseRail+' [aria-current="step"]',el=>[...el.parentElement.children].indexOf(el));
                    const alternate=initial===0?1:0;
                    const draftField=await page.$('[data-workout-slot]:not([hidden]) [data-row-id] input[name="reps"]');
                    const initialReps=await draftField.evaluate(el=>el.value);
                    const draftReps=String(Number(initialReps)===99?98:Number(initialReps)+1);
                    await draftField.evaluate((el,value)=>{el.value=value;},draftReps);
                    await page.click(exerciseRail+' button:nth-child('+(alternate+1)+')');
                    await page.waitForFunction((selector,index)=>{
                        const rail=document.querySelector(selector),selected=rail.querySelector('[aria-current="step"]');
                        const canvas=document.querySelector('[data-selected-workout-slot]');
                        const shown=[...canvas.querySelectorAll('[data-workout-slot]:not([hidden])')];
                        return [...rail.children].indexOf(selected)===index&&shown.length>0&&shown.every(el=>el.dataset.workoutSlot===canvas.dataset.selectedWorkoutSlot&&el.getBoundingClientRect().height>0);
                    },{},exerciseRail,alternate);
                    await page.waitForFunction(selector=>{const rail=document.querySelector(selector),main=rail.closest('main'),chrome=main.querySelector('.wpb-rewrite-chrome');return rail.getBoundingClientRect().top>=chrome.getBoundingClientRect().bottom-1&&rail.getBoundingClientRect().bottom<=main.getBoundingClientRect().bottom+1;},{},exerciseRail);
                    await capture(page,'recommended-selected-exercise');
                    await page.click(exerciseRail+' button:nth-child('+(initial+1)+')');
                    await page.waitForFunction((selector,index)=>{
                        const rail=document.querySelector(selector),selected=rail.querySelector('[aria-current="step"]'),canvas=document.querySelector('[data-selected-workout-slot]');
                        const shown=[...canvas.querySelectorAll('[data-workout-slot]:not([hidden])')];
                        return [...rail.children].indexOf(selected)===index&&shown.length>0&&shown.every(el=>el.dataset.workoutSlot===canvas.dataset.selectedWorkoutSlot&&el.getBoundingClientRect().height>0);
                    },{},exerciseRail,initial);
                    assert.equal(await draftField.evaluate(el=>el.isConnected&&el.closest('[data-workout-slot]').hidden===false&&el.value),draftReps,'real visible set retains unsaved reps draft');
                    await draftField.evaluate((el,value)=>{el.value=value;},initialReps);
                    assert.deepEqual((await snapshot()).workspace,started.workspace,'ordinary exercise selection changes no issued rows or clock');
                    console.log('M3E_SINGLE_EXERCISE_CANVAS',JSON.stringify({railCount,selection:true,draftRetention:true,sourceUnchanged:true}));
                }

                const layoutOf=()=>page.evaluate(async()=>{
                    const {m3eLayout}=await import('/modules/m3e-foundation.js');
                    const main=document.querySelector('[data-rewrite-page]');
                    const nav=document.querySelector('[role="navigation"][aria-label="Primary"]');
                    const resume=document.querySelector('.wpb-rewrite-resume'),dock=document.querySelector('[data-workout-navigation]');
                    const a=main.getBoundingClientRect(),c=resume?.getBoundingClientRect();
                    if(dock){
                        const d=dock.getBoundingClientRect();
                        return {expected:'workout-dock',actual:d.top>=a.bottom-1&&d.bottom<=innerHeight+1?'workout-dock':'overlap',
                            page:main.dataset.rewritePage,navCount:document.querySelectorAll('[role="navigation"][aria-label="Primary"]').length,
                            dockControls:[...dock.querySelectorAll('button')].every(el=>{
                                const r=el.getBoundingClientRect(),hidden=r.width===0&&r.height===0;
                                if(hidden)return innerHeight<700&&!!el.closest('.wpb-level-dock')&&!!document.querySelector('[data-compact-chrome="closed"]');
                                return r.width>=48&&r.height>=48&&r.left>=0&&r.right<=innerWidth+1;
                            })&&[...dock.querySelectorAll(':scope > button')].length>=2&&[...dock.querySelectorAll(':scope > button')].every(el=>el.getBoundingClientRect().height>=48)};
                    }
                    const b=nav.getBoundingClientRect();
                    return {expected:m3eLayout(innerWidth,innerHeight).navigation,
                        actual:b.top>=a.bottom-1?'bar':b.right<=a.left+1?'rail':'overlap',page:main.dataset.rewritePage,
                        navCount:document.querySelectorAll('[role="navigation"][aria-label="Primary"]').length,
                        destination:nav.querySelector('[aria-current="page"]')?.dataset.tab,
                        resumeInFlow:!c||c.top>=a.bottom-1&&(b.top>=c.bottom-1||b.right<=c.left+1),
                        visibleDestinations:[...nav.querySelectorAll('[data-tab]')].filter(el=>{
                            const r=el.getBoundingClientRect();return r.width>=48&&r.height>=48&&r.left>=0&&r.right<=innerWidth+1&&r.top>=0&&r.bottom<=innerHeight+1;
                        }).length};
                });
                const loggerField=await page.$('[data-row-id] input[name="reps"]');
                await loggerField.focus();
                const adaptive=[];
                for(const [width,height] of [[599,852],[600,852],[840,852],[844,390],[1200,852],[393,852]]){
                    await workoutViewport(width,height);
                    const result=await layoutOf();
                    assert.equal(result.actual,result.expected,JSON.stringify({width,height,result}));
                    assert.equal(result.navCount,0);assert.equal(result.page,'Workout');assert.equal(result.dockControls,true,JSON.stringify({width,height,result}));
                    assert.equal(await loggerField.evaluate(el=>el.isConnected&&el===document.activeElement),true,'resize retains the active workout input');
                    adaptive.push({width,height,navigation:result.actual});
                }
                await navigate(page,'Plan');
                for(const [width,height] of [[393,852],[599,852],[600,852],[840,852],[844,390],[1200,852]]){
                    await workoutViewport(width,height);
                    const result=await layoutOf();
                    assert.ok(result.resumeInFlow&&result.actual===result.expected,JSON.stringify(result));
                    assert.equal(result.destination,'plan');assert.equal(result.navCount,1);assert.equal(result.visibleDestinations,5);
                }
                await click('Resume workout');await visible('[data-row-id]');
                assert.deepEqual((await snapshot()).workspace,started.workspace,'adaptive navigation resumes the identical workout without writing');
                await workoutViewport(393);
                console.log('M3E_ADAPTIVE_SHELL',JSON.stringify({adaptive,inputFocusRetained:true,workoutUnchanged:true,resumeInFlow:true}));
            }
            if(route==='recommended'){
                // Capture live rest on the same valid clock timebase as issuance. A cold
                // navigation may require explicit clock review; never log through that safeguard.
                await page.waitForFunction(()=>{const el=document.querySelector('[data-workout-session-age]');return el&&el.dataset.workoutSessionAge!=='unavailable';},{timeout:30000});
                await visible('[data-row-id]');
                const first='[data-row-status="pending"][data-row-kind="working"][data-active="1"]';
                await visible(first+' button[aria-label="Complete set"]');
                await page.$eval(first+' input[name="reps"]',el=>{
                    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,'8');
                    el.dispatchEvent(new Event('input',{bubbles:true}));
                });
                await page.click(first+' button[aria-label="Unknown effort"]');
                assert.equal(await page.$eval(first+' input[name="rir"]',el=>el.value),'');
                const compactBefore=await snapshot(),compactLayouts=[];
                await page.evaluate(()=>document.activeElement?.blur());
                for(const [width,height] of [[360,640],[320,640],[844,390]]){
                    await workoutViewport(width,height);
                    const layout=await page.$eval(first,row=>{
                        const summary=row.querySelector('.wpb-compact-set-summary'),form=row.querySelector('form'),log=row.querySelector('[data-compact-log]');
                        const a=summary.getBoundingClientRect(),b=log.getBoundingClientRect(),c=row.getBoundingClientRect();
                        return {width:innerWidth,height:innerHeight,summaryTouch:a.height>=48,logTouch:Math.min(b.width,b.height)>=48,
                            compact:c.height>=52&&c.height<=64,contained:a.left>=c.left-1&&b.right<=c.right+1&&a.right<=b.left+1,
                            draft:form.elements.reps.value==='8'&&form.elements.rir.value==='',formCollapsed:form.getBoundingClientRect().height===0,
                            noOverflow:row.scrollWidth<=row.clientWidth+1};
                    });
                    assert.ok(layout.summaryTouch&&layout.logTouch&&layout.compact&&layout.contained&&layout.draft&&layout.formCollapsed&&layout.noOverflow,JSON.stringify(layout));
                    compactLayouts.push(layout);
                    const chrome=await page.$eval('[data-compact-workout-overview]',el=>{
                        const root=el.closest('.wpb-m3-workout-logger'),toggle=el.querySelector('[data-compact-chrome-toggle]');
                        const heading=root.querySelector('[data-workout-slot]:not([hidden]) [data-workout-exercise-heading]');
                        return {height:el.getBoundingClientRect().height,touch:Math.min(toggle.getBoundingClientRect().width,toggle.getBoundingClientRect().height),
                            collapsed:toggle.getAttribute('aria-expanded')==='false'&&heading.getBoundingClientRect().height===0&&root.querySelector('.wpb-ex-nav').getBoundingClientRect().height===0};
                    });
                    assert.ok(chrome.height>=48&&chrome.touch>=47.9&&chrome.collapsed,JSON.stringify(chrome));
                    await page.click('[data-compact-chrome-toggle]');
                    await visible('[data-workout-slot]:not([hidden]) [data-workout-exercise-heading]');
                    await visible('.wpb-ex-nav');
                    await page.click('[data-compact-chrome-toggle]');
                    await page.waitForFunction(()=>document.querySelector('[data-compact-chrome-toggle]')?.getAttribute('aria-expanded')==='false');
                    layout.chrome=chrome;layout.toolsReachable=true;
                    await page.click(first+' .wpb-compact-set-summary');
                    await visible(first+' input[name="reps"]');
                    assert.equal(await page.$eval(first+' input[name="reps"]',el=>el.value),'8');
                    await page.click(first+' .wpb-compact-set-summary');
                    await page.waitForFunction(selector=>document.querySelector(selector)?.getBoundingClientRect().height===0,{},first+' form');
                }
                assert.deepEqual((await snapshot()).workspace,compactBefore.workspace,'compact toggle and resize preserve exact workspace');
                await workoutViewport(360,640);
                const compactDraft=await page.$(first+' input[name="reps"]');
                const notesTouch=await page.$eval('[data-compact-notes-open]',el=>{const r=el.getBoundingClientRect();return r.width>=47.9&&r.height>=47.9&&r.left>=0&&r.right<=innerWidth+1;});
                assert.equal(notesTouch,true);
                await page.click('[data-compact-notes-open]');
                await visible('.wpb-compact-notes-dialog [data-note-form="new"] textarea');
                assert.equal(await page.$eval('main',el=>el.dataset.rewritePage),'Workout');
                assert.equal(await page.$eval('.wpb-compact-notes-dialog [data-note-scope]',el=>!!el.value),true,'selected exercise scope');
                await page.type('.wpb-compact-notes-dialog [data-note-form="new"] textarea','Unsaved fixture note');
                await capture(page,'definitive-compact-notes-draft-360');
                await page.click('.wpb-compact-notes-dialog button[aria-label="Close Workout notes"]');
                await page.waitForFunction(()=>!document.querySelector('.wpb-compact-notes-dialog'));
                assert.equal(await compactDraft.evaluate(el=>el.isConnected&&el.value==='8'),true,'notes dismissal retains exact mounted set draft');
                assert.deepEqual((await snapshot()).workspace,compactBefore.workspace,'discarded note is read-only');
                console.log('M3E_COMPACT_NOTES_DISMISS',JSON.stringify({actual:true,touch:true,exerciseScope:true,loggerMounted:true,draftRetained:true,readOnly:true}));
                await capture(page,'definitive-compact-360-pending');
                await page.click(first+' [data-compact-log]');
                await workoutViewport(393);
                await visible('[data-workout-navigation] [data-rest-card]');
                console.log('M3E_COMPACT_SET_ROWS',JSON.stringify({actual:true,layouts:compactLayouts,retainedDraft:true,readOnlyToggle:true,sameFormLog:true}));
                const logged=await snapshot();
                assert.equal(logged.raw,raw);assert.deepEqual(logged.workspace.gymRegistry,started.workspace.gymRegistry);
                assert.equal(logged.workspace.activeWorkout.rows.filter(r=>r.status==='performed'&&r.kind==='working').length,1);
                assert.equal(logged.workspace.activeWorkout.rows.find(r=>r.status==='performed'&&r.kind==='working').actual.reps,8);
                const unknown=logged.workspace.activeWorkout.rows.find(r=>r.status==='performed'&&r.kind==='working');
                assert.equal(unknown.actual.rir,null);assert.equal(unknown.actual.rirSource,undefined);
                const compactRestLayouts=[];
                for(const [width,height] of [[360,640],[320,640],[844,390]]){
                    await workoutViewport(width,height);
                    const layout=await page.evaluate(()=>{
                        const card=document.querySelector('[data-rest-card]'),controls=card?.querySelector('.wpb-compact-rest-controls'),details=controls?.querySelector('details');
                        const bounds=el=>el.getBoundingClientRect();
                        const buttons=[...(controls?.querySelectorAll(':scope > button')??[])];
                        return {width:innerWidth,height:innerHeight,visible:bounds(controls).height>0,
                            originalHidden:bounds(card.querySelector('.wpb-rest-actions')).height===0,
                            common:buttons.length===2&&buttons.every(el=>Math.min(bounds(el).width,bounds(el).height)>=47.9),
                            more:!details.open&&bounds(details.querySelector('summary')).height>=47.9,
                            contained:bounds(controls).left>=0&&bounds(controls).right<=innerWidth+1};
                    });
                    assert.ok(layout.visible&&layout.originalHidden&&layout.common&&layout.more&&layout.contained,JSON.stringify(layout));
                    compactRestLayouts.push(layout);
                    await page.click('.wpb-compact-rest-more > summary');
                    const advanced=await page.$$eval('.wpb-compact-rest-more button',els=>els.map(el=>({name:el.textContent.trim(),visible:el.getBoundingClientRect().height>=47.9})));
                    assert.deepEqual(advanced.map(v=>v.name),['Restart rest','Pause rest','Skip rest']);
                    assert.ok(advanced.every(v=>v.visible),JSON.stringify(advanced));
                    await page.click('.wpb-compact-rest-more > summary');
                    await capture(page,'definitive-compact-rest-'+width+'x'+height);
                }
                assert.deepEqual((await snapshot()).workspace,logged.workspace,'compact rest disclosure retains exact durable timer and workout');
                console.log('M3E_COMPACT_REST_CONTROLS',JSON.stringify({actual:true,layouts:compactRestLayouts,advancedReachable:true,readOnly:true}));
                await workoutViewport(393);
                const restLayouts=[];
                for(const width of [393,320,840]){
                    await workoutViewport(width);
                    const layout=await page.evaluate(()=>{
                        const dock=document.querySelector('[data-workout-navigation]'),card=dock?.querySelector('[data-rest-card]');
                        const main=document.querySelector('main'),box=el=>el.getBoundingClientRect();
                        const actions=[...(card?.querySelectorAll('.wpb-rest-actions button')??[])];
                        const names=['Reduce rest by 15 seconds','Add 15 seconds to rest','Restart rest','Pause rest','Skip rest'];
                        return {namedActions:names.every(name=>actions.some(el=>el.getAttribute('aria-label')===name&&!el.disabled)),cardInDock:!!card&&card.parentElement===dock,ring:!!card?.querySelector('.wpb-rest-ring svg'),
                            controls:actions.length,minimumTouch:Math.min(...actions.map(el=>Math.min(box(el).width,box(el).height))),
                            inside:actions.every(el=>box(el).left>=-1&&box(el).right<=innerWidth+1&&box(el).bottom<=innerHeight+1),
                            dockInFlow:box(dock).top>=box(main).bottom-1&&box(dock).bottom<=innerHeight+1};
                    });
                    assert.ok(layout.namedActions&&layout.cardInDock&&layout.ring&&layout.controls===5&&layout.minimumTouch>=47.9&&layout.inside&&layout.dockInFlow,JSON.stringify({width,layout}));
                    restLayouts.push({width,...layout});
                    await capture(page,'recommended-active-rest-'+width);
                }
                await workoutViewport(393);
                assert.deepEqual((await snapshot()).workspace,logged.workspace,'active rest layout and timer ticks do not write training state');
                console.log('M3E_ACTIVE_REST_GEOMETRY',JSON.stringify(restLayouts));
                const performed='[data-row-kind="working"][data-row-status="performed"]';
                await page.click(performed+' .wpb-m3-set-index');
                await page.click(performed+' button[aria-label="2 reps left"]');
                await page.click(performed+' button[aria-label="Save actual"]');
                let edited;
                for(let i=0;i<100;i++){
                    edited=(await snapshot()).workspace;
                    if(edited.activeWorkout.rows.find(r=>r.id===unknown.id)?.actual?.rir===2)break;
                    await new Promise(resolve=>setTimeout(resolve,50));
                }
                const corrected=edited.activeWorkout.rows.find(r=>r.id===unknown.id);
                assert.deepEqual(corrected.actual,{...unknown.actual,rir:2,rirSource:'reported'});
                assert.deepEqual(corrected.target,unknown.target);assert.deepEqual(corrected.issuedTarget,unknown.issuedTarget);
                assert.deepEqual(edited.history,logged.workspace.history);
                assert.deepEqual(edited.activeWorkout.issuance,logged.workspace.activeWorkout.issuance);
            }
            const beforeCold=await snapshot();
            await page.reload({waitUntil:'load'});await visible('[data-row-id]');
            const recovered=await snapshot();
            assert.equal(recovered.raw,raw);assert.equal(recovered.fence,saved.fence);
            assert.deepEqual(recovered.workspace.activeWorkout.rows,beforeCold.workspace.activeWorkout.rows);
            assert.deepEqual(recovered.workspace.activeWorkout.timer,beforeCold.workspace.activeWorkout.timer,'cold reopen preserves durable timer identity and control state');
            if(route==='recommended')assert.equal(recovered.workspace.activeWorkout.rows.filter(r=>r.kind==='working'&&r.status==='performed').length,1,'logged set survives cold reopen');
            else assert.deepEqual(recovered.workspace.activeWorkout.rows,started.workspace.activeWorkout.rows);
            if(route==='recommended'){
                const corrected=recovered.workspace.activeWorkout.rows.find(r=>r.kind==='working'&&r.status==='performed');
                assert.equal(corrected.actual.rir,2);assert.equal(corrected.actual.rirSource,'reported');
                console.log('W02_MOUNTED_OPTIONAL_EFFORT',JSON.stringify({blank:true,sixChoices:true,keyboardWrap:true,
                    exactFive:true,planAndEstimateRetained:true,persistedNull:true,correctedReported:true,coldReplay:true}));
            }
            console.log('REWRITE_ACTIVE_REST_COLD_ACCEPTANCE',JSON.stringify({route,logged:recovered.workspace.activeWorkout.rows.filter(r=>r.kind==='working'&&r.status==='performed').length,timerPreserved:true,sourceUnchanged:true}));
            await page.evaluate(()=>history.replaceState(null,'','#restore-original-app'));
            await page.reload({waitUntil:'load'});
            await visible('[data-row-id]');
            assert.equal(await page.$('[data-original-isolated-restore]'),null,'activated origin never mounts original restore');
            assert.deepEqual(await snapshot(),recovered,'restore URL cannot bypass activated authority');
            await navigate(page,'Data');await visible('[data-original-app-recovery]');
            await click('Review original app recovery');
            await page.waitForFunction(()=>document.querySelector('[data-original-app-recovery]')?.textContent.includes('current workspace has changed since activation'),{timeout:30000});
            assert.equal(await page.$('[data-original-app-recovery] a[download]'),null,'post-activation changes withhold original archive');
            assert.deepEqual(await snapshot(),recovered,'refused recovery does not modify active workout');
            console.log('ORIGINAL_POST_ACTIVATION_REFUSAL',JSON.stringify({activeWorkout:true,archiveWithheld:true,sourceUnchanged:true}));
            console.log('REWRITE_DEFERRED_STOCK_COLD_WORKOUT',JSON.stringify({route,fields,workingRows:started.workspace.activeWorkout.rows.filter(r=>r.kind==='working').length,
                coldAuthority:true,confirmedLoadsOnly:true,registryUnchanged:true}));
            if(route==='reviewed-programming'){
                // Do this only after the existing cold-active and recovery
                // refusal evidence has been captured. Finish via actual UI,
                // never insert synthetic receipt or fabricate a machine scope.
                await click('Resume workout');await visible('[data-row-id]');
                await page.waitForFunction(()=>document.querySelector('[data-workout-session-age]')?.dataset.workoutSessionAge!=='unavailable'||
                    [...document.querySelectorAll('button')].some(b=>b.textContent==='Restart remaining rest'&&!b.disabled),{timeout:30000});
                const needsRecovery=await page.evaluate(()=>[...document.querySelectorAll('button')].some(b=>b.textContent==='Restart remaining rest'&&!b.disabled));
                if(needsRecovery)await click('Restart remaining rest');
                await page.waitForFunction(()=>document.querySelector('[data-workout-session-age]')?.dataset.workoutSessionAge!=='unavailable'&&document.querySelector('main')?.getAttribute('aria-busy')==='false',{timeout:30000});
                const pending=recovered.workspace.activeWorkout.rows.filter(r=>r.status==='pending').length;
                for(let i=0;i<pending;i++){
                    await page.waitForFunction(()=>!!document.querySelector('[data-row-status="pending"][data-active="1"] form button[aria-label="Complete set"]:not(:disabled)'),{timeout:30000});
                    const id=await page.evaluate(()=>{
                        const row=document.querySelector('[data-row-status="pending"][data-active="1"]'),form=row.querySelector('form');
                        form.requestSubmit();return row.dataset.rowId;
                    });
                    await page.waitForFunction(id=>[...document.querySelectorAll('[data-row-id]')].some(r=>r.dataset.rowId===id&&r.dataset.rowStatus==='performed')&&document.querySelector('main')?.getAttribute('aria-busy')==='false',{timeout:30000},id);
                }
                await page.waitForFunction(()=>document.querySelector('button[aria-label="Finish workout"]:not(:disabled)'),{timeout:30000});
                await page.evaluate(()=>document.querySelector('button[aria-label="Finish workout"]:not(:disabled)').click());
                await visible('[data-workout-completion]');
                const finished=await snapshot();
                assert.equal(finished.raw,raw);assert.equal(finished.fence,saved.fence);assert.equal(finished.workspace.activeWorkout,null);
                const receipt=finished.workspace.coachingReceipts.find(r=>r.workoutId===recovered.workspace.activeWorkout.workoutId&&r.sets.some(s=>s.status==='performed'));
                assert.ok(receipt,'completed migrated workout must produce verified actual scope');
                const exerciseId=receipt.identity.exerciseId,scope=JSON.stringify([exerciseId,receipt.identity.gymId,receipt.identity.equipmentInstanceId,receipt.identity.attachmentId,receipt.unit]);
                assert.equal(receipt.unit,'lb');assert.equal(JSON.parse(raw).goals[exerciseId],45);
                await navigate(page,'Exercises');
                await page.waitForSelector('.wpb-library [data-exercise-id]',{timeout:30000});
                await page.evaluate(id=>[...document.querySelectorAll('.wpb-library [data-exercise-id]')].find(el=>el.dataset.exerciseId===id).click(),exerciseId);
                await page.waitForSelector('[data-library-exercise-detail]',{timeout:30000});
                if(await page.evaluate(()=>[...document.querySelectorAll('button')].some(b=>b.textContent==='Load verified exercise history'&&!b.disabled)))await click('Load verified exercise history');
                await page.waitForFunction(scope=>[...document.querySelectorAll('[data-library-performance-scope] option')].some(o=>o.value===scope),{timeout:30000},scope);
                await page.select('[data-library-performance-scope]',scope);
                await visible('[data-copy-archived-goal]');
                await page.click('[data-copy-archived-goal]');
                await visible('[data-exercise-goal-review]');
                assert.deepEqual(await snapshot(),finished,'copy review leaves migrated history and archive unchanged');
                await click('Cancel goal review');await page.waitForSelector('[data-exercise-goal-review]',{hidden:true});
                assert.deepEqual(await snapshot(),finished,'cancel copy review is read only');
                await page.click('[data-copy-archived-goal]');await visible('[data-exercise-goal-review]');
                await click('Confirm exercise goal');
                await page.waitForFunction(()=>document.querySelector('[data-exercise-goal]')?.dataset.goalLoad==='45'&&document.querySelector('main')?.getAttribute('aria-busy')==='false',{timeout:30000});
                const copied=await snapshot(),event=copied.workspace.profileEvents.at(-1);
                assert.equal(event.type,'exercise_goal');assert.deepEqual(event.value,{scope,targetLoad:45});
                assert.equal(copied.workspace.revision,finished.workspace.revision+1);
                const protectedFields=({revision,profileEvents,...rest})=>rest;
                assert.deepEqual(protectedFields(copied.workspace),protectedFields(finished.workspace));
                assert.equal(copied.raw,raw);assert.equal(copied.fence,saved.fence);assert.equal(await page.$('[data-copy-archived-goal]'),null);
                // The restore URL refusal was independently verified above. Reopen the
                // normal activated application for the distinct goal-persistence check.
                // A successful document load alone does not imply React/authority ready.
                await page.goto(origin+'/startup/index.html',{waitUntil:'load'});
                await visible('[data-rewrite-app-shell]');
                await page.waitForFunction(()=>document.querySelector('[data-rewrite-page]')?.getAttribute('aria-busy')==='false',{timeout:30000});
                assert.deepEqual(await snapshot(),copied,'ordinary cold startup preserves the exact copied-goal workspace');
                await navigate(page,'Exercises');
                await page.waitForSelector('.wpb-library [data-exercise-id]',{timeout:30000});
                await page.evaluate(id=>[...document.querySelectorAll('.wpb-library [data-exercise-id]')].find(el=>el.dataset.exerciseId===id).click(),exerciseId);
                if(await page.evaluate(()=>[...document.querySelectorAll('button')].some(b=>b.textContent==='Load verified exercise history'&&!b.disabled)))await click('Load verified exercise history');
                await page.waitForFunction(scope=>[...document.querySelectorAll('[data-library-performance-scope] option')].some(o=>o.value===scope),{timeout:30000},scope);
                await page.select('[data-library-performance-scope]',scope);
                await page.waitForFunction(()=>document.querySelector('[data-exercise-goal]')?.dataset.goalLoad==='45',{timeout:30000});
                assert.equal(await page.$('[data-copy-archived-goal]'),null);assert.deepEqual(await snapshot(),copied);
                console.log('M3E_MIGRATED_GOAL_COPY',JSON.stringify({scope,load:45,review:true,cancel:true,confirmed:true,existingGoalProtected:true,coldRecovery:true,sourceUnchanged:true}));
                // The full release-only fixture also exercises gyms, but
                // this focused route now proves the new sections offline
                // using the already migrated, completed-workout workspace.
                await navigate(page,'Gyms');
                await visible('[data-gym-dashboard]');
                const gymBefore=await snapshot();
                assert.deepEqual(gymBefore,copied);
                await page.setOfflineMode(true);
                try{
                    assert.equal(await page.evaluate(()=>navigator.onLine),false);
                    const section=async key=>{
                        await page.click('[data-gym-section="'+key+'"]');
                        await page.waitForFunction(key=>document.querySelector('[data-gym-section="'+key+'"]')?.getAttribute('aria-pressed')==='true'&&
                            document.querySelector('[data-gym-panel="'+key+'"]')?.hidden===false,{},key);
                        assert.equal(await page.evaluate(()=>[...document.querySelectorAll('[data-gym-panel]')].filter(el=>!el.hidden&&el.getBoundingClientRect().height>0).length),1);
                    };
                    const geometry=[],original=page.viewport();
                    for(const width of [320,393,840,1280]){
                        await page.setViewport({...original,width});
                        const m=await page.evaluate(()=>{
                            const main=document.querySelector('main'),elements=[...document.querySelectorAll('[data-gym-section]')],buttons=elements.map(e=>e.getBoundingClientRect());
                            const labelsFit=elements.length===4&&elements.every((el,i)=>{
                                const range=document.createRange();range.selectNodeContents(el);
                                const text=[...range.getClientRects()],b=buttons[i];
                                return text.length>0&&el.scrollWidth<=el.clientWidth+1&&text.every(r=>r.left>=b.left-1&&r.right<=b.right+1&&r.top>=b.top-1&&r.bottom<=b.bottom+1);
                            });
                            const select=main.querySelector('[data-gym-select]'),add=main.querySelector('[data-add-gym]'),summary=main.querySelector('[data-gym-selection-summary]');
                            const bounds=main.getBoundingClientRect(),inside=el=>{const r=el?.getBoundingClientRect();return !!r&&r.left>=bounds.left-1&&r.right<=bounds.right+1};
                            return {minHeight:Math.min(...buttons.map(r=>r.height)),minWidth:Math.min(...buttons.map(r=>r.width)),labelsFit,
                                selectionFirst:!!(select.compareDocumentPosition(add)&Node.DOCUMENT_POSITION_FOLLOWING),summaryExact:summary?.dataset.gymSelectionSummary===select.value,
                                controlsContained:[select,add,summary].every(inside),addHeight:add.querySelector('button').getBoundingClientRect().height,
                                metricLabelSpace:!!summary&&summary.querySelectorAll('dt').length===3&&[...summary.querySelectorAll('dt')].every(dt=>{const dd=dt.nextElementSibling;return !!dd&&dt.getBoundingClientRect().width>dd.getBoundingClientRect().width&&dd.scrollWidth<=dd.clientWidth+1&&dt.scrollWidth<=dt.clientWidth+1;}),
                                overflow:main.scrollWidth>main.clientWidth+1||buttons.some(r=>r.right>innerWidth+1||r.left<0)};
                        });
                        assert.ok(m.minHeight>=48&&m.minWidth>=48&&!m.overflow&&m.labelsFit&&m.selectionFirst&&m.summaryExact&&m.controlsContained&&m.metricLabelSpace&&m.addHeight>=47.9,JSON.stringify(m));
                        geometry.push({width,...m});await capture(page,route+'-gym-sections-'+width);
                    }
                    await page.setViewport(original);
                    await page.type('[data-add-gym] input[name="gymName"]','Offline section fixture gym');
                    await click('Add gym');
                    await page.waitForFunction(()=>document.querySelector('[data-gym-select]')?.selectedOptions[0]?.textContent==='Offline section fixture gym');
                    assert.ok(await page.$eval('[data-gym-selection-summary]',el=>el.textContent.includes('Offline section fixture gym')&&[...el.querySelectorAll('dd')].every(d=>d.textContent==='0')));
                    await section('loads');
                    await page.type('[data-add-stock] input[name="stockName"]','Offline verified bar');
                    await page.select('[data-add-stock] select[name="stockKind"]','barbell');
                    await section('machines');await section('details');await section('loads');
                    assert.equal(await page.$eval('[data-add-stock] input[name="stockName"]',el=>el.value),'Offline verified bar');
                    assert.equal(await page.$eval('[data-add-stock] select[name="stockKind"]',el=>el.value),'barbell');
                    await click('Add inventory');await visible('[data-stock-editor]');
                    assert.ok(await page.$eval('[data-stock-editor] summary',el=>el.classList.contains('wpb-ui-disclosure-summary')&&el.getBoundingClientRect().height>=47.9));
                    await section('details');await section('loads');
                    assert.ok(await page.$('[data-gym-unsaved]'));assert.deepEqual(await snapshot(),gymBefore);
                    await page.evaluate(()=>{window.__gymDraftPreparation=document.querySelector('[data-gym-preparation]');window.__gymDraftStock=document.querySelector('[data-stock-editor]');});
                    await click('Review gym changes');await visible('[data-gym-review]');
                    assert.deepEqual(await snapshot(),gymBefore);
                    const reviewGeometry=[];
                    for(const width of [320,393,840,1280]){
                        await page.setViewport({...original,width,height:width>=840?900:852});
                        const m=await page.$eval('[data-gym-review]',async el=>{
                            await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
                            const prep=document.querySelector('[data-gym-preparation]'),bounds=el.getBoundingClientRect(),buttons=[...el.querySelectorAll(':scope > button')];
                            return {focused:prep===window.__gymDraftPreparation&&prep.hidden&&getComputedStyle(prep).display==='none',sameStock:window.__gymDraftStock===prep.querySelector('[data-stock-editor]'),noCompetingAction:prep.querySelector('button')?.getClientRects().length===0,
                                exactSummary:el.textContent.includes('Your equipment update')&&el.textContent.includes('Default gym'),actions:buttons.length,
                                minHeight:Math.min(...buttons.map(b=>b.getBoundingClientRect().height)),
                                contained:buttons.every(b=>{const r=b.getBoundingClientRect();return r.left>=bounds.left-1&&r.right<=bounds.right+1;}),
                                overflow:el.scrollWidth>el.clientWidth+1};
                        });
                        assert.ok(m.focused&&m.sameStock&&m.noCompetingAction&&m.exactSummary&&m.actions===2&&m.minHeight>=47.9&&m.contained&&!m.overflow,JSON.stringify(m));
                        reviewGeometry.push({width,...m});await capture(page,route+'-gym-focused-review-'+width);
                    }
                    await page.setViewport(original);
                    await click('Cancel gym review');await page.waitForSelector('[data-gym-review]',{hidden:true});
                    await page.waitForFunction(()=>!document.querySelector('[data-gym-preparation]')?.hidden);
                    assert.ok(await page.evaluate(()=>{const same=window.__gymDraftPreparation===document.querySelector('[data-gym-preparation]')&&window.__gymDraftStock===document.querySelector('[data-stock-editor]');delete window.__gymDraftPreparation;delete window.__gymDraftStock;return same;}));
                    assert.deepEqual(await snapshot(),gymBefore);assert.ok(await page.$('[data-gym-unsaved]'));
                    console.log('M3E_GYM_FOCUSED_REVIEW',JSON.stringify({actual:true,geometry:reviewGeometry,sameDraft:true,cancel:true,immutable:true}));
                    await click('Review gym changes');await visible('[data-gym-review]');
                    await click('Apply reviewed gym changes');await page.waitForSelector('[data-gym-review]',{hidden:true});
                    await page.waitForFunction(()=>document.querySelector('main')?.getAttribute('aria-busy')==='false');
                    const gymAfter=await snapshot(),added=gymAfter.workspace.gymRegistry.gyms.find(g=>g.label==='Offline section fixture gym');
                    assert.ok(added&&added.stocks.length===1&&added.stocks[0].inventory.kind==='barbell'&&added.stocks[0].inventory.barWeight===45);
                    assert.equal(gymAfter.workspace.revision,gymBefore.workspace.revision+1);
                    assert.deepEqual(gymAfter.workspace.plans,gymBefore.workspace.plans);
                    assert.deepEqual(gymAfter.workspace.finishedWorkouts,gymBefore.workspace.finishedWorkouts);
                    assert.deepEqual(gymAfter.workspace.coachingReceipts,gymBefore.workspace.coachingReceipts);
                    assert.deepEqual(gymAfter.workspace.profileEvents,gymBefore.workspace.profileEvents);
                    assert.equal(gymAfter.raw,gymBefore.raw);assert.equal(gymAfter.fence,gymBefore.fence);
                    assert.ok(gymBefore.workspace.gymRegistry.gyms.every(g=>gymAfter.workspace.gymRegistry.gyms.some(x=>JSON.stringify(x)===JSON.stringify(g))));
                    await page.select('[data-gym-select]',added.id);
                    await section('plates');await page.select('[data-plate-stock]',added.stocks[0].id);
                    await page.type('[data-plate-target]','45');await click('Calculate plates');await visible('[data-plate-result]');
                    assert.ok((await page.$eval('[data-plate-result]',el=>el.innerText)).includes('Exact load available'));
                    assert.ok((await page.$eval('[data-plate-result]',el=>el.innerText)).includes('45 lb'));
                    assert.deepEqual(await snapshot(),gymAfter);
                    console.log('M3E_GYM_SECTIONS_ACCEPTANCE',JSON.stringify({sections:['details','loads','machines','plates'],geometry,oneVisible:true,formDraftRetained:true,cancel:true,reviewedCommit:true,offline:true,plateReadOnly:true,historyUnchanged:true}));
                }finally{await page.setOfflineMode(false);}

                // Read exact incumbent note/setup, stage a new note without
                // writing, discard, then save via the existing note journal.
                await navigate(page,'Exercises');
                await page.waitForSelector('.wpb-library [data-exercise-id]',{timeout:30000});
                await page.evaluate(id=>[...document.querySelectorAll('.wpb-library [data-exercise-id]')].find(el=>el.dataset.exerciseId===id).click(),exerciseId);
                const notesBefore=await snapshot();
                await click('Load exercise notes');await visible('[data-archived-exercise-note]');
                const originalNote=JSON.parse(raw).exNotes[exerciseId];
                assert.ok((await page.$eval('[data-archived-exercise-note]',el=>el.textContent)).includes(originalNote));
                assert.ok((await page.$eval('[data-archived-exercise-note]',el=>el.textContent)).includes('Unmapped original'));
                assert.deepEqual(await snapshot(),notesBefore);
                await click('Copy original pinned note to draft');await visible('[data-archived-note-draft]');
                assert.equal(await page.$eval('[data-library-exercise-notes] [data-note-form="new"] textarea',el=>el.value),originalNote);
                assert.equal(await page.$eval('[data-library-exercise-notes] [data-note-form="new"] input[name="pinned"]',el=>el.checked),true);
                assert.deepEqual(await snapshot(),notesBefore);
                await click('Discard copied note draft');await page.waitForSelector('[data-archived-note-draft]',{hidden:true});
                assert.deepEqual(await snapshot(),notesBefore);
                await click('Copy original pinned note to draft');await visible('[data-archived-note-draft]');
                await click('Save note');await visible('[data-library-saved-note]');
                await page.waitForFunction(()=>document.querySelector('main')?.getAttribute('aria-busy')==='false');
                const notesAfter=await snapshot(),newNote=notesAfter.workspace.trainingNotes.at(-1);
                assert.deepEqual(newNote.scope,{kind:'exercise',exerciseId});assert.equal(newNote.text,originalNote);assert.equal(newNote.pinned,true);
                assert.equal(notesAfter.workspace.revision,notesBefore.workspace.revision+1);
                const protectNotes=({revision,trainingNotes,trainingNoteJournal,...rest})=>rest;
                assert.deepEqual(protectNotes(notesAfter.workspace),protectNotes(notesBefore.workspace));
                assert.equal(notesAfter.raw,notesBefore.raw);assert.equal(notesAfter.fence,notesBefore.fence);
                await page.goto(origin+'/startup/index.html',{waitUntil:'load'});await visible('[data-rewrite-app-shell]');
                await page.waitForFunction(()=>document.querySelector('[data-rewrite-page]')?.getAttribute('aria-busy')==='false',{timeout:30000});
                assert.deepEqual(await snapshot(),notesAfter);
                await navigate(page,'Exercises');await page.waitForSelector('.wpb-library [data-exercise-id]',{timeout:30000});
                await page.evaluate(id=>[...document.querySelectorAll('.wpb-library [data-exercise-id]')].find(el=>el.dataset.exerciseId===id).click(),exerciseId);
                await click('Load exercise notes');await visible('[data-library-saved-note]');
                assert.ok((await page.$eval('[data-library-saved-note]',el=>el.textContent)).includes(originalNote));
                assert.deepEqual(await snapshot(),notesAfter);
                console.log('M3E_ARCHIVED_PINNED_NOTE_COPY',JSON.stringify({exactSource:true,setupReferenceOnly:true,draft:true,discard:true,newPinnedNote:true,coldReplay:true,sourceUnchanged:true,protectedWorkspace:true}));

                await navigate(page,'Data');await click('Review original note inventory');await visible('[data-archived-note-counts]');
                const noteSource=JSON.parse(raw),expectedNoteIds=new Set([...Object.keys(noteSource.exNotes),...Object.keys(noteSource.exSetup)]);
                const noteCounts=await page.$eval('[data-archived-note-counts]',el=>({...el.dataset}));
                assert.equal(Number(noteCounts.countTotal),expectedNoteIds.size);assert.equal(Number(noteCounts.countUnmatched),1);
                assert.equal(Number(noteCounts.countNotes),Object.keys(noteSource.exNotes).length);assert.equal(Number(noteCounts.countSetup),Object.keys(noteSource.exSetup).length);
                await page.select('[data-archived-note-filter]','unmatched');await click('Apply original note filters');
                await page.waitForFunction(()=>document.querySelector('[data-archived-note-total]')?.dataset.archivedNoteTotal==='1'&&document.querySelector('main')?.getAttribute('aria-busy')==='false');
                const retired='[data-archived-note-row="retired-original-exercise"]';
                await page.click(retired+' summary');
                assert.ok((await page.$eval(retired,el=>el.innerText)).includes('Keep this original cue'));
                assert.ok((await page.$eval(retired,el=>el.innerText)).includes('Original retired setup'));
                assert.equal(await page.$eval(retired+' [data-note-link-target]',el=>el.value),'','unmatched notes require explicit target selection');
                assert.equal(await page.evaluate(selector=>[...document.querySelectorAll(selector+' button')].find(b=>b.textContent==='Review reference link')?.disabled,retired),true,'unmatched notes cannot be silently assigned');
                assert.deepEqual(await snapshot(),notesAfter);
                await page.select('[data-archived-note-filter]','matched');
                await page.type('[data-archived-note-query]',exerciseId);await click('Apply original note filters');
                await page.waitForFunction(id=>document.querySelector('[data-archived-note-row="'+id+'"]')&&document.querySelector('main')?.getAttribute('aria-busy')==='false',{},exerciseId);
                await page.evaluate(id=>document.querySelector('[data-archived-note-row="'+id+'"]').open=true,exerciseId);
                await click('Open exact exercise notes');await visible('[data-library-saved-note]');
                assert.deepEqual(await snapshot(),notesAfter);
                console.log('M3E_ARCHIVED_NOTE_INVENTORY',JSON.stringify({exactCounts:true,unmatchedVisible:true,unmatchedAssignmentRefused:true,matchedNavigation:true,sourceUnchanged:true}));
                await visible('[data-copy-original-setup]');await click('Copy original setup to draft');await visible('[data-setup-draft]');
                const originalSetup=Object.entries(noteSource.exSetup[exerciseId]).map(([key,value])=>({key,value}));
                assert.deepEqual(await page.evaluate(()=>Array.from(document.querySelectorAll('[data-setup-field]'),el=>({key:el.querySelectorAll('input')[0].value,value:el.querySelectorAll('input')[1].value}))),originalSetup);
                await click('Review setup cues');await visible('[data-setup-review]');assert.deepEqual(await snapshot(),notesAfter);
                await click('Cancel setup review');await page.waitForSelector('[data-setup-review]',{hidden:true});
                await click('Discard setup draft');assert.deepEqual(await snapshot(),notesAfter);
                await click('Copy original setup to draft');await click('Review setup cues');await visible('[data-setup-review]');
                await click('Confirm setup cues');await page.waitForFunction(()=>document.querySelector('main')?.getAttribute('aria-busy')==='false'&&!document.querySelector('[data-setup-review]'));
                const setupSaved=await snapshot(),setupEvent=setupSaved.workspace.profileEvents.at(-1);
                assert.equal(setupEvent.type,'exercise_setup');assert.deepEqual(setupEvent.value,{exerciseId,fields:originalSetup});
                const protectedSetup=({revision,profileEvents,...rest})=>rest;
                assert.deepEqual(protectedSetup(setupSaved.workspace),protectedSetup(notesAfter.workspace));
                assert.equal(setupSaved.raw,notesAfter.raw);assert.equal(setupSaved.fence,notesAfter.fence);
                await page.goto(origin+'/startup/index.html',{waitUntil:'load'});await visible('[data-rewrite-app-shell]');
                await page.waitForFunction(()=>document.querySelector('[data-rewrite-page]')?.getAttribute('aria-busy')==='false',{timeout:30000});
                assert.deepEqual(await snapshot(),setupSaved);
                await navigate(page,'Exercises');await page.waitForSelector('.wpb-library [data-exercise-id]',{timeout:30000});
                await page.evaluate(id=>[...document.querySelectorAll('.wpb-library [data-exercise-id]')].find(el=>el.dataset.exerciseId===id).click(),exerciseId);
                await visible('[data-saved-exercise-setup]');
                assert.deepEqual(await page.evaluate(()=>Array.from(document.querySelectorAll('[data-saved-exercise-setup] div'),el=>({key:el.querySelector('dt').textContent,value:el.querySelector('dd').textContent}))),originalSetup);
                assert.deepEqual(await snapshot(),setupSaved);
                console.log('M3E_EXERCISE_SETUP_CUES',JSON.stringify({exactOriginalFields:true,review:true,cancel:true,discard:true,confirmed:true,coldReplay:true,protectedWorkspace:true,sourceUnchanged:true}));

                // Explicitly link the retired reference only after a reviewed
                // target choice. Original IDs, notes, equipment and actuals
                // must remain byte-identical.
                await navigate(page,'Data');await click('Review original note inventory');await visible('[data-archived-note-counts]');
                await page.select('[data-archived-note-filter]','unmatched');await click('Apply original note filters');
                await page.waitForFunction(()=>document.querySelector('[data-archived-note-total]')?.dataset.archivedNoteTotal==='1'&&document.querySelector('main')?.getAttribute('aria-busy')==='false');
                await page.click(retired+' summary');await page.select(retired+' [data-note-link-target]',exerciseId);
                await click('Review reference link');await visible('[data-note-link-review]');assert.deepEqual(await snapshot(),setupSaved);
                await click('Cancel reference link');await page.waitForSelector('[data-note-link-review]',{hidden:true});assert.deepEqual(await snapshot(),setupSaved);
                await click('Review reference link');await visible('[data-note-link-review]');await click('Confirm reference link');
                await page.waitForFunction(()=>document.querySelector('main')?.getAttribute('aria-busy')==='false'&&!document.querySelector('[data-note-link-review]'));
                const linkSaved=await snapshot(),linkEvent=linkSaved.workspace.profileEvents.at(-1);
                assert.equal(linkEvent.type,'legacy_note_link');assert.equal(linkEvent.value.sourceExerciseId,'retired-original-exercise');assert.equal(linkEvent.value.targetExerciseId,exerciseId);
                assert.equal(linkSaved.workspace.revision,setupSaved.workspace.revision+1);assert.deepEqual(protectedSetup(linkSaved.workspace),protectedSetup(setupSaved.workspace));
                assert.equal(linkSaved.raw,setupSaved.raw);assert.equal(linkSaved.fence,setupSaved.fence);
                await page.goto(origin+'/startup/index.html',{waitUntil:'load'});await visible('[data-rewrite-app-shell]');
                await page.waitForFunction(()=>document.querySelector('[data-rewrite-page]')?.getAttribute('aria-busy')==='false',{timeout:30000});
                assert.deepEqual(await snapshot(),linkSaved);
                await navigate(page,'Exercises');await page.waitForSelector('.wpb-library [data-exercise-id]',{timeout:30000});
                await page.evaluate(id=>[...document.querySelectorAll('.wpb-library [data-exercise-id]')].find(el=>el.dataset.exerciseId===id).click(),exerciseId);
                await click('Load exercise notes');await visible('[data-linked-original-note="retired-original-exercise"]');
                assert.ok((await page.$eval('[data-linked-original-note="retired-original-exercise"]',el=>el.textContent)).includes('Keep this original cue'));
                assert.deepEqual(await snapshot(),linkSaved);
                await navigate(page,'Data');await click('Review original note inventory');await visible('[data-archived-note-counts]');
                await page.select('[data-archived-note-filter]','unmatched');await click('Apply original note filters');
                await page.waitForFunction(()=>document.querySelector('[data-linked-target]')&&document.querySelector('main')?.getAttribute('aria-busy')==='false');
                await page.click(retired+' summary');await click('Review removal of reference link');await visible('[data-note-link-review]');assert.deepEqual(await snapshot(),linkSaved);
                await click('Confirm reference link');await page.waitForFunction(()=>document.querySelector('main')?.getAttribute('aria-busy')==='false'&&!document.querySelector('[data-note-link-review]'));
                const unlinked=await snapshot(),unlink=unlinked.workspace.profileEvents.at(-1);
                assert.equal(unlink.previousEventId,linkEvent.id);assert.equal(unlink.value.targetExerciseId,null);
                assert.deepEqual(protectedSetup(unlinked.workspace),protectedSetup(linkSaved.workspace));assert.equal(unlinked.raw,linkSaved.raw);
                await navigate(page,'Exercises');await page.waitForSelector('.wpb-library [data-exercise-id]',{timeout:30000});
                await page.evaluate(id=>[...document.querySelectorAll('.wpb-library [data-exercise-id]')].find(el=>el.dataset.exerciseId===id).click(),exerciseId);
                await click('Load exercise notes');await visible('[data-library-saved-note]');assert.equal(await page.$('[data-linked-original-note="retired-original-exercise"]'),null);
                assert.deepEqual(await snapshot(),unlinked);
                console.log('M3E_LEGACY_NOTE_LINK',JSON.stringify({explicitTarget:true,review:true,cancel:true,confirmed:true,exactSource:true,coldReplay:true,removed:true,lineage:true,referenceOnly:true,protectedWorkspace:true}));

                // The original records are actual migrated archive bytes, not
                // fixtures inserted into replacement-engine performance.
                const archiveBefore=await snapshot();
                const verified=archiveBefore.workspace.finishedWorkouts.find(x=>x.workoutId===receipt.workoutId);
                assert.ok(verified);assert.equal(JSON.parse(raw).history.length,4);
                await navigate(page,'History');await visible('[data-training-history]');
                const archiveSelect='[data-archive-program-filter]',exerciseSelect='[data-history-exercise-filter]';
                const settled=()=>page.waitForFunction(()=>document.querySelector('main')?.getAttribute('aria-busy')==='false'&&!!document.querySelector('[data-training-history]'),{timeout:30000});
                await settled();
                const archiveRows=()=>page.evaluate(()=>[...document.querySelectorAll('[data-archived-history-ordinal]')].map(el=>Number(el.dataset.archivedHistoryOrdinal)));
                const verifiedRows=()=>page.evaluate(()=>[...document.querySelectorAll('[data-history-row]')].map(el=>el.dataset.historyRow));
                const chooseArchive=async(id,ordinals)=>{
                    await page.select(archiveSelect,id);
                    await page.waitForFunction((id,ordinals)=>document.querySelector('main')?.getAttribute('aria-busy')==='false'&&document.querySelector('[data-archive-program-filter]')?.value===id&&JSON.stringify([...document.querySelectorAll('[data-archived-history-ordinal]')].map(el=>Number(el.dataset.archivedHistoryOrdinal)))===JSON.stringify(ordinals),{timeout:30000},id,ordinals);
                    assert.deepEqual(await verifiedRows(),verified.rows.map(r=>r.id));
                };
                assert.deepEqual(await archiveRows(),[0,1,2,3]);
                const coverage=()=>page.evaluate(()=>Object.fromEntries([...document.querySelectorAll('[data-archive-coverage-kind]')].map(el=>[el.dataset.archiveCoverageKind,Number(el.dataset.archiveCoverageCount)])));
                const expectedCoverage={savedSource:0,deletedOrUnknownSource:4,ambiguousSource:0,withoutUsableProgramId:1};
                assert.deepEqual(await coverage(),expectedCoverage);
                assert.ok((await page.$eval('[data-archived-history-ordinal="1"]',el=>el.innerText)).includes('Not recorded'));
                assert.deepEqual(await page.$eval(archiveSelect,el=>[...el.options].map(o=>o.value)),['','deleted-program','other-deleted-program']);
                await chooseArchive('other-deleted-program',[3]);
                await chooseArchive('deleted-program',[0,2]);
                assert.deepEqual(await coverage(),expectedCoverage,'source coverage is archive-wide, not current filtered page');
                await page.select(exerciseSelect,exerciseId);await click('Apply history filters');await settled();
                await page.waitForFunction(id=>document.querySelector('[data-history-exercise-filter]')?.value===id&&document.querySelector('[data-history-match-count]')?.dataset.historyMatchCount==='1'&&document.querySelector('main')?.getAttribute('aria-busy')==='false',{timeout:30000},exerciseId);
                assert.equal(await page.$eval(archiveSelect,el=>el.value),'deleted-program');
                await chooseArchive('',[0,1,2,3]);
                assert.equal(await page.$eval(exerciseSelect,el=>el.value),exerciseId);
                await chooseArchive('deleted-program',[0,2]);
                assert.deepEqual(await snapshot(),archiveBefore,'both filter queries and clearing archive are read-only');
                const row=verified.rows.find(r=>r.kind==='working'&&r.status==='performed');
                const reps=row.actual.reps===100?99:row.actual.reps+1;
                await page.evaluate((rowId,reps)=>{
                    const form=[...document.querySelectorAll('[data-history-edit]')].find(el=>el.dataset.historyEdit===rowId);
                    if(!form)throw Error('Missing actual correction editor');
                    for(let el=form.parentElement;el;el=el.parentElement)if(el.tagName==='DETAILS')el.open=true;
                    form.elements.namedItem('reps').value=String(reps);
                    form.requestSubmit();
                },row.id,reps);
                await visible('[data-history-correction-review]');
                assert.deepEqual(await snapshot(),archiveBefore,'review does not write history or archive');
                await click('Cancel correction');await page.waitForSelector('[data-history-correction-review]',{hidden:true});await settled();
                assert.deepEqual(await snapshot(),archiveBefore,'cancel preserves all workspace bytes');
                await page.evaluate(rowId=>[...document.querySelectorAll('[data-history-edit]')].find(el=>el.dataset.historyEdit===rowId).requestSubmit(),row.id);
                await visible('[data-history-correction-review]');await click('Apply reviewed correction');
                await page.waitForSelector('[data-history-correction-review]',{hidden:true});await settled();
                const after=await snapshot(),actual=after.workspace.finishedWorkouts.find(x=>x.workoutId===verified.workoutId);
                assert.equal(after.workspace.revision,archiveBefore.workspace.revision+1);
                assert.equal(actual.rows.find(r=>r.id===row.id).actual.reps,reps);
                assert.deepEqual(actual.issuance,verified.issuance);assert.deepEqual(actual.events.slice(0,-1),verified.events);
                assert.deepEqual(after.workspace.legacyLibraryStage,archiveBefore.workspace.legacyLibraryStage);
                assert.deepEqual(after.workspace.plans,archiveBefore.workspace.plans);
                assert.deepEqual(after.workspace.gymRegistry,archiveBefore.workspace.gymRegistry);
                assert.deepEqual(after.workspace.profileEvents,archiveBefore.workspace.profileEvents);
                assert.equal(after.raw,raw);assert.equal(after.fence,archiveBefore.fence);
                assert.equal(await page.$eval(archiveSelect,el=>el.value),'deleted-program');
                assert.equal(await page.$eval(exerciseSelect,el=>el.value),exerciseId);
                assert.deepEqual(await archiveRows(),[0,2]);
                assert.deepEqual(await verifiedRows(),verified.rows.map(r=>r.id));
                // Open the real completed-workout notes destination and return
                // through its public Back control. Both independent applied
                // queries must be re-read without touching the archive.
                await click('Notes and feedback');await visible('[data-workout-notes]');
                await page.waitForFunction(()=>document.querySelector('main')?.getAttribute('aria-busy')==='false',{timeout:30000});
                await click('Back to history');await visible('[data-training-history]');await settled();
                assert.equal(await page.$eval(archiveSelect,el=>el.value),'deleted-program');
                assert.equal(await page.$eval(exerciseSelect,el=>el.value),exerciseId);
                assert.deepEqual(await archiveRows(),[0,2]);
                assert.deepEqual(await verifiedRows(),verified.rows.map(r=>r.id));
                assert.deepEqual(await snapshot(),after,'notes round-trip retains both queries without writing');
                await navigate(page,'Profile');await navigate(page,'History');await visible('[data-training-history]');await settled();
                assert.equal(await page.$eval(archiveSelect,el=>el.value),'deleted-program');
                assert.equal(await page.$eval(exerciseSelect,el=>el.value),exerciseId);
                assert.deepEqual(await archiveRows(),[0,2]);
                assert.deepEqual(await verifiedRows(),verified.rows.map(r=>r.id));
                assert.deepEqual(await snapshot(),after,'root navigation retains both queries without writing');
                assert.deepEqual(await coverage(),expectedCoverage,'original coverage survives correction and navigation');
                console.log('M3E_ARCHIVE_SOURCE_COVERAGE',JSON.stringify({counts:expectedCoverage,independentFilter:true,correctionRetained:true,readOnly:true}));
                console.log('M3E_HISTORY_ROUTE_CONTINUITY',JSON.stringify({notesReturn:true,rootReturn:true,verifiedFilter:true,archiveFilter:true,readOnly:true}));
                await capture(page,route+'-reference-archive-filter');
                console.log('M3E_ORIGINAL_ARCHIVE_FILTER',JSON.stringify({deletedReferences:true,missingReference:true,originalOrdinals:true,independentFilters:true,reviewCancel:true,correctionRetained:true,immutableArchive:true,readOnlyFilters:true}));
                // Bounded actual offline restoration on this already completed,
                // migrated workout. Unlike a source-only check, exercise the
                // finalized worker, actual older Blob, mounted notes and
                // separate safety-copy approval, then cold replay the result.
                await page.waitForFunction(()=>!!navigator.serviceWorker.controller,{timeout:30000});
                startupNetworkBlocked=true;
                try{
                    await page.setOfflineMode(true);
                    await page.reload({waitUntil:'load',timeout:30000});
                    await visible('[data-rewrite-app-shell]');
                    await page.waitForFunction(()=>document.querySelector('[data-rewrite-page]')?.getAttribute('aria-busy')==='false');
                    assert.equal(await page.evaluate(()=>!navigator.onLine&&!!navigator.serviceWorker.controller),true);
                    assert.deepEqual(await snapshot(),after,'offline cold boot retains exact corrected workout and archive');
                    await navigate(page,'Data');await visible('[data-workspace-backup]');
                    const passphrase='offline migrated replacement fixture passphrase';
                    const setPass=async (title,value)=>page.evaluate(({title,value})=>{
                        const input=[...document.querySelectorAll('[data-workspace-backup] label')].find(l=>l.firstChild?.textContent===title)?.querySelector('input');
                        if(!input)throw Error('Missing backup input '+title);
                        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,value);
                        input.dispatchEvent(new Event('input',{bubbles:true}));
                    },{title,value});
                    await setPass('Backup passphrase (12 or more characters)',passphrase);
                    await click('Prepare encrypted backup');await visible('[data-encrypted-backup-ready] a[download]');
                    const bytes=await page.$eval('[data-encrypted-backup-ready] a[download]',async e=>(await fetch(e.href)).text());
                    await navigate(page,'History');await visible('[data-training-history]');
                    await click('Notes and feedback');await visible('[data-workout-notes]');
                    const texts=['Offline newer session note A','Offline newer session note B'];
                    for(const value of texts){
                        await page.waitForSelector('[data-note-form="new"] textarea:not(:disabled)');
                        await page.type('[data-note-form="new"] textarea',value);
                        await page.$eval('[data-note-form="new"]',form=>form.requestSubmit());
                        await page.waitForFunction(value=>document.querySelector('main')?.getAttribute('aria-busy')==='false'&&[...document.querySelectorAll('[data-saved-note]')].some(e=>e.textContent.includes(value)),{timeout:30000},value);
                    }
                    const newer=await snapshot();
                    assert.equal(newer.workspace.revision,after.workspace.revision+2);
                    assert.equal(newer.workspace.trainingNotes.length,(after.workspace.trainingNotes??[]).length+2);
                    assert.deepEqual(newer.workspace.finishedWorkouts,after.workspace.finishedWorkouts);
                    await navigate(page,'Data');await visible('[data-workspace-backup]');
                    await page.evaluate(bytes=>{
                        const input=document.querySelector('[data-workspace-backup] input[type=file]'),transfer=new DataTransfer();
                        transfer.items.add(new File([bytes],'older-offline-copy.json',{type:'application/json'}));
                        input.files=transfer.files;input.dispatchEvent(new Event('change',{bubbles:true}));
                    },bytes);
                    await page.waitForFunction(()=>document.querySelector('[data-workspace-backup]')?.textContent.includes('Encrypted file loaded locally.'));
                    await setPass('Passphrase for selected file',passphrase);
                    await click('Review restore');await visible('[data-restore-impact]');
                    const impact=await page.$eval('[data-restore-impact]',e=>{
                        const notes=e.querySelector('[data-restore-impact-row="trainingNotes"]'),workouts=e.querySelector('[data-restore-impact-row="finishedWorkouts"]');
                        return {newerNotes:Number(notes.querySelector('[data-restore-impact-current]')?.dataset.restoreImpactCurrent),
                            backupNotes:notes.querySelector('[data-restore-impact-replacement]')?.dataset.restoreImpactReplacement??null,
                            identicalWorkouts:Number(workouts.querySelector('[data-restore-impact-identical]')?.dataset.restoreImpactIdentical),
                            lostWorkouts:workouts.querySelector('[data-restore-impact-current]')?.dataset.restoreImpactCurrent??null};
                    });
                    assert.deepEqual(impact,{newerNotes:2,backupNotes:null,identicalWorkouts:after.workspace.finishedWorkouts.length,lostWorkouts:null});
                    assert.equal(await page.$eval('[data-restore-review]',e=>[...e.querySelectorAll('button')].find(b=>b.textContent==='Replace workspace with reviewed backup').disabled),true);
                    assert.deepEqual(await snapshot(),newer,'offline impact review cannot write');
                    await page.$eval('[data-restore-impact-row="trainingNotes"]',e=>e.scrollIntoView({block:'center',behavior:'instant'}));
                    await capture(page,'offline-migrated-newer-notes-impact');
                    await setPass('Safety-copy passphrase (12 or more characters)',passphrase);
                    await click('Prepare current safety copy');await visible('[data-restore-review] a[download]');
                    assert.ok((await page.$eval('[data-restore-review] a[download]',async e=>(await fetch(e.href)).text())).length>0);
                    await page.click('[data-restore-review] a[download]');
                    await page.waitForSelector('[data-restore-review] input[type=checkbox]:not(:disabled)');
                    await page.click('[data-restore-review] input[type=checkbox]');
                    await click('Replace workspace with reviewed backup');
                    await page.waitForFunction(()=>!document.querySelector('[data-workspace-backup]')&&document.querySelector('[data-rewrite-page]')?.getAttribute('aria-busy')==='false',{timeout:30000});
                    const restored=await snapshot(),expected=structuredClone(after);
                    expected.workspace.revision=newer.workspace.revision+1;delete expected.workspace.operationUndo;
                    assert.deepEqual(restored,expected,'actual offline reviewed restore recovers exact earlier records and unchanged original archive');
                    await page.reload({waitUntil:'load',timeout:30000});await visible('[data-rewrite-app-shell]');
                    await page.waitForFunction(()=>document.querySelector('[data-rewrite-page]')?.getAttribute('aria-busy')==='false');
                    assert.deepEqual(await snapshot(),restored,'cold offline replay retains exact restored workspace');
                    console.log('M3E_OFFLINE_RESTORE_IMPACT',JSON.stringify({actual:true,newerNotes:2,exactWorkouts:true,readOnly:true,safetyCopyRequired:true,chromiumOffline:true,workerControlled:true,actualRestore:true,coldReplay:true,immutableArchive:true}));
                }finally{await page.setOfflineMode(false);startupNetworkBlocked=false;}
            }
        }catch(e){
            const diagnostic=await page.evaluate(()=>({url:location.href,text:document.body.innerText.slice(-8000)})).catch(()=>null);
            console.error('REWRITE_AUTOMATIC_UPGRADE_DIAGNOSTIC',JSON.stringify({...diagnostic,pageErrors:startupPageErrors}));throw e;
        }finally{await context.close();}
    }
    // Independent actual custom shorter-session journey. Keep its
    // own IndexedDB context and explicit physical stock.
    {
        const context=await browser.createBrowserContext(),page=await classicScreens(await context.newPage());
        await page.setViewport({width:393,height:852,deviceScaleFactor:2,isMobile:true,hasTouch:true});
        try{
            await page.goto('http://127.0.0.1:'+server.address().port+'/',{waitUntil:'load'});
            for(const url of ['/app.css','/modules/rewrite-training.css','/modules/workout-machine-switch.css'])await page.addStyleTag({url});
            if(screenshotDir)await page.exposeFunction('captureCustomShort',name=>capture(page,name).then(()=>true));
            const result=await page.evaluate(async()=>{const {runBrowserCustomShortPilot}=await import('/rewrite-engine/browser-custom-short-pilot.mjs');return runBrowserCustomShortPilot();});
            for(const field of ['actual','registeredStock','namedReview','exactOmissions','readOnlyPreview','coldActive','actualHistory','exactReceipts','fullReturn','coldCompleted','immutable'])assert.equal(result[field],true,'custom short '+field);
            assert.equal(result.planned,6);assert.equal(result.retained,2);assert.equal(result.load,25);
            assert.ok(Number.isSafeInteger(result.retainedSeconds)&&result.retainedSeconds<=1200);
            assert.equal(Object.keys(result).length,15);
            if(screenshotDir)for(const name of ['custom-short-review','custom-short-logger','custom-short-history','custom-short-full-return']){
                const png=await readFile(resolve(screenshotDir,name+'.png'));assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a',name+' captured');
            }
            console.log('M3E_MOUNTED_CUSTOM_SHORT_SESSION',JSON.stringify(result));
        }finally{await context.close();}
    }
    // Separate context: preserve the original custom short acceptance
    // and exercise configured review-mode readiness without reusing data.
    {
        const context=await browser.createBrowserContext(),page=await classicScreens(await context.newPage());
        await page.setViewport({width:393,height:852,deviceScaleFactor:2,isMobile:true,hasTouch:true});
        try{
            await page.goto('http://127.0.0.1:'+server.address().port+'/',{waitUntil:'load'});
            for(const url of ['/app.css','/modules/rewrite-training.css','/modules/workout-machine-switch.css'])await page.addStyleTag({url});
            if(screenshotDir)await page.exposeFunction('captureCustomShort',name=>capture(page,name).then(()=>true));
            const markers=new Map();
            page.on('console',message=>{
                const match=/^(M3E_MOUNTED_READINESS_PREFERENCES|M3E_MOUNTED_READINESS_REVOCATION) (.+)$/.exec(message.text());
                if(match){assert.ok(!markers.has(match[1]),'duplicate '+match[1]);markers.set(match[1],JSON.parse(match[2]));}
            });
            const result=await page.evaluate(async()=>{const {runBrowserCustomShortPilot}=await import('/rewrite-engine/browser-custom-short-pilot.mjs');return runBrowserCustomShortPilot({readinessMode:true});});
            assert.deepEqual(markers.get('M3E_MOUNTED_READINESS_PREFERENCES'),{actual:true,publicSettings:true,exactReview:true,readOnly:true,cancel:true,committed:true,recipeUnchanged:true,personalProgramUnchanged:true});
            assert.deepEqual(markers.get('M3E_MOUNTED_READINESS_REVOCATION'),{actual:true,cancelled:true,staleRefused:true,freshUnchecked:true,freshAccepted:true,immutable:true});
            for(const [marker,evidence] of markers)console.log(marker,JSON.stringify(evidence));
            assert.deepEqual(result,{actual:true,readOnly:true,shortAdvice:true,exactSource:true,uncheckedRefused:true,forgedRefused:true,explicitConsent:true,
                recentMilliSets:2000,plannedMilliSets:6000,combinedMilliSets:8000,fullDose:6,heldLoad:25,coldReplay:true,immutable:true});
            if(screenshotDir)for(const name of ['readiness-custom-short-review','readiness-custom-short-logger','readiness-custom-short-history','readiness-custom-readiness-setting','readiness-custom-readiness-review','readiness-custom-short-full-return']){
                const png=await readFile(resolve(screenshotDir,name+'.png'));assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a',name+' captured');
            }
            console.log('M3E_MOUNTED_CUSTOM_READINESS',JSON.stringify(result));
        }finally{await context.close();}
    }
    // Finite personal programmed rest: independent synthetic workspace,
    // actual public review, exact undo/reapply and clocked completed sets.
    {
        const context=await browser.createBrowserContext(),page=await classicScreens(await context.newPage());
        await page.setViewport({width:393,height:852,deviceScaleFactor:2,isMobile:true,hasTouch:true});
        try{
            await page.goto('http://127.0.0.1:'+server.address().port+'/',{waitUntil:'load'});
            for(const url of ['/app.css','/modules/rewrite-training.css','/modules/workout-machine-switch.css'])await page.addStyleTag({url});
            if(screenshotDir)await page.exposeFunction('captureCustomShort',name=>capture(page,name).then(()=>true));
            const result=await page.evaluate(async()=>{const {runBrowserPersonalRestPilot}=await import('/rewrite-engine/browser-personal-rest-pilot.mjs');return runBrowserPersonalRestPilot();});
            assert.deepEqual(result,{actual:true,publicReview:true,cancel:true,commit:true,undo:true,reapply:true,recipe:true,plannedSets:3,
                previousRest:90,nextRest:120,addedSeconds:60,exactTimers:2,progressionUnchanged:true,exactReceipts:true,coldReplay:true,immutable:true});
            if(screenshotDir)for(const name of ['personal-rest-review','personal-rest-timer','personal-rest-history']){
                const png=await readFile(resolve(screenshotDir,name+'.png'));assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a',name+' captured');
            }
            console.log('M3E_MOUNTED_PERSONAL_REST',JSON.stringify(result));
        }finally{await context.close();}
    }
    // Independent finite personal order: actual public review and
    // original mounted logger, six performed rows and two receipts.
    {
        const context=await browser.createBrowserContext(),page=await classicScreens(await context.newPage());
        await page.setViewport({width:393,height:852,deviceScaleFactor:2,isMobile:true,hasTouch:true});
        try{
            await page.goto('http://127.0.0.1:'+server.address().port+'/',{waitUntil:'load'});
            for(const url of ['/app.css','/modules/rewrite-training.css','/modules/workout-machine-switch.css'])await page.addStyleTag({url});
            if(screenshotDir)await page.exposeFunction('captureCustomShort',name=>capture(page,name).then(()=>true));
            const result=await page.evaluate(async()=>{const {runBrowserPersonalOrderPilot}=await import('/rewrite-engine/browser-personal-order-pilot.mjs');return runBrowserPersonalOrderPilot();});
            assert.deepEqual(result,{actual:true,publicReview:true,cancel:true,commit:true,undo:true,reapply:true,recipe:true,sets:6,
                unchangedAudit:true,unchangedOtherWeeks:true,optimize:true,refresh:true,actualOrder:true,receipts:2,coldReplay:true,immutable:true});
            if(screenshotDir)for(const name of ['personal-order-review','personal-order-logger','personal-order-history']){
                const png=await readFile(resolve(screenshotDir,name+'.png'));assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a',name+' captured');
            }
            console.log('M3E_MOUNTED_PERSONAL_ORDER',JSON.stringify(result));
        }finally{await context.close();}
    }
    // Independent composed journey; the separately accepted order and
    // prescription pilots remain unchanged and independently reported.
    {
        const context=await browser.createBrowserContext(),page=await classicScreens(await context.newPage());
        await page.setViewport({width:393,height:852,deviceScaleFactor:2,isMobile:true,hasTouch:true});
        try{
            await page.goto('http://127.0.0.1:'+server.address().port+'/',{waitUntil:'load'});
            for(const url of ['/app.css','/modules/rewrite-training.css','/modules/workout-machine-switch.css'])await page.addStyleTag({url});
            if(screenshotDir)await page.exposeFunction('captureCustomShort',name=>capture(page,name).then(()=>true));
            const result=await page.evaluate(async()=>{const {runBrowserPersonalOrderPilot}=await import('/rewrite-engine/browser-personal-order-pilot.mjs');return runBrowserPersonalOrderPilot({combined:true});});
            assert.deepEqual(result,{actual:true,workouts:2,sets:12,receipts:4,priorReferences:2,exactCatalog:true,methodRetained:true,
                exactTargets:true,firstOrder:true,secondOrder:true,publicReview:true,staleRefused:true,optimize:true,refresh:true,
                exactTimer:true,history:true,coldReplay:true,immutable:true});
            if(screenshotDir)for(const name of ['combined-personal-order-review','combined-personal-order-logger','combined-personal-order-history',
                'combined-prescription-review','combined-prescription-start','combined-prescription-logger','combined-prescription-history']){
                const png=await readFile(resolve(screenshotDir,name+'.png'));assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a',name+' captured');
            }
            console.log('M3E_MOUNTED_PERSONAL_ORDER_THEN_PRESCRIPTION',JSON.stringify(result));
        }finally{await context.close();}
    }
    // Separate same-week prescription-then-order journey, never replace
    // the original order or cross-week composed acceptance contexts.
    {
        const context=await browser.createBrowserContext(),page=await classicScreens(await context.newPage());
        await page.setViewport({width:393,height:852,deviceScaleFactor:2,isMobile:true,hasTouch:true});
        try{
            await page.goto('http://127.0.0.1:'+server.address().port+'/',{waitUntil:'load'});
            for(const url of ['/app.css','/modules/rewrite-training.css','/modules/workout-machine-switch.css'])await page.addStyleTag({url});
            if(screenshotDir)await page.exposeFunction('captureCustomShort',name=>capture(page,name).then(()=>true));
            const result=await page.evaluate(async()=>{const {runBrowserPersonalOrderPilot}=await import('/rewrite-engine/browser-personal-order-pilot.mjs');return runBrowserPersonalOrderPilot({combined:true,sameWeek:true});});
            assert.deepEqual(result,{actual:true,workouts:2,sets:12,receipts:4,priorReferences:2,exactCatalog:true,methodRetained:true,
                exactTargets:true,firstOrder:true,secondOrder:true,publicReview:true,staleRefused:true,optimize:true,refresh:true,
                exactTimer:true,history:true,coldReplay:true,immutable:true,exactAuthoredRow:true,orderCancelled:true,orderUndo:true,orderReapply:true});
            if(screenshotDir)for(const name of ['same-week-personal-order-review','same-week-personal-order-logger','same-week-personal-order-history',
                'same-week-prescription-review','same-week-order-review','same-week-prescription-start','same-week-prescription-logger','same-week-prescription-history']){
                const png=await readFile(resolve(screenshotDir,name+'.png'));assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a',name+' captured');
            }
            console.log('M3E_MOUNTED_PERSONAL_PRESCRIPTION_THEN_ORDER',JSON.stringify(result));
        }finally{await context.close();}
    }
    // Actual finite personal prescription: existing registered stock,
    // exact public review and engine-managed progression from real history.
    {
        const context=await browser.createBrowserContext(),page=await classicScreens(await context.newPage());
        await page.setViewport({width:393,height:852,deviceScaleFactor:2,isMobile:true,hasTouch:true});
        try{
            await page.goto('http://127.0.0.1:'+server.address().port+'/',{waitUntil:'load'});
            for(const url of ['/app.css','/modules/rewrite-training.css','/modules/workout-machine-switch.css'])await page.addStyleTag({url});
            if(screenshotDir)await page.exposeFunction('captureCustomShort',name=>capture(page,name).then(()=>true));
            const result=await page.evaluate(async()=>{const {runBrowserPersonalPrescriptionPilot}=await import('/rewrite-engine/browser-personal-prescription-pilot.mjs');return runBrowserPersonalPrescriptionPilot();});
            assert.deepEqual(result,{actual:true,publicReview:true,cancel:true,staleRefused:true,commit:true,undo:true,reapply:true,recipe:true,sets:3,
                unchangedAudit:true,optimize:true,refresh:true,progressionReference:true,exactTargets:true,exactReceipts:true,coldReplay:true,immutable:true});
            if(screenshotDir)for(const name of ['personal-prescription-review','personal-prescription-start','personal-prescription-logger','personal-prescription-history']){
                const png=await readFile(resolve(screenshotDir,name+'.png'));assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a',name+' captured');
            }
            console.log('M3E_MOUNTED_PERSONAL_PRESCRIPTION',JSON.stringify(result));
        }finally{await context.close();}
    }
    // Independent real IndexedDB runtime and plan transaction journey.
    {
        const context=await browser.createBrowserContext(),page=await classicScreens(await context.newPage());
        await page.setViewport({width:393,height:852,deviceScaleFactor:2,isMobile:true,hasTouch:true});
        await page.goto('http://127.0.0.1:'+server.address().port+'/',{waitUntil:'load'});
        let manualReentry=null,feedbackPath=null,amplifierRevocation=null,manualPartials=null,mountedPartials=null,stoppedPartials=null;
        const averageMarkers=new Map();
        let lastWorkspaceProgress=Date.now(),lastWorkspaceMarker='workspace-pilot-start';
        page.on('console',message=>{
            const checkpoint=/^(M3E_[A-Z0-9_]+)(?: |$)/.exec(message.text());
            if(checkpoint){
                lastWorkspaceProgress=Date.now();lastWorkspaceMarker=checkpoint[1];
                if(['M3E_FULL_WORKSPACE_STEP','M3E_FULL_WORKSPACE_ASSERTIONS'].includes(checkpoint[1]))lastWorkspaceMarker=message.text();
                console.log('M3E_WORKSPACE_PROGRESS',lastWorkspaceMarker);
            }
            if(/^M3E_(MOUNTED_EFFORT_CLOCK_RECOVERY|LIVE_SET_ADDITION|MANUAL_AMPLIFIER_ACCEPTANCE|MANUAL_AMPLIFIER_MOUNTED_REENTRY|MANUAL_AMPLIFIER_FEEDBACK_PATH|MANUAL_AMPLIFIER_CONSENT_REVOCATION|MANUAL_LENGTHENED_PARTIALS|MANUAL_PARTIALS_MOUNTED_HISTORY|MANUAL_PARTIALS_STOP) /.test(message.text()))console.log(message.text());
            if(message.text().startsWith('M3E_FULL_WORKSPACE_STEP '))console.log(message.text());
            const marker=/^(M3E_ATOMIC_LEVEL|M3E_AVERAGE_DRAFT_MOUNTED) (.+)$/.exec(message.text());
            if(marker){averageMarkers.set(marker[1],JSON.parse(marker[2]));console.log(message.text());}
            if(message.text().startsWith('M3E_MANUAL_PARTIALS_STOP '))stoppedPartials=JSON.parse(message.text().slice('M3E_MANUAL_PARTIALS_STOP '.length));
            if(message.text().startsWith('M3E_MANUAL_PARTIALS_MOUNTED_HISTORY '))mountedPartials=JSON.parse(message.text().slice('M3E_MANUAL_PARTIALS_MOUNTED_HISTORY '.length));
            if(message.text().startsWith('M3E_MANUAL_LENGTHENED_PARTIALS '))manualPartials=JSON.parse(message.text().slice('M3E_MANUAL_LENGTHENED_PARTIALS '.length));
            if(message.text().startsWith('M3E_MANUAL_AMPLIFIER_CONSENT_REVOCATION '))amplifierRevocation=JSON.parse(message.text().slice('M3E_MANUAL_AMPLIFIER_CONSENT_REVOCATION '.length));
            if(message.text().startsWith('M3E_MANUAL_AMPLIFIER_FEEDBACK_PATH '))feedbackPath=JSON.parse(message.text().slice('M3E_MANUAL_AMPLIFIER_FEEDBACK_PATH '.length));
            if(message.text().startsWith('M3E_MANUAL_AMPLIFIER_MOUNTED_REENTRY '))manualReentry=JSON.parse(message.text().slice('M3E_MANUAL_AMPLIFIER_MOUNTED_REENTRY '.length));
        });
        if(screenshotDir)await page.exposeFunction('captureManualAmplifier',name=>capture(page,name).then(()=>true));
        // Do not hold one CDP Runtime.callFunctionOn request open for the
        // entire large mounted suite. The browser still runs the same pilot
        // and every assertion; only transport and progress diagnostics change.
        const workspaceStarted=Date.now(),quietLimit=600000,overallLimit=2400000;
        lastWorkspaceProgress=workspaceStarted;
        await page.evaluate(()=>{
            const state=globalThis.__m3eFullWorkspacePilot={status:'running'};
            void import('/rewrite-engine/browser-workspace-pilot.mjs')
                .then(m=>m.runBrowserWorkspacePilot())
                .then(value=>{state.value=value;state.status='complete';},
                    error=>{state.error=String(error?.stack??error);state.status='failed';});
        });
        let result;
        for(;;){
            let status;
            try{status=await page.evaluate(()=>globalThis.__m3eFullWorkspacePilot?.status);}
            catch(error){throw Error('FULL_WORKSPACE_PROTOCOL_FAILURE after '+lastWorkspaceMarker,{cause:error});}
            if(status==='complete'){
                result=await page.evaluate(()=>globalThis.__m3eFullWorkspacePilot.value);
                break;
            }
            if(status==='failed')throw Error(await page.evaluate(()=>globalThis.__m3eFullWorkspacePilot.error));
            if(status!=='running')throw Error('FULL_WORKSPACE_RESULT_LOST after '+lastWorkspaceMarker);
            if(Date.now()-lastWorkspaceProgress>quietLimit)throw Error('FULL_WORKSPACE_NO_PROGRESS after '+lastWorkspaceMarker);
            if(Date.now()-workspaceStarted>overallLimit)throw Error('FULL_WORKSPACE_OVERALL_LIMIT after '+lastWorkspaceMarker);
            await new Promise(resolve=>setTimeout(resolve,1000));
        }
        console.log('M3E_FULL_WORKSPACE_TRANSPORT_COMPLETE',JSON.stringify({elapsedMs:Date.now()-workspaceStarted,lastMarker:lastWorkspaceMarker}));
        assert.deepEqual(stoppedPartials,{actual:true,directControl:true,accessible:true,skippedReceipt:true,noInventedActual:true,stopHistory:true,coldReplay:true,immutable:true});
        assert.deepEqual(mountedPartials,{actual:true,styledReview:true,cancelRevoked:true,freshApproval:true,loggerGuidance:true,baseUndoBlocked:true,actualStage:true,exactHistory:true,historyProtocol:true,coldReplay:true,immutable:true});
        assert.deepEqual(manualPartials,{actual:true,toolbar:true,explicitReview:true,cancel:true,exactFinalLoad:40,stageCount:1,repRange:[4,6],restBeforeSeconds:0,exactRange:true,coldReplay:true,actualReceipt:true,straightSets:3,immutablePrescription:true});
        assert.deepEqual(amplifierRevocation,{actual:true,heldDialogCancel:true,straightOnlyDialogCancel:true,reentryDialogCancel:true,unmountRevoked:true,staleApprovalRefused:true,freshReviewAccepted:true,immutable:true});
        assert.deepEqual(feedbackPath,{actual:true,exactDeadline:true,lateRefused:true,heldRowsLocked:true,straightOnlyAtThreeRIR:true,
            completionShortcut:true,historyShortcut:true,firstMissingFocused:true,partialReport:true,unsavedNotePreserved:true,
            unchangedSaveDisabled:true,exactHistoryStatus:true,styledReviews:true});
        assert.deepEqual(manualReentry,{actual:true,workouts:6,heldExposures:2,adverseOrigin:true,unmarkedVisits:2,actualToolbar:true,
            holdCancel:true,holdConsent:true,toleranceForms:true,reentryDisclosure:true,reentryCancel:true,reentryConsent:true,
            performedStages:3,exactLineage:true,coldReplay:true,immutable:true});
        assert.deepEqual(averageMarkers.get('M3E_AVERAGE_DRAFT_MOUNTED'),{actual:true,typedSource:true,readOnlyReview:true,atomic:true,entryDefaults:true,prescribedRepsUnchanged:true,historyUnchanged:true,undo:true});
        const backupVerification=result.M3E_BACKUP_FILE_VERIFICATION;
        for(const key of ['actualBlob','wrongPasswordRefused','correctPasswordVerified','tamperRefused','passwordInvalidation','fileInvalidation','noRestoreApproval','immutable'])assert.equal(backupVerification?.[key],true,'backup file verification '+key);
        console.log('M3E_BACKUP_FILE_VERIFICATION',JSON.stringify(backupVerification));
        const restoreImpact=result.M3E_RESTORE_REPLACEMENT_COVERAGE;
        for(const key of ['actualBlob','exactCollections','identicalPlans','noInventedDifferences','safetyCopyRequired','cancel','immutable'])assert.equal(restoreImpact?.[key],true,'restore impact '+key);
        console.log('M3E_RESTORE_REPLACEMENT_COVERAGE',JSON.stringify(restoreImpact));
        const revokedConsent=result.M3E_RESTORE_CONSENT_REVOCATION;
        for(const key of ['exactReview','sessionCancelled','oldApprovalRefused','validSafetyBytes','freshReviewPossible','immutable','passphraseEditRevoked','fileEditRevoked','unmountRevoked'])assert.equal(revokedConsent?.[key],true,'restore consent revocation '+key);
        console.log('M3E_RESTORE_CONSENT_REVOCATION',JSON.stringify(revokedConsent));
        assert.equal(result.finishedWorkouts,1);assert.equal(result.receipts,2);assert.equal(result.mixedEquipment,true);
        assert.equal(result.clockedWorkoutJourney,true);assert.equal(result.clockedPreview,true);assert.equal(result.restAlertRecovery,true);
        const interior=result.M3E_INTERIOR_DELOAD_REMOVAL;
        for(const field of ['actual','exactMapping','unchangedPrescriptions','canonicalRecipe','review','cancel','commit','undo','historyUnchanged','coldReplay','sectionNavigation'])assert.equal(interior?.[field],true,field);
        assert.equal(interior.removedWeeks,1);assert.equal(interior.retainedWeeks,5);
        assert.deepEqual(interior.reconstructionOperations,['optimize','refresh']);
        console.log('M3E_INTERIOR_DELOAD_REMOVAL',JSON.stringify(interior));
        assert.equal(result.legacyUnchanged,true);
        for(const marker of ['M3E_EXACT_STOCK_STEPPERS','M3E_DURABLE_WORKOUT_DURATION','M3E_SCOPED_BLOCK_COMPARISON','M3E_PENDING_TARGET_EDIT']){
            assert.ok(result[marker]?.sourceUnchanged===true||marker==='M3E_DURABLE_WORKOUT_DURATION'&&result[marker]?.rowsUnchanged===true,marker);
            console.log(marker,JSON.stringify(result[marker]));
        }
        assert.equal(result.M3E_BUILDER_STRICT_SCHEDULE?.earlyIssueRefused,true);assert.equal(result.M3E_BUILDER_STRICT_SCHEDULE?.draftRetention,true);
        assert.deepEqual(result.M3E_BUILDER_STRICT_SCHEDULE?.dates,['2026-12-02','2026-12-04','2026-12-06','2026-12-09','2026-12-11','2026-12-13']);
        console.log('M3E_BUILDER_STRICT_SCHEDULE',JSON.stringify(result.M3E_BUILDER_STRICT_SCHEDULE));
        const timedCalendar=result.M3E_BUILDER_STRICT_SCHEDULE?.timedCalendarExport;
        for(const key of ['actualBlob','explicitTime','floatingLocal','exactDuration','optionalAlert','stableIdentity','privacy','alertInvalidation','timeInvalidation','allDayReturn','readOnly'])assert.equal(timedCalendar?.[key],true,'timed calendar '+key);
        console.log('M3E_TIMED_CALENDAR_EXPORT_ACCEPTANCE',JSON.stringify(timedCalendar));
        assert.equal(result.M3E_MANUAL_PROGRAM_ORDER?.undo,true);assert.equal(result.M3E_MANUAL_PROGRAM_ORDER?.unchangedDose,true);
        console.log('M3E_MANUAL_PROGRAM_ORDER',JSON.stringify(result.M3E_MANUAL_PROGRAM_ORDER));
        assert.equal(result.M3E_MANUAL_PROGRAM_REST?.undo,true);assert.equal(result.M3E_MANUAL_PROGRAM_REST?.unchangedDose,true);
        console.log('M3E_MANUAL_PROGRAM_REST',JSON.stringify(result.M3E_MANUAL_PROGRAM_REST));
        assert.equal(result.M3E_MANUAL_PROGRAM_PRESCRIPTION?.undo,true);assert.equal(result.M3E_MANUAL_PROGRAM_PRESCRIPTION?.progressionUnchanged,true);
        console.log('M3E_MANUAL_PROGRAM_PRESCRIPTION',JSON.stringify(result.M3E_MANUAL_PROGRAM_PRESCRIPTION));
        assert.equal(result.M3E_PROGRAM_PROGRESSION_METHOD?.undo,true);assert.equal(result.M3E_PROGRAM_PROGRESSION_METHOD?.unchangedDose,true);
        console.log('M3E_PROGRAM_PROGRESSION_METHOD',JSON.stringify(result.M3E_PROGRAM_PROGRESSION_METHOD));
        assert.equal(result.M3E_SCOPED_RECONSTRUCTION?.sourceUnchanged,true);assert.equal(result.M3E_SCOPED_RECONSTRUCTION?.invalidRefused,true);
        console.log('M3E_SCOPED_RECONSTRUCTION',JSON.stringify(result.M3E_SCOPED_RECONSTRUCTION));
        assert.equal(result.M3E_SCOPED_RECONSTRUCTION?.programSectionNavigation?.focus,true);assert.equal(result.M3E_SCOPED_RECONSTRUCTION?.programSectionNavigation?.readOnly,true);
        console.log('M3E_PROGRAM_SECTION_NAVIGATION',JSON.stringify(result.M3E_SCOPED_RECONSTRUCTION.programSectionNavigation));
        assert.equal(result.M3E_WORKOUT_REVIEW_PERMISSIONS?.undo,true);assert.equal(result.M3E_WORKOUT_REVIEW_PERMISSIONS?.recipeUnchanged,true);assert.equal(result.M3E_WORKOUT_REVIEW_PERMISSIONS?.eligibleIssuance,true);
        console.log('M3E_WORKOUT_REVIEW_PERMISSIONS',JSON.stringify(result.M3E_WORKOUT_REVIEW_PERMISSIONS));
        assert.equal(result.M3E_LIVE_EXERCISE_ADDITION?.receipt,true);assert.equal(result.M3E_LIVE_EXERCISE_ADDITION?.coldRecovery,true);assert.equal(result.M3E_LIVE_EXERCISE_ADDITION?.planUnchanged,true);
        console.log('M3E_LIVE_EXERCISE_ADDITION',JSON.stringify(result.M3E_LIVE_EXERCISE_ADDITION));
        assert.equal(result.M3E_MANUAL_WARMUP_EDIT?.coldRecovery,true);assert.equal(result.M3E_MANUAL_WARMUP_EDIT?.workingRowsUnchanged,true);
        console.log('M3E_MANUAL_WARMUP_EDIT',JSON.stringify(result.M3E_MANUAL_WARMUP_EDIT));
        assert.equal(result.M3E_PROFILE_OBSERVATION_CHART?.exactProjection,true);assert.equal(result.M3E_PROFILE_OBSERVATION_CHART?.readOnly,true);
        console.log('M3E_PROFILE_OBSERVATION_CHART',JSON.stringify(result.M3E_PROFILE_OBSERVATION_CHART));
        assert.equal(result.M3E_INLINE_PLATE_STRIP?.readOnly,true);assert.equal(result.M3E_INLINE_PLATE_STRIP?.lower,95);assert.equal(result.M3E_INLINE_PLATE_STRIP?.upper,105);
        console.log('M3E_INLINE_PLATE_STRIP',JSON.stringify(result.M3E_INLINE_PLATE_STRIP));
        assert.equal(result.M3E_PHYSICAL_PLATE_WORKOUT?.typedDraft,true);assert.equal(result.M3E_PHYSICAL_PLATE_WORKOUT?.calculator,true);assert.equal(result.M3E_PHYSICAL_PLATE_WORKOUT?.readOnly,true);
        console.log('M3E_PHYSICAL_PLATE_WORKOUT',JSON.stringify(result.M3E_PHYSICAL_PLATE_WORKOUT));
        assert.equal(result.M3E_WORKOUT_WAKE_LOCK?.visibleReacquire,true);assert.equal(result.M3E_WORKOUT_WAKE_LOCK?.unmount,true);assert.equal(result.M3E_WORKOUT_WAKE_LOCK?.originalStorageUnchanged,true);assert.equal(result.M3E_WORKOUT_WAKE_LOCK?.readOnly,true);
        console.log('M3E_WORKOUT_WAKE_LOCK',JSON.stringify(result.M3E_WORKOUT_WAKE_LOCK));
        console.log('REWRITE_BROWSER_WORKSPACE',JSON.stringify(result));
        await context.close();
    }
    // Full Auto Coach recovery and productive return through the same
    // browser controller, isolated from the earlier workout workspace.
    {
        const context=await browser.createBrowserContext(),page=await classicScreens(await context.newPage());
        await page.setViewport({width:393,height:852,deviceScaleFactor:2,isMobile:true,hasTouch:true});
        await page.goto('http://127.0.0.1:'+server.address().port+'/',{waitUntil:'load'});
        let coachDesignStylesReady=false;
        await page.exposeFunction('prepareVerifiedOverviewStyles',async()=>{
            if(!coachDesignStylesReady){
                for(const url of ['/app.css','/modules/rewrite-training.css','/modules/workout-machine-switch.css'])await page.addStyleTag({url});
                coachDesignStylesReady=true;
            }
            return true;
        });
        await page.exposeFunction('setCoachDesignViewport',width=>page.setViewport({width,height:width>=840?900:852,deviceScaleFactor:2,isMobile:true,hasTouch:true}).then(()=>true));
        await page.exposeFunction('setDefinitiveCompactViewport',(width,height)=>page.setViewport({width,height,deviceScaleFactor:2,isMobile:true,hasTouch:true}).then(()=>true));
        if(screenshotDir)await page.exposeFunction('captureVerifiedOverview',name=>capture(page,name).then(()=>true));
        // Retain the original PNG bytes from this isolated Auto Coach fixture
        // alongside the screenshots, so both export modes can be inspected.
        if(screenshotDir)await page.exposeFunction('captureRecapFixture',async(kind,full,summary)=>{
            assert.ok(kind==='workout'||kind==='weekly');
            for(const [mode,url] of [['detailed',full],['summary',summary]]){
                const prefix='data:image/png;base64,';
                assert.ok(url.startsWith(prefix));
                await writeFile(resolve(screenshotDir,kind+'-recap-'+mode+'.png'),Buffer.from(url.slice(prefix.length),'base64'));
            }
        });
        const featureMarkers=new Map();
        page.on('console',message=>{
            const line=message.text(),match=/^(M3E_WORKOUT_RECAP_IMAGE|M3E_WEEKLY_RECAP_IMAGE|M3E_EXERCISE_FORM_REFERENCE|M3E_WORKOUT_RECAP_PRIVACY|M3E_WEEKLY_RECAP_PRIVACY_SHARE|M3E_LINEUP_PAIR_CONTEXT|M3E_PAIR_CONVERSION_MOUNTED|M3E_EXPLICIT_PARTNER_MOUNTED|M3E_PAIR_MODE_GEOMETRY|M3E_GENERAL_PAIR_UNDO_MOUNTED|M3E_ISSUED_PAIR_MOUNTED_UNDO|M3E_UNEQUAL_PAIR_MOUNTED|M3E_CUSTOM_PREPARATION_TIME|M3E_DEFINITIVE_EIGHT_SET_FIT|M3E_COMPACT_NOTES_SAVE|M3E_MOUNTED_TUNING_REST_UNDO) (.+)$/.exec(line);
            if(match){featureMarkers.set(match[1],JSON.parse(match[2]));console.log(line);}
        });
        const result=await page.evaluate(async()=>{const {runBrowserAutoCoachPilot}=await import('/rewrite-engine/browser-workspace-pilot.mjs');return runBrowserAutoCoachPilot();});
        for(const [marker,fields] of Object.entries({M3E_WORKOUT_RECAP_IMAGE:['actual','exactRows','png','discard','readOnly'],
            M3E_WEEKLY_RECAP_IMAGE:['actual','exactTotals','png','discard','readOnly'],M3E_WORKOUT_RECAP_PRIVACY:['actual','exactSummary','hiddenDetails','actualPng','staleImageInvalidated','defaultRetained','immutable'],M3E_WEEKLY_RECAP_PRIVACY_SHARE:['actual','exactSummary','actualPng','staleImageInvalidated','explicitOnly','exactShareBytes','singleFlight','cancel','failureFallback','unsupportedFallback','defaultRetained','immutable','simulatedShare'],M3E_EXERCISE_FORM_REFERENCE:['actual','exactCatalog','explicitExternal','readOnly']})){
            for(const field of fields)assert.equal(featureMarkers.get(marker)?.[field],true,marker+' '+field);
        }
        assert.deepEqual(featureMarkers.get('M3E_LINEUP_PAIR_CONTEXT'),{sequential:true,alternating:true,scoped:true,touch:true,cancel:true,immutable:true});
        assert.deepEqual(featureMarkers.get('M3E_PAIR_CONVERSION_MOUNTED'),{actual:true,scoped:true,readOnly:true,cancel:true,atomic:true,reverse:true,exactSchedule:true,immutable:true});
        assert.deepEqual(featureMarkers.get('M3E_PAIR_MODE_GEOMETRY'),{actual:true,choices:2,touch:true,contained:true,noDefault:true});
        assert.deepEqual(featureMarkers.get('M3E_GENERAL_PAIR_UNDO_MOUNTED'),{actual:true,review:true,cancel:true,atomic:true,exactGroups:true,exactRows:true,timer:true,issuance:true,history:true,reapply:true});
        assert.deepEqual(featureMarkers.get('M3E_ISSUED_PAIR_MOUNTED_UNDO'),{actual:true,summary:true,preview:true,cancel:true,localOnly:true,exactRows:true,issuedRetained:true,coldReopen:true,exactUndo:true,orderEnforced:true,history:true});
        assert.deepEqual(featureMarkers.get('M3E_UNEQUAL_PAIR_MOUNTED'),{actual:true,review:true,explicitMode:true,exactOrder:true,tailRest:true,coldActive:true,receipts:true,coldCompleted:true,history:true});
        assert.deepEqual(featureMarkers.get('M3E_CUSTOM_PREPARATION_TIME'),{actual:true,engineBounds:true,exactDuration:true,readOnly:true,cancelRetains:true,reopen:true});
        assert.deepEqual(featureMarkers.get('M3E_COMPACT_NOTES_SAVE'),{actual:true,pinned:true,exactScope:true,activeUnchanged:true,timerUnchanged:true,historyUnchanged:true,returned:true});
        assert.deepEqual(featureMarkers.get('M3E_MOUNTED_TUNING_REST_UNDO'),{actual:true,keepReadOnly:true,rest:true,target:true,exactRows:true,exactDeadline:true,history:true});
        const eight=featureMarkers.get('M3E_DEFINITIVE_EIGHT_SET_FIT');
        for(const field of ['actual','keyboardHeightRetained','readOnly','receiptDose'])assert.equal(eight?.[field],true,field);
        assert.deepEqual([eight.geometry.width,eight.geometry.height,eight.geometry.rows],[360,640,8]);
        assert.ok(eight.geometry.heights.every(h=>h>=51&&h<=54)&&eight.geometry.contained&&eight.geometry.nonoverlap&&eight.geometry.touch&&eight.geometry.rest&&eight.geometry.footerInFlow);

        assert.deepEqual(featureMarkers.get('M3E_EXPLICIT_PARTNER_MOUNTED'),{actual:true,scoped:true,nonadjacent:true,readOnly:true,atomic:true,exactOrder:true,undo:true,immutable:true});
        assert.deepEqual(result.weeklySets,[8,8,4,8]);assert.equal(result.finishedWorkouts,4);
        assert.equal(result.legacyUnchanged,true);assert.equal(result.M3E_ARCHIVED_CYCLE_COMPARISON?.writes,0);
        console.log('M3E_ARCHIVED_CYCLE_COMPARISON',JSON.stringify(result.M3E_ARCHIVED_CYCLE_COMPARISON));
        assert.equal(result.M3E_HISTORY_CALENDAR?.exerciseFilter?.calendarRetained,true);assert.equal(result.M3E_HISTORY_CALENDAR?.exerciseFilter?.readOnly,true);
        console.log('M3E_HISTORY_EXERCISE_FILTER',JSON.stringify(result.M3E_HISTORY_CALENDAR.exerciseFilter));
        assert.equal(result.M3E_FUTURE_EXERCISE_ELIGIBILITY?.sourceUnchanged,true);assert.equal(result.M3E_FUTURE_EXERCISE_ELIGIBILITY?.discard,true);
        console.log('M3E_FUTURE_EXERCISE_ELIGIBILITY',JSON.stringify(result.M3E_FUTURE_EXERCISE_ELIGIBILITY));
        const coachNavigation=result.M3E_COACH_SECTION_NAVIGATION;
        for(const field of ['actionFirst','focus','return','editorRetained','draftRetained','immutable'])assert.equal(coachNavigation?.[field],true,'Coach '+field);
        assert.deepEqual(coachNavigation.geometry.map(g=>g.width),[320,393,840,1280]);
        assert.ok(coachNavigation.geometry.every(g=>g.contained&&g.touch&&g.textFit&&!g.overflow&&g.heading==='Coach'));
        console.log('M3E_COACH_SECTION_NAVIGATION',JSON.stringify(coachNavigation));
        assert.equal(result.M3E_LIBRARY_PLANNED_DOSE?.sourceUnchanged,true);assert.equal(result.M3E_LIBRARY_PLANNED_DOSE?.navigation,true);
        assert.equal(result.M3E_LIBRARY_PLANNED_DOSE?.recency?.exactReplay,true);assert.equal(result.M3E_LIBRARY_PLANNED_DOSE?.recency?.retained,true);
        console.log('M3E_LIBRARY_RECENCY_ACCEPTANCE',JSON.stringify(result.M3E_LIBRARY_PLANNED_DOSE.recency));
        const exactPerformance=result.M3E_LIBRARY_PLANNED_DOSE.performanceSourceWorkout;
        for(const field of ['actual','exactWorkout','allRows','exactEquipment','scopeRestored','recordsPreserved','readOnly','exactSetHighlights','directScopeHistory','currentEquipmentLabels'])assert.equal(exactPerformance?.[field],true,field);
        console.log('M3E_PERFORMANCE_EXACT_HISTORY',JSON.stringify(exactPerformance));
        const recordSource=result.M3E_LIBRARY_PLANNED_DOSE.performanceRecordSource;
        for(const field of ['actual','bestSource','allRows','scopeRestored','readOnly'])assert.equal(recordSource?.[field],true,field);
        assert.ok(recordSource.exactRecordCount>0);assert.equal(recordSource.improvementSource,recordSource.exactImprovementCount>0);
        console.log('M3E_PERFORMANCE_RECORD_SOURCE',JSON.stringify(recordSource));
        const completionHistory=result.M3E_LIBRARY_PLANNED_DOSE.completionHistory;
        for(const field of ['actual','allRows','readOnly','noStaleAnnouncement','savedWorkout','earnedPR','exactEquipment'])assert.equal(completionHistory?.[field],true,field);
        console.log('M3E_COMPLETION_SOURCE_HISTORY',JSON.stringify(completionHistory));
        const overview=result.M3E_LIBRARY_PLANNED_DOSE.progressOverview;
        for(const field of ['actual','exactDays','exactVolumeUnits','exactActuals','exactDuration','readOnly','dayHistory','improvementSource','exactEquipment','allRows','scopeRestored','scopeNavigation','styledCalendar','installedNavigation','actionTouchTargets','exactStreak','strengthShortcut'])assert.equal(overview?.[field],true,field);
        assert.equal(overview.civilDays,28);assert.ok(overview.workouts>0&&overview.workingSets>0);
        if(screenshotDir)for(const name of ['verified-progress-week','verified-progress-consistency','verified-progress-improvements','verified-progress-improvement-source']){
            const png=await readFile(resolve(screenshotDir,name+'.png'));assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a',name+' captured');
        }
        const comparison=overview.comparisonPresentation;
        for(const k of ['exact','scoped','source','touch','immutable'])assert.equal(comparison?.[k],true,k);
        assert.ok(comparison.rows>0);
        console.log('M3E_PROGRESS_COMPARISON_PRESENTATION',JSON.stringify(comparison));
        const retention=result.M3E_FUTURE_PHASE_STRATEGY?.customDefinitions?.discoveryRetention;
        for(const k of ['actual','hiddenInDetail','sameForm','name','base','notes','disclosure','immutable'])assert.equal(retention?.[k],true,k);
        console.log('M3E_CUSTOM_DEFINITION_DISCOVERY_RETENTION',JSON.stringify(retention));
        console.log('M3E_VERIFIED_PROGRESS_OVERVIEW',JSON.stringify(overview));
        assert.equal(result.M3E_EXERCISE_GOAL?.protectedWorkspace,true);assert.equal(result.M3E_EXERCISE_GOAL?.removed,true);
        console.log('M3E_LIBRARY_PLANNED_DOSE',JSON.stringify(result.M3E_LIBRARY_PLANNED_DOSE));
        console.log('M3E_EXERCISE_GOAL',JSON.stringify(result.M3E_EXERCISE_GOAL));
        assert.equal(result.M3E_LIVE_EXERCISE_ORDER?.coldRecovery,true);assert.equal(result.M3E_LIVE_EXERCISE_ORDER?.protectedWorkspace,true);
        console.log('M3E_LIVE_EXERCISE_ORDER',JSON.stringify(result.M3E_LIVE_EXERCISE_ORDER));
        assert.equal(result.M3E_LIVE_SEQUENCE_EDIT?.coldRecovery,true);assert.equal(result.M3E_LIVE_SEQUENCE_EDIT?.protectedWorkspace,true);
        console.log('M3E_LIVE_SEQUENCE_EDIT',JSON.stringify(result.M3E_LIVE_SEQUENCE_EDIT));
        assert.equal(result.M3E_LIVE_SUPERSET_EDIT?.coldRecovery,true);assert.equal(result.M3E_LIVE_SUPERSET_EDIT?.protectedWorkspace,true);
        console.log('M3E_LIVE_SUPERSET_EDIT',JSON.stringify(result.M3E_LIVE_SUPERSET_EDIT));
        assert.equal(result.M3E_LIVE_ROSTER_OMISSION?.coldRecovery,true);assert.equal(result.M3E_LIVE_ROSTER_OMISSION?.protectedWorkspace,true);assert.equal(result.M3E_LIVE_ROSTER_OMISSION?.originalHeading,true);
        console.log('M3E_LIVE_ROSTER_OMISSION',JSON.stringify(result.M3E_LIVE_ROSTER_OMISSION));
        console.log('REWRITE_BROWSER_AUTO_COACH',JSON.stringify(result));await context.close();
    }
    if(!uiBatchOnly){
    // Reuse the actual kernel dose fixture in a separate real IndexedDB origin
    // context. DOM review/consent/cancellation and cold persistence are the
    // remaining acceptance gap, not another independent programming matrix.
    {
        const context=await browser.createBrowserContext(),page=await classicScreens(await context.newPage());
        await page.setViewport({width:393,height:852,deviceScaleFactor:2,isMobile:true,hasTouch:true});
        await page.goto('http://127.0.0.1:'+server.address().port+'/',{waitUntil:'load'});
        const result=await page.evaluate(async()=>{const {runVolumeExperimentBrowserPilot}=await import('/rewrite-engine/volume-experiment-pilot.mjs');return runVolumeExperimentBrowserPilot();});
        assert.equal(result.actualWorkouts,8);assert.equal(result.receipts,16);assert.equal(result.coldReopen,true);
        console.log('REWRITE_VOLUME_EXPERIMENT_BROWSER',JSON.stringify(result));await context.close();
    }
    }
    // The real installed shell must create its own rewrite workspace on a
    // pristine origin, not initialize the incumbent store. Then create a
    // plan through the real first-run UI and cold reopen from the worker.
    if(verifyStartup){
        const runPristineDesign=async()=>{
        const context=await browser.createBrowserContext(),page=await classicScreens(await context.newPage());
        const origin='http://127.0.0.1:'+server.address().port;
        const visible=selector=>page.waitForSelector(selector,{visible:true,timeout:30000});
        const clickText=async title=>{
            await page.waitForFunction(title=>[...document.querySelectorAll('button')].some(b=>b.textContent.trim()===title&&!b.disabled),{timeout:30000},title);
            await page.evaluate(title=>[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===title&&!b.disabled).click(),title);
        };
        // Measure the actual painted controls, not palette tokens in
        // isolation. Limit this audit to the installed shell's navigation
        // and program chooser; other controls retain separate acceptance.
        const mobileControls=()=>page.evaluate(()=>{
            const main=document.querySelector('.wpb-rewrite-training'),nav=document.querySelector('.wpb-tabbar');
            const canvas=document.createElement('canvas');canvas.width=canvas.height=1;
            const ctx=canvas.getContext('2d',{willReadFrequently:true});
            const rgba=color=>{ctx.clearRect(0,0,1,1);ctx.fillStyle=color;ctx.fillRect(0,0,1,1);
                const [r,g,b,a]=ctx.getImageData(0,0,1,1).data;return [r,g,b,a/255];};
            const blend=(f,b)=>f.slice(0,3).map((v,i)=>v*f[3]+b[i]*(1-f[3]));
            const lum=rgb=>rgb.map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;})
                .reduce((v,c,i)=>v+c*[.2126,.7152,.0722][i],0);
            const controls=[...nav.querySelectorAll('button'),...main.querySelectorAll('[data-program-chooser] button, [data-program-chooser] input[type=search]')]
                .filter(el=>!el.disabled&&el.getBoundingClientRect().height>0).map(el=>{
                    const chain=[];for(let p=el;p;p=p.parentElement)chain.unshift(p);
                    const bg=chain.reduce((b,p)=>blend(rgba(getComputedStyle(p).backgroundColor),b),[255,255,255]);
                    const ink=el.matches('.wpb-tab')?el.querySelector('.wpb-tab-label-full'):el;
                    const fg=blend(rgba(getComputedStyle(ink).color),bg),a=lum(fg),b=lum(bg),rect=el.getBoundingClientRect();
                    const style=getComputedStyle(el);
                    return {label:el.textContent.trim()||el.placeholder,width:rect.width,height:rect.height,contrast:(Math.max(a,b)+.05)/(Math.min(a,b)+.05),
                        ink:style.color,fill:style.backgroundColor,fg,bg,transition:style.transitionProperty,
                        running:el.getAnimations().map(a=>({type:a.constructor.name,property:a.transitionProperty,state:a.playState})),
                        roles:Object.fromEntries(['--pi-color-control','--pi-color-on-control','--pi-color-active','--pi-color-on-active','--wpb-theme-text','--wpb-theme-card-high'].map(k=>[k,style.getPropertyValue(k)])),
                        ancestors:chain.map(p=>({tag:p.tagName,fill:getComputedStyle(p).backgroundColor,opacity:getComputedStyle(p).opacity}))};
                });
            const selected=nav.querySelector('[aria-current=page]')?.getBoundingClientRect(),bounds=nav.getBoundingClientRect();
            return {width:innerWidth,theme:document.documentElement.style.colorScheme,controls,
                selectedVisible:!!selected&&selected.left>=bounds.left-1&&selected.right<=bounds.right+1,
                fit:main.scrollWidth<=main.clientWidth+1};
        });
        const checkMobileControls=async()=>{
            const sample=await mobileControls();
            assert.ok(sample.controls.length>=5,'mobile controls measured');
            assert.ok(sample.fit&&sample.selectedVisible,JSON.stringify(sample));
            assert.ok(sample.controls.every(c=>c.width>=47.9&&c.height>=47.9),JSON.stringify(sample));
            assert.ok(sample.controls.every(c=>c.contrast>=4.5),JSON.stringify(sample));
            return sample;
        };
        const probe=()=>page.evaluate(async()=>{
            const {inspectExistingEngineWorkspace,ENGINE_AUTHORITY_FENCE_KEY}=await import('/modules/app-storage-ownership.js');
            return {workspace:await inspectExistingEngineWorkspace(indexedDB),
                marker:JSON.parse(localStorage.getItem(ENGINE_AUTHORITY_FENCE_KEY)),
                old:localStorage.getItem('wpb:v1'),live:localStorage.getItem('wpb:live')};
        });
        try{
            await page.setViewport({width:393,height:852,deviceScaleFactor:2,isMobile:true,hasTouch:true});
            await page.goto(origin+'/startup/index.html',{waitUntil:'load'});
            await visible('.wpb-rewrite-training');
            const genesis=await probe();
            assert.equal(genesis.workspace.revision,0);
            assert.equal(genesis.workspace.engineAuthority.kind,'fresh');
            assert.equal(genesis.marker.kind,'fresh');
            assert.equal(genesis.old,null);assert.equal(genesis.live,null);
            // Appearance preference is independent of the durable training
            // workspace. Verify actual document paint, no legacy source changes,
            // and use a non-neon default for a pristine origin.
            assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('wpb:boot-theme')).id),'graphite');
            await navigate(page,'Settings');
            await visible('[data-settings-directory-key="appearance"]');
            await page.click('[data-settings-directory-key="appearance"]');
            await visible('[data-rewrite-appearance]');
            // All previews are real projected theme roles, not invented swatches.
            const themeGeometry=[],themeViewport=page.viewport();
            try{
                for(const width of [320,393,840,1280]){
                    await page.setViewport({...themeViewport,width});
                    const row=await page.evaluate(async()=>{
                        const {THEMES}=await import('/modules/presentation-theme.js');
                        const {m3eColorRoles,m3eContrast}=await import('/modules/m3e-foundation.js');
                        const main=document.querySelector('[data-rewrite-page="Settings"]');
                        const rgb=hex=>'rgb('+[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)).join(', ')+')';
                        const bounds=main.getBoundingClientRect(),choices=[...main.querySelectorAll('[data-rewrite-theme-option]')];
                        const previews=choices.map(b=>{
                            const id=b.dataset.rewriteThemeOption,t=THEMES[id],roles=m3eColorRoles(t.palette,t.base);
                            const preview=b.querySelector('[data-palette-preview]'),surface=b.querySelector('.wpb-rewrite-palette-surface'),action=b.querySelector('.wpb-rewrite-palette-action');
                            const r=b.getBoundingClientRect(),name=b.querySelector('.wpb-rewrite-palette-name');
                            const exact=(el,bg,ink)=>getComputedStyle(el).backgroundColor===rgb(bg)&&getComputedStyle(el).color===rgb(ink);
                            return {id,base:t.base,exact:exact(preview,roles.surface,roles['on-surface'])&&exact(surface,roles['surface-container-high'],roles['on-surface-container-high'])&&exact(action,roles.primary,roles['on-primary']),
                                contrast:Math.min(m3eContrast(roles.surface,roles['on-surface']),m3eContrast(roles['surface-container-high'],roles['on-surface-container-high']),m3eContrast(roles.primary,roles['on-primary'])),
                                w:r.width,h:r.height,inside:r.left>=bounds.left-1&&r.right<=bounds.right+1,readable:name.scrollWidth<=name.clientWidth+1,
                                selected:b.getAttribute('aria-pressed')==='true',check:!!b.querySelector('[data-palette-selected]')};
                        });
                        return {width:innerWidth,expected:Object.keys(THEMES).length,previews,overflow:main.scrollWidth>main.clientWidth+1};
                    });
                    assert.equal(row.previews.length,row.expected);
                    assert.ok(row.previews.every(p=>p.exact&&p.contrast>=4.5&&p.w>=47.9&&p.h>=47.9&&p.inside&&p.readable&&p.selected===p.check)&&!row.overflow,JSON.stringify(row));
                    assert.deepEqual(row.previews.filter(p=>p.selected).map(p=>p.id),['graphite']);
                    themeGeometry.push(row);
                    await capture(page,'m3e-appearance-dark-'+width);
                }
            }finally{await page.setViewport(themeViewport);}
            console.log('M3E_APPEARANCE_PALETTE_GEOMETRY',JSON.stringify({rows:themeGeometry,immutable:true}));
            assert.deepEqual(await probe(),genesis);
            await page.click('[data-rewrite-theme-option="clay"]');
            await page.waitForFunction(()=>document.documentElement.style.colorScheme==='light'&&
                document.querySelector('[data-rewrite-theme-option="clay"]').getAttribute('aria-pressed')==='true',{timeout:30000});
            assert.deepEqual(await probe(),genesis);
            assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('wpb:boot-theme')).id),'clay');
            assert.equal(await page.$eval('[data-current-appearance]',el=>el.dataset.currentAppearance),'clay');
            assert.equal(await page.$$eval('[data-palette-selected]',els=>els.length),1);
            await capture(page,'m3e-appearance-light-selected');

            await navigate(page,'Home');
            await clickText('Create your first plan');
            await page.waitForFunction(()=>[...document.querySelectorAll('label')].some(l=>l.textContent==='Plan name'),{timeout:30000});
            // An exact high-volume, short-session request cannot silently
            // create a lower-volume plan. Exercise the actual review and
            // editable suggestion through the real guarded app shell.
            const setBuilderField=async(title,value)=>{
                await page.evaluate(({title,value})=>{
                    const form=[...document.forms].find(f=>[...f.querySelectorAll('label')].some(l=>l.textContent==='Plan name'));
                    const field=[...form.querySelectorAll('label')].find(l=>l.firstChild?.textContent===title)?.querySelector('input,select');
                    if(!field)throw Error('Missing builder field '+title);
                    const proto=field.tagName==='SELECT'?HTMLSelectElement.prototype:HTMLInputElement.prototype;
                    Object.getOwnPropertyDescriptor(proto,'value').set.call(field,String(value));
                    field.dispatchEvent(new Event(field.tagName==='SELECT'?'change':'input',{bubbles:true}));
                },{title,value});
                await page.waitForFunction(({title,value})=>{
                    const form=[...document.forms].find(f=>[...f.querySelectorAll('label')].some(l=>l.textContent==='Plan name'));
                    return [...form.querySelectorAll('label')].find(l=>l.firstChild?.textContent===title)?.querySelector('input,select')?.value===String(value);
                },{timeout:30000},{title,value});
            };
            const builderStep=async step=>{
                const selector='[data-builder-go-to="'+step+'"]';
                await page.waitForSelector(selector+':not(:disabled)');
                await page.waitForFunction(()=>document.querySelector('[data-rewrite-page]')?.getAttribute('aria-busy')==='false');
                await page.$eval(selector,el=>el.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'}));
                await page.waitForFunction(selector=>{
                    const b=document.querySelector(selector),r=b?.getBoundingClientRect();
                    return r?.width>=48&&r.height>=48&&!b.disabled&&b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
                },{timeout:10000},selector);
                await page.click(selector);
                await page.waitForFunction(step=>document.querySelector('.wpb-rewrite-builder')?.dataset.builderStep===String(step),{timeout:10000},step);
            };
            const modeChoices=await page.$eval('[data-builder-mode-choices]',group=>[...group.querySelectorAll('label')].map(l=>({mode:l.querySelector('input').value,checked:l.querySelector('input').checked,selected:l.dataset.selected==='true',height:l.getBoundingClientRect().height,width:l.getBoundingClientRect().width})));
            assert.deepEqual(modeChoices.map(x=>x.mode),['create_program','create_cycle','create_continuous']);
            assert.ok(modeChoices.every(x=>x.height>=47.9&&x.width>=47.9&&x.checked===x.selected),JSON.stringify(modeChoices));
            assert.equal(modeChoices.filter(x=>x.checked).length,1);
            await page.$eval('[data-builder-mode-choice="create_cycle"]',el=>el.closest('label').click());
            await page.waitForFunction(()=>document.querySelector('[data-builder-mode-choice="create_cycle"]').checked);
            await page.$eval('[data-builder-mode-choice="create_program"]',el=>el.closest('label').click());
            await page.waitForFunction(()=>document.querySelector('[data-builder-mode-choice="create_program"]').checked);
            assert.deepEqual(await probe(),genesis);
            await capture(page,'m3e-builder-training-mode');
            console.log('M3E_BUILDER_MODE_CHOICES',JSON.stringify({actual:true,choices:modeChoices,nativeRadio:true,changedAndReturned:true,immutable:true}));
            await setBuilderField('Experience','advanced');
            await page.click('[data-plan-creation] .wpb-rewrite-chrome button[aria-label="Back"]');
            await clickText('Resume plan draft');
            await visible('.wpb-rewrite-builder');
            assert.equal(await page.$eval('.wpb-rewrite-builder',form=>
                [...form.querySelectorAll('label')].find(label=>label.firstChild?.textContent==='Experience').querySelector('select').value),'advanced');
            await builderStep(4);
            await setBuilderField('Exercise','barbell_bench');
            await setBuilderField('Required working sets','');
            await page.evaluate(async()=>{await navigator.serviceWorker.ready;});
            await page.waitForFunction(()=>!!navigator.serviceWorker.controller,{timeout:30000});
            await page.evaluate(()=>fetch('/__startup-network?blocked=1',{method:'POST'}));
            try{
                await page.reload({waitUntil:'load'});
                await clickText('Resume plan draft');
                await visible('.wpb-rewrite-builder');
                const draft=await page.$eval('.wpb-rewrite-builder',form=>{
                    const value=title=>[...form.querySelectorAll('label')].find(l=>l.firstChild?.textContent===title).querySelector('input,select').value;
                    return {name:value('Plan name'),experience:value('Experience'),lift:value('Exercise'),sets:value('Required working sets')};
                });
                assert.deepEqual(draft,{name:'',experience:'advanced',lift:'barbell_bench',sets:''});
                assert.equal(await page.$eval('.wpb-rewrite-builder',form=>form.dataset.builderStep),'4');
                assert.deepEqual(await page.$eval('.wpb-rewrite-builder',form=>[...form.querySelectorAll('fieldset:not([hidden]) legend')].map(x=>x.textContent)),['Required strength lifts']);
                assert.equal(await page.$('[data-settings-review]'),null);
                assert.deepEqual(await probe(),genesis);
            }finally{await page.evaluate(()=>fetch('/__startup-network?blocked=0',{method:'POST'}));}
            await setBuilderField('Exercise','');
            await setBuilderField('Required working sets','3');
            // An invalid draft remains editable; the exact correction is actionable and read-only.
            await builderStep(6);
            await clickText('Review new plan');
            await visible('[data-builder-correction-stage="0"]');
            assert.ok(await page.$eval('[data-builder-correction]',el=>el.textContent.includes('Enter a plan name in Direction.')&&document.activeElement===el));
            assert.ok(await page.$eval('[data-builder-correction]',el=>{
                const form=el.closest('form'),summary=form.querySelector('[data-builder-choice-details]');
                return !!(el.compareDocumentPosition(summary)&Node.DOCUMENT_POSITION_FOLLOWING)&&
                    !form.querySelector('[data-builder-edit-stage="0"]')&&
                    !!form.querySelector('[data-builder-edit-stage="2"]')&&
                    el.querySelector('[data-builder-correction-stage="0"]').getBoundingClientRect().height>=47.5;
            }),'correction precedes summary and owns the only contextual edit action for its stage');
            await capture(page,'m3e-builder-correction-direction');
            await page.click('[data-builder-correction-stage="0"]');
            await page.waitForFunction(()=>document.querySelector('.wpb-rewrite-builder')?.dataset.builderStep==='0');
            assert.deepEqual(await probe(),genesis);
            await setBuilderField('Plan name','Constrained high volume review');
            await setBuilderField('Volume approach','high_volume');
            await setBuilderField('Weekly split','ppl');
            await setBuilderField('Days per week','3');
            await setBuilderField('Maximum minutes per workout','40');
            const builderContract=await page.evaluate(()=>{
                const builder=document.querySelector('.wpb-rewrite-builder'),summary=builder?.querySelector('[data-builder-summary]');
                const groups=[...builder?.querySelectorAll('legend')??[]].map(x=>x.textContent);
                const split=[...builder.querySelectorAll('label')].find(l=>l.firstChild?.textContent==='Weekly split');
                return {groups,split:split?.querySelector('select')?.selectedOptions[0]?.textContent,
                    summary:summary?.textContent,days:builder.querySelectorAll('.wpb-rewrite-day-sequence>div').length,
                    noOverflow:builder.scrollWidth<=builder.clientWidth+2};
            });
            assert.deepEqual(builderContract.groups,['Training direction','Weekly schedule','Available equipment','Training preferences','Muscle priorities','Excluded exercises','Personal exercise preferences','Required strength lifts','Training blocks']);
            assert.equal(builderContract.split,'PPL',JSON.stringify(builderContract));
            assert.ok(builderContract.summary.includes('3 days/week · 40 min/workout')&&builderContract.days===3&&builderContract.noOverflow,JSON.stringify(builderContract));
            console.log('M3E_BUILDER_GROUP_CONTRACT',JSON.stringify(builderContract));
            await builderStep(1);
            const stageGeometry=[];
            for(const width of [320,393,840,1280]){
                // Keep mobile/touch emulation unchanged: changing those
                // flags can reload Chromium and exit the open draft.
                await page.setViewport({width,height:852,deviceScaleFactor:2,isMobile:true,hasTouch:true});
                await builderStep(6);
                const readStage=()=>page.$eval('.wpb-rewrite-builder',form=>{
                    const buttons=[...form.querySelectorAll('[data-builder-go-to]')],selected=buttons.filter(b=>b.getAttribute('aria-current')==='step');
                    const nav=form.querySelector('.wpb-rewrite-builder-stages'),n=nav.getBoundingClientRect(),s=selected[0]?.getBoundingClientRect();
                    return {width:window.innerWidth,controls:buttons.length,minimumTouch:Math.min(...buttons.map(b=>Math.min(b.getBoundingClientRect().width,b.getBoundingClientRect().height))),
                        current:selected.length,selectedVisible:!!s&&s.left>=n.left-1&&s.right<=n.right+1,
                        noOverflow:form.scrollWidth<=form.clientWidth+2};
                });
                const last=await readStage();
                assert.equal(last.selectedVisible,true,JSON.stringify(last));
                const editGeometry=await page.$eval('[data-builder-edit-links]',el=>{
                    const bounds=el.getBoundingClientRect();return [...el.querySelectorAll('button')].map(b=>{const r=b.getBoundingClientRect();return {stage:b.dataset.builderEditStage,section:b.closest('[data-builder-review-section]')?.dataset.builderReviewSection,w:r.width,h:r.height,inside:r.left>=bounds.left-1&&r.right<=bounds.right+1};});
                });
                assert.deepEqual(editGeometry.map(x=>x.stage),['0','1','2','3','4','5']);
                assert.ok(editGeometry.every(x=>x.w>=47.9&&x.h>=47.9&&x.inside&&x.stage===x.section),JSON.stringify(editGeometry));
                await capture(page,'m3e-builder-edit-review-'+width);
                await page.$eval('[data-builder-edit-stage="2"]',el=>el.scrollIntoView({block:'center',behavior:'instant'}));
                await page.click('[data-builder-edit-stage="2"]');
                await page.waitForFunction(()=>document.querySelector('.wpb-rewrite-builder')?.dataset.builderStep==='2');
                const g=await readStage();
                assert.equal(g.controls,7);assert.equal(g.current,1);assert.ok(g.minimumTouch>=48);assert.equal(g.noOverflow,true);
                assert.equal(g.selectedVisible,true,JSON.stringify(g));
                const equipmentGeometry=await page.$eval('.wpb-rewrite-builder-equipment',grid=>{
                    const bounds=grid.getBoundingClientRect(),labels=[...grid.querySelectorAll('label')];
                    const rows=labels.map(label=>{
                        const rect=label.getBoundingClientRect(),input=label.querySelector('input[type="checkbox"]');
                        return {w:rect.width,h:rect.height,contained:rect.left>=bounds.left-1&&rect.right<=bounds.right+1,
                            exactSelection:!!input&&(label.dataset.selected==='true')===input.checked};
                    });
                    const actions=grid.closest('form').querySelector('.wpb-rewrite-builder-actions');
                    return {count:rows.length,minimumTouch:Math.min(...rows.map(r=>Math.min(r.w,r.h))),
                        contained:rows.every(r=>r.contained),exactSelection:rows.every(r=>r.exactSelection),
                        footer:[...actions.querySelectorAll('button')].map(b=>({text:b.textContent.trim(),h:b.getBoundingClientRect().height}))};
                });
                assert.ok(equipmentGeometry.count>0&&equipmentGeometry.minimumTouch>=47.9&&equipmentGeometry.contained&&equipmentGeometry.exactSelection,JSON.stringify(equipmentGeometry));
                assert.deepEqual(equipmentGeometry.footer.map(x=>x.text),['Previous step','Continue']);
                assert.ok(equipmentGeometry.footer.every(x=>x.h>=47.9),JSON.stringify(equipmentGeometry));
                stageGeometry.push({...g,lastStageVisible:last.selectedVisible,editGeometry,directEdit:true,equipmentGeometry});
                await capture(page,'m3e-builder-stage-'+width);
                await page.$eval('.wpb-rewrite-builder-equipment',el=>el.scrollIntoView({block:'start',behavior:'instant'}));
                await capture(page,'m3e-builder-equipment-'+width);
            }
            await page.setViewport({width:393,height:852,deviceScaleFactor:2,isMobile:true,hasTouch:true});
            console.log('M3E_BUILDER_STAGE_GEOMETRY',JSON.stringify(stageGeometry));
            await builderStep(0);
            await page.click('[data-builder-mode-choice="create_cycle"]');
            await builderStep(5);
            const blockOrder=()=>page.$$eval('[data-builder-cycle-block]',els=>els.map(e=>({phase:e.querySelector('select')?.value,weeks:e.querySelector('input[type=number]')?.value})));
            const originalBlocks=await blockOrder();
            assert.equal(originalBlocks.length,1);
            await clickText('Add block');
            await page.waitForFunction(()=>document.querySelectorAll('[data-builder-cycle-block]').length===2);
            const addedBlocks=await blockOrder();
            await page.click('[data-builder-cycle-block="1"] [data-builder-block-move="earlier"]');
            await page.waitForFunction(phase=>document.querySelector('[data-builder-cycle-block="0"] select')?.value===phase,{},addedBlocks[1].phase);
            assert.deepEqual(await blockOrder(),[addedBlocks[1],addedBlocks[0]]);
            const blockTargets=await page.$$eval('[data-builder-block-move]',els=>els.every(e=>{const r=e.getBoundingClientRect();return r.height>=47.9&&r.width>=47.9&&r.left>=0&&r.right<=innerWidth+1;}));
            assert.equal(blockTargets,true);
            await capture(page,'definitive-builder-cycle-reordered-393');
            await builderStep(6);
            assert.equal(await page.$$eval('.wpb-builder-review-blocks>li',els=>els.length),2);
            await builderStep(5);
            assert.deepEqual(await blockOrder(),[addedBlocks[1],addedBlocks[0]]);
            await page.click('[data-builder-cycle-block="0"] [data-builder-block-move="later"]');
            await page.waitForFunction(phase=>document.querySelector('[data-builder-cycle-block="0"] select')?.value===phase,{},addedBlocks[0].phase);
            assert.deepEqual(await blockOrder(),addedBlocks);
            await clickText('Remove block');
            await page.waitForFunction(()=>document.querySelectorAll('[data-builder-cycle-block]').length===1);
            assert.deepEqual(await blockOrder(),originalBlocks);
            await builderStep(0);
            await page.click('[data-builder-mode-choice="create_program"]');
            await builderStep(2);
            assert.deepEqual(await probe(),genesis);
            console.log('M3E_BUILDER_CYCLE_DRAFT_ORDER',JSON.stringify({actual:true,exactBlockOrder:true,durationPreserved:true,reviewRetained:true,reversible:true,touch:true,readOnly:true}));
            await capture(page,'fresh-plan-creation');
            assert.deepEqual(await probe(),genesis);
            console.log('M3E_PRISTINE_DESIGN_ACCEPTANCE',JSON.stringify({actual:true,palettes:themeGeometry.length,builder:stageGeometry.length,correction:true,offlineDraft:true,immutable:true}));
            if(uiBatchOnly)return;
            await builderStep(3);
            for(const [title,value] of [['Chest','high'],['Triceps','specialization'],['Biceps','high'],['Traps','high'],['Forearms','high'],['Front Delts','maintenance']])
                await setBuilderField(title,value);
            await builderStep(6);
            await clickText('Review new plan');
            await visible('[data-constrained-session-review]');
            assert.ok(await page.evaluate(()=>document.querySelector('[data-constrained-session-review]').textContent.includes('reference shortfalls')));
            assert.deepEqual(await probe(),genesis);
            await clickText('Cancel review');
            await page.waitForFunction(()=>!document.querySelector('[data-settings-review]'));
            assert.deepEqual(await probe(),genesis);
            await setBuilderField('Maximum minutes per workout','60');
            const setPairPermission=async checked=>{
                await page.evaluate(checked=>{
                    const field=[...document.querySelectorAll('label')].find(l=>l.textContent==='Allow supersets')?.querySelector('input');
                    if(!field)throw Error('Missing pairing permission');
                    if(field.checked!==checked)field.click();
                },checked);
                await page.waitForFunction(checked=>[...document.querySelectorAll('label')].find(l=>l.textContent==='Allow supersets')?.querySelector('input')?.checked===checked,{timeout:30000},checked);
            };
            await setPairPermission(true);
            await builderStep(6);
            await clickText('Review new plan');
            await visible('[data-superset-advisory]');
            assert.ok(await page.evaluate(()=>document.querySelector('[data-superset-advisory]').textContent.includes('audited workout time remain unchanged')));
            assert.deepEqual(await probe(),genesis);
            await clickText('Cancel review');
            await page.waitForFunction(()=>!document.querySelector('[data-settings-review]'));
            assert.deepEqual(await probe(),genesis);
            await setPairPermission(false);
            await setBuilderField('Maximum minutes per workout','40');
            console.log('REWRITE_SUPERSET_ADVISORY_BROWSER',JSON.stringify({explicitPermission:true,reviewOnly:true,cancelUnchanged:true}));
            // An actually impossible authored workload must still fail,
            // even though estimated volume can now be reviewed separately.
            await builderStep(4);
            await setBuilderField('Training day','d1');
            await setBuilderField('Exercise','barbell_bench');
            await setBuilderField('Required working sets','8');
            await clickText('Add lift exposure');
            const strengthExposure='[data-builder-strength-exposure="d1:barbell_bench"]';
            await visible(strengthExposure);
            await page.click(strengthExposure+' details > summary');
            const editedSets=strengthExposure+' input[type="number"]';
            await page.$eval(editedSets,el=>{
                Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,'7');
                el.dispatchEvent(new Event('input',{bubbles:true}));
            });
            await page.waitForFunction(selector=>document.querySelector(selector)?.textContent.includes('7 sets'),{},strengthExposure);
            await builderStep(6);
            assert.ok(await page.$eval('[data-builder-review-section="4"]',el=>el.textContent.includes('7 sets')));
            await builderStep(4);
            assert.equal(await page.$eval(editedSets,el=>el.value),'7');
            await page.$eval(editedSets,el=>{
                Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,'8');
                el.dispatchEvent(new Event('input',{bubbles:true}));
            });
            await page.waitForFunction(selector=>document.querySelector(selector)?.textContent.includes('8 sets'),{},strengthExposure);
            assert.equal(await page.$eval('[data-builder-strength-summary] [data-builder-strength-lift="barbell_bench"]',el=>el.textContent.includes('1 exposures')),true);
            assert.deepEqual(await probe(),genesis);
            await capture(page,'definitive-builder-strength-exposure-edit-393');
            console.log('M3E_BUILDER_STRENGTH_EXPOSURE_EDIT',JSON.stringify({actual:true,edited:true,reviewRetained:true,reversible:true,readOnly:true}));
            await setBuilderField('Exercise','barbell_ohp');
            await setBuilderField('Required working sets','3');
            await clickText('Add lift exposure');
            await builderStep(6);
            await clickText('Review new plan');
            await visible('[data-builder-feasibility]');
            assert.ok(await page.evaluate(()=>document.querySelector('[data-builder-feasibility]').textContent.includes('week 1')));
            assert.deepEqual(await probe(),genesis);
            await clickText('Try 55 minutes');
            await page.waitForFunction(()=>!document.querySelector('[data-builder-feasibility]'));
            assert.equal(await page.evaluate(()=>[...document.querySelectorAll('label')].find(l=>l.firstChild?.textContent==='Maximum minutes per workout').querySelector('input').value),'55');
            assert.deepEqual(await probe(),genesis);
            await page.click('[data-plan-creation] .wpb-rewrite-chrome button[aria-label="Back"]');
            await clickText('Resume plan draft');
            await visible('[data-plan-creation]');
            assert.deepEqual(await page.evaluate(()=>{
                const builder=document.querySelector('.wpb-rewrite-builder');
                return {minutes:[...builder.querySelectorAll('label')].find(l=>l.firstChild?.textContent==='Maximum minutes per workout').querySelector('input').value,
                    lifts:[...builder.querySelectorAll('button')].filter(b=>b.textContent==='Remove exposure').length};
            }),{minutes:'55',lifts:2});
            await page.click('.wpb-rewrite-draft-discard>summary');
            await clickText('Discard plan draft');
            const noStoredBuilderDraft=()=>page.evaluate(async()=>{
                const {PLAN_BUILDER_DRAFT_KEY}=await import('/rewrite-engine/browser-builder-draft.mjs');
                return sessionStorage.getItem(PLAN_BUILDER_DRAFT_KEY)===null;
            });
            await clickText('Create plan');
            await visible('[data-plan-creation]');
            assert.equal(await noStoredBuilderDraft(),true);
            assert.deepEqual(await page.evaluate(()=>{
                const builder=document.querySelector('.wpb-rewrite-builder');
                return {name:[...builder.querySelectorAll('label')].find(l=>l.textContent==='Plan name').querySelector('input').value,
                    lifts:[...builder.querySelectorAll('button')].filter(b=>b.textContent==='Remove exposure').length};
            }),{name:'',lifts:0});
            assert.deepEqual(await probe(),genesis);
            await builderStep(6);
            await clickText('Review new plan');
            await page.waitForFunction(()=>document.querySelector('.wpb-rewrite-builder [role="status"]')?.textContent.includes('Enter a plan name'));
            assert.equal(await page.$('[data-settings-review]'),null);
            assert.deepEqual(await probe(),genesis);
            await builderStep(0);
            console.log('REWRITE_BUILDER_FEASIBILITY_BROWSER',JSON.stringify({constrainedReview:true,cancelUnchanged:true,actualHardFailure:true,explicitTimeChange:true,
                resumedDraft:true,offlineDraftReopen:true,explicitDiscard:true,trainingUnchanged:true}));
            await page.evaluate(()=>{
                const field=[...document.querySelectorAll('label')].find(l=>l.textContent==='Plan name').querySelector('input');
                Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(field,'Fresh install verification');
                field.dispatchEvent(new Event('input',{bubbles:true}));
                field.dispatchEvent(new Event('change',{bubbles:true}));
            });
            await builderStep(6);
            await page.evaluate(()=>[...document.forms].find(f=>[...f.querySelectorAll('label')].some(l=>l.textContent==='Plan name')).requestSubmit());
            await visible('[data-settings-review]');
            await page.waitForFunction(()=>[...document.querySelectorAll('button')].some(b=>b.textContent==='Apply reviewed plan'&&!b.disabled));
            const interruptedApply=await page.evaluate(async()=>{
                const {PLAN_BUILDER_DRAFT_KEY}=await import('/rewrite-engine/browser-builder-draft.mjs');
                [...document.querySelectorAll('button')].find(b=>b.textContent==='Apply reviewed plan'&&!b.disabled).click();
                return sessionStorage.getItem(PLAN_BUILDER_DRAFT_KEY);
            });
            await page.waitForFunction(()=>!document.querySelector('[data-settings-review]')&&document.body.textContent.includes('Fresh install verification'),{timeout:30000});
            const saved=await probe();
            assert.equal(await noStoredBuilderDraft(),true);
            assert.equal(saved.workspace.plans.length,1);
            assert.equal(saved.workspace.selectedTrainingPlanId,saved.workspace.plans[0].id);
            assert.equal(saved.workspace.plans[0].preferences.name,'Fresh install verification');
            assert.equal(JSON.parse(interruptedApply).draft.applyingPlanId,saved.workspace.plans[0].id);
            assert.deepEqual(saved.marker,genesis.marker);
            assert.equal(saved.old,null);assert.equal(saved.live,null);
            await page.evaluate(async raw=>{
                const {PLAN_BUILDER_DRAFT_KEY}=await import('/rewrite-engine/browser-builder-draft.mjs');
                sessionStorage.setItem(PLAN_BUILDER_DRAFT_KEY,raw);
            },interruptedApply);
            await page.reload({waitUntil:'load'});
            await navigate(page,'Program');
            assert.deepEqual(await probe(),saved);
            assert.equal(await noStoredBuilderDraft(),true);
            // Create a second plan, then explicitly select the first.
            // Cold reopen must show its real next session, not a library-only screen.
            await clickText('Create plan');
            await page.waitForFunction(()=>[...document.querySelectorAll('label')].some(l=>l.textContent==='Plan name'),{timeout:30000});
            await setBuilderField('Plan name','Second fresh plan');
            await setBuilderField('Experience','advanced');
            await setBuilderField('Volume approach','high_volume');
            await setBuilderField('Weekly split','ppl');
            await setBuilderField('Days per week','3');
            await setBuilderField('Maximum minutes per workout','40');
            for(const [title,value] of [['Chest','high'],['Triceps','specialization'],['Biceps','high'],['Traps','high'],['Forearms','high'],['Front Delts','maintenance']])
                await setBuilderField(title,value);
            await builderStep(6);
            await clickText('Review new plan');
            await visible('[data-constrained-session-review]');
            assert.deepEqual(await probe(),saved);
            await clickText('Apply reviewed plan');
            await page.waitForFunction(()=>!document.querySelector('[data-settings-review]')&&document.body.textContent.includes('Second fresh plan'),{timeout:30000});
            const second=await probe();
            assert.equal(second.workspace.plans.length,2);
            assert.deepEqual(second.workspace.plans[0],saved.workspace.plans[0]);
            const constrainedPlan=second.workspace.plans[1];
            assert.ok(constrainedPlan.weeks.length>0);
            for(const week of constrainedPlan.weeks){
                assert.equal(week.audit.status,'pass');
                assert.ok(week.audit.days.every(d=>d.seconds<=2400));
            }
            console.log('REWRITE_CONSTRAINED_APPROVAL_BROWSER',JSON.stringify({explicitApply:true,originalPlanUnchanged:true,
                auditedWeeks:constrainedPlan.weeks.length,sessionCapSeconds:2400}));
            const layout=await page.evaluate(()=>{
                const main=document.querySelector('.wpb-rewrite-training');
                const chrome=main.querySelector('.wpb-rewrite-chrome');
                const before=chrome.getBoundingClientRect().top;
                main.scrollTop=main.scrollHeight;
                const after=chrome.getBoundingClientRect().top;
                const result={scrollable:main.scrollHeight>main.clientHeight&&main.scrollTop>0,
                    fixedChrome:Math.abs(before-after)<2,fit:main.scrollWidth<=main.clientWidth+1};
                main.scrollTop=0;return result;
            });
            assert.deepEqual(layout,{scrollable:true,fixedChrome:true,fit:true});
            assert.equal(second.workspace.selectedTrainingPlanId,second.workspace.plans[1].id);
            assert.equal(await page.evaluate(()=>!!document.querySelector('[data-program-chooser]')),false);
            await clickText('Switch program');
            await visible('[data-program-chooser]');
            const searchSelector='[data-program-chooser] input[type=search]';
            await page.waitForSelector(searchSelector);
            await page.type(searchSelector,'FRESH verification');
            await page.waitForFunction(()=>document.querySelectorAll('[data-program-chooser] .wpb-rewrite-program-option').length===1);
            assert.equal(await page.$eval('[data-program-chooser] .wpb-rewrite-program-option',e=>e.textContent),'Fresh install verification');
            await clickText('Clear search');
            await page.waitForFunction(()=>document.querySelectorAll('[data-program-chooser] .wpb-rewrite-program-option').length===2);
            await page.type(searchSelector,'no such training program');
            await page.waitForFunction(()=>document.querySelector('[data-program-chooser]')?.textContent.includes('No matching programs.'));
            await clickText('Clear search');
            await page.waitForFunction(()=>document.querySelectorAll('[data-program-chooser] .wpb-rewrite-program-option').length===2);
            const modes='[data-library-mode-filter]',statuses='[data-library-status-filter]';
            await page.select(modes,'continuous');
            await page.waitForFunction(()=>document.querySelector('[data-program-chooser]')?.textContent.includes('No matching programs.'));
            await page.select(modes,'all');
            await page.select(statuses,'completed');
            await page.waitForFunction(()=>document.querySelector('[data-program-chooser]')?.textContent.includes('No matching programs.'));
            await page.select(statuses,'remaining');
            await page.waitForFunction(()=>document.querySelectorAll('[data-program-chooser] .wpb-rewrite-program-option').length===2);
            const labels=await page.$$eval('[data-library-plan-progress]',els=>els.map(e=>e.textContent));
            assert.equal(labels.length,2);assert.ok(labels.every(t=>t.includes('0 of ')&&t.includes('current weeks complete')&&t.includes('Unissued weeks available')));
            await clickText('Clear program filters');
            assert.deepEqual((await probe()).workspace,second.workspace);
            console.log('M3E_PROGRAM_LIBRARY_FILTERS',JSON.stringify({mode:true,status:true,progress:true,readOnly:true}));
            const mobileSamples=[];
            for(const width of [360,430]){
                await page.setViewport({width,height:852,deviceScaleFactor:2,isMobile:true,hasTouch:true});
                const fit=await page.evaluate(()=>{const main=document.querySelector('.wpb-rewrite-training');
                    const chooser=main.querySelector('[data-program-chooser]');
                    return main.scrollWidth<=main.clientWidth+1&&chooser.scrollWidth<=chooser.clientWidth+1;});
                assert.equal(fit,true,'program chooser fits '+width+'px mobile viewport');
                mobileSamples.push(await checkMobileControls());
            }
            await page.setViewport({width:393,height:852,deviceScaleFactor:2,isMobile:true,hasTouch:true});
            await clickText('Fresh install verification');
            await page.waitForFunction(()=>document.querySelector('main[aria-busy="false"] [data-active-program-name]')?.textContent==='Fresh install verification'&&!document.querySelector('[data-program-chooser]'),{timeout:30000});
            await navigate(page,'Home');
            await visible('[data-next-session]');
            await page.waitForFunction(()=>document.querySelector('main[data-rewrite-page="Home"] [data-active-program-name]')?.textContent==='Fresh install verification',{timeout:30000});
            const selected=await probe();
            assert.equal(selected.workspace.selectedTrainingPlanId,saved.workspace.plans[0].id);
            assert.deepEqual(selected.workspace.plans,second.workspace.plans);
            assert.deepEqual(selected.workspace.history,second.workspace.history);
            await page.evaluate(async()=>{await navigator.serviceWorker.ready;});
            await page.waitForFunction(()=>!!navigator.serviceWorker.controller,{timeout:30000});
            await page.evaluate(()=>fetch('/__startup-network?blocked=1',{method:'POST'}));
            try{
                await page.reload({waitUntil:'load'});
                await visible('.wpb-rewrite-training');
                await page.waitForFunction(()=>document.body.textContent.includes('Fresh install verification'),{timeout:30000});
                const reopened=await probe();
                assert.deepEqual(reopened,selected);
                await visible('[data-next-session]');
                assert.equal(await page.evaluate(()=>document.documentElement.style.colorScheme),'light');
                assert.equal(await page.evaluate(()=>getComputedStyle(document.querySelector('.wpb-rewrite-training')).backgroundColor),'rgb(242, 237, 225)');
                await navigate(page,'Settings');await visible('[data-settings-directory-key="appearance"]');
                await page.click('[data-settings-directory-key="appearance"]');await visible('[data-rewrite-appearance]');
                await page.click('[data-rewrite-theme-option="graphite"]');
                await page.waitForFunction(()=>document.documentElement.style.colorScheme==='dark',{timeout:30000});
                assert.deepEqual(await probe(),selected);
                const immediate=await mobileControls();
                console.log('REWRITE_DARK_CONTRAST_IMMEDIATE',JSON.stringify(immediate));
                // Capture settled paint as well, without hiding an immediate failure.
                await page.evaluate(async()=>{await Promise.all(document.getAnimations().filter(a=>a.constructor.name==='CSSTransition').map(a=>a.finished.catch(()=>{})));});
                console.log('REWRITE_DARK_CONTRAST_SETTLED',JSON.stringify(await mobileControls()));
                assert.ok(immediate.controls.every(c=>c.contrast>=4.5),JSON.stringify(immediate));
                mobileSamples.push(await checkMobileControls());
                // A deep destination is automatically revealed. Use an
                // actual touch tap on the last tab after scrolling the strip.
                await page.evaluate(()=>{
                    const main=document.querySelector('.wpb-rewrite-training');
                    main.scrollTop=main.scrollHeight;
                });
                await page.tap('.wpb-tabbar [data-tab="profile"]');
                await visible('[data-rewrite-destination="Data"]');
                await page.tap('[data-rewrite-destination="Data"]');
                await visible('[data-workspace-backup]');
                await page.waitForFunction(()=>document.querySelector('.wpb-rewrite-training').scrollTop<=1);
                mobileSamples.push(await checkMobileControls());
                await navigate(page,'Home');
                await visible('[data-next-session]');
                await page.waitForFunction(()=>document.querySelector('.wpb-rewrite-training').scrollTop<=1);
                mobileSamples.push(await checkMobileControls());
                assert.deepEqual(await probe(),selected);
                console.log('REWRITE_MOBILE_CONTROL_ACCEPTANCE',JSON.stringify({samples:mobileSamples,touchNavigation:true,pageScrollReset:true,trainingUnchanged:true}));
            }finally{await page.evaluate(()=>fetch('/__startup-network?blocked=0',{method:'POST'}));}
            // A second origin (separate storage partition) must accept the
            // encrypted file through the real review and retain its own marker.
            const transferPassword='fresh install transfer verification';
            const exported=await page.evaluate(async({workspace,password})=>{
                const {createEncryptedWorkspaceBackup}=await import('/rewrite-engine/workspace-backup.mjs');
                return createEncryptedWorkspaceBackup(workspace,password);
            },{workspace:selected.workspace,password:transferPassword});
            assert.equal(exported.status,'encrypted_backup_ready');
            const destination=await browser.createBrowserContext(),target=await classicScreens(await destination.newPage());
            try{
                const wait=selector=>target.waitForSelector(selector,{visible:true,timeout:30000});
                const click=async title=>{
                    await target.waitForFunction(title=>[...document.querySelectorAll('button')].some(b=>b.textContent.trim()===title&&!b.disabled),{timeout:30000},title);
                    await target.evaluate(title=>[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===title&&!b.disabled).click(),title);
                };
                const setInput=async(title,value)=>target.evaluate(({title,value})=>{
                    const field=[...document.querySelectorAll('label')].find(l=>l.textContent===title).querySelector('input');
                    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(field,value);
                    field.dispatchEvent(new Event('input',{bubbles:true}));
                },{title,value});
                const read=()=>target.evaluate(async()=>{
                    const {inspectExistingEngineWorkspace,ENGINE_AUTHORITY_FENCE_KEY}=await import('/modules/app-storage-ownership.js');
                    return {workspace:await inspectExistingEngineWorkspace(indexedDB),marker:localStorage.getItem(ENGINE_AUTHORITY_FENCE_KEY),legacy:localStorage.getItem('wpb:v1')};
                });
                await target.setViewport({width:393,height:852,deviceScaleFactor:2,isMobile:true,hasTouch:true});
                await target.goto(origin+'/startup/index.html',{waitUntil:'load'});
                await wait('.wpb-rewrite-training');
                const before=await read();
                assert.equal(before.workspace.revision,0);
                assert.notEqual(before.workspace.engineAuthority.operationId,selected.workspace.engineAuthority.operationId);
                const storedDraft=()=>target.evaluate(async()=>{
                    const {PLAN_BUILDER_DRAFT_KEY}=await import('/rewrite-engine/browser-builder-draft.mjs');
                    return sessionStorage.getItem(PLAN_BUILDER_DRAFT_KEY);
                });
                await click('Create your first plan');await wait('.wpb-rewrite-builder');
                await setInput('Plan name','Draft before backup restore');
                await navigate(target,'Data');await wait('[data-workspace-backup]');
                assert.equal(JSON.parse(await storedDraft()).draft.choices.name,'Draft before backup restore');
                await target.evaluate(bytes=>{
                    const input=document.querySelector('[data-workspace-backup] input[type=file]');
                    const transfer=new DataTransfer();
                    transfer.items.add(new File([bytes],'pursuit-transfer.json',{type:'application/json'}));
                    input.files=transfer.files;input.dispatchEvent(new Event('change',{bubbles:true}));
                },exported.backup);
                await setInput('Passphrase for selected file',transferPassword);
                await click('Review restore');await wait('[data-fresh-device-adoption]');
                assert.deepEqual(await read(),before);
                await setInput('Safety-copy passphrase (12 or more characters)',transferPassword);
                await click('Prepare current safety copy');
                await wait('[data-restore-review] a[download]');
                await target.click('[data-restore-review] a[download]');
                await target.click('[data-restore-review] input[type=checkbox]');
                await click('Replace workspace with reviewed backup');
                await target.waitForFunction(()=>!document.querySelector('[data-restore-review]'),{timeout:30000});
                const restored=await read();
                assert.equal(restored.marker,before.marker);
                assert.deepEqual(restored.workspace.engineAuthority,before.workspace.engineAuthority);
                assert.deepEqual(restored.workspace.plans,selected.workspace.plans);
                assert.deepEqual(restored.workspace.history,selected.workspace.history);
                assert.equal(restored.workspace.selectedTrainingPlanId,selected.workspace.selectedTrainingPlanId);
                assert.equal(restored.legacy,null);
                assert.equal(await storedDraft(),null);
                await target.reload({waitUntil:'load'});await wait('[data-next-session]');
                assert.deepEqual(await read(),restored);
                assert.deepEqual(await probe(),selected);
                console.log('REWRITE_FRESH_DEVICE_ADOPTION_BROWSER',JSON.stringify({reviewed:true,safetyCopy:true,localAuthorityPreserved:true,sourceUnchanged:true,exactPlans:true,coldReopen:true,draftCleared:true}));
            }finally{await destination.close();}
            // Losing a marker after actual training-plan creation must not
            // manufacture new authority or silently open the old engine.
            await page.evaluate(()=>localStorage.removeItem('wpb:engine-authority-v1'));
            await page.reload({waitUntil:'load'});
            await visible('.wpb-storage-gate');
            const refused=await probe();
            assert.deepEqual(refused.workspace,selected.workspace);assert.equal(refused.marker,null);
            assert.equal(refused.old,null);assert.equal(refused.live,null);
            console.log('REWRITE_FRESH_INSTALL_BROWSER',JSON.stringify({freshAuthority:true,firstPlan:true,durableSelection:true,offlineReopen:true,
                interruptedApplyReconciled:true,missingFenceBlocked:true,legacyUntouched:true}));
        }finally{await context.close();}
        };
        await runPristineDesign();
    }
    if(uiBatchOnly){
        console.log('M3E_UI_BATCH_ACCEPTANCE',JSON.stringify({realStartup:true,workspace:true,autoCoach:true,pristineDesign:true,fullRelease:false}));
    }else{
    // Verify the real incumbent Settings navigation, queued-save boundary,
    // refusal of live workout data, and return from the exclusive route.
    // Use a separate context: the later replacement-only coverage fixture
    // must never execute the incumbent RootApp.
    if(verifyStartup){
        const context=await browser.createBrowserContext(),page=await classicScreens(await context.newPage());
        try{
            await page.setViewport({width:393,height:852,deviceScaleFactor:2,isMobile:true,hasTouch:true});
            const origin='http://127.0.0.1:'+server.address().port;
            await page.goto(origin+'/',{waitUntil:'load'});
            const sourceId=await page.evaluate(async()=>{
                const api=await import('/modules/engine-api.js');
                const {config,ids}=await import('/verification/m265-generation-fixture.mjs');
                const p=api.generateNextProgramForShell({legacyExercises:api.EXERCISES,seed:7010,
                    config:{...config,goal:'hypertrophy',weeks:2,deload:false,progressionStyle:'double',noSupersets:true,noBodyweight:true},
                    makeId:ids('incumbent-transfer-navigation')}).program;
                localStorage.setItem('wpb:v1',JSON.stringify({v:api.STORE_VERSION,savedAt:1000,saved:[p],cycles:[],history:[],
                    drafts:{},custom:[],pinnedId:p.id,unit:'lb',unitChosen:true,experience:'advanced',seenIntro:999,seenWhatsNew:999}));
                return p.id;
            });
            await page.goto(origin+'/startup/index.html',{waitUntil:'load'});
            const visible=selector=>page.waitForSelector(selector,{visible:true,timeout:20000});
            const clickText=async(label,scope='button')=>{
                await page.waitForFunction((label,scope)=>[...document.querySelectorAll(scope)].some(b=>b.textContent.trim()===label&&!b.disabled),{timeout:20000},label,scope);
                await page.evaluate((label,scope)=>[...document.querySelectorAll(scope)].find(b=>b.textContent.trim()===label&&!b.disabled).click(),label,scope);
            };
            await visible('[data-tab="profile"]');
            await page.click('[data-tab="profile"]');
            await page.waitForFunction(()=>[...document.querySelectorAll('.wpb-you-settings-row')].some(b=>b.textContent.includes('Training engine')),{timeout:20000});
            await page.evaluate(()=>[...document.querySelectorAll('.wpb-you-settings-row')].find(b=>b.textContent.includes('Training engine')).click());
            await visible('[data-settings-page="engine"]');
            await visible('[data-engine-compatibility-boundary]');
            assert.ok(await page.evaluate(()=>document.querySelector('[data-engine-compatibility-boundary]').textContent.includes('Legacy compatibility mode')&&
                document.querySelector('[data-engine-compatibility-boundary]').textContent.includes('peak-week taper')),'incumbent compatibility and known limitation disclosed');
            // Inject a saved live-workout marker without changing the
            // current component state. The exact storage boundary must
            // still refuse navigation, and must not clear the marker.
            const unfinished='{"workoutId":"boundary-fixture"}';
            await page.evaluate(raw=>localStorage.setItem('wpb:live',raw),unfinished);
            await clickText('Review engine upgrade');
            await page.waitForFunction(()=>document.querySelector('[data-engine-transfer-inventory] [role="alert"]')?.textContent.includes('unfinished workout'),{timeout:20000});
            assert.equal(await page.evaluate(()=>localStorage.getItem('wpb:live')),unfinished);
            assert.equal(new URL(page.url()).hash,'');
            await page.evaluate(()=>localStorage.removeItem('wpb:live'));
            const before=await page.evaluate(()=>JSON.parse(localStorage.getItem('wpb:v1')));
            await new Promise(r=>setTimeout(r,50));
            await clickText('Review engine upgrade');
            await visible('[data-exclusive-transfer-review]');
            await visible('[data-engine-compatibility-boundary]');
            assert.ok(await page.evaluate(()=>document.querySelector('[data-engine-compatibility-boundary]').textContent.includes('Transfer review — training paused')));
            const during=await page.evaluate(()=>({raw:JSON.parse(localStorage.getItem('wpb:v1')),live:localStorage.getItem('wpb:live')}));
            assert.ok(during.raw.savedAt>before.savedAt,'latest save committed before review navigation');
            assert.deepEqual(during.raw.saved,before.saved,'saved programs preserved');
            assert.deepEqual(during.raw.history,before.history,'history preserved');
            assert.equal(during.raw.pinnedId,sourceId);
            assert.equal(during.live,null);
            assert.equal(await page.evaluate(()=>!!document.querySelector('[data-view-frame]')),false);
            await clickText('Review saved training');
            await page.waitForFunction(()=>document.body.textContent.includes('1 saved training sources · 0 history records'),{timeout:20000});
            await clickText('Return to current training');
            await visible('[data-tab="home"]');
            assert.equal(new URL(page.url()).hash,'');
            const after=await page.evaluate(()=>JSON.parse(localStorage.getItem('wpb:v1')));
            assert.deepEqual(after.saved,during.raw.saved);
            assert.deepEqual(after.history,during.raw.history);
            assert.equal(after.pinnedId,sourceId);
            console.log('REWRITE_INCUMBENT_TRANSFER_ENTRY',JSON.stringify({queuedSave:true,liveRefusal:true,exclusiveReview:true,returnToTraining:true}));
        }finally{await context.close();}
    }
    // Independent actual saved-app settings migration with origin ownership
    // and durable IndexedDB. No production app routing or source writes.
    {
        const context=await browser.createBrowserContext(),page=await classicScreens(await context.newPage());
        await page.setViewport({width:393,height:852,deviceScaleFactor:2,isMobile:true,hasTouch:true});
        await page.goto('http://127.0.0.1:'+server.address().port+'/',{waitUntil:'load'});
        const result=await page.evaluate(async({verifyStartup})=>{
            const {createAppStorageOwnership}=await import('/modules/app-storage-ownership.js');
            const {openBrowserWorkspaceStore}=await import('/rewrite-engine/browser-workspace-store.mjs');
            const {captureLegacySettings,reviewLegacyGymStock}=await import('/rewrite-engine/legacy-settings.mjs');
            const {reviewCapturedLegacyGyms,commitCapturedLegacyGyms}=await import('/rewrite-engine/captured-gym-import.mjs');
            const {reviewCapturedLegacyMachineHistory}=await import('/rewrite-engine/legacy-machine-history.mjs');
            const {reviewLegacyProfileImport,commitLegacyProfileImport}=await import('/rewrite-engine/legacy-profile-import.mjs');
            const {createBrowserTrainingController}=await import('/rewrite-engine/browser-training-controller.mjs');
            const {reviewCapturedLegacyInjuries,commitCapturedLegacyInjuries}=await import('/rewrite-engine/captured-injury-import.mjs');
            const {createEncryptedWorkspaceBackup,reviewWorkspaceRestore}=await import('/rewrite-engine/workspace-backup.mjs');
            const check=(v,m)=>{if(!v)throw Error(m);};
            const api=await import('/modules/engine-api.js');
            const {config,ids}=await import('/verification/m265-generation-fixture.mjs');
            const savedPlan=api.generateNextProgramForShell({legacyExercises:api.EXERCISES,seed:7010,
                config:{...config,goal:'hypertrophy',weeks:2,deload:false,progressionStyle:'double',noSupersets:true,noBodyweight:true},
                makeId:ids('settings-migration-program')}).program;
            const old={id:'home',name:'Home',equipment:['smith','barbell','dumbbell','machine'],limitUnit:'lb',inventory:{dumbbell:[5,12.5,25]},
                barWeights:{unit:'lb',barbell:35,smith:0},platePairs:{lb:{45:0,25:2,5:1}},
                machineVariants:{'machine-press':{defaultId:'A',legacyHistoryMachineId:'B',instances:[
                    {id:'A',label:'A',active:true,loading:{increment:5}},{id:'B',label:'B',active:true}]}}};
            const raw=JSON.stringify({v:api.STORE_VERSION,saved:[savedPlan],cycles:[],custom:[],drafts:{},pinnedId:savedPlan.id,
                unit:'lb',bodyweight:'195',sex:'male',birth:'1990-12-02',birthEst:true,
                bwLog:[{date:Date.parse('2026-11-15T12:00Z'),w:90.718474,unit:'kg'},{date:Date.parse('2026-11-22T12:00Z'),w:190,unit:'lb'}],
                measurements:{waist:[{date:Date.parse('2026-11-15T12:00Z'),v:30,unit:'lb'},{date:Date.parse('2026-11-22T12:00Z'),v:80,unit:'cm'}],arms:[{date:Date.parse('2026-11-15T12:00Z'),v:35}]},
                gyms:[old],activeGymId:'home',history:[{id:'historic',gymId:'home',date:100,unit:'lb',perf:{'machine-press':{sets:[
                {w:40,r:10,done:true},{w:25,r:12,done:true,machineInstanceId:'A'}]}}}],injuryLog:[{id:'old-injury',part:'biceps',region:'elbow',
                level:'sharp',impact:'reduce',side:'right',at:100,adjustments:[{action:'skip',at:200}]}]});
            localStorage.setItem('wpb:v1',raw);
            const owner=createAppStorageOwnership(navigator.locks);await owner.acquire();let store;
            try{
                const open=()=>openBrowserWorkspaceStore({indexedDB,ownership:owner});
                store=await open();check(await store.initializeEmpty({accepted:true}),'initialize');
                const capture=await captureLegacySettings(localStorage),stock=await reviewLegacyGymStock(capture);
                check(stock.status==='legacy_gym_stock_review',JSON.stringify(stock));
                const gym={id:'home',label:'Home',active:true,equipment:old.equipment,stocks:[...stock.gyms[0].stocks,
                    {id:'stack',label:'Stack',inventory:{kind:'grid',unit:'lb',minimum:5,maximum:100,increment:5}}],
                    movements:[{exerciseId:'barbell_bench',defaultId:'bar',variants:[{id:'bar',label:'Bar',active:true,stockId:'bar:barbell',attachments:['none'],defaultAttachmentId:'none'}]},
                        {exerciseId:'machine_press',defaultId:'A',legacyHistoryMachineId:'B',variants:['A','B'].map(id=>({id,label:id,active:true,stockId:'stack',attachments:['none'],defaultAttachmentId:'none'}))}]};
                const q={operationId:'gym',expectedWorkspaceRevision:0,defaultGymId:'home',gyms:[gym],mappings:[{gymId:'home',legacyExerciseId:'machine-press',exerciseId:'machine_press'}],resolutions:[]};
                const gr=await reviewCapturedLegacyGyms(await store.read(),localStorage,owner,capture,q);
                check(gr.status==='captured_gym_import_review',JSON.stringify(gr));
                const g=await commitCapturedLegacyGyms(store,localStorage,owner,{capture,request:q,review:gr,approval:{accepted:true,fingerprint:gr.approvalFingerprint}});
                check(g.status==='legacy_gym_import_ready',JSON.stringify(g));
                const ir=await reviewCapturedLegacyInjuries(await store.read(),localStorage,owner,capture,'injuries');
                check(ir.status==='captured_injury_import_review',JSON.stringify(ir));
                const i=await commitCapturedLegacyInjuries(store,localStorage,owner,{capture,operationId:'injuries',review:ir,approval:{accepted:true,fingerprint:ir.approvalFingerprint}});
                check(i.status==='legacy_injury_import_ready',JSON.stringify(i));
                const pq={operationId:'profile',expectedWorkspaceRevision:2,at:Date.parse('2026-12-04T12:00Z'),missingWeightUnits:[],
                    missingMeasurementUnits:[{site:'arms',observedAt:Date.parse('2026-11-15T12:00Z'),unit:'cm'}]};
                const ambiguous=await reviewLegacyProfileImport(await store.read(),localStorage,owner,capture,{...pq,missingMeasurementUnits:[]});
                check(ambiguous.reason==='LEGACY_MEASUREMENT_UNIT_REQUIRES_REVIEW','missing historical unit requires review');
                const pr=await reviewLegacyProfileImport(await store.read(),localStorage,owner,capture,pq);
                check(pr.status==='legacy_profile_import_review',JSON.stringify(pr));
                const pi=await commitLegacyProfileImport(store,localStorage,owner,{capture,request:pq,review:pr,approval:{accepted:true,fingerprint:pr.approvalFingerprint}});
                check(pi.status==='legacy_profile_imported',JSON.stringify(pi));
                store.close();store=await open();const w=await store.read();
                const controller=createBrowserTrainingController(store),profile=await controller.readTrainingProfile(pq.at);
                check(profile.bodyWeight.value===195&&profile.weights.length===2&&profile.age===36&&profile.ageEstimated,'profile and mixed-unit measurements after cold reopen');
                const trend=await controller.bodyWeightTrend({displayUnit:'lb'});
                check(trend.summary.changeAbs===-10,'mixed-unit weight trend');
                check((await controller.historicalBodyWeight({at:Date.parse('2026-11-22T12:00Z')})).bodyWeight.value===190,'historical observed weight, not current override');
                const waist=await controller.bodyMeasurementTrend({site:'waist',displayUnit:'cm'});
                check(waist.rows.length===2&&Math.abs(waist.summary.change-3.8)<1e-9&&profile.bodyMeasurements.length===3,'mixed-unit circumference trend after cold reopen');
                check((await controller.bodyMeasurementTrend({site:'arms',displayUnit:'cm'})).rows[0].value===35,'reviewed missing historical measurement unit');
                check(w.revision===3&&w.gymRegistry.gyms[0].stocks.find(s=>s.id==='bar:smith').inventory.barWeight===0,'persisted gym');
                check(w.injuryEvents[0].report.impact==='reduce'&&w.legacyInjuryImports[0].source[0].adjustments.length===1,'persisted injury history');
                const historical=await reviewCapturedLegacyMachineHistory(w,localStorage,owner,capture,{gymId:'home',exerciseId:'machine_press',legacyExerciseId:'machine-press',equipmentInstanceId:'B'});
                check(historical.status==='legacy_machine_history_ready'&&historical.records.length===1&&historical.records[0].load===40&&historical.records[0].recordedMachineInstanceId==='__legacy_machine__'&&!historical.mayAuthorizeLoad,'legacy virtual association after cold reopen');
                // Assemble the same source in memory, without changing the
                // already persisted settings workspace or the original data.
                const {reviewInitialLegacyTransfer,reviewInitialTransferProgramming}=await import('/rewrite-engine/legacy-app-source.mjs');
                const {reviewInitialTransferContinuity,reviewInitialTransferAssembly}=await import('/rewrite-engine/legacy-library-stage.mjs');
                const initialInventory=await reviewInitialLegacyTransfer(localStorage,{ownership:owner});
                const initialChoices=[{kind:'program',sourceId:savedPlan.id,disposition:'migrate_suffix',
                    currentWeekMode:'include_unstarted',engineRirResolution:'upper',includeWarmups:false}];
                const initialRequest={ownership:owner,baseCatalog:api.EXERCISES,inventoryFingerprint:initialInventory.inventoryFingerprint,choices:initialChoices};
                const initialProgramming=await reviewInitialTransferProgramming(localStorage,initialRequest);
                check(initialProgramming.status==='initial_transfer_programming_review'&&initialProgramming.unresolvedSources===0,JSON.stringify(initialProgramming));
                const initialContinuityRequest={...initialRequest,programmingFingerprint:initialProgramming.reviewFingerprint,today:'2026-12-05',
                    sourceCalendars:[{kind:'program',sourceId:savedPlan.id,mode:'flexible'}]};
                const initialContinuity=await reviewInitialTransferContinuity(localStorage,initialContinuityRequest);
                check(initialContinuity.status==='initial_transfer_continuity_review',JSON.stringify(initialContinuity));
                const assemblyRequest={...initialContinuityRequest,continuityFingerprint:initialContinuity.reviewFingerprint,
                    operationId:'complete-settings-assembly',settings:{gym:q,injuries:true,profile:pq}};
                const refused=await reviewInitialTransferAssembly(localStorage,{...assemblyRequest,settings:{...assemblyRequest.settings,profile:null}});
                check(refused.reason==='COMPLETE_SOURCE_SETTINGS_REVIEW_REQUIRED','cannot silently omit source profile');
                const badUnits=await reviewInitialTransferAssembly(localStorage,{...assemblyRequest,settings:{...assemblyRequest.settings,
                    profile:{...pq,missingMeasurementUnits:[]}}});
                check(badUnits.reason==='LEGACY_MEASUREMENT_UNIT_REQUIRES_REVIEW','failed profile assembly writes no partial gym or injury import');
                const assembly=await reviewInitialTransferAssembly(localStorage,assemblyRequest);
                check(assembly.status==='initial_transfer_assembly_review'&&assembly.workspace.revision===5&&
                    assembly.workspace.plans.length===1&&assembly.workspace.legacyLibraryStage.archive.store===raw&&
                    assembly.workspace.engineAuthority===undefined,JSON.stringify({status:assembly.status,reason:assembly.reason,detail:assembly.detail}));
                check(JSON.stringify(assembly.workspace.gymRegistry)===JSON.stringify(w.gymRegistry)&&
                    JSON.stringify(assembly.workspace.profileEvents)===JSON.stringify(w.profileEvents)&&
                    JSON.stringify(assembly.workspace.injuryEvents)===JSON.stringify(w.injuryEvents),
                    'assembled exact settings match individually imported records');
                const repeated=await reviewInitialTransferAssembly(localStorage,assemblyRequest);
                check(repeated.approvalFingerprint===assembly.approvalFingerprint,'assembled review deterministically replays exact approval');
                check(JSON.stringify(await store.read())===JSON.stringify(w)&&localStorage.getItem('wpb:v1')===raw,
                    'both failed and successful in-memory assembly leave durable storage unchanged');
                const password='isolated browser migration passphrase';
                const backup=await createEncryptedWorkspaceBackup(w,password);
                check(backup.status==='encrypted_backup_ready',JSON.stringify(backup));
                const restored=await reviewWorkspaceRestore({revision:0,plans:[]},backup.backup,password);
                check(restored.status==='workspace_restore_review'&&restored.proposal.after.bodyMeasurements===3,JSON.stringify(restored));
                // Use the very same original bytes and imported settings
                // to materialize the reviewed plan. Settings must precede
                // materialization so its initial authority revision binds
                // them, rather than silently changing that revision later.
                const binding={legacyMigration:{storage:localStorage,ownership:owner,baseCatalog:api.EXERCISES}};
                const migration=createBrowserTrainingController(store,binding);
                const inventory=await migration.inspectLegacyLibrary();
                check(inventory.status==='legacy_library_inventory_ready'&&inventory.packet.sources.length===1,
                    'settings and saved plan inventoried together '+JSON.stringify(inventory));
                const requests=[{kind:'program',sourceId:savedPlan.id,newPlanId:'settings-migrated-plan',
                    currentWeekMode:'include_unstarted',targetPolicyVersion:'rewrite-v1',engineRirResolution:'upper',
                    preferences:{name:'Settings migration fixture',includeWarmups:false,split:savedPlan.config.split}}];
                const stageReview=await migration.reviewLegacyLibraryStage({inventory,requests});
                check(stageReview.status==='library_stage_review',JSON.stringify(stageReview));
                const staged=await migration.acceptLegacyLibraryStage({inventory,requests,review:stageReview,
                    approval:{accepted:true,fingerprint:stageReview.approvalFingerprint},operationId:'settings-library-stage'});
                check(staged.status==='library_stage_committed',JSON.stringify(staged));
                const today='2026-12-05',calendarChoices=[{planId:requests[0].newPlanId,mode:'flexible'}];
                const continuity=await migration.reviewLegacyCutover({requests,today,calendarChoices});
                check(continuity.status==='library_cutover_continuity_review',JSON.stringify(continuity));
                const materialized=await migration.materializeReviewedLegacyLibrary({requests,today,calendarChoices,
                    review:continuity,approval:{accepted:true,fingerprint:continuity.reviewFingerprint},operationId:'settings-library-materialize'});
                check(materialized.status==='library_materialized',JSON.stringify(materialized));
                store.close();store=await open();
                const combined=await store.read();
                const unchanged=Object.keys(w).filter(k=>!['revision','plans'].includes(k));
                check(unchanged.every(k=>JSON.stringify(combined[k])===JSON.stringify(w[k])),
                    'all previously imported settings and receipts preserved across stage and materialization');
                check(combined.revision===5&&combined.plans.length===1&&combined.legacyLibraryStage.archive.store===raw,
                    'combined materialized settings and source archive');
                const {reviewBrowserEngineHandoff}=await import('/rewrite-engine/browser-engine-authority.mjs');
                const handoff=await reviewBrowserEngineHandoff(combined,localStorage,owner,{operationId:'settings-authority-review'});
                check(handoff.status==='engine_handoff_review','same settings revision eligible for exact authority review '+JSON.stringify(handoff));
                check(combined.engineAuthority===undefined,'settings migration rehearsal did not activate replacement');
                // Exact initial persistence may never overwrite an existing
                // workspace. Then reset ONLY this disposable test database
                // to exercise the real empty-store transaction.
                const {ownership:unused,...persistRequest}=assemblyRequest;
                const command={storage:localStorage,request:persistRequest,review:assembly,
                    approval:{accepted:true,fingerprint:assembly.approvalFingerprint}};
                check((await store.initializeReviewedTransfer(command)).reason==='EXISTING_WORKSPACE_REQUIRES_REVIEW'&&
                    JSON.stringify(await store.read())===JSON.stringify(combined),'existing workspace never replaced');
                store.close();
                const {REWRITE_WORKSPACE_DB}=await import('/rewrite-engine/browser-workspace-store.mjs');
                await new Promise((resolve,reject)=>{
                    const request=indexedDB.deleteDatabase(REWRITE_WORKSPACE_DB);
                    request.onsuccess=resolve;request.onerror=()=>reject(request.error);
                    request.onblocked=()=>reject(Error('disposable fixture reset blocked'));
                });
                const {inspectExistingEngineWorkspace,ENGINE_AUTHORITY_FENCE_KEY}=await import('/modules/app-storage-ownership.js');
                store=await open();
                check((await store.initializeReviewedTransfer({...command,approval:{accepted:true,fingerprint:'wrong'}})).reason===
                    'EXACT_INITIAL_TRANSFER_APPROVAL_REQUIRED','wrong initial approval refused');
                check(await inspectExistingEngineWorkspace(indexedDB)===null,'no partial snapshot after rejected approval');
                localStorage.setItem('wpb:v1',JSON.stringify({...JSON.parse(raw),savedAt:10001}));
                try{
                    check((await store.initializeReviewedTransfer(command)).status==='initial_transfer_persistence_unresolved'&&
                        await inspectExistingEngineWorkspace(indexedDB)===null,'stale source refuses initial write');
                }finally{localStorage.setItem('wpb:v1',raw);}
                const saved=await store.initializeReviewedTransfer(command);
                check(saved.status==='initial_transfer_saved'&&saved.workspace.revision===5&&
                    saved.workspace.engineAuthority===undefined&&localStorage.getItem(ENGINE_AUTHORITY_FENCE_KEY)===null,
                    'single atomic save, never activate '+JSON.stringify({status:saved.status,reason:saved.reason}));
                check((await store.initializeReviewedTransfer(command)).status==='initial_transfer_already_saved','exact duplicate is idempotent');
                store.close();await owner.release();await owner.acquire();store=await open();
                const cold=await store.read(),coldReview=await store.reviewSavedTransfer(localStorage);
                check(JSON.stringify(cold)===JSON.stringify(saved.workspace)&&coldReview.status==='saved_initial_transfer_review'&&coldReview.proposal.sourceMatches,
                    'cold reopen preserves complete atomic receipt');
                const {fingerprint}=await import('/rewrite-engine/plan-operations.mjs');
                let immutable=false;
                try{const altered={...cold,revision:cold.revision+1};delete altered.initialTransferAssembly;
                    await store.compareAndSwap({revision:cold.revision,fingerprint:await fingerprint(cold)},altered);
                }catch(error){immutable=error.code==='INITIAL_TRANSFER_ASSEMBLY_IMMUTABLE';}
                check(immutable,'ordinary CAS cannot remove assembly receipt');
                let locked=false;
                try{await store.compareAndSwap({revision:cold.revision,fingerprint:await fingerprint(cold)},{...cold,revision:cold.revision+1});}
                catch(error){locked=error.code==='INACTIVE_INITIAL_TRANSFER_WRITE_LOCK';}
                check(locked,'inactive saved transfer cannot be edited or advanced');
                const discard={storage:localStorage,review:coldReview,approval:{accepted:true,fingerprint:coldReview.reviewFingerprint}};
                check((await store.discardReviewedTransfer({...discard,approval:{accepted:true,fingerprint:'wrong'}})).reason===
                    'EXACT_INITIAL_TRANSFER_DISCARD_APPROVAL_REQUIRED','discard requires exact review');
                const later=JSON.stringify({...JSON.parse(raw),savedAt:10002});
                localStorage.setItem('wpb:v1',later);
                try{
                    check((await store.discardReviewedTransfer(discard)).reason==='INACTIVE_TRANSFER_REVIEW_STALE','new source requires new discard review');
                    const stale=await store.reviewSavedTransfer(localStorage);
                    check(stale.status==='saved_initial_transfer_review'&&!stale.proposal.sourceMatches,'inactive old candidate explicitly reported stale');
                    const staleDiscard={storage:localStorage,review:stale,approval:{accepted:true,fingerprint:stale.reviewFingerprint}};
                    localStorage.setItem(ENGINE_AUTHORITY_FENCE_KEY,'interrupted-fixture');
                    try{check((await store.discardReviewedTransfer(staleDiscard)).status==='initial_transfer_discard_unresolved','never discard fenced workspace');}
                    finally{localStorage.removeItem(ENGINE_AUTHORITY_FENCE_KEY);}
                    check((await store.discardReviewedTransfer(staleDiscard)).status==='initial_transfer_discarded'&&
                        localStorage.getItem('wpb:v1')===later&&await inspectExistingEngineWorkspace(indexedDB)===null,
                        'discard only inactive candidate, never the new incumbent source');
                }finally{localStorage.setItem('wpb:v1',raw);}
                check((await store.initializeReviewedTransfer(command)).status==='initial_transfer_saved','fresh reviewed save after cancellation');
                if(verifyStartup){
                    // A normal cold startup (no hash) must detect the
                    // inactive receipt before incumbent hydration, even
                    // when the prior transfer document no longer exists.
                    const savedBeforeUI=await store.read();
                    store.close();await owner.release();
                    const frame=document.createElement('iframe');
                    frame.style.cssText='position:absolute;inset:0;width:393px;height:852px;border:0';
                    frame.src='/startup/index.html';document.body.append(frame);
                    const waitFrame=async(predicate,message)=>{
                        const until=performance.now()+25000;
                        while(performance.now()<until){
                            const doc=frame.contentDocument,win=frame.contentWindow;
                            if(win?.__pursuitBootError)throw Error(win.__pursuitBootError);
                            const value=win?.__pursuitMounted&&predicate(doc);
                            if(value)return value;
                            await new Promise(r=>setTimeout(r,30));
                        }
                        throw Error(message+' '+frame.contentDocument?.body?.textContent?.slice(-1600));
                    };
                    const click=async label=>{
                        const b=await waitFrame(doc=>[...doc.querySelectorAll('button')].find(b=>b.textContent===label&&!b.disabled),label);
                        b.click();
                    };
                    try{
                        await waitFrame(doc=>doc.querySelector('[data-saved-initial-transfer-recovery]'),'cold saved transfer recovery');
                        check(!frame.contentDocument.querySelector('[data-view-frame]')&&localStorage.getItem('wpb:v1')===raw,
                            'cold inactive transfer never hydrates incumbent or changes original bytes');
                        await click('Review discard');
                        await click('Keep saved transfer');
                        await waitFrame(doc=>[...doc.querySelectorAll('button')].some(b=>b.textContent==='Review discard'),'cancel discard review');
                        check(JSON.stringify(await inspectExistingEngineWorkspace(indexedDB))===JSON.stringify(savedBeforeUI),
                            'cancel discard leaves exact saved candidate');
                        await click('Review discard');await click('Confirm discard and return to training');
                        await waitFrame(doc=>doc.querySelector('[data-tab="home"]'),'return to incumbent after discard');
                        check(await inspectExistingEngineWorkspace(indexedDB)===null,'only reviewed inactive candidate discarded');
                        const resumed=JSON.parse(localStorage.getItem('wpb:v1'));
                        check(resumed.saved.some(p=>p.id===savedPlan.id)&&resumed.history.some(h=>h.id==='historic')&&
                            String(resumed.bodyweight)==='195','original saved program, log and profile retained');
                    }finally{
                        frame.remove();
                        const until=performance.now()+5000;
                        while(true){try{await owner.acquire();break;}
                            catch(error){if(error.code!=='APP_STORAGE_BUSY'||performance.now()>until)throw error;await new Promise(r=>setTimeout(r,30));}}
                    }
                    // Fixture-only reset of known input after the real
                    // incumbent autosave, for independent authority check.
                    localStorage.setItem('wpb:v1',raw);store=await open();
                    check((await store.initializeReviewedTransfer(command)).status==='initial_transfer_saved',
                        'recreate disposable approved candidate for authority test');
                }
                const again=await store.read();
                const reviewedHandoff=await reviewBrowserEngineHandoff(again,localStorage,owner,{operationId:'atomic-handoff-review'});
                check(reviewedHandoff.status==='engine_handoff_review','exact atomic assembly eligible for authority review but not activated');
                const checkedBackup=await createEncryptedWorkspaceBackup(again,password);
                check(checkedBackup.status==='encrypted_backup_ready','exact atomic assembly backup');
                check((await reviewWorkspaceRestore(again,checkedBackup.backup,password)).reason==='INACTIVE_INITIAL_TRANSFER_RESTORE_REQUIRES_DISPOSITION',
                    'inactive assembly cannot be silently restored at different revision');
                // The ONLY permitted next write is the reviewed authority
                // assignment. Exercise it here, on disposable browser data.
                const {commitBrowserEngineHandoff,resolveBrowserEngineAuthority}=await import('/rewrite-engine/browser-engine-authority.mjs');
                const adopted=await commitBrowserEngineHandoff(store,localStorage,owner,{operationId:'atomic-handoff-review',
                    review:reviewedHandoff,approval:{accepted:true,fingerprint:reviewedHandoff.approvalFingerprint}});
                check(adopted.status==='engine_handoff_committed',JSON.stringify(adopted));
                store.close();store=await open();
                const activated=await store.read();
                check(activated.revision===6&&JSON.stringify(activated.initialTransferAssembly)===JSON.stringify(again.initialTransferAssembly)&&
                    (await resolveBrowserEngineAuthority(activated,localStorage,owner)).status==='rewrite_authority_ready',
                    'initial assembly receipt survives exact authority assignment and cold reopen');
                check((await store.discardReviewedTransfer(discard)).status==='initial_transfer_discard_unresolved'&&
                    JSON.stringify(await store.read())===JSON.stringify(activated),'activated workspace cannot be discarded');
                const activeBackup=await createEncryptedWorkspaceBackup(activated,password);
                check(activeBackup.status==='encrypted_backup_ready'&&
                    (await reviewWorkspaceRestore(activated,activeBackup.backup,password)).status==='workspace_restore_review',
                    'activated assembly retains reviewed backup compatibility');
                return {revision:w.revision,combinedRevision:combined.revision,combinedSettingsAndLibrary:true,atomicAssemblyReviewed:true,atomicPersistence:true,coldDiscard:true,atomicAuthorityAssignment:true,canonicalInactiveTransferRecovery:verifyStartup,gymImported:true,injuriesImported:true,archiveBackup:true,legacyMachineAssociation:true,profileImported:true,measurementImport:true,
                    legacyUnchanged:localStorage.getItem('wpb:v1')===raw&&localStorage.getItem('wpb:live')===null};
            }finally{store?.close();owner.release();}
        },{verifyStartup});
        assert.equal(result.revision,3);assert.equal(result.combinedRevision,5);assert.equal(result.combinedSettingsAndLibrary,true);assert.equal(result.atomicAssemblyReviewed,true);assert.equal(result.atomicPersistence,true);assert.equal(result.coldDiscard,true);assert.equal(result.atomicAuthorityAssignment,true);assert.equal(result.canonicalInactiveTransferRecovery,verifyStartup);assert.equal(result.profileImported,true);assert.equal(result.measurementImport,true);assert.equal(result.legacyUnchanged,true);
        console.log('REWRITE_LEGACY_SETTINGS_IMPORT',JSON.stringify(result));await context.close();
    }
    for(const percentage of [false,true]){
    const context=await browser.createBrowserContext();
    const page=await classicScreens(await context.newPage());
    await page.setViewport({width:393,height:852,deviceScaleFactor:2,isMobile:true,hasTouch:true});
    await page.goto('http://127.0.0.1:'+server.address().port+'/',{waitUntil:'load'});
    // Record actual V8 calls from the installed app separately from the fixture
    // page, which legitimately uses the incumbent engine to create old data.
    const profiler=verifyStartup&&!percentage?await page.createCDPSession():null;
    if(profiler){
        await profiler.send('Profiler.enable');
        await profiler.send('Profiler.startPreciseCoverage',{callCount:true,detailed:false});
        await page.exposeFunction('verifyGeneratorExecution',async()=>{
            const {result}=await profiler.send('Profiler.takePreciseCoverage');
            const called=(file,name)=>result.some(script=>script.url.endsWith(file)&&script.functions.some(fn=>
                fn.functionName===name&&fn.ranges[0].count>0));
            assert.ok(called('/startup/rewrite-engine/construct-cycle.mjs','constructCycle'),'installed app ran replacement cycle constructor');
            assert.ok(called(new URL('/modules/next-engine/app-shell-adapter.js',page.url()).href,'generateNextProgramForShell'),
                'coverage observed incumbent generation in source fixture');
            const forbidden=new Set(['RootApp','generateNextProgramForShell','generateNextCycleForShell','generateForecastRefreshForShell']);
            for(const script of result.filter(script=>script.url.includes('/startup/modules/')))
                for(const fn of script.functions.filter(fn=>forbidden.has(fn.functionName)))
                    assert.equal(fn.ranges[0].count,0,'installed app executed '+fn.functionName);
        });
    }
    const initial=await page.evaluate(async({percentage,verifyStartup,SERVED})=>{
        const api=await import('/modules/engine-api.js');
        const {config,ids}=await import('/verification/m265-generation-fixture.mjs');
        const {createAppStorageOwnership}=await import('/modules/app-storage-ownership.js');
        const {captureLegacyAppSource}=await import('/rewrite-engine/legacy-app-source.mjs');
        const {deriveLegacyMigrationContract}=await import('/rewrite-engine/legacy-migration-contract.mjs');
        const {reviewLegacyMigrationScope}=await import('/rewrite-engine/legacy-migration-scope.mjs');
        const {shellDayForWeek}=await import('/modules/next-engine/shell-projection.js');
        const {resolveLoadingMode}=await import('/modules/next-engine/loading.js');
        const {reviewLegacyStage,commitLegacyStage}=await import('/rewrite-engine/legacy-migration-staging.mjs');
        const {openLegacyBrowserStagingStore,LEGACY_STAGE_KEY}=await import('/rewrite-engine/legacy-browser-staging.mjs');
        const {fingerprint}=await import('/rewrite-engine/plan-operations.mjs');
        const check=(v,m)=>{if(!v)throw Error(m);};
        const owner=createAppStorageOwnership(navigator.locks);
        await owner.acquire();
        try{
            const generated=api.generateNextProgramForShell({legacyExercises:api.EXERCISES,seed:7010,
                config:{...config,goal:percentage?'both':'hypertrophy',weeks:percentage?4:2,deload:false,progressionStyle:'double',noSupersets:true,noBodyweight:true},
                makeId:ids(percentage?'browser-percentage':'browser-legacy')});
            const p=generated.program;
            if(percentage){p.config.percentScheme='531';p.trainingMaxUnit='lb';
                p.trainingMax=Object.fromEntries(p.days.map(d=>[d.exercises[d.primaryIndex],200]));}
            const raw=JSON.stringify({v:api.STORE_VERSION,savedAt:1000,saved:[p],
                cycles:[],history:[],custom:[],drafts:{},pinnedId:p.id,unit:'lb',warmupCard:false});
            localStorage.setItem('wpb:v1',raw);
            let authorityEvidence=null,portableMigrated=null;
            if(!percentage){
                // Exercise the full-library checkpoint in the actual browser
                // database, not only the unit-test in-memory CAS adapter.
                const {openBrowserWorkspaceStore}=await import('/rewrite-engine/browser-workspace-store.mjs');
                const {createBrowserTrainingController}=await import('/rewrite-engine/browser-training-controller.mjs');
                const {verifyLibraryStageArchive}=await import('/rewrite-engine/legacy-library-stage.mjs');
                const {createEncryptedWorkspaceBackup,reviewWorkspaceRestore}=await import('/rewrite-engine/workspace-backup.mjs');
                const second=structuredClone(p);second.id='browser-second-saved-program';
                const two=JSON.stringify({...JSON.parse(raw),saved:[p,second],history:[{id:'archived-orphan',programId:'deleted-program',date:1000}]});
                localStorage.setItem('wpb:v1',two);
                let db,other;
                const open=()=>openBrowserWorkspaceStore({indexedDB,ownership:owner});
                try{
                    // The actual Data & backup inventory component uses
                    // the same read-only source owner as the migration.
                    const {reviewInitialLegacyTransfer,reviewInitialTransferProgramming}=await import('/rewrite-engine/legacy-app-source.mjs');
                    const {reviewInitialTransferContinuity}=await import('/rewrite-engine/legacy-library-stage.mjs');
                    const {EngineTransferInventory}=await import('/modules/backup-restore-panel.js');
                    const {createElement}=await import('react');
                    const {createRoot}=await import('react-dom/client');
                    const {inspectExistingEngineWorkspace:probeInitial}=await import('/modules/app-storage-ownership.js');
                    const beforeInventory=await probeInitial(indexedDB);
                    const host=document.createElement('div');document.body.append(host);
                    const root=createRoot(host);
                    const readInventory=()=>reviewInitialLegacyTransfer(localStorage,{ownership:owner});
                    const waitInventory=async(predicate,message)=>{
                        const until=performance.now()+10000;
                        while(performance.now()<until){
                            const value=predicate();if(value)return value;
                            await new Promise(r=>setTimeout(r,25));
                        }
                        throw Error(message+' '+host.textContent);
                    };
                    const btn=name=>[...host.querySelectorAll('button')].find(b=>b.textContent===name&&!b.disabled);
                    try{
                        const readProgramming=q=>reviewInitialTransferProgramming(localStorage,{...q,ownership:owner,baseCatalog:api.EXERCISES});
                        const readContinuity=q=>reviewInitialTransferContinuity(localStorage,{...q,ownership:owner,baseCatalog:api.EXERCISES});
                        root.render(createElement(EngineTransferInventory,{readInventory,readProgramming,readContinuity}));
                        (await waitInventory(()=>btn('Review saved training'),'initial transfer inventory')).click();
                        await waitInventory(()=>host.textContent.includes('2 saved training sources · 1 history records'),'inventory counts');
                        check(host.textContent.includes('Current')&&host.textContent.includes('deleted or unknown programs')&&
                            host.textContent.includes('Your current engine stays active until you approve the final upgrade.')&&
                            host.textContent.includes('Reviewing your training does not switch engines.'),'visible current plan, archive and activation boundaries');
                        check(JSON.stringify(await probeInitial(indexedDB))===JSON.stringify(beforeInventory)&&
                            localStorage.getItem('wpb:v1')===two&&localStorage.getItem('wpb:live')===null,
                            'initial readiness review leaves existing database and source untouched');
                        check(btn('Review candidate programming')===undefined,'explicit choices required before candidate review');
                        const change=(field,value)=>{
                            field.value=value;field.dispatchEvent(new Event('change',{bubbles:true}));
                        };
                        const fields=()=>[...host.querySelectorAll('fieldset')];
                        check(fields().length===2,'each source has distinct migration choices');
                        for(let i=0;i<2;i++){
                            change(fields()[i].querySelector('select'),'migrate_suffix');
                            await waitInventory(()=>[...fields()[i].querySelectorAll('select')].filter(el=>!el.closest('details')).length===4,'migration choices rendered');
                            for(const [j,value] of [[1,'include_unstarted'],[2,'upper'],[3,'no']])
                                change(fields()[i].querySelectorAll('select')[j],value);
                        }
                        (await waitInventory(()=>btn('Review candidate programming'),'review candidates')).click();
                        const candidatePanel=await waitInventory(()=>host.querySelector('[data-transfer-programming-review]'),'candidate preview');
                        check(candidatePanel.textContent.includes('2 reviewed · 0 unresolved')&&
                            candidatePanel.textContent.includes('Original week 1')&&candidatePanel.textContent.includes('Original week 2'),
                            'all exact candidate weeks shown '+candidatePanel.textContent);
                        check(JSON.stringify(await probeInitial(indexedDB))===JSON.stringify(beforeInventory)&&
                            localStorage.getItem('wpb:v1')===two,'candidate preview never writes data');
                        const calendarFields=()=>[...host.querySelectorAll('[data-transfer-calendar-choices] fieldset select')];
                        check(calendarFields().length===2&&!btn('Review calendar continuity'),'each plan requires an explicit calendar choice');
                        for(const field of calendarFields())change(field,'flexible');
                        (await waitInventory(()=>btn('Review calendar continuity'),'review next workouts')).click();
                        const calendarPanel=await waitInventory(()=>host.querySelector('[data-transfer-continuity-review]'),'continuity preview');
                        check(calendarPanel.textContent.includes('Next workout continuity verified')&&
                            calendarPanel.textContent.includes('Next original week 1')&&calendarPanel.textContent.includes('Current plan'),
                            'calendar continuity preserves original cursor and current selection '+calendarPanel.textContent);
                        check(JSON.stringify(await probeInitial(indexedDB))===JSON.stringify(beforeInventory)&&
                            localStorage.getItem('wpb:v1')===two,'calendar preview never writes data');
                        const firstInventory=await readInventory();
                        const sourceChoices=firstInventory.sources.map(s=>({kind:s.kind,sourceId:s.id,disposition:'migrate_suffix',
                            currentWeekMode:'include_unstarted',engineRirResolution:'upper',includeWarmups:false}));
                        const reviewed=await readProgramming({inventoryFingerprint:firstInventory.inventoryFingerprint,choices:sourceChoices});
                        const continuityIntent={inventoryFingerprint:firstInventory.inventoryFingerprint,choices:sourceChoices,
                            programmingFingerprint:reviewed.reviewFingerprint,today:'2026-12-05',
                            sourceCalendars:firstInventory.sources.map(s=>({kind:s.kind,sourceId:s.id,mode:'flexible'}))};
                        check((await readContinuity({...continuityIntent,programmingFingerprint:'stale'})).reason===
                            'TRANSFER_PROGRAMMING_REVIEW_STALE','wrong programming approval cannot review continuity');
                        check((await readContinuity({...continuityIntent,sourceCalendars:[]})).reason===
                            'EXACT_CALENDAR_CHOICES_REQUIRED','missing calendar choices rejected');
                        localStorage.setItem('wpb:v1',JSON.stringify({...JSON.parse(two),savedAt:1001}));
                        try{
                            check((await readProgramming({inventoryFingerprint:firstInventory.inventoryFingerprint,choices:sourceChoices})).reason===
                                'LEGACY_LIBRARY_INVENTORY_STALE','stale source prevents preview');
                            check((await readContinuity(continuityIntent)).reason==='LEGACY_LIBRARY_INVENTORY_STALE','stale source prevents calendar approval');
                        }finally{localStorage.setItem('wpb:v1',two);}
                        (await waitInventory(()=>btn('Close readiness review'),'close readiness')).click();
                        await waitInventory(()=>btn('Review saved training'),'closed inventory');
                        const activeSource=JSON.stringify({workoutId:'unfinished-fixture'});
                        localStorage.setItem('wpb:live',activeSource);
                        try{
                            (await waitInventory(()=>btn('Review saved training'),'review active source')).click();
                            await waitInventory(()=>host.textContent.includes('active legacy workout requires resolution'),'active workout blocker visible');
                            check(localStorage.getItem('wpb:live')===activeSource&&localStorage.getItem('wpb:v1')===two,
                                'blocked inventory preserves unfinished workout');
                        }finally{localStorage.removeItem('wpb:live');}
                    }finally{root.unmount();host.remove();}
                    if(verifyStartup){
                        // A canonical fresh document opens the exclusive
                        // review route, not the incumbent application.
                        // Use a populated source here; the lower-level
                        // fixture below continues to use the original two.
                        const measuredAt=Date.parse('2026-11-22T12:00Z');
                        // A completed prior week with exact issued slot
                        // evidence is the only historical source allowed
                        // to calibrate the first remaining workout.
                        const {captureLegacyProgram}=await import('/rewrite-engine/legacy-capture.mjs');
                        const captured=await captureLegacyProgram({program:p,legacyExercises:api.EXERCISES});
                        check(captured.status==='legacy_capture_ready','capture prior week fixture');
                        const [priorWeek,nextWeek]=captured.packet.weeks,firstDay=priorWeek.sessions[0];
                        const candidate=nextWeek.sessions[0].exercises.find(e=>{
                            const prior=firstDay.exercises.find(r=>r.slotId===e.slotId&&r.exerciseId===e.exerciseId&&r.legacyExerciseId===e.legacyExerciseId);
                            return prior&&prior.sets>=e.sets&&prior.resolvedCell.role===e.resolvedCell.role&&
                                prior.resolvedCell.progressionStyle===e.resolvedCell.progressionStyle&&
                                ['double','dynamic','linear','ladder'].includes(e.resolvedCell.progressionStyle)&&
                                !prior.resolvedCell.tech&&!e.resolvedCell.tech&&!prior.resolvedCell.effortProfile&&!e.resolvedCell.effortProfile&&
                                e.exerciseId!=='machine_press'&&typeof e.resolvedCell.reps==='string'&&typeof e.resolvedCell.rir==='string';
                        });
                        check(candidate,'comparable ordinary prior slot fixture');
                        // Use the exact displayed loading convention from
                        // the source definition, not a current stock guess.
                        const saved=p.nextEngine.request;
                        const mode=candidate.projectedPrescription.displayLoadingMode??p.nextEngine.displayLoadingModes?.[candidate.exerciseId]??
                            resolveLoadingMode(candidate.exerciseId,saved.equipment.available,saved.equipment.loading);
                        const calibration=mode==='barbell_total'?45:mode==='smith_total'?10:mode==='dumbbell_per_hand'?25:40;
                        const numericRange=x=>String(x).match(/\d+/g).map(Number);
                        const history=priorWeek.sessions.map((day,i)=>{
                            const slots=day.exercises.map(r=>({legacyId:r.legacyExerciseId,prescription:{
                                schemaVersion:1,exerciseId:r.exerciseId,engineVersion:p.engineSourceVersion,
                                sets:r.sets,reps:r.resolvedCell.reps,rir:r.resolvedCell.rir,rest:r.resolvedCell.rest,
                                role:r.resolvedCell.role,progressionStyle:r.resolvedCell.progressionStyle}}));
                            const selected=i===0?day.exercises.find(e=>e.slotId===candidate.slotId):day.exercises[0];
                            const q=slots[day.exercises.indexOf(selected)].prescription;
                            return {id:'reviewed-prior-day-'+i,programId:p.id,dayId:day.dayId,weekIndex:1,
                                date:measuredAt+i*86400000,unit:'lb',gymId:'migration-gym',
                                issuedRoster:{schemaVersion:1,programId:p.id,dayId:day.dayId,weekIndex:1,slots},
                                perf:{[selected.legacyExerciseId]:{prescription:q,machineInstanceId:'reviewed',attachmentId:'none',loadingMode:mode,
                                    sets:Array.from({length:q.sets},(_,j)=>({done:true,w:calibration,r:Math.max(...numericRange(candidate.resolvedCell.reps)),
                                        rir:Math.max(...numericRange(candidate.resolvedCell.rir)),rirReported:true,workingSetIndex:j}))}}};
                        });
                        const historyCount=history.length+1;
                        check(api.nextSessionCursor(p,history).weekIndex===2,'prior completed week advances incumbent cursor');
                        // A separate non-current saved program retains
                        // manually authored RIR and positional effort.
                        const advanced=structuredClone(second);
                        const {markUserPrescriptionOverride}=await import('/modules/next-engine/shell-projection.js');
                        const advancedDay=advanced.days[0],manualSlot=advancedDay.id+':0';
                        advanced.overrides[manualSlot]=markUserPrescriptionOverride(advanced.overrides[manualSlot],'rir','1–3');
                        const effortSlot=nextWeek.sessions[0].exercises.find(e=>e.slotId!==manualSlot&&e.sets>=2&&
                            ['hypertrophy_isolation','hypertrophy_compound'].includes(e.resolvedCell.role)&&!e.protected);
                        check(effortSlot,'compatible positional effort slot');
                        advanced.nextWeekPrescriptions[effortSlot.slotId][2].rir=[1,3];
                        advanced.nextWeekPrescriptions[effortSlot.slotId][2].effortProfile='progressive_rir_v1';
                        const reviewSource=JSON.stringify({...JSON.parse(two),saved:[p,advanced],history:[...JSON.parse(two).history,...history],bodyweight:'190',sex:'male',birth:'1990-12-02',birthEst:false,
                            measurements:{waist:[{date:measuredAt,v:32}]},
                            injuryLog:[{id:'migration-injury',part:'biceps',region:'elbow',level:'sharp',impact:'reduce',side:'right',at:100,adjustments:[]}],
                            activeGymId:'migration-gym',gyms:[{id:'migration-gym',name:'Migration fixture gym',
                                equipment:config.equipment,limitUnit:'lb',inventory:{dumbbell:[5,10,15,20,25,35,50]},
                                barWeights:{unit:'lb',barbell:35,smith:0},platePairs:{lb:{45:2,25:2,5:2}},
                                machineVariants:{'machine-press':{defaultId:'A',legacyHistoryMachineId:'B',instances:[
                                    {id:'A',label:'A',active:true,loading:{increment:5}},{id:'B',label:'B',active:true}]}}}]});
                        localStorage.setItem('wpb:v1',reviewSource);
                        await owner.release();
                        const frame=document.createElement('iframe');
                        frame.style.cssText='position:absolute;inset:0;width:393px;height:852px;border:0';
                        frame.src='/startup/index.html#engine-transfer-review';document.body.append(frame);
                        const waitFrame=async(predicate,message)=>{
                            const until=performance.now()+20000;
                            while(performance.now()<until){
                                const doc=frame.contentDocument,win=frame.contentWindow;
                                if(win?.__pursuitBootError)throw Error(win.__pursuitBootError);
                                const value=win?.__pursuitMounted&&predicate(doc);
                                if(value)return value;
                                await new Promise(r=>setTimeout(r,30));
                            }
                            throw Error(message+' '+frame.contentDocument?.body?.textContent?.slice(-1200));
                        };
                        try{
                            await waitFrame(doc=>doc.querySelector('[data-exclusive-transfer-review]'),'canonical exclusive transfer review');
                            check(!frame.contentDocument.querySelector('[data-view-frame]'),'incumbent application never mounted');
                            // Import the singleton into the canonical
                            // review document to prove it cannot write.
                            const incumbentSingleton=await frame.contentWindow.eval("import('/startup/modules/app-storage-ownership.js').then(m=>m.appStorageOwnership)");
                            check(!incumbentSingleton.writable(),'private review lock does not grant incumbent writer access');
                            const bootstrap=await frame.contentWindow.eval("import('/startup/rewrite-engine/browser-training-bootstrap.mjs')");
                            const competingReview=await bootstrap.openExclusiveTransferReview({storage:localStorage,indexedDB,locks:navigator.locks,baseCatalog:api.EXERCISES});
                            check(competingReview.reason==='APP_STORAGE_BUSY','second review cannot acquire the exclusive lock');
                            const competing=createAppStorageOwnership(navigator.locks);
                            try{
                                let refused=false;
                                try{await competing.acquire();}catch(e){refused=e.code==='APP_STORAGE_BUSY';}
                                check(refused,'exclusive transfer review holds origin lock');
                            }finally{await competing.release();}
                            const readButton=()=>[...frame.contentDocument.querySelectorAll('button')].find(b=>b.textContent==='Review saved training'&&!b.disabled);
                            (await waitFrame(readButton,'canonical review button')).click();
                            await waitFrame(doc=>doc.body.textContent.includes('2 saved training sources · '+historyCount+' history records'),'canonical transfer inventory');
                            check(localStorage.getItem('wpb:v1')===reviewSource&&JSON.stringify(await probeInitial(indexedDB))===JSON.stringify(beforeInventory),
                                'exclusive route leaves source and database untouched');
                            // Leave the isolated route without executing
                            // incumbent autosave in this migration fixture.
                            const back=[...frame.contentDocument.querySelectorAll('button')].find(b=>b.textContent==='Return to current training');
                            check(back&&!back.disabled,'return to training is available');
                            const changeField=(field,value)=>{
                                const win=frame.contentWindow,proto=field.tagName==='SELECT'?win.HTMLSelectElement.prototype:win.HTMLInputElement.prototype;
                                Object.getOwnPropertyDescriptor(proto,'value').set.call(field,value);
                                field.dispatchEvent(new win.Event(field.tagName==='SELECT'?'change':'input',{bubbles:true}));
                            };
                            const click=async name=>{
                                (await waitFrame(doc=>[...doc.querySelectorAll('button')].find(b=>b.textContent===name&&!b.disabled),name)).click();
                            };
                            for(let i=0;i<2;i++){
                                const field=await waitFrame(doc=>doc.querySelectorAll('[data-engine-transfer-inventory] fieldset')[i],'source choice');
                                changeField(field.querySelector('select'),'migrate_suffix');
                                const expanded=await waitFrame(doc=>{const f=doc.querySelectorAll('[data-engine-transfer-inventory] fieldset')[i];
                                    return f&&[...f.querySelectorAll('select')].filter(el=>!el.closest('details')).length===4?f:null;},'source detail choices');
                                for(const [j,value] of [[1,'include_unstarted'],[2,'upper'],[3,'no']])changeField(expanded.querySelectorAll('select')[j],value);
                            }
                            await click('Review candidate programming');
                            await waitFrame(doc=>doc.querySelector('[data-transfer-programming-review]')?.textContent.includes('1 reviewed · 1 unresolved'),'advanced saved prescription refuses implicit conversion');
                            const advancedField=()=>frame.contentDocument.querySelectorAll('[data-engine-transfer-inventory] fieldset')[1];
                            for(const name of ['Preserve manually authored RIR ranges','Review saved progressive RIR effort profiles']){
                                const input=[...advancedField().querySelectorAll('label')].find(l=>l.textContent.includes(name))?.querySelector('input[type="checkbox"]');
                                check(input,'advanced review choice '+name);input.click();
                                await new Promise(r=>setTimeout(r,30));
                            }
                            await click('Review candidate programming');
                            const advancedReview=await waitFrame(doc=>doc.querySelector('[data-preserved-advanced-representations]'),'advanced representation review');
                            check(advancedReview.textContent.includes('manual RIR range: [1,3]')&&advancedReview.textContent.includes('progressive RIR profile:'),
                                'manual and positional effort visibly preserved');
                            await waitFrame(doc=>doc.querySelector('[data-transfer-calendar-choices]'),'calendar choices');
                            for(const field of frame.contentDocument.querySelectorAll('[data-transfer-calendar-choices] fieldset select'))changeField(field,'flexible');
                            await click('Review calendar continuity');
                            await click('Review saved settings');
                            const automaticSettings=await waitFrame(doc=>doc.querySelector('[data-compact-upgrade-review] [data-initial-transfer-settings]'),'automatic settings after explicit programming choices');
                            check(automaticSettings.textContent.includes('Your saved settings')&&automaticSettings.querySelector('[data-deferred-stock-summary]')&&
                                !automaticSettings.querySelector('[data-transfer-machine]')&&automaticSettings.querySelector('[data-profile-exception-review]'),
                                'manual programming review still uses compact automatic equipment settings; only missing measurement unit needs attention');
                            console.log('REWRITE_MANUAL_PROGRAMMING_AUTOMATIC_SETTINGS',JSON.stringify({compact:true,technicalFormsUnmounted:true,profileExceptionOnly:true}));
                            await click('Configure equipment manually instead');
                            const settings=await waitFrame(doc=>{const p=doc.querySelector('[data-initial-transfer-settings]');return p?.querySelector('[data-transfer-gym]')?p:null;},'explicit manual settings review');
                            check(settings.textContent.includes('Migration fixture gym')&&settings.textContent.includes('1 saved injury records')&&
                                settings.textContent.includes('1 measurements'),'populated source settings explicitly shown');
                            const labeled=(scope,name)=>[...scope.querySelectorAll('label')].find(l=>l.textContent.startsWith(name))?.querySelector('input,select');
                            const settingsScope=()=>frame.contentDocument.querySelector('[data-initial-transfer-settings]');
                            const setLabel=async(scope,name,value)=>{
                                const input=await waitFrame(()=>labeled(scope(),name),'field '+name);
                                changeField(input,value);
                                await new Promise(r=>setTimeout(r,20));
                            };
                            const gymScope=()=>settingsScope().querySelector('[data-transfer-gym]');
                            await setLabel(settingsScope,'Preserve injury history','yes');
                            await setLabel(settingsScope,'Preserve profile and history','yes');
                            await click('Review complete transfer');
                            await waitFrame(doc=>[...doc.querySelectorAll('[data-initial-transfer-settings] [role="alert"]')].some(n=>
                                n.textContent.includes('Choose the units for the saved weigh-ins or measurements shown below.')),'missing historical unit refusal');
                            await setLabel(settingsScope,'waist ','in');
                            const newStock=await waitFrame(()=>[...gymScope().querySelectorAll('details')].find(d=>d.querySelector('summary')?.textContent==='Add actual available load inventory'),'add stock');
                            newStock.open=true;
                            const stockScope=()=>newStock;
                            await setLabel(stockScope,'Inventory name','Reviewed stack');
                            await setLabel(stockScope,'Inventory type','grid');
                            await setLabel(stockScope,'Weight unit','lb');
                            await setLabel(stockScope,'Minimum','5');
                            await setLabel(stockScope,'Maximum','100');
                            await setLabel(stockScope,'Increment','5');
                            await click('Add reviewed inventory');
                            const machine=()=>gymScope().querySelector('[data-transfer-machine="machine-press"]');
                            await setLabel(machine,'Canonical movement','machine_press');
                            const stack=await waitFrame(()=>[...machine().querySelector('[data-transfer-machine-variant="A"] select').options].find(o=>o.textContent.startsWith('Reviewed stack'))?.value,'new stack option');
                            for(const variant of ['A','B']){
                                const scope=()=>machine().querySelector('[data-transfer-machine-variant="'+variant+'"]');
                                await setLabel(scope,'Actual inventory',stack);
                                await setLabel(scope,'Attachment ID','none');
                            }
                            const shared=()=>gymScope().querySelector('[data-shared-stock-review]');
                            shared().open=true;
                            const free=()=>[...gymScope().querySelectorAll('[data-transfer-movement][data-transfer-load-conventions="barbell_total"]')];
                            if(free().length){
                                await setLabel(shared,'Load convention','barbell_total');
                                await setLabel(shared,'Verified shared inventory','bar:barbell');
                                await setLabel(shared,'Shared physical equipment name','Fixture barbell');
                                await setLabel(shared,'Shared attachment ID','none');
                                await click('Assign reviewed shared stock');
                                await waitFrame(()=>free().every(n=>n.querySelector('select').value==='bar:barbell'),'shared stock assigned only to matching movements');
                            }
                            for(const movement of [...gymScope().querySelectorAll('[data-transfer-movement]')]){
                                const movementId=movement.getAttribute('data-transfer-movement'),convention=movement.getAttribute('data-transfer-load-conventions');
                                const scope=()=>gymScope().querySelector('[data-transfer-movement="'+movementId+'"]');
                                if(scope().querySelector('select').value)continue;
                                const stockId=convention==='barbell_total'?'bar:barbell':convention==='smith_total'?'bar:smith':
                                    convention==='dumbbell_per_hand'?'rack:dumbbell':stack;
                                await setLabel(scope,'Actual inventory',stockId);
                                await setLabel(scope,'Physical equipment name','Fixture '+movementId);
                                await setLabel(scope,'Attachment ID','none');
                            }
                            await click('Review complete transfer');
                            await waitFrame(doc=>doc.querySelector('[data-initial-assembly-review]'),'actual assembly review');
                            check(await probeInitial(indexedDB)===null&&localStorage.getItem('wpb:v1')===reviewSource,'assembly review is read only');
                            await click('Cancel complete review');
                            await waitFrame(doc=>!doc.querySelector('[data-initial-assembly-review]'),'cancel complete review');
                            check(await probeInitial(indexedDB)===null,'cancelled review never initializes storage');
                            await click('Review complete transfer');
                            await click('Save and review activation');
                            await waitFrame(doc=>doc.querySelector('[data-saved-initial-transfer-recovery]'),'saved candidate opens cold recovery');
                            const assembled=await probeInitial(indexedDB);
                            check(assembled?.initialTransferAssembly&&assembled.plans.length===2&&assembled.engineAuthority===undefined&&
                                localStorage.getItem('wpb:v1')===reviewSource,'actual complete reviewed save preserves original source');
                            const savedAdvanced=assembled.plans.find(plan=>plan.weeks.some(w=>w.sessions.some(s=>s.exercises.some(e=>e.prescription.legacyEffortProfile))));
                            check(savedAdvanced&&savedAdvanced.weeks.some(w=>w.sessions.some(s=>s.exercises.some(e=>e.slotId===manualSlot&&
                                JSON.stringify(e.prescription.manualRirRange)===JSON.stringify([1,3])&&e.prescription.ownership.rir==='user')))&&
                                savedAdvanced.weeks.some(w=>w.sessions.some(s=>s.exercises.some(e=>e.slotId===effortSlot.slotId&&
                                    e.prescription.legacyEffortProfile?.profile==='progressive_rir_v1'))),'atomic saved candidate preserves reviewed manual and positional effort');
                            const importedGym=assembled.gymRegistry?.gyms.find(g=>g.id==='migration-gym');
                            check(importedGym?.stocks.find(s=>s.id==='bar:smith')?.inventory.barWeight===0&&
                                importedGym.movements.find(m=>m.exerciseId==='machine_press')?.legacyHistoryMachineId==='B'&&
                                importedGym.movements.find(m=>m.exerciseId==='machine_press')?.defaultId==='A'&&
                                assembled.profileEvents.some(e=>e.type==='body_measurement'&&e.value.measurement.unit==='in')&&
                                assembled.injuryEvents.length===1,'rendered transfer retains exact gym identities, units and injury history');
                            check(!frame.contentDocument.querySelector('[data-view-frame]'),'saved candidate never mounts incumbent');
                            const {ENGINE_AUTHORITY_FENCE_KEY,ENGINE_WORKSPACE_DB}=await import('/modules/app-storage-ownership.js');
                            const activation=await waitFrame(doc=>doc.querySelector('[data-initial-activation-review]'),'automatic read-only activation review after save');
                            check(activation.textContent.includes('Current plan:')&&activation.textContent.includes('Next workout:')&&
                                activation.textContent.includes('2 training plans · '+historyCount+' archived history records'),'review shows exact current plan and next workout');
                            check(localStorage.getItem(ENGINE_AUTHORITY_FENCE_KEY)===null&&
                                JSON.stringify(await probeInitial(indexedDB))===JSON.stringify(assembled),'activation preview does not write authority');
                            await click('Cancel activation review');
                            await waitFrame(doc=>!doc.querySelector('[data-initial-activation-review]'),'cancel activation review');
                            check(localStorage.getItem(ENGINE_AUTHORITY_FENCE_KEY)===null&&
                                JSON.stringify(await probeInitial(indexedDB))===JSON.stringify(assembled),'activation cancellation preserves inactive candidate');
                            await click('Review engine activation');
                            await click('Activate reviewed engine');
                            const first=await waitFrame(doc=>doc.querySelector('[data-next-session]'),'actual reviewed activation opens replacement Home');
                            const activated=await probeInitial(indexedDB);
                            check(activated.engineAuthority?.owner==='rewrite'&&activated.revision===assembled.revision+1&&
                                activated.engineAuthority.operationId.startsWith('activate:')&&
                                JSON.stringify(activated.initialTransferAssembly)===JSON.stringify(assembled.initialTransferAssembly)&&
                                localStorage.getItem('wpb:v1')===reviewSource&&localStorage.getItem(ENGINE_AUTHORITY_FENCE_KEY)!==null,
                                'exact activation changes authority only');
                            const selected=activated.plans.find(p=>p.id===activated.legacyLibraryMaterialization.selectedPlanId);
                            const {calendarToday}=await import('/rewrite-engine/training-calendar.mjs');
                            const now=new Date(),today=[now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-');
                            const due=calendarToday(selected,today);
                            check(first.dataset.nextSession===due.next.dayId,'actual next workout matches approved calendar');
                            await click('Start workout');
                            const form=await waitFrame(doc=>[...doc.querySelectorAll('form')].find(f=>f.querySelector('[name="sessionDuration"]')),'first replacement workout equipment');
                            const next=selected.weeks.find(w=>w.id===due.next.weekId).sessions.find(s=>s.dayId===due.next.dayId);
                            const {resolveLoadInventory}=await import('/rewrite-engine/load-inventory.mjs');
                            const calibrated=next.exercises.find(e=>e.slotId===candidate.slotId);
                            check(calibrated&&selected.legacyCurrentWeekBoundary===undefined,'first remaining week contains archived comparable slot');
                            const archivedField=()=>[...form.querySelectorAll('input[type="number"]')].find(x=>x.name===calibrated.slotId);
                            const archivedScope=()=>archivedField().closest('div');
                            const archivedButton=()=>[...archivedScope().querySelectorAll('button')].find(b=>b.textContent==='Review archived starting load'&&!b.disabled);
                            (await waitFrame(archivedButton,'review actual archived starting load')).click();
                            const historicalReview=await waitFrame(doc=>doc.querySelector('[data-archived-load-review]'),'historical calibration review');
                            check(historicalReview.textContent.includes('Recorded comparable load: '+calibration+' lb'),'review holds observed load');
                            await click('Keep manual calibration');
                            await waitFrame(doc=>!doc.querySelector('[data-archived-load-review]'),'cancel archived calibration');
                            check(archivedField().value===''&&JSON.stringify(await probeInitial(indexedDB))===JSON.stringify(activated),'archived review cancel changes no training');
                            (await waitFrame(archivedButton,'review historical load again')).click();
                            await click('Use reviewed starting load');
                            await waitFrame(()=>Number(archivedField().value)===calibration,'explicit archived load applied to starting input');
                            check(JSON.stringify(await probeInitial(indexedDB))===JSON.stringify(activated),'accepting archived load only prepares calibration');
                            for(const e of next.exercises){
                                if(e.slotId===calibrated.slotId)continue;
                                const m=importedGym.movements.find(m=>m.exerciseId===e.exerciseId);
                                const variant=m.variants.find(v=>v.id===m.defaultId);
                                const inventory=importedGym.stocks.find(s=>s.id===variant.stockId).inventory;
                                const available=resolveLoadInventory(inventory).loads;
                                const load=available.find(n=>n>0)??available[0];
                                const field=[...form.querySelectorAll('input[type="number"]')].find(x=>x.name===e.slotId);
                                check(field,'exact reviewed equipment binding for '+e.slotId);
                                changeField(field,String(load/100));
                            }
                            await click('Review prescribed sets');
                            const firstPreview=await waitFrame(doc=>doc.querySelector('[data-preview-row]'),'first workout prescribed targets');
                            check(firstPreview&&JSON.stringify(await probeInitial(indexedDB))===JSON.stringify(activated),
                                'workout preview preserves active workspace before start');
                            await click('Start reviewed workout');
                            await waitFrame(doc=>doc.querySelector('[data-row-id]'),'first actual issued workout');
                            const started=await probeInitial(indexedDB);
                            check(started.activeWorkout?.rows.filter(r=>r.kind==='working'&&r.identity.slotId===calibrated.slotId).every(r=>r.target.load===calibration)&&
                                started.activeWorkout.rows.some(r=>r.kind==='working'&&r.identity.slotId===calibrated.slotId),
                                'first migrated workout preserves reviewed actual load without an invented increase');
                            check(started.activeWorkout&&started.activeWorkout.issuance.planId===selected.id&&
                                started.activeWorkout.rows.filter(r=>r.kind==='working').length===next.exercises.reduce((n,e)=>n+e.sets,0)&&
                                localStorage.getItem('wpb:v1')===reviewSource,
                                'actual issued first workout matches remaining saved prescription and preserves original source');
                            // This is a disposable browser fixture, not a
                            // production rollback. Remove the active test
                            // document before resetting its isolated DB.
                        }finally{
                            frame.remove();
                            const until=performance.now()+5000;
                            while(true){
                                try{await owner.acquire();break;}
                                catch(error){if(error.code!=='APP_STORAGE_BUSY'||performance.now()>until)throw error;
                                    await new Promise(r=>setTimeout(r,30));}
                            }
                        }
                        check(localStorage.getItem('wpb:v1')===reviewSource&&localStorage.getItem('wpb:live')===null,
                            'closing exclusive route preserves incumbent source and releases lock');
                        // Only disposable test data in this isolated
                        // browser context is reset for the independent
                        // lower-level fixture. Production has no rollback.
                        const {ENGINE_AUTHORITY_FENCE_KEY,ENGINE_WORKSPACE_DB}=await import('/modules/app-storage-ownership.js');
                        await new Promise((resolve,reject)=>{
                            const reset=indexedDB.deleteDatabase(ENGINE_WORKSPACE_DB);
                            reset.onsuccess=resolve;reset.onerror=()=>reject(reset.error);
                            reset.onblocked=()=>reject(Error('disposable activation fixture reset blocked'));
                        });
                        localStorage.removeItem(ENGINE_AUTHORITY_FENCE_KEY);
                        check(await probeInitial(indexedDB)===null,'disposable activation fixture reset');
                        localStorage.setItem('wpb:v1',two);
                    }
                    db=await open();check(await db.initializeEmpty({accepted:true}),'initialize full-library staging workspace');
                    other=await open();
                    const binding={legacyMigration:{storage:localStorage,ownership:owner,baseCatalog:api.EXERCISES}};
                    const controller=createBrowserTrainingController(db,binding),concurrent=createBrowserTrainingController(other,binding);
                    const inventory=await controller.inspectLegacyLibrary();
                    check(inventory.status==='legacy_library_inventory_ready'&&inventory.packet.history.deletedOrUnknownSource===1,JSON.stringify(inventory));
                    const requests=[p,second].map((program,i)=>({kind:'program',sourceId:program.id,newPlanId:'batch-migrated-'+i,
                        currentWeekMode:'include_unstarted',targetPolicyVersion:'rewrite-v1',engineRirResolution:'upper',
                        preferences:{includeWarmups:false,split:program.config.split}}));
                    const opts={inventory,requests};
                    const review=await controller.reviewLegacyLibraryStage(opts);
                    check(review.status==='library_stage_review',JSON.stringify(review));
                    const command={...opts,review,approval:{accepted:true,fingerprint:review.approvalFingerprint},operationId:'batch-browser-stage'};
                    const writes=await Promise.all([controller.acceptLegacyLibraryStage(command),concurrent.acceptLegacyLibraryStage(command)]);
                    check(writes.filter(r=>r.status==='library_stage_committed').length===1&&
                        writes.filter(r=>r.status==='library_stage_already_applied').length===1,JSON.stringify(writes.map(r=>[r.status,r.reason])));
                    const saved=await db.read();
                    check(saved.revision===1&&saved.plans.length===0&&saved.activeWorkout===null&&saved.history.length===0,'no activation or fabricated receipts');
                    check(saved.legacyLibraryStage.archive.store===two&&saved.legacyLibraryStage.batch.results.length===2&&
                        await verifyLibraryStageArchive(saved),'full original archive and two candidates');
                    db.close();other.close();other=null;db=await open();
                    const reopened=await db.read();
                    check(JSON.stringify(reopened)===JSON.stringify(saved)&&await verifyLibraryStageArchive(reopened),'exact cold reopen');
                    const rebound=createBrowserTrainingController(db,binding);
                    const stagedView=await rebound.readLegacyLibraryStage();
                    check(stagedView.status==='library_stage_view_ready'&&stagedView.sourceCurrent===true&&stagedView.activationBlocked===true,'bound stage view');
                    const archived=await rebound.readArchivedHistory({programId:'deleted-program'});
                    check(archived.status==='archived_history_ready'&&archived.records[0]?.record.id==='archived-orphan','archived history view');
                    const pass='browser full library archive test';
                    const backup=await createEncryptedWorkspaceBackup(reopened,pass);
                    check(backup.status==='encrypted_backup_ready',JSON.stringify(backup));
                    const restore=await reviewWorkspaceRestore({revision:0,plans:[]},backup.backup,pass);
                    check(restore.status==='workspace_restore_review'&&restore.proposal.after.stagedLegacySources===2,JSON.stringify(restore));
                    check(localStorage.getItem('wpb:v1')===two&&localStorage.getItem('wpb:live')===null,'original source unchanged');
                    const today='2026-12-05',calendarChoices=requests.map(q=>({planId:q.newPlanId,mode:'flexible'}));
                    const continuity=await rebound.reviewLegacyCutover({requests,today,calendarChoices});
                    check(continuity.status==='library_cutover_continuity_review'&&continuity.mayActivate===false,JSON.stringify(continuity));
                    check(continuity.proposal.selectedPlanId===requests[0].newPlanId,'selected migrated plan preserved');
                    // This process runs in a disposable browser context on
                    // loopback, not the production app origin. Exercise
                    // the approved materialization transaction and receipt.
                    const materialize={requests,today,calendarChoices,review:continuity,
                        approval:{accepted:true,fingerprint:continuity.reviewFingerprint},operationId:'library-browser-materialize'};
                    const refused=await rebound.materializeReviewedLegacyLibrary({...materialize,approval:{accepted:false}});
                    check(refused.reason==='EXACT_LIBRARY_MATERIALIZATION_APPROVAL_REQUIRED','materialization requires explicit approval');
                    const materialized=await rebound.materializeReviewedLegacyLibrary(materialize);
                    check(materialized.status==='library_materialized'&&materialized.mayActivate===false,JSON.stringify(materialized));
                    check((await rebound.materializeReviewedLegacyLibrary(materialize)).status==='library_materialization_already_applied',
                        'materialization retry is idempotent');
                    check(materialized.workspace.revision===reopened.revision+1&&
                        JSON.stringify(materialized.workspace.plans)===JSON.stringify(continuity.proposal.plans),'exact reviewed library');
                    const receipt=await rebound.readLegacyLibraryMaterialization();
                    check(receipt.status==='library_materialization_ready'&&receipt.receipt.selectedPlanId===continuity.proposal.selectedPlanId,
                        'durable migration receipt');
                    const {ENGINE_AUTHORITY_FENCE_KEY,incumbentAuthorityAvailable,reviewIncumbentStartup}=await import('/modules/app-storage-ownership.js');
                    const {reviewBrowserEngineHandoff,reviewPendingBrowserEngineHandoff,commitBrowserEngineHandoff,resolveBrowserEngineAuthority}=await import('/rewrite-engine/browser-engine-authority.mjs');
                    const initialMaterialized=await db.read();
                    const edited=structuredClone(initialMaterialized);edited.revision++;
                    check((await reviewBrowserEngineHandoff(edited,localStorage,owner,{operationId:'browser-authority'})).reason===
                        'MATERIALIZED_LIBRARY_CHANGED_BEFORE_HANDOFF','later workspace revision cannot claim initial handoff');
                    check((await reviewPendingBrowserEngineHandoff(initialMaterialized,localStorage,owner)).reason===
                        'ENGINE_AUTHORITY_FENCE_MISSING','pending review cannot initiate a handoff');
                    const handoffReview=await reviewBrowserEngineHandoff(initialMaterialized,localStorage,owner,{operationId:'browser-authority'});
                    check(handoffReview.status==='engine_handoff_review',JSON.stringify(handoffReview));
                    const handoff={operationId:'browser-authority',review:handoffReview,
                        approval:{accepted:true,fingerprint:handoffReview.approvalFingerprint}};
                    check((await commitBrowserEngineHandoff(db,localStorage,owner,{...handoff,approval:{accepted:false}})).reason===
                        'EXACT_ENGINE_HANDOFF_APPROVAL_REQUIRED','handoff requires consent');
                    check(incumbentAuthorityAvailable(localStorage),'no fence before approval');
                    const startup=()=>reviewIncumbentStartup({storage:localStorage,indexedDB,ownership:owner});
                    const {openAuthorizedRewriteTraining,openFencedRewriteRoute}=await import('/rewrite-engine/browser-training-bootstrap.mjs');
                    const route=()=>openFencedRewriteRoute({storage:localStorage,indexedDB,locks:navigator.locks});
                    check((await route()).reason==='ENGINE_AUTHORITY_FENCE_MISSING','unassigned replacement route refused');
                    const openAuthorized=()=>openAuthorizedRewriteTraining({storage:localStorage,indexedDB,ownership:owner});
                    check(!(await openAuthorized()).allowRewrite,'unassigned rewrite bootstrap refused');
                    check((await startup()).status==='incumbent_startup_ready','staged workspace does not claim incumbent startup');
                    // Simulate the document losing its lease during the second
                    // source fingerprint (after the fresh handoff review).
                    // The real staged workspace and source must remain untouched.
                    let leaseValid=true,sourceReads=0,casAttempts=0;
                    const revokedOwner={require:()=>owner.require(),writable:()=>leaseValid&&owner.writable()};
                    const revokingStorage={
                        getItem(key){
                            const value=localStorage.getItem(key);
                            if(key==='wpb:live'&&++sourceReads===2)leaseValid=false;
                            return value;
                        },
                        setItem:(key,value)=>localStorage.setItem(key,value)
                    };
                    const revoked=await commitBrowserEngineHandoff({
                        read:()=>db.read(),compareAndSwap:async()=>{casAttempts++;return false;}
                    },revokingStorage,revokedOwner,handoff);
                    check(revoked.reason==='ENGINE_AUTHORITY_LEASE_REQUIRED'&&sourceReads>=2&&casAttempts===0&&
                        incumbentAuthorityAvailable(localStorage),'lease lost during source hash cannot write a fence or attempt CAS');
                    check((await db.read()).revision===materialized.workspace.revision,'revoked handoff preserves materialized revision');
                    // Interrupt only the database commit after the durable
                    // fence write. Recovery must refuse both training owners.
                    const interrupted=await commitBrowserEngineHandoff({read:()=>db.read(),compareAndSwap:async()=>false},
                        localStorage,owner,handoff);
                    check(interrupted.reason==='ENGINE_AUTHORITY_HANDOFF_INCOMPLETE'&&!incumbentAuthorityAvailable(localStorage),
                        'interrupted handoff fences legacy');
                    const pending=await resolveBrowserEngineAuthority(await db.read(),localStorage,owner);
                    check(!pending.allowLegacy&&!pending.allowRewrite,'interrupted handoff blocks both owners');
                    check((await startup()).reason==='ENGINE_AUTHORITY_FENCE_PRESENT','incumbent startup fenced before CAS');
                    // Lose the original in-memory review and reopen the
                    // actual database. Recover only the exact saved approval.
                    db.close();await owner.release();await owner.acquire();db=await open();
                    const pendingReview=await reviewPendingBrowserEngineHandoff(await db.read(),localStorage,owner);
                    check(pendingReview.status==='engine_handoff_review'&&
                        pendingReview.approvalFingerprint===handoffReview.approvalFingerprint,'cold handoff review recovers exact saved approval');
                    const changedFence=JSON.parse(localStorage.getItem(ENGINE_AUTHORITY_FENCE_KEY));
                    const wrongStorage={getItem:key=>key===ENGINE_AUTHORITY_FENCE_KEY?
                        JSON.stringify({...changedFence,approvalFingerprint:'0'.repeat(64)}):localStorage.getItem(key)};
                    check((await reviewPendingBrowserEngineHandoff(await db.read(),wrongStorage,owner)).status===
                        'engine_authority_unresolved','incorrect saved approval cannot resume transfer');
                    const resumed={operationId:pendingReview.proposal.operationId,review:pendingReview,
                        approval:{accepted:true,fingerprint:pendingReview.approvalFingerprint}};
                    // Exercise actual startup recovery rather than a direct
                    // transaction retry in the finalized application rehearsal.
                    if(verifyStartup){
                        const before=await db.read(),marker=localStorage.getItem(ENGINE_AUTHORITY_FENCE_KEY);
                        db.close();await owner.release();
                        const frame=document.createElement('iframe');
                        frame.style.cssText='position:absolute;inset:0;width:393px;height:852px;border:0';
                        frame.src='/startup/index.html';document.body.append(frame);
                        const wait=async(predicate,message)=>{
                            const until=performance.now()+20000;
                            while(performance.now()<until){
                                const doc=frame.contentDocument,win=frame.contentWindow;
                                if(win?.__pursuitBootError)throw Error(win.__pursuitBootError);
                                const value=win?.__pursuitMounted&&predicate(doc);
                                if(value)return value;
                                await new Promise(r=>setTimeout(r,30));
                            }
                            throw Error(message+' '+frame.contentDocument?.body?.textContent?.slice(-1800));
                        };
                        const button=name=>doc=>[...doc.querySelectorAll('button')].find(b=>b.textContent.trim()===name&&!b.disabled);
                        const {inspectExistingEngineWorkspace}=await import('/modules/app-storage-ownership.js');
                        try{
                            (await wait(button('Review interrupted transfer'),'startup recovery available')).click();
                            await wait(button('Finish reviewed transfer'),'exact transfer reviewed');
                            check(frame.contentDocument.querySelector('[data-engine-transfer-review]')?.textContent.includes('2 training plans and 1 archived history records'),
                                'review shows exact migrated inventory counts');
                            check(JSON.stringify(await inspectExistingEngineWorkspace(indexedDB))===JSON.stringify(before)&&
                                localStorage.getItem(ENGINE_AUTHORITY_FENCE_KEY)===marker,'review does not change workspace or marker');
                            (await wait(button('Cancel review'),'cancel transfer review')).click();
                            await wait(button('Review interrupted transfer'),'review cancelled');
                            check(JSON.stringify(await inspectExistingEngineWorkspace(indexedDB))===JSON.stringify(before),'cancel does not complete transfer');
                            (await wait(button('Review interrupted transfer'),'review again')).click();
                            (await wait(button('Finish reviewed transfer'),'confirm exact transfer')).click();
                            await wait(doc=>doc.querySelector('[data-next-session]')?.getAttribute('data-next-session')===p.days[0].id,'recovered replacement route');
                            check(!frame.contentDocument.querySelector('.wpb-storage-gate')&&localStorage.getItem('wpb:v1')===two&&
                                localStorage.getItem(ENGINE_AUTHORITY_FENCE_KEY)===marker,'confirmed recovery mounts replacement and preserves source and marker');
                        }finally{
                            frame.remove();
                            const until=performance.now()+5000;
                            while(true){
                                try{await owner.acquire();break;}
                                catch(error){if(error.code!=='APP_STORAGE_BUSY'||performance.now()>until)throw error;
                                    await new Promise(r=>setTimeout(r,30));}
                            }
                            db=await open();
                        }
                        const recovered=await resolveBrowserEngineAuthority(await db.read(),localStorage,owner);
                        check(recovered.status==='rewrite_authority_ready'&&recovered.receipt.approvalFingerprint===pendingReview.approvalFingerprint,
                            'canonical recovery completed exact original approval');
                    }else{
                        const committed=await commitBrowserEngineHandoff(db,localStorage,owner,resumed);
                        check(committed.status==='engine_handoff_committed'&&committed.allowRewrite&&!committed.allowLegacy,JSON.stringify(committed));
                    }
                    check((await commitBrowserEngineHandoff(db,localStorage,owner,handoff)).status==='engine_handoff_already_applied','handoff retry');
                    const authorized=await openAuthorized();
                    check(authorized.status==='rewrite_bootstrap_ready'&&authorized.selectedPlanId===continuity.proposal.selectedPlanId,'authorized replacement bootstrap');
                    const training=authorized.controller;
                    const planId=authorized.selectedPlanId,view=await training.readView({planId,today});
                    check(view.status==='training_view_ready'&&view.canStart&&view.nextSession.session.dayId===p.days[0].id,'correct migrated workout');
                    const start={expectedWorkspaceRevision:view.workspaceRevision,expectedPlanRevision:view.planRevision,
                        planId,today,sessionId:view.calendar.next.id,workoutId:'library-rehearsal-workout',
                        issuedAt:Date.parse(today+'T00:00:00Z'),equipment:view.nextSession.session.exercises.map(e=>({
                            slotId:e.slotId,gymId:'fixture-gym',equipmentInstanceId:'fixture-'+e.exerciseId,
                            attachmentId:'none',inventory:{kind:'exact',unit:'lb',loads:[20,40,45]},calibrationLoad:40}))};
                    const issued=await training.start(start);
                    check(issued.status==='training_ready',JSON.stringify(issued));
                    let running=await db.read();
                    const rowCount=running.activeWorkout.rows.length;
                    check(rowCount===view.nextSession.session.exercises.reduce((n,e)=>n+e.sets,0),'issued exact working sets');
                    const commandFor=(w,type,extra={})=>({expectedWorkspaceRevision:w.revision,today,event:{
                        id:w.activeWorkout.workoutId+':'+(w.activeWorkout.revision+1),workoutId:w.activeWorkout.workoutId,
                        expectedRevision:w.activeWorkout.revision,at:w.activeWorkout.lastEventAt+1000,type,...extra}});
                    for(const row of [...running.activeWorkout.rows]){
                        const r=await training.event(commandFor(running,'complete',{rowId:row.id,actual:{
                            load:row.issuedTarget.load,reps:row.issuedTarget.reps,rir:row.issuedTarget.rir,unit:'lb'}}));
                        check(r.status==='training_ready',JSON.stringify(r));running=await db.read();
                    }
                    const finished=await training.event(commandFor(running,'finish'));
                    check(finished.status==='training_ready',JSON.stringify(finished));
                    const completed=await db.read();
                    check(completed.activeWorkout===null&&completed.finishedWorkouts.length===1&&
                        completed.coachingReceipts.reduce((n,r)=>n+r.sets.length,0)===rowCount,'exact completed workout saved');
                    authorized.close();db.close();db=await open();
                    const reopenedAuthorized=await openAuthorized();
                    check(reopenedAuthorized.status==='rewrite_bootstrap_ready','authorized cold startup');
                    const finalController=reopenedAuthorized.controller;
                    const after=await finalController.readView({planId,today});
                    check(after.status==='training_view_ready'&&after.nextSession.session.dayId===p.days[1].id,'next original workout after cold reopen');
                    check(JSON.stringify(await db.read())===JSON.stringify(completed),'completed rehearsal exact cold reopen');
                    check((await finalController.readLegacyLibraryMaterialization()).status==='library_materialization_ready','materialization survives training');
                    const resolved=await resolveBrowserEngineAuthority(await db.read(),localStorage,owner);
                    check(resolved.status==='rewrite_authority_ready'&&resolved.allowRewrite&&!resolved.allowLegacy,'rewrite authority survives cold reopen');
                    const fenced=localStorage.getItem(ENGINE_AUTHORITY_FENCE_KEY);
                    localStorage.setItem(ENGINE_AUTHORITY_FENCE_KEY,'broken');
                    const damaged=await resolveBrowserEngineAuthority(await db.read(),localStorage,owner);
                    check(!damaged.allowLegacy&&!damaged.allowRewrite&&!incumbentAuthorityAvailable(localStorage),'corrupt fence never falls back');
                    let staleBlocked=false;
                    try{await finalController.readView({planId,today});}catch(error){staleBlocked=error.code==='WORKSPACE_ENGINE_AUTHORITY_CHANGED';}
                    check(staleBlocked,'already-open replacement controller refuses changed marker');
                    check(!(await openAuthorized()).allowRewrite,'damaged marker cannot open replacement');
                    localStorage.setItem(ENGINE_AUTHORITY_FENCE_KEY,fenced);
                    localStorage.removeItem(ENGINE_AUTHORITY_FENCE_KEY);
                    const missing=await startup();
                    check(missing.reason==='ENGINE_AUTHORITY_FENCE_MISSING','missing fence cannot reopen incumbent');
                    check(!(await resolveBrowserEngineAuthority(await db.read(),localStorage,owner)).allowRewrite,'missing fence blocks replacement too');
                    localStorage.setItem(ENGINE_AUTHORITY_FENCE_KEY,fenced);
                    const altered=structuredClone(completed);altered.revision++;delete altered.engineAuthority;
                    let blocked=false;
                    try{await db.compareAndSwap({revision:completed.revision,fingerprint:await fingerprint(completed)},altered);}
                    catch(error){blocked=error.code==='ENGINE_AUTHORITY_RECEIPT_IMMUTABLE';}
                    check(blocked,'ordinary workspace writes cannot remove authority');
                    authorityEvidence={performedSets:rowCount,authorizedBootstrap:true,staleControllerBlocked:true,interruptedHandoffBlocked:true,retriedHandoff:true,initialTransferInventory:true,initialTransferProgramming:true,initialTransferContinuity:true,canonicalExclusiveTransferReview:verifyStartup,canonicalInitialAssemblySave:verifyStartup,canonicalPopulatedSettingsSave:verifyStartup,canonicalInitialActivation:verifyStartup,canonicalMigratedFirstWorkout:verifyStartup,canonicalArchivedLoadContinuity:verifyStartup,canonicalAdvancedEffortMigration:verifyStartup,coldPendingHandoffReview:true,materializedRevisionGuard:true,canonicalPendingTransferRecovery:verifyStartup,
                        coldAuthority:true,corruptFenceBlocked:true,missingFenceBlocked:true,incumbentStartupGuard:true,receiptImmutable:true};
                    const completedBackup=await finalController.exportBackup(pass);
                    check(completedBackup.status==='encrypted_backup_ready',JSON.stringify(completedBackup));
                    if(verifyStartup){
                        const transferPassword='migrated backup portability fixture';
                        const exported=await finalController.exportBackup(transferPassword);
                        check(exported.status==='encrypted_backup_ready','portable migrated encrypted source');
                        portableMigrated={backup:exported.backup,workspace:completed};
                    }
                    check((await finalController.reviewRestore(completedBackup.backup,pass)).status==='workspace_restore_review',
                        'completed materialized library backup review');
                    check((await finalController.readArchivedHistory({programId:'deleted-program'})).records[0].record.id==='archived-orphan',
                        'archived history survives new training');
                    check(localStorage.getItem('wpb:v1')===two&&localStorage.getItem('wpb:live')===null,'source unchanged through actual training');
                    reopenedAuthorized.close();
                    check((await route()).reason==='APP_STORAGE_BUSY','replacement cannot acquire a second origin lease');
                    db.close();
                    await owner.release();
                    let routed;
                    try{
                        routed=await route();
                        check(routed.status==='rewrite_bootstrap_ready',JSON.stringify(routed));
                        const screen=await routed.controller.readTrainingScreen({today});
                        check(screen.status==='training_screen_ready'&&screen.selectedPlanId===planId&&
                            screen.view.nextSession.session.dayId===p.days[1].id,
                            'cold replacement route reads exact next training screen');
                        const competing=createAppStorageOwnership(navigator.locks);
                        let busy=false;
                        try{await competing.acquire();}catch(error){busy=error.code==='APP_STORAGE_BUSY';}
                        finally{await competing.release();}
                        check(busy,'replacement route owns the same exclusive origin lock');
                        await routed.close();
                        routed=null;
                        localStorage.setItem(ENGINE_AUTHORITY_FENCE_KEY,'broken');
                        check(!(await route()).allowRewrite,'damaged fence refuses cold replacement route');
                        localStorage.setItem(ENGINE_AUTHORITY_FENCE_KEY,fenced);
                        routed=await route();
                        check(routed.status==='rewrite_bootstrap_ready','failed route releases lease for retry');
                        await routed.close();routed=null;
                        // Exercise the actual candidate entry with browser
                        // platform clock/IDs, not a caller-supplied controller.
                        const {openRewriteScreenRoute}=await import('/rewrite-engine/browser-training-entry.mjs');
                        const {createRoot}=await import('react-dom/client');
                        routed=await openRewriteScreenRoute();
                        check(routed.status==='rewrite_screen_ready'&&routed.initial.selectedPlanId===planId,JSON.stringify(routed.reason));
                        const host=document.createElement('div');document.body.append(host);
                        const root=createRoot(host);
                        try{
                            root.render(routed.element);
                            const deadline=globalThis.performance.now()+5000;
                            let next=null;
                            while(globalThis.performance.now()<deadline){
                                next=host.querySelector('[data-next-session]');
                                if(next)break;
                                await new Promise(resolve=>setTimeout(resolve,20));
                            }
                            check(next?.getAttribute('data-next-session')===p.days[1].id,
                                'authorized cold UI displays exact next migrated workout '+host.textContent);
                            check(localStorage.getItem('wpb:v1')===two&&localStorage.getItem('wpb:live')===null,
                                'rendered replacement entry cannot modify archived incumbent source');
                        }finally{root.unmount();host.remove();}
                        authorityEvidence.fencedColdRoute=true;
                        authorityEvidence.renderedColdRoute=true;
                        if(verifyStartup){
                            await routed.close();routed=null;
                            // Load the canonical HTML and modules/main.js in
                            // a real second document, not a manually mounted
                            // replacement component. The first document is
                            // deliberately not holding the lease.
                            const boot=async(expect)=>{
                                const frame=document.createElement('iframe');
                                frame.style.cssText='position:absolute;inset:0;width:393px;height:852px;border:0';
                                frame.src='/startup/index.html';document.body.append(frame);
                                try{
                                    const until=performance.now()+20000;
                                    while(performance.now()<until){
                                        const win=frame.contentWindow,doc=frame.contentDocument;
                                        if(win?.__pursuitMounted&&expect(doc))return frame;
                                        if(win?.__pursuitBootError)throw Error(win.__pursuitBootError);
                                        await new Promise(r=>setTimeout(r,30));
                                    }
                                    throw Error('Canonical startup did not reach expected route: '+frame.contentDocument?.body?.textContent?.slice(-1800));
                                }catch(error){frame.remove();throw error;}
                            };
                            const releaseFrame=async frame=>{
                                frame.remove();
                                // Browser navigation releases its exclusive
                                // lock; verify this before another boot.
                                const until=performance.now()+5000;
                                while(performance.now()<until){
                                    const probe=createAppStorageOwnership(navigator.locks);
                                    try{await probe.acquire();await probe.release();return;}
                                    catch(error){await probe.release();if(error.code!=='APP_STORAGE_BUSY')throw error;}
                                    await new Promise(r=>setTimeout(r,30));
                                }
                                throw Error('Canonical document retained the storage lease');
                            };
                            let frame=await boot(doc=>doc?.querySelector('[data-next-session]')?.getAttribute('data-next-session')===p.days[1].id);
                            try{
                                check(!frame.contentDocument.querySelector('.wpb-storage-gate'),'verified fence uses replacement entry');
                                const assertRetiredIncumbent=frame=>{
                                    const doc=frame.contentDocument,win=frame.contentWindow;
                                    const modules=win.performance.getEntriesByType('resource').map(e=>new URL(e.name).pathname);
                                    check(modules.some(p=>p.endsWith(SERVED.main))&&modules.some(p=>p.endsWith(SERVED.entryRoute)),
                                        'actual canonical entry modules observed');
                                    check(!modules.some(p=>p.endsWith(SERVED.incumbent))&&!doc.querySelector('[data-view-frame]'),
                                        'retired incumbent app/generator not loaded or mounted after authority handoff');
                                };
                                assertRetiredIncumbent(frame);
                                authorityEvidence.canonicalIncumbentRetired=true;
                                const competing=await boot(doc=>doc?.querySelector('[data-storage-busy="true"]'));
                                competing.remove();
                                check(localStorage.getItem('wpb:v1')===two,'canonical startup did not rewrite incumbent source');
                                const sw=frame.contentWindow.navigator.serviceWorker,until=performance.now()+20000;
                                while(!sw.controller&&performance.now()<until)await new Promise(r=>setTimeout(r,30));
                                const reg=await sw.getRegistration();
                                check(!!reg?.active&&!!sw.controller,'finalized service worker installed and controls startup');
                                const cache=await caches.match('/startup'+SERVED.entryRoute);
                                check(cache?.ok,'replacement entry actually cached');
                            }finally{await releaseFrame(frame);}
                            localStorage.setItem(ENGINE_AUTHORITY_FENCE_KEY,'broken');
                            frame=await boot(doc=>doc?.querySelector('.wpb-storage-gate')&&!doc.querySelector('[data-next-session]'));
                            const blockedIncumbent=frame=>!frame.contentDocument.querySelector('[data-view-frame]')&&
                                !frame.contentWindow.performance.getEntriesByType('resource').some(e=>new URL(e.name).pathname.endsWith(SERVED.incumbent));
                            check(blockedIncumbent(frame),'corrupt fence cannot load incumbent compatibility route');
                            await releaseFrame(frame);
                            localStorage.removeItem(ENGINE_AUTHORITY_FENCE_KEY);
                            frame=await boot(doc=>doc?.querySelector('.wpb-storage-gate')&&doc.body.textContent.includes('ENGINE_AUTHORITY_FENCE_MISSING'));
                            check(blockedIncumbent(frame),'missing fence with verified workspace cannot load incumbent compatibility route');
                            await releaseFrame(frame);
                            localStorage.setItem(ENGINE_AUTHORITY_FENCE_KEY,fenced);
                            // Make every network request for the installed
                            // shell fail. A new document must boot from the
                            // actual service worker cache, not a warm JS heap.
                            await fetch('/__startup-network?blocked=1',{method:'POST'});
                            try{
                                frame=await boot(doc=>doc?.querySelector('[data-next-session]')?.getAttribute('data-next-session')===p.days[1].id);
                                try{
                                    check(!!frame.contentWindow.navigator.serviceWorker.controller,'offline cold startup is controlled');
                                    const offlineModules=frame.contentWindow.performance.getEntriesByType('resource').map(e=>new URL(e.name).pathname);
                                    check(offlineModules.some(p=>p.endsWith(SERVED.entryRoute))&&
                                        !offlineModules.some(p=>p.endsWith(SERVED.incumbent))&&!frame.contentDocument.querySelector('[data-view-frame]'),
                                        'offline cold authority never imports retired incumbent application');
                                    const doc=frame.contentDocument;
                                    const {navigateTrainingPage}=await import('/rewrite-engine/browser-ui-navigation-pilot.mjs');
                                    await navigateTrainingPage(doc,'History');
                                    const historyDeadline=performance.now()+10000;
                                    while(!doc.querySelector('[data-training-history]')&&performance.now()<historyDeadline)
                                        await new Promise(r=>setTimeout(r,30));
                                    check(doc.querySelector('[data-history-workout="library-rehearsal-workout"]'),'actual completed workout appears offline');
                                    check(doc.querySelectorAll('[data-history-row]').length===rowCount,'actual historical rows match completed workout');
                                    check(doc.querySelector('[data-archived-history-ordinal="0"]')&&doc.body.textContent.includes('reference-only'),
                                        'archived deleted-plan record remains separately visible');
                                    // The history projection renders before the trailing
                                    // screen refresh clears aria-busy. Wait for an actual
                                    // enabled form, as a user would, before submitting.
                                    const editableDeadline=performance.now()+10000;
                                    while(doc.querySelector('main')?.getAttribute('aria-busy')==='true'&&performance.now()<editableDeadline)
                                        await new Promise(r=>setTimeout(r,30));
                                    const original=completed.finishedWorkouts[0].rows.find(r=>r.status==='performed'&&r.kind==='working');
                                    const form=[...doc.querySelectorAll('[data-history-edit]')].find(f=>f.dataset.historyEdit===original.id);
                                    check(!!form,'historical edit form available');
                                    form.closest('details').open=true;
                                    form.closest('[data-history-workout]').querySelector('details').open=true;
                                    const reps=original.actual.reps===100?99:original.actual.reps+1;
                                    const repsField=form.querySelector('[name="reps"]');
                                    check(repsField&&!repsField.disabled&&![...form.elements].some(e=>e.disabled),
                                        'historical correction form enabled');
                                    repsField.value=String(reps);
                                    repsField.dispatchEvent(new frame.contentWindow.Event('input',{bubbles:true}));
                                    check(form.checkValidity(),'historical correction form valid');
                                    form.requestSubmit();
                                    const reviewDeadline=performance.now()+10000;
                                    while(!doc.querySelector('[data-history-correction-review]')&&performance.now()<reviewDeadline)
                                        await new Promise(r=>setTimeout(r,30));
                                    const approve=[...doc.querySelectorAll('button')].find(b=>b.textContent.trim()==='Apply reviewed correction');
                                    check(!!approve,'actual correction reviewed: '+doc.querySelector('main')?.innerText?.slice(0,1800));
                                    // The canonical iframe owns the exclusive lease. Use
                                    // the existing read-only startup probe for test
                                    // observation, never the released owner's store.
                                    const {inspectExistingEngineWorkspace}=await import('/modules/app-storage-ownership.js');
                                    const probe=()=>inspectExistingEngineWorkspace(indexedDB);
                                    check(JSON.stringify(await probe())===JSON.stringify(completed),'review does not write history');
                                    const approveDeadline=performance.now()+10000;
                                    while(approve.disabled&&performance.now()<approveDeadline)await new Promise(r=>setTimeout(r,30));
                                    check(!approve.disabled,'review approval enabled');
                                    approve.click();
                                    const commitDeadline=performance.now()+10000;
                                    let corrected;
                                    while(performance.now()<commitDeadline){
                                        corrected=await probe();
                                        if(corrected?.revision===completed.revision+1)break;
                                        await new Promise(r=>setTimeout(r,30));
                                    }
                                    const saved=corrected.finishedWorkouts[0],changed=saved.rows.find(r=>r.id===original.id);
                                    check(corrected.revision===completed.revision+1&&changed.actual.reps===reps,'exact historical actual persisted offline');
                                    check(JSON.stringify(saved.issuance)===JSON.stringify(completed.finishedWorkouts[0].issuance)&&
                                        saved.finishedAt===completed.finishedWorkouts[0].finishedAt&&
                                        JSON.stringify(corrected.plans)===JSON.stringify(completed.plans),'correction preserves issuance, completion and plans');
                                    check(JSON.stringify(saved.events.slice(0,-1))===JSON.stringify(completed.finishedWorkouts[0].events),
                                        'correction appends audit event');
                                    // Use the same corrected durable snapshot for the
                                    // actual progress page. No archived record may
                                    // become a verified lifetime PR.
                                    const waitReady=async predicate=>{
                                        const end=performance.now()+10000;
                                        while(performance.now()<end){
                                            if(doc.querySelector('main')?.getAttribute('aria-busy')==='false'&&predicate())return;
                                            await new Promise(r=>setTimeout(r,30));
                                        }
                                        throw Error('Progress page did not reach expected state: '+doc.querySelector('main')?.innerText?.slice(0,1500));
                                    };
                                    await waitReady(()=>!doc.querySelector('[data-history-correction-review]'));
                                    const progress=[...doc.querySelectorAll('button')].find(b=>b.textContent.trim()==='Progress');
                                    check(progress&&!progress.disabled,'progress tab available offline');
                                    progress.click();
                                    await waitReady(()=>doc.querySelector('[data-performance-dashboard]'));
                                    const scope=JSON.stringify(['exerciseId','gymId','equipmentInstanceId','attachmentId']
                                        .map(k=>original.identity[k]).concat(original.actual.unit));
                                    const select=doc.querySelector('[data-performance-scope]');
                                    check([...select.options].some(o=>o.value===scope),'exact corrected equipment scope available');
                                    select.value=scope;
                                    select.dispatchEvent(new frame.contentWindow.Event('change',{bubbles:true}));
                                    await waitReady(()=>doc.querySelector('[data-performance-metric="heaviestLoad"]'));
                                    const {reviewScheduledPerformance}=await import('/rewrite-engine/scheduled-workout.mjs');
                                    const expected=reviewScheduledPerformance(corrected,{includeStrengthEvidence:true});
                                    const metric=expected.records[scope].heaviestLoad.value/100;
                                    check(doc.querySelector('[data-performance-metric="heaviestLoad"]').innerText.includes(
                                        metric.toLocaleString(undefined,{maximumFractionDigits:2})+' '+original.actual.unit),
                                        'rendered PR is canonical corrected record');
                                    check(doc.querySelector('.wpb-rewrite-record-grid [data-performance-metric="heaviestLoad"] strong')?.textContent.includes(metric.toLocaleString(undefined,{maximumFractionDigits:2})),'compact PR card retains verified metric');
                                    check(doc.querySelector('[data-performance-coverage]').innerText.includes('not verified lifetime PRs'),
                                        'archive coverage explicitly limits PR claims');
                                    check(JSON.stringify(await probe())===JSON.stringify(corrected),'progress reads do not mutate history');
                                    await navigateTrainingPage(doc,'Strength');
                                    await waitReady(()=>doc.querySelector('[data-strength-dashboard]'));
                                    const {reviewAchievements}=await import('/rewrite-engine/achievements.mjs');
                                    const expectedLevel=reviewAchievements(corrected.finishedWorkouts,{
                                        timeZone:frame.contentWindow.Intl.DateTimeFormat().resolvedOptions().timeZone,
                                        catalog:api.EXERCISES,archivedHistoryCount:1}).level.level;
                                    check(doc.querySelector('[data-achievement-level]').dataset.achievementLevel===String(expectedLevel),
                                        'actual replay-derived level is rendered');
                                    check(doc.querySelector('[data-strength-club]').innerText.includes('Partial total:')&&
                                        doc.querySelector('[data-strength-club]').innerText.includes('All three lifts are required'),
                                        'missing lifts cannot award club membership');
                                    check(doc.querySelector('[data-standards-unavailable]')&&doc.querySelector('main').innerText.includes('not your complete lifetime level'),
                                        'missing reference and archived history remain explicit');
                                    check(JSON.stringify(await probe())===JSON.stringify(corrected),'strength and achievement projections are read-only');
                                    const clickTab=async(name,selector)=>{
                                        await navigateTrainingPage(doc,name);
                                        await waitReady(()=>doc.querySelector(selector));
                                    };
                                    const changeField=(field,value)=>{
                                        const proto=field.tagName==='SELECT'?frame.contentWindow.HTMLSelectElement.prototype:
                                            field.tagName==='TEXTAREA'?frame.contentWindow.HTMLTextAreaElement.prototype:frame.contentWindow.HTMLInputElement.prototype;
                                        Object.getOwnPropertyDescriptor(proto,'value').set.call(field,String(value));
                                        field.dispatchEvent(new frame.contentWindow.Event(field.tagName==='SELECT'?'change':'input',{bubbles:true}));
                                    };
                                    await clickTab('Profile','[data-profile-dashboard]');
                                    const formProfile=doc.querySelector('[data-profile-settings]');
                                    changeField(formProfile.querySelector('[name="reference"]'),'unadjusted');
                                    changeField(formProfile.querySelector('[name="override"]'),'185');
                                    await new Promise(r=>setTimeout(r,50));
                                    formProfile.requestSubmit();
                                    await waitReady(()=>doc.querySelector('[data-profile-review]'));
                                    check(JSON.stringify(await probe())===JSON.stringify(corrected),'profile review does not persist');
                                    const applyProfile=async()=>{
                                        const button=[...doc.querySelectorAll('button')].find(b=>b.textContent.trim()==='Apply reviewed profile change');
                                        check(button&&!button.disabled,'profile approval available');button.click();
                                        await waitReady(()=>!doc.querySelector('[data-profile-review]'));
                                    };
                                    await applyProfile();
                                    const profiled=await probe();
                                    check(profiled.revision===corrected.revision+1&&profiled.profileEvents.at(-1).value.reference==='unadjusted'&&
                                        profiled.profileEvents.at(-1).value.bodyWeightOverride.value===185,'profile settings persisted exactly');
                                    const weigh=doc.querySelector('[data-profile-observation="weigh_in"]');
                                    changeField(weigh.querySelector('[name="value"]'),'186');
                                    await new Promise(r=>setTimeout(r,50));weigh.requestSubmit();
                                    await waitReady(()=>doc.querySelector('[data-profile-review]'));
                                    await applyProfile();
                                    const weighed=await probe();
                                    check(weighed.revision===profiled.revision+1&&weighed.profileEvents.at(-1).type==='weigh_in'&&
                                        weighed.profileEvents.at(-1).value.mass.value===186,'dated weigh-in persisted');
                                    const measure=doc.querySelector('[data-profile-observation="body_measurement"]');
                                    changeField(measure.querySelector('[name="value"]'),'80');
                                    await new Promise(r=>setTimeout(r,50));measure.requestSubmit();
                                    await waitReady(()=>doc.querySelector('[data-profile-review]'));
                                    await applyProfile();
                                    const measured=await probe();
                                    check(measured.revision===weighed.revision+1&&measured.profileEvents.at(-1).type==='body_measurement'&&
                                        measured.profileEvents.at(-1).value.measurement.value===80,'body measurement persisted');
                                    check(JSON.stringify(measured.plans)===JSON.stringify(corrected.plans)&&
                                        JSON.stringify(measured.finishedWorkouts)===JSON.stringify(corrected.finishedWorkouts),'profile edits preserve training');
                                    await clickTab('Strength','[data-strength-dashboard]');
                                    check(doc.querySelector('[data-strength-score]')&&!doc.querySelector('[data-standards-unavailable]'),
                                        'saved athlete profile unlocks strength standards');
                                    await clickTab('Gyms','[data-gym-dashboard]');
                                    const gymForm=doc.querySelector('[data-add-gym]');
                                    changeField(gymForm.querySelector('[name="gymName"]'),'Offline secondary gym');
                                    await new Promise(r=>setTimeout(r,50));gymForm.requestSubmit();
                                    await waitReady(()=>doc.querySelector('[data-gym-select]')?.selectedOptions[0]?.textContent==='Offline secondary gym');
                                    const gymSection=async key=>{
                                        const button=doc.querySelector('[data-gym-section="'+key+'"]');
                                        check(button&&!button.disabled,'gym section available '+key);
                                        button.click();
                                        await waitReady(()=>button.getAttribute('aria-pressed')==='true'&&
                                            !doc.querySelector('[data-gym-panel="'+key+'"]')?.hidden);
                                        check([...doc.querySelectorAll('[data-gym-panel]')].filter(p=>!p.hidden).length===1,
                                            'one visible gym section '+key);
                                    };
                                    await gymSection('loads');
                                    const addStock=doc.querySelector('[data-add-stock]');
                                    changeField(addStock.querySelector('[name="stockName"]'),'Offline bar');
                                    changeField(addStock.querySelector('[name="stockKind"]'),'barbell');
                                    await waitReady(()=>[...addStock.querySelectorAll('button')].some(b=>b.textContent==='Add inventory'&&!b.disabled));
                                    await gymSection('machines');
                                    await gymSection('loads');
                                    check(addStock.querySelector('[name="stockName"]').value==='Offline bar'&&
                                        addStock.querySelector('[name="stockKind"]').value==='barbell','stock editor draft retained across sections');
                                    addStock.requestSubmit();
                                    await waitReady(()=>doc.querySelector('[data-stock-editor]'));
                                    await gymSection('details');
                                    await gymSection('loads');
                                    check(doc.querySelector('[data-gym-unsaved]')&&doc.querySelector('[data-stock-editor]')&&
                                        JSON.stringify(await probe())===JSON.stringify(measured),'section changes preserve gym draft without writes');
                                    const reviewGymButton=[...doc.querySelectorAll('button')].find(b=>b.textContent.trim()==='Review gym changes');
                                    check(reviewGymButton&&!reviewGymButton.disabled,'gym draft can be reviewed');reviewGymButton.click();
                                    await waitReady(()=>doc.querySelector('[data-gym-review]'));
                                    check(JSON.stringify(await probe())===JSON.stringify(measured),'gym review is read-only');
                                    const approveGym=[...doc.querySelectorAll('button')].find(b=>b.textContent.trim()==='Apply reviewed gym changes');
                                    check(approveGym&&!approveGym.disabled,'gym approval available');approveGym.click();
                                    await waitReady(()=>doc.querySelector('[data-gym-dashboard]')&&!doc.querySelector('[data-gym-review]'));
                                    const gymSaved=await probe();
                                    check(gymSaved.revision===measured.revision+1&&gymSaved.gymRegistry.gyms.some(g=>g.label==='Offline secondary gym'),
                                        'new gym persisted offline');
                                    check((measured.gymRegistry?.gyms??[]).every(g=>gymSaved.gymRegistry.gyms.some(x=>JSON.stringify(x)===JSON.stringify(g)))&&
                                        JSON.stringify(gymSaved.finishedWorkouts)===JSON.stringify(measured.finishedWorkouts)&&
                                        JSON.stringify(gymSaved.plans)===JSON.stringify(measured.plans),'gym addition preserves existing machine identities and training');
                                    const addedGym=gymSaved.gymRegistry.gyms.find(g=>g.label==='Offline secondary gym');
                                    check(addedGym.stocks.length===1&&addedGym.stocks[0].inventory.kind==='barbell'&&
                                        addedGym.stocks[0].inventory.barWeight===45,'reviewed bar inventory persisted');
                                    changeField(doc.querySelector('[data-gym-select]'),addedGym.id);
                                    await gymSection('plates');
                                    await waitReady(()=>[...doc.querySelector('[data-plate-stock]').options].some(o=>o.value===addedGym.stocks[0].id));
                                    changeField(doc.querySelector('[data-plate-stock]'),addedGym.stocks[0].id);
                                    changeField(doc.querySelector('[data-plate-target]'),'45');
                                    const calculate=[...doc.querySelectorAll('button')].find(b=>b.textContent.trim()==='Calculate plates');
                                    await waitReady(()=>!calculate.disabled);
                                    calculate.click();
                                    await waitReady(()=>doc.querySelector('[data-plate-result]'));
                                    check(doc.querySelector('[data-plate-result]').innerText.includes('Exact load available')&&
                                        doc.querySelector('[data-plate-result]').innerText.includes('45 lb'),'saved bar calculator returns exact physical load');
                                    check(JSON.stringify(await probe())===JSON.stringify(gymSaved),'plate calculation does not mutate training');
                                    console.log('M3E_GYM_SECTIONS_ACCEPTANCE',JSON.stringify({sections:['details','loads','machines','plates'],oneVisible:true,formDraftRetained:true,reviewedCommit:true,offline:true,plateReadOnly:true,historyUnchanged:true}));
                                    await clickTab('Recovery','[data-injury-dashboard]');
                                    const injuryForm=doc.querySelector('[data-injury-form="new"]');
                                    changeField(injuryForm.querySelector('[name="region"]'),'elbow');
                                    changeField(injuryForm.querySelector('[name="level"]'),'sharp');
                                    await waitReady(()=>injuryForm.querySelector('[name="impact"]').value==='skip');
                                    injuryForm.requestSubmit();
                                    await waitReady(()=>doc.querySelector('[data-injury-review]'));
                                    check(JSON.stringify(await probe())===JSON.stringify(gymSaved),'injury review is read-only');
                                    const approveInjury=async()=>{
                                        const button=[...doc.querySelectorAll('button')].find(b=>b.textContent.trim()==='Apply reviewed injury change');
                                        check(button&&!button.disabled,'injury approval available');button.click();
                                        await waitReady(()=>doc.querySelector('[data-injury-dashboard]')&&!doc.querySelector('[data-injury-review]'));
                                    };
                                    await approveInjury();
                                    const injured=await probe(),report=injured.injuryEvents.at(-1);
                                    check(injured.revision===gymSaved.revision+1&&report.report.region==='elbow'&&report.report.impact==='skip',
                                        'exact injury restriction persisted');
                                    const entry=doc.querySelector('[data-injury-entry]');
                                    entry.querySelector('details').open=true;
                                    [...entry.querySelectorAll('button')].find(b=>b.textContent.trim()==='Mark resolved').click();
                                    await waitReady(()=>doc.querySelector('[data-injury-review]'));
                                    await approveInjury();
                                    const resolved=await probe();
                                    check(resolved.revision===injured.revision+1&&resolved.injuryEvents.at(-1).action==='resolve'&&
                                        resolved.injuryEvents.at(-1).previousEventId===report.id,'resolution preserves report lineage');
                                    check(JSON.stringify(resolved.plans)===JSON.stringify(gymSaved.plans)&&
                                        JSON.stringify(resolved.finishedWorkouts)===JSON.stringify(gymSaved.finishedWorkouts),'report and resolution preserve training history');
                                    await clickTab('Data','[data-workspace-backup]');
                                    const backupPanel=()=>doc.querySelector('[data-workspace-backup]');
                                    const password='offline browser backup verification';
                                    const exportPassword=backupPanel().querySelector('input[type="password"]');
                                    const buttonInPanel=name=>[...backupPanel().querySelectorAll('button')].find(b=>b.textContent.trim()===name);
                                    changeField(exportPassword,password);
                                    await waitReady(()=>!buttonInPanel('Prepare encrypted backup').disabled);
                                    buttonInPanel('Prepare encrypted backup').click();
                                    await waitReady(()=>backupPanel().querySelector('[data-encrypted-backup-ready] a[download]'));
                                    const download=backupPanel().querySelector('[data-encrypted-backup-ready] a[download]');
                                    const bytes=await (await fetch(download.href)).text();
                                    await clickTab('History','[data-training-history]');
                                    const notesButton=[...doc.querySelector('[data-history-workout]').querySelectorAll('button')]
                                        .find(b=>b.textContent.trim()==='Notes and feedback');
                                    notesButton.click();
                                    await waitReady(()=>doc.querySelector('[data-workout-notes]'));
                                    const noteForm=doc.querySelector('[data-note-form="new"]');
                                    changeField(noteForm.querySelector('[name="noteText"]'),'Offline session note');
                                    await waitReady(()=>!noteForm.querySelector('button').disabled);
                                    noteForm.requestSubmit();
                                    await waitReady(()=>doc.querySelector('[data-saved-note]'));
                                    const noted=await probe();
                                    check(noted.revision===resolved.revision+1&&noted.trainingNotes.some(n=>n.text==='Offline session note'&&
                                        n.scope.workoutId===saved.workoutId),'session note saved exactly');
                                    const notesScope=doc.querySelector('[data-note-scope]');
                                    changeField(notesScope,original.identity.exerciseId);
                                    await waitReady(()=>doc.querySelector('[data-note-form="new"] [name="pinned"]'));
                                    const pinForm=doc.querySelector('[data-note-form="new"]');
                                    changeField(pinForm.querySelector('[name="noteText"]'),'Offline pinned exercise note');
                                    pinForm.querySelector('[name="pinned"]').click();
                                    await waitReady(()=>!pinForm.querySelector('button').disabled&&pinForm.querySelector('[name="pinned"]').checked);
                                    pinForm.requestSubmit();
                                    await waitReady(()=>doc.querySelector('[data-saved-note]')?.innerText.includes('Pinned exercise note'));
                                    const pinned=await probe();
                                    check(pinned.revision===noted.revision+1&&pinned.trainingNotes.some(n=>n.pinned&&
                                        n.scope.exerciseId===original.identity.exerciseId),'pinned exercise note saved exactly');
                                    const feedbackForm=[...doc.querySelectorAll('[data-exercise-feedback]')].find(f=>f.dataset.exerciseFeedback===original.identity.slotId);
                                    check(!!feedbackForm,'performed exercise feedback form available');
                                    changeField(feedbackForm.querySelector('[name="stimulus"]'),'high');
                                    await waitReady(()=>!feedbackForm.querySelector('button').disabled);
                                    feedbackForm.requestSubmit();
                                    await waitReady(()=>[...doc.querySelectorAll('button')].some(b=>b.textContent.trim()==='Clear feedback'));
                                    const feedbackSaved=await probe();
                                    check(feedbackSaved.revision===pinned.revision+1&&feedbackSaved.exerciseFeedbackEvents.at(-1).feedback.stimulus==='high'&&
                                        feedbackSaved.exerciseFeedbackEvents.at(-1).slotId===original.identity.slotId,'structured feedback saved exactly');
                                    check(JSON.stringify(feedbackSaved.plans)===JSON.stringify(resolved.plans)&&
                                        JSON.stringify(feedbackSaved.finishedWorkouts)===JSON.stringify(resolved.finishedWorkouts)&&
                                        JSON.stringify(feedbackSaved.coachingReceipts)===JSON.stringify(resolved.coachingReceipts),'notes and feedback preserve prescriptions and actual evidence');
                                    await clickTab('Data','[data-workspace-backup]');
                                    const panel=backupPanel();
                                    const restorePassword=panel.querySelectorAll('input[type="password"]')[1];
                                    const input=panel.querySelector('input[type="file"]');
                                    const chooseFile=file=>{
                                        const transfer=new frame.contentWindow.DataTransfer();
                                        transfer.items.add(file);
                                        input.files=transfer.files;
                                        input.dispatchEvent(new frame.contentWindow.Event('change',{bubbles:true}));
                                    };
                                    const slow=new frame.contentWindow.File(['older selection'],'first.json');
                                    let completeOlderRead;
                                    slow.text=()=>new Promise(resolve=>{completeOlderRead=resolve;});
                                    chooseFile(slow);
                                    check(typeof completeOlderRead==='function','first backup read started');
                                    chooseFile(new frame.contentWindow.File([bytes],'selected.json'));
                                    await waitReady(()=>panel.textContent.includes('Encrypted file loaded locally.'));
                                    completeOlderRead('older selection');
                                    changeField(restorePassword,password);
                                    await waitReady(()=>!buttonInPanel('Review restore').disabled);
                                    buttonInPanel('Review restore').click();
                                    await waitReady(()=>panel.querySelector('[data-restore-review]'));
                                    check(buttonInPanel('Replace workspace with reviewed backup').disabled,'replacement requires a saved safety copy');
                                    check(JSON.stringify(await probe())===JSON.stringify(feedbackSaved),'offline backup export and restore review preserve workspace');
                                    const reviewPanel=panel.querySelector('[data-restore-review]');
                                    const impact=reviewPanel.querySelector('[data-restore-impact]');
                                    const noteImpact=impact?.querySelector('[data-restore-impact-row="trainingNotes"]');
                                    const workoutImpact=impact?.querySelector('[data-restore-impact-row="finishedWorkouts"]');
                                    check(!!noteImpact&&Number(noteImpact.querySelector('[data-restore-impact-current]')?.dataset.restoreImpactCurrent)===2&&
                                        !noteImpact.querySelector('[data-restore-impact-replacement]'),'restore impact warns of two exact newer note records absent from backup');
                                    check(!!workoutImpact&&Number(workoutImpact.querySelector('[data-restore-impact-identical]')?.dataset.restoreImpactIdentical)===resolved.finishedWorkouts.length&&
                                        !workoutImpact.querySelector('[data-restore-impact-current]'),'unchanged workouts are not falsely reported lost');
                                    check(JSON.stringify(await probe())===JSON.stringify(feedbackSaved),'restore impact comparison is read-only before separate approval');
                                    console.log('M3E_OFFLINE_RESTORE_IMPACT',JSON.stringify({actual:true,newerNotes:2,exactWorkouts:true,readOnly:true,safetyCopyRequired:true}));
                                    changeField(reviewPanel.querySelector('input[type="password"]'),password);
                                    await waitReady(()=>!buttonInPanel('Prepare current safety copy').disabled);
                                    buttonInPanel('Prepare current safety copy').click();
                                    await waitReady(()=>reviewPanel.querySelector('a[download]'));
                                    const safetyLink=reviewPanel.querySelector('a[download]');
                                    check((await (await fetch(safetyLink.href)).text()).length>0,'encrypted safety copy downloadable offline');
                                    safetyLink.click();
                                    const savedSafety=reviewPanel.querySelector('input[type="checkbox"]');
                                    await waitReady(()=>!savedSafety.disabled);
                                    savedSafety.click();
                                    await waitReady(()=>!buttonInPanel('Replace workspace with reviewed backup').disabled);
                                    buttonInPanel('Replace workspace with reviewed backup').click();
                                    await waitReady(()=>!doc.querySelector('[data-workspace-backup]'));
                                    const restored=await probe(),expectedRestore=structuredClone(resolved);
                                    delete expectedRestore.operationUndo;
                                    expectedRestore.revision=feedbackSaved.revision+1;
                                    check(JSON.stringify(restored)===JSON.stringify(expectedRestore),'offline restore recovers exact earlier workspace with a new revision');
                                    const buttonNamed=name=>[...doc.querySelectorAll('button')].find(b=>b.textContent.trim()===name);
                                    await navigateTrainingPage(doc,'Program');
                                    await waitReady(()=>buttonNamed('Create plan'));
                                    buttonNamed('Create plan').click();
                                    await waitReady(()=>doc.querySelector('.wpb-rewrite-builder'));
                                    const builder=doc.querySelector('.wpb-rewrite-builder');
                                    const field=name=>[...builder.querySelectorAll('label')].find(l=>l.firstChild.textContent===name)?.querySelector('input,select');
                                    changeField(field('Plan name'),'Offline taper verification');
                                    builder.querySelector('[data-builder-mode-choice="create_cycle"]').click();
                                    await waitReady(()=>builder.querySelector('[data-builder-mode-choice="create_cycle"]').checked);
                                    doc.querySelector('[data-builder-go-to="4"]').click();
                                    await waitReady(()=>builder.dataset.builderStep==='4');
                                    changeField(field('Phase 1'),'strength_accumulation');
                                    buttonNamed('Add block').click();
                                    await waitReady(()=>field('Phase 2'));
                                    changeField(field('Phase 2'),'peak');
                                    doc.querySelector('[data-builder-go-to="6"]').click();
                                    await waitReady(()=>builder.dataset.builderStep==='6');
                                    builder.requestSubmit();
                                    await waitReady(()=>doc.querySelector('[data-settings-review]'));
                                    check(JSON.stringify(await probe())===JSON.stringify(restored),'offline cycle preview preserves existing plan');
                                    const previews=[...doc.querySelectorAll('[data-reviewed-week]')].map(details=>({
                                        week:Number(details.dataset.reviewedWeek),phase:details.querySelector('summary').textContent,
                                        rows:[...details.querySelectorAll('[data-reviewed-slot]')].map(li=>({
                                            day:li.closest('[data-reviewed-day]').dataset.reviewedDay,
                                            slot:li.dataset.reviewedSlot,exercise:li.dataset.reviewedExercise,
                                            name:li.querySelector('strong').textContent,
                                            prescription:li.querySelector('[data-reviewed-core]').textContent
                                        }))
                                    }));
                                    buttonNamed('Apply reviewed plan').click();
                                    await waitReady(()=>!doc.querySelector('[data-settings-review]'));
                                    const created=await probe(),cycle=created.plans.find(p=>p.preferences.name==='Offline taper verification');
                                    check(cycle?.kind==='cycle'&&created.plans.length===restored.plans.length+1,'reviewed cycle saved separately');
                                    check(previews.length===cycle.weeks.length,'all reviewed weeks are shown');
                                    const {EXERCISES:reviewCatalog}=await import('/modules/next-engine/exercise-db.js');
                                    const reviewLabel=id=>String(id??'').replace(/[_:-]+/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
                                    for(const [i,w] of cycle.weeks.entries()){
                                        const preview=previews[i];
                                        const savedRows=w.sessions.flatMap(day=>day.exercises.map(e=>{
                                            const p=e.prescription??{};
                                            return {day:day.dayId,slot:e.slotId,exercise:e.exerciseId,
                                                name:reviewCatalog.find(x=>x.id===e.exerciseId)?.name??reviewLabel(e.exerciseId),
                                                prescription:[e.sets+' working sets',Array.isArray(p.reps)?p.reps.join('–')+' reps':null,
                                                    Number.isFinite(p.rir)?p.rir+' RIR':null,Number.isFinite(p.restSeconds)?p.restSeconds+'s rest':null,
                                                    p.progressionMethod?reviewLabel(p.progressionMethod):null].filter(Boolean).join(' · ')};
                                        }));
                                        check(preview.week===w.absoluteWeek&&preview.phase.toLowerCase().startsWith(w.phase.replaceAll('_',' '))&&
                                            JSON.stringify(preview.rows)===JSON.stringify(savedRows),'reviewed phase and rows match saved week '+w.absoluteWeek);
                                    }
                                    const doses=phase=>cycle.weeks.filter(w=>w.phase===phase).map(w=>w.sessions.reduce((n,s)=>
                                        n+s.exercises.reduce((total,e)=>total+e.sets,0),0));
                                    const strengthDose=doses('strength_accumulation'),peakDose=doses('peak');
                                    check(strengthDose.length===4&&peakDose.length===4&&peakDose[0]<strengthDose.at(-1)&&
                                        peakDose.at(-1)<peakDose[0]&&peakDose.every((dose,i)=>dose>0&&(!i||dose<=peakDose[i-1])),
                                        'offline strength to peak workload '+JSON.stringify({strengthDose,peakDose}));
                                    check(JSON.stringify(created.finishedWorkouts)===JSON.stringify(restored.finishedWorkouts),'new cycle preserves migrated history');
                                    buttonNamed('Compare training blocks').click();
                                    await waitReady(()=>doc.querySelector('[data-muscle-volume-comparison]'));
                                    const volume=doc.querySelector('[data-muscle-volume-comparison]');
                                    check(volume.querySelector('select').value==='lats','regional direct lat volume visible by default');
                                    const {reviewPlanComparison}=await import('/rewrite-engine/plan-comparison.mjs');
                                    const {EXERCISES:comparisonCatalog}=await import('/modules/next-engine/exercise-db.js');
                                    const comparison=reviewPlanComparison({workspace:created,planId:cycle.id,catalog:comparisonCatalog});
                                    check(comparison.status==='plan_comparison_ready','independent comparison source '+JSON.stringify({reason:comparison.reason,detail:comparison.detail}));
                                    const chart=volume.querySelector('[data-direct-volume-chart]');
                                    const chartRows=[...chart.querySelectorAll('[data-direct-volume-block]')];
                                    const max=Math.max(1,...comparison.blocks.flatMap(b=>[b.plannedAverageMilliSets?.['direct.lats'],b.observedAverageMilliSets?.['direct.lats']]).filter(Number.isFinite));
                                    check(chart.dataset.directVolumeChart==='lats'&&chartRows.length===comparison.blocks.length,'direct dose chart exact scope');
                                    for(const [i,node] of chartRows.entries()){
                                        const model=comparison.blocks[i],planned=node.querySelector('[data-dose-series="planned"]'),actual=node.querySelector('[data-dose-series="actual"]');
                                        const n=model.plannedAverageMilliSets['direct.lats'];
                                        check(node.dataset.directVolumeBlock===model.blockId&&Number(planned.dataset.doseValue)===n&&
                                            Math.abs(parseFloat(planned.querySelector('.wpb-rewrite-dose-track>span').style.width)-n/max*100)<.001&&
                                            !actual.hasAttribute('data-dose-value')&&!actual.querySelector('.wpb-rewrite-dose-track')&&actual.textContent.includes('Not available'),
                                            'exact planned chart and unavailable actual, never zero');
                                    }
                                    console.log('M3E_DIRECT_VOLUME_CHART',JSON.stringify({actual:true,blocks:chartRows.length,muscle:'lats',sharedScale:true,exactPlanned:true,missingActual:true}));
                                    const weekly=[...volume.querySelectorAll('[data-muscle-week-volume] tbody tr')];
                                    check(weekly.length===cycle.weeks.length,'all executable weeks included in volume projection');
                                    for(const [i,row] of weekly.entries()){
                                        check(Number(row.querySelector('[data-dose-direct]').dataset.doseDirect)===comparison.weeks[i].planned.milliSets['direct.lats']&&
                                            Number(row.querySelector('[data-dose-credited]').dataset.doseCredited)===comparison.weeks[i].planned.milliSets['region.lats']&&
                                            row.cells[3].textContent==='—','lat direct and credited dose are separate; untrained actuals absent');
                                    }
                                    changeField(volume.querySelector('select'),'triceps');
                                    await waitReady(()=>Number(volume.querySelector('[data-muscle-week-volume] tbody tr [data-dose-direct]').dataset.doseDirect)===comparison.weeks[0].planned.milliSets['direct.triceps']);
                                    check(JSON.stringify(await probe())===JSON.stringify(created),'comparison is read-only');
                                    buttonNamed('View Peak block').click();
                                    await waitReady(()=>doc.querySelector('[data-plan-block-switcher]'));
                                    check(doc.querySelector('[data-plan-block-switcher] button[aria-pressed=true]').textContent==='Peak','program block navigation selects actual peak weeks');
                                    authorityEvidence.canonicalOfflineRegionalVolume=true;
                                    await window.verifyGeneratorExecution();
                                    authorityEvidence.offlineCycleWorkingSets={strengthDose,peakDose};
                                    authorityEvidence.canonicalOfflineBackupRestore=true;
                                    authorityEvidence.canonicalOfflineNotesFeedback=true;
                                    authorityEvidence.canonicalOfflineInjury=true;
                                    authorityEvidence.canonicalOfflineGym=true;
                                    authorityEvidence.canonicalOfflineProfile=true;
                                    authorityEvidence.canonicalOfflineStrength=true;
                                    authorityEvidence.canonicalOfflineProgress=true;
                                    authorityEvidence.canonicalOfflineHistoryCorrection=true;
                                    authorityEvidence.canonicalOfflineHistory=true;
                                    check(localStorage.getItem('wpb:v1')===two,'offline startup preserves source bytes');
                                }finally{await releaseFrame(frame);}
                            }finally{await fetch('/__startup-network?blocked=0',{method:'POST'});}
                            const registrations=await navigator.serviceWorker.getRegistrations();
                            for(const reg of registrations.filter(r=>new URL(r.scope).pathname==='/startup/'))await reg.unregister();
                            authorityEvidence.canonicalOfflineStartup=true;
                            authorityEvidence.canonicalStartup=true;
                            authorityEvidence.canonicalBusyRecovery=true;
                            authorityEvidence.canonicalCorruptFenceRecovery=true;
                            authorityEvidence.canonicalMissingFenceRecovery=true;
                            authorityEvidence.canonicalRetry=true;
                        }
                    }finally{
                        await routed?.close?.();
                        localStorage.setItem(ENGINE_AUTHORITY_FENCE_KEY,fenced);
                        await owner.acquire();
                    }
                    console.log('REWRITE_LIBRARY_STAGE_BROWSER',JSON.stringify({sources:2,archivedDeletedSourceRecords:1,revision:completed.revision,
                        coldReopen:true,duplicateCommitPrevented:true,encryptedArchive:true,controllerBinding:true,
                        isolatedLibraryWorkout:true,performedSets:rowCount,activationBlocked:true}));
                }finally{db?.close();other?.close();localStorage.setItem('wpb:v1',raw);}
            }
            const sourceReview=await captureLegacyAppSource(localStorage,{sourceId:p.id,kind:'program',baseCatalog:api.EXERCISES});
            check(sourceReview.status==='legacy_app_source_ready',JSON.stringify(sourceReview.detail));
            const {capture,source,cursor}=sourceReview.packet;
            const scope=await reviewLegacyMigrationScope(capture,source.input,{currentWeekIndex:cursor.weekIndex});
            check(scope.status==='legacy_migration_scope_review',JSON.stringify(scope));
            const bindings=[];
            if(percentage)for(const w of scope.proposal.eligible){
                for(const s of capture.packet.weeks[w.absoluteWeek-1].sessions){
                    const day=shellDayForWeek(p,p.days.find(d=>d.id===s.dayId),w.weekIndex);
                    const row=s.exercises[day.primaryIndex],saved=p.nextEngine.request;
                    const settings=saved.schedule.days.find(d=>d.day===s.sourceDay);
                    const loadingMode=saved.equipment.loading?.exerciseOverrides?.[row.exerciseId]?.mode??
                        p.nextEngine.displayLoadingModes?.[row.exerciseId]??
                        resolveLoadingMode(row.exerciseId,settings.equipmentOverride??saved.equipment.available,saved.equipment.loading);
                    bindings.push({absoluteWeek:w.absoluteWeek,dayId:s.dayId,slotId:row.slotId,
                        equipment:{gymId:'browser-gym',machineInstanceId:'browser-'+row.exerciseId,attachmentId:'none',loadingMode},
                        inventory:{kind:'grid',unit:'lb',minimum:5,maximum:300,increment:5}});
                }
            }
            const derived=await deriveLegacyMigrationContract(capture,source.input,{currentWeekIndex:cursor.weekIndex,
                newPlanId:'browser-migrated',targetPolicyVersion:'rewrite-v1',engineRirResolution:'upper',
                preferences:{includeWarmups:percentage,split:p.config.split},...(percentage?{percentageBindings:bindings}:{})});
            check(derived.status==='legacy_contract_ready',JSON.stringify(derived.detail));
            const args={storage:localStorage,locks:navigator.locks,ownership:owner,sourceReview};
            const a=await openLegacyBrowserStagingStore(args),b=await openLegacyBrowserStagingStore(args);
            const request={expectedWorkspaceRevision:0,sourceId:p.id,stageId:'mobile-stage',candidate:derived.contract};
            const r=await reviewLegacyStage(await a.read(),request);
            check(r.status==='legacy_stage_review',JSON.stringify(r));
            const approve={accepted:true,fingerprint:r.approvalFingerprint};
            const race=await Promise.all([commitLegacyStage(a,request,r,approve,'mobile-a'),commitLegacyStage(b,request,r,approve,'mobile-b')]);
            check(race.filter(x=>x.status==='legacy_stage_committed').length===1,JSON.stringify(race.map(x=>[x.status,x.reason])));
            const reopened=await a.read(),stage=reopened.legacyMigrationStaging[0];
            check(reopened.revision===1&&reopened.legacyMigrationStaging.length===1&&reopened.plans.length===0,'stage scope');
            check(localStorage.getItem('wpb:v1')===raw&&!localStorage.getItem('wpb:live'),'original store changed');
            const persisted=localStorage.getItem(LEGACY_STAGE_KEY);
            // Simulate the legacy app saving a newer snapshot: the
            // staging adapter must refuse, not overwrite or reset.
            localStorage.setItem('wpb:v1',JSON.stringify({...JSON.parse(raw),savedAt:1001}));
            let stale=false;try{await a.read();}catch(e){stale=e.code==='LEGACY_APP_SOURCE_STALE';}
            check(stale&&localStorage.getItem(LEGACY_STAGE_KEY)===persisted,'stale source not protected');
            localStorage.setItem('wpb:v1',raw);
            const plan=stage.candidate.plan;
            const totalSets=plan.weeks.reduce((n,w)=>n+w.audit.workingSets,0);
            const sourceSets=scope.proposal.eligible.reduce((n,w)=>n+w.workingSets,0);
            const references=plan.weeks.flatMap(w=>w.sessions.flatMap(s=>s.exercises.filter(e=>e.prescription.legacyPercentageReference)));
            check(totalSets===sourceSets,'staged working volume mismatch');
            check(!percentage||(plan.legacyPercentageMigration?.activationBlocked===true&&references.length===bindings.length&&references.length>0),'missing inactive percentage references');
            let recovery=null;
            if(percentage){
                const {openLegacyShadowCheckpointStore,LEGACY_SHADOW_CHECKPOINT_KEY}=await import('/rewrite-engine/legacy-shadow-checkpoint-store.mjs');
                const {initializeCalendar,calendarToday,addCalendarDays}=await import('/rewrite-engine/training-calendar.mjs');
                const {reviewPercentageShadowStart,acceptPercentageShadowStart}=await import('/rewrite-engine/legacy-percentage-shadow.mjs');
                const {applyScheduledWorkoutEvent}=await import('/rewrite-engine/scheduled-workout.mjs');
                const candidate={status:'legacy_candidate_review',proposal:stage.candidate,approvalFingerprint:stage.candidateFingerprint};
                const shadowPlan=structuredClone(plan);shadowPlan.calendar=initializeCalendar(shadowPlan).calendar;
                let state={revision:0,legacyPercentageShadow:true,plans:[shadowPlan],coachingReceipts:[],finishedWorkouts:[],activeWorkout:null};
                const firstDate='2026-12-01';
                const buildStart=(today,index)=>{
                    const active=state.plans[0],next=calendarToday(active,today).next;
                    const session=active.weeks.find(w=>w.id===next.weekId).sessions.find(s=>s.dayId===next.dayId);
                    return {expectedWorkspaceRevision:state.revision,expectedPlanRevision:active.revision,planId:plan.id,
                    sessionId:next.id,workoutId:'mobile-shadow-'+index,today,issuedAt:Date.parse(today+'T15:00:00Z'),
                    equipment:session.exercises.map(e=>{
                        const pct=e.prescription.legacyPercentageReference?.reference;
                        return pct?{slotId:e.slotId,gymId:pct.equipment.gymId,equipmentInstanceId:pct.equipment.machineInstanceId,
                            attachmentId:pct.equipment.attachmentId,inventory:pct.inventory,
                            rirByPosition:pct.targets.map(t=>t.amrap?2:t.rirRange[1])}:
                            {slotId:e.slotId,gymId:'browser-gym',equipmentInstanceId:'browser-'+e.exerciseId,attachmentId:'none',
                                inventory:{kind:'grid',unit:'lb',minimum:5,maximum:300,increment:5},calibrationLoad:40};
                    })};
                };
                const today=firstDate,start=buildStart(today,0);
                const reviewed=await reviewPercentageShadowStart(capture,source.input,derived.contract,candidate,state,start);
                check(reviewed.status==='legacy_percentage_shadow_review',JSON.stringify(reviewed));
                const started=await acceptPercentageShadowStart(capture,source.input,derived.contract,candidate,state,start,reviewed,
                    {accepted:true,fingerprint:reviewed.approvalFingerprint});
                check(started.status==='training_ready',JSON.stringify(started));state=started.workspace;
                const commands=[{kind:'start',request:start,approvalFingerprint:reviewed.approvalFingerprint}];
                const checkpoint=async()=>({schemaVersion:1,candidateFingerprint:candidate.approvalFingerprint,
                    commands:structuredClone(commands),workspaceFingerprint:await fingerprint(state)});
                const opts={...args,contract:derived.contract,candidate};
                const c=await openLegacyShadowCheckpointStore(opts),d=await openLegacyShadowCheckpointStore(opts);
                const first=await checkpoint();
                const saves=await Promise.all([c.save(null,first),d.save(null,first)]);
                check(saves.filter(Boolean).length===1,'shadow checkpoint race');
                const prior=await c.read(),live=state.activeWorkout,row=live.rows[0];
                const exposed=await c.read();
                exposed.workspace.revision=999;exposed.checkpoint.commands.length=0;
                const privateRead=await c.read();
                check(privateRead.workspace.revision===state.revision&&privateRead.checkpoint.commands.length===1,
                    'caller mutated private verified cache');
                const event={id:'mobile-shadow-set',workoutId:live.workoutId,expectedRevision:live.revision,
                    type:'complete',at:live.lastEventAt+35000,rowId:row.id,actual:{load:row.issuedTarget.load,
                        reps:row.issuedTarget.reps,rir:row.issuedTarget.rir,unit:row.issuedTarget.unit}};
                const eventRequest={expectedWorkspaceRevision:state.revision,today,event};
                const applied=applyScheduledWorkoutEvent(state,eventRequest);
                check(applied.status==='training_ready',JSON.stringify(applied));state=applied.workspace;
                commands.push({kind:'event',request:eventRequest});
                const final=await checkpoint();
                const bad=structuredClone(final);bad.workspaceFingerprint='0'.repeat(64);
                let invalidRejected=false;
                try{await c.save(prior.integrityFingerprint,bad);}catch(e){invalidRejected=e.code==='SHADOW_RECOVERY_WORKSPACE_MISMATCH';}
                check(invalidRejected&&(await c.read()).integrityFingerprint===prior.integrityFingerprint,
                    'invalid incremental append changed checkpoint');
                const appendStart=performance.now();
                check(await c.save(prior.integrityFingerprint,final),'shadow append failed');
                const appendMs=performance.now()-appendStart;
                check(!(await d.save(prior.integrityFingerprint,final)),'stale checkpoint accepted');
                // Exercise a full working week plus a partially logged next
                // workout. Persist every set independently; measure the
                // whole checkpoint build + save path, not just storage.
                let token=(await c.read()).integrityFingerprint;
                const samples=[];
                const persist=async()=>{
                    const t=performance.now(),value=await checkpoint();
                    check(await c.save(token,value),'long-history append failed');
                    token=(await c.read()).integrityFingerprint;
                    samples.push(performance.now()-t);
                };
                const log=async(date,type,extra={})=>{
                    const live=state.activeWorkout;
                    const event={id:'long-shadow-'+(live.revision+1),workoutId:live.workoutId,expectedRevision:live.revision,
                        type,at:Math.max(live.lastEventAt+35000,live.timer?.deadline??0),...extra};
                    const request={expectedWorkspaceRevision:state.revision,today:date,event};
                    const applied=applyScheduledWorkoutEvent(state,request);
                    check(applied.status==='training_ready',JSON.stringify(applied));state=applied.workspace;
                    commands.push({kind:'event',request});
                    await persist();
                };
                const completeRow=(date,row)=>log(date,'complete',{rowId:row.id,actual:{load:row.issuedTarget.load,
                    reps:row.issuedTarget.reps,rir:row.issuedTarget.rir,unit:row.issuedTarget.unit}});
                const weekSessions=shadowPlan.weeks[0].sessions.length;
                for(let n=0;n<=weekSessions;n++){
                    const date=addCalendarDays(firstDate,n<weekSessions?[0,1,3,5][n]:7);
                    if(n>0){
                        const request=buildStart(date,n),review=await reviewPercentageShadowStart(capture,source.input,derived.contract,candidate,state,request);
                        check(review.status==='legacy_percentage_shadow_review',JSON.stringify(review));
                        const started=await acceptPercentageShadowStart(capture,source.input,derived.contract,candidate,state,request,review,
                            {accepted:true,fingerprint:review.approvalFingerprint});
                        check(started.status==='training_ready',JSON.stringify(started));state=started.workspace;
                        commands.push({kind:'start',request,approvalFingerprint:review.approvalFingerprint});
                        await persist();
                    }
                    const pending=state.activeWorkout.rows.filter(r=>r.status==='pending');
                    for(const row of (n===weekSessions?pending.slice(0,1):pending))await completeRow(date,row);
                    if(n<weekSessions)await log(date,'finish');
                }
                const expectedSets=shadowPlan.weeks[0].audit.workingSets;
                check(state.finishedWorkouts.length===weekSessions&&state.coachingReceipts.reduce((n,r)=>n+r.sets.length,0)===expectedSets,
                    'long-history weekly dose changed');
                const sorted=[...samples].sort((a,b)=>a-b),timings={count:samples.length,
                    medianMs:sorted[Math.ceil(sorted.length/2)-1],p95Ms:sorted[Math.ceil(sorted.length*.95)-1],maxMs:sorted.at(-1)};
                const latest=await checkpoint();
                const after=await c.read(),saved=localStorage.getItem(LEGACY_SHADOW_CHECKPOINT_KEY);
                check(await fingerprint(after.workspace)===latest.workspaceFingerprint,'shadow workspace changed');
                let prefixRejected=false;
                try{await c.save(after.integrityFingerprint,first);}catch(e){prefixRejected=e.code==='SHADOW_CHECKPOINT_PREFIX_CHANGED';}
                check(prefixRejected,'shadow checkpoint rollback accepted');
                localStorage.setItem('wpb:v1',JSON.stringify({...JSON.parse(raw),savedAt:1002}));
                let sourceRejected=false;
                try{await c.read();}catch(e){sourceRejected=e.code==='LEGACY_APP_SOURCE_STALE';}
                localStorage.setItem('wpb:v1',raw);
                check(sourceRejected&&localStorage.getItem(LEGACY_SHADOW_CHECKPOINT_KEY)===saved,'shadow stale source changed checkpoint');
                recovery={contract:derived.contract,workspaceFingerprint:latest.workspaceFingerprint,bytes:saved.length,commands:commands.length,appendMs,timings,finishedWorkouts:weekSessions,workingSets:expectedSets};
            }
            return {percentage,recovery,authorityEvidence,portableMigrated,sourceId:p.id,raw,stageFingerprint:await fingerprint(stage),stageBytes:persisted.length,
                workingSets:plan.weeks[0].audit.workingSets,totalSets,sourceSets,percentageReferences:references.length,race:race.map(x=>x.status)};
        }finally{owner.release();}
    },{percentage,verifyStartup,SERVED});
    const portable=initial.portableMigrated;
    delete initial.portableMigrated;
    if(portable){
        const destination=await browser.createBrowserContext(),target=await classicScreens(await destination.newPage());
        const origin='http://127.0.0.1:'+server.address().port;
        try{
            await target.setViewport({width:393,height:852,deviceScaleFactor:2,isMobile:true,hasTouch:true});
            await target.goto(origin+'/startup/index.html',{waitUntil:'load'});
            await target.waitForSelector('.wpb-rewrite-training',{visible:true,timeout:30000});
            const read=()=>target.evaluate(async()=>{
                const {inspectExistingEngineWorkspace,ENGINE_AUTHORITY_FENCE_KEY}=await import('/modules/app-storage-ownership.js');
                return {workspace:await inspectExistingEngineWorkspace(indexedDB),marker:localStorage.getItem(ENGINE_AUTHORITY_FENCE_KEY),
                    legacy:localStorage.getItem('wpb:v1'),live:localStorage.getItem('wpb:live')};
            });
            const click=async title=>{
                await target.waitForFunction(title=>[...document.querySelectorAll('button')].some(b=>b.textContent.trim()===title&&!b.disabled),{timeout:30000},title);
                await target.evaluate(title=>[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===title&&!b.disabled).click(),title);
            };
            const password=async title=>target.evaluate(title=>{
                const field=[...document.querySelectorAll('label')].find(l=>l.textContent===title).querySelector('input');
                Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(field,'migrated backup portability fixture');
                field.dispatchEvent(new Event('input',{bubbles:true}));
            },title);
            const before=await read();
            assert.equal(before.workspace.revision,0);
            await navigate(target,'Data');
            await target.waitForSelector('[data-workspace-backup]');
            await target.evaluate(bytes=>{
                const input=document.querySelector('[data-workspace-backup] input[type=file]');
                const transfer=new DataTransfer();
                transfer.items.add(new File([bytes],'migrated-transfer.json',{type:'application/json'}));
                input.files=transfer.files;input.dispatchEvent(new Event('change',{bubbles:true}));
            },portable.backup);
            await password('Passphrase for selected file');
            await click('Review restore');
            await target.waitForSelector('[data-fresh-device-adoption]',{visible:true,timeout:30000});
            assert.deepEqual(await read(),before);
            await password('Safety-copy passphrase (12 or more characters)');
            await click('Prepare current safety copy');
            await target.waitForSelector('[data-restore-review] a[download]');
            await target.click('[data-restore-review] a[download]');
            await target.click('[data-restore-review] input[type=checkbox]');
            await click('Replace workspace with reviewed backup');
            await target.waitForFunction(()=>!document.querySelector('[data-restore-review]'),{timeout:30000});
            const restored=await read(),source=portable.workspace;
            assert.equal(restored.marker,before.marker);
            assert.equal(restored.legacy,null);assert.equal(restored.live,null);
            assert.deepEqual(restored.workspace.engineAuthority,before.workspace.engineAuthority);
            for(const field of ['plans','history','finishedWorkouts','coachingReceipts','legacyLibraryStage','legacyLibraryMaterialization','initialTransferAssembly'])
                assert.deepEqual(restored.workspace[field],source[field],field);
            assert.deepEqual(restored.workspace.freshBackupAdoption.legacyAuthority,source.engineAuthority);
            await target.reload({waitUntil:'load'});
            await target.waitForSelector('[data-next-session]',{visible:true,timeout:30000});
            assert.deepEqual(await read(),restored);
            const archive=await target.evaluate(async()=>{
                const {inspectExistingEngineWorkspace}=await import('/modules/app-storage-ownership.js');
                const {readArchivedLegacyHistory}=await import('/rewrite-engine/legacy-library-stage.mjs');
                return readArchivedLegacyHistory(await inspectExistingEngineWorkspace(indexedDB),{programId:'deleted-program'});
            });
            assert.equal(archive.records[0].record.id,'archived-orphan');
            // A second transfer from this adopted device must retain the original
            // migration receipt, not treat it as a new legacy data source.
            const forwarded=await target.evaluate(async()=>{
                const {inspectExistingEngineWorkspace}=await import('/modules/app-storage-ownership.js');
                const {createFreshAuthorityGenesis}=await import('/rewrite-engine/browser-engine-authority.mjs');
                const {createEncryptedWorkspaceBackup,reviewWorkspaceRestore}=await import('/rewrite-engine/workspace-backup.mjs');
                const backup=await createEncryptedWorkspaceBackup(await inspectExistingEngineWorkspace(indexedDB),'forwarded backup fixture');
                return reviewWorkspaceRestore(await createFreshAuthorityGenesis('third-fixture-device'),backup.backup,'forwarded backup fixture');
            });
            assert.equal(forwarded.status,'workspace_restore_review');
            assert.deepEqual(forwarded.proposal.freshDeviceAdoption.legacyAuthority,source.engineAuthority);
            console.log('REWRITE_MIGRATED_BACKUP_ADOPTION_BROWSER',JSON.stringify({reviewed:true,archivePreserved:true,completedHistoryPreserved:true,localAuthorityPreserved:true,coldReopen:true,forwardedReview:true}));
        }finally{await destination.close();}
    }
    await page.reload({waitUntil:'load'});
    if(profiler)await profiler.detach();
    const reopened=await page.evaluate(async(initial)=>{
        const api=await import('/modules/engine-api.js');
        const {createAppStorageOwnership}=await import('/modules/app-storage-ownership.js');
        const {captureLegacyAppSource}=await import('/rewrite-engine/legacy-app-source.mjs');
        const {discardLegacyStage}=await import('/rewrite-engine/legacy-migration-staging.mjs');
        const {openLegacyBrowserStagingStore,LEGACY_STAGE_KEY}=await import('/rewrite-engine/legacy-browser-staging.mjs');
        const {fingerprint}=await import('/rewrite-engine/plan-operations.mjs');
        const owner=createAppStorageOwnership(navigator.locks);await owner.acquire();
        try{
            const sourceReview=await captureLegacyAppSource(localStorage,{sourceId:initial.sourceId,kind:'program',baseCatalog:api.EXERCISES});
            const store=await openLegacyBrowserStagingStore({storage:localStorage,locks:navigator.locks,ownership:owner,sourceReview});
            const w=await store.read(),stage=w.legacyMigrationStaging[0];
            if(w.revision!==1||await fingerprint(stage)!==initial.stageFingerprint)throw Error('cold reload mismatch');
            let recoveredShadow=false;
            if(initial.recovery){
                const {openLegacyShadowCheckpointStore,LEGACY_SHADOW_CHECKPOINT_KEY}=await import('/rewrite-engine/legacy-shadow-checkpoint-store.mjs');
                const candidate={status:'legacy_candidate_review',proposal:stage.candidate,approvalFingerprint:stage.candidateFingerprint};
                const shadow=await openLegacyShadowCheckpointStore({storage:localStorage,locks:navigator.locks,ownership:owner,
                    sourceReview,contract:initial.recovery.contract,candidate});
                const coldStart=performance.now();
                const loaded=await shadow.read(),saved=localStorage.getItem(LEGACY_SHADOW_CHECKPOINT_KEY);
                const coldReplayMs=performance.now()-coldStart;
                if(await fingerprint(loaded.workspace)!==initial.recovery.workspaceFingerprint||
                    loaded.checkpoint.commands.length!==initial.recovery.commands||!loaded.workspace.activeWorkout||
                    loaded.workspace.finishedWorkouts.length!==initial.recovery.finishedWorkouts||
                    loaded.workspace.coachingReceipts.reduce((n,r)=>n+r.sets.length,0)!==initial.recovery.workingSets)
                    throw Error('cold shadow checkpoint mismatch');
                const corrupted=JSON.parse(saved);corrupted.state.checkpoint.commands.pop();
                localStorage.setItem(LEGACY_SHADOW_CHECKPOINT_KEY,JSON.stringify(corrupted));
                let rejected=false;try{await shadow.read();}catch(e){rejected=e.code==='SHADOW_CHECKPOINT_INTEGRITY_CONFLICT';}
                localStorage.setItem(LEGACY_SHADOW_CHECKPOINT_KEY,saved);
                if(!rejected)throw Error('corrupted shadow checkpoint accepted');
                recoveredShadow={coldReplayMs};
            }
            const discard=await discardLegacyStage(store,{accepted:true,stageId:stage.id,operationId:'mobile-discard',
                expectedWorkspaceRevision:w.revision,stageFingerprint:initial.stageFingerprint});
            if(discard.status!=='legacy_stage_discarded')throw Error(JSON.stringify(discard));
            const after=await store.read();
            if(localStorage.getItem('wpb:v1')!==initial.raw||after.plans.length||after.legacyMigrationStaging.length)throw Error('discard changed original');
            return {revision:after.revision,journal:after.legacyMigrationJournal.length,stageCount:after.legacyMigrationStaging.length,
                originalUnchanged:true,recoveredShadow,stageBytes:localStorage.getItem(LEGACY_STAGE_KEY).length};
        }finally{owner.release();}
    },initial);
    if(!percentage){
        assert.equal(initial.workingSets,71);
        assert.ok(initial.authorityEvidence?.performedSets>0);
        assert.equal(initial.authorityEvidence.coldAuthority,true);
        if(verifyStartup)for(const key of ['canonicalStartup','canonicalBusyRecovery','canonicalCorruptFenceRecovery',
            'canonicalMissingFenceRecovery','canonicalRetry','canonicalOfflineStartup'])
            assert.equal(initial.authorityEvidence[key],true,key);
        console.log('REWRITE_ENGINE_AUTHORITY_BROWSER',JSON.stringify(initial.authorityEvidence));
    }
    else assert.ok(initial.percentageReferences>0);
    assert.equal(initial.totalSets,initial.sourceSets);
    assert.equal(reopened.revision,2);
    assert.equal(reopened.journal,2);
    assert.equal(reopened.originalUnchanged,true);
    assert.equal(Boolean(reopened.recoveredShadow),percentage);
    console.log('LEGACY_MOBILE_STAGING',JSON.stringify({...initial,raw:undefined,recovery:initial.recovery?{bytes:initial.recovery.bytes,commands:initial.recovery.commands,appendMs:initial.recovery.appendMs,timings:initial.recovery.timings,finishedWorkouts:initial.recovery.finishedWorkouts,workingSets:initial.recovery.workingSets}:null,...reopened}));
    await context.close();
    }
    // Reuse the measured advanced five-day benchmark source for an actual
    // migrated high-volume review, independent of the small authority and
    // timer fixtures above. The incumbent has only standard/minimalist;
    // high_volume is the explicit replacement reconstruction preference.
    if(verifyStartup){
        const context=await browser.createBrowserContext(),page=await classicScreens(await context.newPage());
        try{
            await page.setViewport({width:393,height:852,deviceScaleFactor:2,isMobile:true,hasTouch:true});
            await page.goto('http://127.0.0.1:'+server.address().port+'/',{waitUntil:'load'});
            page.on('console',message=>{const line=message.text();if(line.startsWith('REWRITE_LIFECYCLE_')||line.startsWith('REWRITE_QUEUED_RENDERED_CONSENT'))console.log(line);});
            const evidence=await page.evaluate(async()=>{
                const api=await import('/modules/engine-api.js');
                const {EXERCISES}=await import('/modules/next-engine/exercise-db.js');
                const {commonIntentFixture}=await import('/rewrite-engine/benchmark-fixture.mjs');
                const {createAppStorageOwnership}=await import('/modules/app-storage-ownership.js');
                const {openBrowserWorkspaceStore}=await import('/rewrite-engine/browser-workspace-store.mjs');
                const {createBrowserTrainingController}=await import('/rewrite-engine/browser-training-controller.mjs');
                const {reviewMigratedConstruction}=await import('/rewrite-engine/migrated-construction-inputs.mjs');
                const {fingerprint}=await import('/rewrite-engine/plan-operations.mjs');
                const {executablePredecessor}=await import('/rewrite-engine/catalog-contract.mjs');
                const check=(v,m)=>{if(!v)throw Error(m);};
                const concise=r=>({status:r.status,reason:r.reason,detail:r.detail,seededAttempt:r.seededAttempt});
                const f=commonIntentFixture(api,120);let seq=0;
                const built=api.generateNextCycleForShell({legacyExercises:api.EXERCISES,
                    config:f.config,banned:f.banned,seed:f.seed,templateId:'custom',blocks:f.blocks,
                    adaptBetweenBlocks:false,adaptTrainingSplit:false,makeId:()=> 'high-migrated-'+(++seq)});
                // Use the actual saved per-week links, not a fabricated destination pair.
                // Preserve the 18-week source and its existing dose. One adjacent
                // advanced row per method exercises the same real transfer,
                // reconstruction and cold authority path as ordinary rows.
                const {captureLegacyProgram}=await import('/rewrite-engine/legacy-capture.mjs');
                const pairedMethods=new Set(),pairDiagnostics=[];
                for(const program of built.blocks){
                    const captured=await captureLegacyProgram({program,legacyExercises:api.EXERCISES,history:[]});
                    check(captured.status==='legacy_capture_ready','capture actual advanced pair source');
                    for(const week of captured.packet.weeks)for(const s of week.sessions){
                        const local=program.nextWeekPrescriptions?.[s.dayId+':0']?.[week.weekIndex];
                        for(let i=0;i<s.exercises.length-1;i++){
                            const [a,b]=s.exercises.slice(i,i+2),method=a.resolvedCell.progressionStyle;
                            if(!['wave','e1rm'].includes(method)||pairedMethods.has(method))continue;
                            const reasons=[];
                            if(!local)reasons.push('missing first cell');
                            if(local?.supersetLinks?.length)reasons.push('already paired');
                            if(!['primary_strength','secondary_strength'].includes(a.resolvedCell.role))reasons.push('advanced role');
                            if([a,b].some(e=>e.protected||e.resolvedCell.tech||e.resolvedCell.effortProfile))reasons.push('protected or advanced effort');
                            if(!['double','dynamic','linear','ladder'].includes(b.resolvedCell.progressionStyle))reasons.push('second progression');
                            const cells=s.exercises.map((e,j)=>program.nextWeekPrescriptions?.[s.dayId+':'+j]?.[week.weekIndex]);
                            if(cells.some(c=>!c))reasons.push('missing saved roster cell');
                            pairDiagnostics.push({method,week:week.weekIndex,day:s.dayId,ids:[a.exerciseId,b.exerciseId],reasons});
                            if(reasons.length)continue;
                            // Explicit identities are the incumbent's supported
                            // week-local roster format. Older uniform saves
                            // have no supersetLinks array until an edit.
                            for(const [j,e] of s.exercises.entries()){
                                const c=cells[j];
                                if(c.rosterIdentity)check(c.rosterIdentity.legacyId===e.legacyExerciseId&&c.rosterIdentity.exerciseId===e.exerciseId,'existing identity matches captured row');
                                else c.rosterIdentity={schemaVersion:1,legacyId:e.legacyExerciseId,exerciseId:e.exerciseId};
                            }
                            local.rosterLength=s.exercises.length;
                            local.supersetLinks=[i];pairedMethods.add(method);
                            program.config.noSupersets=false;
                            program.nextEngine.request.restrictions.allowSupersets=true;
                            break;
                        }
                    }
                    const after=await captureLegacyProgram({program,legacyExercises:api.EXERCISES,history:[]});
                    check(after.status==='legacy_capture_ready',JSON.stringify(concise(after)));
                    check(JSON.stringify(after.packet.weeks.map(w=>w.workingSets))===JSON.stringify(captured.packet.weeks.map(w=>w.workingSets)),'fixture adds no dose');
                }
                console.log('REWRITE_LIFECYCLE_ADVANCED_PAIR_FIXTURE',JSON.stringify({methods:[...pairedMethods],diagnostics:pairDiagnostics}));
                check(pairedMethods.size===2,'actual saved wave and e1RM pair fixtures '+JSON.stringify(pairDiagnostics));
                // A deliberately separate archived workout leaves all 18 source
                // weeks unstarted. These are synthetic test actuals, not a
                // comparable receipt for the advanced cycle or a load basis.
                const archivedActual={id:'advanced-prior-log',programId:'deleted-advanced-prior',dayId:'prior-day',weekIndex:1,
                    date:Date.parse('2026-10-01T12:00Z'),unit:'lb',gymId:'prior-gym',perf:{'barbell-bench':{sets:[
                        {done:true,w:185,r:8,rir:2,rirReported:true,workingSetIndex:0},{done:true,w:185,r:8,rir:2,rirReported:true,workingSetIndex:1}]}}};
                const raw=JSON.stringify({v:api.STORE_VERSION,savedAt:1000,saved:built.blocks,cycles:[built.cycle],
                    history:[archivedActual],custom:[],drafts:{},pinnedId:built.blocks[0].id,unit:'lb',warmupCard:false});
                localStorage.setItem('wpb:v1',raw);
                const owner=createAppStorageOwnership(navigator.locks);await owner.acquire();
                let store;
                try{
                    // The same isolated browser context first exercises the
                    // owned, presentation-only Endless source review. Its
                    // unresolved transfer flag and untouched source remain
                    // visible; no workspace initialization during preview.
                    const {config:ordinaryConfig,ids}=await import('/verification/m265-generation-fixture.mjs');
                    const endless=api.generateNextProgramForShell({legacyExercises:api.EXERCISES,seed:7010,
                        config:{...ordinaryConfig,goal:'hypertrophy',weeks:2,deload:true,endless:true,progressionStyle:'double',noSupersets:true,noBodyweight:true},
                        makeId:ids('browser-endless-review')}).program;
                    const endlessRaw=JSON.stringify({v:api.STORE_VERSION,savedAt:1000,saved:[endless],cycles:[],history:[],custom:[],drafts:{},pinnedId:endless.id,unit:'lb'});
                    const {createElement:reviewElement}=await import('react'),{createRoot:reviewRoot}=await import('react-dom/client');
                    const {EngineTransferInventory}=await import('/modules/backup-restore-panel.js');
                    const {reviewInitialLegacyTransfer,reviewInitialTransferProgramming}=await import('/rewrite-engine/legacy-app-source.mjs');
                    const {reviewInitialTransferContinuity,reviewInitialTransferAssembly,verifyInitialTransferAssemblyReceipt}=await import('/rewrite-engine/legacy-library-stage.mjs');
                    const {reviewInitialContinuousSource}=await import('/rewrite-engine/legacy-continuous-transfer.mjs');
                    const host=document.createElement('div');document.body.append(host);
                    const root=reviewRoot(host);
                    const wait=async(fn,description='continuous UI',timeoutMs=30000)=>{const until=performance.now()+timeoutMs;
                        do{const v=fn();if(v)return v;await new Promise(r=>setTimeout(r,25));}while(performance.now()<until);
                        throw Error(description+' timeout: '+host.textContent.slice(-3000));};
                    const button=title=>[...host.querySelectorAll('button')].find(b=>b.textContent.trim()===title&&!b.disabled);
                    const select=(field,value)=>{Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(field,value);field.dispatchEvent(new Event('change',{bubbles:true}));};
                    let continuousSourceUI=false,continuousColdRecovery=null,initialContinuousCommand=null,continuousAuthorityAcceptance=null;
                    localStorage.setItem('wpb:v1',endlessRaw);
                    try{
                        root.render(reviewElement(EngineTransferInventory,{isolated:true,
                            readInventory:()=>reviewInitialLegacyTransfer(localStorage,{ownership:owner}),
                            readContinuousSource:request=>reviewInitialContinuousSource(localStorage,{...request,ownership:owner,baseCatalog:api.EXERCISES}),
                            readProgramming:request=>reviewInitialTransferProgramming(localStorage,{...request,ownership:owner,baseCatalog:api.EXERCISES}),
                            readContinuity:async request=>{
                                const review=await reviewInitialTransferContinuity(localStorage,{...request,ownership:owner,baseCatalog:api.EXERCISES});
                                if(review.status==='initial_transfer_continuity_review')initialContinuousCommand={...structuredClone(request),
                                    continuityFingerprint:review.reviewFingerprint,baseCatalog:api.EXERCISES};
                                return review;
                            }}));
                        (await wait(()=>button('Review saved training'))).click();
                        const reviewForm=await wait(()=>host.querySelector('[data-continuous-source-review]'));
                        reviewForm.open=true;
                        const fields=[...reviewForm.querySelectorAll('select')].filter(el=>el.closest('details')===reviewForm);
                        check(fields.length===3,'continuous review explicit intent');
                        select(fields[0],'include_unstarted');select(fields[1],'upper');select(fields[2],'no');
                        (await wait(()=>button('Preview continuous source'))).click();
                        const result=await wait(()=>reviewForm.querySelector('[data-continuous-source-result]'));
                        check(result.textContent.includes('3 saved weeks reviewed')&&result.textContent.includes('Productive baseline: 71 working sets')&&
                            result.textContent.includes('Transfer remains blocked'),'real continuous source preview and boundary disclosure');
                        check(![...host.querySelectorAll('button')].some(b=>/Apply|Save transfer|Activate/.test(b.textContent)),'no activation or save action in blocked review');
                        check(localStorage.getItem('wpb:v1')===endlessRaw,'source preview did not write');
                        continuousSourceUI=true;
                        (await wait(()=>button('Choose inactive archive for review'))).click();
                        (await wait(()=>button('Review candidate programming'))).click();
                        const programming=await wait(()=>host.querySelector('[data-transfer-programming-review]'));
                        check(programming.textContent.includes('1 reviewed · 0 unresolved')&&programming.textContent.includes('Inactive continuous archive'),
                            'explicit complete-library continuous programming review: '+programming.textContent);
                        const calendar=await wait(()=>host.querySelector('[data-transfer-calendar-choices]'));
                        select(calendar.querySelector('select'),'flexible');
                        (await wait(()=>button('Review calendar continuity'))).click();
                        const continuityUI=await wait(()=>host.querySelector('[data-transfer-continuity-review]'));
                        check(continuityUI.textContent.includes('Next workout continuity verified'),'continuous initial calendar review: '+continuityUI.textContent);
                        check(localStorage.getItem('wpb:v1')===endlessRaw,'initial archive preflight unchanged source');
                        // Extend the existing browser fixture into the real
                        // owned IndexedDB transaction and cold-open journey.
                        const {continuousPreset}=await import('/rewrite-engine/continuous-policy.mjs');
                        const {verifyLibraryMaterialization}=await import('/rewrite-engine/legacy-library-stage.mjs');
                        const {calendarToday}=await import('/rewrite-engine/training-calendar.mjs');
                        const {ENGINE_WORKSPACE_DB}=await import('/modules/app-storage-ownership.js');
                        const open=()=>openBrowserWorkspaceStore({indexedDB,ownership:owner});
                        // Persist the exact rendered initial review atomically in
                        // a separate inactive assembly, then cold reopen and
                        // discard it. Do not train in this pre-authority store.
                        check(initialContinuousCommand!==null,'exact rendered continuity intent captured');
                        const assemblyRequest={...initialContinuousCommand,operationId:'browser-endless-initial-assembly',
                            settings:{gym:null,injuries:false,profile:null}};
                        const assembly=await reviewInitialTransferAssembly(localStorage,{...assemblyRequest,ownership:owner});
                        check(assembly.status==='initial_transfer_assembly_review',JSON.stringify(concise(assembly)));
                        store=await open();
                        const command={storage:localStorage,request:assemblyRequest,review:assembly,
                            approval:{accepted:true,fingerprint:assembly.approvalFingerprint}};
                        check((await store.initializeReviewedTransfer({...command,approval:{accepted:false,fingerprint:assembly.approvalFingerprint}})).reason===
                            'EXACT_INITIAL_TRANSFER_APPROVAL_REQUIRED','inactive assembly requires explicit consent');
                        const saved=await store.initializeReviewedTransfer(command);
                        check(saved.status==='initial_transfer_saved',JSON.stringify(concise(saved)));
                        store.close();store=await open();
                        const savedWorkspace=await store.read(),savedReview=await store.reviewSavedTransfer(localStorage);
                        check(await verifyInitialTransferAssemblyReceipt(savedWorkspace)&&
                            await fingerprint(savedWorkspace)===await fingerprint(saved.workspace)&&
                            savedReview.status==='saved_initial_transfer_review'&&savedReview.proposal.sourceMatches&&
                            savedWorkspace.engineAuthority===undefined&&savedWorkspace.plans[0].legacyContinuousRehearsal.activationBlocked===true,
                            'cold initial assembly receipt and authority fence');
                        const discarded=await store.discardReviewedTransfer({storage:localStorage,review:savedReview,
                            approval:{accepted:true,fingerprint:savedReview.reviewFingerprint}});
                        check(discarded.status==='initial_transfer_discarded',JSON.stringify(concise(discarded)));
                        check(localStorage.getItem('wpb:v1')===endlessRaw,'initial archive discard preserves original');
                        check(await store.initializeEmpty({accepted:true}),'initialize independent isolated continuous rehearsal');
                        const bind=()=>createBrowserTrainingController(store,{legacyMigration:{storage:localStorage,ownership:owner,baseCatalog:api.EXERCISES}});
                        let training=bind();
                        const inventory=await training.inspectLegacyLibrary(),planId='browser-endless-materialized',today='2026-12-01';
                        check(inventory.status==='legacy_library_inventory_ready','continuous inventory ready');
                        const requests=[{kind:'program',sourceId:endless.id,newPlanId:planId,disposition:'migrate_continuous_rehearsal',
                            acceptInactiveSourceArchive:true,targetPolicyVersion:'rewrite-v1',currentWeekMode:'include_unstarted',
                            engineRirResolution:'upper',includeWarmups:false,manualRirMode:'preserve_range',effortProfileMode:'reviewed_profile',
                            techniqueMigrationMode:'reviewed_replacement',configuration:continuousPreset('guided',{
                                volume:true,phase:true,exercises:true,deload:true}).configuration}];
                        const stagedReview=await training.reviewLegacyLibraryStage({inventory,requests});
                        check(stagedReview.status==='library_stage_review',JSON.stringify(concise(stagedReview)));
                        const staged=await training.acceptLegacyLibraryStage({inventory,requests,review:stagedReview,
                            approval:{accepted:true,fingerprint:stagedReview.approvalFingerprint},operationId:'browser-endless-stage'});
                        check(staged.status==='library_stage_committed',JSON.stringify(concise(staged)));
                        const calendarChoices=[{planId,mode:'flexible'}],cutover=await training.reviewLegacyCutover({requests,today,calendarChoices});
                        check(cutover.status==='library_cutover_continuity_review',JSON.stringify(concise(cutover)));
                        const materialized=await training.materializeReviewedLegacyLibrary({requests,today,calendarChoices,review:cutover,
                            approval:{accepted:true,fingerprint:cutover.reviewFingerprint},operationId:'browser-endless-materialize'});
                        check(materialized.status==='library_materialized',JSON.stringify(concise(materialized)));
                        const initial=await store.read(),initialHash=await fingerprint(initial);
                        store.close();store=await open();training=bind();
                        let current=await store.read();
                        check(await fingerprint(current)===initialHash&&await verifyLibraryMaterialization(current),'actual IndexedDB cold materialization');
                        const initialWeeks=structuredClone(current.plans[0].weeks),sessions=initialWeeks.reduce((n,w)=>n+w.sessions.length,0);
                        const trainRound=async({current,training,planId,today,sessions,prefix})=>{
                        for(let i=0;i<sessions;i++){
                            const date=new Date(Date.parse(today+'T15:00Z')+i*86400000).toISOString().slice(0,10),issuedAt=Date.parse(date+'T15:00Z');
                            const plan=current.plans[0],next=calendarToday(plan,date).next;
                            const week=plan.weeks.find(w=>w.id===next.weekId),session=week.sessions.find(s=>s.dayId===next.dayId);
                            const equipment=session.exercises.map(e=>{
                                const instance='round-stock-'+e.exerciseId,prior=(current.coachingReceipts??[]).some(r=>r.identity.slotId===e.slotId&&
                                    r.identity.exerciseId===e.exerciseId&&r.identity.equipmentInstanceId===instance);
                                return {slotId:e.slotId,gymId:'browser-endless-test-gym',equipmentInstanceId:instance,attachmentId:'none',
                                    inventory:{kind:'grid',unit:'lb',minimum:5,maximum:100,increment:2.5},...(!prior?{calibrationLoad:40}:{})};
                            });
                            const preview=await training.reviewStart({expectedWorkspaceRevision:current.revision,expectedPlanRevision:plan.revision,
                                planId,sessionId:next.id,today:date,issuedAt,workoutId:prefix+i,equipment});
                            check(preview.status==='workout_start_review',JSON.stringify(concise(preview)));
                            const started=await training.start(preview.request);check(started.status==='training_ready',JSON.stringify(concise(started)));
                            current=started.workspace;
                            let guard=0;
                            while(current.activeWorkout.rows.some(r=>r.status==='pending')){
                                const state=current.activeWorkout,row=state.rows.find(r=>r.status==='pending');
                                check(++guard<=200,'bounded browser session');
                                const completed=await training.event({expectedWorkspaceRevision:current.revision,today:date,event:{
                                    id:state.workoutId+':'+(state.revision+1),workoutId:state.workoutId,type:'complete',
                                    expectedRevision:state.revision,at:state.lastEventAt+1000,rowId:row.id,
                                    actual:{load:row.issuedTarget.load,reps:row.issuedTarget.reps,rir:Math.max(row.issuedTarget.rir??2,3),unit:'lb'}}});
                                check(completed.status==='training_ready',JSON.stringify(concise(completed)));current=completed.workspace;
                            }
                            const state=current.activeWorkout,finished=await training.event({expectedWorkspaceRevision:current.revision,today:date,event:{
                                id:state.workoutId+':finish',workoutId:state.workoutId,type:'finish',expectedRevision:state.revision,at:state.lastEventAt+1000}});
                            check(finished.status==='training_ready',JSON.stringify(concise(finished)));current=finished.workspace;
                        }
                        return current;
                        };
                        current=await trainRound({current,training,planId,today,sessions,prefix:'browser-endless-actual-'});
                        const completed=await store.read(),completedHash=await fingerprint(completed);
                        store.close();store=await open();training=bind();
                        check(await fingerprint(await store.read())===completedHash,'cold completed boundary');
                        const {createTrainingScreenSession}=await import('/rewrite-engine/browser-training-screen.mjs');
                        const {RewriteTrainingScreen}=await import('/rewrite-engine/browser-training-view.mjs');
                        const session=createTrainingScreenSession(training,{today:()=> '2026-12-20',
                            clock:()=>({timebaseId:'browser-endless-clock',wallMs:Date.parse('2026-12-20T15:00Z'),elapsedMs:0}),
                            newId:ids('browser-endless-renewal')});
                        root.render(reviewElement(RewriteTrainingScreen,{session}));
                        await (await import('/rewrite-engine/browser-ui-navigation-pilot.mjs')).navigateTrainingPage(document,'Program');
                        (await wait(()=>button('Open coaching workspace'))).click();
                        await wait(()=>host.querySelector('[data-coach-workspace]'));
                        (await wait(()=>button('Review next training block'))).click();
                        await wait(()=>host.querySelector('[data-settings-review]'));
                        check(await fingerprint(await store.read())===completedHash,'rendered renewal review is read-only');
                        (await wait(()=>button('Cancel review'))).click();
                        await wait(()=>!host.querySelector('[data-settings-review]'));
                        check(await fingerprint(await store.read())===completedHash,'cancelled renewal leaves exact boundary');
                        (await wait(()=>button('Review next training block'))).click();
                        (await wait(()=>button('Apply reviewed plan'))).click();
                        let applied=null;
                        for(let attempt=0;attempt<200;attempt++){
                            const next=await store.read();
                            if(next.plans[0].weeks.length===initialWeeks.length+1){applied=next;break;}
                            await new Promise(resolve=>setTimeout(resolve,20));
                        }
                        check(applied!==null,'actual screen consent commits renewal');
                        await wait(()=>!host.querySelector('[data-settings-review]'));
                        const renewedHash=await fingerprint(await store.read());
                        store.close();store=await open();training=bind();
                        const reopened=await store.read(),weeks=reopened.plans[0].weeks;
                        check(await fingerprint(reopened)===renewedHash&&await verifyLibraryMaterialization(reopened),'actual IndexedDB cold renewal');
                        check(weeks.length===initialWeeks.length+1&&weeks.at(-1).audit.workingSets===71&&weeks.at(-2).audit.workingSets===47,
                            '71 to 47 to 71 preserved');
                        check(reopened.finishedWorkouts.length===12&&reopened.coachingReceipts.length===78&&
                            await fingerprint(reopened.coachingReceipts)===await fingerprint(completed.coachingReceipts)&&
                            await fingerprint(reopened.finishedWorkouts)===await fingerprint(completed.finishedWorkouts)&&
                            await fingerprint(reopened.legacyLibraryStage)===await fingerprint(initial.legacyLibraryStage)&&
                            reopened.engineAuthority===undefined&&localStorage.getItem('wpb:v1')===endlessRaw,
                            'all actuals, source archive and authority fence preserved');
                        console.log('REWRITE_LIFECYCLE_INACTIVE_ENDLESS_COMPLETE',JSON.stringify({sessions,receipts:reopened.coachingReceipts.length}));
                        continuousColdRecovery={sessions,receipts:reopened.coachingReceipts.length,sets:weeks.map(w=>w.audit.workingSets),
                            coldMaterialization:true,coldBoundary:true,coldRenewal:true,screenConsent:true,screenCancel:true,initialContinuousReviewUI:true,initialAssemblyColdSave:true,authorityBlocked:true};
                        // Independently reassemble the exact untrained source
                        // with explicit Guided permissions, not the rehearsal.
                        // The same training journey then runs under authority.
                        const {reviewBrowserEngineHandoff:reviewGuidedHandoff,commitBrowserEngineHandoff:commitGuidedHandoff,
                            resolveBrowserEngineAuthority:resolveGuidedAuthority}=await import('/rewrite-engine/browser-engine-authority.mjs');
                        const ordinaryRefusal=await reviewGuidedHandoff(reopened,localStorage,owner,{operationId:'guided-rehearsal-refusal'});
                        check(ordinaryRefusal.reason==='REWRITE_HISTORY_ALREADY_STARTED','trained rehearsal cannot be promoted');
                        store.close();store=undefined;
                        await new Promise((resolve,reject)=>{
                            const reset=indexedDB.deleteDatabase(ENGINE_WORKSPACE_DB);
                            reset.onsuccess=resolve;reset.onerror=()=>reject(reset.error);reset.onblocked=()=>reject(Error('guided fixture reset blocked'));
                        });
                        const guidedRequest={...initialContinuousCommand,choices:[{...initialContinuousCommand.choices[0],
                            configuration:continuousPreset('guided',{volume:true,phase:true,exercises:true,deload:true}).configuration}]};
                        const guidedProgramming=await reviewInitialTransferProgramming(localStorage,{...guidedRequest,ownership:owner});
                        check(guidedProgramming.status==='initial_transfer_programming_review',JSON.stringify(concise(guidedProgramming)));
                        const guidedCalendarRequest={...guidedRequest,programmingFingerprint:guidedProgramming.reviewFingerprint,today};
                        const guidedCalendar=await reviewInitialTransferContinuity(localStorage,{...guidedCalendarRequest,ownership:owner});
                        check(guidedCalendar.status==='initial_transfer_continuity_review',JSON.stringify(concise(guidedCalendar)));
                        const guidedAssemblyRequest={...guidedCalendarRequest,continuityFingerprint:guidedCalendar.reviewFingerprint,
                            operationId:'guided-authority-assembly',settings:{gym:null,injuries:false,profile:null}};
                        const guidedAssembly=await reviewInitialTransferAssembly(localStorage,{...guidedAssemblyRequest,ownership:owner});
                        check(guidedAssembly.status==='initial_transfer_assembly_review',JSON.stringify(concise(guidedAssembly)));
                        store=await open();
                        const guidedSaved=await store.initializeReviewedTransfer({storage:localStorage,request:guidedAssemblyRequest,
                            review:guidedAssembly,approval:{accepted:true,fingerprint:guidedAssembly.approvalFingerprint}});
                        check(guidedSaved.status==='initial_transfer_saved',JSON.stringify(concise(guidedSaved)));
                        const guidedReview=await reviewGuidedHandoff(guidedSaved.workspace,localStorage,owner,{operationId:'guided-authority-handoff'});
                        check(guidedReview.status==='engine_handoff_review'&&guidedReview.proposal.continuousCapability?.sources.length===1,JSON.stringify(concise(guidedReview)));
                        const guidedRefused=await commitGuidedHandoff(store,localStorage,owner,{operationId:'guided-authority-handoff',
                            review:guidedReview,approval:{accepted:false,fingerprint:guidedReview.approvalFingerprint}});
                        check(guidedRefused.status==='engine_authority_unresolved'&&await fingerprint(await store.read())===await fingerprint(guidedSaved.workspace),'explicit Guided handoff required');
                        const guidedApplied=await commitGuidedHandoff(store,localStorage,owner,{operationId:'guided-authority-handoff',
                            review:guidedReview,approval:{accepted:true,fingerprint:guidedReview.approvalFingerprint}});
                        check(guidedApplied.status==='engine_handoff_committed',JSON.stringify(concise(guidedApplied)));
                        store.close();store=await open();training=bind();
                        let guidedLive=await store.read();
                        check((await resolveGuidedAuthority(guidedLive,localStorage,owner)).status==='rewrite_authority_ready'&&
                            !(guidedLive.finishedWorkouts??[]).length&&!(guidedLive.coachingReceipts??[]).length,'untrained cold Guided authority');
                        console.log('REWRITE_LIFECYCLE_GUIDED_COLD_AUTHORITY');
                        const guidedId=guidedLive.plans[0].id;
                        guidedLive=await trainRound({current:guidedLive,training,planId:guidedId,today,sessions,prefix:'guided-authorized-actual-'});
                        const guidedRenewal=await training.reviewLegacyContinuousRenewal({planId:guidedId,expectedWorkspaceRevision:guidedLive.revision,
                            asOf:Date.parse('2026-12-20T15:00Z'),blockId:'guided-authorized-renewal'},EXERCISES);
                        check(guidedRenewal.status==='renewal_review_ready',JSON.stringify(concise(guidedRenewal)));
                        const guidedRenewed=await training.acceptPlan(guidedRenewal.review,{accepted:true,fingerprint:guidedRenewal.review.approvalFingerprint},'guided-authorized-renewal');
                        check(guidedRenewed.status==='transaction_committed',JSON.stringify(concise(guidedRenewed)));
                        store.close();store=await open();
                        const guidedCold=await store.read();
                        check((await resolveGuidedAuthority(guidedCold,localStorage,owner)).status==='rewrite_authority_ready'&&
                            guidedCold.finishedWorkouts.length===12&&guidedCold.coachingReceipts.length===78&&
                            guidedCold.plans[0].weeks.at(-1).audit.workingSets===71&&localStorage.getItem('wpb:v1')===endlessRaw,
                            'authorized real Guided renewal cold receipt');
                        console.log('REWRITE_LIFECYCLE_GUIDED_RENEWAL_COMPLETE');
                        continuousAuthorityAcceptance={sessions:12,receipts:78,sets:guidedCold.plans[0].weeks.map(w=>w.audit.workingSets),
                            rehearsalRefused:true,explicitHandoff:true,coldAuthority:true,sourceUnchanged:true};
                        // Clear ONLY this isolated fixture's fence after the
                        // complete authorized journey and before resetting its DB.
                        const {ENGINE_AUTHORITY_FENCE_KEY}=await import('/modules/app-storage-ownership.js');
                        localStorage.removeItem(ENGINE_AUTHORITY_FENCE_KEY);
                        // Reuse the existing queued source fixture and real
                        // transaction owner. The browser-specific acceptance
                        // here is the rendered separate topology, preference
                        // and dose consent, not another programming search.
                        const queuedBuilt=api.generateNextCycleForShell({legacyExercises:api.EXERCISES,seed:7010,templateId:'auto_coach',
                            config:{...ordinaryConfig,goal:'hypertrophy',split:'ulppl',days:5,session:'s120',
                                equipment:[...ordinaryConfig.equipment,'inclinebench'],noSupersets:true,noBodyweight:true,progressionStyle:'double'},
                            adaptTrainingSplit:false,makeId:ids('auto-coach-transfer')});
                        const oldSettings=api.autoCoachNextRoundSettings(queuedBuilt.cycle);
                        const queuedCycle=api.queueAutoCoachNextRoundSettings(queuedBuilt.cycle,{...oldSettings,goal:'both',days:4,split:'auto',
                            session:'s90',adaptTrainingSplit:true,strengthPreferences:{bench_press:{priority:'high',frequency:2,secondaryExerciseId:'incline_db_press'},
                            back_squat:{priority:'high',frequency:2},deadlift:{priority:'excluded'},overhead_press:{priority:'excluded'}}},api.EXERCISES);
                        const queuedRaw=JSON.stringify({v:api.STORE_VERSION,savedAt:1000,saved:queuedBuilt.blocks,cycles:[queuedCycle],
                            history:[],custom:[],drafts:{},pinnedId:queuedBuilt.blocks[0].id,unit:'lb'});
                        const queuedStorage={getItem:k=>k==='wpb:v1'?queuedRaw:null};
                        const queuedChoices={split:'upper_lower',volumeApproach:'balanced',strengthStyle:'straight_curve',allowTricepsOnLower:true,
                            phases:[{phase:'hypertrophy_accumulation',weeks:4},{phase:'strength_accumulation',weeks:3},{phase:'peak',weeks:2}],
                            anchors:[{lift:'bench_press',dayId:'d1',exerciseId:'barbell_bench',role:'primary_strength',sets:3},
                                {lift:'bench_press',dayId:'d3',exerciseId:'incline_db_press',role:'secondary_strength',sets:3},
                                {lift:'back_squat',dayId:'d2',exerciseId:'back_squat',role:'primary_strength',sets:3},
                                {lift:'back_squat',dayId:'d4',exerciseId:'back_squat',role:'secondary_strength',sets:3}]};
                        // Initial translation is a read-only UI over the exact
                        // same queue and choices used by the real transaction.
                        // No separate programming fixture or invented settings.
                        let renderedQueueChoices=null,renderedQueueCalendar=null;
                        const incumbentBeforeQueuePreview=localStorage.getItem('wpb:v1');
                        root.render(reviewElement(EngineTransferInventory,{key:'initial-queued-translation',isolated:true,
                            readInventory:()=>reviewInitialLegacyTransfer(queuedStorage,{ownership:owner}),
                            readProgramming:request=>reviewInitialTransferProgramming(queuedStorage,{...request,ownership:owner,baseCatalog:api.EXERCISES}),
                            readContinuity:async request=>{
                                const reviewed=await reviewInitialTransferContinuity(queuedStorage,{...request,ownership:owner,baseCatalog:api.EXERCISES});
                                if(reviewed.status==='initial_transfer_continuity_review')renderedQueueCalendar={...structuredClone(request),continuityFingerprint:reviewed.reviewFingerprint};
                                return reviewed;
                            },
                            readContinuousSource:async request=>{
                                const result=await reviewInitialContinuousSource(queuedStorage,{...request,ownership:owner,baseCatalog:api.EXERCISES});
                                if(request.queuedRenewalChoices)renderedQueueChoices=structuredClone(request.queuedRenewalChoices);
                                return result;
                            }}));
                        (await wait(()=>button('Review saved training'),'queued initial inventory')).click();
                        const initialQueueForm=await wait(()=>host.querySelector('[data-continuous-source-review="'+queuedCycle.id+'"]'),'queued source form');
                        initialQueueForm.open=true;
                        const initialQueueFields=[...initialQueueForm.querySelectorAll('select')].filter(el=>el.closest('details')===initialQueueForm);
                        check(initialQueueFields.length===3,'queued review explicit intent');
                        select(initialQueueFields[0],'include_unstarted');select(initialQueueFields[1],'upper');select(initialQueueFields[2],'no');
                        for(const label of initialQueueForm.querySelectorAll('label')){
                            if(['volume','deload','exercises','phase'].includes(label.textContent.trim()))label.querySelector('input[type=checkbox]')?.click();
                            if(/Preserve manually authored RIR ranges|Review saved progressive RIR profiles|Review supported replacement intensifier protocols/.test(label.textContent))
                                label.querySelector('input[type=checkbox]')?.click();
                        }
                        (await wait(()=>button('Preview continuous source'),'queued source preview')).click();
                        const translation=await wait(()=>initialQueueForm.querySelector('[data-initial-queued-translation]'),'exact queued translation options');
                        const translationFields=translation.querySelectorAll('select');
                        const initialValues=[queuedChoices.split,queuedChoices.volumeApproach,queuedChoices.strengthStyle,
                            String(queuedChoices.allowTricepsOnLower),...queuedChoices.phases.map(p=>String(p.weeks))];
                        check(translationFields.length===initialValues.length,'explicit queued translation fields');
                        for(let i=0;i<initialValues.length;i++)select(translationFields[i],initialValues[i]);
                        check(!button('Preview saved next-round translation'),'source strength frequencies must be filled');
                        for(const [i,a] of queuedChoices.anchors.entries()){
                            (await wait(()=>button('Add strength exposure'))).click();
                            const row=await wait(()=>translation.querySelectorAll('fieldset')[i],'queued exposure '+i);
                            select(row.querySelectorAll('select')[0],a.lift);
                            select(row.querySelectorAll('select')[1],a.dayId);
                            await wait(()=>[...row.querySelectorAll('select')[2].options].some(o=>o.value===a.exerciseId),'exact catalog variant');
                            select(row.querySelectorAll('select')[2],a.exerciseId);
                            select(row.querySelectorAll('select')[3],a.role);
                            select(row.querySelectorAll('select')[4],String(a.sets));
                        }
                        (await wait(()=>button('Preview saved next-round translation'),'explicit complete translation')).click();
                        const translated=await wait(()=>initialQueueForm.querySelector('[data-initial-queued-translation-result]'),'queued translation result',120000);
                        check(translated.textContent.includes('Audited next-round preview · 9 weeks')&&
                            translated.textContent.includes('4 days per week')&&translated.textContent.includes('Preview only'),
                            'exact nine-week queued preview: '+translated.textContent);
                        check(await fingerprint(renderedQueueChoices)===await fingerprint(queuedChoices)&&
                            queuedStorage.getItem('wpb:v1')===queuedRaw&&localStorage.getItem('wpb:v1')===incumbentBeforeQueuePreview&&
                            ![...host.querySelectorAll('button')].some(b=>/Apply|Save transfer|Activate/.test(b.textContent)),
                            'exact choices and immutable source; no activation');
                        console.log('REWRITE_LIFECYCLE_INITIAL_QUEUED_TRANSLATION');
                        (await wait(()=>button('Choose inactive archive for review'),'explicit queued archive disposition')).click();
                        (await wait(()=>button('Review candidate programming'),'queued initial programming')).click();
                        const initialQueuedProgramming=await wait(()=>host.querySelector('[data-transfer-programming-review]'),'queued programming review',120000);
                        check(initialQueuedProgramming.textContent.includes('1 reviewed · 0 unresolved')&&initialQueuedProgramming.textContent.includes('Inactive continuous archive'),
                            'exact queued archive review: '+initialQueuedProgramming.textContent);
                        const initialQueuedCalendar=await wait(()=>host.querySelector('[data-transfer-calendar-choices]'),'queued initial calendar choices');
                        select(initialQueuedCalendar.querySelector('select'),'flexible');
                        (await wait(()=>button('Review calendar continuity'),'queued initial continuity')).click();
                        const initialQueuedContinuity=await wait(()=>host.querySelector('[data-transfer-continuity-review]'),'queued initial continuity result',120000);
                        check(initialQueuedContinuity.textContent.includes('Next workout continuity verified')&&
                            queuedStorage.getItem('wpb:v1')===queuedRaw&&localStorage.getItem('wpb:v1')===incumbentBeforeQueuePreview,
                            'exact initial queued calendar without authority or source writes');
                        console.log('REWRITE_LIFECYCLE_INITIAL_QUEUED_ARCHIVE_REVIEW');
                        // Reuse the exact rendered calendar intent to save a
                        // separate original, untrained assembly in IndexedDB.
                        // The inactive transaction is already covered by the
                        // kernel; do not repeat its 50-workout journey here.
                        check(renderedQueueCalendar!==null,'exact rendered queued calendar intent');
                        store.close();store=undefined;
                        await new Promise((resolve,reject)=>{
                            const reset=indexedDB.deleteDatabase(ENGINE_WORKSPACE_DB);
                            reset.onsuccess=resolve;reset.onerror=()=>reject(reset.error);reset.onblocked=()=>reject(Error('queued fixture reset blocked'));
                        });
                        localStorage.setItem('wpb:v1',queuedRaw);
                        const queuedAssemblyRequest={...renderedQueueCalendar,baseCatalog:api.EXERCISES,operationId:'queued-initial-assembly',
                            settings:{gym:null,injuries:false,profile:null}};
                        const queuedAssembly=await reviewInitialTransferAssembly(localStorage,{...queuedAssemblyRequest,ownership:owner,baseCatalog:api.EXERCISES});
                        check(queuedAssembly.status==='initial_transfer_assembly_review',JSON.stringify(concise(queuedAssembly)));
                        store=await open();
                        const queueSaveCommand={storage:localStorage,request:queuedAssemblyRequest,review:queuedAssembly,
                            approval:{accepted:true,fingerprint:queuedAssembly.approvalFingerprint}};
                        check((await store.initializeReviewedTransfer({...queueSaveCommand,approval:{accepted:false,fingerprint:queuedAssembly.approvalFingerprint}})).reason===
                            'EXACT_INITIAL_TRANSFER_APPROVAL_REQUIRED','queued inactive assembly needs approval');
                        const savedQueue=await store.initializeReviewedTransfer(queueSaveCommand);
                        check(savedQueue.status==='initial_transfer_saved',JSON.stringify(concise(savedQueue)));
                        store.close();store=await open();
                        const coldQueue=await store.read(),savedQueueReview=await store.reviewSavedTransfer(localStorage);
                        check(await fingerprint(coldQueue)===await fingerprint(savedQueue.workspace)&&
                            await verifyInitialTransferAssemblyReceipt(coldQueue)&&savedQueueReview.status==='saved_initial_transfer_review'&&
                            coldQueue.engineAuthority===undefined&&!(coldQueue.finishedWorkouts??[]).length&&!(coldQueue.coachingReceipts??[]).length,
                            'cold original untrained queued assembly');
                        console.log('REWRITE_LIFECYCLE_INITIAL_QUEUED_COLD_SAVE');
                        const queuedHandoff=await reviewGuidedHandoff(coldQueue,localStorage,owner,{operationId:'queued-authority-handoff'});
                        check(queuedHandoff.status==='engine_handoff_review'&&queuedHandoff.proposal.continuousCapability?.sources[0]?.sourceQueueFingerprint,
                            JSON.stringify(concise(queuedHandoff)));
                        const queuedDenied=await commitGuidedHandoff(store,localStorage,owner,{operationId:'queued-authority-handoff',review:queuedHandoff,
                            approval:{accepted:false,fingerprint:queuedHandoff.approvalFingerprint}});
                        check(queuedDenied.status==='engine_authority_unresolved'&&await fingerprint(await store.read())===await fingerprint(coldQueue),
                            'separate queued handoff approval required');
                        const queuedAuthorized=await commitGuidedHandoff(store,localStorage,owner,{operationId:'queued-authority-handoff',review:queuedHandoff,
                            approval:{accepted:true,fingerprint:queuedHandoff.approvalFingerprint}});
                        check(queuedAuthorized.status==='engine_handoff_committed',JSON.stringify(concise(queuedAuthorized)));
                        store.close();store=await open();
                        let queuedStore=store,queuedController=bind(),queuedWorkspace=await queuedStore.read();
                        check((await resolveGuidedAuthority(queuedWorkspace,localStorage,owner)).status==='rewrite_authority_ready'&&
                            !(queuedWorkspace.finishedWorkouts??[]).length&&!(queuedWorkspace.coachingReceipts??[]).length,
                            'cold untrained queued source authority');
                        console.log('REWRITE_LIFECYCLE_QUEUED_COLD_AUTHORITY');
                        const queuedPlanId=queuedWorkspace.plans[0].id,queuedSessions=queuedWorkspace.plans[0].weeks.reduce((n,w)=>n+w.sessions.length,0);
                        check(queuedSessions===50,'same actual source-round fixture');
                        const queuedToday=renderedQueueCalendar.today;
                        check(typeof queuedToday==='string','exact reviewed queued calendar date');
                        queuedWorkspace=await trainRound({current:queuedWorkspace,training:queuedController,planId:queuedPlanId,today:queuedToday,
                            sessions:queuedSessions,prefix:'browser-authorized-queued-actual-'});
                        const queueBefore=await queuedStore.read(),queueHash=await fingerprint(queueBefore);
                        console.log('REWRITE_LIFECYCLE_QUEUED_ACTUALS',JSON.stringify({sessions:queuedSessions,receipts:queueBefore.coachingReceipts.length}));
                        check(queueBefore.coachingReceipts.length===290,'same 290 actual receipts');
                        const queueDate=new Date(Date.parse(queuedToday+'T15:00Z')+queuedSessions*86400000).toISOString().slice(0,10);
                        const queuedScreen=createTrainingScreenSession(queuedController,{today:()=>queueDate,
                            clock:()=>({timebaseId:'browser-queued-clock',wallMs:Date.parse(queueDate+'T15:00Z'),elapsedMs:0}),
                            newId:ids('browser-queued-consent')});
                        root.render(reviewElement(RewriteTrainingScreen,{key:'queued-screen',session:queuedScreen}));
                        // React root.render is asynchronous. Do not click the
                        // old Endless screen's still-mounted Program tab.
                        // Continuous completion has a dedicated boundary hero, not
                        // the fixed-plan "No remaining workouts" empty state.
                        // Match the new fixture's plan identity before clicking.
                        const boundary=await wait(()=>{
                            const hero=host.querySelector('[data-today-continuous-boundary]');
                            return host.querySelector('main[aria-busy="false"]')&&
                                hero?.getAttribute('data-active-program-id')===queuedPlanId&&
                                hero.textContent.includes('Training block complete')&&
                                host.textContent.includes('10 weeks')&&
                                [...hero.querySelectorAll('button')].some(b=>b.textContent.trim()==='Review next training block'&&!b.disabled)?hero:null;
                        },'exact queued continuous boundary mounted');
                        const boundaryView=await queuedScreen.read();
                        check(boundaryView.status==='training_screen_ready'&&boundaryView.selectedPlanId===queuedPlanId&&
                            boundaryView.workspaceRevision===queueBefore.revision&&!boundaryView.view.calendar.next&&
                            await fingerprint(await queuedStore.read())===queueHash,'exact completed queued screen is read-only');
                        console.log('REWRITE_LIFECYCLE_QUEUED_BOUNDARY_MOUNTED',JSON.stringify({exactPlan:true,complete:true,readOnly:true}));
                        // Exercise the actual Program → Coach route and the existing
                        // separate topology, preference and dose approval journey.
                        check(boundary.isConnected,'queued boundary still mounted');
                        await (await import('/rewrite-engine/browser-ui-navigation-pilot.mjs')).navigateTrainingPage(document,'Program');
                        (await wait(()=>button('Open coaching workspace'))).click();
                        const topology=await wait(()=>host.querySelector('[data-queued-topology-review]'),'queued topology panel');
                        for(const checkbox of topology.querySelectorAll('input[type=checkbox]'))checkbox.click();
                        (await wait(()=>button('Review saved next round'))).click();
                        // The review renders before the command's final durable
                        // screen read settles. A visible disabled checkbox is
                        // not a completed interaction: wait for both controls.
                        const readyConsent=()=>{
                            const panel=host.querySelector('[data-queued-round-consent]');
                            const boxes=panel?[...panel.querySelectorAll('input[type=checkbox]')]:[];
                            return boxes.length===2&&boxes.every(b=>!b.disabled)?panel:null;
                        };
                        let consent=await wait(readyConsent,'first interactive queued consent review',120000);
                        check(consent.textContent.includes('4 days per week')&&consent.textContent.toLowerCase().includes('direct lats'),'exact queued preference and dose visible');
                        check(!button('Apply consented next round'),'both consents required');
                        consent.querySelectorAll('input[type=checkbox]')[0].click();
                        await wait(()=>consent.querySelectorAll('input[type=checkbox]')[0].checked,'preference consent visibly selected');
                        check(!button('Apply consented next round'),'preference consent alone cannot apply');
                        (await wait(()=>button('Cancel review'),'interactive queued cancel')).click();
                        await wait(()=>!host.querySelector('[data-queued-round-consent]'),'queued cancellation closes review');
                        check(await fingerprint(await queuedStore.read())===queueHash,'cancelled queue does not mutate');
                        (await wait(()=>button('Review saved next round'))).click();
                        consent=await wait(readyConsent,'second interactive queued consent review',120000);
                        const queueConsentBoxes=[...consent.querySelectorAll('input[type=checkbox]')];
                        check(queueConsentBoxes.every(b=>!b.checked),'cancelled consent is not inherited');
                        for(const checkbox of queueConsentBoxes){
                            checkbox.click();
                            await wait(()=>checkbox.checked,'individual queued consent visibly selected');
                        }
                        console.log('REWRITE_LIFECYCLE_QUEUED_BOTH_CONSENTS_SELECTED');
                        (await wait(()=>button('Apply consented next round'),'queued apply enabled')).click();
                        for(let attempt=0;attempt<400;attempt++){
                            queuedWorkspace=await queuedStore.read();
                            if(queuedWorkspace.plans[0].legacyQueuedRenewal)break;
                            await new Promise(resolve=>setTimeout(resolve,100));
                        }
                        check(!!queuedWorkspace.plans[0].legacyQueuedRenewal&&queuedWorkspace.plans[0].weeks.length===queueBefore.plans[0].weeks.length+9,
                            'rendered separate consent commits actual queued round: '+host.textContent.slice(0,1200));
                        check(await fingerprint(queuedWorkspace.coachingReceipts)===await fingerprint(queueBefore.coachingReceipts)&&
                            await fingerprint(queuedWorkspace.finishedWorkouts)===await fingerprint(queueBefore.finishedWorkouts)&&
                            await fingerprint(queuedWorkspace.legacyLibraryStage)===await fingerprint(queueBefore.legacyLibraryStage)&&
                            await fingerprint(queuedWorkspace.engineAuthority)===await fingerprint(queueBefore.engineAuthority),'rendered transition preserves all actuals and authority');
                        console.log('REWRITE_QUEUED_RENDERED_CONSENT',JSON.stringify({sessions:queuedSessions,receipts:290,
                            appendedWeeks:9,topologyConsent:true,preferenceConsent:true,doseConsent:true,cancelUnchanged:true,authorized:true}));
                        const queuedRenewedHash=await fingerprint(queuedWorkspace);
                        store.close();store=await open();queuedStore=store;queuedController=bind();queuedWorkspace=await queuedStore.read();
                        check(await fingerprint(queuedWorkspace)===queuedRenewedHash&&
                            (await resolveGuidedAuthority(queuedWorkspace,localStorage,owner)).status==='rewrite_authority_ready'&&
                            localStorage.getItem('wpb:v1')===queuedRaw,'cold authorized queue renewal');
                        console.log('REWRITE_LIFECYCLE_QUEUED_AUTHORIZED_RENEWAL');
                        queuedWorkspace=await trainRound({current:queuedWorkspace,training:queuedController,planId:queuedPlanId,today:queueDate,
                            sessions:1,prefix:'browser-authorized-next-round-'});
                        check(queuedWorkspace.finishedWorkouts.length===51&&queuedWorkspace.coachingReceipts.length>290&&
                            (await resolveGuidedAuthority(queuedWorkspace,localStorage,owner)).status==='rewrite_authority_ready'&&
                            localStorage.getItem('wpb:v1')===queuedRaw,'first actual authorized next-round workout');
                        console.log('REWRITE_LIFECYCLE_QUEUED_NEXT_ROUND_ACTUAL');
                        localStorage.removeItem(ENGINE_AUTHORITY_FENCE_KEY);
                        // Reset only this isolated disposable fixture before
                        // the existing independent advanced-cycle journey.
                        store.close();store=undefined;
                        await new Promise((resolve,reject)=>{
                            const reset=indexedDB.deleteDatabase(ENGINE_WORKSPACE_DB);
                            reset.onsuccess=resolve;reset.onerror=()=>reject(reset.error);
                            reset.onblocked=()=>reject(Error('disposable continuous fixture reset blocked'));
                        });
                    }finally{root.unmount();host.remove();localStorage.setItem('wpb:v1',raw);}
                    store=await openBrowserWorkspaceStore({indexedDB,ownership:owner});
                    check(await store.initializeEmpty({accepted:true}),'initialize isolated advanced migration');
                    const controller=createBrowserTrainingController(store,{legacyMigration:{storage:localStorage,ownership:owner,baseCatalog:api.EXERCISES}});
                    const inventory=await controller.inspectLegacyLibrary();
                    check(inventory.status==='legacy_library_inventory_ready',JSON.stringify(concise(inventory)));
                    const planId='advanced-migrated-cycle',today='2026-12-05';
                    const requests=[{kind:'cycle',sourceId:built.cycle.id,newPlanId:planId,
                        currentWeekMode:'include_unstarted',targetPolicyVersion:'rewrite-v1',engineRirResolution:'upper',
                        techniqueMigrationMode:'reviewed_replacement',effortProfileMode:'reviewed_profile',manualRirMode:'preserve_range',
                        advancedProgressionMode:'reviewed_preservation',repRangeMigrationMode:'reviewed_preservation',pairMigrationMode:'reviewed_sequential',preferences:{includeWarmups:false,split:'ulppl'}}];
                    const stage=await controller.reviewLegacyLibraryStage({inventory,requests});
                    check(stage.status==='library_stage_review',JSON.stringify(concise(stage)));
                    const staged=await controller.acceptLegacyLibraryStage({inventory,requests,review:stage,
                        approval:{accepted:true,fingerprint:stage.approvalFingerprint},operationId:'high-volume-stage'});
                    check(staged.status==='library_stage_committed',JSON.stringify(concise(staged)));
                    const calendarChoices=[{planId,mode:'flexible'}];
                    const continuity=await controller.reviewLegacyCutover({requests,today,calendarChoices});
                    check(continuity.status==='library_cutover_continuity_review',JSON.stringify(concise(continuity)));
                    const materialized=await controller.materializeReviewedLegacyLibrary({requests,today,calendarChoices,review:continuity,
                        approval:{accepted:true,fingerprint:continuity.reviewFingerprint},operationId:'high-volume-materialize'});
                    check(materialized.status==='library_materialized',JSON.stringify(concise(materialized)));
                    const before=await store.read(),source=before.plans.find(p=>p.id===planId),beforeHash=await fingerprint(before);
                    check(source?.weeks.length===18,'full migrated cycle has all 18 weeks');
                    const advancedRows=source.weeks.flatMap(w=>w.sessions.flatMap(s=>s.exercises.filter(e=>e.prescription.legacyAdvancedProgression).map(e=>({weekId:w.id,slotId:e.slotId,method:e.prescription.progressionMethod,source:e.prescription.legacyAdvancedProgression,protected:w.protectedSlotIds.includes(e.slotId)}))));
                    check(advancedRows.length===39&&advancedRows.filter(e=>e.method==='wave').length===8&&advancedRows.filter(e=>e.method==='e1rm').length===31&&advancedRows.every(e=>e.protected&&e.method===e.source.method),'all 39 advanced prescriptions preserved and protected');
                    const pairedAdvanced=[];
                    for(const w of source.weeks)for(const s of w.sessions)for(const g of s.executionGroups??[])for(const id of g.optionIds){
                        const e=s.exercises.find(e=>e.slotId===id);
                        if(e?.prescription.legacyAdvancedProgression)pairedAdvanced.push({method:e.prescription.progressionMethod,group:g});
                    }
                    check(pairedAdvanced.length===2&&pairedAdvanced.every(x=>x.group.kind==='ordered_sequence'&&x.group.schedule===null)&&new Set(pairedAdvanced.map(x=>x.method)).size===2,'exact saved advanced pairs migrated');
                    console.log('REWRITE_LIFECYCLE_ADVANCED_PAIRED_MIGRATION',JSON.stringify(pairedAdvanced));
                    const {reviewBrowserEngineHandoff}=await import('/rewrite-engine/browser-engine-authority.mjs');
                    const handoff=await reviewBrowserEngineHandoff(before,localStorage,owner,{operationId:'high-volume-handoff-refusal'});
                    check(handoff.reason==='LEGACY_ADVANCED_PROGRESSION_ISSUER_REQUIRED','unready advanced issuer blocks authority handoff');
                    // Review every actual saved advanced or range-exception
                    // occurrence with explicitly synthetic calibration stock,
                    // without advancing the real calendar or publishing history.
                    const {reviewLegacyAdvancedIssuance}=await import('/rewrite-engine/legacy-advanced-progression.mjs');
                    const {issueWorkout,restoreWorkout,reduceWorkout,workoutReceipts}=await import('/rewrite-engine/session-runtime.mjs');
                    const sourceIssuance=[];
                    const {createElement:h}=await import('react');
                    const {createRoot}=await import('react-dom/client');
                    const {LegacyAdvancedReviewNotice}=await import('/rewrite-engine/browser-training-view.mjs');
                    const notices=[];
                    for(const w of source.weeks)for(const session of w.sessions)for(const e of session.exercises){
                        if(!e.prescription.legacyAdvancedProgression&&!e.prescription.legacyRepRangeException)continue;
                        const identity={exerciseId:e.exerciseId,slotId:e.slotId,gymId:'isolated-calibration-gym',equipmentInstanceId:'calibration-stock',attachmentId:'none'};
                        const inventory={kind:'grid',unit:'lb',minimum:5,maximum:250,increment:2.5},issuedAt=Date.parse('2026-12-05T15:00Z');
                        const request={workspace:before,plan:source,week:w,session,exercise:e,identity,inventory,issuedAt};
                        const refused=reviewLegacyAdvancedIssuance(request);
                        check(refused.reason==='LEGACY_ADVANCED_EXPLICIT_CALIBRATION_REQUIRED','no fabricated baseline '+w.id+' '+e.slotId);
                        const review=reviewLegacyAdvancedIssuance({...request,calibrationLoad:50});
                        check(review.status==='legacy_advanced_issuance_review',JSON.stringify({week:w.id,slot:e.slotId,review}));
                        const c=review.context;
                        check(c.method===e.prescription.progressionMethod&&JSON.stringify(c.reps)===JSON.stringify(e.prescription.reps)&&c.sets===e.sets,'exact source prescription');
                        const id='detached-advanced-'+sourceIssuance.length;
                        const result=issueWorkout({workoutId:id,planRevision:String(source.revision),planId:source.id,weekId:w.id,dayId:session.dayId,issuedAt,
                            exercises:[{identity,unit:'lb',role:c.role,activeSeconds:e.activeSeconds,legacyAdvancedIssuance:review,targets:review.targets}]});
                        check(result.status==='session_ready','source occurrence issue '+JSON.stringify(result.reason));
                        let state=result.state;
                        for(const row of state.rows){
                            const event={id:id+':'+(state.revision+1),workoutId:id,type:'complete',expectedRevision:state.revision,at:state.lastEventAt+1000,rowId:row.id,
                                actual:{load:50,reps:c.reps[0],rir:c.rir,unit:'lb'}};
                            const done=reduceWorkout(state,event);check(done.status==='session_ready','source occurrence complete '+done.reason);state=done.state;
                        }
                        const finished=reduceWorkout(state,{id:id+':finish',workoutId:id,type:'finish',expectedRevision:state.revision,at:state.lastEventAt+1000});
                        check(finished.status==='session_ready','source occurrence finish '+finished.reason);
                        const replay=restoreWorkout(JSON.parse(JSON.stringify(finished.state)));
                        check(replay.status==='session_ready','source occurrence cold replay '+replay.reason);
                        const receipt=workoutReceipts(replay.state).receipts?.[0];
                        check(receipt?.legacyAdvancedIssuance?.context.method===c.method&&receipt.sets.length===c.sets&&receipt.progressionContext===undefined,'typed source actuals');
                        sourceIssuance.push({week:w.absoluteWeek,method:c.method,exerciseId:e.exerciseId,sets:c.sets,reps:c.reps,rangeException:!!c.rangeException});
                        if(!notices.some(n=>n.legacyAdvancedIssuance.context.method===c.method&&!!n.legacyAdvancedIssuance.context.rangeException===!!c.rangeException))
                            notices.push(result.state.issuance.exercises[0]);
                    }
                    check(sourceIssuance.length===43&&sourceIssuance.filter(x=>x.rangeException).length===6,'43 distinct source occurrences including six range exceptions');
                    const noticeHost=document.createElement('div');document.body.append(noticeHost);
                    const noticeRoot=createRoot(noticeHost);
                    try{
                        noticeRoot.render(h('div',null,notices.map((exercise,i)=>h(LegacyAdvancedReviewNotice,{key:i,exercise}))));
                        for(let i=0;i<100&&noticeHost.querySelectorAll('[data-legacy-advanced-review]').length!==notices.length;i++)await new Promise(r=>setTimeout(r,20));
                        const rendered=[...noticeHost.querySelectorAll('[data-legacy-advanced-review]')];
                        check(rendered.length===notices.length,'every distinct advanced notice rendered');
                        for(const [i,node] of rendered.entries()){
                            const c=notices[i].legacyAdvancedIssuance.context;
                            check(node.textContent.includes('saved '+c.reps.join('–')+' reps')&&node.textContent.includes(c.rirRange.join('–')+' RIR')&&
                                node.textContent.includes('50 lb')&&node.textContent.includes('no comparable history is being inferred.'),'exact visible calibration and source range');
                            check(!!node.querySelector('[data-advanced-range-warning]')===!!c.rangeException,'range exception visible without expanding details');
                        }
                    }finally{noticeRoot.unmount();noticeHost.remove();}
                    console.log('REWRITE_ADVANCED_CONFIRMATION_NOTICE',JSON.stringify({visibleNotices:notices.length,sourceRanges:true,calibrationExplicit:true,rangeWarnings:true,authorityBlocked:true}));
                    check(await fingerprint(await store.read())===beforeHash,'detached issuance rehearsal is read-only');
                    console.log('REWRITE_ADVANCED_SOURCE_PRESERVATION',JSON.stringify({count:advancedRows.length,wave:8,e1rm:31,authorityBlocked:true,sourceIssuance}));
                    const q={planId,expectedWorkspaceRevision:before.revision,volumeApproach:'high_volume',allowTricepsOnLower:true};
                    const mapped=await reviewMigratedConstruction(before,q,EXERCISES);
                    check(mapped.status==='migrated_construction_ready',JSON.stringify(concise(mapped)));
                    const targets=mapped.construction.input.athleteDoseBounds.map(t=>t.id);
                    const dose=w=>{
                        const r=executablePredecessor(w,EXERCISES,targets);
                        check(r.status==='predecessor_ready','recompute actual regional and direct dose '+w.id);
                        return Object.fromEntries(r.predecessor.ledger.map(t=>[t.id,t.actual]));
                    };
                    const snapshot=weeks=>weeks.map(w=>({id:w.id,phase:w.phase,sets:w.audit.workingSets,dose:dose(w),
                        daySeconds:w.audit.days.map(d=>d.seconds)}));
                    const baseline=snapshot(source.weeks),reviews=[];
                    const originalPlan=await fingerprint({...source,revision:0});
                    const archiveHash=await fingerprint(before.legacyLibraryStage);
                    const historicalHash=await fingerprint({history:before.history,receipts:before.coachingReceipts,finished:before.finishedWorkouts});
                    const verifyArchive=async current=>{
                        check(await fingerprint(current.legacyLibraryStage)===archiveHash&&localStorage.getItem('wpb:v1')===raw,'archived source bytes unchanged');
                        check(await fingerprint({history:current.history,receipts:current.coachingReceipts,finished:current.finishedWorkouts})===historicalHash,'no history or receipt mutation');
                        const archived=await controller.readArchivedHistory({programId:archivedActual.programId});
                        check(archived.records?.length===1&&await fingerprint(archived.records[0].record)===await fingerprint(archivedActual),'exact archived working actuals remain readable');
                    };
                    const retainedAdvanced=async plan=>{
                        for(const w of source.weeks)for(const day of w.sessions)for(const e of day.exercises){
                            if(!e.prescription.legacyAdvancedProgression&&!e.prescription.legacyRepRangeException)continue;
                            const nextWeek=plan.weeks.find(x=>x.id===w.id),next=nextWeek?.sessions.find(x=>x.dayId===day.dayId)?.exercises.find(x=>x.slotId===e.slotId);
                            check(nextWeek?.protectedSlotIds.includes(e.slotId)&&await fingerprint(next)===await fingerprint(e),'advanced archived prescription changed '+w.id+' '+e.slotId);
                            const group=(day.executionGroups??[]).find(g=>g.optionIds.includes(e.slotId));
                            if(group)check(await fingerprint(nextWeek.sessions.find(s=>s.dayId===day.dayId).executionGroups.find(g=>g.id===group.id))===await fingerprint(group),'advanced authored pair changed '+w.id+' '+e.slotId);
                        }
                    };
                    await verifyArchive(before);
                    check(Math.max(...baseline.map(w=>w.sets))>=100,'nontrivial advanced source volume');
                    for(const operation of ['optimize','refresh']){
                        const current=await store.read(),currentHash=await fingerprint(current);
                        const r=await controller.reviewMigratedPlan({...q,expectedWorkspaceRevision:current.revision,operation},EXERCISES);
                        if(!['operation_review','operation_unchanged'].includes(r.status)){
                            // Emit a real blocker before failing acceptance, never
                            // substitute a fresh generated plan for the migrated one.
                            console.log('HIGH_VOLUME_RECONSTRUCTION_UNRESOLVED',JSON.stringify({operation,baseline,result:concise(r)}));
                            return {accepted:false,operation,baseline,result:concise(r)};
                        }
                        const next=r.status==='operation_unchanged'?source:r.proposal.plan;
                        const actual=snapshot(next.weeks);
                        check(actual.length===baseline.length,'cycle length preserved');
                        for(const [i,w] of actual.entries()){
                            const old=baseline[i];
                            check(w.id===old.id&&w.phase===old.phase&&w.sets>=old.sets,'no phase, identity or volume regression '+operation+' week '+(i+1));
                            check(targets.every(id=>w.dose[id]>=old.dose[id]),'no direct/fractional regional dose regression '+operation+' week '+(i+1));
                            check(next.weeks[i].audit.status==='pass'&&w.daySeconds.every((sec,j)=>sec<=next.weeks[i].constructionLimits.days[j].maximumSeconds),
                                'actual time and audit preserved '+operation+' week '+(i+1));
                        }
                        check(await fingerprint(await store.read())===currentHash,'read-only reconstruction leaves source intact');
                        await retainedAdvanced(next);
                        let committed=false,undone=false;
                        if(r.status==='operation_review'){
                            const id='high-volume-'+operation;
                            const rejected=await controller.acceptPlan(r,{accepted:false,fingerprint:r.approvalFingerprint},id);
                            check(rejected.status==='transaction_unresolved'&&await fingerprint(await store.read())===currentHash,'no mutation without consent');
                            const applied=await controller.acceptPlan(r,{accepted:true,fingerprint:r.approvalFingerprint},id);
                            check(applied.status==='transaction_committed',JSON.stringify(concise(applied)));
                            const saved=await store.read();
                            check(await fingerprint(saved.plans.find(p=>p.id===planId))===await fingerprint(r.proposal.plan),'consented exact plan persisted');
                            await retainedAdvanced(saved.plans.find(p=>p.id===planId));await verifyArchive(saved);committed=true;
                            const undo=await controller.undoPlan({operationId:id,undoId:id+'-undo',accepted:true,expectedWorkspaceRevision:saved.revision});
                            check(undo.status==='transaction_undone',JSON.stringify(concise(undo)));
                            const restored=await store.read();
                            check(await fingerprint({...restored.plans.find(p=>p.id===planId),revision:0})===originalPlan,'undo restores exact plan except monotonic revision');
                            await verifyArchive(restored);undone=true;
                        }
                        reviews.push({operation,status:r.status,weeks:actual,committed,undone});
                    }
                    check(JSON.stringify(reviews[0].weeks)===JSON.stringify(reviews[1].weeks),'equivalent same-intent reconstruction dose');
                    // Independent untrained assembly of the SAME fixed-cycle
                    // source. Never assign authority to the reconstruction
                    // rehearsal, or to its detached actuals.
                    store.close();store=undefined;
                    const {ENGINE_WORKSPACE_DB}=await import('/modules/app-storage-ownership.js');
                    await new Promise((resolve,reject)=>{
                        const reset=indexedDB.deleteDatabase(ENGINE_WORKSPACE_DB);
                        reset.onsuccess=resolve;reset.onerror=()=>reject(reset.error);
                        reset.onblocked=()=>reject(Error('advanced disposable fixture reset blocked'));
                    });
                    const {reviewAdvancedSourceAuthorityCapability,commitBrowserEngineHandoff,resolveBrowserEngineAuthority}=await import('/rewrite-engine/browser-engine-authority.mjs');
                    const freshInventory=await reviewInitialLegacyTransfer(localStorage,{ownership:owner});
                    const initialRequest={ownership:owner,baseCatalog:api.EXERCISES,inventoryFingerprint:freshInventory.inventoryFingerprint,
                        choices:[{kind:'cycle',sourceId:built.cycle.id,disposition:'migrate_suffix',currentWeekMode:'include_unstarted',
                            engineRirResolution:'upper',includeWarmups:false,techniqueMigrationMode:'reviewed_replacement',
                            effortProfileMode:'reviewed_profile',manualRirMode:'preserve_range',advancedProgressionMode:'reviewed_preservation',
                            repRangeMigrationMode:'reviewed_preservation',pairMigrationMode:'reviewed_sequential'}]};
                    const programming=await reviewInitialTransferProgramming(localStorage,initialRequest);
                    check(programming.status==='initial_transfer_programming_review'&&programming.unresolvedSources===0,JSON.stringify(concise(programming)));
                    const calendarRequest={...initialRequest,programmingFingerprint:programming.reviewFingerprint,today,
                        sourceCalendars:[{kind:'cycle',sourceId:built.cycle.id,mode:'flexible'}]};
                    const calendarReview=await reviewInitialTransferContinuity(localStorage,calendarRequest);
                    check(calendarReview.status==='initial_transfer_continuity_review',JSON.stringify(concise(calendarReview)));
                    const assemblyRequest={...calendarRequest,continuityFingerprint:calendarReview.reviewFingerprint,
                        operationId:'advanced-authority-assembly',settings:{gym:null,injuries:false,profile:null}};
                    const assembly=await reviewInitialTransferAssembly(localStorage,assemblyRequest);
                    check(assembly.status==='initial_transfer_assembly_review',JSON.stringify(concise(assembly)));
                    store=await openBrowserWorkspaceStore({indexedDB,ownership:owner});
                    const {ownership:unusedOwner,...persistRequest}=assemblyRequest;
                    const saved=await store.initializeReviewedTransfer({storage:localStorage,request:persistRequest,review:assembly,
                        approval:{accepted:true,fingerprint:assembly.approvalFingerprint}});
                    check(saved.status==='initial_transfer_saved',JSON.stringify(concise(saved)));
                    const capability=await reviewAdvancedSourceAuthorityCapability(saved.workspace);
                    check(capability.status==='advanced_source_authority_capability_review'&&capability.capability.occurrences===43,JSON.stringify(concise(capability)));
                    const authorityReview=await reviewBrowserEngineHandoff(saved.workspace,localStorage,owner,{operationId:'advanced-authority-handoff'});
                    check(authorityReview.status==='engine_handoff_review'&&authorityReview.proposal.advancedCapability.occurrences===43,JSON.stringify(concise(authorityReview)));
                    const rejected=await commitBrowserEngineHandoff(store,localStorage,owner,{operationId:'advanced-authority-handoff',
                        review:authorityReview,approval:{accepted:false,fingerprint:authorityReview.approvalFingerprint}});
                    check(rejected.status==='engine_authority_unresolved'&&await fingerprint(await store.read())===await fingerprint(saved.workspace),'advanced handoff requires explicit consent');
                    const applied=await commitBrowserEngineHandoff(store,localStorage,owner,{operationId:'advanced-authority-handoff',
                        review:authorityReview,approval:{accepted:true,fingerprint:authorityReview.approvalFingerprint}});
                    check(applied.status==='engine_handoff_committed',JSON.stringify(concise(applied)));
                    store.close();store=await openBrowserWorkspaceStore({indexedDB,ownership:owner});
                    let activated=await store.read();
                    check((await resolveBrowserEngineAuthority(activated,localStorage,owner)).status==='rewrite_authority_ready'&&
                        activated.engineAuthority.advancedCapability.occurrences===43&&!(activated.finishedWorkouts??[]).length&&
                        !(activated.coachingReceipts??[]).length,'cold approved authority, no rehearsal actuals');
                    const {calendarToday}=await import('/rewrite-engine/training-calendar.mjs');
                    const liveController=createBrowserTrainingController(store);
                    let issuedAdvanced=0,completedSessions=0;
                    // Follow the actual calendar until the first advanced
                    // occurrence is issued; do not skip a planned session.
                    const firstAdvancedIndex=activated.plans[0].weeks.flatMap(w=>w.sessions)
                        .findIndex(s=>s.exercises.some(e=>e.prescription.legacyAdvancedProgression||e.prescription.legacyRepRangeException));
                    check(firstAdvancedIndex>=0,'source contains actual scheduled advanced occurrence');
                    const sessionLimit=firstAdvancedIndex+1;
                    console.log('REWRITE_LIFECYCLE_ADVANCED_COLD_AUTHORITY',JSON.stringify({firstAdvancedIndex,sessionLimit}));
                    while(!issuedAdvanced&&completedSessions<sessionLimit){
                        const date=new Date(Date.parse(today+'T15:00Z')+completedSessions*86400000).toISOString().slice(0,10);
                        const plan=activated.plans[0],next=calendarToday(plan,date).next;
                        const week=plan.weeks.find(w=>w.id===next.weekId),session=week.sessions.find(s=>s.dayId===next.dayId);
                        const equipment=session.exercises.map(e=>{
                            const equipmentInstanceId='advanced-live-'+e.exerciseId;
                            const prior=(activated.coachingReceipts??[]).some(r=>r.identity.slotId===e.slotId&&r.identity.exerciseId===e.exerciseId&&r.identity.equipmentInstanceId===equipmentInstanceId);
                            return {slotId:e.slotId,gymId:'isolated-advanced-live',equipmentInstanceId,attachmentId:'none',
                                inventory:e.prescription.loadingMode==='bodyweight'?{kind:'bodyweight',unit:'lb'}:{kind:'grid',unit:'lb',minimum:5,maximum:250,increment:2.5},
                                ...(!prior?{calibrationLoad:e.prescription.loadingMode==='bodyweight'?0:50}:{})};
                        });
                        const request={expectedWorkspaceRevision:activated.revision,expectedPlanRevision:plan.revision,planId:plan.id,
                            sessionId:next.id,today:date,issuedAt:Date.parse(date+'T15:00Z'),workoutId:'advanced-live-'+completedSessions,equipment};
                        const preview=await liveController.reviewStart(request);
                        check(preview.status==='workout_start_review',JSON.stringify({session:completedSessions,firstAdvancedIndex,week:week.id,day:session.dayId,...concise(preview)}));
                        check(await fingerprint(await store.read())===await fingerprint(activated),'advanced start review read only');
                        const started=await liveController.start(preview.request);
                        check(started.status==='training_ready',JSON.stringify(concise(started)));
                        activated=started.workspace;
                        issuedAdvanced+=activated.activeWorkout.issuance.exercises.filter(e=>e.legacyAdvancedIssuance).length;
                        while(activated.activeWorkout.rows.some(r=>r.status==='pending')){
                            const state=activated.activeWorkout,row=state.rows.find(r=>r.status==='pending');
                            const done=await liveController.event({expectedWorkspaceRevision:activated.revision,today:date,event:{
                                id:state.workoutId+':'+(state.revision+1),workoutId:state.workoutId,type:'complete',expectedRevision:state.revision,
                                at:state.lastEventAt+1000,rowId:row.id,actual:{load:row.issuedTarget.load,reps:row.issuedTarget.reps,
                                    rir:Math.max(row.issuedTarget.rir??2,3),unit:'lb'}}});
                            check(done.status==='training_ready',JSON.stringify(concise(done)));activated=done.workspace;
                        }
                        const state=activated.activeWorkout,done=await liveController.event({expectedWorkspaceRevision:activated.revision,today:date,
                            event:{id:state.workoutId+':finish',workoutId:state.workoutId,type:'finish',expectedRevision:state.revision,at:state.lastEventAt+1000}});
                        check(done.status==='training_ready',JSON.stringify(concise(done)));activated=done.workspace;completedSessions++;
                    }
                    check(issuedAdvanced>0,'actual calendar reached a dedicated advanced issuer');
                    store.close();store=await openBrowserWorkspaceStore({indexedDB,ownership:owner});
                    const liveCold=await store.read();
                    check(await fingerprint(liveCold)===await fingerprint(activated)&&
                        (await resolveBrowserEngineAuthority(liveCold,localStorage,owner)).status==='rewrite_authority_ready'&&
                        liveCold.coachingReceipts.some(r=>r.legacyAdvancedIssuance)&&
                        localStorage.getItem('wpb:v1')===raw,'actual advanced receipt survives cold authorized reopen');
                    const advancedAuthorityAcceptance={occurrences:43,issuedAdvanced,completedSessions,explicitHandoff:true,
                        coldAuthority:true,coldActuals:true,rehearsalRefused:true,archiveUnchanged:true};
                    return {accepted:true,advancedAuthorityAcceptance,continuousAuthorityAcceptance,sourceVolumePolicy:f.normalized.preferences.volumeApproach,requestedVolumeApproach:q.volumeApproach,
                        baseline,reviews,advancedRows,sourceIssuance,advancedNoticeCount:notices.length,continuousSourceUI,continuousColdRecovery,authorityBlocked:true,sourceUnchanged:true,archivedActualPreserved:true};
                }finally{store?.close();owner.release();}
            });
            console.log('REWRITE_MIGRATED_HIGH_VOLUME_REVIEW',JSON.stringify(evidence));
            assert.equal(evidence.accepted,true,'advanced migrated reconstruction must be resolved');
        }finally{await context.close();}
    }
    }
    }
}finally{
    await browser?.close();
    await new Promise(resolve=>server.close(resolve));
}
