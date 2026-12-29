// The words the app uses, in plain language with an example, for both apps
// (Haiden, Dec 29: brought over from the AI Studio app). A small chip such as
// "RIR?" opens one term; You › Training terms lists them all.
//
// source is the paper or page the meaning comes from. A term with none is this
// app's own way of counting, and says so. Ranges and rules quoted here are the
// ones the engine uses (program-audit.mjs, performance-records.mjs).
import {AUDIT_BANDS} from './program-audit.mjs';

const S={
    helms:{label:'Helms and others, 2016, Strength and Conditioning Journal',url:'https://doi.org/10.1519/SSC.0000000000000218'},
    pelland:{label:'Pelland and others, 2024, review of weekly sets',url:'https://sportrxiv.org/index.php/server/preprint/view/460'},
    rp:{label:'Renaissance Periodization, training volume landmarks',url:'https://rpstrength.com/training-volume-landmarks-muscle-growth/'},
    acsm:{label:'American College of Sports Medicine, 2009 position stand',url:'https://doi.org/10.1249/MSS.0b013e3181915670'},
    reynolds:{label:'Reynolds and others, 2006, Journal of Strength and Conditioning Research',url:'https://www.unm.edu/~rrobergs/478RMStrengthPrediction.pdf'},
    bell:{label:'Bell and others, 2023, expert consensus on deloads',url:'https://doi.org/10.1186/s40798-023-00633-0'},
    zhang:{label:'Zhang and others, 2025, review of supersets',url:'https://doi.org/10.1007/s40279-025-02176-8'},
    sodal:{label:'Sødal and others, 2023, review of drop sets',url:'https://doi.org/10.1186/s40798-023-00620-5'},
};
const B=AUDIT_BANDS;
const TERMS=[
    {id:'rir',group:'Effort',name:'Reps in reserve',short:'RIR',
        what:'How many more good reps you could have done when you stopped a set.',
        example:'You do 8 reps and feel you had 2 left. That set was 2 RIR. At 0 RIR you had none left.',
        app:'Each set has a target RIR. What you log tells the app whether the weight was too light, right or too heavy.',source:S.helms},
    {id:'rpe',group:'Effort',name:'Rating of perceived exertion',short:'RPE',
        what:'The same idea counted the other way: how hard a set was, out of 10.',
        example:'2 reps left is RPE 8, 1 left is RPE 9, and none left is RPE 10.',
        app:'You can log in RIR or RPE. The app treats them as the same thing.',source:S.helms},
    {id:'working_set',group:'Sets',name:'Working set',short:null,
        what:'A set heavy enough to count toward your training. Warm-up sets don’t count.',
        example:'Bench press: 45, 95 and 135 lb to warm up, then 3 sets at 185 lb. That is 3 working sets.',
        app:'Every set count in the app is working sets.',source:null},
    {id:'direct_sets',group:'Sets',name:'Direct and credited sets',short:null,
        what:'A set is direct for the muscle it mainly trains. It also gives part credit to muscles that help.',
        example:'“7 +2” for triceps means 7 sets of triceps lifts, plus 2 sets’ worth of credit from presses.',
        app:'Credit depends on the lift, and is often half a set. Counting helper sets as half matched muscle growth best in a large review.',source:S.pelland},
    {id:'weekly_range',group:'Sets',name:'Weekly range',short:'MEV, MRV',
        what:'How many sets a muscle does best with in a week. The low end is about the least that still builds muscle (minimum effective volume, MEV). The high end is about the most you can recover from (maximum recoverable volume, MRV).',
        example:'A range of 6 to 16 means 4 sets is probably too few and 20 is probably more than you recover from.',
        app:'The usual range is '+B.novice.min+' to '+B.novice.max+' sets for a newer lifter, '+B.intermediate.min+' to '+B.intermediate.max+' for an intermediate and '+B.advanced.min+' to '+B.advanced.max+' for an advanced one. It moves with the block and your priorities. These are starting points, not limits measured on you.',source:S.rp},
    {id:'rest',group:'Sets',name:'Rest between sets',short:null,
        what:'The time you wait before the next set. Heavy lifts need more of it.',
        example:'The usual advice is 3 to 5 minutes for heavy strength work, and 1 to 2 minutes for muscle-building sets.',
        app:'Each lift has its own rest time, and the timer starts when you log a set.',source:S.acsm},
    {id:'progression',group:'Getting stronger',name:'Double progression',short:null,
        what:'Add reps first. Once you reach the top of the rep range, add weight and start again at the bottom.',
        example:'Target 8 to 12 at 50 lb: 8, then 10, then 12 reps. Next time use 55 lb for 8.',
        app:'This is the app’s usual method for accessory lifts. A lift’s progression page shows the others.',source:S.acsm},
    {id:'e1rm',group:'Getting stronger',name:'Estimated one-rep max',short:'e1RM',
        what:'The most you could probably lift once, worked out from a set of several reps.',
        example:'185 lb for 8 reps gives about 234 lb: 185 × (1 + 8 ÷ 30).',
        app:'The app uses sets of 10 reps or fewer, because the estimate gets worse with more.',source:S.reynolds},
    {id:'top_set',group:'Getting stronger',name:'Top set and back-off sets',short:null,
        what:'One heavy set first, while you’re fresh, then lighter sets for more practice and volume.',
        example:'Squat 275 lb for 3 reps, then 3 sets of 5 at about 245 lb.',
        app:'Some main lifts use this. The top set sets the pace, and the back-off sets are about 10% lighter.',source:null},
    {id:'block',group:'Planning',name:'Training block',short:null,
        what:'A few weeks in a row with one goal, such as building muscle or getting ready to test a max.',
        example:'5 weeks of higher reps to build muscle, then 4 weeks of heavier, lower reps for strength.',
        app:'Your program is a row of blocks. Plan shows which one you’re in.',source:null},
    {id:'deload',group:'Planning',name:'Deload',short:null,
        what:'A lighter stretch, usually about a week, that lets tiredness fade before you train hard again.',
        example:'The same lifts with fewer sets and more reps left in reserve. Many lifters do one every 4 to 6 weeks.',
        app:'Deload weeks are planned into your program, so fewer sets that week is on purpose.',source:S.bell},
    {id:'superset',group:'Saving time',name:'Superset',short:null,
        what:'Two lifts done back to back, with the rest after both.',
        example:'A set of curls, then a set of pushdowns, then rest.',
        app:'In a review, workouts with supersets took about a third less time for similar work. You can pair lifts in the program editor.',source:S.zhang},
    {id:'drop_set',group:'Saving time',name:'Drop set',short:null,
        what:'A set taken to its end, then a lighter weight and more reps right away.',
        example:'Lateral raises with 20 lb until you can’t, then 12 lb straight after.',
        app:'In a review it built about as much muscle as normal sets, in less time. The app offers it only on lifts that stay stable when you’re tired.',source:S.sodal},
];
export const TERM_IDS=Object.freeze(TERMS.map(t=>t.id));
export function trainingTerms(){
    return {status:'training_terms_ready',title:'Training terms',note:'What the words in the app mean, with an example of each.',
        groups:[...new Set(TERMS.map(t=>t.group))].map(name=>({name,terms:TERMS.filter(t=>t.group===name).map(({group,...t})=>structuredClone(t))}))};
}
export const trainingTerm=id=>structuredClone(TERMS.find(t=>t.id===id)??null);
