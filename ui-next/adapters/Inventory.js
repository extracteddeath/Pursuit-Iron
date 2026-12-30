// Inventory — board Inventory (spec board): the exact physical stock of one gym.
// Tabs Plates / Dumbbells / Bars / Stacks list the gym's registered stocks
// (barbell plate pairs, dumbbell grids or exact sets, bar weights, machine and
// cable stacks). Tapping a row opens a numeric editor. Every save or removal is
// one reviewed registry change (reviewGymChange → acceptGymChange). A gym made
// without weights gets its first bar, dumbbells or cable stack here, and the
// plates belong to the gym: every bar in it shares them, the Smith machine's too.
import {plainReason} from '../models/plain-reason.mjs';
import {Adapter} from '../board.js';
import {addGymStock,gymBars,gymPlates,gymUnit,hasGymStock,refitGym,setGymPlate} from '../../rewrite-engine/gym-stock.mjs';

const words=plainReason;
const num=n=>n==null||n===''?'':Number.isInteger(+n)?String(+n):String(Number((+n).toFixed(2)));
const clone=x=>structuredClone(x);
const TABS=['Plates','Dumbbells','Bars','Stacks'];
const isDb=s=>/dumbbell/i.test(s.id+' '+s.label);
const isBw=s=>/bodyweight/i.test(s.id+' '+s.label);

export class InventoryAdapter extends Adapter{
    constructor(ctx){super(ctx);this.state={tab:0,ed:null,vals:{},toast:''};this.reg=null;}
    mount(){void this.load();}
    async load(){const g=await this.fetch(rev=>this.session.readGymDashboard({workspaceRevision:rev}));this.reg=g?.status==='gym_registry_ready'?g:null;
        if(!this.reg)this.setState({toast:'Gyms unavailable · '+words(g?.reason)});else this.forceUpdate();}
    gym(){const r=this.reg?.registry;return r?.gyms.find(g=>g.id===(this.ctx.params?.gym??r.defaultGymId))??r?.gyms[0];}
    // One change: reviewed, applied and saved in the one tap that asked for it.
    async change(label,mutate){
        const r0=this.reg?.registry;if(!r0||this.busy)return false;
        const gyms=clone(r0.gyms),gym=gyms[r0.gyms.indexOf(this.gym())];
        if(mutate(gym)===false)return false;
        refitGym(gym);
        const rv=await this.run(()=>this.session.reviewGymChange({workspaceRevision:this.screen.workspaceRevision,registryRevision:r0.revision,gyms,defaultGymId:r0.defaultGymId}),{refresh:false});
        if(rv?.reason==='GYM_CONFIGURATION_UNCHANGED'){this.setState({ed:null,toast:''});return true;}
        if(rv?.status!=='gym_registry_review'){this.setState({toast:'Can’t save · '+words(rv?.reason)});return false;}
        const a=await this.run(()=>this.session.acceptGymChange({fingerprint:rv.approvalFingerprint,accepted:true}));
        const ok=['gym_registry_update_ready','gym_registry_already_applied'].includes(a?.status);
        this.setState({...(ok?{ed:null}:{}),toast:ok?label:'Not saved · '+words(a?.reason)});
        await this.load();return ok;
    }
    open(ed,vals){this.setState({ed,vals,toast:''});}
    renderVals(){
        const S=this.state,set=o=>this.setState(o),gym=this.gym();
        const base={st:{},stl:[],tabs:[],rows:[],chips:[],fields:[],toastOn:!!S.toast,toast:S.toast,hideToast:()=>set({toast:''})};
        if(!gym)return {...base,list:true,sub:'Loading…',note:'',emptyTxt:''};
        const stocks=gym.stocks??[],bars=gymBars(gym),unit=gymUnit(gym,this.screen?.preferredUnit??'lb');
        const dbs=stocks.filter(s=>isDb(s)&&!bars.includes(s)),stacks=stocks.filter(s=>!isDb(s)&&!isBw(s)&&!bars.includes(s));
        const tab=S.tab,rows=[],chips=[];let note='',add=null,addLbl='',chipTitle='';
        const first=(kind,label,done)=>{if(hasGymStock(gym,kind))return;add=()=>void this.change(done,g=>addGymStock(g,kind,unit));addLbl=label;};
        const gridTxt=v=>num(v.minimum)+'–'+num(v.maximum)+' '+v.unit+' · every '+num(v.increment);
        // A stack saved weight by weight opens as its range too.
        const range=v=>{if(v.kind==='grid')return v;const L=[...(v.loads??[])].sort((x,y)=>x-y),st=L.slice(1).map((x,i)=>x-L[i]).filter(x=>x>0);
            return {minimum:L[0]??0,maximum:L.at(-1)??0,increment:st.length?Math.min(...st):5};};
        const openGrid=s=>()=>{const v=range(s.inventory);this.open({kind:'grid',stockId:s.id,title:s.label},{minimum:num(v.minimum),maximum:num(v.maximum),increment:num(v.increment)});};
        if(tab===0){
            const plates=gymPlates(gym).filter(p=>p.pairs>0),b=bars[0];
            for(const p of plates)rows.push({n:num(p.weight)+' '+unit,d:p.pairs===1?'pair':'pairs',v:num(p.pairs),
                open:()=>this.open({kind:'plate',weight:p.weight,title:num(p.weight)+' '+unit+' plates'},{weight:num(p.weight),pairs:num(p.pairs)})});
            if(b){const max=b.inventory.barWeight+2*plates.reduce((t,p)=>t+p.weight*p.pairs,0),small=Math.min(...plates.map(p=>p.weight));
                note=plates.length?'Max '+(b.inventory.kind==='smith'?'Smith':'barbell')+' load: '+num(max)+' '+unit+' · smallest step '+num(2*small)+' '+unit:'No plates yet. Bar lifts use the empty bar.';
                add=()=>this.open({kind:'plate',weight:null,title:'New plate'},{weight:'',pairs:'1'});addLbl='Add plate';}
            else{note='No bar or plates set up at this gym yet.';first('barbell','Add a barbell and plates','Added. Change any plate you have more or less of.');}
        }else if(tab===1){
            for(const s of dbs){const v=s.inventory;
                if(v.kind==='grid')rows.push({n:s.label,d:gridTxt(v),v:'',open:openGrid(s)});
                else if(v.kind==='exact'){chipTitle=s.label+' · tap a weight to remove it';
                    for(const w of v.loads)chips.push({t:'✓ '+num(w),on:'true',r:'12px',bg:'var(--p)',fg:'var(--op)',
                        tog:()=>{if(v.loads.length<2){set({toast:'Keep at least one dumbbell pair.'});return;}
                            void this.change('Removed '+num(w)+' '+v.unit+' dumbbells',g=>{const st=g.stocks.find(x=>x.id===s.id);st.inventory.loads=st.inventory.loads.filter(x=>x!==w);});}});
                    add=()=>this.open({kind:'exactAdd',stockId:s.id,title:'Add a dumbbell pair'},{load:''});addLbl='Add dumbbell';}}
            note=dbs.length?'Prescriptions round to these exact dumbbells.':'No dumbbells set up at this gym yet.';
            if(!dbs.length)first('dumbbells','Add dumbbells','Added. Tap them to change the range.');
            const ex=dbs.find(s=>s.inventory.kind==='exact');
            if(ex){const L=ex.inventory.loads,gaps=[];for(let k=1;k<L.length;k++){const st=L[1]-L[0];if(L[k]-L[k-1]>st*1.5)gaps.push(num(L[k-1])+' → '+num(L[k]));}
                if(gaps.length)note='Gaps: prescriptions jump '+gaps.join(', ')+'.';}
        }else if(tab===2){
            for(const b of bars)rows.push({n:b.label,d:b.inventory.kind==='smith'?'Smith bar':'bar',v:num(b.inventory.barWeight)+' '+unit,
                open:()=>this.open({kind:'bar',stockId:b.id,title:b.label},{barWeight:num(b.inventory.barWeight)})});
            note='The bar’s own weight counts in every load.';
            first('smith','Add a Smith machine','Added the Smith machine');first('barbell','Add a barbell','Added the barbell');
        }else{
            for(const s of stacks)rows.push({n:s.label,d:s.inventory.kind==='grid'?gridTxt(s.inventory):(s.inventory.loads??[]).map(num).join(', ')+' '+s.inventory.unit,v:'',open:openGrid(s)});
            note=stacks.length?'Rounding uses this stock, not a generic 5 lb step.':'No machine or cable stacks set up at this gym yet.';
            first('cable','Add a cable stack','Added. Tap it to change the range.');
        }
        // Editor
        const ed=S.ed,V=S.vals,fl=(k,l)=>({l,v:V[k]??'',set:e=>this.setState({vals:{...this.state.vals,[k]:e.target.value}})});
        let fields=[],save=()=>{},canRemove=false,remove=()=>{},edNote='',edFg='var(--osv)';
        const unitOf=id=>stocks.find(s=>s.id===id)?.inventory?.unit??'';
        if(ed){
            const u=ed.stockId?unitOf(ed.stockId):unit,n=k=>Number(V[k]);
            const valid=ks=>ks.every(k=>V[k]!==''&&Number.isFinite(n(k))&&n(k)>=0);
            const go=(label,m)=>{if(!valid(Object.keys(V))){set({toast:'Enter a number in every field.'});return;}void this.change(label,m);};
            if(ed.kind==='plate'){fields=[fl('weight','Plate ('+u+')'),fl('pairs','Pairs')];
                const w=n('weight'),std=[45,35,25,15,10,5,2.5,1.25,25,20,15,10,5,2.5,1.25,0.5].includes(w);
                if(V.weight!==''&&!std){edNote=num(w)+' '+u+' isn’t a standard plate. Check before saving.';edFg='var(--err)';}
                save=()=>{const pairs=n('pairs');if(valid(['weight','pairs'])&&(!(w>0)||!Number.isInteger(pairs)||pairs>100)){set({toast:'Enter a plate weight and a whole number of pairs.'});return;}
                    go(pairs?num(w)+' '+u+' · '+num(pairs)+(pairs===1?' pair':' pairs')+' saved':'No '+num(w)+' '+u+' plates',g=>setGymPlate(g,{weight:w,pairs,from:ed.weight??w}));};
                if(ed.weight!=null){canRemove=true;remove=()=>void this.change('No '+num(ed.weight)+' '+u+' plates',g=>setGymPlate(g,{weight:ed.weight,pairs:0}));}
            }else if(ed.kind==='bar'){fields=[fl('barWeight','Bar weight ('+u+')')];
                save=()=>go(ed.title+' · '+num(n('barWeight'))+' '+u+' saved',g=>{g.stocks.find(x=>x.id===ed.stockId).inventory.barWeight=n('barWeight');});
            }else if(ed.kind==='grid'){fields=[fl('minimum','Lightest ('+u+')'),fl('maximum','Heaviest ('+u+')'),fl('increment','Step ('+u+')')];
                if(V.minimum!==''&&V.maximum!==''&&n('maximum')<n('minimum')){edNote='Heaviest must be at least the lightest.';edFg='var(--err)';}
                save=()=>go(ed.title+' saved',g=>{
                    g.stocks.find(x=>x.id===ed.stockId).inventory={kind:'grid',unit:u,minimum:n('minimum'),maximum:n('maximum'),increment:n('increment')};});
            }else if(ed.kind==='exactAdd'){fields=[fl('load','Dumbbell ('+u+')')];
                save=()=>go('Added '+num(n('load'))+' '+u+' dumbbells',g=>{const v=g.stocks.find(x=>x.id===ed.stockId).inventory;
                    if(v.loads.includes(n('load')))return false;v.loads=[...v.loads,n('load')].sort((a,b)=>a-b);});}
        }
        return {...base,
            list:!ed,editing:!!ed,sub:gym.label+' · exact physical stock',
            tabs:TABS.map((t,k)=>({t,on:k===tab?'true':'false',bg:k===tab?'var(--s)':'transparent',pick:()=>set({tab:k,toast:''})})),
            rows,hasRows:rows.length>0,chips,hasChips:chips.length>0,chipTitle,
            empty:!rows.length&&!chips.length,emptyTxt:'Nothing of this kind at '+gym.label+'.',
            canAdd:!!add,add:add??(()=>{}),addLbl,note,
            edTitle:ed?.title??'',fields,save,saveLbl:'Save',canRemove,remove,removeLbl:'Remove',
            cancel:()=>set({ed:null,toast:''}),edNote,edFg};
    }
}
