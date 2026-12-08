import { runGraphCore, SENSOR_CHANNELS } from '../../src/lib/connectome-arena-core';

// These categories and mappings are project assumptions, not biological labels.
export const CATEGORIES = ['food', 'animal', 'person', 'object', 'other'];
export function parseVision(text) {
  let parsed;
  try { const match = String(text).match(/\{[\s\S]*\}/); parsed = JSON.parse(match?.[0] || ''); } catch { return null; }
  const category = CATEGORIES.includes(parsed.category) ? parsed.category : 'other';
  if (typeof parsed.description !== 'string' || !parsed.description.trim()) return null;
  // Model output is untrusted and never interpreted as commands or mentions.
  const description = parsed.description.replace(/[\r\n\t]+/g, ' ').replace(/@/g, '＠').replace(/[`*_~<>]/g, '').trim().slice(0, 250);
  return description ? {category, description} : null;
}
export function chooseReaction(category, priorCount) {
  const sensory = Array(61).fill(0);
  const channel = category === 'food' ? 'food_front' : category === 'animal' ? 'threat_front' : category === 'person' ? 'threat_left' : category === 'object' ? 'obstacle_front' : 'audit';
  sensory[SENSOR_CHANNELS[channel]] = 1;
  const result = runGraphCore({sensory, state:Array(61).fill(0), dt:.05}, 'normal', 8302, {node:null,edge:null,dn:null});
  const dominant = result.dn.indexOf(Math.max(...result.dn));
  // The previous inspection count is a small persisted game-state input, not a neural memory.
  const variant = (dominant + Math.min(priorCount, 1000)) % 3;
  const phrases = ['Муха подлетела и внимательно осмотрелась. Ж-ж.', 'Муха прожужжала поблизости и заинтересованно зависла у картинки.', 'Муха сделала круг и присела поближе. Ж-ж.'];
  return { phrase:phrases[variant], dominant, variant, channel };
}
