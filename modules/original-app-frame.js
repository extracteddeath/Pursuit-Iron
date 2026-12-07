// Exact original App.js frame and StyleTag source, with an injected palette and search command.
import {jsx as _jsx,jsxs as _jsxs} from 'react/jsx-runtime';
import {useLayoutEffect,useRef} from 'react';
import {RootSearchContext} from './ui-primitives.js';
import {THEMES} from './presentation-theme.js';

export function OriginalStyleTag({ theme, palette: C }) {
    return (_jsx("style", { children: `
      *{box-sizing:border-box; -webkit-tap-highlight-color:transparent;}
      /* KEYBOARD FOCUS. Every control here is a restyled <button> with border:none, several inputs
         set outline:none, and the tap-highlight above is off — so a keyboard, switch-access or
         external-keyboard user had no way to see where they were. That became worse once sheets
         started MOVING focus on open: focus was being sent somewhere invisible.
         :focus-visible (not :focus) so a thumb tap never draws a ring — the browser only matches it
         for keyboard-ish input, which is the whole reason it exists. The offset ring plus a
         contrasting outer shadow keeps it visible over both a light card and a dark one, and the
         !important is aimed squarely at the inline outline:none declarations it has to beat. */
      .wpb :focus-visible:not(:where(.wpb-ui-search-input)){outline:2px solid var(--wpb-focus,#8BD450) !important; outline-offset:2px; border-radius:inherit; box-shadow:0 0 0 4px var(--wpb-focus-bg,transparent);}
      .wpb :focus:not(:focus-visible){outline:none;}
      /* A sheet takes focus on its panel so the screen reader lands inside it — but the panel is the
         whole card, and ringing the entire card reads as an error state. It's a focus target, not a
         control the user chose. */
      .wpb [data-wpb-dialog] > :focus-visible{outline:none !important; box-shadow:none;}
      /* TOUCH TARGETS. 58 of the app's buttons are drawn smaller than 44px, most of them deliberately —
         a dense set row only works if the +/- steppers are small. The fix is to grow the HIT AREA, not
         the button: a centred pseudo-element that reaches at least 44px in both axes while the visual
         size is untouched. Two consequences worth knowing: the button needs position:relative for the
         pseudo-element to anchor (set here, not at 58 call sites), and where two small controls sit
         side by side their expanded areas meet at the midpoint of the gap rather than overlapping,
         because each grows by the same amount from its own centre. min-width/min-height rather than a
         fixed size so a wide-but-short control only gains height. */
      .wpb .hit{position:relative;}
      .wpb .hit::after{content:"";position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);min-width:48px;min-height:48px;width:100%;height:100%;}
      .wpb .wpb-set-stepper{position:relative!important;min-width:28px!important;min-height:38px!important;width:28px!important;height:38px!important;}
      /* Expand vertically only: a 44px-wide invisible hit box on a 28px stepper
         overlaps the adjacent numeric field and turns intended keyboard taps into steps. */
      .wpb .wpb-set-stepper::after{content:"";position:absolute;left:0;top:50%;transform:translateY(-50%);width:100%;height:44px;}
      /* Keep the compact check and steppers inside their own horizontal tracks.
         The check's tap area grows vertically, never over the reps + button. */
      .wpb-set-controls .wpb-set-stepper{min-width:30px!important;width:30px!important;}
      .wpb-set-complete{position:relative;min-width:30px;min-height:34px;}
      .wpb-set-complete::after{content:"";position:absolute;left:0;top:50%;transform:translateY(-50%);width:100%;height:44px;}
      html{-webkit-text-size-adjust:100%;}
      .wpb{color-scheme:${THEMES[theme]?.base === "light" ? "light" : "dark"};}
      .wpb,.wpb *{font-family:-apple-system,BlinkMacSystemFont,system-ui,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;}
      /* Numbers are the product. Tabular figures give every digit the same advance width, so a
         timer counting 1:59 -> 2:00, a load going 95 -> 100 and a rep count 8 -> 10 stop shifting
         the layout as they change, and columns of sets line up without a monospace face. Costs no
         bytes and needs no webfont, which matters for a precached offline shell. */
      .wpb{font-variant-numeric:tabular-nums;font-feature-settings:"tnum" 1;}
      .wpb{-webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale;text-rendering:optimizeLegibility;}
      button,input,textarea,select{font-family:inherit;}
      button{cursor:pointer;}
      /* ── MOTION: EXTENDING THE PRESS SYSTEM THAT ALREADY EXISTS ────────────────────────────────
         ⚠ I GOT THIS WRONG FIRST AND THE CORRECTION IS THE USEFUL PART. I counted three ':active'
         rules against 447 buttons and read it as "nothing acknowledges a finger". Three RULES is not
         three ELEMENTS: '.pressable' covers 459 call sites and '.opt' covers the option controls, and
         both already do the right thing — scale on press, with a FAST press duration and a SLOWER
         release, which is the asymmetry that makes a control feel physical rather than animated.
         Scope is not coverage, and my first version of this block would have bolted a second,
         competing press system on top of a correct one at a different scale.
         WHAT WAS ACTUALLY MISSING, measured properly: 275 of 447 buttons carry neither class, so they
         were the ones that snapped. They are given the SAME treatment as '.pressable', not a new one,
         and ':not()' keeps the covered ones on their existing owner so nothing is applied twice.
         The tokens below exist so the three durations already in use (.06 / .15 / .22) have names
         instead of being retyped. M122 also gives sheets, stacked navigation and transient notices one
         shared motion vocabulary: decelerating/spring entry, accelerating exit, and reduced-motion. */
      .wpb{--m-press:55ms;--m-fast:140ms;--m-base:240ms;--m-slow:360ms;
           --m-view-tab:180ms;--m-view-stack:320ms;--m-sheet-in:380ms;--m-sheet-out:240ms;
           --e-out:cubic-bezier(.22,.61,.36,1);--e-spring:cubic-bezier(.16,1,.3,1);
           --e-in:cubic-bezier(.4,0,1,1);}
      .wpb button:not(.pressable):not(.opt){
        transition:transform var(--m-base) var(--e-out),opacity var(--m-fast) var(--e-out),
                   background var(--m-fast) var(--e-out),border-color var(--m-fast) var(--e-out);}
      /* Same scale as .pressable so the app has ONE press feel, and the same fast-in / slow-out
         asymmetry: the press must land under the finger, the release may take its time. */
      .wpb button:not(.pressable):not(.opt):active{
        transform:scale(.985);transition-duration:var(--m-press),var(--m-fast),var(--m-fast),var(--m-fast);}
      /* A disabled control must not pretend to respond — feedback on a dead button is a lie the
         finger notices immediately, and neither existing class guards against it. */
      .wpb button:disabled:not(:where(.wpb-switcher-row)),.wpb button[aria-disabled="true"]{transform:none;}
      .wpb input,.wpb select,.wpb textarea{
        transition:border-color var(--m-fast) var(--e-out),background var(--m-fast) var(--e-out);}
      /* prefers-reduced-motion is handled globally in app.css, which collapses every transition to
         .001ms. That is right here rather than dropping the press state: the feedback still happens,
         it just happens instantly. */
      /* .mono was 'Space Mono', which is not loaded and never was — 207 elements were falling
         through to whatever monospace the device happened to have (Courier on iOS, Consolas on
         Windows, DejaVu on Android), so the app's most data-dense surfaces rendered in a different
         typeface on every platform. A numeric readout does not need a monospaced TYPEFACE, it needs
         monospaced FIGURES. Same UI face, aligned digits, slightly tightened so columns read as
         columns. The class name is kept because 207 call sites use it and the intent was right. */
      .mono{font-variant-numeric:tabular-nums;font-feature-settings:"tnum" 1;letter-spacing:-0.01em;}
      .wpb-scroll{-webkit-overflow-scrolling:touch;overscroll-behavior-y:contain;}
      /* horizontal strips (the library's metric tabs): momentum scroll, no visible bar, and
         overscroll contained so swiping the strip can't drag the page behind it. */
      .wpb-xscroll{-webkit-overflow-scrolling:touch;overscroll-behavior-x:contain;touch-action:pan-x pan-y;scrollbar-width:none;}
      .wpb-xscroll::-webkit-scrollbar{display:none;}
      /* Horizontal carousels: do NOT enable -webkit-overflow-scrolling:touch — on iOS that flag
         makes the element a momentum scroll container in BOTH axes, so it swallows vertical drags
         (the "stuck scrolling past the carousel" bug) even with overflow-y:hidden + touch-action.
         Forcing it to auto lets a vertical swipe chain straight through to the page. */
      /* Horizontal carousels & wide tables. touch-action:pan-y guarantees a vertical drag always
         scrolls the page (never trapped). touch-action:pan-x pan-y permits BOTH axes natively: a
         horizontal-dominant drag scrolls the row with real flick momentum, while a vertical-dominant
         drag is propagated to the page (pan-x alone would block vertical entirely — the "can't scroll
         past it" trap; pan-y alone kills horizontal momentum). -webkit-overflow-scrolling:touch keeps
         iOS inertia. */
      .wpb-hscroll{-webkit-overflow-scrolling:touch;overflow-x:auto;overflow-y:hidden;touch-action:pan-x pan-y;overscroll-behavior-x:contain;}
      .wpb-hscroll::-webkit-scrollbar{height:8px;}
      .wpb-hscroll::-webkit-scrollbar-thumb{background:${C.border};border-radius:8px;}
      .wpb-hscroll::-webkit-scrollbar-track{background:transparent;}
      .wpb-scroll::-webkit-scrollbar{width:8px;height:8px;}
      .wpb-scroll::-webkit-scrollbar-thumb{background:${C.border};border-radius:8px;}
      .wpb-scroll::-webkit-scrollbar-track{background:transparent;}
      .wpb-hscroll::-webkit-scrollbar{display:none;height:0;}
      .wpb-hscroll{scrollbar-width:none;-ms-overflow-style:none;}
      .wpb ::selection{background:${C.accent}40;}
      /* M78 INTERACTION QUALITY. Large history/replacement/cycle lists can contain hundreds of
         cards. content-visibility lets the browser skip layout/paint for cards that are far off
         screen while keeping native scrolling and accessibility semantics. The intrinsic size is a
         hint only; cards take their real size when they approach the viewport. */
      .wpb-render-auto{content-visibility:auto;contain-intrinsic-size:auto 132px;}
      /* Numeric workout fields are edited repeatedly with one thumb. A visible focus treatment and
         stable caret color make the "I'm editing this value" state obvious without changing the
         underlying prescription or keyboard behavior. */
      .wpb-num-input{caret-color:${C.accent};border-radius:8px;}
      .wpb-num-input:focus{background:${C.accentDim} !important;box-shadow:inset 0 0 0 1px ${C.accent}55;}
      @media(max-width:380px){
        .wpb-rest-top{flex-wrap:wrap;}
        .wpb-rest-actions{width:100%;justify-content:space-between;}
      }
      .wpb-step-button{position:relative;min-width:0!important;min-height:0!important;}
      .wpb-step-button::after{content:"";position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:44px;height:44px;}
      /* Cycle timelines use the same segmented visual on the list and detail screen. */
      @keyframes fadeUp{from{opacity:0;transform:translate3d(0,7px,0);}to{opacity:1;transform:translate3d(0,0,0);}}
      @keyframes fadeIn{from{opacity:0;}to{opacity:1;}}
      @keyframes sheetUp{from{transform:translate3d(0,100%,0);}to{transform:translate3d(0,0,0);}}
      /* THE GRAB BAR ON EVERY SHEET. Drawn in CSS off the attribute sheetDragRef sets, rather than
         as a component added to twenty-six call sites: the gesture and its affordance then arrive
         together by construction, and a sheet added later gets both the moment it is made draggable.
         position:sticky keeps it at the top of a sheet whose contents scroll, because a handle

         that scrolls away stops advertising the gesture exactly when a thumb goes looking for it. */
      [data-sheet-drag]{position:relative;}
      [data-sheet-drag]::before{content:"";position:sticky;top:0;z-index:2;display:block;width:38px;height:4px;margin:0 auto 8px;border-radius:99px;background:${C.border};}
      /* Exit animations. A sheet that vanishes on the frame you tap "close" is the single loudest tell
         that a UI isn't native — the eye never sees where it went, so the change reads as a glitch
         rather than a movement. React unmounts on the closing state change, so <Exit> holds the tree
         one beat longer and tags it .wpb-closing; these rules take it back out the way it came in.
         Asymmetric on purpose: exits are quicker than entrances (nobody wants to wait to leave) and
         run on an accelerating curve — an entrance decelerates INTO place, an exit accelerates AWAY.
         The !important is load-bearing: the panels carry their entrance in an inline style attribute,
         and only an important stylesheet declaration outranks that. */
      @keyframes fadeOut{to{opacity:0;}}
      @keyframes sheetDown{to{opacity:0;transform:translate3d(0,28px,0) scale(.997);}}
      @keyframes popOut{to{opacity:0;transform:scale(.96);}}
      /* Exit's wrapper must not exist as far as layout is concerned. It is rendered the whole time an
         overlay is alive, and some overlays sit inside gapped flex containers — a zero-height div is
         still a flex ITEM, so it would silently add a gap the moment a sheet opened. display:contents
         makes it generate no box at all: free by construction, rather than by auditing 35 parents.
         pointer-events therefore cannot live on the wrapper (no box, so the property does nothing) and
         goes on the backdrop, which is a real box. */
      .wpb-portal{display:contents;}
      .wpb-closing .wpb-backdrop{pointer-events:none;animation:fadeOut .19s ease-in forwards !important;}
      /* The panel is the backdrop's only element child, so it needs no marker of its own: default it
         to sliding back down the way a bottom sheet came up. Centred dialogs are the exception and are
         already marked (.wpb-pop, or .wpb-dialog for the ones that had no entrance class) — they
         shrink out in place, because a dialog that never rose from the bottom shouldn't exit through
         it. Equal specificity, so the dialog rule wins by coming second. */
      .wpb-closing .wpb-backdrop>*{animation:sheetDown .22s cubic-bezier(.4,0,1,1) forwards !important;}
      .wpb-closing .wpb-pop,.wpb-closing .wpb-dialog{animation:popOut .16s ease-in forwards !important;}
      @media (prefers-reduced-motion: reduce){.wpb-closing .wpb-backdrop,.wpb-closing .wpb-backdrop>*{animation-duration:.01ms !important;}}
      @keyframes wpbPulse{0%{transform:scale(.7);opacity:1;}70%{transform:scale(1.5);opacity:.15;}100%{transform:scale(.7);opacity:1;}}
      .wpb-pulse{animation:wpbPulse 1.6s ease-in-out infinite;}
      /* Expand/collapse for revealed panels. The old version animated max-height 0→1400px, which is
         wrong twice over: the browser eases MAX-HEIGHT, not height, so a 300px panel finished its
         visible growth in the first ~20% of the duration (a snap) while anything taller than 1400px
         got clipped mid-flight. Grid fr rows animate the row's true content height with the true
         curve at any size. The wrapper is a single-cell grid, so each call site keeps exactly one
         child; the child clips (that's what hides the content while the row is closed) and needs
         min-height:0 or its intrinsic size would refuse to shrink below content. */
      @keyframes expandIn{from{grid-template-rows:0fr;opacity:0;transform:translateY(-4px);}}
      .wpb-expand{display:grid;grid-template-rows:1fr;animation:expandIn .3s cubic-bezier(.2,.7,.3,1) backwards;}
      .wpb-expand>*{min-height:0;overflow:hidden;}
      /* Collapsing the header animates the height of a box that everything else sits below, so the
         browser re-lays-out the whole scroller on every frame of the transition. Containment tells it a
         day card's internals cannot be affected by anything outside it, so the reflow stops at the card
         boundary instead of walking every exercise row. Layout+style only, not paint: these cast shadows. */
      [data-daycard]{contain:layout style;}
      /* Give the scroller its own compositing layer so the collapse repaints don't drag the list. */
      .wpb-scroll{will-change:scroll-position;}
      @keyframes popIn{0%{opacity:0;transform:scale(.92);}100%{opacity:1;transform:scale(1);}}
      .wpb-pop{animation:popIn .2s cubic-bezier(.2,.7,.3,1) backwards;}
      .wpb-chev{transition:transform .26s cubic-bezier(.2,.7,.3,1);}
      @keyframes spin{to{transform:rotate(360deg);}}
      .wpb-spin{animation:spin .8s linear infinite;}
      @keyframes arrUp{0%{opacity:.15;transform:translateY(5px);}50%{opacity:1;transform:translateY(-5px);}100%{opacity:.15;transform:translateY(5px);}}
      @keyframes arrDown{0%{opacity:.15;transform:translateY(-5px);}50%{opacity:1;transform:translateY(5px);}100%{opacity:.15;transform:translateY(-5px);}}
      .exarr-up{animation:arrUp 1.5s ease-in-out infinite;}
      .exarr-down{animation:arrDown 1.5s ease-in-out infinite;}
      @keyframes repUp{0%{opacity:.25;transform:translateY(9px);}45%,55%{opacity:1;transform:translateY(-9px);}100%{opacity:.25;transform:translateY(9px);}}
      @keyframes repDown{0%{opacity:.25;transform:translateY(-9px);}45%,55%{opacity:1;transform:translateY(9px);}100%{opacity:.25;transform:translateY(-9px);}}
      .exrep-up{animation:repUp 1.9s ease-in-out infinite;}
      .exrep-down{animation:repDown 1.9s ease-in-out infinite;}
      @keyframes repCycle{0%,100%{opacity:0;}8%,42%{opacity:1;}50%,92%{opacity:0;}}
      @keyframes repCycleAlt{0%,42%{opacity:0;}50%,92%{opacity:1;}100%{opacity:0;}}
      .exframe-a{animation:repCycle 2.2s ease-in-out infinite;}
      .exframe-b{animation:repCycleAlt 2.2s ease-in-out infinite;}
      @keyframes exGlow{0%,100%{opacity:.10;}50%{opacity:.2;}}
      .exglow{animation:exGlow 2.2s ease-in-out infinite;}
      @keyframes slideL{from{opacity:0;transform:translateX(26px);}to{opacity:1;transform:translateX(0);}}
      @keyframes slideR{from{opacity:0;transform:translateX(-26px);}to{opacity:1;transform:translateX(0);}}
      .fadeUp{animation:fadeUp .35s cubic-bezier(.2,.7,.3,1) backwards;}
      @keyframes viewIn{from{opacity:0;transform:translateY(7px);}to{opacity:1;transform:translateY(0);}}
      .viewIn{animation:viewIn .24s cubic-bezier(.2,.7,.3,1) backwards;}
      .wpb-slideL{animation:slideL .26s cubic-bezier(.2,.7,.3,1) backwards;}
      .wpb-slideR{animation:slideR .26s cubic-bezier(.2,.7,.3,1) backwards;}
      /* Press feedback, asymmetric on purpose: press-in is near-instant (the finger is already
         down — lag here is what makes a UI feel web), release springs back over a longer decel
         curve. :active carries the fast duration; the base rule owns the slow release. */
      .opt{transition:border-color .15s ease, background .15s ease, transform .22s cubic-bezier(.2,.7,.3,1);}
      .opt:active{transform:scale(.985);transition-duration:.15s,.15s,.06s;}
      .pressable{transition:transform .22s cubic-bezier(.2,.7,.3,1), opacity .15s ease, background .15s ease, border-color .15s;}
      .pressable:active{transform:scale(.96);transition-duration:.06s,.15s,.15s,.15s;}
      /* Hover states only where a hover-capable pointer exists — on touch, :hover sticks to the last
         tapped element until something else is tapped, which reads as a broken highlight. */
      @media (hover:hover){.opt:hover{background:${C.cardHi};}}
      /* Progress fills. Animating width re-lays-out and repaints the bar every frame; sliding a
         full-width pill sideways inside an overflow:hidden track is compositor-only AND keeps the
         rounded end caps undistorted (scaleX would squash them). Drive with
         transform:translateX(-(1-p)*100%). */
      .wpb-bar{width:100%;height:100%;border-radius:99px;transition:transform .3s cubic-bezier(.2,.7,.3,1);will-change:transform;}
      @media (prefers-reduced-motion: reduce){*{animation-duration:.01ms !important;animation-iteration-count:1 !important;transition-duration:0ms !important;}}
      input,textarea{outline:none;}
      /* native-feel: no pull-to-refresh / overscroll bounce; controls don't show the long-press
         callout, aren't text-selectable, and skip the double-tap-zoom delay (content stays selectable) */
      html,body{overscroll-behavior:none;}
      html,body,#root{height:100%;}
      button,.pressable,[role="button"],.opt{-webkit-touch-callout:none;-webkit-user-select:none;user-select:none;touch-action:manipulation;}

      /* M77 PREMIUM UX FOUNDATION. The app historically solved spacing/radius/shadow decisions at
         individual call sites, which made good screens possible but made the PRODUCT feel uneven.
         These are composition tokens rather than a restyle of the engine surfaces: they standardize
         hierarchy while leaving every training calculation and interaction owner untouched. */
      .wpb{
        --u1:4px;--u2:8px;--u3:12px;--u4:16px;--u5:20px;--u6:24px;--u8:32px;
        --r-sm:10px;--r-md:14px;--r-lg:18px;--r-xl:24px;
        --shadow-1:0 1px 2px rgba(0,0,0,.08),0 8px 24px rgba(0,0,0,.08);
        --shadow-2:0 2px 4px rgba(0,0,0,.10),0 16px 40px rgba(0,0,0,.14);
        --content-max:760px;
      }
      .wpb-page-shell{display:flex;flex-direction:column;height:100%;min-height:0;background:${C.bg};color:${C.text};}
      .wpb-page-header{flex-shrink:0;background:color-mix(in srgb,${C.bg} 92%,transparent);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);}
      .wpb-page-scroll{width:100%;max-width:var(--content-max);margin:0 auto;box-sizing:border-box;}
      .wpb-surface{background:${C.card};border:1px solid ${C.borderSoft};border-radius:var(--r-lg);box-shadow:var(--shadow-1);}
      .wpb-hero{background:${C.card};border:1px solid color-mix(in srgb,${C.accent} 24%,${C.borderSoft});border-radius:var(--r-xl)!important;box-shadow:var(--shadow-2);}
      .wpb-primary-action{min-height:50px!important;letter-spacing:-.1px;box-shadow:0 8px 22px color-mix(in srgb,${C.accent} 16%,transparent);}
      .wpb-primary-action:not(:where(.wpb-gym-done)){font-size:16px!important;font-weight:800!important;}
      .wpb-primary-action:not(:where(.wpb-gym-done)){border-radius:var(--r-md)!important;}
      .wpb-action-grid{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px!important;}
      .wpb-action-tile{min-height:68px;border-radius:var(--r-lg)!important;box-shadow:0 1px 0 rgba(255,255,255,.025);}
      .wpb-metric{border:1px solid ${C.borderSoft};border-radius:var(--r-md)!important;background:${C.card};}
      .wpb-empty-state{padding:34px 20px!important;margin:14px 0;border:1px dashed ${C.border};border-radius:var(--r-xl);background:color-mix(in srgb,${C.card} 62%,transparent);}
      .wpb-carousel-card{border-radius:var(--r-lg)!important;border-color:${C.borderSoft}!important;box-shadow:var(--shadow-1);}
      .wpb-day-card{border:1px solid ${C.borderSoft};border-radius:var(--r-lg)!important;box-shadow:0 1px 0 rgba(255,255,255,.02);}
      .wpb-workout-header{background:color-mix(in srgb,${C.bg} 94%,transparent);backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);}
      .wpb-workout-scroll{width:100%;max-width:680px;margin:0 auto;}
      .wpb-ex-nav{scroll-snap-type:x proximity;}
      .wpb-ex-nav>button{scroll-snap-align:center;}

      .wpb-advanced{margin-top:8px;border-top:1px solid ${C.borderSoft};}
      .wpb-advanced>summary{list-style:none;display:flex;align-items:center;gap:10px;min-height:50px;padding:0 14px;cursor:pointer;color:${C.text};font-size:14px;font-weight:750;}
      .wpb-advanced>summary::-webkit-details-marker{display:none;}
      .wpb-advanced>summary::before{content:'›';font-size:22px;color:${C.muted};transform:rotate(0deg);transition:transform var(--m-fast) var(--e-out);}
      .wpb-advanced[open]>summary::before{transform:rotate(90deg);}
      .wpb-advanced>summary span:last-child{margin-left:auto;color:${C.faint};font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.5px;}
      .wpb-advanced-body{border-top:1px solid ${C.borderSoft};background:color-mix(in srgb,${C.bg2} 40%,transparent);}
      .wpb-premium-tabs{display:grid!important;grid-auto-flow:column;grid-auto-columns:minmax(max-content,1fr);gap:2px!important;}
      .wpb-premium-tabs>button{border-bottom:none!important;border-radius:11px!important;min-height:40px;}
      .wpb-recovery-card{width:min(100%,460px);padding:22px!important;}
      .wpb-kicker{font-size:11px;font-weight:800;letter-spacing:.7px;text-transform:uppercase;color:${C.accentInk};}
      .wpb-title{font-size:clamp(24px,6vw,30px);font-weight:760;letter-spacing:-.75px;line-height:1.08;}
      .wpb-subtle{color:${C.muted};line-height:1.5;}
      .wpb-a11y-status{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0;}
      @media (hover:hover) and (pointer:fine){
        .wpb-surface:hover,.wpb-carousel-card:hover{border-color:color-mix(in srgb,${C.accent} 22%,${C.border});}
        .wpb-action-tile:hover{transform:translateY(-1px);}
      }
      @media (max-width:360px){.wpb-action-grid{grid-template-columns:1fr!important}.wpb-primary-action{min-height:48px!important}.wpb-title{font-size:24px}}
      @media (min-width:700px){.wpb-page-scroll{padding-left:22px!important;padding-right:22px!important}.wpb-home .wpb-hero{padding:20px!important}}
      @media (prefers-contrast:more){.wpb-surface,
.wpb-day-card,
.wpb-hero{border-color:${C.border}!important}.wpb :focus-visible{outline-width:3px!important}}

      /* M79 VISUAL SYSTEM — restrained surfaces, semantic controls, and one accent role.
         The old UI used the accent simultaneously as button fill, text, border, status badge, card
         glow and decorative gradient. That made individual components look designed but the whole
         screen read like a collection of unrelated widgets. M79 gives the accent one primary job:
         active/primary action. Neutral surfaces carry structure; status uses small labels rather than
         oversized pills; shadows are reserved for overlays. */
      .wpb{
        --r-sm:8px;--r-md:10px;--r-lg:14px;--r-xl:16px;
        --shadow-1:0 1px 2px rgba(0,0,0,.08);
        --shadow-2:0 8px 26px rgba(0,0,0,.14);
        --control-h:44px;
      }
      .wpb button{color:inherit;}
      .wpb button:disabled{opacity:.48;cursor:default;}
      .wpb-page-header{background:${C.bg};backdrop-filter:none;-webkit-backdrop-filter:none;}
      .wpb-surface,
.wpb-carousel-card{box-shadow:none!important;border-color:${C.borderSoft}!important;}
      .wpb-hero{background:${C.card}!important;border:1px solid ${C.border}!important;box-shadow:none!important;border-radius:var(--r-xl)!important;}
      .wpb-primary-action{
        min-height:48px!important;background:${C.accent}!important;
        color:${C.accentText}!important;border:1px solid color-mix(in srgb,${C.accent} 82%,${C.border})!important;
        box-shadow:none!important;letter-spacing:0!important;}
      .wpb-primary-action:not(:where(.wpb-gym-done)){font-size:16px!important;font-weight:700!important;}
      .wpb-primary-action:not(:where(.wpb-gym-done)){border-radius:var(--r-md)!important;}
      .wpb-primary-action:disabled{background:${C.cardHi}!important;color:${C.faint}!important;border-color:${C.borderSoft}!important;box-shadow:none!important;}
      .wpb-secondary-action{min-height:48px;border-radius:var(--r-md)!important;background:${C.cardHi}!important;color:${C.text}!important;border:1px solid ${C.border}!important;box-shadow:none!important;font-weight:650!important;}
      .wpb-ghost-action{min-height:48px;border-radius:var(--r-md)!important;background:transparent!important;color:${C.accentInk}!important;border:1px solid transparent!important;font-weight:650!important;}
      .wpb-danger-action{min-height:48px;border-radius:var(--r-md)!important;background:${C.dangerDim}!important;color:${C.danger}!important;border:1px solid color-mix(in srgb,${C.danger} 34%,${C.border})!important;font-weight:650!important;}
      .wpb-icon-control{width:40px;height:40px;border-radius:10px!important;background:${C.bg2}!important;color:${C.muted}!important;border:1px solid ${C.borderSoft}!important;box-shadow:none!important;}
      .wpb-icon-control[data-active="true"]{background:${C.accentDim}!important;color:${C.accentInk}!important;border-color:color-mix(in srgb,${C.accent} 42%,${C.border})!important;}
      .wpb-phase-label{font-size:12px;font-weight:600;color:${C.muted};white-space:nowrap;}
      .wpb-phase-label::before{content:'';display:inline-block;width:5px;height:5px;margin:0 5px 1px 0;border-radius:50%;background:${C.accent};vertical-align:middle;}
      .wpb-schedule-day{position:relative;transition:background .15s ease,border-color .15s ease;}
      .wpb-schedule-day[data-today="true"]{border-color:color-mix(in srgb,${C.accent} 52%,${C.border})!important;}
      .wpb-schedule-day[data-today="true"]::after{content:'';position:absolute;left:50%;bottom:2px;width:4px;height:4px;border-radius:50%;background:${C.accent};transform:translateX(-50%);}
      .wpb-schedule-day[data-today="true"][data-training="true"]{background:${C.accentDim}!important;}
      .wpb-day-card{background:${C.card}!important;border:1px solid ${C.borderSoft}!important;border-radius:14px!important;box-shadow:none!important;}
      .wpb-day-card[data-next="true"]{border-color:color-mix(in srgb,${C.accent} 58%,${C.border})!important;}
      .wpb-day-toggle{min-height:72px;}
      .wpb-day-index{width:30px!important;height:30px!important;border-radius:9px!important;background:${C.bg2}!important;}
      .wpb-day-title{font-size:16px!important;font-weight:700!important;letter-spacing:-.2px;line-height:1.2;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;}
      .wpb-day-meta{margin-top:4px;font-size:12px!important;color:${C.muted}!important;gap:5px!important;}
      .wpb-day-start{width:40px!important;height:40px!important;border-radius:10px!important;box-shadow:none!important;}
      .wpb-kicker{font-size:11px;font-weight:700;letter-spacing:.35px;text-transform:none;color:${C.muted};}
      .wpb-title{font-weight:720;letter-spacing:-.65px;}
      .wpb-metric{box-shadow:none!important;background:transparent!important;border-color:${C.borderSoft}!important;}
      .wpb-action-tile{box-shadow:none!important;border:1px solid ${C.borderSoft}!important;background:${C.card}!important;}
      .wpb-premium-tabs{background:${C.bg2};border:1px solid ${C.borderSoft};border-radius:12px;padding:3px;}
      .wpb-premium-tabs>button[aria-selected="true"]{background:${C.cardHi}!important;box-shadow:none!important;color:${C.text}!important;}
      .wpb input:not(:where(.wpb-switcher-search,.wpb-history-editor-input,.wpb-library-search-input,.wpb-ui-search-input)),.wpb select,.wpb textarea{border-radius:10px!important;}
      .wpb input:focus:not(:where(.wpb-ui-search-input)),.wpb select:focus,.wpb textarea:focus{border-color:${C.accent}!important;box-shadow:0 0 0 3px ${C.accentDim};}

      /* M84 UI/UX PASS — clearer hierarchy, safer touch targets, and tighter Program density. */
      .wpb .pressable{transition:background-color .14s ease,border-color .14s ease,color .14s ease,opacity .14s ease,transform .08s ease;}
      .wpb .pressable:active:not(:disabled){transform:scale(.985);}
      .wpb .pressable:focus-visible{outline:2px solid ${C.accent}!important;outline-offset:2px;}
      .wpb .hit{min-width:44px;min-height:44px;}
      .wpb-program-header{padding-left:16px!important;padding-right:16px!important;}
      .wpb-program-name{min-width:0;max-width:100%;border-radius:8px!important;}
      .wpb-program-name>span{min-width:0;}
      .wpb-day-card{contain:paint;}
      .wpb-day-toggle{min-height:68px!important;}
      .wpb-day-meta{line-height:1.25;}
      .wpb-day-exercise-preview{font-size:12px!important;line-height:1.35;color:${C.faint}!important;margin-top:3px!important;}
      .wpb-consistency-card{box-shadow:none;}
      .wpb-finish-share-row>button{min-height:44px;}
      @media (max-width:350px){
        .wpb-finish-share-row{grid-template-columns:1fr!important;}
        .wpb-phase-label{display:none;}
      }
      @media (hover:hover) and (pointer:fine){
        .wpb-surface:hover,.wpb-carousel-card:hover{border-color:${C.border}!important;}
        .wpb-action-tile:hover{transform:none;background:${C.cardHi}!important;}
      }
      .wpb-home .wpb-page-scroll{padding-left:16px!important;padding-right:16px!important;}
      .wpb-home-hero{padding:16px!important;margin-bottom:16px!important;}
      .wpb-home-hero>button:first-child{border-radius:10px!important;}
      .wpb-home .wpb-action-grid{gap:8px!important;}
      .wpb-home .wpb-action-tile{min-height:62px!important;border-radius:12px!important;}
      .wpb-home .wpb-metric{padding-top:10px!important;padding-bottom:10px!important;}

      .wpb-wizard .opt{border-radius:12px!important;border-color:${C.borderSoft}!important;background:${C.card}!important;}
      .wpb-wizard .opt[aria-pressed="true"],.wpb-wizard .opt[data-selected="true"]{border-color:color-mix(in srgb,${C.accent} 52%,${C.border})!important;background:${C.accentDim}!important;}

      /* M93 NON-WORKOUT PRODUCT POLISH — calmer hierarchy and one coherent surface language.
         The workout screen is intentionally excluded from this block. */
      .wpb-page-shell:not(.wpb-workout)>.wpb-page-header{
        border-bottom:1px solid ${C.borderSoft}!important;
      }
      .wpb-home .wpb-page-scroll,.wpb-program .wpb-page-scroll,.wpb-progress .wpb-page-scroll,
      .wpb-settings .wpb-page-scroll,.wpb-cycles .wpb-page-scroll,.wpb-cycle-detail .wpb-page-scroll{
        width:100%;max-width:720px;margin-left:auto!important;margin-right:auto!important;
      }

      .wpb-home-hero{border-color:${C.borderSoft}!important;border-radius:14px!important;}
      .wpb-home .wpb-action-grid{gap:7px!important;margin-bottom:16px!important;}
      .wpb-home .wpb-action-tile{min-height:58px!important;padding:11px 12px!important;border-radius:11px!important;}
      .wpb-home .wpb-action-tile>div:first-child{width:31px!important;height:31px!important;border-radius:9px!important;}
      .wpb-home .wpb-metric{border:0!important;border-radius:0!important;padding:9px 6px!important;}
      .wpb-home .wpb-carousel-card{width:198px!important;padding:13px!important;border-radius:12px!important;}

      .wpb-program .wpb-day-card{border-radius:12px!important;}
      .wpb-program .wpb-day-toggle{min-height:64px!important;}
      .wpb-program .wpb-day-index{width:28px!important;height:28px!important;border-radius:8px!important;}
      .wpb-program .wpb-day-title{font-size:16px!important;}
      .wpb-program .wpb-day-exercise-preview{font-size:12px!important;}
      .wpb-progress .wpb-premium-tabs{border-radius:10px!important;}
      .wpb-progress .wpb-premium-tabs>button{font-size:14px!important;}


      .wpb-settings-chip{min-height:36px!important;padding:6px 10px!important;border-radius:9px!important;font-size:12px!important;background:transparent!important;}




      .wpb-empty-state{border-style:solid!important;background:transparent!important;border-radius:12px!important;}

      @media (max-width:420px){
        .wpb-home .wpb-carousel-card{width:186px!important;}

      }

      /* M94 SCREEN-BY-SCREEN POLISH — reduce explanatory chrome outside the frozen workout. */
      .wpb-page-shell:not(.wpb-workout) .wpb-empty-state{margin-top:18px!important;padding:18px 14px!important;border:1px solid ${C.borderSoft}!important;border-radius:12px!important;background:transparent!important;}
      .wpb-page-shell:not(.wpb-workout) .wpb-empty-state svg{width:30px!important;height:30px!important;opacity:.72;}
      .wpb-page-shell:not(.wpb-workout) .wpb-dialog,.wpb-page-shell:not(.wpb-workout) .wpb-pop{border-radius:14px!important;padding:17px!important;box-shadow:0 18px 50px rgba(0,0,0,.28)!important;}
      .wpb-home .wpb-home-hero{margin-bottom:12px!important;}
      .wpb-home .wpb-carousel-card{width:190px!important;}
      .wpb-program .wpb-day-card{margin-bottom:7px!important;}
      .wpb-program .wpb-day-meta{gap:5px!important;}
      .wpb-progress .wpb-surface{border-radius:12px!important;}

      .wpb-library .wpb-empty-state,.wpb-cycles .wpb-empty-state{max-width:440px;margin-left:auto!important;margin-right:auto!important;}
      @media(max-width:480px){
        .wpb-page-shell:not(.wpb-workout) .wpb-dialog,.wpb-page-shell:not(.wpb-workout) .wpb-pop{padding:15px!important;border-radius:13px!important;}
        .wpb-home .wpb-carousel-card{width:182px!important;}
      }
      .wpb-workout-header{padding-left:12px!important;padding-right:12px!important;padding-top:10px!important;}
      .wpb-workout .wpb-workout-scroll{padding-left:14px!important;padding-right:14px!important;}
      .wpb-workout-card{border:1px solid ${C.borderSoft}!important;border-radius:12px!important;background:${C.card}!important;box-shadow:none!important;}
      .wpb-exercise-heading{padding:2px 2px 0;}
      /* M92: pre-redesign set inputs restored; no app-wide workout numeric override. */
      /* M92: focused set inputs use their original inline sizing. */
      /* M92: original set focus treatment restored. */
      /* M92: original set-input focus styling restored. */
      /* M92: reserved line keeps source-part boundaries stable. */
      .wpb-workout .wpb-workout-scroll{scrollbar-width:thin;scrollbar-color:${C.border} transparent;}
      .wpb-workout .wpb-workout-scroll::-webkit-scrollbar{width:3px!important;}
      .wpb-workout .wpb-workout-scroll::-webkit-scrollbar-thumb{background:${C.border}!important;border-radius:999px!important;}
      .wpb-workout .wpb-workout-scroll::-webkit-scrollbar-track{background:transparent!important;}
      .wpb-workout [data-noswipe] .pressable{touch-action:manipulation;}

      .wpb-settings-chip{min-height:38px!important;padding:7px 12px!important;border-radius:10px!important;background:${C.bg2}!important;border-color:${C.borderSoft}!important;color:${C.muted}!important;}
      .wpb-settings .wpb-page-scroll{padding-left:16px!important;padding-right:16px!important;}

      /* One overlay language. Inline backgrounds remain the source of theme colour; this standardizes
         geometry, depth, and safe-area behavior without rewriting each sheet component. */
      .wpb [data-wpb-dialog]:not(.wpb-exercise-detail){padding-left:12px!important;padding-right:12px!important;}
      .wpb [data-wpb-dialog]>div:first-child:not(:where(.wpb-selection-sheet,.wpb-history-editor-sheet)){box-shadow:0 18px 60px rgba(0,0,0,.28);}
      .wpb-backdrop:not(.wpb-exercise-detail){backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px);}
      /* M95 CONTROL CONSISTENCY — non-workout controls share one interaction language. */
      .wpb-page-shell:not(.wpb-workout) input:not([type="range"]):not(.wpb-ui-control):not(.wpb-library-search-input):not(.wpb-ui-search-input),
      .wpb-page-shell:not(.wpb-workout) select:not(.wpb-ui-control),
      .wpb-page-shell:not(.wpb-workout) textarea:not(.wpb-ui-control){
        min-height:42px;border-radius:10px!important;border-color:${C.borderSoft}!important;background:${C.bg2}!important;box-shadow:none!important;
      }
      .wpb-page-shell:not(.wpb-workout) input:not([type="range"]):not(.wpb-ui-control):not(.wpb-library-search-input):not(.wpb-ui-search-input):focus,
      .wpb-page-shell:not(.wpb-workout) select:not(.wpb-ui-control):focus,
      .wpb-page-shell:not(.wpb-workout) textarea:not(.wpb-ui-control):focus{
        border-color:color-mix(in srgb,${C.accent} 58%,${C.border})!important;box-shadow:0 0 0 3px ${C.accentDim}!important;
      }
      .wpb-settings .wpb-segmented{padding:3px!important;gap:2px!important;border:1px solid ${C.borderSoft};border-radius:10px!important;background:${C.bg2}!important;}
      .wpb-settings .wpb-settings-row--stack{align-items:stretch!important;}
      .wpb-settings .wpb-experience-segmented{display:grid!important;grid-template-columns:repeat(4,minmax(0,1fr))!important;width:100%!important;max-width:none!important;overflow:visible!important;}
      .wpb-settings .wpb-experience-segmented>button{min-width:0!important;width:100%!important;white-space:nowrap!important;}
      .wpb-settings .wpb-toggle{width:44px!important;height:26px!important;min-width:44px!important;min-height:26px!important;border:1px solid ${C.borderSoft}!important;box-shadow:inset 0 0 0 1px rgba(0,0,0,.04);overflow:visible!important;}
      .wpb-settings .wpb-toggle>span{width:20px!important;height:20px!important;top:2px!important;left:2px!important;}
      .wpb-page-shell:not(.wpb-workout) .wpb-primary-action{min-height:46px!important;}
      .wpb-page-shell:not(.wpb-workout) .wpb-primary-action:not(:where(.wpb-gym-done)){border-radius:10px!important;}
      .wpb-page-shell:not(.wpb-workout) .wpb-secondary-action,
      .wpb-page-shell:not(.wpb-workout) .wpb-ghost-action{min-height:48px!important;border-radius:10px!important;}
      .wpb-page-shell:not(.wpb-workout) .wpb-danger-action,
      .wpb .wpb-confirm-danger{min-height:46px!important;border-radius:10px!important;}
      .wpb [data-wpb-dialog] button{min-height:42px;}
      .wpb [data-wpb-dialog] input:not(:where(.wpb-selection-sheet input,.wpb-history-editor-input)),.wpb [data-wpb-dialog] select:not(:where(.wpb-selection-sheet select)),.wpb [data-wpb-dialog] textarea:not(:where(.wpb-selection-sheet textarea)){border-radius:10px!important;}
      @media(max-width:420px){
        .wpb-settings .wpb-segmented{max-width:100%;overflow-x:auto;scrollbar-width:none;}
        .wpb-settings .wpb-segmented::-webkit-scrollbar{display:none;}
        .wpb-settings .wpb-segmented>button{white-space:nowrap;flex:0 0 auto;}
      }
      /* M98 ASYNC / FEEDBACK PASS — non-workout only. */
      .wpb-inline-spinner{width:18px;height:18px;border-radius:999px;border:2px solid var(--border,rgba(127,127,127,.25));border-top-color:currentColor;color:inherit;animation:spin .75s linear infinite;flex:0 0 auto}
      .wpb-build-status{border-top:1px solid ${C.borderSoft};}
      .wpb-skeleton-card{min-height:92px;border:1px solid ${C.borderSoft};border-radius:14px;background:${C.card};padding:16px;display:grid;gap:9px;overflow:hidden;position:relative}
      .wpb-skeleton-card:after{content:"";position:absolute;inset:0;transform:translateX(-100%);background:linear-gradient(90deg,transparent,${C.accentDim},transparent);animation:wpbSkeleton 1.4s ease-in-out infinite}
      .wpb-skeleton-card span{display:block;height:10px;border-radius:999px;background:${C.bg2}}
      .wpb-skeleton-card span:nth-child(1){width:58%;height:13px}.wpb-skeleton-card span:nth-child(2){width:82%}.wpb-skeleton-card span:nth-child(3){width:42%}
      @keyframes wpbSkeleton{to{transform:translateX(100%)}}
      @media (prefers-reduced-motion:reduce){.wpb-inline-spinner,.wpb-skeleton-card:after{animation:none}}

      /* M97 NAVIGATION + MICRO-INTERACTION PASS — non-workout only.
         Primary tabs are roots; drill-down views retain directional motion, while tab switches use a
         lighter fade so navigation feels immediate instead of pretending every tab is a deeper page. */
      .wpb-tabbar .wpb-tab:focus-visible{outline:2px solid ${C.accent}!important;outline-offset:-3px!important;}
      .wpb-page-shell:not(.wpb-workout) button:disabled{cursor:default!important;filter:saturate(.7);}
      .wpb-page-shell:not(.wpb-workout) [aria-busy="true"]{cursor:progress;}
      .wpb-page-shell:not(.wpb-workout) [data-saving="true"]{opacity:.72;pointer-events:none;}
      @media (prefers-reduced-motion:reduce){
        .wpb-slideL,.wpb-slideR,.viewIn{animation:fadeIn .001ms linear both!important;}
        .wpb-tabbar .wpb-tab svg{transition:none!important;}
      }

      /* M96 PRIMARY-SCREEN HIERARCHY — improve Home, Program, Progress and Profile without touching Workout. */
      .wpb-home .wpb-home-hero{padding:14px!important;border-radius:12px!important;margin-bottom:10px!important;}
      .wpb-home .wpb-action-grid{gap:6px!important;margin-bottom:14px!important;}
      .wpb-home .wpb-action-tile{min-height:var(--pi-home-tile-min,54px)!important;padding:var(--pi-home-tile-pad,9px 11px)!important;border-color:${C.borderSoft}!important;background:${C.card}!important;}
      .wpb-home .wpb-action-tile:first-child{border-color:color-mix(in srgb,${C.accent} 34%,${C.borderSoft})!important;background:${C.accentDim}!important;}
      .wpb-home .wpb-action-tile>div:first-child{width:29px!important;height:29px!important;border-radius:8px!important;}
      .wpb-home .wpb-metric{padding:8px 5px!important;}

      .wpb-program-header{padding-left:16px!important;padding-right:16px!important;}
      .wpb-program .wpb-day-card{border:1px solid ${C.borderSoft}!important;background:${C.card}!important;box-shadow:none!important;}
      .wpb-program .wpb-day-card[data-next="true"]{border-color:color-mix(in srgb,${C.accent} 38%,${C.border})!important;box-shadow:inset 3px 0 0 ${C.accent}!important;}
      .wpb-program .wpb-day-toggle{padding-top:10px!important;padding-bottom:10px!important;}
      .wpb-program .wpb-day-title{font-size:14.5px!important;}
      .wpb-program .wpb-day-meta{margin-top:3px!important;color:${C.faint}!important;}

      .wpb-progress .wpb-premium-tabs{border-color:${C.borderSoft}!important;background:${C.bg}!important;}
      .wpb-progress .wpb-premium-tabs>button{font-weight:650!important;}

      @media(max-width:420px){
        .wpb-home .wpb-action-tile{min-height:var(--pi-home-tile-min,52px)!important;}
      }

      /* M121 UI-ONLY PREMIUM PASS — presentation and interaction hierarchy only.
         No prescription, progression, workout-state, persistence, or generation code is changed here.
         The goal is one restrained visual system: fewer competing pills, smaller chrome, and a clearer
         primary action on phone-sized screens while retaining the 44px invisible touch targets. */
      .wpb{
        --content-max:720px;
        --control-visual:36px;
        --section-gap:14px;
      }
      .wpb-page-shell:not(.wpb-workout)>.wpb-page-header{
        padding-left:16px!important;padding-right:16px!important;
      }
      .wpb-page-shell:not(.wpb-workout) .wpb-page-scroll{
        padding-bottom:calc(18px + env(safe-area-inset-bottom))!important;
      }
      .wpb-page-shell:not(.wpb-workout) h1,
      .wpb-page-shell:not(.wpb-workout) h2{
        text-wrap:balance;
      }
      .wpb-home .wpb-page-scroll{padding-top:10px!important;}
      .wpb-home .wpb-home-hero{
        border-radius:13px!important;
        border-color:color-mix(in srgb,${C.accent} 24%,${C.borderSoft})!important;
        padding:15px!important;
      }
      .wpb-home .wpb-home-hero .wpb-primary-action{
        min-height:50px!important;}
      .wpb-home .wpb-home-hero .wpb-primary-action:not(:where(.wpb-gym-done)){
        font-size:16px!important;}
      .wpb-home .wpb-home-hero .wpb-primary-action:not(:where(.wpb-gym-done)){
        border-radius:11px!important;}
      .wpb-home .wpb-action-grid{gap:7px!important;}
      .wpb-home .wpb-action-tile{
        min-height:56px!important;
        border-radius:11px!important;
        background:${C.card}!important;
      }
      .wpb-home .wpb-action-tile:first-child{
        background:${C.card}!important;
        border-color:color-mix(in srgb,${C.accent} 28%,${C.borderSoft})!important;
      }

      /* Program: compact metadata cannot steal the day title's width. On phones the phase is implied
         by the block context, so the long HYPERTROPHY/STRENGTH token disappears before the title wraps. */
      .wpb-program .wpb-day-card{border-radius:11px!important;margin-bottom:7px!important;}
      .wpb-program .wpb-day-toggle{min-height:60px!important;padding:9px 10px!important;}
      .wpb-program .wpb-day-title{
        min-width:0!important;
        overflow:hidden!important;
        white-space:normal!important;
        display:-webkit-box!important;
        font-size:14.5px!important;
        letter-spacing:-.08px;
      }
      .wpb-program .wpb-phase-label{
        display:inline-flex;align-items:center;max-width:84px;min-height:18px;
        padding:1px 6px;border-radius:6px;background:${C.bg2};color:${C.muted};
        font-size:11px!important;font-weight:750!important;letter-spacing:.2px;
        white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex-shrink:0;
      }
      .wpb-program .wpb-day-exercise-preview{
        display:-webkit-box;-webkit-line-clamp:1;-webkit-box-orient:vertical;overflow:hidden!important;
      }
      .wpb-program .wpb-day-card[data-next="true"]{
        box-shadow:inset 2px 0 0 ${C.accent}!important;
      }

      /* Settings: stable iOS/Android-like switch geometry and calmer section rhythm. */

      .wpb-settings .wpb-toggle{
        width:44px!important;height:26px!important;min-width:44px!important;min-height:26px!important;
        padding:0!important;border-radius:999px!important;overflow:visible!important;flex:0 0 44px!important;
      }
      .wpb-settings .wpb-toggle>span{
        width:20px!important;height:20px!important;top:2px!important;left:2px!important;
        border-radius:999px!important;box-shadow:0 1px 2px rgba(0,0,0,.28)!important;
      }

      /* Empty/error feedback: one quiet state language instead of ad-hoc red text or floating cards. */
      .wpb-state-card{
        max-width:460px;margin-left:auto!important;margin-right:auto!important;
        border:1px solid ${C.borderSoft}!important;background:${C.card}!important;
        border-radius:12px!important;
      }
      .wpb-state-card--error{
        border-color:color-mix(in srgb,${C.danger} 28%,${C.borderSoft})!important;
      }
      .wpb-build-alert{
        margin:6px 0 10px!important;padding:10px 11px!important;border-radius:10px!important;
        border:1px solid color-mix(in srgb,${C.danger} 30%,${C.borderSoft})!important;
        background:color-mix(in srgb,${C.danger} 8%,${C.card})!important;
      }

      /* Workout: the log is the product. Chrome gets smaller and quieter; the current set gets the
         contrast. The input elements and all editing callbacks remain exactly the M120/v661 flow. */
      .wpb-workout-header{
        padding:9px 12px 8px!important;
        background:${C.bg}!important;
        border-bottom-color:${C.borderSoft}!important;
      }
      .wpb-workout-header [role="progressbar"]{
        height:3px!important;margin-top:7px!important;
      }
      .wpb-workout-actions{gap:6px!important;}
      .wpb-workout .wpb-ex-nav{
        gap:6px!important;margin-top:8px!important;padding-bottom:0!important;
      }
      .wpb-workout .wpb-ex-nav>button[aria-current="step"]{
        max-width:min(48vw,180px)!important;
        box-shadow:none!important;
      }
      .wpb-workout .wpb-workout-scroll{
        padding-top:10px!important;
      }
      .wpb-exercise-heading{padding-top:1px!important;}
      .wpb-workout-tools{
        gap:4px!important;margin:8px 0 7px!important;padding:0 0 3px!important;
        border-bottom:1px solid ${C.borderSoft};
        scroll-padding-inline:1px;
      }
      .wpb-workout-tool{
        min-height:44px!important;padding:7px 9px!important;border-radius:8px!important;
        border-color:transparent!important;background:transparent!important;font-size:12px!important;
      }
      .wpb-workout-tool svg{opacity:.9;}
      .wpb-workout [data-testid^="set-"]{
        border-bottom:1px solid ${C.borderSoft};
      }
      .wpb-workout [data-testid^="set-"][data-active="1"]{
        box-shadow:inset 2px 0 0 ${C.accent};
      }
      .wpb-workout [data-testid^="set-"][data-done="1"]{
        border-bottom-color:color-mix(in srgb,${C.borderSoft} 58%,transparent);
      }
      .wpb-target-toggle{position:relative;min-height:20px;overflow:visible!important;}
      .wpb-target-toggle::after{content:"";position:absolute;left:0;right:0;top:50%;transform:translateY(-50%);height:44px;}
      .wpb-workout .wpb-set-head{
        padding-bottom:5px!important;
        color:${C.muted}!important;
      }
      .wpb-workout .wpb-set-stepper{
        border-radius:8px!important;
      }

      /* Focus mode is a deliberately compact logging surface, not a pair of poster-sized counters. */
      .wpb-focus-hero{
        width:100%;max-width:520px;margin:2px auto 0!important;padding:12px!important;
        border-radius:12px!important;
      }
      .wpb-focus-values{gap:8px!important;min-height:124px!important;}
      .wpb-focus-value-tile{
        min-height:124px!important;padding:10px 8px!important;border-radius:12px!important;
      }
      .wpb-focus-value-input{font-size:31px!important;line-height:1!important;}
      .wpb-focus-value-tile[data-lead="1"]{
        border-color:color-mix(in srgb,${C.accent} 24%,${C.borderSoft})!important;
      }

      @media(max-width:480px){
        .wpb-program .wpb-phase-label{display:none!important;}
        .wpb-workout-tool{padding-left:9px!important;padding-right:9px!important;}
        .wpb-home .wpb-home-hero{padding:14px!important;}
      }
      @media(max-height:760px){
        .wpb-focus-values,.wpb-focus-value-tile{min-height:112px!important;}
        .wpb-focus-value-input{font-size:29px!important;}
      }

      /* M122 MOTION POLISH — one motion language tuned for high-refresh phones.
         The visual target is the restraint of iOS rather than conspicuous animation: immediate touch
         acknowledgement, slower spring-like release, quiet tab crossfades, and sheets that decelerate
         into place. Only transform/opacity are used for large moving surfaces so the compositor can do
         the work without forcing layout on every frame. */
      .wpb{
        --press-scale:.985;
      }
      @keyframes slideL{from{opacity:.01;transform:translate3d(18px,0,0);}to{opacity:1;transform:translate3d(0,0,0);}}
      @keyframes slideR{from{opacity:.01;transform:translate3d(-18px,0,0);}to{opacity:1;transform:translate3d(0,0,0);}}
      @keyframes viewIn{from{opacity:.01;transform:translate3d(0,2px,0) scale(.997);}to{opacity:1;transform:translate3d(0,0,0) scale(1);}}
      @keyframes popIn{from{opacity:.01;transform:translate3d(0,4px,0) scale(.965);}to{opacity:1;transform:translate3d(0,0,0) scale(1);}}
      @keyframes popOut{to{opacity:0;transform:translate3d(0,2px,0) scale(.985);}}
      @keyframes sheetDown{to{opacity:0;transform:translate3d(0,28px,0) scale(.997);}}
      @keyframes floatUp{from{opacity:.01;transform:translate3d(0,10px,0) scale(.992);}to{opacity:1;transform:translate3d(0,0,0) scale(1);}}
      @keyframes noticeIn{from{opacity:.01;transform:translate3d(0,-8px,0) scale(.985);}to{opacity:1;transform:translate3d(0,0,0) scale(1);}}
      .wpb-float-in{animation:floatUp 300ms var(--e-spring) both;backface-visibility:hidden;}
      .wpb-notice-in{animation:noticeIn 280ms var(--e-spring) both;backface-visibility:hidden;}
      .viewIn{animation:viewIn var(--m-view-tab) var(--e-out) both!important;}
      .wpb-slideL,.wpb-slideR{
        animation-duration:var(--m-view-stack)!important;
        animation-timing-function:var(--e-spring)!important;
        animation-fill-mode:both!important;
        backface-visibility:hidden;
      }
      .wpb-pop,.wpb-dialog{
        animation-duration:240ms!important;
        animation-timing-function:var(--e-spring)!important;
        animation-fill-mode:both!important;
        backface-visibility:hidden;
      }
      .wpb-backdrop{
        animation-duration:180ms!important;
        animation-timing-function:linear!important;
      }
      .wpb-backdrop>[data-sheet-drag]{
        animation-name:sheetUp!important;
        animation-duration:var(--m-sheet-in)!important;
        animation-timing-function:var(--e-spring)!important;
        animation-fill-mode:both!important;
        backface-visibility:hidden;
      }
      /* EXIT MUST OUT-RANK ENTRANCE. The rule above forced sheetUp on every draggable panel, and with equal
         specificity to ".wpb-closing .wpb-backdrop>*" it also won while closing, so a dismissed sheet
         replayed its entrance: snapped down and slid back up as it vanished. Only draggable sheet panels need this (dialogs keep their popOut rule); one extra class of specificity
         restores sheetDown, on the accelerating curve the exit layer intends (entrances decelerate in,
         exits accelerate away), inside the Exit wrapper's 260ms window. */
      .wpb-closing .wpb-backdrop>[data-sheet-drag]{
        animation-name:sheetDown!important;
        animation-duration:var(--m-sheet-out)!important;
        animation-timing-function:var(--e-in)!important;
        animation-fill-mode:forwards!important;
      }
      .wpb-closing .wpb-backdrop{animation-duration:180ms!important;animation-timing-function:linear!important;}
      .wpb-closing .wpb-backdrop>*{animation-duration:var(--m-sheet-out)!important;animation-timing-function:var(--e-out)!important;}
      .wpb-closing .wpb-pop,.wpb-closing .wpb-dialog{animation-duration:180ms!important;}

      /* Touch acknowledgement: 0.985 is visible under a thumb without the rubbery "web button"
         shrink. Release gets the longer curve, matching how a physical control returns after contact. */
      .wpb .pressable,.wpb .opt{
        transition-timing-function:var(--e-out)!important;
      }
      /* RELEASE SLOWER THAN PRESS. .pressable (459 call sites) released its scale in 80ms (the M84 rule), as
         fast as it pressed, so the most-used controls snapped back instead of settling; every other button
         already released over --m-base. The :active rule below out-ranks this one, so the press itself
         stays at --m-press. The full list is declared because app.css (#root button) and several classes reorder the properties, which made a positional duration list land on the wrong ones. */
      .wpb .pressable{
        transition:background-color var(--m-fast) var(--e-out),border-color var(--m-fast) var(--e-out),color var(--m-fast) var(--e-out),
          opacity var(--m-fast) var(--e-out),box-shadow var(--m-fast) var(--e-out),filter var(--m-fast) var(--e-out),
          transform var(--m-base) var(--e-out)!important;
      }
      .wpb .pressable:active:not(:disabled),.wpb .opt:active:not(:disabled){
        transform:scale(var(--press-scale));
        transition-duration:var(--m-press)!important;
      }
      .wpb button:not(.pressable):not(.opt):active:not(:disabled){transform:scale(var(--press-scale));}
      .wpb-primary-action,.wpb-secondary-action,.wpb-ghost-action,.wpb-danger-action,
      .wpb-icon-control,.wpb-workout-tool{
        transform-origin:center;
      }

      /* Controls that visibly move get spring timing too. The switch thumb stays compositor-only; the
         settings override also corrects the old 46px-track travel now that the visual track is 44px. */
      .wpb-toggle{
        transition:background-color var(--m-fast) var(--e-out),border-color var(--m-fast) var(--e-out),box-shadow var(--m-fast) var(--e-out)!important;
      }
      .wpb-toggle>span{
        transition:transform 280ms var(--e-spring),box-shadow var(--m-fast) var(--e-out)!important;
      }
      .wpb-settings .wpb-toggle[aria-checked="true"]>span{transform:translate3d(18px,0,0)!important;}
      .wpb-settings .wpb-toggle[aria-checked="false"]>span{transform:translate3d(0,0,0)!important;}
      .wpb-premium-tabs>button,.wpb-settings .wpb-segmented>button,
      .wpb [aria-pressed],.wpb [aria-selected]{
        transition:background-color var(--m-fast) var(--e-out),color var(--m-fast) var(--e-out),
                   border-color var(--m-fast) var(--e-out),box-shadow var(--m-base) var(--e-out),
                   transform var(--m-base) var(--e-spring)!important;
      }

      /* Workout state changes should glide, but inputs must remain completely authoritative. No value,
         pointer, keyboard, or stepper logic is touched; only the row's paint properties interpolate. */
      .wpb-workout [data-testid^="set-"]{
        transition:opacity 180ms var(--e-out),background-color 220ms var(--e-out),
                   border-color 180ms var(--e-out),box-shadow 220ms var(--e-out)!important;
      }
      .wpb-workout .wpb-ex-nav>button{
        transition:background-color var(--m-fast) var(--e-out),color var(--m-fast) var(--e-out),
                   border-color var(--m-fast) var(--e-out),transform 240ms var(--e-spring),opacity var(--m-fast) var(--e-out)!important;
      }
      .wpb-workout .wpb-ex-nav>button[aria-current="step"]{transform:translate3d(0,-1px,0);}
      .wpb-bar{transition-duration:360ms!important;transition-timing-function:var(--e-spring)!important;}
      .wpb-chev{transition-duration:260ms!important;transition-timing-function:var(--e-spring)!important;}

      /* Backdrop blur is one of the easiest ways to turn a smooth web sheet into dropped frames on a
         phone GPU. Native iOS can afford it; a cross-browser PWA cannot assume the same compositor.
         Coarse-pointer devices keep the dimming but skip live blur while the sheet moves. */
      @media (pointer:coarse){
        .wpb-backdrop{backdrop-filter:none!important;-webkit-backdrop-filter:none!important;}
      }
      @media (prefers-reduced-motion:reduce){
        .wpb-slideL,.wpb-slideR,.viewIn,.wpb-pop,.wpb-dialog,.wpb-backdrop,
        .wpb-closing .wpb-backdrop>[data-sheet-drag],
        .wpb-backdrop>[data-sheet-drag],.wpb-float-in,.wpb-notice-in{animation-duration:.01ms!important;}
        .wpb-settings .wpb-toggle>span,.wpb-tabbar .wpb-tab svg{transition-duration:.01ms!important;}
      }

      /* M123 PREMIUM PRODUCT SYSTEM — remove the remaining "assembled from good local decisions"
         feeling. The rules below do not add decorative effects; they make spacing, typography,
         surfaces, forms, scroll behavior, and overlays obey the same hierarchy everywhere. */
      .wpb{
        --r-control:10px;
        --r-card:12px;
        --r-hero:14px;
        --r-sheet:22px;
        --hairline:color-mix(in srgb,${C.borderSoft} 84%,transparent);
        --overlay-shadow:0 24px 70px rgba(0,0,0,.30),0 2px 12px rgba(0,0,0,.14);
        font-kerning:normal;
        font-feature-settings:"kern" 1,"liga" 1,"calt" 1;
        font-variant-numeric:tabular-nums;
        -webkit-font-smoothing:antialiased;
        text-rendering:optimizeLegibility;
      }
      .wpb ::selection{background:${C.accentDim};color:${C.text};}
      .wpb-page-shell{isolation:isolate;}
      .wpb-page-shell:not(.wpb-workout)>.wpb-page-header{
        min-height:56px;
        border-bottom-color:var(--hairline)!important;
        background:${C.bg}!important;
      }
      .wpb-page-shell:not(.wpb-workout) .wpb-page-scroll{
        scroll-padding-top:12px;
        overscroll-behavior-y:contain;
      }
      .wpb-page-shell:not(.wpb-workout) h1,
      .wpb-page-shell:not(.wpb-workout) h2,
      .wpb-page-shell:not(.wpb-workout) h3{
        letter-spacing:-.025em;
        line-height:1.12;
      }
      .wpb-page-shell:not(.wpb-workout) p{line-height:1.46;}
      .wpb-kicker{letter-spacing:.01em!important;}
      .wpb-subtle{line-height:1.42!important;}

      /* Cards are structure, not decoration. Keep almost everything flat and let only the true hero,
         selected state, and overlays carry stronger depth. */
      .wpb-surface,
.wpb-day-card,
.wpb-carousel-card,
.wpb-action-tile,
.wpb-workout-card{
        border-color:var(--hairline)!important;
        box-shadow:none!important;
      }
      .wpb-hero{border-radius:var(--r-hero)!important;box-shadow:none!important;}
      .wpb-day-card,
.wpb-carousel-card,
.wpb-state-card{
        border-radius:var(--r-card)!important;
      }

      /* Primary/secondary actions now share exactly one control geometry. The accent is reserved for
         the action that moves the flow forward; secondary actions use contrast rather than another
         bright treatment. */
      .wpb-primary-action:not(:where(.wpb-gym-done)),.wpb-secondary-action,.wpb-ghost-action,.wpb-danger-action{
        font-weight:650!important;}

      /* Primary/secondary actions now share exactly one control geometry. The accent is reserved for
         the action that moves the flow forward; secondary actions use contrast rather than another
         bright treatment. */
      .wpb-primary-action:not(:where(.wpb-gym-done)),.wpb-secondary-action,.wpb-ghost-action,.wpb-danger-action{
        border-radius:var(--r-control)!important;}
      .wpb-primary-action{box-shadow:none!important;}
      .wpb-secondary-action{background:${C.bg2}!important;border-color:${C.borderSoft}!important;}
      .wpb-ghost-action{color:${C.muted}!important;}
      .wpb-icon-control{border-radius:var(--r-control)!important;}
      .wpb button:disabled:not(:where(.wpb-switcher-row)),.wpb [aria-disabled="true"]{opacity:.42!important;filter:none!important;}

      /* Form controls need to look like one family on every screen. Native font inheritance avoids
         the classic PWA tell where select/input text is subtly different from the surrounding UI. */
      .wpb input,.wpb select,.wpb textarea,.wpb button{font:inherit;}
      .wpb input::placeholder,.wpb textarea::placeholder{color:${C.faint};opacity:1;}
      .wpb-page-shell:not(.wpb-workout) input:not([type="range"]):not(.wpb-ui-control):not(.wpb-library-search-input):not(.wpb-ui-search-input),
      .wpb-page-shell:not(.wpb-workout) select:not(.wpb-ui-control),
      .wpb-page-shell:not(.wpb-workout) textarea:not(.wpb-ui-control){
        border-radius:var(--r-control)!important;
        border:1px solid ${C.borderSoft}!important;
        background:${C.bg2}!important;
        color:${C.text}!important;
      }
      .wpb-page-shell:not(.wpb-workout) input:not([type="range"]):not(.wpb-ui-control):not(.wpb-library-search-input):not(.wpb-ui-search-input):focus,
      .wpb-page-shell:not(.wpb-workout) select:not(.wpb-ui-control):focus,
      .wpb-page-shell:not(.wpb-workout) textarea:not(.wpb-ui-control):focus{
        border-color:color-mix(in srgb,${C.accent} 48%,${C.border})!important;
        box-shadow:0 0 0 3px color-mix(in srgb,${C.accentDim} 76%,transparent)!important;
      }
      .wpb-settings .wpb-segmented,.wpb-premium-tabs{
        border-radius:var(--r-control)!important;
        border-color:var(--hairline)!important;
        background:${C.bg2}!important;
        box-shadow:none!important;
      }
      .wpb-settings .wpb-segmented>button,.wpb-premium-tabs>button{border-radius:8px!important;}
      .wpb-settings .wpb-segmented>button[aria-pressed="true"],
      .wpb-premium-tabs>button[aria-selected="true"]{
        background:${C.cardHi}!important;
        color:${C.text}!important;
        box-shadow:inset 0 0 0 1px ${C.borderSoft}!important;
      }

      /* Navigation chrome: clear current location without making every tab look like a pill button. */

      /* Horizontal rails should feel like native carousels, not embedded browser panes. */
      .wpb-hscroll,.wpb-xscroll,.wpb-ex-nav{
        scrollbar-width:none;
        -ms-overflow-style:none;
        overscroll-behavior-inline:contain;
        scroll-behavior:auto;
      }
      .wpb-hscroll::-webkit-scrollbar,.wpb-xscroll::-webkit-scrollbar,.wpb-ex-nav::-webkit-scrollbar{display:none;}
      .wpb-carousel-card{scroll-snap-align:start;}

      /* Loading/empty states: neutral shimmer, less accent flashing, and compact copy hierarchy. */
      .wpb-skeleton-card{
        min-height:86px!important;
        border-radius:var(--r-card)!important;
        border-color:var(--hairline)!important;
        background:${C.card}!important;
        gap:8px!important;
      }
      .wpb-skeleton-card:after{
        background:linear-gradient(90deg,transparent,color-mix(in srgb,${C.text} 5%,transparent),transparent)!important;
        animation-duration:1.65s!important;
      }
      .wpb-empty-state,.wpb-state-card{
        background:transparent!important;
        border-color:var(--hairline)!important;
      }
      .wpb-empty-state{padding:22px 16px!important;}

      /* One sheet/dialog language. Full-width phone sheets keep the native edge attachment; larger
         screens become a contained surface instead of a huge stretched mobile drawer. */
      .wpb-backdrop:not(.wpb-exercise-detail){background:rgba(0,0,0,.54)!important;}
      .wpb-backdrop>[data-sheet-drag]{
        overflow:hidden;}
      .wpb-backdrop>[data-sheet-drag]:not(:where(.wpb-selection-sheet,.wpb-history-editor-sheet)){
        border-top-left-radius:var(--r-sheet)!important;
        border-top-right-radius:var(--r-sheet)!important;
        border-top:1px solid var(--hairline)!important;
        box-shadow:var(--overlay-shadow)!important;}
      [data-sheet-drag]::before{width:34px!important;height:4px!important;margin-bottom:9px!important;background:${C.border}!important;}
      .wpb-pop,.wpb-dialog,.wpb [data-wpb-dialog]>div:first-child:not(:where(.wpb-selection-sheet,.wpb-history-editor-sheet,.wpb-exercise-detail-header)){
        border-radius:16px!important;
        box-shadow:var(--overlay-shadow)!important;
      }
      @media(min-width:720px){
        .wpb-backdrop>[data-sheet-drag]:not(:where(.wpb-selection-sheet,.wpb-history-editor-sheet)){
          width:min(680px,calc(100% - 32px))!important;
          margin-left:auto!important;margin-right:auto!important;margin-bottom:16px!important;
          border-radius:var(--r-sheet)!important;
          border:1px solid var(--hairline)!important;}
        .wpb-backdrop>[data-sheet-drag]:not(:where(.wpb-selection-sheet,.wpb-history-editor-sheet)):not(:is(.wpb-program-share-panel,.wpb-exercise-options-sheet,.wpb-exinfo-sheet)){max-height:calc(100dvh - 32px)!important;}
      }

      /* Screen-specific de-cardification. These are deliberate exceptions where grouped rows read
         better than separate tiles and reduce the generated-dashboard look. */
      .wpb-home .wpb-action-tile{background:transparent!important;}
      .wpb-home .wpb-action-tile:first-child{background:transparent!important;}
      .wpb-home .wpb-home-hero{border-radius:var(--r-hero)!important;}

      /* Compact phones: preserve hierarchy before shrinking typography. */
      @media(max-width:420px){
        .wpb-page-shell:not(.wpb-workout)>.wpb-page-header{min-height:52px;}
        .wpb-empty-state{padding-left:12px!important;padding-right:12px!important;}
      }

      @media (max-width:380px){
        .wpb-workout-header>div:first-child{gap:6px!important;}
        .wpb-workout-timer{min-width:86px!important;padding-left:6px!important;padding-right:6px!important;}
        .wpb-home .wpb-page-scroll,.wpb-settings .wpb-page-scroll{padding-left:12px!important;padding-right:12px!important;}

        .wpb-workout .wpb-workout-scroll{padding-left:12px!important;padding-right:12px!important;}
      }

      /* M124 NATIVE INTERACTION PASS — premium polish is mostly restraint. The goal here is not to
         add decorative motion; it is to make state changes feel continuous, keep important values
         readable after they are logged, and let chrome react to what the user is doing. */

      /* Scroll-aware chrome. App root sets data-scrolled from the real page scroller so the header
         gains a hairline only after content has moved beneath it. No blur is used on phone — the
         compositor stays free for the content that is actually moving. */
      .wpb-page-shell:not(.wpb-workout)>.wpb-page-header{
        transition:border-color 180ms var(--e-out),box-shadow 180ms var(--e-out),background-color 180ms var(--e-out);
        box-shadow:0 1px 0 transparent;
      }
      .wpb-page-shell:not(.wpb-workout)[data-scrolled="1"]>.wpb-page-header{
        border-bottom-color:var(--hairline)!important;
        box-shadow:0 1px 0 var(--hairline)!important;
      }

      /* Keyboard continuity. The workout already tracks visualViewport height; use that signal to
         smoothly collapse secondary header information and the rest card instead of letting the
         keyboard abruptly crush the logging surface. */
      .wpb-workout-header,.wpb-workout-footer{
        transition:padding 220ms var(--e-out),border-color 180ms var(--e-out),box-shadow 180ms var(--e-out);
      }
      .wpb-workout-header>[role="progressbar"],
      .wpb-workout-header>[role="progressbar"]+div{
        overflow:hidden;
        transition:opacity 150ms var(--e-out),max-height 220ms var(--e-out),margin 220ms var(--e-out),height 220ms var(--e-out);
      }
      .wpb-workout-header>[role="progressbar"]{max-height:4px;}
      .wpb-workout-header>[role="progressbar"]+div{max-height:44px;}
      .wpb-workout-summary{align-items:center;gap:6px;}
      .wpb-workout-summary>span:first-child{display:flex;align-items:center;gap:3px;min-width:0;}
      .wpb-workout-summary>span:last-child{flex-shrink:0;}
      .wpb-workout[data-keyboard-open="true"] .wpb-workout-header{padding-top:5px!important;padding-bottom:5px!important;}
      .wpb-workout[data-keyboard-open="true"] .wpb-workout-header>[role="progressbar"]{
        height:0!important;max-height:0!important;margin-top:0!important;opacity:0;
      }
      .wpb-workout[data-keyboard-open="true"] .wpb-workout-header>[role="progressbar"]+div{
        max-height:0!important;margin-top:0!important;opacity:0;
      }
      .wpb-workout[data-keyboard-open="true"] .wpb-workout-footer{padding-top:4px!important;border-top-color:transparent!important;}
      .wpb-workout .wpb-rest-card{
        transition:opacity 160ms var(--e-out),max-height 220ms var(--e-out),margin 220ms var(--e-out),padding 220ms var(--e-out);
        max-height:140px;overflow:hidden;
      }
      .wpb-workout[data-keyboard-open="true"] .wpb-rest-card{
        opacity:0;max-height:0;margin-top:0!important;margin-bottom:0!important;padding-top:0!important;padding-bottom:0!important;border-width:0!important;
      }
      .wpb-workout .wpb-num-input{padding-inline:2px!important;scroll-margin-block:92px;transition:background-color 180ms var(--e-out),border-color 180ms var(--e-out),color 180ms var(--e-out),box-shadow 180ms var(--e-out);}
      .wpb-workout .wpb-num-input:focus{box-shadow:0 0 0 3px color-mix(in srgb,${C.accentDim} 72%,transparent)!important;border-color:color-mix(in srgb,${C.accent} 52%,${C.border})!important;}

      /* Completed rows keep their original full-width control grids.
         Quiet only the logged read-only values; the active pending row owns the accent. */
      .wpb-workout [data-testid^="set-"][data-done="1"] .wpb-set-controls{opacity:.7!important;}
      .wpb-workout [data-testid^="set-"][data-done="1"] .wpb-num-input{
        padding-block:6px!important;background:transparent!important;border-color:transparent!important;color:${C.muted}!important;box-shadow:none!important;
      }
      .wpb-workout [data-testid^="set-"][data-done="1"] .wpb-set-actions>button[aria-pressed="true"]{
        background:${C.cardHi}!important;color:${C.muted}!important;border-color:${C.border}!important;box-shadow:none!important;
      }
      .wpb-workout [data-testid^="set-"][data-active="1"]{
        background:color-mix(in srgb,${C.accent} 7%,transparent)!important;
      }
      .wpb-workout .wpb-set-actions>button[aria-pressed]{
        transition:background-color 160ms var(--e-out),border-color 160ms var(--e-out),color 160ms var(--e-out),box-shadow 260ms var(--e-spring),transform var(--m-press) var(--e-out);
      }
      .wpb-workout .wpb-set-actions>button[aria-pressed="true"]{
        box-shadow:0 0 0 3px color-mix(in srgb,${C.accent} 11%,transparent);
      }

      /* Footer ergonomics. One radius family, one height family, and a quieter edge. This removes
         the oversized floating-button look while preserving generous thumb targets. */
      .wpb-workout-footer{box-shadow:0 -1px 0 var(--hairline)!important;}
      .wpb-workout-footer-side{width:52px!important;height:52px!important;min-width:52px!important;min-height:52px!important;border-radius:999px!important;}
      .wpb-workout-footer-primary{min-height:48px!important;padding:13px 14px!important;border-radius:12px!important;}
      .wpb-rest-card{border-radius:12px!important;background:${C.card}!important;}
      .wpb-rest-actions>button{border-radius:10px!important;}

      /* Workout completion sheet: grouped metrics, not three little dashboard cards. The achievement
         content below can still earn a surface when it has something meaningful to say. */
      .wpb-finish-sheet{scroll-padding-bottom:calc(env(safe-area-inset-bottom) + 24px);}
      .wpb-finish-metrics{
        gap:0!important;border-top:1px solid var(--hairline);border-bottom:1px solid var(--hairline);
        background:transparent!important;
      }
      .wpb-finish-metrics>div{background:transparent!important;border-radius:0!important;padding:11px 7px!important;}
      .wpb-finish-metrics>div+div{border-left:1px solid var(--hairline);}

      /* Confirmation hierarchy: destructive choices are clearly destructive without becoming giant
         red call-to-action blocks. Primary save/continue actions keep the accent. */
      .wpb-workout-confirm{padding:18px!important;}
      .wpb-confirm-danger{
        background:transparent!important;color:${C.danger}!important;
        border:1px solid color-mix(in srgb,${C.danger} 36%,${C.borderSoft})!important;
        border-radius:10px!important;box-shadow:none!important;
      }
      .wpb-confirm-danger:active{background:color-mix(in srgb,${C.danger} 8%,transparent)!important;}

      /* Don't animate layout-heavy keyboard/header transitions for users who request reduced motion. */
      @media (prefers-reduced-motion:reduce){
        .wpb-page-shell>.wpb-page-header,.wpb-workout-header,.wpb-workout-footer,
        .wpb-workout-header>[role="progressbar"],.wpb-workout-header>[role="progressbar"]+div,
        .wpb-workout .wpb-rest-card,.wpb-workout .wpb-num-input{transition-duration:.01ms!important;}
      }

      /* M125 SCREEN CONSISTENCY PASS — the last premium gap was not motion, it was local visual
         dialects. Library, Progress, Profile, Settings, and configuration sheets now use the same
         density, section rules, filter states, and type hierarchy instead of each screen inventing a
         slightly different card/pill language. Training logic and interaction ownership are untouched. */
      .wpb{
        --section-rule:color-mix(in srgb,${C.borderSoft} 88%,transparent);
        --quiet-fill:color-mix(in srgb,${C.cardHi} 72%,${C.bg});
      }

      /* Library: filters remain discoverable, but stop reading like three stacked tag clouds. The
         first rail is the primary scope, equipment is deliberately quieter, and the three-state flag
         control behaves like one segmented control. Results become a continuous list rather than a
         pile of mini-cards, which is faster to scan on a phone. */



      .wpb-filter-chip{padding:6px 10px!important;color:${C.muted}!important;}
      .wpb-filter-chip:not(:where(.wpb-selection-sheet .wpb-filter-chip)){
        font-size:12px!important;font-weight:650!important;}
      .wpb-filter-chip:not(:where(.wpb-gym-preset,.wpb-gym-rack-preset)){
        min-height:34px!important;border-radius:9px!important;
        border-color:transparent!important;background:transparent!important;}
      .wpb-filter-chip[aria-pressed="true"],.wpb-filter-chip--primary[aria-pressed="true"]{color:${C.text}!important;
        box-shadow:inset 0 0 0 1px color-mix(in srgb,${C.accent} 10%,transparent)!important;}
      .wpb-filter-chip:not(:where(.wpb-gym-preset,.wpb-gym-rack-preset))[aria-pressed="true"],.wpb-filter-chip--primary:not(:where(.wpb-gym-preset,.wpb-gym-rack-preset))[aria-pressed="true"]{
        background:${C.cardHi}!important;border-color:var(--hairline)!important;}
      .wpb-filter-chip--secondary{color:${C.faint}!important;}
      .wpb-filter-chip--secondary[aria-pressed="true"]{color:${C.accentInk}!important;}
      .wpb-filter-chip--secondary:not(:where(.wpb-gym-preset,.wpb-gym-rack-preset))[aria-pressed="true"]{background:${C.accentDim}!important;}









      @media(hover:hover) and (pointer:fine){.wpb-library-row:hover{background:color-mix(in srgb,${C.cardHi} 45%,transparent)!important;}}

      /* Progress: glance metrics are status, not badges. Use sentence case and restrained annotation,
         then let charts/history own the visual weight below them. */
      .wpb-progress-panel{
        padding:14px 0!important;margin-bottom:14px!important;background:transparent!important;border-radius:0!important;
        border-top:0!important;border-bottom:1px solid var(--section-rule)!important;
      }
      .wpb-progress-entry-row,.wpb-progress-measure-row{
        margin-bottom:0!important;border-radius:0!important;background:transparent!important;border-bottom:1px solid var(--section-rule)!important;
      }
      .wpb-progress-entry-row{padding-left:4px!important;padding-right:4px!important;}
      .wpb-progress-measure-row{padding-left:4px!important;padding-right:4px!important;}

      /* Profile: the level is the headline, not another card. Quick stats and Strength Score become
         sections of the same page with rules instead of independent dashboard tiles. */

      .wpb-progress .wpb-premium-tabs{margin-top:8px!important;}
      .wpb-progress .wpb-premium-tabs>button{min-height:36px!important;padding-top:7px!important;padding-bottom:7px!important;}
      .wpb-progress .wpb-page-scroll{padding-top:12px!important;}
      .wpb-consistency-card{
        background:transparent!important;border:0!important;border-bottom:1px solid var(--section-rule)!important;
        border-radius:0!important;padding:2px 0 14px!important;margin-bottom:12px!important;
      }
      .wpb-history-filters{margin-bottom:10px!important;padding-bottom:12px;border-bottom:1px solid var(--section-rule);}
      .wpb-history-filters input:not(:where(.wpb-ui-search-input)),.wpb-history-filters select{background:${C.bg2}!important;border-color:var(--hairline)!important;}
      .wpb-history-filter-meta{margin-top:6px!important;}
      .wpb-history-filter-help{font-size:11.5px!important;color:${C.faint}!important;line-height:1.4!important;}
      .wpb-progress-disclosure{margin-bottom:10px!important;border-bottom:1px solid var(--section-rule);}
      .wpb-progress-disclosure>summary{min-height:40px;display:flex;align-items:center;list-style:none;}
      .wpb-progress-disclosure>summary::-webkit-details-marker{display:none;}
      .wpb-progress-grouping{margin-bottom:7px!important;border:1px solid var(--hairline);background:transparent!important;}

      /* M148 CROSS-SCREEN FINAL CONSISTENCY — fix only the residual UI dialects that escaped the
         M125/M126 system passes. These rules do not restyle whole screens: they bring configuration
         choices and true sheet-header close controls back onto the same compact geometry already used
         by Library, Settings and the newer modal surfaces. */
      .wpb-sheet-close{
        width:38px!important;height:38px!important;min-width:0!important;min-height:0!important;
        padding:0!important;border-radius:10px!important;border:1px solid var(--hairline)!important;
        background:${C.card}!important;color:${C.muted}!important;display:flex!important;
        align-items:center!important;justify-content:center!important;flex-shrink:0!important;
      }

      /* Settings: the jump affordance should read like a utility field, not a featured card. Grouped
         rows keep their existing semantics while section rhythm is tightened so the page scans like
         a native preferences screen. */

      /* Dense phones: preserve line length and hierarchy; don't solve crowding by shrinking text. */
      @media(max-width:420px){


        .wpb-filter-chip{padding-left:9px!important;padding-right:9px!important;}
      }

      /* M126 COMPLEX-SURFACE COHESION — M125 unified the everyday tabs; this pass brings the
         high-information destinations into the same authored system. The creation wizard, cycles,
         exercise analytics, achievements, program switcher and workout history now share one
         density/selection language instead of falling back to rounded-card defaults whenever a
         screen gets complicated. No engine, progression or persistence behavior lives here. */

      /* Creation wizard. Premium setup flows feel calm because the QUESTION owns the page and the
         controls recede until selected. Option rows are tighter and use a quiet inset selection,
         while the footer stops behaving like two giant mobile-web buttons. */
      .wpb-wizard-heading{margin-bottom:16px!important;}
      .wpb-wizard-heading-title{font-size:26px!important;line-height:1.14!important;font-weight:700!important;letter-spacing:-.45px!important;}
      .wpb-wizard-heading-sub{margin-top:7px!important;font-size:14px!important;line-height:1.48!important;max-width:42rem;}
      .wpb-wizard-options{gap:6px!important;}
      .wpb-wizard-option{
        min-height:58px!important;padding:11px 12px!important;border-radius:11px!important;
        border-color:var(--section-rule)!important;background:transparent!important;box-shadow:none!important;
      }
      .wpb-wizard-option[aria-pressed="true"]{
        background:color-mix(in srgb,${C.accent} 7%,${C.card})!important;
        border-color:color-mix(in srgb,${C.accent} 38%,${C.borderSoft})!important;
        box-shadow:inset 3px 0 0 color-mix(in srgb,${C.accent} 82%,transparent)!important;
      }
      .wpb-wizard-option-icon{width:32px!important;height:32px!important;border-radius:9px!important;}
      .wpb-wizard-option-label{font-size:16px!important;font-weight:650!important;letter-spacing:-.08px;}
      .wpb-wizard-option-sub{font-size:12px!important;line-height:1.4!important;color:${C.muted}!important;}
      .wpb-wizard-option-note{font-size:12px!important;line-height:1.4!important;margin-top:4px!important;color:${C.muted}!important;}

      .wpb-wizard-summary{
        padding:9px 2px!important;border-radius:0!important;border-left:0!important;border-right:0!important;
        border-color:var(--section-rule)!important;background:transparent!important;
      }
      .wpb-wizard-summary-label{text-transform:none!important;letter-spacing:0!important;font-size:11px!important;font-weight:650!important;}
      .wpb-wizard-preset{
        min-height:34px!important;padding:6px 10px!important;border-radius:9px!important;
        background:transparent!important;border-color:transparent!important;color:${C.muted}!important;
      }
      .wpb-wizard-preset[aria-pressed="true"]{background:${C.cardHi}!important;border-color:var(--hairline)!important;color:${C.text}!important;}
      .wpb-wizard-choice{
        min-height:40px!important;border-radius:9px!important;border:1px solid var(--hairline)!important;
        background:${C.bg2}!important;color:${C.muted}!important;
      }
      .wpb-wizard-choice[aria-pressed="true"]{background:${C.cardHi}!important;color:${C.text}!important;border-color:color-mix(in srgb,${C.accent} 32%,${C.borderSoft})!important;}

      /* Cycle presentation is owned by app.css (Cohesion 14). */

      /* Exercise detail / analytics. Tabs and chart selectors no longer use bright accent-filled
         pills, while history/record content becomes the same continuous ruled list used elsewhere. */
      /* Exercise detail is a full-screen destination, not a dimming sheet. The global
         .wpb-backdrop rule intentionally forces sheets to a translucent black scrim with !important;
         this view also participates in the backdrop stack for system-Back/focus ownership, so it
         needs a later, more-specific opaque override. Without it the Library rows remain visible
         through the transparent history/record sections and look like they are overlapping. */










      .wpb-exercise-metric-tabs{gap:4px!important;padding-bottom:6px!important;}
      .wpb-exercise-metric-tab{
        padding:7px 10px!important;border-radius:9px!important;border-color:transparent!important;
        background:transparent!important;color:${C.muted}!important;font-size:12px!important;font-weight:650!important;
      }
      .wpb-exercise-metric-tab[aria-selected="true"]{background:${C.cardHi}!important;color:${C.text}!important;border-color:var(--hairline)!important;}
      .wpb-exercise-chart-surface{
        padding:10px 0 2px!important;border-radius:0!important;background:transparent!important;
        border-top:1px solid var(--section-rule)!important;border-bottom:1px solid var(--section-rule)!important;
      }
      .wpb-exercise-window-tabs{background:${C.bg}!important;border:1px solid var(--section-rule)!important;border-radius:10px!important;}
      .wpb-exercise-window-tabs>button{min-height:34px!important;font-size:12px!important;font-weight:650!important;}
      .wpb-exercise-window-tabs>button[aria-selected="true"]{background:${C.cardHi}!important;color:${C.text}!important;box-shadow:inset 0 0 0 1px ${C.borderSoft};}

      /* Achievement and program switcher sheets now participate in the same sheet system instead of
         being bespoke drawers. On wide screens they become contained surfaces rather than full-width
         phone sheets stretched across the viewport. */
      .wpb-achievement-sheet{border-top:1px solid var(--section-rule)!important;box-shadow:0 -18px 48px rgba(0,0,0,.28);}
      .wpb-achievement-icon{width:50px!important;height:50px!important;border-radius:13px!important;font-size:25px!important;}
      .wpb-achievement-earned{padding-top:10px;border-top:1px solid var(--section-rule);}

      /* Workout history is a ledger, not a card carousel. Month/cycle headers stay sticky, but each
         session is now a ruled row. Open detail gains a quiet inset so expansion is obvious without
         turning the whole entry into a second card. */
      .wpb-history-group-header{padding-top:12px!important;padding-bottom:7px!important;border-bottom:1px solid var(--section-rule);}
      .wpb-history-session{
        margin-bottom:0!important;border-radius:0!important;background:transparent!important;border-bottom:1px solid var(--section-rule)!important;
      }
      .wpb-history-session:first-of-type{border-top:1px solid var(--section-rule)!important;}
      .wpb-history-session>div:first-child{padding:11px 2px!important;}
      .wpb-history-date{width:38px!important;height:38px!important;border-radius:9px!important;background:${C.bg2}!important;}
      .wpb-history-date span:first-child{font-size:14px!important;}
      .wpb-history-date span+span{font-size:11px!important;text-transform:none!important;}
      .wpb-history-session-detail{padding:4px 4px 12px!important;background:color-mix(in srgb,${C.cardHi} 18%,transparent);}
      .wpb-history-set{border-radius:7px!important;background:${C.bg2}!important;padding:3px 7px!important;}

      @media(min-width:700px){
        .wpb-achievement-sheet{max-width:560px;margin:0 auto;border-radius:18px 18px 0 0!important;}
      }
      /* M127 PRODUCTION-FINISH PASS — the final polish layer is about states, accessibility, and
         restraint. It makes onboarding, recovery, charts, menus, empty/error feedback and focus
         behavior feel like the same product without touching training or persistence logic. */
      .wpb{--focus-ring:color-mix(in srgb,${C.accent} 72%,white 8%);--menu-shadow:0 14px 38px rgba(0,0,0,.28),0 2px 8px rgba(0,0,0,.16);}
      .wpb :focus-visible:not(:where(.wpb-ui-search-input)){outline:2px solid var(--focus-ring)!important;outline-offset:2px!important;box-shadow:0 0 0 4px color-mix(in srgb,${C.accentDim} 66%,transparent)!important;}
      .wpb input:focus-visible,.wpb select:focus-visible,.wpb textarea:focus-visible{outline:0!important;}
      .wpb button,.wpb [role="button"],.wpb [role="tab"],.wpb [role="menuitem"]{-webkit-tap-highlight-color:transparent;}
      .wpb button,.wpb [role="menuitem"]{text-wrap:pretty;}
      .wpb h1,.wpb h2,.wpb h3,.wpb .wpb-onboarding-title{text-wrap:balance;}

      .wpb-onboarding{background:${C.bg}!important;}
      .wpb-onboarding-scroll{scrollbar-width:none;overscroll-behavior-y:contain;}
      .wpb-onboarding-scroll::-webkit-scrollbar{display:none;}
      .wpb-onboarding-content{width:min(100%,520px);margin:0 auto;}
      .wpb-onboarding-mark{width:48px!important;height:48px!important;border-radius:13px!important;margin-bottom:22px!important;box-shadow:none!important;}
      .wpb-onboarding-mark svg{width:25px!important;height:25px!important;}
      .wpb-onboarding-kicker{text-transform:none!important;letter-spacing:.01em!important;font-size:12px!important;color:${C.muted}!important;margin-bottom:7px!important;}
      .wpb-onboarding-title{font-size:31px!important;font-weight:720!important;letter-spacing:-.75px!important;line-height:1.08!important;}
      .wpb-onboarding-copy{font-size:14.5px!important;line-height:1.52!important;max-width:46rem;}
      .wpb-onboarding-features{margin-top:28px!important;border-top:1px solid var(--section-rule);}
      .wpb-onboarding-feature{gap:13px!important;margin:0!important;padding:15px 0!important;border-bottom:1px solid var(--section-rule);}
      .wpb-onboarding-feature-icon{width:34px!important;height:34px!important;border-radius:9px!important;background:${C.bg2}!important;}
      .wpb-onboarding-feature-title{font-size:14.5px!important;font-weight:680!important;letter-spacing:-.08px;}
      .wpb-onboarding-feature-copy{font-size:12.75px!important;line-height:1.46!important;margin-top:3px!important;}
      .wpb-onboarding-footer{padding-top:18px!important;background:linear-gradient(to top,${C.bg} 78%,transparent)!important;}
      .wpb-onboarding-primary,.wpb-onboarding-secondary{min-height:48px!important;border-radius:11px!important;}
      .wpb-onboarding-secondary{margin-top:7px!important;background:${C.bg2}!important;border-color:var(--hairline)!important;}

      .wpb-splash{min-height:100%;gap:13px!important;}
      .wpb-splash .wpb-spin{border-width:2px!important;}
      .wpb-recovery{padding-left:18px!important;padding-right:18px!important;}
      .wpb-recovery-card,.wpb-error-card{box-shadow:none!important;border-color:var(--section-rule)!important;background:transparent!important;}
      .wpb-recovery-card{border-radius:0!important;padding:24px 0!important;border-left:0!important;border-right:0!important;}
      .wpb-recovery-card>svg{margin-bottom:13px!important;}
      .wpb-recovery-card h1{font-size:23px!important;line-height:1.14!important;}
      .wpb-recovery-card button{border-radius:10px!important;}
      .wpb-error-card{border-radius:11px!important;padding:14px!important;}
      .wpb-state-card--error{background:color-mix(in srgb,${C.danger} 3%,transparent)!important;}
      .wpb-empty-state{border-style:solid!important;box-shadow:none!important;}
      .wpb-empty-action{min-height:48px!important;padding:9px 14px!important;border-radius:10px!important;display:inline-flex!important;align-items:center!important;justify-content:center!important;gap:6px!important;font-size:13.5px!important;font-weight:680!important;}
      .wpb-sheet-action:not(.wpb-program-exercise-action){margin-bottom:0!important;border-radius:0!important;border-left:0!important;border-right:0!important;border-top:0!important;border-bottom:1px solid var(--section-rule)!important;background:transparent!important;padding:13px 4px!important;}

      .wpb-chart{overflow:hidden;max-width:100%;min-width:0;}
      .wpb-chart line{stroke:color-mix(in srgb,${C.borderSoft} 72%,transparent)!important;}
      .wpb-chart text{font-family:inherit!important;font-variant-numeric:tabular-nums;letter-spacing:-.01em;}
      .wpb-chart path[fill="none"]{stroke-linecap:round;stroke-linejoin:round;}
      .wpb-chart circle{vector-effect:non-scaling-stroke;}
      .wpb-chart-wrap{position:relative;min-width:0;max-width:100%;overflow:hidden;}
      .wpb-chart-axis{display:flex;align-items:center;justify-content:space-between;gap:12px;min-width:0;padding:3px 10% 8px 12%;color:${C.faint};font-size:11px;font-weight:600;line-height:1.2;font-variant-numeric:tabular-nums;}
      .wpb-chart-axis>span{min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
      .wpb-chart-axis>span:last-child{text-align:right;margin-left:auto;}
      .wpb-chart-popover{position:absolute;top:8px;right:10px;z-index:2;max-width:calc(100% - 20px);padding:5px 8px;border-radius:8px;background:color-mix(in srgb,${C.bg2} 94%,transparent);border:1px solid ${C.borderSoft};box-shadow:0 5px 18px rgba(0,0,0,.14);color:${C.muted};font-size:11px;line-height:1.25;pointer-events:none;font-variant-numeric:tabular-nums;}
      .wpb-chart-popover b{color:${C.text};font-weight:700;}
      .wpb-exercise-chart-surface{overflow:hidden;min-width:0;max-width:100%;}

      @media(max-width:420px){
        .wpb-onboarding-scroll{padding-left:18px!important;padding-right:18px!important;}
        .wpb-onboarding-footer{margin-left:-18px!important;margin-right:-18px!important;padding-left:18px!important;padding-right:18px!important;}
        .wpb-onboarding-title{font-size:28px!important;}
      }
      /* M130 PROGRESS CHART / VOLUME CORRECTION PASS — graph plot content stays inside its SVG,
         date labels live in a responsive HTML axis instead of being scaled/clipped inside the
         viewBox, and the dedicated Progress > Volume surface no longer collapses into a blank tab. */
      .wpb-progress [data-infocard][data-collapsible="0"] .wpb-infocard-static-head{border-bottom:1px solid var(--section-rule);}
      @media(max-width:390px){
        .wpb-chart-axis{font-size:10px!important;padding-left:13%!important;padding-right:9%!important;}
      }

      /* M128 REAL-DEVICE CORRECTION PASS — driven by phone screenshots. Keep the Home composer
         physically adjacent to the tab bar, align expanded-history identity/actions, enlarge the
         workout header controls, and make the active exercise label morph instead of snapping. */
      .wpb-home-compose-bar{pointer-events:none;}
      .wpb-home-compose-bar>button{pointer-events:auto;box-shadow:0 1px 0 rgba(255,255,255,.02);}
      .wpb-home-create,.wpb-home-quick{min-height:50px!important;border-radius:13px!important;}
      /* M129 DATA / ONBOARDING CORRECTION PASS — wizard and intro action bars are now real flex
         siblings rather than sticky overlays. Override the older scroller-era negative margins and
         gradients so neither footer can cover or bleed into the answer list on a phone. */
      .wpb-onboarding>.wpb-onboarding-footer{margin-left:0!important;margin-right:0!important;padding-left:22px!important;padding-right:22px!important;background:${C.bg}!important;}
      .wpb-history-detail-head{min-height:50px;}
      .wpb-history-actions>button,.wpb-history-actions>span>button{min-width:40px!important;min-height:40px!important;}
      .wpb-ex-nav-step{will-change:padding,border-color,background-color;}
      .wpb-ex-nav-name{will-change:max-width,opacity,transform;}
      @media(max-width:380px){
        .wpb-workout-actions{gap:4px!important;}
        .wpb-history-detail-head{align-items:flex-start!important;gap:8px!important;}
        .wpb-history-actions{gap:5px!important;}
        .wpb-history-actions>button,.wpb-history-actions>span>button{min-width:38px!important;width:38px!important;min-height:38px!important;height:38px!important;}
      }

      /* M131 NATIVE BEHAVIOR & INTERACTION AUDIT — unify the remaining platform-level behavior
         instead of adding another visual layer. Sheets, navigation, keyboard focus, long names,
         accessibility and large-list rendering now share one predictable contract. */
      .wpb-view-frame{min-width:0;transform:translateZ(0);backface-visibility:hidden;}
      .wpb-scroll{will-change:auto!important;scrollbar-gutter:auto;}
      .wpb-page-scroll{scroll-behavior:auto;overflow-anchor:auto;}
      .wpb-page-shell:not(.wpb-workout)>.wpb-page-header{transition:padding-top var(--m-base) var(--e-out),border-color 180ms var(--e-out),box-shadow 180ms var(--e-out),background-color 180ms var(--e-out);}

      .wpb-page-scroll :where(input):not(.pi-pad),
.wpb-page-scroll :where(textarea):not(.pi-pad),
.wpb-page-scroll :where(select):not(.pi-pad),
.wpb-page-scroll [contenteditable="true"]{scroll-margin-top:88px;scroll-margin-bottom:132px;}

      .wpb [data-sheet-drag]{
        overscroll-behavior:contain;scroll-padding-top:20px;
        scroll-padding-bottom:calc(96px + env(safe-area-inset-bottom));
        transform:translateZ(0);backface-visibility:hidden;}

      /* Bottom sheets: one physical model. The visual viewport drives --app-h while the keyboard is
         open, so this ceiling automatically prevents a sheet from disappearing behind the IME. */
      .wpb [data-sheet-drag]:not(:where(.wpb-selection-sheet,.wpb-history-editor-sheet)){
        border-radius:18px 18px 0 0!important;}
      .wpb [data-sheet-drag]:not(:where(.wpb-selection-sheet,.wpb-history-editor-sheet)):not(:is(.wpb-program-share-panel,.wpb-exercise-options-sheet,.wpb-exinfo-sheet)){max-height:min(calc(var(--visual-h,var(--app-h,100dvh)) - env(safe-area-inset-top) - 10px),100%)!important;}
      .wpb [data-sheet-drag]:not(:where(.wpb-selection-sheet,.wpb-history-editor-sheet))[data-detent="content"]:not(:is(.wpb-program-share-panel,.wpb-exercise-options-sheet,.wpb-exinfo-sheet)){max-height:min(68dvh,540px)!important;}
      .wpb [data-sheet-drag]:not(:where(.wpb-selection-sheet,.wpb-history-editor-sheet))[data-detent="large"]:not(:is(.wpb-program-share-panel,.wpb-exercise-options-sheet,.wpb-exinfo-sheet)){max-height:min(calc(var(--visual-h,var(--app-h,100dvh)) - env(safe-area-inset-top) - 10px),100%)!important;}
      .wpb [data-sheet-drag][data-dragging="1"]{box-shadow:0 -18px 48px rgba(0,0,0,.22);}
      .wpb [data-sheet-drag] input,.wpb [data-sheet-drag] textarea,.wpb [data-sheet-drag] select{scroll-margin-top:68px;scroll-margin-bottom:140px;}
      .wpb [data-sheet-drag]::before{width:36px;height:4px;margin-bottom:10px;opacity:.9;}
      @media(min-width:700px){.wpb [data-sheet-drag]:not(:where(.wpb-selection-sheet,.wpb-history-editor-sheet)){max-width:560px!important;margin-inline:auto!important;}}

      /* Type should survive real user data. Headlines may wrap naturally, identifiers may break only
         when they must, while data remains tabular and stable. */
      .wpb .wpb-title,
.wpb .wpb-program-name,
.wpb .wpb-settings-title,
.wpb .wpb-wizard-heading-title,
.wpb .wpb-exercise-heading,
.wpb .wpb-onboarding-title{
        overflow-wrap:anywhere;text-wrap:balance;
      }
      .wpb .mono,.wpb :where(time):not(.pi-pad),.wpb [data-numeric]{font-variant-numeric:tabular-nums;font-feature-settings:"tnum" 1;}
      .wpb .wpb-ex-nav-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}

      /* State changes should read as continuity, not DOM replacement. These classes are intentionally
         generic so empty→populated/loading→loaded surfaces can opt in without inventing local motion. */
      @keyframes wpbStateIn{from{opacity:0;transform:translate3d(0,5px,0)}to{opacity:1;transform:none}}
      .wpb-state-enter{animation:wpbStateIn var(--m-base) var(--e-out) both;}
      .wpb [aria-busy="true"]{cursor:progress;}

      /* Long histories stay cheap on real accounts. Open rows are forced visible because their
         height changes while expanded; closed rows may be skipped safely when far off-screen. */
      .wpb .wpb-history-session,
.wpb .wpb-exercise-history-session,
.wpb .wpb-cycle-list-card{content-visibility:auto;contain-intrinsic-size:auto 118px;}
      .wpb .wpb-history-session[data-open="1"]{content-visibility:visible;}

      /* Stronger accessibility modes should not depend on subtle translucent borders. */
      @media(prefers-contrast:more){
        .wpb button,
.wpb input,
.wpb textarea,
.wpb select{border-color:currentColor;}
        .wpb .wpb-tabbar{border-top-color:${C.border}!important;}
      }
      @media(forced-colors:active){
        .wpb :focus-visible{outline:3px solid Highlight!important;box-shadow:none!important;}
        .wpb button,.wpb [role="button"]{forced-color-adjust:auto;}
        .wpb-chart path,.wpb-chart line,.wpb-chart circle{forced-color-adjust:auto;}
      }

      /* 320–360px phones: protect actions and names before shrinking text or clipping controls. */
      @media(max-width:350px){
        .wpb-workout-actions{gap:2px!important;}
        .wpb-workout-header{padding-left:8px!important;padding-right:8px!important;}
        .wpb-workout-timer{min-width:76px!important;padding-left:5px!important;padding-right:5px!important;}
        .wpb-history-actions{gap:3px!important;}
        .wpb-chart-axis{gap:6px!important;font-size:11px!important;}
        .wpb-program-header{padding-left:12px!important;padding-right:12px!important;}
      }
      @media(prefers-reduced-motion:reduce){
        .wpb-onboarding{animation-duration:.01ms!important;}
        .wpb-ex-nav-step,.wpb-ex-nav-name{transition-duration:.01ms!important;}
      }

      @media(max-width:420px){
        .wpb-wizard-heading-title{font-size:24px!important;}
        .wpb-wizard-option{padding-left:10px!important;padding-right:10px!important;}
        .wpb-cycle-stats>div{padding-left:7px;padding-right:7px;}
        .wpb-cycle-list-card{padding-left:10px!important;padding-right:10px!important;}

      }

      /* M149 REAL-DEVICE RESILIENCE — width-only breakpoints miss phone landscape, split screen and
         accessibility zoom. Keep the existing visual language, but make vertical chrome yield before
         content and guarantee that modal actions remain reachable inside the visible viewport. */
      .wpb .wpb-primary-action,
.wpb .wpb-secondary-action,
.wpb .wpb-danger-action,
.wpb .wpb-onboarding-primary,
.wpb .wpb-onboarding-secondary{
        height:auto!important;max-width:100%;min-width:0;white-space:normal!important;text-wrap:pretty;}

      /* M149 REAL-DEVICE RESILIENCE — width-only breakpoints miss phone landscape, split screen and
         accessibility zoom. Keep the existing visual language, but make vertical chrome yield before
         content and guarantee that modal actions remain reachable inside the visible viewport. */
      .wpb .wpb-primary-action:not(:where(.wpb-gym-done)),
.wpb .wpb-secondary-action,
.wpb .wpb-danger-action,
.wpb .wpb-onboarding-primary,
.wpb .wpb-onboarding-secondary{line-height:1.2!important;}
      .wpb :is(.wpb-premium-tabs,.wpb-settings .wpb-segmented)>button{
        min-width:var(--pi-segment-min,0)!important;white-space:normal!important;overflow-wrap:break-word;line-height:1.15!important;
      }

      /* Centred dialogs previously relied on their content staying shorter than the screen. At 200%
         text, landscape, or a split-screen window that assumption fails and the bottom action can
         become unreachable. Cap to the *visual* viewport and let the dialog itself scroll. */
      .wpb :where(.wpb-pop):not(pi-pad.pi-pad.pi-pad.pi-pad),.wpb :where(.wpb-dialog):not(pi-pad.pi-pad.pi-pad.pi-pad),.wpb :is(.wpb [data-wpb-dialog]>div:first-child:not(:where(.wpb-selection-sheet,.wpb-history-editor-sheet))){
        max-height:min(calc(var(--visual-h,var(--app-h,100dvh)) - env(safe-area-inset-top) - env(safe-area-inset-bottom) - 20px),100%)!important;
        overflow-y:auto;overscroll-behavior:contain;scroll-padding-block:12px;
      }

      /* Exercise detail is fixed to the real viewport rather than the padded app shell, so landscape
         notch/cutout insets must be owned here. The normal page shell already owns these insets. */



      /* Short-height mode is intentionally height-driven, not width-driven. A landscape phone can be
         800px wide and only 360px tall. Preserve touch targets, but reduce nonessential vertical
         chrome before forcing the actual task into a postage-stamp scroller. */
      @media(max-height:560px) and (orientation:landscape){
        .wpb-page-shell:not(.wpb-workout)>.wpb-page-header{min-height:44px!important;padding-top:6px!important;padding-bottom:6px!important;}
        .wpb-tabbar{min-height:50px!important;padding-top:2px!important;padding-bottom:calc(2px + env(safe-area-inset-bottom))!important;}
        .wpb-tabbar .wpb-tab{min-height:44px!important;padding-top:4px!important;padding-bottom:4px!important;gap:1px!important;}
        .wpb-tabbar .wpb-tab svg{width:19px!important;height:19px!important;}

        .wpb-workout-header{padding-top:6px!important;padding-bottom:6px!important;}
        .wpb-workout-header>[role="progressbar"]{margin-top:5px!important;height:4px!important;}
        .wpb-workout-header>[role="progressbar"]+div{margin-top:2px!important;}
        .wpb-ex-nav{margin-top:6px!important;}
        .wpb-workout .wpb-workout-scroll{padding-top:8px!important;}
        .wpb-workout-footer{padding-top:4px!important;padding-bottom:calc(env(safe-area-inset-bottom) + 6px)!important;}
        .wpb-onboarding-scroll{padding-top:16px!important;padding-bottom:10px!important;}
        .wpb-onboarding-mark{margin-bottom:10px!important;}
        .wpb-onboarding-copy{margin-top:7px!important;}
        .wpb-onboarding-features{margin-top:12px!important;}
        .wpb-onboarding-feature{margin-bottom:9px!important;}
        .wpb-onboarding-footer{padding-top:7px!important;padding-bottom:calc(env(safe-area-inset-bottom) + 8px)!important;}
        .wpb-wizard-heading{margin-bottom:10px!important;}

        .wpb [data-sheet-drag]:not(:where(.wpb-selection-sheet,.wpb-history-editor-sheet)):not(.wpb-exinfo-sheet){max-height:min(calc(var(--visual-h,var(--app-h,100dvh)) - env(safe-area-inset-top) - 4px),100%)!important;}
      }

      @media(max-height:420px) and (orientation:landscape){
        .wpb-onboarding-title{font-size:24px!important;}
        .wpb-onboarding-feature-copy{line-height:1.3!important;}
        .wpb-workout-header>[role="progressbar"]+div{display:none!important;}
      }
    ` }));
}

// Palette changes are atomic paint changes, not individual button interactions.
 // Complete only color-related CSS transitions after the shared frame commits its
 // new palette, before paint. Ordinary press, layout and spring animations stay live.
export function settleThemePaint(root){
    if(typeof root?.getAnimations!=='function')return;
    const paint=/^(color|background(?:-color)?|border(?:-(?:top|right|bottom|left))?-color|outline-color|box-shadow|text-shadow|fill|stroke|filter)$/;
    for(const animation of root.getAnimations({subtree:true})){
        if(typeof animation.transitionProperty!=='string'||!paint.test(animation.transitionProperty))continue;
        try{animation.finish();}catch{animation.cancel();}
    }
}

export function OriginalAppFrame({theme,palette:C,search=null,children,rootProps={},frameClassName,adaptive=false}){
    const frameRef=useRef(null),previousTheme=useRef(theme);
    useLayoutEffect(()=>{
        if(previousTheme.current===theme)return;
        previousTheme.current=theme;
        settleThemePaint(frameRef.current);
    },[theme]);
    return _jsx(RootSearchContext.Provider,{value:search,children:_jsxs("div",{
        ...rootProps,ref:frameRef,className:["wpb",rootProps.className].filter(Boolean).join(" "),
        style:{background:C.bg,color:C.text,height:"var(--app-h, 100dvh)",display:"flex",justifyContent:"center"},
        children:[_jsx(OriginalStyleTag,{theme,palette:C}),_jsx("div",{className:frameClassName,
            style:{width:"100%",height:"var(--app-h, 100dvh)",position:"relative",background:C.bg,overflow:"hidden",
                ...(!adaptive&&{maxWidth:"var(--pi-shell-max, 460px)",display:"flex",flexDirection:"column",
                    borderLeft:`1px solid ${C.borderSoft}`,borderRight:`1px solid ${C.borderSoft}`}),
                paddingTop:"env(safe-area-inset-top)",paddingLeft:"env(safe-area-inset-left)",paddingRight:"env(safe-area-inset-right)"},
            children})]})});
}
