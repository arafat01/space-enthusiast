import { PLANETS } from './planets';
import type { PlanetId, ResourceId } from '../types/game';

export type StationArchetype =
  | 'earth_hq'
  | 'lunar_gateway'
  | 'mars_foundry'
  | 'venus_aerostat'
  | 'mercury_solar'
  | 'titan_citadel';

export interface StationModifiers {
  readonly fuelCapacityMult?: number;
  readonly engineThrustMult?: number;
  readonly miningYieldMult?: number;
  readonly heatLimitBonusK?: number;
  readonly coolingMult?: number;
  readonly jetpackMult?: number;
  readonly radarRangeMult?: number;
  readonly unlocksWarpNetwork?: boolean;
}

export interface StationBlueprint {
  readonly planetId: PlanetId;
  readonly archetype: StationArchetype;
  readonly nameEn: string;
  readonly nameRu: string;
  readonly taglineEn: string;
  readonly taglineRu: string;
  readonly perkTitleEn: string;
  readonly perkTitleRu: string;
  readonly perkDetailEn: string;
  readonly perkDetailRu: string;
  readonly buildDurationS: number;
  readonly accentColor: string;
  readonly difficultyStars: 1 | 2 | 3 | 4 | 5;
  readonly cost: Partial<Record<ResourceId, number>>;
  readonly modifiers: StationModifiers;
}

export interface AggregatedStationPerks {
  fuelMult: number;
  thrustMult: number;
  miningYieldMult: number;
  heatLimitBonusK: number;
  coolingMult: number;
  jetpackMult: number;
  radarRangeMult: number;
  warpUnlocked: boolean;
}

export const DEFAULT_STATION_PERKS: AggregatedStationPerks = {
  fuelMult: 1,
  thrustMult: 1,
  miningYieldMult: 1,
  heatLimitBonusK: 0,
  coolingMult: 1,
  jetpackMult: 1,
  radarRangeMult: 1,
  warpUnlocked: false,
};

export const STATIONS: Record<PlanetId, StationBlueprint> = {
  earth: {
    planetId: 'earth',
    archetype: 'earth_hq',
    nameEn: 'Earth Command HQ',
    nameRu: 'Командный центр Земли',
    taglineEn: 'Home orbital spaceport & deep-space telemetry dish array.',
    taglineRu: 'Домашний космодром и массив антенн дальней связи.',
    perkTitleEn: 'Deep-Space Telemetry',
    perkTitleRu: 'Дальняя телеметрия',
    perkDetailEn: '+10% Radar Lock Range & Home Spaceport Launchpad',
    perkDetailRu: '+10% к дальности радара и стартовая площадка Земли',
    buildDurationS: 0,
    accentColor: '#38E59B',
    difficultyStars: 1,
    cost: PLANETS.earth.outpostCost,
    modifiers: {
      radarRangeMult: 0.1,
    },
  },
  moon: {
    planetId: 'moon',
    archetype: 'lunar_gateway',
    nameEn: 'Lunar Gateway',
    nameRu: 'Лунные врата',
    taglineEn: 'Low-gravity cryogenic fuel depot carved into Tranquility Ridge.',
    taglineRu: 'Криогенный топливный склад на низкой гравитации Луны.',
    perkTitleEn: 'Cryo Fuel Refinery',
    perkTitleRu: 'Крио-топливная станция',
    perkDetailEn: '+20% Rocket Fuel Tank Capacity & Lunar Launchpad',
    perkDetailRu: '+20% к запасу топлива ракеты и старт с Луны',
    buildDurationS: 60,
    accentColor: '#2CE6FF',
    difficultyStars: 1,
    cost: PLANETS.moon.outpostCost,
    modifiers: {
      fuelCapacityMult: 0.2,
    },
  },
  mars: {
    planetId: 'mars',
    archetype: 'mars_foundry',
    nameEn: 'Mars Red Foundry',
    nameRu: 'Марсианская плавильня',
    taglineEn: 'Automated iron-ice smelter & heavy-thrust engine test stand.',
    taglineRu: 'Завод переработки руды и стенд форсированных двигателей.',
    perkTitleEn: 'Foundry Overdrive',
    perkTitleRu: 'Форсаж плавильни',
    perkDetailEn: '+18% Engine Thrust, +50% Crystal Mining Yield & Mars Launchpad',
    perkDetailRu: '+18% к тяге двигателей, +50% к добыче кристаллов и старт с Марса',
    buildDurationS: 75,
    accentColor: '#FF7A4D',
    difficultyStars: 2,
    cost: PLANETS.mars.outpostCost,
    modifiers: {
      engineThrustMult: 0.18,
      miningYieldMult: 0.5,
    },
  },
  venus: {
    planetId: 'venus',
    archetype: 'venus_aerostat',
    nameEn: 'Venus Cloud Aerostat',
    nameRu: 'Аэростат Венеры',
    taglineEn: 'Thermal-shielded sulfuric research platform built for extreme heat.',
    taglineRu: 'Термостойкая станция в плотных облаках Венеры.',
    perkTitleEn: 'Active Thermal Armor',
    perkTitleRu: 'Активная термозащита',
    perkDetailEn: '+260 K Hull Heat Limit, +40% Faster Cooling & Venus Launchpad',
    perkDetailRu: '+260 K к пределу нагрева, +40% к охлаждению и старт с Венеры',
    buildDurationS: 90,
    accentColor: '#FFD972',
    difficultyStars: 3,
    cost: PLANETS.venus.outpostCost,
    modifiers: {
      heatLimitBonusK: 260,
      coolingMult: 0.4,
    },
  },
  mercury: {
    planetId: 'mercury',
    archetype: 'mercury_solar',
    nameEn: 'Mercury Solar Forge',
    nameRu: 'Солнечная кузница Меркурия',
    taglineEn: 'Sun-powered titanium concentrator beaming energy to EVA packs.',
    taglineRu: 'Солнечный концентратор, питающий ранцы и топливные ячейки.',
    perkTitleEn: 'Solar Suit Overcharge',
    perkTitleRu: 'Солнечный форсаж скафандра',
    perkDetailEn: '+40% EVA Jetpack Power/Recharge, +15% Fuel & Mercury Launchpad',
    perkDetailRu: '+40% к мощности и заряду ранца, +15% к топливу и старт с Меркурия',
    buildDurationS: 105,
    accentColor: '#CBD5E1',
    difficultyStars: 4,
    cost: PLANETS.mercury.outpostCost,
    modifiers: {
      jetpackMult: 0.4,
      fuelCapacityMult: 0.15,
    },
  },
  titan: {
    planetId: 'titan',
    archetype: 'titan_citadel',
    nameEn: 'Titan Deep-Space Citadel',
    nameRu: 'Цитадель Титана',
    taglineEn: 'Saturn-facing crown jewel unlocking instant system-wide warp launch.',
    taglineRu: 'Дальний форпост у Сатурна, открывающий сеть мгновенных варп-стартов.',
    perkTitleEn: 'Warp-Launch Network',
    perkTitleRu: 'Сеть варп-стартов',
    perkDetailEn: 'Unlocks Instant Warp-Launch Network + 15% Fuel + 12% Thrust',
    perkDetailRu: 'Открывает мгновенные варп-старты + 15% к топливу + 12% к тяге',
    buildDurationS: 120,
    accentColor: '#38E59B',
    difficultyStars: 5,
    cost: PLANETS.titan.outpostCost,
    modifiers: {
      unlocksWarpNetwork: true,
      fuelCapacityMult: 0.15,
      engineThrustMult: 0.12,
    },
  },
};

export const STATION_LIST: StationBlueprint[] = [
  STATIONS.earth,
  STATIONS.moon,
  STATIONS.mars,
  STATIONS.venus,
  STATIONS.mercury,
  STATIONS.titan,
];

export function computeStationPerks(outposts: PlanetId[]): AggregatedStationPerks {
  const unique = new Set<PlanetId>(outposts);
  let fuelMult = 1.0;
  let thrustMult = 1.0;
  let miningYieldMult = 1.0;
  let heatLimitBonusK = 0;
  let coolingMult = 1.0;
  let jetpackMult = 1.0;
  let radarRangeMult = 1.0;
  let warpUnlocked = false;

  for (const planetId of unique) {
    const bp = STATIONS[planetId];
    if (!bp) continue;
    const m = bp.modifiers;
    fuelMult += m.fuelCapacityMult ?? 0;
    thrustMult += m.engineThrustMult ?? 0;
    miningYieldMult += m.miningYieldMult ?? 0;
    heatLimitBonusK += m.heatLimitBonusK ?? 0;
    coolingMult += m.coolingMult ?? 0;
    jetpackMult += m.jetpackMult ?? 0;
    radarRangeMult += m.radarRangeMult ?? 0;
    if (m.unlocksWarpNetwork) {
      warpUnlocked = true;
    }
  }

  return {
    fuelMult,
    thrustMult,
    miningYieldMult,
    heatLimitBonusK,
    coolingMult,
    jetpackMult,
    radarRangeMult,
    warpUnlocked,
  };
}
