// STARLIGHT ATLAS — station economy.
// One file, one job: everything the ship can do while docked — sell ore,
// refuel, buy an upgrade, undock. Each action is a pure function of the
// world: same state in, same credits out, no surprises.
'use strict';

import { ECONOMY, UPGRADES } from './config.js';
import { stationOf } from './sector.js';
import { noteLog } from './util.js';

/** Sell the whole ore hold at the docked station's price. */
export function sellOre(world) {
  const ship = world.ship;
  if (!ship.docked) return 0;
  const st = stationOf(world, ship.docked);
  if (!st || ship.ore <= 0) return 0;
  const gained = Math.round(ship.ore * st.price);
  ship.credits += gained;
  world.stats.creditsEarned += gained;
  ship.ore = 0;
  noteLog(world, `⬢ Sold ore +${gained} cr @ ${st.name}`);
  return gained;
}

/** Buy fuel in 25-unit chunks until the tank is full or credits run out. */
export function refuelShip(world) {
  const ship = world.ship;
  if (!ship.docked) return 0;
  let bought = 0;
  while (ship.fuel < ship.fuelMax && ship.credits >= ECONOMY.fuelPrice) {
    const chunk = Math.min(ECONOMY.fuelChunk, ship.fuelMax - ship.fuel);
    ship.credits -= ECONOMY.fuelPrice;
    ship.fuel += chunk;
    bought += chunk;
  }
  if (bought > 0) noteLog(world, `⛽ Refueled +${bought}`);
  return bought;
}

/** Buy one upgrade by id. Returns true only when the purchase lands. */
export function buyUpgrade(world, id) {
  const ship = world.ship;
  if (!ship.docked) return false;
  const up = UPGRADES.find((u) => u.id === id);
  if (!up || ship.upgrades.has(id) || ship.credits < up.cost) return false;
  ship.credits -= up.cost;
  ship.upgrades.add(id);
  if (id === 'tank') {
    ship.fuelMax = 150;
    ship.fuel = Math.min(ship.fuel + 50, 150);
  }
  const upName = up.name;
  noteLog(world, `⬆ Bought ${upName} (-${up.cost} cr)`);
  return true;
}

/** Leave the docked station and clear any in-progress scan or mine. */
export function leaveDock(world) {
  world.ship.docked = null;
  world.ship.scanTarget = null;
  world.ship.mineTarget = null;
}
