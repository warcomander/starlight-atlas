// STARLIGHT ATLAS II — tuning and sector definition.
// One file, one job: every number the simulation uses lives here, so the
// world, the renderer and the autopilot all agree on the same game.
// Sector Veyra, expanded: 9 hand-built systems, 12 planets, 4 stations.
'use strict';

// --- world size -----------------------------------------------------------
export const WORLD_W = 3400;
export const WORLD_H = 2200;
export const VIEW_W = 1280;
export const VIEW_H = 720;
// Live play frames closer than the old game (0.55) so the ship and the
// planets fill the frame; screenshots frame closer still.
export const CAMERA_ZOOM = 0.8;
export const SHOT_ZOOM = 1.15;

// --- ship -----------------------------------------------------------------
export const SHIP = {
  radius: 14,
  hullMax: 100,
  fuelMax: 100,
  thrustAccel: 175, // units / s^2 while thrusting
  boostAccel: 300, // units / s^2 while boosting
  turnRate: 3.4, // rad / s
  brakeDrag: 1.9, // extra damping while braking
  drag: 0.22, // passive damping / s
  maxSpeed: 295,
  thrustFuel: 1.2, // fuel / s while thrusting
  boostFuel: 3.5, // fuel / s while boosting
  ramDamage: 5, // hull lost when a drone rams the ship
  ramCooldown: 1.0, // s between ram hits from one drone
  asteroidDamage: 6, // hull lost on an asteroid impact (drones take 25)
  asteroidCooldown: 2.0, // s between asteroid impacts on the ship
};

// --- laser combat ---------------------------------------------------------
export const WEAPON = {
  range: 430, // bolt dies after this many units
  damage: 14, // per bolt (drone hull 30: three hits)
  damageUpgraded: 24,
  cooldown: 0.32, // s between shots
  cooldownUpgraded: 0.22,
  boltSpeed: 640,
};

// --- scanning -------------------------------------------------------------
export const SCAN = {
  time: 2.5, // s of holding SPACE near a planet
  timeUpgraded: 1.5,
  radiusBonus: 90, // planet radius + this = scan range
  radiusBonusUpgraded: 144, // +60%
  artifactRadius: 110,
  meridianRadius: 130,
  anomalyFactor: 0.5, // scan time halved inside the Nyx anomaly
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
  salvageTime: 3.0, // s of holding E near a derelict
  salvageMin: 40, // credits per salvaged derelict
  salvageMax: 60,
};

// --- pirates --------------------------------------------------------------
export const DRONE = {
  countTalon: 3,
  countNyx: 2,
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
  { id: 'laser', name: 'Laser Mk.II', cost: 110, desc: 'Bolt damage 14 -> 24, faster fire' },
  { id: 'engine', name: 'Engine Mk.II', cost: 90, desc: 'Thrust +35%, top speed +40' },
];

// --- the sector: nine hand-built systems ----------------------------------
// Planets are fixed offsets from their star, so the atlas is the same every
// run; the seed only jitters asteroids. Systems sit closer together than in
// the old game so every frame holds more sector.
export const SYSTEMS = [
  {
    id: 'solmar', name: 'Solmar', color: '#ffd75e', x: 480, y: 1750,
    blurb: 'Home gate',
    planets: [
      { id: 'verdant', name: 'Verdant', kind: 'garden', color: '#4ecb5d', radius: 46, dx: 150, dy: -90 },
    ],
    station: { id: 'solmar', name: 'Solmar Gate', dx: -170, dy: 60, price: 1.0 },
  },
  {
    id: 'kethra', name: 'Kethra', color: '#ff9a3c', x: 1250, y: 1880,
    blurb: 'Ember belt',
    planets: [
      { id: 'ember', name: 'Ember', kind: 'desert', color: '#e07b39', radius: 42, dx: 130, dy: 110 },
      { id: 'ash', name: 'Ash', kind: 'rock', color: '#8a7f74', radius: 26, dx: -120, dy: -60 },
    ],
    station: null,
    belt: { count: 16, cx: 0, cy: 0, r: 260 },
  },
  {
    id: 'illyra', name: 'Illyra', color: '#5fd7ff', x: 1980, y: 1680,
    blurb: 'Ice fields',
    planets: [
      { id: 'glace', name: 'Glace', kind: 'ice', color: '#aee6ff', radius: 40, dx: -140, dy: -80 },
    ],
    station: { id: 'illyra', name: 'Illyra Iceworks', dx: 160, dy: 90, price: 1.25 },
  },
  {
    id: 'nerys', name: 'Nerys', color: '#b678ff', x: 2680, y: 1780,
    blurb: 'Gas giant',
    planets: [
      { id: 'nerys', name: 'Nerys', kind: 'gas', color: '#9a6ee8', radius: 62, dx: 120, dy: -70 },
      { id: 'halo', name: 'Halo', kind: 'moon', color: '#cfc4ee', radius: 22, dx: 210, dy: 40 },
    ],
    station: { id: 'nerys', name: 'Nerys Depot', dx: -190, dy: 90, price: 0.9 },
  },
  {
    id: 'talon', name: 'Talon', color: '#ff5a4e', x: 2520, y: 820,
    blurb: 'Pirate space',
    planets: [
      { id: 'cinder', name: 'Cinder', kind: 'volcanic', color: '#ff6b4a', radius: 38, dx: 120, dy: 90 },
    ],
    station: null,
    belt: { count: 12, cx: 0, cy: 0, r: 230 },
  },
  {
    id: 'ostro', name: 'Ostro', color: '#3fe0c5', x: 1560, y: 640,
    blurb: 'Ocean world',
    planets: [
      { id: 'pelagia', name: 'Pelagia', kind: 'ocean', color: '#2fa8d8', radius: 48, dx: -130, dy: 100 },
      { id: 'tide', name: 'Tide', kind: 'moon', color: '#bfe8d8', radius: 20, dx: 150, dy: -40 },
    ],
    station: null,
    artifact: { name: 'Ostro Monolith', dx: 190, dy: -120 },
  },
  {
    id: 'veyra', name: 'Veyra Prime', color: '#f2f4ff', x: 700, y: 560,
    blurb: 'The lost ship',
    planets: [
      { id: 'kess', name: 'Kess', kind: 'rock', color: '#9aa3b2', radius: 34, dx: 140, dy: 90 },
    ],
    station: null,
    artifact: { name: 'Veyra Monolith', dx: -180, dy: -110 },
    meridian: { name: 'Meridian', dx: 60, dy: -170 },
  },
  {
    id: 'voss', name: 'Voss', color: '#ffb830', x: 3080, y: 1080,
    blurb: 'Foundry row',
    planets: [
      { id: 'ferrum', name: 'Ferrum', kind: 'metal', color: '#c8a24a', radius: 44, dx: -120, dy: -100 },
    ],
    station: { id: 'voss', name: 'Voss Foundry', dx: 150, dy: 80, price: 1.4 },
    belt: { count: 10, cx: 0, cy: 0, r: 220 },
    derelict: { name: 'Voss Hauler', dx: -200, dy: 140 },
  },
  {
    id: 'nyx', name: 'Nyx', color: '#ff5fd0', x: 1150, y: 1180,
    blurb: 'Anomaly zone',
    planets: [
      { id: 'umbra', name: 'Umbra', kind: 'shadow', color: '#7a5cff', radius: 40, dx: 100, dy: 110 },
    ],
    station: null,
    artifact: { name: 'Nyx Shard', dx: -170, dy: -90 },
    anomaly: { dx: 0, dy: 0, radius: 260 },
    derelict: { name: 'Nyx Runner', dx: 180, dy: 120 },
  },
];

// --- win / lose -----------------------------------------------------------
export const WIN = {
  systemsToMap: 9,
  artifactsToScan: 3,
};

// --- autopilot tuning ------------------------------------------------------
export const AUTOPILOT = {
  refuelBelow: 40, // dock for fuel under this
  sellOreAt: 40, // sell ore once the hold is worth this much
  fleeRange: 330, // run from a drone closer than this (its shooting range)
  safeRange: 380, // ...until it is this far away
  scanApproach: 30, // stop this far inside the scan ring
  fireRange: 360, // shoot a drone closer than this when roughly ahead
};
