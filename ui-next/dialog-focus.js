// Keyboard and screen reader focus for every pop-up sheet, the kit's (kit.js)
// and the compiled boards' alike. While a sheet is open the screen behind it
// can't be reached; focus goes into the sheet and returns to what opened it.
// Nothing here changes how a sheet looks.
//
// A modal sheet is a role=dialog drawn right after its scrim, the full-screen
// button that closes it. A dialog without one is a side panel and is left alone.
const scrimOf=d=>{const s=d.previousElementSibling;return s?.tagName==='BUTTON'&&/^close/i.test(s.getAttribute('aria-label')??'')?s:null;};
const PRESSABLE='button,a[href],input,textarea,select,summary,[tabindex]';

export function watchDialogs(root){
    const doc=root.ownerDocument;
    let open=[],held=[],pressed=null;
    const free=()=>{for(const e of held)e.removeAttribute('inert');held=[];};
    // Everything beside the sheet's own branch, except its scrim and the message bar.
    const hold=d=>{const scrim=scrimOf(d);
        for(let n=d;n!==root&&n.parentElement;n=n.parentElement)for(const s of n.parentElement.children)
            if(s!==n&&s!==scrim&&!s.hasAttribute('inert')&&!s.matches('.nx-snack,[data-app-update]')&&!s.querySelector('.nx-snack')){s.setAttribute('inert','');held.push(s);}};
    const focus=e=>e.focus({preventScroll:true});
    const check=()=>{
        const now=[...root.querySelectorAll('[role=dialog]')].filter(scrimOf),top=now.at(-1)??null;
        const gone=open.filter(o=>!now.includes(o.el)),was=open.at(-1)?.el??null;
        if(gone.length||now.length!==open.length){
            // One sheet that turns into another keeps the first one's opener.
            let back=gone[0]?.back??null;
            const at=doc.activeElement&&doc.activeElement!==doc.body?doc.activeElement:pressed;
            open=now.map(el=>open.find(o=>o.el===el)??{el,back:back??at});
            if(!gone.length)back=null;
            if(top!==was){free();if(top){if(!top.hasAttribute('aria-modal'))top.setAttribute('aria-modal','true');hold(top);}}
            if(!top&&back?.isConnected&&(doc.activeElement===doc.body||!doc.activeElement))focus(back);
        }
        if(top&&!top.contains(doc.activeElement)&&!doc.activeElement?.closest?.('.nx-snack')){
            if(!top.hasAttribute('tabindex'))top.setAttribute('tabindex','-1');
            focus(top);
        }
    };
    const press=e=>{pressed=e.target.closest?.(PRESSABLE)??pressed;};
    // The kit's sheets close on Escape by themselves; the boards' close here.
    const key=e=>{const d=open.at(-1)?.el;if(e.key==='Escape'&&!e.defaultPrevented&&d&&!d.classList.contains('nx-sheet'))scrimOf(d)?.click();};
    const seen=new MutationObserver(check);seen.observe(root,{subtree:true,childList:true});
    root.addEventListener('pointerdown',press,true);doc.addEventListener('keydown',key);check();
    return ()=>{seen.disconnect();root.removeEventListener('pointerdown',press,true);doc.removeEventListener('keydown',key);free();};
}
