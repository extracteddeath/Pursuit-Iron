// Logger plate display derives exclusively from issued/resolved inventory.
// No invented bar, generic plate rack, unit conversion or load application.
import {reviewPlateLoading} from '../../rewrite-engine/load-inventory.mjs';
const cache=new Map(),LIMIT=48;
const num=n=>String(n);
export function workoutPlatePreview(inventory,unit,value){
    if(!inventory||inventory.unit!==unit||!['barbell','smith'].includes(inventory.kind))
        return {status:'unavailable',plates:[],text:'Plate inventory unavailable'};
    if(typeof value==='string'&&!value.trim())return {status:'empty',plates:[],text:'Enter the weight you use'};
    if(typeof value!=='number'&&(typeof value!=='string'||!/^\d+(?:\.\d{1,2})?$/.test(value.trim())))
        return {status:'invalid',plates:[],text:'Enter a valid weight'};
    const target=Number(value);
    if(!Number.isFinite(target)||target<0)return {status:'invalid',plates:[],text:'Enter a valid weight'};
    const key=JSON.stringify([inventory,unit,target]);
    let r=cache.get(key);
    if(!r){
        r=reviewPlateLoading(inventory,target);
        if(cache.size>=LIMIT)cache.delete(cache.keys().next().value);
        cache.set(key,r);
    }
    if(r.status!=='plate_loading_review')return {status:'unavailable',plates:[],text:'Plate inventory unavailable'};
    if(!r.exact){
        const options=[r.atOrBelow&&num(r.atOrBelow.total),r.nextAbove&&num(r.nextAbove.total)].filter(v=>v!==null);
        return {status:'unloadable',plates:[],text:'Can’t make this load'+(options.length?' · nearby '+options.join(' / ')+' '+unit:'')};
    }
    const plates=r.atOrBelow.perSide.flatMap(p=>Array(p.count).fill(p.weight));
    return {status:'exact',plates,text:plates.length?r.atOrBelow.perSide.map(p=>p.count+'×'+num(p.weight)).join(' + ')+' per side':'Empty bar · '+num(r.barWeight)+' '+unit};
}
