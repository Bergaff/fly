import type { AgentState,ArenaObject } from "@/lib/connectome-arena-physics";

export type VisualObservation={id:string;type:ArenaObject["type"];distance:number;bearing:number;angularSize:number;visibleFraction:number;salience:number};
export type VisualMemory={targetId:string|null;targetX:number;targetZ:number;confidence:number;lastSeenTick:number;searchDirection:-1|1;avoidDirection:-1|1;avoidTicks:number};
export const EMPTY_VISUAL_MEMORY:VisualMemory={targetId:null,targetX:0,targetZ:0,confidence:0,lastSeenTick:-1,searchDirection:1,avoidDirection:1,avoidTicks:0};
const angleDelta=(target:number,current:number)=>Math.atan2(Math.sin(target-current),Math.cos(target-current));
const clamp=(v:number,a=0,b=1)=>Math.max(a,Math.min(b,v));

/** A lightweight compound-eye approximation: wide field, angular object size and sampled occlusion. */
export function observeArena(agent:AgentState,objects:ArenaObject[]):VisualObservation[]{
 const geometry=objects.map(object=>{const dx=object.x-agent.x,dz=object.z-agent.z,distance=Math.max(.001,Math.hypot(dx,dz)),worldBearing=Math.atan2(dz,dx),bearing=angleDelta(worldBearing,agent.rotation),angularSize=Math.asin(clamp(object.size/distance,0,.999));return{object,distance,worldBearing,bearing,angularSize};});
 return geometry.map(item=>{
  if(Math.abs(item.bearing)>Math.PI*.92)return{id:item.object.id,type:item.object.type,distance:item.distance,bearing:item.bearing,angularSize:item.angularSize,visibleFraction:0,salience:0};
  let visible=0;const samples=11;
  for(let i=0;i<samples;i++){
   const ray=item.worldBearing+((i/(samples-1))*2-1)*item.angularSize;
   const blocked=geometry.some(other=>other.object.id!==item.object.id&&other.object.type==="obstacle"&&other.distance<item.distance&&Math.abs(angleDelta(ray,other.worldBearing))<=other.angularSize);
   if(!blocked)visible++;
  }
  const visibleFraction=visible/samples,contrast=item.object.type==="food"?1:item.object.type==="threat"?.9:item.object.type==="obstacle"?.8:.45;
  return{id:item.object.id,type:item.object.type,distance:item.distance,bearing:item.bearing,angularSize:item.angularSize,visibleFraction,salience:visibleFraction*contrast*clamp(item.angularSize/.22)*item.object.intensity};
 }).sort((a,b)=>b.salience-a.salience);
}

export function updateVisualMemory(previous:VisualMemory|undefined,observations:VisualObservation[],objects:ArenaObject[],tick:number):VisualMemory{
 const memory=previous||EMPTY_VISUAL_MEMORY,danger=observations.find(item=>item.type==="obstacle"&&item.visibleFraction>.1&&item.distance<2.1&&Math.abs(item.bearing)<item.angularSize+.28),avoidTicks=danger?Math.max(memory.avoidTicks,16):Math.max(0,memory.avoidTicks-1),avoidDirection=danger&&memory.avoidTicks===0?(danger.bearing>=0?-1:1):memory.avoidDirection,seen=observations.find(item=>item.type==="food"&&item.visibleFraction>.08&&item.salience>.01);
 if(seen){const target=objects.find(item=>item.id===seen.id)!;return{targetId:target.id,targetX:target.x,targetZ:target.z,confidence:Math.max(.55,seen.visibleFraction),lastSeenTick:tick,searchDirection:seen.bearing<0?-1:1,avoidDirection,avoidTicks};}
 const confidence=memory.confidence*.975;
 return{...memory,targetId:confidence>.04?memory.targetId:null,confidence,avoidDirection,avoidTicks};
}
