// Help and about (Settings › Help and about): the build, a problem report by
// email, the privacy policy and the health note. The words are
// rewrite-engine/app-info.mjs, as on Android (ui/screens/AboutScreen.kt).
import {createElement as h} from 'react';
import {DetailBar,Scroll,Overline,Grp,Note} from '../kit.js';
import {APP_INFO as T,problemReport,reportHref} from '../../rewrite-engine/app-info.mjs';

function Row({title,sub,trail,tag,...rest}){
    return h('div',{role:'listitem'},h(tag,{className:'nx-li',...rest},
        h('span',{className:'b'},h('span',{className:'t'},title),sub&&h('span',{className:'s'},sub)),
        h('span',{className:'r'},trail)));
}
export function AboutScreen({onBack,onHelp,toast}){
    const build=globalThis.__pursuitRelease?.build,app='Pursuit Iron web'+(build?', build '+build:'');
    const copy=async()=>{let ok=true;try{await navigator.clipboard.writeText(T.support);}catch{ok=false;}toast(ok?T.copied:T.support);};
    const report=reportHref(problemReport({app,details:['Browser: '+navigator.userAgent]}));
    return h('div',{style:{display:'flex',flexDirection:'column',flex:1,minHeight:0}},
        h(DetailBar,{title:T.title,sub:build?'Build '+build:null,onBack}),
        h(Scroll,{deep:true},
            h(Overline,null,'Help'),
            h(Grp,{label:'Help'},
                h(Row,{tag:'button',type:'button',title:T.helpTitle,sub:T.helpSub,trail:'Open',onClick:onHelp}),
                h(Row,{tag:'a',href:report,title:T.reportTitle,sub:T.reportSub,trail:'Email'}),
                h(Row,{tag:'button',type:'button',title:T.copyTitle,sub:T.support,trail:'Copy',onClick:copy})),
            h(Overline,null,'Privacy'),
            h(Grp,{label:'Privacy'},
                h(Row,{tag:'a',href:T.policyUrl,target:'_blank',rel:'noopener noreferrer',title:T.policyTitle,sub:T.policySub,trail:'Open'})),
            h(Overline,null,'Health'),
            h(Note,{title:T.healthTitle},T.health)));
}
