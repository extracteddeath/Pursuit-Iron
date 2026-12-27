// A barbell lift the lifter adds to today's workout beyond the day's barbell
// limit is allowed: it's their own work. The add says so in these words, on
// the web and on Android.
export function barbellLimitText({lifts,limit}={}){
    if(!Number.isSafeInteger(lifts)||!Number.isSafeInteger(limit)||lifts<=limit)return null;
    return 'This workout now has '+lifts+' barbell lifts, above your limit of '+limit+'.';
}
// The same, on the lift in the add list before it's added.
export function barbellLimitOptionText({lifts,limit}={}){
    if(!Number.isSafeInteger(lifts)||!Number.isSafeInteger(limit)||lifts<=limit)return null;
    return 'Makes '+lifts+' barbell lifts today, above your limit of '+limit;
}
// The same, for a lift added to a program day.
export function barbellLimitDayText({lifts,limit}={}){
    if(!Number.isSafeInteger(lifts)||!Number.isSafeInteger(limit)||lifts<=limit)return null;
    return 'This day will have '+lifts+' barbell lifts, above your limit of '+limit+'.';
}
