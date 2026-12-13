// Today (boards Main, TodayStates). Renders todayModel; owns no training data.
import {createElement as h,Fragment,useState} from 'react';
import {Card,Metrics,Button,Overline,Group,Row,WeekStrip,AppBar,Scroll,IconButton,Tag} from '../kit.js';
import {todayModel} from '../models/today.mjs';

export function TodayScreen({screen,onStart,onResume,onPlan,onSearch}){
    const m=todayModel(screen);
    const [outline,setOutline]=useState(true);
    const date=new Date().toLocaleDateString(undefined,{weekday:'long',month:'short',day:'numeric'});
    return h(Fragment,null,
        h(AppBar,{title:'Today',sub:date,actions:h(IconButton,{icon:'search',label:'Search',onClick:onSearch})}),
        h(Scroll,null,
            m.state==='select'&&h(Card,{hero:true},h('h2',{className:'t-disp t-title'},'Choose a program'),
                h('p',{className:'t-mute'},'Pick which saved program Today should follow.'),h(Button,{onClick:onPlan},'Open programs')),
            m.state==='unavailable'&&h(Card,{tone:'ec',hero:true},h('h2',{className:'t-emph t-title'},'Training is unavailable'),
                h('p',null,'Pursuit couldn\'t read your training ('+String(m.reason).toLowerCase().replace(/_/g,' ')+'). Nothing was changed.')),
            ['start','blocked','resume'].includes(m.state)&&h(Card,{tone:'pc',hero:true,'data-today-hero':m.state},
                h('p',{className:'t-over',style:{color:'inherit',opacity:.85}},m.kicker),
                h('h2',{className:'t-disp',style:{fontSize:30,lineHeight:'34px'}},m.title),
                h('p',{className:'t-small',style:{opacity:.88}},m.context),
                h(Metrics,{items:m.metrics}),
                m.note&&h('p',{className:'t-small',style:{opacity:.92}},m.note),
                h('div',{style:{display:'flex',gap:8,marginTop:4}},
                    m.state==='resume'?h(Button,{kind:'onpc',full:true,icon:'play',onClick:onResume,'data-today-primary':'resume'},m.primary):
                        h(Button,{kind:'onpc',full:true,icon:'play',onClick:onStart,disabled:m.state!=='start','data-today-primary':'start'},m.primary))),
            ['complete','none'].includes(m.state)&&h(Card,{hero:true},h('p',{className:'t-over'},m.kicker),
                h('h2',{className:'t-disp t-title'},m.title),h('p',{className:'t-mute'},m.context),h(Button,{onClick:onPlan},'Open Plan')),
            m.week&&h(Card,null,h('div',{style:{display:'flex',alignItems:'center'}},h('strong',{className:'t-emph t-title-m',style:{flex:1}},'This week'),
                h(Button,{kind:'text',size:'s',onClick:onPlan},'Plan')),h(WeekStrip,{days:m.week})),
            m.outline&&h(Fragment,null,
                h('button',{type:'button',className:'nx-row tap',style:{borderRadius:20},'aria-expanded':outline,onClick:()=>setOutline(!outline)},
                    h('span',{className:'body'},h('span',{className:'title'},'Session outline'),h('span',{className:'sub'},m.outline.length+' exercises')),
                    h('span',{className:'trail t-small t-mute'},outline?'Hide':'Show')),
                outline&&h(Group,{label:'Session outline'},m.outline.map(o=>h(Row,{key:o.slotId,title:o.name,
                    sub:o.rir!=null?'RIR '+o.rir+(o.firstUse?' · first time':''):null,trail:h('span',{className:'t-emph num'},o.dose)}))))));
}
