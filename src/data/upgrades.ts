import type { ResourceId, ResourceInventory, UpgradeKey, UpgradeLevels } from '../types/game';

export interface UpgradeTierSpec {
  tier: number;
  name: string;
  summary: string;
  cost: Partial<Record<ResourceId, number>>;
}

export interface UpgradeCategorySpec {
  key: UpgradeKey;
  title: string;
  description: string;
  tiers: UpgradeTierSpec[];
}

export const FUEL_STATS = [
  { tier: 1, mass: 12.0, hudUnits: 100 },
  { tier: 2, mass: 18.0, hudUnits: 160 },
  { tier: 3, mass: 26.0, hudUnits: 240 },
  { tier: 4, mass: 36.0, hudUnits: 340 },
] as const;

export const ENGINE_STATS = [
  { tier: 1, thrust: 340, ve: 1450, rcsMult: 1.0 },
  { tier: 2, thrust: 410, ve: 1650, rcsMult: 1.2 },
  { tier: 3, thrust: 480, ve: 1850, rcsMult: 1.4 },
  { tier: 4, thrust: 560, ve: 2100, rcsMult: 1.65 },
] as const;

export const SHIELD_STATS = [
  { tier: 1, tMax: 1100, heatMult: 1.0 },
  { tier: 2, tMax: 1750, heatMult: 0.72 },
  { tier: 3, tMax: 2400, heatMult: 0.5 },
  { tier: 4, tMax: 3200, heatMult: 0.32 },
] as const;

export const RADAR_STATS = [
  { tier: 1, range: 8500, hazeLidar: false, showBrakingBar: true },
  { tier: 2, range: 12500, hazeLidar: false, showBrakingBar: true },
  { tier: 3, range: 18500, hazeLidar: true, showBrakingBar: true },
  { tier: 4, range: 30000, hazeLidar: true, showBrakingBar: true },
] as const;

export const LANDING_STATS = [
  { tier: 1, chuteCdA: 0.5, qMax: 1800, speedBonus: 1.0, tiltBonusDeg: 0 },
  { tier: 2, chuteCdA: 0.65, qMax: 2600, speedBonus: 1.2, tiltBonusDeg: 4 },
  { tier: 3, chuteCdA: 0.78, qMax: 3600, speedBonus: 1.35, tiltBonusDeg: 7 },
  { tier: 4, chuteCdA: 0.9, qMax: 5000, speedBonus: 1.5, tiltBonusDeg: 10 },
] as const;

export const UPGRADE_CATALOG: UpgradeCategorySpec[] = [
  {
    key: 'fuel',
    title: 'Fuel Tanks',
    description: 'Increases interplanetary fuel capacity and mission range.',
    tiers: [
      { tier: 1, name: 'Standard Alloy Tank', summary: '100 Fuel (12t)', cost: {} },
      { tier: 2, name: 'Composite Cryo Tank', summary: '160 Fuel (18t) — Mars & Venus range', cost: { he3: 10 } },
      { tier: 3, name: 'Toroidal Pressure Tank', summary: '240 Fuel (26t) — Deep space reach', cost: { feIce: 12, sul: 12 } },
      { tier: 4, name: 'Quantum-Slush Tank', summary: '340 Fuel (36t) — Full system tour', cost: { ti: 14, ch4: 14 } },
    ],
  },
  {
    key: 'engines',
    title: 'Engines & Thrusters',
    description: 'Boosts main thrust, fuel efficiency, braking power, and steering agility.',
    tiers: [
      { tier: 1, name: 'Kerolox Mk-I Bell', summary: '340 kN · Efficiency 1450', cost: {} },
      { tier: 2, name: 'Methalox Gimbal Mk-II', summary: '410 kN · Efficiency 1650 · 1.2× Steering', cost: { he3: 8, feIce: 6 } },
      { tier: 3, name: 'Aerospike Vector Mk-III', summary: '480 kN · Efficiency 1850 · 1.4× Steering', cost: { feIce: 10, sul: 10, ti: 8 } },
      { tier: 4, name: 'Fusion-Augmented Torch', summary: '560 kN · Efficiency 2100 · 1.65× Steering', cost: { ti: 16, ch4: 12 } },
    ],
  },
  {
    key: 'heatShield',
    title: 'Heat Shield',
    description: 'Raises thermal limit and cuts aero & solar heating for Venus and Mercury.',
    tiers: [
      { tier: 1, name: 'Carbon-Composite Skin', summary: '1,100 K limit', cost: {} },
      { tier: 2, name: 'Ablative Phenolic Shield', summary: '1,750 K · Unlocks Venus & Mercury', cost: { he3: 12 } },
      { tier: 3, name: 'Ceramic-Titanium Array', summary: '2,400 K · 50% heat flux', cost: { feIce: 10, sul: 14 } },
      { tier: 4, name: 'Cryo-Reflective Hull', summary: '3,200 K · 32% heat flux', cost: { sul: 12, ti: 14, ch4: 10 } },
    ],
  },
  {
    key: 'radar',
    title: 'Radar & Nav Computer',
    description: 'Extends deep-space target lock range and unlocks haze-penetrating Lidar.',
    tiers: [
      { tier: 1, name: 'Optical Nav Scope', summary: '8.5 km lock (Moon, Mars, Venus)', cost: {} },
      { tier: 2, name: 'Deep-Space Doppler', summary: '12.5 km lock (Unlocks Mercury)', cost: { he3: 6, feIce: 10 } },
      { tier: 3, name: 'Haze-Penetrating Lidar', summary: '18.5 km lock (Direct Titan lock)', cost: { sul: 10, ti: 12 } },
      { tier: 4, name: 'Quantum Predictive Suite', summary: '30 km system-wide lock', cost: { ti: 12, ch4: 16 } },
    ],
  },
  {
    key: 'landing',
    title: 'Parachute & Landing Gear',
    description: 'Larger canopy drag, higher deploy pressure tolerance, and cushioned landing struts.',
    tiers: [
      { tier: 1, name: 'Nylon Canopy & Struts', summary: 'Base chute & landing tolerances', cost: {} },
      { tier: 2, name: 'Kevlar Drogue & Hydraulics', summary: '+30% chute drag · +20% impact limit', cost: { he3: 6, feIce: 8 } },
      { tier: 3, name: 'Supersonic Ribbon & Active Gear', summary: '+56% drag · +35% impact limit', cost: { feIce: 12, sul: 10 } },
      { tier: 4, name: 'Titanium Mesh & Mag-Pads', summary: '+80% drag · +50% impact limit', cost: { sul: 12, ti: 10, ch4: 12 } },
    ],
  },
];

export function canAfford(
  inv: ResourceInventory,
  cost: Partial<Record<ResourceId, number>>
): boolean {
  for (const [k, v] of Object.entries(cost)) {
    if ((inv[k as ResourceId] ?? 0) < (v ?? 0)) return false;
  }
  return true;
}

export function deductCost(
  inv: ResourceInventory,
  cost: Partial<Record<ResourceId, number>>
): ResourceInventory {
  const next = { ...inv };
  for (const [k, v] of Object.entries(cost)) {
    next[k as ResourceId] = Math.max(0, (next[k as ResourceId] ?? 0) - (v ?? 0));
  }
  return next;
}

export function getShipSpecs(upgrades: UpgradeLevels) {
  return {
    fuel: FUEL_STATS[Math.min(3, Math.max(0, upgrades.fuel - 1))],
    engines: ENGINE_STATS[Math.min(3, Math.max(0, upgrades.engines - 1))],
    heatShield: SHIELD_STATS[Math.min(3, Math.max(0, upgrades.heatShield - 1))],
    radar: RADAR_STATS[Math.min(3, Math.max(0, upgrades.radar - 1))],
    landing: LANDING_STATS[Math.min(3, Math.max(0, upgrades.landing - 1))],
  };
}
