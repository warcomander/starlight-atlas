// STARLIGHT ATLAS — tuning and sector definition.
// One file, one job: every number the simulation uses lives here, so the
// world, the renderer and the autopilot all agree on the same game.
'use strict';

// --- world size -----------------------------------------------------------
export const WORLD_W = 3200;
export const WORLD_H = 2000;
export const VIEW_W = 1280;
export const VIEW_H = 720;
export const CAMERA_ZOOM = 0.55;
// Screenshot scenes frame closer than live play, so planets, the ship and
// the HUD all read at contact-sheet size.
export const SHOT_ZOOM = 0.85;

// --- ship -----------------------------------------------------------------
export const SHIP = {
  radius: 14,
  hullMax: 100,
  fuelMax: 100,
  thrustAccel: 150, // units / s^2 while thrusting
  boostAccel: 265, // units / s^2 while boosting
  turnRate: 3.4, // rad / s
  brakeDrag: 1.9, // extra damping while braking
  drag: 0.22, // passive damping / s
  maxSpeed: 265,
  thrustFuel: 1.2, // fuel / s while thrusting
  boostFuel: 3.5, // fuel / s while boosting
  idleFuel: 0,
  ramDamage: 5, // hull lost when a drone rams the ship
  ramCooldown: 1.0, // s between ram hits from one drone
  asteroidDamage: 10, // hull lost on an asteroid impact (drones take 25)
  asteroidCooldown: 2.0, // s between asteroid impacts on the ship
};

// --- scanning -------------------------------------------------------------
export const SCAN = {
  time: 2.5, // s of holding SPACE near a planet
  timeUpgraded: 1.5,
  radiusBonus: 90, // planet radius + this = scan range
  radiusBonusUpgraded: 144, // +60%
  artifactRadius: 110,
  meridianRadius: 130,
};

// --- economy --------------------------------------------------------------
export const ECONOMY = {
  fuelPrice: 10, // credits per 25 fuel
  fuelChunk: 25,
  rescueCost: 50, // rescue drone when stranded
  rescueFuel: 40, // fuel the rescue drone brings
  oreMin: 15, // credits of ore per mined asteroid
  oreMax: 30,
  oreCapacity: 120,
  mineTime: 2.0, // s of holding E near an asteroid
  mineRadius: 78,
  dockRadius: 95,
};

// --- pirates --------------------------------------------------------------
export const DRONE = {
  countTalon: 3,
  countNerys: 1,
  chaseRange: 260,
  shootRange: 330,
  shotDamage: 3,
  shotInterval: 2.0,
  shotHitChance: 0.5,
  speed: 165,
  leash: 520, // never stray this far from home
  hull: 30,
  ramAsteroidDamage: 25,
};

// --- solar flare (the living arena) ---------------------------------------
export const FLARE = {
  every: 45, // s between flares
  warnTime: 3, // s of warning before the flare ignites
  duration: 6, // s the flare burns
  radius: 330,
  shipDamage: 2, // hull / s inside the flare
  droneDamage: 6, // hull / s inside the flare (lure drones in)
};

// --- upgrades (one tier each, bought at any station) ----------------------
export const UPGRADES = [
  { id: 'scanner', name: 'Scanner Mk.II', cost: 80, desc: 'Scan radius +60%, scan time 1.5s' },
  { id: 'tank', name: 'Tank XL', cost: 100, desc: 'Fuel capacity 100 -> 150' },
  { id: 'shield', name: 'Aegis Shield', cost: 120, desc: 'All damage -50%' },
];

// --- the sector: seven hand-built systems ---------------------------------
// Planets are fixed offsets from their star (hand-placed, not procedural),
// so the atlas is the same every run; the seed only jitters asteroids.
export const SYSTEMS = [
  {
    id: 'solmar', name: 'Solmar', color: '#ffd75e', x: 480, y: 1520,
    blurb: 'Home gate',
    planets: [
      { id: 'verdant', name: 'Verdant', kind: 'garden', color: '#4ecb5d', radius: 46, dx: 150, dy: -90, ore: 0 },
    ],
    station: { name: 'Solmar Gate', dx: -170, dy: 60, price: 1.0 },
  },
  {
    id: 'kethra', name: 'Kethra', color: '#ff9a3c', x: 1230, y: 1660,
    blurb: 'Ember belt',
    planets: [
      { id: 'ember', name: 'Ember', kind: 'desert', color: '#e07b39', radius: 42, dx: 130, dy: 110, ore: 0 },
    ],
    station: null,
    belt: { count: 14, cx: 0, cy: 0, r: 260 },
  },
  {
    id: 'illyra', name: 'Illyra', color: '#5fd7ff', x: 1930, y: 1420,
    blurb: 'Ice fields',
    planets: [
      { id: 'glace', name: 'Glace', kind: 'ice', color: '#aee6ff', radius: 40, dx: -140, dy: -80, ore: 0 },
    ],
    station: { name: 'Illyra Iceworks', dx: 160, dy: 90, price: 1.25 },
  },
  {
    id: 'nerys', name: 'Nerys', color: '#b678ff', x: 2580, y: 1560,
    blurb: 'Gas giant',
    planets: [
      { id: 'nerys', name: 'Nerys', kind: 'gas', color: '#9a6ee8', radius: 62, dx: 120, dy: -70, ore: 0 },
      { id: 'halo', name: 'Halo', kind: 'moon', color: '#cfc4ee', radius: 22, dx: 210, dy: 40, ore: 0 },
    ],
    station: { name: 'Nerys Depot', dx: -190, dy: 90, price: 0.9 },
  },
  {
    id: 'talon', name: 'Talon', color: '#ff5a4e', x: 2320, y: 660,
    blurb: 'Pirate space',
    planets: [
      { id: 'cinder', name: 'Cinder', kind: 'volcanic', color: '#ff6b4a', radius: 38, dx: 120, dy: 90, ore: 0 },
    ],
    station: null,
    belt: { count: 10, cx: 0, cy: 0, r: 230 },
  },
  {
    id: 'ostro', name: 'Ostro', color: '#3fe0c5', x: 1480, y: 560,
    blurb: 'Ocean world',
    planets: [
      { id: 'pelagia', name: 'Pelagia', kind: 'ocean', color: '#2fa8d8', radius: 48, dx: -130, dy: 100, ore: 0 },
    ],
    station: null,
    artifact: { name: 'Ostro Monolith', dx: 190, dy: -120 },
  },
  {
    id: 'veyra', name: 'Veyra Prime', color: '#f2f4ff', x: 680, y: 430,
    blurb: 'The lost ship',
    planets: [
      { id: 'meridian-rock', name: 'Kess', kind: 'rock', color: '#9aa3b2', radius: 34, dx: 140, dy: 90, ore: 0 },
    ],
    station: null,
    artifact: { name: 'Veyra Monolith', dx: -180, dy: -110 },
    meridian: { name: 'Meridian', dx: 60, dy: -170 },
  },
];

// --- win / lose -----------------------------------------------------------
export const WIN = {
  systemsToMap: 7,
  artifactsToScan: 2,
};

// --- autopilot tuning ------------------------------------------------------
export const AUTOPILOT = {
  refuelBelow: 40, // dock for fuel under this
  sellOreAt: 40, // sell ore once the hold is worth this much
  fleeRange: 330, // run from a drone closer than this (its shooting range)
  safeRange: 380, // ...until it is this far away
  scanApproach: 30, // stop this far inside the scan ring
};
