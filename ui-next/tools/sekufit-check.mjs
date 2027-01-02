// Run phone and tablet board links with the shipped React runtime.
import {build} from 'esbuild';
import assert from 'node:assert/strict';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const dir=await mkdtemp(join(tmpdir(),'pi-seku-')),root=fileURLToPath(new URL('../../',import.meta.url));
try{
    const outfile=join(dir,'library.mjs');
    await build({absWorkingDir:root,stdin:{resolveDir:root,contents:`
        export {HistoryListAdapter} from './ui-next/adapters/HistoryList.js';
        export {ProgramLibraryAdapter} from './ui-next/adapters/ProgramLibrary.js';
        export {render as phone} from './ui-next/boards/ProgramLibrary.js';
        export {render as tablet} from './ui-next/boards/ProgramLibraryTablet.js';
        export {resolveRoute} from './ui-next/models/routes.mjs';
    `},bundle:true,format:'esm',platform:'node',alias:{react:'./vendor/react.js','react-dom/client':'./vendor/react-dom-client.js',
        'react/jsx-runtime':'./vendor/react-jsx-runtime.js','lucide-react':'./vendor/lucide-react.js'},outfile,logLevel:'error'});
    const {HistoryListAdapter,ProgramLibraryAdapter,phone,tablet,resolveRoute}=await import(pathToFileURL(outfile));
    function find(tree){
        if(Array.isArray(tree))return tree.flatMap(find);
        if(!tree?.props)return [];
        if(tree.props.href==='#SekuFit')return [tree];
        return find(tree.props.children);
    }
    for(const render of [phone,tablet]){
        let route;
        const go=(n,p)=>route=resolveRoute(n,p).name;
        const ctx={screen:{library:[]},params:{tab:1},go};
        const adapter=new ProgramLibraryAdapter(ctx);
        const rows=adapter.renderVals();
        assert.equal(rows.tpl[0].n,'SekuFit Advanced');
        const links=find(render({...rows,$go:go}));
        assert.equal(links.length,1);
        links[0].props.onClick({preventDefault(){}});
        assert.equal(route,'SekuFit');
        ctx.screen.sekuFit={week:3,day:1,active:true};
        route=null;
        assert.equal(adapter.renderVals().tpl[0].href,'SekuFit.dc.html?tab=peak');
        const saved=adapter.renderVals().mine[0];
        assert.equal(saved.acts[0].t,'Resume');
        saved.acts[0].go();
        assert.equal(route,'SekuFit');
    }
    const list=new HistoryListAdapter({screen:{sekuFit:{sessions:[{week:1,day:0,label:'Upper',date:'2027-01-01',
        sets:30,exercises:['barbell_bench']}]}}});
    list.meta={allTotal:0};
    const row=list.renderVals().groups[0].rows[0];
    assert.equal(row.href,'SekuFit.dc.html?history=1-0');
    assert.match(row.d,/30 sets/);
    list.state.q='SekuFit';
    assert.equal(list.renderVals().groups.length,1);
    list.state.plan='other';
    assert.equal(list.renderVals().groups.length,0);
    console.log('History summaries, links and filters passed.');
    console.log('Phone and tablet template selection and resume links passed.');
}finally{await rm(dir,{recursive:true,force:true});}
