// M3 Expressive foundation for the redesigned frontend. Pure presentation only.
// No storage, DOM, engine imports, history or training decision logic.
export const M3E_VERSION='2026.12';
export const COMPOSE_MATERIAL3='1.5.0';
export const M3E_SCALE=Object.freeze({
  spacing:Object.freeze([0,4,8,12,16,20,24,32,40,48,64]),
  shapes:Object.freeze({none:0,extraSmall:4,small:8,medium:12,large:16,extraLarge:28,hero:32,full:999}),
  touch:Object.freeze({minimum:48,primary:56}),
  type:Object.freeze({
    'display-large':Object.freeze([57,64,400]),'display-medium':Object.freeze([45,52,400]),'display-small':Object.freeze([36,44,400]),
    'headline-large':Object.freeze([32,40,400]),'headline-medium':Object.freeze([28,36,400]),'headline-small':Object.freeze([24,32,400]),
    'title-large':Object.freeze([22,28,400]),'title-medium':Object.freeze([16,24,500]),'title-small':Object.freeze([14,20,500]),
    'body-large':Object.freeze([16,24,400]),'body-medium':Object.freeze([14,20,400]),'body-small':Object.freeze([12,16,400]),
    'label-large':Object.freeze([14,20,500]),'label-medium':Object.freeze([12,16,500]),'label-small':Object.freeze([11,16,500])
  }),
  motion:Object.freeze({fastEffectsMs:100,defaultEffectsMs:180,slowEffectsMs:250,
    standardSpatial:Object.freeze({stiffness:700,dampingRatio:.9}),expressiveSpatial:Object.freeze({stiffness:560,dampingRatio:.84})}),
  windows:Object.freeze({medium:600,expanded:840,large:1200,extraLarge:1600})
});
export function m3eLayout(width,height){
  if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0)throw new RangeError('Positive viewport required');
  const w=M3E_SCALE.windows;
  const size=width<w.medium?'compact':width<w.expanded?'medium':width<w.large?'expanded':width<w.extraLarge?'large':'extra-large';
  const short=height<480;
  return Object.freeze({size,short,navigation:size==='compact'?'bar':'rail',panes:width>=w.expanded&&!short?2:1,
    inset:width<w.medium?16:24,gutter:width<w.medium?16:24});
}
const rgb=hex=>{
  if(typeof hex!=='string'||!/^#[0-9a-f]{6}$/i.test(hex))throw new TypeError('Opaque RGB palette role required');
  return [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
};
const hex=channels=>'#'+channels.map(x=>Math.round(x).toString(16).padStart(2,'0')).join('');
const mix=(a,b,weight)=>hex(rgb(a).map((v,i)=>v*(1-weight)+rgb(b)[i]*weight));
const luminance=color=>rgb(color).map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4)
  .reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
export function m3eContrast(a,b){
  const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);
}
// Reuse the actual saved palette, with explicit AA on-color pairing.
// This is a Pursuit web palette projection, not Google's HCT/dynamic-color algorithm.
function ink(bg,preferred,minimum=4.5){
  if(m3eContrast(bg,preferred)>=minimum)return preferred;
  return m3eContrast(bg,'#000000')>=m3eContrast(bg,'#ffffff')?'#000000':'#ffffff';
}
export function m3eColorRoles(p,base){
  if(!p||!['dark','light'].includes(base))throw new TypeError('Known palette required');
  const dark=base==='dark';
  const canvas=p.bg;
  // Tone ladder follows the selected tint; avoid hardcoded purple/gray surfaces.
  const low=mix(canvas,p.text,dark?.035:.018),normal=mix(canvas,p.text,dark?.065:.038),
    high=mix(canvas,p.text,dark?.095:.06),highest=mix(canvas,p.text,dark?.13:.085),
    lowest=dark?mix(canvas,'#000000',.22):mix(canvas,'#ffffff',.65);
  const primaryContainer=mix(canvas,p.accent,dark?.22:.14);
  const secondary=mix(p.accent,p.text,.30),secondaryContainer=mix(canvas,secondary,dark?.16:.10);
  const tertiary=mix(p.warn,p.text,.12),tertiaryContainer=mix(canvas,tertiary,dark?.20:.12);
  const errorContainer=mix(canvas,p.danger,dark?.22:.13);
  const outline=ink(normal,p.muted,3);
  return Object.freeze({
    primary:p.accent,'on-primary':ink(p.accent,p.accentText),
    'primary-container':primaryContainer,'on-primary-container':ink(primaryContainer,p.text),
    secondary,'on-secondary':ink(secondary,p.accentText),'secondary-container':secondaryContainer,'on-secondary-container':ink(secondaryContainer,p.text),
    tertiary,'on-tertiary':ink(tertiary,p.warnText),'tertiary-container':tertiaryContainer,'on-tertiary-container':ink(tertiaryContainer,p.text),
    error:p.danger,'on-error':ink(p.danger,p.dangerText),'error-container':errorContainer,'on-error-container':ink(errorContainer,p.text),
    warning:p.warn,'on-warning':ink(p.warn,p.warnText),
    surface:canvas,'on-surface':ink(canvas,p.text),'on-surface-variant':ink(normal,p.muted),
    'surface-container-lowest':lowest,'surface-container-low':low,'surface-container':normal,'surface-container-high':high,'surface-container-highest':highest,
    'on-surface-container-lowest':ink(lowest,p.text),'on-surface-container-low':ink(low,p.text),'on-surface-container':ink(normal,p.text),
    'on-surface-container-high':ink(high,p.text),'on-surface-container-highest':ink(highest,p.text),
    outline,'outline-variant':mix(normal,outline,.32),'focus-ring':ink(normal,p.accentInk,3),
    'inverse-surface':p.text,'inverse-on-surface':ink(p.text,canvas),
    scrim:'#000000'
  });
}
export function m3eLayoutTokens(){
  const s=M3E_SCALE,t={};
  for(const n of s.spacing)t['space-'+n]=n+'px';
  for(const [k,v] of Object.entries(s.shapes))t['shape-'+k]=v+'px';
  for(const [k,v] of Object.entries(s.type)){
    t['type-'+k+'-size']=v[0]/16+'rem';t['type-'+k+'-line']=v[1]/16+'rem';t['type-'+k+'-weight']=String(v[2]);
  }
  t['touch-min']=s.touch.minimum+'px';t['touch-primary']=s.touch.primary+'px';
  t['effects-fast']=s.motion.fastEffectsMs+'ms';t['effects-default']=s.motion.defaultEffectsMs+'ms';t['effects-slow']=s.motion.slowEffectsMs+'ms';
  return Object.freeze(t);
}
