// Board name → engine adapter. Add a line here when a board is ported.
import {WorkoutAdapter} from './Workout.js';
import {RecapAdapter} from './Recap.js';
export const ADAPTERS={Workout:WorkoutAdapter,Recap:RecapAdapter};
// Phone board → tablet board used at ≥840px.
export const TABLET={Workout:'WorkoutTablet',Recap:'RecapTablet'};
