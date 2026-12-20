// Exact startup evidence for the isolated definitive UI only.
// Serialized into the generated bootstrap; no imports or side effects.
export function definitiveBootReady(doc,screen){
    if(!['training_screen_ready','training_screen_selection_required'].includes(screen?.status)||
        !Number.isSafeInteger(screen.workspaceRevision)||!Array.isArray(screen.library))return false;
    const shell=doc.querySelector('[data-isolated-definitive-shell] [data-ui-next]');
    if(!shell)return false;
    const main=shell.querySelector('.nx-main');
    if(!main||main.textContent?.includes('This screen failed to render:'))return false;
    const kit=[...doc.querySelectorAll('link[data-ui-next-kit]')];
    if(!['./fonts/roboto-flex.css','./kit.css','./palettes.css'].every(path=>kit.some(l=>l.dataset.uiNextKit===path&&!!l.sheet)))return false;
    const route=shell.dataset.route,active=(screen.freestyleView??screen.view)?.activeWorkout;
    const boardReady=name=>{
        const actual=[name,name+'Tablet'].find(n=>main.querySelector('.b-'+n));
        return !!actual&&[...doc.querySelectorAll('link[data-board]')].some(l=>l.dataset.board===actual&&!!l.sheet);
    };
    if(active)return route==='Workout'&&boardReady('Workout');
    if(route!=='Main')return false;
    if(screen.status==='training_screen_selection_required'&&screen.library.length===0)return boardReady('Onboarding');
    // Today is hand-ported; a valid selected view is either an actual
    // session hero or a choice of saved programs, never unavailable.
    if(!main.querySelector('header.nx-top')||!main.querySelector('main.nx-scroll'))return false;
    return screen.status==='training_screen_selection_required'?
        !!main.querySelector('.nx-hero button'):!!main.querySelector('[data-today-hero]');
}
