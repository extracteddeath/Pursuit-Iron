# Phase 4.29 · Long training histories and skipped renewals

[Portable results and inputs](long-history.json) · [I08, I17–I19 and I37](implementation-register.csv) · [Prior structural tests](periodization.md) · [Conflict review](constraint-review.md)

## A delayed week can return as five missed workouts

On the strict calendar, complete the first week, shift the entire second week by 14 days and explicitly skip each workout on its shifted date. On Saturday January 27 the next Monday should be January 29 under the selected shift. The shared calendar instead offers January 15 and reports five already missed sessions on renewal. Completing even the first delayed workout retained the shift.

[extendCalendar at 6e227754](https://github.com/extracteddeath/Pursuit-Iron/blob/6e227754e88204d64a7c88b2d733c05fdd665f7b/rewrite-engine/training-calendar.mjs#L290-L297) derives delay from the last non-skipped entry. That drops the shift if every delayed entry was skipped. History and calendar validation both pass. The four retrieved source modules also matched [main 11cf1d04](https://github.com/extracteddeath/Pursuit-Iron/tree/11cf1d04f46c5e5f6807d9fc413bcabfa040cca2/rewrite-engine). This is a module reproduction. Whether each UI allows this precise sequence remains open.

| Strict schedule moved by | Week two entirely skipped | One or five completed |
|---|---|---|
| 0 days | Jan 15, zero missed | Jan 15, zero missed |
| 7 days | Jan 15, four missed | Jan 22, zero missed |
| 14 days | Jan 15, five missed | Jan 29, zero missed |
| 28 days | Jan 15, five missed | Feb 12, zero missed |

All dates above use 2024. In a separate longer case, after week 52 and a prior 56-day delay, skipping the newly shifted week 53 ended on March 15, 2025. Renewal offered March 3 instead of March 17.

## Preserve the actual schedule choice

A local experiment used the larger of zero, the existing delay and the final skipped entry’s displacement from its template. It met 12/12 expected dates versus 9/12 originally and corrected the longer case. All four main run summaries stayed identical. **Do not ship this heuristic alone.** Moving just the final Saturday by 14 days with move_session or shift_remaining, completing the other four sessions and skipping Saturday produced identical serialized calendars. The two intents cannot reliably be recovered from these dates alone.

- Persist the reviewed scope and effective future schedule with the calendar revision. A shift of remaining sessions survives skips, restart and block renewal. A single move leaves the future pattern alone. Preserve skip reasons, original IDs, completed work and authored overrides. A skipped day contributes no exposure.
- Before appending, compare proposed dates with the supplied local review date. If newly created sessions would already be overdue and the intended anchor is ambiguous, show the proposed dates and ask for a start date. Keep the existing schedule until confirmed. Never erase real overdue sessions.
- Keep flexible schedules date-free. Test an explicit earlier shift, day-specific changes, restoring a skip, a new split without a matching pattern, changing gym, daylight-saving transitions, interrupted save and stale Undo. Require the same results after reopening on web and Kotlin. Compare calendar entries, next ID, dates, overdue IDs and the exact scope of every change.

## Four combined histories

Each run uses 20 cycles of six accumulation, four strength, two peak and one recovery week. Each week contains scheduled day records. The driver supplies completion states and synthetic rep values. The actual shared modules perform appends, archiving, calendar shifts, skips, extensions and validation. A JSON round trip follows each block.

| Days per week | Scheduled | Completed markers | Skipped | Archived blocks | Active weeks |
|---|---:|---:|---:|---:|---:|
| 2 | 520 | 511 | 9 | 48 | 104 |
| 4 | 1,040 | 1,031 | 9 | 48 | 104 |
| 5 | 1,300 | 1,291 | 9 | 48 | 104 |
| 6 | 1,560 | 1,551 | 9 | 48 | 104 |

Across 316 renewals the prior calendar prefix stayed identical. All 640 negative checks passed, covering pending work, repeated week IDs, missing archives and duplicate calendar IDs. Independent Python calendar and arithmetic calculations matched all 60 checkpoint rows. These totals are diagnostic checksums, never training recommendations.

The input uses day offsets from a Monday anchor. Shift weeks 17, 105 and 259 by 56, 7 and 14 days respectively. Skip the final day in each listed week. Each completed day contributes one synthetic observation of 10, 5, 3 or 6 reps by phase. Subtract week number minus four on the first day of weeks 5–8. At weeks 120 and 260 correct the first observation of weeks 1 and 105 respectively by minus two. Deliver revision two twice and then the old revision. Count only the newest revision. Compare incremental sums to complete replay at each block boundary.

Gym and arm specialization are labels here. The synthetic revision map is outside the engine. These runs do not establish actual workout issuance, progression, fatigue detection, durable correction, consent or client parity. For those gates run [L01–L12](simulations.csv) with real synthetic workout receipts. In particular, keep temporary travel loads separate from home loads, retain the approved arm focus through renewal, compare the declining accessory against the protected lift, and refuse stale proposals after either archived correction. Check that time away produces no fabricated misses. Retain manual edits and all volume, pairing and equipment preferences.

## Reproduction

Use Node 24.24.0 with the four unmodified files continuous-history.mjs, continuous-policy.mjs, pair-policy.mjs and training-calendar.mjs from the pinned shared revision. Run each block as a separate ES module alongside them. The first prints observed dates and expected shift dates. The second prints the original run data. The linked JSON adds column names and local experiment results. The longer diagnostic appends the two probe weeks manually. The short reproduction uses the actual history append function.

### Small regression

```js
import {appendContinuousWeeks,validatePlanHistory} from './continuous-history.mjs'
import {initializeCalendar,extendCalendar,changeCalendar,validateCalendar,calendarToday,reconcileCalendarWeeks,addCalendarDays} from './training-calendar.mjs'
import assert from 'node:assert/strict'
const patterns=[0,1,3,4,5].map((offset,i)=>({dayId:'d'+(i+1),offset}))
const week=n=>({id:'w'+n,absoluteWeek:n,blockId:'b'+n,weekInBlock:1,phase:'hypertrophy_accumulation',protectedSlotIds:[],status:'planned',sessions:patterns.map(({dayId})=>({dayId}))})
for(const shift of [0,7,14,28])for(const complete of [0,1,5]){
 let p={id:'probe',continuous:true,weeks:[week(1),week(2)]}
 p.calendar=initializeCalendar(p,{anchorDate:'2024-01-01',patterns}).calendar
 for(const e of p.calendar.entries.slice(0,5))Object.assign(e,{status:'completed',workoutId:e.id})
 p=reconcileCalendarWeeks(p)
 if(shift)p.calendar=changeCalendar(p,{action:'shift_remaining',sessionId:p.calendar.entries[5].id,today:'2024-01-08',date:addCalendarDays('2024-01-08',shift)}).calendar
 for(let j=5+complete;j<10;j++){
 const e=p.calendar.entries[j]
 p.calendar=changeCalendar(p,{action:'skip',sessionId:e.id,today:e.date,reason:'away'}).calendar
 }
 for(const e of p.calendar.entries.slice(5,5+complete))Object.assign(e,{status:'completed',workoutId:e.id})
 p=reconcileCalendarWeeks(p)
 assert(validatePlanHistory(p)&&validateCalendar(p))
 const a=appendContinuousWeeks(p,[week(3)])
 assert.equal(a.status,'history_ready')
 const q={...p,weeks:a.weeks,archivedBlocks:a.archivedBlocks}
 q.calendar=extendCalendar(p,q).calendar
 assert(validatePlanHistory(q)&&validateCalendar(q))
 const today=p.calendar.entries.at(-1).date,v=calendarToday(q,today)
 console.log([shift,complete,today,v.next.date,v.missed.length,addCalendarDays('2024-01-15',shift)].join(','))
}
```

### Long history driver

```js
import assert from 'node:assert/strict'
import {appendContinuousWeeks as append,planWeekHistory as hist,validatePlanHistory as valid} from './continuous-history.mjs'
import {initializeCalendar,extendCalendar,changeCalendar,validateCalendar,addCalendarDays as add,calendarToday,reconcileCalendarWeeks} from './training-calendar.mjs'
const anchorDate="2024-01-01",cycle=[['hypertrophy_accumulation',6],['strength_accumulation',4],['peak',2],['recovery',1]],shifts={17:56,105:7,259:14},skips=[4,8,36,103,104,105,156,259,260],checks=[1,4,8,17,26,36,52,103,104,105,120,156,208,259,260]
const result={anchorDate,cycle,shifts,skipLastDay:skips,runs:[]}
function ready(c){assert.equal(c.status,'calendar_ready',c.reason);return c.calendar}
for(const offsets of [[0,3],[0,1,3,4],[0,1,3,4,5],[0,1,2,3,4,5]]){
 const patterns=offsets.map((offset,i)=>({dayId:'d'+(i+1),offset})),N=offsets.length
 let p={id:'L'+N,continuous:true,weeks:[],preferences:{allowBodyweight:false,allowSupersets:false,barbellCap:1}},n=0,delay=0,skipped=0,checkpoints=[],early,rows=new Map(),sum=0,refusals=0
 for(let block=1;block<=80;block++){
 const [phase,len]=cycle[(block-1)%4]
 const weeks=Array.from({length:len},(_,i)=>({id:'w'+(++n),absoluteWeek:n,blockId:'b'+block,phase,weekInBlock:i+1,status:'planned',protectedSlotIds:['anchor'],sessions:patterns.map(({dayId})=>({dayId,slotId:'anchor',gym:n===27?'travel':n>=60?'B':'A',specialization:n>=5&&n<=8?'arms':'base'}))}))
 if(!p.weeks.length){p.weeks=weeks;p.calendar=ready(initializeCalendar(p,{anchorDate,patterns}))}
 else{
 const old=p,r=append(old,weeks);assert.equal(r.status,'history_ready')
 p={...old,weeks:r.weeks,archivedBlocks:r.archivedBlocks}
 p.calendar=ready(extendCalendar(old,p));assert.deepEqual(p.calendar.entries.slice(0,old.calendar.entries.length),old.calendar.entries)
 assert.equal(append(p,weeks).reason,'INVALID_APPEND_HISTORY');refusals++
 assert.equal(append(old,[{...weeks[0],id:'w1'}]).reason,'APPEND_IDENTITY_CONFLICT');refusals++
 }
 assert.deepEqual(hist(p).slice(-len),weeks)
 for(let w=n-len+1;w<=n;w++){
 const start=(w-1)*N
 if(shifts[w]){
 const e=p.calendar.entries[start];delay+=shifts[w]
 p.calendar=ready(changeCalendar(p,{action:'shift_remaining',sessionId:e.id,today:e.date,date:add(e.date,shifts[w])}))
 }
 let last=p.calendar.entries[start+N-1]
 if(skips.includes(w)){
 p.calendar=ready(changeCalendar(p,{action:'skip',sessionId:last.id,today:last.date,reason:'unavailable'}));skipped++
 }
 for(let j=0;j<N;j++){
 const e=p.calendar.entries[start+j];assert.equal(e.date,add(anchorDate,(w-1)*7+offsets[j]+delay))
 if(e.status==='skipped')continue
 e.status='completed';e.workoutId=e.id
 let reps=phase==='recovery'?6:phase==='peak'?3:phase==='strength_accumulation'?5:10
 if(w>=5&&w<=8&&j===0)reps-=w-4
 rows.set(e.id,{revision:1,reps});sum+=reps
 }
 p.weeks.find(x=>x.absoluteWeek===w).status="completed"
 if(w===120||w===260){
 const id=p.calendar.entries[w===120?0:104*N].id,old=rows.get(id)
 assert.ok(p.archivedBlocks.flatMap(b=>b.weeks).some(x=>x.id===(w===120?'w1':'w105')))
 const correction={revision:2,reps:old.reps-2}
 for(let edit of [correction,correction,old]){const now=rows.get(id);if(edit.revision>now.revision){sum+=edit.reps-now.reps;rows.set(id,edit)}}
 }
 if(checks.includes(w))checkpoints.push([w,last.date,rows.size,skipped,sum])
 }
 p=reconcileCalendarWeeks(p)
 p=JSON.parse(JSON.stringify(p))
 assert(valid(p)&&validateCalendar(p));assert.equal(hist(p).length,n)
 assert.equal(p.calendar.entries.length,n*N);assert.equal(sum,p.calendar.entries.reduce((a,e)=>a+(rows.get(e.id)?.reps??0),0))
 assert.equal(p.calendar.entries.filter(e=>e.status==='completed').length,rows.size)
 if(n===52&&N===5)early=structuredClone(p)
 }
 const broken=structuredClone(p);broken.archivedBlocks.shift();assert(!valid(broken))
 const duplicate=structuredClone(p);duplicate.calendar.entries[1].id=duplicate.calendar.entries[0].id;assert(!validateCalendar(duplicate))
 result.runs.push({offsets,checkpoints,active:p.weeks.length,archives:p.archivedBlocks.length,refusals:refusals+2})
 if(early){
 let old=early,all=[]
 for(let w=53;w<=54;w++){
 const next={...old,weeks:[...old.weeks,{...old.weeks[0],absoluteWeek:w,id:'w'+w,blockId:'new'+w,weekInBlock:1,status:'planned'}]}
 next.calendar=ready(extendCalendar(old,next))
 if(w===53){
 const e=next.calendar.entries.at(-5)
 next.calendar=ready(changeCalendar(next,{action:'shift_remaining',sessionId:e.id,today:e.date,date:add(e.date,14)}))
 for(const x of next.calendar.entries.slice(-5))next.calendar=ready(changeCalendar(next,{action:'skip',sessionId:x.id,today:x.date,reason:'away'}))
 old=reconcileCalendarWeeks(next);assert(valid(old)&&validateCalendar(old));all.push(old.calendar.entries.at(-1).resolvedOn)
 }else{
 const view=calendarToday(next,all[0]);all.push(view.next.date,view.missed.length)
 }
 }
 result.shiftSkipProbe=all
 }
}
console.log(JSON.stringify(result,null,1))
```
