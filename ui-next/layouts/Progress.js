// Progress tab, laid out like the Android app's ProgressScreen: segmented
// Overview / Volume / Body / History. Overview: 1,000 lb club and strength
// score card (each only once it has numbers), working sets per week, PR Vault
// with filters and the first three starting points, lift trends (two columns
// on a wide screen). Values come from adapters/Progress.js.
import {TermChips} from '../screens/terms.js';
import {createElement as h,Fragment} from 'react';
import {Scroll} from '../kit.js';
import {Badge,Ring,Header,Waiting} from './parts.js';
import {MuscleMap,MuscleSheet} from './MuscleMap.js';

const chev=h('svg',{width:20,height:20,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:2,strokeLinecap:'round','aria-hidden':'true'},h('path',{d:'M9 6l6 6-6 6'}));
const medal=h('svg',{width:20,height:20,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:2,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':'true'},
    h('circle',{cx:12,cy:15,r:5}),h('path',{d:'M8.5 10.5 6 3h4l2 5 2-5h4l-2.5 7.5'}));
const flag=h('svg',{width:20,height:20,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:2,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':'true'},h('path',{d:'M5 21V4M5 4h11l-2 4 2 4H5'}));
const KIND={e1rm:['sunny','var(--ambC)','var(--oAmbC)','e1RM'],weight:['sunny','var(--ambC)','var(--oAmbC)','Weight'],
    volume:['clover4','var(--sucC)','var(--oSucC)','Volume'],reps:['cookie9','var(--pc)','var(--p)','Reps']};

function Club(v){
    const L=v.layout;
    if(!L.clubAny&&!L.scoreOk)return null;
    return h('section',{className:'nx-club'},
        L.clubAny&&h('div',{className:'top'},
            h(Ring,{value:parseFloat(v.clubPct)||0,size:78,text:v.clubPct,track:'color-mix(in srgb,var(--opc) 18%,transparent)',color:'var(--opc)',label:v.clubAria}),
            h('div',{className:'b'},h('div',{className:'ov'},'1,000 lb club'),h('div',{className:'v mono'},v.clubV),
                h('div',{className:'s'},v.clubSub1,v.clubEst?h(Fragment,null,h('br'),'Estimated from e1RM: ',v.clubEst):null))),
        L.scoreOk&&h('button',{type:'button',className:'score',onClick:L.standards,'data-progress-standards':''},
            h('span',{className:'n mono'},L.scoreN??'—'),
            h('span',{className:'b'},h('span',{className:'t'},'Strength Score'+(L.scoreTier?' · '+L.scoreTier:'')),h('span',{className:'s'},v.scoreD||'Tap to view all ratios')),
            chev));
}
// Strength standards (the old app's card, Haiden, Dec 29): each lift on a six-step
// ladder colored by its level, times bodyweight and the e1RM to the next level;
// then the score over time over the level bands. Values from the shared strength view.
const LEVEL_HUE=['#8c96a8','#6f9cff','#4cc2b4','#9bd36a','#ffb54c','#f06ba9'];
function Standards(v){
    const S=v.layout.stand;if(!S)return null;
    const steps=(n,hue)=>h('div',{className:'nx-std-bar','aria-hidden':'true'},[0,1,2,3,4,5].map(i=>h('i',{key:i,style:{background:i<n?`color-mix(in srgb,${hue} 50%,var(--sch))`:i===n?hue:'var(--schh)'}})));
    const W=320,H=120,pts=S.points,xs=i=>pts.length<2?W:8+i*(W-16)/(pts.length-1),ys=v=>H-4-Math.max(0,Math.min(100,v))/100*(H-8);
    return h('section',{className:'nx-sec nx-std','data-progress-strength':''},
        h('div',{className:'hd'},h('span',{className:'emph',role:'heading','aria-level':2},'Strength standards'),
            h('span',{style:{display:'flex',gap:4}},
                S.lifts.length>0&&h('button',{type:'button',className:'nx-icon','aria-label':'Share strength standards',onClick:S.share,'data-std-share':''},
                    h('svg',{width:20,height:20,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:2,strokeLinecap:'round','aria-hidden':'true'},h('circle',{cx:18,cy:5,r:3}),h('circle',{cx:6,cy:12,r:3}),h('circle',{cx:18,cy:19,r:3}),h('path',{d:'M8.6 13.5l6.8 4M15.4 6.5l-6.8 4'}))),
                h('button',{type:'button',className:'nx-icon','aria-label':'Edit bodyweight, sex and age','data-std-edit':'',onClick:S.editDetails},
                    h('svg',{width:20,height:20,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:2,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':'true'},h('path',{d:'M4 20h4L19 9l-4-4L4 16v4z'}))))),
        S.who&&h('div',{className:'s',style:{color:'var(--osv)',marginTop:-4}},S.who),
        S.empty?h('div',{className:'nx-empty'},S.empty):S.lifts.map(x=>h('div',{key:x.id,className:'nx-std-row','data-std-lift':x.id},
            h('div',{className:'nx-std-top'},h('span',{className:'n'},x.n),
                h('span',null,h('b',{style:{color:LEVEL_HUE[x.step]}},x.level),x.ratio&&h('span',{className:'r'},' ',x.ratio))),
            steps(x.step,LEVEL_HUE[x.step]),
            (x.next||x.related)&&h('div',{className:'nx-std-next'},x.next,x.related?(x.next?' · ':'')+'from your '+x.related:''))),
        !S.empty&&S.score!=null&&h('div',{className:'nx-std-trend'},
            h('div',{className:'nx-std-th'},h('span',{className:'emph',role:'heading','aria-level':2},'Score over time'),
                S.change!=null&&h('span',{className:'s'},(S.change>=0?'+':'')+S.change+' since you started')),
            h('div',{className:'s'},(S.level??'')+' · '+S.score+'/100 now'),
            pts.length>1?h('svg',{viewBox:`0 0 ${W} ${H}`,width:'100%',height:H,role:'img','aria-label':'Strength score over time, '+pts[0].score+' to '+pts[pts.length-1].score},
                S.bands.map((b,i)=>h('rect',{key:i,x:0,width:W,y:ys(b.to),height:ys(b.from)-ys(b.to),fill:LEVEL_HUE[i],opacity:.12})),
                S.bands.filter(b=>b.to>b.from).map((b,i)=>h('text',{key:'t'+i,x:W-6,y:ys(b.to)+12,textAnchor:'end',fontSize:10,fill:'var(--osv)'},b.name)),
                h('polyline',{points:pts.map((p,i)=>xs(i)+','+ys(p.score)).join(' '),fill:'none',stroke:'var(--p)',strokeWidth:2.5,strokeLinejoin:'round'}),
                h('circle',{cx:xs(pts.length-1),cy:ys(pts[pts.length-1].score),r:4.5,fill:'var(--p)'})):
                h('div',{className:'nx-empty'},'The line starts after your next workout with these lifts.'),
            S.lifts.length>0&&h('button',{type:'button',className:'nx-std-all','data-std-all':'',onClick:S.all},'See every lift and equipment'),
            h('div',{className:'s',style:{color:'var(--osv)'}},'Each band is a level. Your score, 0 to 100, is how your best estimated 1RMs compare with strength standards for your bodyweight: untrained at 0, elite near 100.')));
}
function Vault(v){
    const L=v.layout;
    return h('section',{className:'nx-sec'},
        h('div',{className:'hd'},h('span',{className:'emph',role:'heading','aria-level':2},'PR Vault'),h('span',{className:'s'},L.vault.length+' shown · '+L.vaultCount+' all-time')),
        h('div',{className:'nx-chips',role:'radiogroup','aria-label':'Record type'},L.prChips.map(c=>h('button',{key:c.k,type:'button',className:'nx-chip',role:'radio',
            'aria-checked':c.on?'true':'false',onClick:c.pick},h('span',null,c.t)))),
        L.vault.length?h('div',{className:'nx-gr'},L.vault.map((p,i)=>{const [shape,bg,fg,label]=KIND[p.k];
            return h('button',{key:i,type:'button',className:'nx-pr',onClick:p.go},
                h(Badge,{shape,size:44,bg,fg},medal),
                h('span',{className:'b'},
                    h('span',{className:'r1'},h('span',{className:'n'},p.n),h('span',{className:'d'},p.when)),
                    h('span',{className:'h'},p.head),p.detail&&h('span',{className:'s'},p.detail),
                    h('span',{className:'chip',style:{background:bg,color:fg}},label)));})):
            h('div',{className:'nx-empty'},L.starts?.length?'No records yet. Beat a starting point below to set one.':'No records yet. Records come once a lift beats its first session.'),
        L.starts?.length>0&&h('div',{className:'hd','data-starts':String(L.starts.length)},h('span',{className:'emph',role:'heading','aria-level':2},'Starting points'),h('span',{className:'s'},'Beat one to set a record')),
        L.starts?.length>0&&h('div',{className:'nx-gr'},(L.showStarts?L.starts:L.starts.slice(0,3)).map((p,i)=>h('button',{key:i,type:'button',className:'nx-pr','data-start':p.n,onClick:p.go},
            h(Badge,{shape:'cookie9',size:44,bg:'var(--sch)',fg:'var(--osv)'},flag),
            h('span',{className:'b'},
                h('span',{className:'r1'},h('span',{className:'n'},p.n),h('span',{className:'d'},p.when)),
                h('span',{className:'h'},p.head),p.detail&&h('span',{className:'s'},p.detail),
                h('span',{className:'chip',style:{background:'var(--sch)',color:'var(--osv)'}},'First logged'))))),
        L.starts?.length>3&&h('button',{type:'button',className:'nx-btn','data-kind':'tonal','data-starts-more':'',onClick:L.moreStarts},
            L.showStarts?'Show fewer':'Show all '+L.starts.length));
}
function Trends(v){
    return h('section',{className:'nx-sec'},
        h('div',{className:'hd'},h('span',{className:'emph',role:'heading','aria-level':2},'Lift trends')),
        v.trends.length?h('div',{className:'nx-gr'},v.trends.map((t,i)=>h('button',{key:i,type:'button',className:'nx-trend',onClick:v.layout.lift(t.id)},
            h('span',{className:'b'},h('span',{className:'n'},t.n),h('span',{className:'s'},t.s)),
            h('svg',{width:72,height:28,viewBox:'0 0 72 28','aria-hidden':'true'},h('polyline',{points:t.pts,fill:'none',stroke:t.c,strokeWidth:2.4,strokeLinecap:'round',strokeLinejoin:'round'})),
            h('span',{className:'e mono',style:{background:t.bg,color:t.fg}},t.e)))):
            h('div',{className:'nx-empty'},'Trends show once a lift has two sessions.'),
        h('div',{className:'nx-foot-note'},'Tap a lift for its full e1RM history. Same top set with more reps or sets is progress, not a plateau. Deload and shortened weeks are excluded.'),
        h(TermChips,{ids:['e1rm','top_set','deload']}));
}
// A program's weeks, as Android draws them: a bar of sets done over each
// week's planned line; tap a week for its numbers.
function ProgramWeeks(v){
    const P=v.layout.progWeeks,w=P.weeks[P.pick];
    return h('section',{className:'nx-wk','data-program-weeks':String(P.weeks.length)},
        h('div',{className:'hd'},h('span',{className:'emph',role:'heading','aria-level':2},'Working sets per week'),h('span',{className:'s'},'Tap a bar')),
        h('div',{className:'nx-wk-pick'},h('div',null,h('div',{className:'s'},w.l+' · '+w.phase),h('div',{className:'v mono'},w.done+'/'+w.planned+' sets')),
            h('span',{className:'badge',style:{background:P.badge[1],color:P.badge[2]}},P.badge[0])),
        h('div',{className:'bars',role:'group','aria-label':'Working sets per week, done and planned'},P.weeks.map((x,i)=>h('button',{key:i,type:'button',className:'col'+(x.on?' on':''),onClick:x.pick,'aria-label':x.l+', '+x.done+' of '+x.planned+' sets'},
            h('span',{className:'n mono'},x.future?'':x.done),
            h('div',{className:'track'},h('i',{className:'plan','aria-hidden':'true','data-planned':String(x.planned),style:{bottom:x.ph}}),
                h('b',{style:{height:x.dh,background:x.c}})),
            h('span',{className:'l'},x.l)))),
        h('div',{className:'nx-foot-note'},'Bars are sets done; the line is what the week plans.'));
}
function Weekly(v){
    if(v.layout.progWeeks)return ProgramWeeks(v);
    const max=Math.max(1,...v.weeksV.map(w=>Math.max(w.v,w.planned??0)));
    return h('section',{className:'nx-wk'},
        h('div',{className:'hd'},h('span',{className:'emph',role:'heading','aria-level':2},'Working sets per week'),h('span',{className:'s'},v.volumeScope)),
        v.weeksV.length?h('div',{className:'bars',role:'img','aria-label':'Working sets per week'},v.weeksV.map((w,i)=>h('div',{key:i,className:'col'},
            h('span',{className:'n mono'},w.v),
            h('div',{className:'track'},w.plannedKnown&&h('i',{className:'plan','aria-hidden':'true','data-planned':String(w.planned),style:{bottom:(w.planned/max*100).toFixed(2)+'%'}}),
                h('b',{style:{height:(w.v/max*100).toFixed(1)+'%',background:w.c}})),
            h('span',{className:'l'},w.l)))):h('div',{className:'nx-empty'},'No logged weeks yet.'),
        h('div',{className:'nx-foot-note'},v.volumeNote));
}
function Body(v){
    const L=v.layout;
    return h(Fragment,null,
        h('section',{className:'nx-bw'},
            h('div',{className:'hd'},h('div',null,h('div',{className:'emph t',role:'heading','aria-level':2},'Bodyweight trend'),h('div',{className:'v mono'},v.bwV)),
                L.bwAvg&&h('span',{className:'s'},'7d avg '+L.bwAvg)),
            v.bwPts&&h('svg',{viewBox:'0 0 323 70',className:'line','aria-hidden':'true'},h('polyline',{points:v.bwPts,fill:'none',stroke:'var(--p)',strokeWidth:2.5,strokeLinejoin:'round',strokeLinecap:'round'})),
            v.bwD&&h('div',{className:'s'},v.bwD),
            h('button',{type:'button',className:'nx-btn','data-kind':'tonal',onClick:L.logWeight},'Log weight')),
        L.weighIns.length>0&&h('section',{className:'nx-sec'},h('div',{className:'hd'},h('span',{className:'emph',role:'heading','aria-level':2},'Recent weigh-ins')),
            h('div',{className:'nx-gr'},L.weighIns.map((w,i)=>h('div',{key:i,className:'nx-kv'},h('span',null,w.d),h('span',{className:'mono'},w.v))))),
        v.meas.length>0&&h('section',{className:'nx-sec'},h('div',{className:'hd'},h('span',{className:'emph',role:'heading','aria-level':2},'Measurements')),
            h('div',{className:'nx-gr'},v.meas.map((m,i)=>h('div',{key:i,className:'nx-kv'},h('span',null,m.n),h('span',{className:'mono'},m.v))))));
}
// Consistency (AI Studio's History card): ten weeks of days, Monday to Sunday.
const SHADE={two:'var(--p)',one:'color-mix(in srgb,var(--p) 65%,transparent)',none:'var(--schh)',future:'transparent'};
function Consistency(v){
    const c=v.consistency;if(!c)return null;
    return h('section',{className:'nx-sec','data-consistency':String(c.activeDays)},
        h('div',{className:'hd'},h('div',null,h('div',{className:'emph',role:'heading','aria-level':2},'Consistency'),h('div',{className:'s'},c.sub)),
            h('span',{style:{padding:'4px 10px',borderRadius:999,fontSize:12,fontWeight:700,background:c.activeDays?'var(--sucC)':'var(--sch)',color:c.activeDays?'var(--oSucC)':'var(--osv)'}},c.badge)),
        h('div',{role:'img','aria-label':c.sub,style:{display:'flex',justifyContent:'space-between',gap:4}},c.weeks.map((col,i)=>h('div',{key:i,style:{display:'flex',flexDirection:'column',gap:4}},
            col.map(d=>h('span',{key:d.date,title:d.date+(d.count?' · '+d.count+' workout'+(d.count===1?'':'s'):''),
                style:{display:'block',width:20,height:20,borderRadius:5,background:SHADE[d.level]}}))))),
        h('div',{className:'nx-foot-note'},c.note));
}
// Every workout, with filters, search and imports, opens from here only (Haiden's audit, Dec 29).
function History(v){
    const all=h('button',{type:'button',className:'nx-btn','data-kind':'tonal','data-full-history':'',onClick:v.layout.allHistory},'All workouts: filters, search and imports');
    return v.hist.length?h(Fragment,null,Consistency(v),all,HistoryRows(v)):h(Fragment,null,Consistency(v),all,h('div',{className:'nx-empty'},'No finished workouts yet.'));
}
function HistoryRows(v){
    return v.hist.length?h('div',{className:'nx-gr'},v.hist.map((w,i)=>h('button',{key:i,type:'button',className:'nx-hrow',onClick:()=>v.$go&&goHref(v,w.href)},
        h('span',{className:'day'},h('span',{className:'wd'},w.wd),h('span',{className:'dn mono'},w.d)),
        h('span',{className:'b'},h('span',{className:'n'},w.n),h('span',{className:'s'},w.s)),
        w.pr?h('span',{className:'pr'},w.pr):h('span',{className:'ok'},'Logged')))):h('div',{className:'nx-empty'},'No finished workouts yet.');
}
function goHref(v,href){const m=String(href).match(/^([A-Za-z]+)\.dc\.html(?:\?(.*))?/);if(m)v.$go(m[1],Object.fromEntries(new URLSearchParams(m[2]??'')));}

export function render(v){
    const L=v.layout,tab=L.tab;
    // The program's weeks first, then records and trends (Haiden's audit, Dec 29).
    const ov=v.$wide?h('div',{className:'nx-2col'},h('div',null,Club(v),Standards(v),Weekly(v)),h('div',null,Vault(v),Trends(v))):h(Fragment,null,Club(v),Standards(v),Weekly(v),Vault(v),Trends(v));
    return h(Fragment,null,
        h(Header,{title:'Progress'}),
        h(Scroll,null,
            h('div',{className:'nx-seg',role:'tablist','aria-label':'Progress view','data-wide':v.$wide?'true':'false'},v.tabs.map(t=>h('button',{key:t.t,type:'button',role:'tab','aria-selected':String(t.on),onClick:t.pick},t.t))),
            v.loading?h(Waiting,{label:'Loading your progress',heights:[170,64,64,64,180]}):tab==='ov'?ov:tab==='vol'?h(Fragment,null,h(MuscleMap,v.layout.muscle),Weekly(v),v.timeOn&&h('section',{className:'nx-sec'},
                h('div',{className:'hd'},h('span',{className:'emph',role:'heading','aria-level':2},'Planned vs actual time')),
                h('div',{className:'nx-gr'},v.timeRows.map(r=>h('div',{key:r.d,className:'nx-kv'},h('span',null,r.d),h('span',{className:'mono',style:{color:r.fg}},r.v+' ('+r.diff+')')))),
                h('div',{className:'nx-foot-note'},v.timeNote))):
            tab==='body'?Body(v):History(v)),
        tab==='vol'&&h(MuscleSheet,L.muscle));
}
