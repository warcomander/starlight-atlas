// STARLIGHT ATLAS II — station economy.
// One file, one job: everything that happens while docked — selling ore,
// refuelling, buying upgrades, undocking. Pure world edits, no drawing.
'use strict';

import { ECONOMY, UPGRADES, SHIP } from './config.js';
import { noteLog } from './util.js';

/** Sell all ore in the hold at the docked station's price. */
export function sellOre(world) {
  const ship = world.ship;
  const st = world.stations.find((s) => s.id === ship.docked);
  if (!st || ship.ore <= 0) return 0;
  const got = Math.floor(ship.ore * st.price);
  ship.credits += got;
  world.stats.creditsEarned += got;
  ship.ore = 0;
  noteLog(world, `◈ Sold ore +${got} cr @ ${st.name}`);
  return got;
}

/** Buy one 25-fuel chunk for 10 credits, if the tank is not full. */
export function refuelShip(world) {
  const ship = world.ship;
  const st = world.stations.find((s) => s.id === ship.docked);
  if (!st || ship.fuel >= ship.fuelMax) return false;
  if (ship.credits < ECONOMY.fuelPrice) return false;
  ship.credits -= ECONOMY.fuelPrice;
  ship.fuel = Math.min(ship.fuelMax, ship.fuel + ECONOMY.fuelChunk);
  return true;
}

/** Buy one upgrade (one tier each). Returns true on a completed purchase. */
export function buyUpgrade(world, id) {
  const ship = world.ship;
  const up = UPGRADES.find((u) => u.id === id);
  if (!up || ship.upgrades.has(id)) return false;
  if (ship.credits < up.cost) return false;
  ship.credits -= up.cost;
  ship.upgrades.add(id);
  if (id === 'tank') {
    ship.fuelMax = 150;
    ship.fuel = Math.min(150, ship.fuel + 50);
  }
  noteLog(world, `⬆ Bought ${up.name} (-${up.cost} cr)`);
  return true;
}

/** Leave the dock and drift clear of the station. */
export function leaveDock(world) {
  const ship = world.ship;
  ship.docked = null;
  ship.vx = 40;
  ship.vy = -30;
}
