/** Opt-in anonymous activity; no prompts, commands, filenames or input history. */
export const AI_STATES=['working','command','waiting','done','error','interrupted'] as const;
export type AiState=typeof AI_STATES[number];
export type AiEvent={sessionId:string;state:AiState};
export type AiMotion='ai-working'|'ai-command'|'ai-wait'|'ai-done'|'ai-error'|'ai-interrupt'|'ai-multi';
const map={working:'ai-working',command:'ai-command',waiting:'ai-wait',done:'ai-done',error:'ai-error',interrupted:'ai-interrupt'} as const;
export function normalizeAiEvent(raw:unknown):AiEvent|null{
 if(!raw||typeof raw!=='object')return null;
 const v=raw as Partial<AiEvent>;
 if(Object.keys(v).length!==2||typeof v.sessionId!=='string'||!v.sessionId.match(/^[A-Za-z0-9_-]{1,64}$/)||!AI_STATES.includes(v.state as AiState))return null;
 return {sessionId:v.sessionId,state:v.state as AiState};
}
export class AiActivity{
 private enabled=false;
 private sessions=new Map<string,{state:AiState;expires:number}>();
 private pending:{id:AiMotion;until:number;sessionId:string}|null=null;
 private next=0;
 constructor(private readonly now:()=>number=Date.now){}
 setEnabled(enabled:boolean){if(this.enabled===enabled)return;this.enabled=enabled;this.clear();}
 clear(){this.sessions.clear();this.pending=null;this.next=0;}
 get active(){return this.enabled&&(this.sessions.size>0||this.pending!==null);}
 private expire(now:number){
  for(const [id,s] of this.sessions)if(s.expires<=now){this.sessions.delete(id);if(this.pending?.sessionId===id)this.pending=null;}
  if(this.pending&&this.pending.until<=now)this.pending=null;
 }
 report(raw:unknown):'changed'|'heartbeat'|null{
  const event=normalizeAiEvent(raw);if(!this.enabled||!event)return null;
  const now=this.now();this.expire(now);
  const {sessionId,state}=event,old=this.sessions.get(sessionId);
  const terminal=state==='done'||state==='error'||state==='interrupted';
  if(terminal){if(!old)return null;this.sessions.delete(sessionId);}
  else{
   if(!old&&this.sessions.size>=8)return null;
   this.sessions.set(sessionId,{state,expires:now+120000});
   if(old?.state===state)return 'heartbeat';
  }
  this.pending={id:map[state],until:now+20000,sessionId};this.next=now;
  return 'changed';
 }
 step(available:boolean,privacy:boolean):AiMotion|null{
  if(privacy){this.clear();return null;}
  if(!this.active)return null;
  const now=this.now();this.expire(now);
  if(!available||now<this.next)return null;
  if(this.pending){const id=this.pending.id;this.pending=null;this.next=now+6000;return id;}
  if(!this.sessions.size)return null;
  const waiting=[...this.sessions.values()].some(s=>s.state==='waiting');
  this.next=now+12000;
  return waiting?'ai-wait':this.sessions.size>1?'ai-multi':'ai-working';
 }
}
