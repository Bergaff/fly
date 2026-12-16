import { DN_PATHS, GRAPH_EDGES, GRAPH_NODE_NAMES } from "@/data/connectome-arena-graph";

export type TopologyMode = "normal" | "lesioned" | "shuffled" | "random" | "replay";
export type ArenaAction = "MOVE_FORWARD" | "TURN_LEFT" | "TURN_RIGHT" | "BRAKE" | "RETREAT" | "APPROACH_TARGET" | "AVOID_THREAT" | "INSPECT" | "REST";
export type Lesion = { node: number | null; edge: [number, number] | null; dn: number | null };
export type CoreInput = { sensory: number[]; state: number[]; dt: number };
export type CoreOutput = { state: number[]; dn: number[]; activeNodes: number[]; activeEdges: [number, number][]; route: number[]; edgeCount: number };
export type MotorCommand = { forward: number; lateral: number; rotation: number; brake: number; action: ArenaAction; dominantOutput: number };

// Browser-game sensory labels are mapped to graph indices chosen for separable DN signatures.
// This adapter mapping is an explicit simulation assumption, not a biological sensory annotation.
export const SENSOR_CHANNELS = {
  food_left: 16, food_right: 57, food_front: 5, threat_front: 15, threat_left: 57, threat_right: 16,
  obstacle_front: 58, obstacle_left: 57, obstacle_right: 16, target_distance: 26, touch: 38, audit: 14,
} as const;
export type SensoryName = keyof typeof SENSOR_CHANNELS;

const mulberry32 = (seed: number) => () => { let t = seed += 0x6d2b79f5; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const normalizedWeights = GRAPH_EDGES.map(([a,b,w]) => [a,b,Math.log1p(w)] as [number,number,number]);
const rowSums = Array(61).fill(0); normalizedWeights.forEach(([a,,w]) => { rowSums[a] += w; }); normalizedWeights.forEach(edge => { edge[2] /= Math.max(rowSums[edge[0]],1e-15); });
const normalizedPaths = DN_PATHS.map(row => { const sum = row.reduce((a,b) => a + b,0); return row.map(value => value / Math.max(sum,1e-15)); });

function topology(mode: TopologyMode, seed: number, lesion: Lesion) {
  const base = normalizedWeights.map(edge => [...edge] as [number,number,number]);
  let edges = base;
  if (mode === "shuffled") {
    const random = mulberry32(seed ^ 0x51f15e), destinations = base.map(edge => edge[1]);
    for (let i = destinations.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [destinations[i],destinations[j]] = [destinations[j],destinations[i]]; }
    edges = base.map((edge,index) => [edge[0],destinations[index],edge[2]]);
  } else if (mode === "random") {
    const random = mulberry32(seed ^ 0x8241), used = new Set<string>(), weights = base.map(edge => edge[2]); edges = [];
    while (edges.length < base.length) { const a = Math.floor(random()*61), b = Math.floor(random()*61), key = `${a}:${b}`; if (used.has(key)) continue; used.add(key); edges.push([a,b,weights[edges.length]]); }
  }
  if (mode === "lesioned") edges = edges.filter(([a,b]) => (lesion.node === null || (a !== lesion.node && b !== lesion.node)) && (!lesion.edge || a !== lesion.edge[0] || b !== lesion.edge[1]));
  return edges;
}

export function runGraphCore(input: CoreInput, mode: TopologyMode, seed: number, lesion: Lesion): CoreOutput {
  const edges = topology(mode === "replay" ? "normal" : mode,seed,lesion), sensory = Array.from({length:61},(_,i) => Math.max(0,Number(input.sensory[i] || 0))), state = Array.from({length:61},(_,i) => Math.max(0,sensory[i]));
  if (mode === "lesioned" && lesion.node !== null) state[lesion.node] = 0;
  const layers = [state.slice()], gamma = .65; let current = state.slice();
  for (let hop=1;hop<=4;hop++) { const next=Array(61).fill(0); edges.forEach(([a,b,w]) => { next[b] += current[a]*w; }); current=next;layers.push(current);for(let i=0;i<61;i++)state[i]+=gamma**hop*current[i]; }
  const sum = state.reduce((a,b)=>a+b,0); if(sum>0)for(let i=0;i<61;i++)state[i]/=sum;
  const dn=Array(8).fill(0);for(let i=0;i<61;i++)for(let j=0;j<8;j++)dn[j]+=state[i]*normalizedPaths[i][j];
  if(mode==="lesioned"&&lesion.dn!==null)dn[lesion.dn]=0;const dnMax=Math.max(...dn,1e-15);for(let i=0;i<8;i++)dn[i]/=dnMax;
  const activeNodes=state.map((value,index)=>({value,index})).filter(x=>x.value>1e-7).sort((a,b)=>b.value-a.value).slice(0,12).map(x=>x.index);
  const contributions=new Map<string,number>();for(let h=1;h<layers.length;h++)for(const[a,b,w]of edges){const value=layers[h-1][a]*w;if(value>0)contributions.set(`${a}:${b}`,(contributions.get(`${a}:${b}`)||0)+value);}
  const activeEdges=[...contributions].sort((a,b)=>b[1]-a[1]).slice(0,18).map(([key])=>key.split(":").map(Number)as[number,number]);
  const dominant=dn.indexOf(Math.max(...dn));let node=state.map((value,index)=>({index,value:value*normalizedPaths[index][dominant]})).sort((a,b)=>b.value-a.value)[0]?.index??0;const route=[node];
  for(let h=4;h>0;h--){let best=node,bestValue=0;for(const[a,b,w]of edges)if(b===node){const value=layers[h-1][a]*w;if(value>bestValue){bestValue=value;best=a;}}if(best!==node)route.unshift(best);node=best;}
  return {state,dn,activeNodes,activeEdges,route,edgeCount:edges.length};
}

const prototypeSpecs: [SensoryName,ArenaAction][] = [["food_left","TURN_LEFT"],["food_right","TURN_RIGHT"],["food_front","APPROACH_TARGET"],["target_distance","MOVE_FORWARD"],["threat_front","RETREAT"],["threat_left","TURN_RIGHT"],["threat_right","TURN_LEFT"],["obstacle_front","AVOID_THREAT"],["obstacle_left","TURN_RIGHT"],["obstacle_right","TURN_LEFT"],["touch","BRAKE"],["audit","INSPECT"]];
let cachedPrototypes: {dn:number[];action:ArenaAction}[] | null=null;
function prototypes(){if(cachedPrototypes)return cachedPrototypes;cachedPrototypes=prototypeSpecs.map(([name,action])=>{const sensory=Array(61).fill(0);sensory[SENSOR_CHANNELS[name]]=1;return{action,dn:runGraphCore({sensory,state:Array(61).fill(0),dt:.05},"normal",8302,{node:null,edge:null,dn:null}).dn};});return cachedPrototypes;}
const distance=(a:number[],b:number[])=>Math.sqrt(a.reduce((s,v,i)=>s+(v-b[i])**2,0));
export function adaptMotor(dn:number[]):MotorCommand{const dominantOutput=Math.max(...dn);if(dominantOutput<.015)return{forward:0,lateral:0,rotation:0,brake:1,action:"REST",dominantOutput};const selected=prototypes().map(p=>({...p,score:distance(dn,p.dn)})).sort((a,b)=>a.score-b.score)[0];const action=selected.action;const command:MotorCommand={forward:0,lateral:0,rotation:0,brake:0,action,dominantOutput};if(action==="MOVE_FORWARD"||action==="APPROACH_TARGET")command.forward=.72;if(action==="TURN_LEFT"){command.forward=.24;command.rotation=-.82;}if(action==="TURN_RIGHT"){command.forward=.24;command.rotation=.82;}if(action==="RETREAT")command.forward=-.58;if(action==="AVOID_THREAT"){command.forward=.58;command.rotation=1.15;}if(action==="BRAKE")command.brake=1;if(action==="INSPECT"){command.forward=.08;command.rotation=.25;}return command;}
export const nodeLabel=(index:number)=>GRAPH_NODE_NAMES[index]||`node_${String(index).padStart(2,"0")}`;
