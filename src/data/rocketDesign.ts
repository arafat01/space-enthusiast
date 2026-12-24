export type RocketLiveryId =
  | 'nasa_classic'
  | 'midnight_cyan'
  | 'royal_gold'
  | 'crimson_mars'
  | 'emerald_titan'
  | 'arctic_stealth'
  | 'solar_flare'
  | 'vaporwave'
  | 'apollo_silver'
  | 'racing_lime';

export type RocketNoseStyle = 'ogive' | 'needle' | 'retro_bulb' | 'hammerhead';
export type RocketFinStyle = 'delta' | 'swept' | 'twin_heavy' | 'ring_halo';
export type RocketBoosterStyle = 'retro_twin' | 'quad_pods' | 'aero_shroud' | 'sleek_heavy';
export type RocketPlumeId =
  | 'solar_orange'
  | 'plasma_cyan'
  | 'violet_ion'
  | 'emerald_fusion'
  | 'royal_gold';
export type RocketDecalId =
  | 'starburst'
  | 'stripes'
  | 'checkers'
  | 'lightning'
  | 'crescent'
  | 'crown';

export interface RocketDesign {
  name: string;
  liveryId: RocketLiveryId;
  noseStyle: RocketNoseStyle;
  finStyle: RocketFinStyle;
  boosterStyle: RocketBoosterStyle;
  plumeId: RocketPlumeId;
  decalId: RocketDecalId;
}

export interface RocketLiverySpec {
  readonly id: RocketLiveryId;
  readonly nameEn: string;
  readonly nameRu: string;
  readonly hullColor: string;
  readonly accentColor: string;
  readonly trimColor: string;
  readonly boosterColor: string;
  readonly metalness: number;
  readonly roughness: number;
}

export interface RocketPartStyleSpec<T extends string> {
  readonly id: T;
  readonly nameEn: string;
  readonly nameRu: string;
  readonly descEn: string;
  readonly descRu: string;
}

export interface RocketPlumeSpec {
  readonly id: RocketPlumeId;
  readonly nameEn: string;
  readonly nameRu: string;
  readonly outerColor: string;
  readonly innerColor: string;
  readonly lightColor: string;
}

export interface RocketDecalSpec {
  readonly id: RocketDecalId;
  readonly nameEn: string;
  readonly nameRu: string;
  readonly icon: string;
}

export const DEFAULT_ROCKET_DESIGN: RocketDesign = {
  name: 'Solaris I',
  liveryId: 'nasa_classic',
  noseStyle: 'ogive',
  finStyle: 'delta',
  boosterStyle: 'retro_twin',
  plumeId: 'solar_orange',
  decalId: 'stripes',
};

export const ROCKET_LIVERIES: RocketLiverySpec[] = [
  {
    id: 'nasa_classic',
    nameEn: 'NASA Classic',
    nameRu: 'Классика NASA',
    hullColor: '#F3F4F6',
    accentColor: '#FF5A26',
    trimColor: '#1E293B',
    boosterColor: '#E5E7EB',
    metalness: 0.25,
    roughness: 0.42,
  },
  {
    id: 'midnight_cyan',
    nameEn: 'Midnight Cyan',
    nameRu: 'Ночной циан',
    hullColor: '#111827',
    accentColor: '#2CE6FF',
    trimColor: '#0F172A',
    boosterColor: '#1F2937',
    metalness: 0.55,
    roughness: 0.3,
  },
  {
    id: 'royal_gold',
    nameEn: 'Royal Gold',
    nameRu: 'Королевское золото',
    hullColor: '#F5C542',
    accentColor: '#FEF3C7',
    trimColor: '#78350F',
    boosterColor: '#D99B1E',
    metalness: 0.78,
    roughness: 0.22,
  },
  {
    id: 'crimson_mars',
    nameEn: 'Crimson Mars',
    nameRu: 'Алый Марс',
    hullColor: '#B91C1C',
    accentColor: '#FDBA74',
    trimColor: '#1C1917',
    boosterColor: '#7F1D1D',
    metalness: 0.4,
    roughness: 0.35,
  },
  {
    id: 'emerald_titan',
    nameEn: 'Emerald Titan',
    nameRu: 'Изумруд Титана',
    hullColor: '#047857',
    accentColor: '#38E59B',
    trimColor: '#064E3B',
    boosterColor: '#10B981',
    metalness: 0.42,
    roughness: 0.34,
  },
  {
    id: 'arctic_stealth',
    nameEn: 'Arctic Stealth',
    nameRu: 'Арктический стелс',
    hullColor: '#CBD5E1',
    accentColor: '#38BDF8',
    trimColor: '#334155',
    boosterColor: '#94A3B8',
    metalness: 0.32,
    roughness: 0.48,
  },
  {
    id: 'solar_flare',
    nameEn: 'Solar Flare',
    nameRu: 'Солнечная вспышка',
    hullColor: '#EA580C',
    accentColor: '#FDE047',
    trimColor: '#431407',
    boosterColor: '#F97316',
    metalness: 0.45,
    roughness: 0.3,
  },
  {
    id: 'vaporwave',
    nameEn: 'Vaporwave 2099',
    nameRu: 'Синтвейв 2099',
    hullColor: '#4C1D95',
    accentColor: '#FF2A9D',
    trimColor: '#2CE6FF',
    boosterColor: '#6D28D9',
    metalness: 0.5,
    roughness: 0.28,
  },
  {
    id: 'apollo_silver',
    nameEn: 'Apollo Silver',
    nameRu: 'Серебро Аполлона',
    hullColor: '#D1D5DB',
    accentColor: '#2563EB',
    trimColor: '#111827',
    boosterColor: '#9CA3AF',
    metalness: 0.82,
    roughness: 0.2,
  },
  {
    id: 'racing_lime',
    nameEn: 'Racing Lime',
    nameRu: 'Гоночный лайм',
    hullColor: '#84CC16',
    accentColor: '#18181B',
    trimColor: '#ECFCCB',
    boosterColor: '#65A30D',
    metalness: 0.36,
    roughness: 0.32,
  },
];

export const ROCKET_NOSES: RocketPartStyleSpec<RocketNoseStyle>[] = [
  {
    id: 'ogive',
    nameEn: 'Classic Ogive',
    nameRu: 'Классический оживал',
    descEn: 'Balanced orbital fairing curve',
    descRu: 'Сбалансированный обтекатель',
  },
  {
    id: 'needle',
    nameEn: 'Needle Dart',
    nameRu: 'Игла-стрела',
    descEn: 'Razor-sharp supersonic spike nose',
    descRu: 'Сверхзвуковой заострённый нос',
  },
  {
    id: 'retro_bulb',
    nameEn: 'Retro Bulb',
    nameRu: 'Ретро-купол',
    descEn: '50s sci-fi bulbous command dome',
    descRu: 'Классический купол из фантастики 50-х',
  },
  {
    id: 'hammerhead',
    nameEn: 'Hammerhead',
    nameRu: 'Широкий отсек',
    descEn: 'Heavy-lift oversized payload shroud',
    descRu: 'Увеличенный грузовой обтекатель',
  },
];

export const ROCKET_FINS: RocketPartStyleSpec<RocketFinStyle>[] = [
  {
    id: 'delta',
    nameEn: 'Delta Wing',
    nameRu: 'Дельта-крыло',
    descEn: 'Classic triangular aerodynamic stabilizers',
    descRu: 'Классические треугольные стабилизаторы',
  },
  {
    id: 'swept',
    nameEn: 'Swept Sabre',
    nameRu: 'Стреловидные',
    descEn: 'Sleek raked fins for aggressive silhouettes',
    descRu: 'Спортивный стреловидный профиль',
  },
  {
    id: 'twin_heavy',
    nameEn: 'Heavy Block',
    nameRu: 'Тяжёлые опоры',
    descEn: 'Reinforced wide-chord structural fins',
    descRu: 'Усиленные широкие рули',
  },
  {
    id: 'ring_halo',
    nameEn: 'Ring Halo',
    nameRu: 'Кольцевой стабилизатор',
    descEn: 'Futuristic toroidal annular tail shroud',
    descRu: 'Футуристическое хвостовое кольцо',
  },
];

export const ROCKET_BOOSTERS: RocketPartStyleSpec<RocketBoosterStyle>[] = [
  {
    id: 'retro_twin',
    nameEn: 'Retro Twin SRBs',
    nameRu: 'Классические двойные',
    descEn: 'Iconic side-mounted twin solid boosters',
    descRu: 'Классические парные боковые ускорители',
  },
  {
    id: 'quad_pods',
    nameEn: 'Quad Pods',
    nameRu: 'Четыре модуля',
    descEn: 'Four compact radial booster pods',
    descRu: 'Четыре компактных боковых блока',
  },
  {
    id: 'aero_shroud',
    nameEn: 'Aero Shrouds',
    nameRu: 'Обтекаемые гондолы',
    descEn: 'Sculpted aerodynamic cowled boosters',
    descRu: 'Аэродинамические обтекаемые гондолы',
  },
  {
    id: 'sleek_heavy',
    nameEn: 'Heavy Cores',
    nameRu: 'Тяжёлые ступени',
    descEn: 'Tall Falcon-Heavy style side cores',
    descRu: 'Высокие боковые блоки тяжёлого класса',
  },
];

export const ROCKET_PLUMES: RocketPlumeSpec[] = [
  {
    id: 'solar_orange',
    nameEn: 'Solar Orange',
    nameRu: 'Солнечный огонь',
    outerColor: '#FF6B1A',
    innerColor: '#FFF3B0',
    lightColor: '#FF8C42',
  },
  {
    id: 'plasma_cyan',
    nameEn: 'Plasma Cyan',
    nameRu: 'Плазменный циан',
    outerColor: '#06B6D4',
    innerColor: '#E0F2FE',
    lightColor: '#2CE6FF',
  },
  {
    id: 'violet_ion',
    nameEn: 'Violet Ion',
    nameRu: 'Фиолетовый ион',
    outerColor: '#8B5CF6',
    innerColor: '#F5D0FE',
    lightColor: '#C084FC',
  },
  {
    id: 'emerald_fusion',
    nameEn: 'Emerald Fusion',
    nameRu: 'Изумрудный синтез',
    outerColor: '#10B981',
    innerColor: '#D1FAE5',
    lightColor: '#38E59B',
  },
  {
    id: 'royal_gold',
    nameEn: 'Royal Gold',
    nameRu: 'Золотое сияние',
    outerColor: '#F59E0B',
    innerColor: '#FEF9C3',
    lightColor: '#FDE047',
  },
];

export const ROCKET_DECALS: RocketDecalSpec[] = [
  { id: 'starburst', nameEn: 'Starburst', nameRu: 'Звезда', icon: '✦' },
  { id: 'stripes', nameEn: 'Mission Stripes', nameRu: 'Полосы миссии', icon: '≡' },
  { id: 'checkers', nameEn: 'Roll Checkers', nameRu: 'Шахматка', icon: '▦' },
  { id: 'lightning', nameEn: 'Volt Bolt', nameRu: 'Молния', icon: '⚡' },
  { id: 'crescent', nameEn: 'Lunar Arc', nameRu: 'Полумесяц', icon: '☾' },
  { id: 'crown', nameEn: 'Royal Crown', nameRu: 'Корона', icon: '♛' },
];

const LIVERY_MAP: Record<RocketLiveryId, RocketLiverySpec> = Object.fromEntries(
  ROCKET_LIVERIES.map((l) => [l.id, l])
) as Record<RocketLiveryId, RocketLiverySpec>;

const PLUME_MAP: Record<RocketPlumeId, RocketPlumeSpec> = Object.fromEntries(
  ROCKET_PLUMES.map((p) => [p.id, p])
) as Record<RocketPlumeId, RocketPlumeSpec>;

const NOSE_SET = new Set<string>(ROCKET_NOSES.map((n) => n.id));
const FIN_SET = new Set<string>(ROCKET_FINS.map((f) => f.id));
const BOOSTER_SET = new Set<string>(ROCKET_BOOSTERS.map((b) => b.id));
const DECAL_SET = new Set<string>(ROCKET_DECALS.map((d) => d.id));

export function getLiveryById(id: RocketLiveryId): RocketLiverySpec {
  return LIVERY_MAP[id] ?? ROCKET_LIVERIES[0];
}

export function getPlumeById(id: RocketPlumeId): RocketPlumeSpec {
  return PLUME_MAP[id] ?? ROCKET_PLUMES[0];
}

export function sanitizeRocketDesign(raw: unknown): RocketDesign {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_ROCKET_DESIGN };
  }
  const rec = raw as Record<string, unknown>;
  const rawName = typeof rec.name === 'string' ? rec.name.trim().slice(0, 22) : '';

  return {
    name: rawName.length > 0 ? rawName : DEFAULT_ROCKET_DESIGN.name,
    liveryId:
      typeof rec.liveryId === 'string' && rec.liveryId in LIVERY_MAP
        ? (rec.liveryId as RocketLiveryId)
        : DEFAULT_ROCKET_DESIGN.liveryId,
    noseStyle:
      typeof rec.noseStyle === 'string' && NOSE_SET.has(rec.noseStyle)
        ? (rec.noseStyle as RocketNoseStyle)
        : DEFAULT_ROCKET_DESIGN.noseStyle,
    finStyle:
      typeof rec.finStyle === 'string' && FIN_SET.has(rec.finStyle)
        ? (rec.finStyle as RocketFinStyle)
        : DEFAULT_ROCKET_DESIGN.finStyle,
    boosterStyle:
      typeof rec.boosterStyle === 'string' && BOOSTER_SET.has(rec.boosterStyle)
        ? (rec.boosterStyle as RocketBoosterStyle)
        : DEFAULT_ROCKET_DESIGN.boosterStyle,
    plumeId:
      typeof rec.plumeId === 'string' && rec.plumeId in PLUME_MAP
        ? (rec.plumeId as RocketPlumeId)
        : DEFAULT_ROCKET_DESIGN.plumeId,
    decalId:
      typeof rec.decalId === 'string' && DECAL_SET.has(rec.decalId)
        ? (rec.decalId as RocketDecalId)
        : DEFAULT_ROCKET_DESIGN.decalId,
  };
}

const SHIP_NAMES_EN: readonly string[] = [
  'Solaris I',
  'Star Skipper',
  'Comet Chaser',
  'Lunar Express',
  'Nova Voyager',
  'Orbit Flamingo',
  'Quasar Runner',
  'Titan Arrow',
  'Aether Falcon',
  'Helios Pride',
  'Nebula Dart',
  'Saturn Dream',
  'Cosmic Kettle',
  'Zenith Spear',
  'Apollo Dawn',
  'Gravity Dancer',
];

const SHIP_NAMES_RU: readonly string[] = [
  'Солярис-1',
  'Звёздный Прыгун',
  'Охотник Комет',
  'Лунный Экспресс',
  'Вояджер Нова',
  'Орбитальный Сокол',
  'Квазар-9',
  'Стрела Титана',
  'Восход Гелиоса',
  'Кометный Ветер',
  'Мечта Сатурна',
  'Рассвет Аполлона',
  'Зенит-2099',
  'Искра Марса',
  'Небесный Парус',
  'Космо-Комета',
];

export function getRandomShipName(lang: 'en' | 'ru'): string {
  const pool = lang === 'ru' ? SHIP_NAMES_RU : SHIP_NAMES_EN;
  const idx = Math.floor(Math.random() * pool.length);
  return pool[idx];
}
