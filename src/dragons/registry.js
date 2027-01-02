import { fireDragonDef } from './fire.js';
import { lightningDragonDef } from './lightning.js';
import { frostDragonDef } from './frost.js';
import { venomDragonDef } from './venom.js';
import { windDragonDef } from './wind.js';
import { waterDragonDef } from './water.js';

export function createDragonRegistry() {
  const dragons = new Map();

  function registerDragon(def) {
    if (!def || !def.id) return;
    dragons.set(def.id, def);
  }

  function getById(id) {
    return dragons.get(id) || null;
  }

  function getAll() {
    return Array.from(dragons.values());
  }

  function getDefaultId() {
    const first = dragons.keys().next();
    return first.done ? null : first.value;
  }

  // Mevcut 6 ejderhayı sırayla kaydet (ESC vitrininde 3x2 tam simetrik ızgaraya dizilir!)
  registerDragon(fireDragonDef);
  registerDragon(lightningDragonDef);
  registerDragon(frostDragonDef);
  registerDragon(venomDragonDef);
  registerDragon(windDragonDef);
  registerDragon(waterDragonDef);

  return {
    registerDragon,
    getById,
    getAll,
    getDefaultId
  };
}