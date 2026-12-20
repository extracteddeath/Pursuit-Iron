// Isolated package overlay only. Canonical source files and runtime graph
// remain unchanged. Include real UI modules and assets, never demo logic.
import {readFileSync,writeFileSync} from 'node:fs';
import {join,posix} from 'node:path';
import {staticModuleGraph,importMap} from '../scripts/module-graph.mjs';
export const allowedUiPath=p=>/^ui-next\/(?:app\.js|board\.js|kit\.(?:js|css)|palettes\.css|theme\.js|tokens\.json|mount\.mjs|(?:adapters|screens|models)\/[A-Za-z0-9_.-]+\.(?:js|mjs)|boards\/[A-Za-z0-9_.-]+\.(?:js|css)|fonts\/[A-Za-z0-9_.-]+\.(?:css|woff2?|txt))$/.test(p)&&!p.includes('.test.');
// Board loading is computed at runtime; literal JS graph traversal cannot
// discover these route assets. Audit the real adapter registry before signing.
function boardNames(){
    const source=readFileSync('ui-next/adapters/index.js','utf8');
    const object=name=>{
        const body=new RegExp('export const '+name+'=\\{([^}]+)\\}').exec(source)?.[1];
        if(!body)throw Error('DEFINITIVE_BOARD_REGISTRY_REQUIRED:'+name);
        return body.split(',').map(x=>x.trim());
    };
    const phones=object('ADAPTERS').map(x=>{
        const m=/^([A-Za-z0-9]+):[A-Za-z0-9]+$/.exec(x);
        if(!m)throw Error('DEFINITIVE_BOARD_REGISTRY_INVALID');return m[1];
    });
    const tablets=object('TABLET').map(x=>{
        const m=/^([A-Za-z0-9]+):'([A-Za-z0-9]+)'$/.exec(x);
        if(!m||!phones.includes(m[1]))throw Error('DEFINITIVE_TABLET_REGISTRY_INVALID');return m[2];
    });
    return [...new Set([...phones,...tablets])];
}
export function definitiveRuntimeFiles(html,tracked){
    const ui=[...tracked].filter(allowedUiPath),seen=new Set(ui);
    for(const p of ['ui-next/mount.mjs','ui-next/app.js','ui-next/tokens.json','ui-next/boards/Onboarding.js','ui-next/boards/Data.js','ui-next/fonts/roboto-flex.css'])
        if(!seen.has(p))throw Error('DEFINITIVE_RUNTIME_REQUIRED:'+p);
    for(const name of boardNames())for(const ext of ['js','css']){
        const p='ui-next/boards/'+name+'.'+ext;
        if(!seen.has(p))throw Error('DEFINITIVE_BOARD_ASSET_REQUIRED:'+p);
    }
    for(const p of ui.filter(p=>p.endsWith('.css'))){
        const css=readFileSync(p,'utf8').replace(/\/\*[\s\S]*?\*\//g,'');
        for(const [,raw] of css.matchAll(/url\(\s*([^)]*?)\s*\)/gi)){
            const value=raw.trim().replace(/^(['"])(.*)\1$/,'$2');
            if(value.startsWith('#')||value.startsWith('data:'))continue;
            if(!value||/^(?:[a-z][a-z0-9+.-]*:|\/)/i.test(value)||/[?#\\]/.test(value))
                throw Error('DEFINITIVE_CSS_URL_REFUSED:'+p);
            const target=posix.normalize(posix.join(posix.dirname(p),value));
            if(!seen.has(target))throw Error('DEFINITIVE_CSS_ASSET_REQUIRED:'+target);
        }
    }
    const graph=ui.filter(p=>/\.(?:js|mjs)$/.test(p)),imports=importMap(html);
    const allowed=p=>allowedUiPath(p)||/^(?:modules|vendor|rewrite-engine)\/.+\.(?:js|mjs)$/.test(p)&&!/(?:\.test\.|-pilot\.|\/verification\/|\/test-fixtures\/)/.test(p);
    const add=p=>{
        if(!tracked.has(p)||!allowed(p))throw Error('DEFINITIVE_RUNTIME_DEPENDENCY_REFUSED:'+p);
        if(!seen.has(p)){seen.add(p);if(/\.(?:js|mjs)$/.test(p))graph.push(p);}
    };
    for(let i=0;i<graph.length;i++){
        const file=graph[i];
        for(const p of staticModuleGraph(html,file))add(p);
        if(file.startsWith('vendor/'))continue;
        const source=readFileSync(file,'utf8').replace(/\/\*[\s\S]*?\*\//g,'');
        for(const [,spec] of source.matchAll(/\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g)){
            const p=spec.startsWith('.')?posix.normalize(posix.join(posix.dirname(file),spec)):imports[spec];
            if(!p)throw Error('DEFINITIVE_RUNTIME_IMPORT_REFUSED:'+spec);
            add(p);
        }
    }
    return [...seen].sort();
}
export function overlayDefinitiveEntry(out){
    const path=join(out,'rewrite-engine/browser-training-entry.mjs');
    let source=readFileSync(path,'utf8');
    const anchor='element:createElement(RewriteTrainingScreen,{session,builderDraftStore})';
    if(source.split(anchor).length!==2)throw Error('DEFINITIVE_ENTRY_ANCHOR_CHANGED');
    // Existing route owns the lease, clock, builder drafts and read checks.
    // The wrapper retains the canonical health selector; the generated
    // bootstrap separately checks actual populated definitive route content.
    source="import {nextElement} from '../ui-next/mount.mjs';\n"+source.replace(anchor,
        "element:createElement('div',{'data-rewrite-app-shell':true,'data-isolated-definitive-shell':true,style:{display:'contents'}},nextElement({session,initial,builderDraftStore,builderDraftScope:route.builderDraftScope,storage}))");
    writeFileSync(path,source);
}
