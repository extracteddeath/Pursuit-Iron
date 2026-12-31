// One saved plan, kept one way: what built it (plan.source) and one ordered
// list of every change made since (plan.edits). plan.weeks and the rest of the
// plan are the result of that list, kept so the many readers of a plan work as
// they are.
//
// Each edit holds the exact change it made to the plan, field by field, with
// the value before and after. So the plan as first built is the plan with every
// edit taken back, and the plan as it stands is that first plan with every edit
// made again. No edit is ever re-run through the generator to prove it: an edit
// is checked once, when it is made, against the plan as it stands then, and a
// newer engine never changes a saved plan by itself.
//
// Haiden, Dec 31: "Rebuild first". Before this, a saved plan was kept three
// ways (its weeks, the recipe that built them, and edits kept on the side), and
// anything that rebuilt weeks first had to prove the weeks still equalled a
// re-run of the recipe, which any edit broke.

export const DOCUMENT_SCHEMA=1;
// What is about the document itself, not the plan: never part of an edit.
const OWN=new Set(['source','edits','revision']);
const isObject=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const clone=v=>v===undefined?undefined:structuredClone(v);

export function same(a,b){
    if(a===b)return true;
    if(Array.isArray(a)){
        if(!Array.isArray(b)||a.length!==b.length)return false;
        for(let i=0;i<a.length;i++)if(!same(a[i],b[i]))return false;
        return true;
    }
    if(!isObject(a)||!isObject(b))return false;
    const ka=Object.keys(a).filter(k=>a[k]!==undefined),kb=Object.keys(b).filter(k=>b[k]!==undefined);
    if(ka.length!==kb.length)return false;
    for(const k of ka)if(!same(a[k],b[k]))return false;
    return true;
}

// The change from a to b as a list of steps {p: path, a: value before, b: value
// after}; a missing value is a missing key. Objects are followed key by key and
// lists of the same length index by index, so a swap in one slot of one week is
// a few steps, not the whole week.
export function changes(a,b,path=[],out=[]){
    if(same(a,b))return out;
    if(isObject(a)&&isObject(b)){
        for(const k of new Set([...Object.keys(a),...Object.keys(b)])){
            if(!path.length&&OWN.has(k))continue;
            changes(a[k],b[k],[...path,k],out);
        }
        return out;
    }
    // Renewals append weeks, calendar entries and archives. Store just the
    // new tail. At the active window limit a week leaves as another arrives.
    if(Array.isArray(a)&&Array.isArray(b)&&a.length){
        if(b.length>a.length&&a.every((v,i)=>same(v,b[i]))){
            out.push({p:path,offset:a.length,a:[],b:clone(b.slice(a.length))});
            return out;
        }
        if(path.length===1&&path[0]==='weeks'&&a.length===b.length&&a.length>1&&
            a[0].id!==b[0].id&&a.slice(1).every((v,i)=>same(v,b[i]))){
            out.push({p:path,offset:0,tail:a.length-1,a:[clone(a[0])],b:[]},
                {p:path,offset:a.length-1,a:[],b:[clone(b.at(-1))]});
            return out;
        }
    }
    if(Array.isArray(a)&&Array.isArray(b)&&a.length===b.length){
        for(let i=0;i<a.length;i++)changes(a[i],b[i],[...path,i],out);
        return out;
    }
    const step={p:path};
    if(a!==undefined)step.a=clone(a);
    if(b!==undefined)step.b=clone(b);
    out.push(step);
    return out;
}

function put(root,path,has,value){
    if(!path.length)throw Object.assign(Error('PLAN_EDIT_PATH_REQUIRED'),{code:'PLAN_EDIT_PATH_REQUIRED'});
    let at=root;
    for(const k of path.slice(0,-1)){
        if(at===null||typeof at!=='object'||!Object.hasOwn(at,k))throw Object.assign(Error('PLAN_EDIT_PATH_MISSING'),{code:'PLAN_EDIT_PATH_MISSING'});
        at=at[k];
    }
    const k=path.at(-1);
    if(has)Object.defineProperty(at,k,{value:clone(value),enumerable:true,writable:true,configurable:true});
    else if(Array.isArray(at))throw Object.assign(Error('PLAN_EDIT_LIST_HOLE'),{code:'PLAN_EDIT_LIST_HOLE'});
    else delete at[k];
}
// Make an edit's steps on a copy of plan (forward) or take them back.
export function replay(plan,steps,direction='forward'){
    const out=structuredClone(plan),list=direction==='forward'?steps:[...steps].reverse();
    for(const s of list){
        const from=direction==='forward'?'a':'b',to=direction==='forward'?'b':'a';
        let at=out;
        for(const k of s.p.slice(0,-1))at=at?.[k];
        const now=at?.[s.p.at(-1)];
        if(Object.hasOwn(s,'offset')){
            const tail=s.tail??0;
            if(!Array.isArray(now)||!Number.isSafeInteger(s.offset)||s.offset<0||!Number.isSafeInteger(tail)||tail<0||
                !Array.isArray(s.a)||!Array.isArray(s.b)||now.length!==s.offset+s[from].length+tail||
                !same(now.slice(s.offset,s.offset+s[from].length),s[from]))
                throw Object.assign(Error('PLAN_EDIT_DOES_NOT_FIT'),{code:'PLAN_EDIT_DOES_NOT_FIT',path:s.p});
            put(out,s.p,true,[...now.slice(0,s.offset),...s[to],...now.slice(s.offset+s[from].length)]);
            continue;
        }
        if(!same(now,s[from]))throw Object.assign(Error('PLAN_EDIT_DOES_NOT_FIT'),{code:'PLAN_EDIT_DOES_NOT_FIT',path:s.p});
        put(out,s.p,to in s,s[to]);
    }
    return out;
}

const KINDS=Object.freeze({create_program:'generated',create_cycle:'generated',create_continuous:'auto_coach',
    duplicate:'copy',import_shared_week:'shared',import_shared_cycle:'shared',restart_archived:'restart'});
export const sourceKind=(plan,operation)=>plan?.preferences?.handWritten===true||plan?.constructionRecipe?.kind==='explicit'?'hand_written':
    KINDS[operation]??(plan?.sharedImport?'shared':plan?.continuous?'auto_coach':'generated');

// The source of a plan just made: how it was made and the generator's input
// (none for a hand-written program), never the weeks, which the plan holds.
export function sourceOf(plan,operation,{upgradedFrom=null}={}){
    const recipe=plan?.constructionRecipe;
    return {schemaVersion:DOCUMENT_SCHEMA,kind:sourceKind(plan,operation),operation:operation??null,
        policyVersion:plan?.policyVersion??null,
        input:recipe?.input?clone(recipe.input):null,catalogFingerprint:recipe?.catalogFingerprint??null,
        ...(upgradedFrom?{upgradedFrom}:{})};
}
export const hasDocument=plan=>isObject(plan?.source)&&plan.source.schemaVersion===DOCUMENT_SCHEMA&&Array.isArray(plan.edits);

// A plan saved before plans were kept this way (build 1189 and earlier) starts
// its edit list here: what it is now counts as how it was built, with its
// edits kept on the side (weekSwaps, weekEdits, ownLifts...) as they are.
export function documentOf(plan){
    if(hasDocument(plan))return plan;
    return {...plan,source:sourceOf(plan,null,{upgradedFrom:plan?.revision??null}),edits:[]};
}

// Weeks a workout has been done in. No edit may change them.
const trained=w=>w?.status==='completed'||w?.status==='issued';
const weekIndex=s=>s.p[0]==='weeks'&&Number.isSafeInteger(s.p[1])?s.p[1]:null;

// The plan next, with the change from current recorded as one edit. intent says
// in plain fields what the lifter asked for (the operation's request), so a
// later rebuild of weeks to come can make the same choice again.
export function withEdit(current,next,{operation,intent=null,at=null}={}){
    const from=documentOf(current);
    const steps=changes(from,next);
    const edit={n:from.edits.length+1,revision:next?.revision??null,operation:operation??null,
        ...(at?{at}:{}),...(intent!==null&&intent!==undefined?{intent:clone(intent)}:{}),steps};
    const touched=[...new Set(steps.map(weekIndex).filter(i=>i!==null))];
    // A list edit can change several week positions.
    if(steps.some(s=>s.p.length===1&&s.p[0]==='weeks')){
        const length=Math.max(from.weeks?.length??0,next.weeks?.length??0);
        for(let i=0;i<length;i++)if(!same(from.weeks?.[i],next.weeks?.[i]))touched.push(i);
    }
    // A week the lifter trained stays as it was trained.
    const lockedWeeks=touched.filter(i=>trained(from.weeks?.[i])&&!same(from.weeks[i],next.weeks?.find(w=>w.id===from.weeks[i].id)));
    return {plan:{...next,source:from.source,edits:steps.length?[...from.edits,edit]:from.edits},edit,touched,lockedWeeks};
}

// The plan as first built: every edit taken back, last first.
export function firstPlan(plan){
    const doc=documentOf(plan);
    if(doc.edits.some((e,i)=>e?.n!==i+1||!Array.isArray(e.steps)||!e.steps.length))
        throw Error('PLAN_EDIT_ORDER_INVALID');
    let out=strip(doc);
    for(const e of [...doc.edits].reverse())out=replay(out,e.steps,'backward');
    return out;
}
// The plan made again from its first form and every edit, in order.
export function materialize(plan,{upTo=Infinity}={}){
    const doc=documentOf(plan);
    let out=firstPlan(doc);
    for(const e of doc.edits){if(e.n>upTo)break;out=replay(out,e.steps,'forward');}
    return out;
}
const strip=p=>{const out={};for(const [k,v] of Object.entries(p))if(!OWN.has(k))out[k]=v;return out;};
// True when the edit list accounts for the plan exactly.
export function documentHolds(plan){
    try{return same(materialize(plan),strip(documentOf(plan)));}catch{return false;}
}

// Before a workspace is saved: a plan changed by anything other than a plan
// operation (a workout finished, a coach's automatic change) gets that change
// on its edit list too, so the list always accounts for the whole plan. A plan
// whose list the writer changed itself (an operation, an undo) is left as it is.
export function withRecordedEdits(prior,next){
    if(!Array.isArray(next?.plans))return next;
    const before=new Map((prior?.plans??[]).map(p=>[p.id,p]));
    let changed=false;
    const plans=next.plans.map(p=>{
        const was=before.get(p.id);
        if(was===p)return p;
        if(!was){if(hasDocument(p))return p;changed=true;return {...p,source:sourceOf(p,null),edits:[]};}
        // The writer made its own entry (a plan operation, an undo, a plan's first edit).
        if(hasDocument(p)&&(!hasDocument(was)||!same(p.edits,was.edits)))return p;
        const from=documentOf(was);
        if(same(strip(p),strip(was))){
            if(hasDocument(p))return p;
            changed=true;return {...p,source:from.source,edits:from.edits};
        }
        changed=true;return withEdit(from,p,{operation:'recorded'}).plan;
    });
    return changed?{...next,plans}:next;
}
