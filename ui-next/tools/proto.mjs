// Renders a compiled board with the prototype's own demo logic (dev only).
// proto.html?board=Main&pal=ember&mode=light
import {createElement as h,useEffect,useReducer,useRef} from 'react';
import {createRoot} from 'react-dom/client';
const q=new URLSearchParams(location.search),name=q.get('board')??'Main';
const link=document.createElement('link');link.rel='stylesheet';link.href='../boards/'+name+'.css';document.head.append(link);
const [{render},{default:Logic,PROPS}]=await Promise.all([import('../boards/'+name+'.js'),import('../boards/logic/'+name+'.js')]);
const props=Object.fromEntries(Object.entries(PROPS).filter(([k])=>!k.startsWith('$')).map(([k,v])=>[k,v.default]));
if(q.get('mode')==='dark')props.dark=true;
function Board(){
    const ref=useRef(null),[,tick]=useReducer(x=>x+1,0);
    if(!ref.current){ref.current=new Logic(props);}
    useEffect(()=>{const l=ref.current;l._listeners.add(tick);l.componentDidMount?.();return ()=>{l._listeners.delete(tick);l.componentWillUnmount?.();};},[]);
    const vals=ref.current.renderVals();
    return h('div',{className:'nx','data-pal':q.get('pal')??'ember','data-mode':q.get('mode')??'light'},render({...vals,$go:n=>console.log('go',n)}));
}
createRoot(document.getElementById('root')).render(h(Board));
document.documentElement.dataset.ready='1';
