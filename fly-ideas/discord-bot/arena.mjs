import { initialFrame, scenarioObjects, stepArena, MOTOR_ADAPTER_VERSION } from '../src/lib/connectome-arena-physics.ts';

export function runArena(scenario = 'obstacle', seed = 8302) {
  if (!['food', 'obstacle'].includes(scenario)) throw new Error('Unknown scenario');
  const objects = scenarioObjects(scenario);
  let frame = initialFrame(objects);
  const firstVisibility = frame.vision.find(v => v.type === 'food')?.visibleFraction ?? 0;
  const actions = {};
  for (let i = 0; i < 240 && !frame.goalReached; i++) {
    frame = stepArena(frame, objects, 'normal', seed, { node: null, edge: null, dn: null });
    actions[frame.action] = (actions[frame.action] || 0) + 1;
  }
  return { scenario, seed, tick: frame.tick, goalReached: frame.goalReached, collisions: frame.collisions,
    firstVisibility, memory: frame.visualMemory.confidence, actions, dn: frame.dn, route: frame.route,
    adapter: MOTOR_ADAPTER_VERSION };
}
