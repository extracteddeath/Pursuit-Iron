// Coaching mode — board CoachModes (a spec board; its STATE switcher is
// removed and the state comes from the plan):
//   s0 Active  — continuous plan, preset auto_coach
//   s1 Paused  — continuous plan, preset guided (blocks run as written)
//   s2 Fixed   — program or cycle (not continuous)
// Pause / resume = reviewPlanSettings({kind:'coaching', preset, permissions})
// → the engine's review → a second tap to approve → acceptPlanSettings.
// Permissions are carried over unchanged (CoachPermissions edits them).
// A fixed program can't be switched to continuous in place (ENGINE-HANDOFF 23):
// "Turn on Auto Coach" opens the builder with Auto Coach selected.
import {Adapter} from '../board.js';
import {builderDraft,resetBuilderDraft} from '../models/builder-draft.mjs';

const words=r=>String(r??'').toLowerCase().replace(/_/g,' ');

export class CoachModesAdapter extends Adapter{
    constructor(ctx){super(ctx);this.state={toast:'',pending:null};}
    async preset(preset){
        const plan=this.screen.view.plan,st=this.state;
        if(st.pending?.preset===preset){
            const r=await this.run(()=>this.session.acceptPlanSettings({accepted:true,fingerprint:st.pending.review.approvalFingerprint}));
            this.setState({pending:null,toast:/unresolved|refus/.test(r?.status??'')?'Not changed · '+words(r?.reason):preset==='guided'?'Auto Coach paused. This block runs as written.':'Auto Coach is on. It drafts the next block from your results.'});
            return;
        }
        const permissions=plan.continuous?.permissions??undefined;
        const r=await this.run(()=>this.session.reviewPlanSettings({workspaceRevision:this.screen.workspaceRevision,kind:'coaching',preset,
            ...(permissions?{permissions}:{})}),{refresh:false});
        if(r?.status!=='operation_review'){this.setState({toast:'Can’t change now · '+words(r?.reason??r?.status)});return;}
        this.setState({pending:{preset,review:r},toast:(preset==='guided'?'Pause Auto Coach? No sessions change; it stops drafting blocks.':'Resume Auto Coach? It drafts the next block for your review; nothing changes without you.')+' Tap again to confirm.'});
    }
    renderVals(){
        const s=this.screen,v=s.view,plan=v?.plan,st=this.state;
        const lib=s.library?.find(p=>p.id===s.selectedPlanId);
        const cont=!!plan?.continuous,auto=cont&&plan.continuous.preset==='auto_coach';
        const state=!cont?2:auto?0:1;
        const curWeek=plan?.weeks.find(w=>w.id===v.nextSession?.weekId)??plan?.weeks.at(-1);
        const blocks=[...new Set((plan?.weeks??[]).map(w=>w.blockId))],bi=blocks.indexOf(curWeek?.blockId)+1;
        const inBlock=(plan?.weeks??[]).filter(w=>w.blockId===curWeek?.blockId);
        const allDone=!!plan&&plan.weeks.every(w=>w.status==='completed');
        const goModes=()=>{
            resetBuilderDraft();builderDraft.state={step:0,kind:2,goal:0,exp:1,days:plan?.preferences?.days??4,len:plan?.preferences?.minutes??60,
                split:plan?.preferences?.split??'upper_lower',mus:{},review:null,msg:''};
            this.ctx.go('Builder',{resume:'1'});};
        return {
            st:{s0:state===0,s1:state===1,s2:state===2,s3:false,s4:false},stl:[],
            planName:lib?.name??plan?.preferences?.name??'Program',
            modeTag:'Continuous · Auto Coach on',
            blockTxt:'Block '+bi+' · week '+(curWeek?.weekInBlock??1)+' of '+inBlock.length,
            nextReview:allDone?'now':'after this block’s last session',
            waiting:allDone?'Next block draft':'Nothing yet',
            reviewLbl:allDone?'Review block '+(bi+1):'Next block draft',reviewSub:allDone?'Ready to draft from your completed workouts':'Available when this block ends',
            openReview:()=>this.ctx.go('Coach'),
            pauseLbl:st.pending?.preset==='guided'?'Confirm pause':'Pause Auto Coach',pauseSub:'The current block keeps running',
            pausedTitle:'Block '+bi+' keeps running as written',
            pausedText:'No new drafts. When block '+bi+' ends you choose: resume Auto Coach, or start a new program.',
            resumeLbl:st.pending?.preset==='auto_coach'?'Confirm resume':'Resume Auto Coach',
            fixedTag:plan?.kind==='cycle'?'Cycle':'Fixed program',fixedText:'Runs as written. Coach shows tips, never drafts.',
            prefsOn:false,
            a:{b1:()=>void this.preset('guided'),b2:()=>void this.preset('auto_coach'),b3:goModes,b0:()=>{},b4:()=>{},b5:()=>{},b6:()=>{},b7:()=>{}},
            toastOn:!!st.toast,toast:st.toast,hideToast:()=>this.setState({toast:''})
        };
    }
}
