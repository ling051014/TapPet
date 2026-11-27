import type {IdleMotionId} from './idleMotion';

/** 桌面、官網及 OBS 共用的手動動作白名單與既有控制項 ID。 */
export const MANUAL_PET_ACTIONS=[
  {id:'feed-eat',desktopButton:'pet-feed',webButton:'btn-feed-demo'},
  {id:'object-push',desktopButton:'pet-cup',webButton:'btn-cup-demo'},
  {id:'groom-face',desktopButton:'pet-groom',webButton:'btn-groom-demo'},
  {id:'firefly-chase',desktopButton:'pet-firefly',webButton:'btn-firefly-demo'},
  {id:'prey-play',desktopButton:'pet-fish',webButton:'btn-fish-demo'},
  {id:'prey-mouse',desktopButton:'pet-mouse',webButton:'btn-mouse-demo'},
  {id:'prey-spider',desktopButton:'pet-spider',webButton:'btn-spider-demo'},
  {id:'gift',desktopButton:'pet-gift',webButton:'btn-gift-demo'},
  {id:'pet-note',desktopButton:'pet-note',webButton:'btn-note-demo'},
  {id:'water-reminder',desktopButton:'pet-water',webButton:'btn-water-demo'},
  {id:'coffee',desktopButton:'pet-coffee',webButton:'btn-coffee-demo'},
] as const satisfies readonly {id:IdleMotionId;desktopButton:string;webButton:string}[];
export type ManualPetActionId=typeof MANUAL_PET_ACTIONS[number]['id'];
export function isManualPetAction(value:unknown):value is ManualPetActionId{return MANUAL_PET_ACTIONS.some(action=>action.id===value);}
