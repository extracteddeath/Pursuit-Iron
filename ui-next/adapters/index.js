// Board name → engine adapter. Add a line here when a board is ported.
import {WorkoutAdapter} from './Workout.js';
export const ADAPTERS={Workout:WorkoutAdapter};
// Phone board → tablet board used at ≥840px.
export const TABLET={Workout:'WorkoutTablet'};
