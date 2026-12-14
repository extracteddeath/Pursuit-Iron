// Board name → engine adapter. Add a line here when a board is ported.
import {WorkoutAdapter} from './Workout.js';
import {RecapAdapter} from './Recap.js';
import {PlanAdapter} from './Plan.js';
import {ProgressAdapter} from './Progress.js';
import {ExercisesAdapter} from './Exercises.js';
import {YouAdapter,SettingsAdapter} from './You.js';
import {CoachAdapter} from './Coach.js';
import {SessionAdapter} from './Session.js';
import {GymsAdapter} from './Gyms.js';
import {InjuriesAdapter} from './Injuries.js';
import {SearchAdapter} from './Search.js';
import {ToolsAdapter} from './Tools.js';
import {ProgramLibraryAdapter} from './ProgramLibrary.js';
import {BuilderAdapter} from './Builder.js';
import {ProgramAdapter} from './Program.js';
import {BuilderAdvancedAdapter} from './BuilderAdvanced.js';
import {OnboardingAdapter} from './Onboarding.js';
import {CoachModesAdapter} from './CoachModes.js';
import {CoachProposalAdapter} from './CoachProposal.js';
import {QuickStartAdapter} from './QuickStart.js';
import {GymEditorAdapter} from './GymEditor.js';
import {InventoryAdapter} from './Inventory.js';
import {LiftDetailAdapter} from './LiftDetail.js';
import {HistoryListAdapter} from './HistoryList.js';
import {ProgramDetailAdapter} from './ProgramDetail.js';
export const ADAPTERS={Workout:WorkoutAdapter,Recap:RecapAdapter,Plan:PlanAdapter,Progress:ProgressAdapter,Exercises:ExercisesAdapter,You:YouAdapter,Settings:SettingsAdapter,Coach:CoachAdapter,Session:SessionAdapter,Gyms:GymsAdapter,Injuries:InjuriesAdapter,Search:SearchAdapter,Tools:ToolsAdapter,ProgramLibrary:ProgramLibraryAdapter,Builder:BuilderAdapter,Program:ProgramAdapter,BuilderAdvanced:BuilderAdvancedAdapter,Onboarding:OnboardingAdapter,CoachModes:CoachModesAdapter,CoachProposal:CoachProposalAdapter,QuickStart:QuickStartAdapter,GymEditor:GymEditorAdapter,Inventory:InventoryAdapter,LiftDetail:LiftDetailAdapter,HistoryList:HistoryListAdapter,ProgramDetail:ProgramDetailAdapter};
// Phone board → tablet board used at ≥840px.
export const TABLET={Workout:'WorkoutTablet',Recap:'RecapTablet',Plan:'PlanTablet',Progress:'ProgressTablet',Exercises:'ExercisesTablet',You:'YouTablet',Settings:'SettingsTablet',Coach:'CoachTablet',Gyms:'GymsTablet',Injuries:'InjuriesTablet',Search:'SearchTablet',Builder:'BuilderTablet',ProgramLibrary:'ProgramLibraryTablet',Program:'ProgramTablet',BuilderAdvanced:'BuilderAdvancedTablet',Onboarding:'OnboardingTablet'};
