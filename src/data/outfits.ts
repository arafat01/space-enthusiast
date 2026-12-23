export type OutfitAccessory =
  | 'none'
  | 'crown'
  | 'banana_stem'
  | 'duck_bill'
  | 'mohawk'
  | 'cat_ears'
  | 'frog_eyes'
  | 'top_hat'
  | 'pirate_hat'
  | 'knight_plume'
  | 'disco_orb'
  | 'nightcap'
  | 'chef_hat'
  | 'viking_horns'
  | 'flamingo_crest'
  | 'yeti_horns'
  | 'samurai_crest'
  | 'alien_antennae'
  | 'hazmat_filter'
  | 'stealth_fins';

export type OutfitId =
  | 'retro_nasa'
  | 'midnight_stealth'
  | 'golden_tycoon'
  | 'space_banana'
  | 'astro_duck'
  | 'cyberpunk_2099'
  | 'space_cat'
  | 'martian_frog'
  | 'tuxedo_gala'
  | 'cosmic_pirate'
  | 'star_knight'
  | 'disco_fever'
  | 'pajama_pilot'
  | 'orbit_chef'
  | 'space_viking'
  | 'neon_flamingo'
  | 'hazmat_squad'
  | 'arctic_yeti'
  | 'cyber_samurai'
  | 'alien_tourist';

export interface OutfitSpec {
  readonly id: OutfitId;
  readonly nameEn: string;
  readonly nameRu: string;
  readonly taglineEn: string;
  readonly taglineRu: string;
  readonly suitColor: string;
  readonly accentColor: string;
  readonly trimColor: string;
  readonly visorColor: string;
  readonly visorEmissive: string;
  readonly jetpackColor: string;
  readonly flameColor: string;
  readonly accessory: OutfitAccessory;
  readonly icon: string;
}

export type CharacterSizeId = 'tiny' | 'compact' | 'standard' | 'tall' | 'giant';

export interface CharacterSizeSpec {
  readonly id: CharacterSizeId;
  readonly nameEn: string;
  readonly nameRu: string;
  readonly subtitleEn: string;
  readonly subtitleRu: string;
  readonly scaleY: number;
  readonly scaleXZ: number;
  readonly headScale: number;
}

export interface PilotProfile {
  nickname: string;
  outfitId: OutfitId;
  sizeId: CharacterSizeId;
}

export const OUTFIT_CATALOG: OutfitSpec[] = [
  {
    id: 'retro_nasa',
    nameEn: 'Retro-NASA Classic',
    nameRu: 'Классика NASA',
    taglineEn: 'Apollo-grade white ceramic with vintage mission stripes.',
    taglineRu: 'Классический белый скафандр с оранжевыми полосами эпохи «Аполлона».',
    suitColor: '#F4F1EA',
    accentColor: '#FF5A26',
    trimColor: '#1E293B',
    visorColor: '#FFB020',
    visorEmissive: '#B45309',
    jetpackColor: '#D6D3CB',
    flameColor: '#38BDF8',
    accessory: 'none',
    icon: '🚀',
  },
  {
    id: 'midnight_stealth',
    nameEn: 'Midnight Ninja',
    nameRu: 'Ночной ниндзя',
    taglineEn: 'Radar-absorbent matte carbon with silent cyan thrusters.',
    taglineRu: 'Матовый карбон с тихими бирюзовыми двигателями.',
    suitColor: '#181C26',
    accentColor: '#2CE6FF',
    trimColor: '#0F172A',
    visorColor: '#2CE6FF',
    visorEmissive: '#0891B2',
    jetpackColor: '#11151E',
    flameColor: '#2CE6FF',
    accessory: 'stealth_fins',
    icon: '🥷',
  },
  {
    id: 'golden_tycoon',
    nameEn: '24K Billionaire',
    nameRu: 'Золотой магнат',
    taglineEn: 'Solid gold-plated hull and diamond-coated visor.',
    taglineRu: 'Позолоченный скафандр и алмазное стекло шлема.',
    suitColor: '#F5C542',
    accentColor: '#FFF3C4',
    trimColor: '#92400E',
    visorColor: '#E8F8FF',
    visorEmissive: '#7DD3FC',
    jetpackColor: '#D99B1E',
    flameColor: '#FDE047',
    accessory: 'crown',
    icon: '👑',
  },
  {
    id: 'space_banana',
    nameEn: 'Space Banana',
    nameRu: 'Космо-банан',
    taglineEn: '100% potassium-powered orbital aerodynamics.',
    taglineRu: '100% калиевая аэродинамика для полётов к звёздам.',
    suitColor: '#FFE135',
    accentColor: '#5C3A21',
    trimColor: '#FACC15',
    visorColor: '#FEF08A',
    visorEmissive: '#CA8A04',
    jetpackColor: '#713F12',
    flameColor: '#FDE047',
    accessory: 'banana_stem',
    icon: '🍌',
  },
  {
    id: 'astro_duck',
    nameEn: 'Space Duck',
    nameRu: 'Космо-утка',
    taglineEn: 'Quacking boldly where no waterfowl has flown before.',
    taglineRu: 'Крякает там, куда не долетала ни одна утка.',
    suitColor: '#FFD426',
    accentColor: '#FF6B1A',
    trimColor: '#FFFBEB',
    visorColor: '#38BDF8',
    visorEmissive: '#0284C7',
    jetpackColor: '#EA580C',
    flameColor: '#FB923C',
    accessory: 'duck_bill',
    icon: '🦆',
  },
  {
    id: 'cyberpunk_2099',
    nameEn: 'Cyberpunk 2099',
    nameRu: 'Киберпанк 2099',
    taglineEn: 'Neon overdrive armor straight from Orbital Night City.',
    taglineRu: 'Неоновая броня прямиком с орбитальных улиц будущего.',
    suitColor: '#1E1B3A',
    accentColor: '#FF2A9D',
    trimColor: '#2CE6FF',
    visorColor: '#2CE6FF',
    visorEmissive: '#06B6D4',
    jetpackColor: '#312E81',
    flameColor: '#FF2A9D',
    accessory: 'mohawk',
    icon: '⚡',
  },
  {
    id: 'space_cat',
    nameEn: 'Astro Kitty',
    nameRu: 'Котокосмонавт',
    taglineEn: 'Always lands upright on all four landing struts.',
    taglineRu: 'Всегда приземляется мягко на все четыре опоры.',
    suitColor: '#F2ECF5',
    accentColor: '#FF7AA2',
    trimColor: '#C084FC',
    visorColor: '#FDA4AF',
    visorEmissive: '#E11D48',
    jetpackColor: '#E9D5FF',
    flameColor: '#F472B6',
    accessory: 'cat_ears',
    icon: '🐱',
  },
  {
    id: 'martian_frog',
    nameEn: 'Martian Frog',
    nameRu: 'Космо-лягушка',
    taglineEn: 'Built for giant leaps across low-gravity craters.',
    taglineRu: 'Создан для гигантских прыжков по лунным кратерам.',
    suitColor: '#4CD964',
    accentColor: '#1E7A38',
    trimColor: '#BBF7D0',
    visorColor: '#BEF264',
    visorEmissive: '#65A30D',
    jetpackColor: '#166534',
    flameColor: '#4ADE80',
    accessory: 'frog_eyes',
    icon: '🐸',
  },
  {
    id: 'tuxedo_gala',
    nameEn: 'Orbital Tuxedo',
    nameRu: 'Фрак на орбите',
    taglineEn: 'Black-tie elegance for first contact ceremonies.',
    taglineRu: 'Строгий дресс-код для торжественной высадки на Луну.',
    suitColor: '#151822',
    accentColor: '#F8FAFC',
    trimColor: '#E11D48',
    visorColor: '#CBD5E1',
    visorEmissive: '#475569',
    jetpackColor: '#0F172A',
    flameColor: '#F43F5E',
    accessory: 'top_hat',
    icon: '🎩',
  },
  {
    id: 'cosmic_pirate',
    nameEn: 'Cosmic Pirate',
    nameRu: 'Космический пират',
    taglineEn: 'Plundering rare solar crystals across seven moons.',
    taglineRu: 'Охотник за редкими кристаллами на всех планетах.',
    suitColor: '#9E1F28',
    accentColor: '#4A2E1B',
    trimColor: '#F5B731',
    visorColor: '#FDE68A',
    visorEmissive: '#B45309',
    jetpackColor: '#451A03',
    flameColor: '#F59E0B',
    accessory: 'pirate_hat',
    icon: '🏴‍☠️',
  },
  {
    id: 'star_knight',
    nameEn: 'Star Knight',
    nameRu: 'Звёздный рыцарь',
    taglineEn: 'Polished titanium plate forged for deep-space quests.',
    taglineRu: 'Полированная титановая броня для покорителей космоса.',
    suitColor: '#C9D3DF',
    accentColor: '#2563EB',
    trimColor: '#1E3A8A',
    visorColor: '#EF4444',
    visorEmissive: '#B91C1C',
    jetpackColor: '#64748B',
    flameColor: '#60A5FA',
    accessory: 'knight_plume',
    icon: '🛡️',
  },
  {
    id: 'disco_fever',
    nameEn: 'Disco 1979',
    nameRu: 'Диско 70-х',
    taglineEn: 'Funky zero-gravity grooves with mirrorball flair.',
    taglineRu: 'Танцы в невесомости под сияние диско-шара.',
    suitColor: '#7C3AED',
    accentColor: '#E2E8F0',
    trimColor: '#F472B6',
    visorColor: '#FFD972',
    visorEmissive: '#D97706',
    jetpackColor: '#5B21B6',
    flameColor: '#E879F9',
    accessory: 'disco_orb',
    icon: '🪩',
  },
  {
    id: 'pajama_pilot',
    nameEn: 'Pajama Pilot',
    nameRu: 'Пижамный пилот',
    taglineEn: 'Cozy fleece suit for five-more-minutes orbital naps.',
    taglineRu: 'Уютная пижама для самых спокойных перелётов.',
    suitColor: '#7DD3FC',
    accentColor: '#334155',
    trimColor: '#FEF08A',
    visorColor: '#E0F2FE',
    visorEmissive: '#38BDF8',
    jetpackColor: '#475569',
    flameColor: '#93C5FD',
    accessory: 'nightcap',
    icon: '😴',
  },
  {
    id: 'orbit_chef',
    nameEn: 'Zero-G Chef',
    nameRu: 'Шеф в невесомости',
    taglineEn: 'Serving Michelin-star freeze-dried cuisine on Mars.',
    taglineRu: 'Готовит лучшие космические блюда даже на Марсе.',
    suitColor: '#FAFAFA',
    accentColor: '#EF4444',
    trimColor: '#1F2937',
    visorColor: '#FDE68A',
    visorEmissive: '#D97706',
    jetpackColor: '#DC2626',
    flameColor: '#FB923C',
    accessory: 'chef_hat',
    icon: '👨‍🍳',
  },
  {
    id: 'space_viking',
    nameEn: 'Cosmic Viking',
    nameRu: 'Космо-викинг',
    taglineEn: 'Fearless explorer sailing the solar wind to Titan.',
    taglineRu: 'Бесстрашный исследователь, идущий под солнечным ветром.',
    suitColor: '#475569',
    accentColor: '#A16207',
    trimColor: '#CBD5E1',
    visorColor: '#7DD3FC',
    visorEmissive: '#0284C7',
    jetpackColor: '#78350F',
    flameColor: '#38BDF8',
    accessory: 'viking_horns',
    icon: '🪓',
  },
  {
    id: 'neon_flamingo',
    nameEn: 'Neon Flamingo',
    nameRu: 'Розовый фламинго',
    taglineEn: 'Maximum tropical style visible from orbit.',
    taglineRu: 'Яркий тропический стиль, заметный даже с орбиты.',
    suitColor: '#FF4D94',
    accentColor: '#14B8A6',
    trimColor: '#FDF2F8',
    visorColor: '#5EEAD4',
    visorEmissive: '#0D9488',
    jetpackColor: '#0F766E',
    flameColor: '#FF4D94',
    accessory: 'flamingo_crest',
    icon: '🦩',
  },
  {
    id: 'hazmat_squad',
    nameEn: 'Bio-Hazmat',
    nameRu: 'Химзащита',
    taglineEn: 'Reinforced acid-proof seals tailored for Venus gales.',
    taglineRu: 'Усиленная защита от кислотных бурь Венеры.',
    suitColor: '#D9F99D',
    accentColor: '#18181B',
    trimColor: '#EAB308',
    visorColor: '#4ADE80',
    visorEmissive: '#16A34A',
    jetpackColor: '#27272A',
    flameColor: '#A3E635',
    accessory: 'hazmat_filter',
    icon: '☢️',
  },
  {
    id: 'arctic_yeti',
    nameEn: 'Space Yeti',
    nameRu: 'Космо-йети',
    taglineEn: 'Ultra-insulated snowsuit built for Titan cryo-storms.',
    taglineRu: 'Тёплый полярный костюм для ледяных бурь Титана.',
    suitColor: '#F1F5F9',
    accentColor: '#38BDF8',
    trimColor: '#94A3B8',
    visorColor: '#BAE6FD',
    visorEmissive: '#0284C7',
    jetpackColor: '#0284C7',
    flameColor: '#7DD3FC',
    accessory: 'yeti_horns',
    icon: '❄️',
  },
  {
    id: 'cyber_samurai',
    nameEn: 'Shogun Orbit',
    nameRu: 'Космо-самурай',
    taglineEn: 'Precision crimson armor forged for disciplined landings.',
    taglineRu: 'Алые доспехи для безупречно точных посадок.',
    suitColor: '#B91C1C',
    accentColor: '#111827',
    trimColor: '#FBBF24',
    visorColor: '#FBBF24',
    visorEmissive: '#B45309',
    jetpackColor: '#1F2937',
    flameColor: '#F59E0B',
    accessory: 'samurai_crest',
    icon: '⛩️',
  },
  {
    id: 'alien_tourist',
    nameEn: 'Alien Tourist',
    nameRu: 'Инопланетный турист',
    taglineEn: 'Just visiting the Solar System for souvenir rocks.',
    taglineRu: 'Залетел в Солнечную систему за сувенирными кристаллами.',
    suitColor: '#0D9488',
    accentColor: '#FB923C',
    trimColor: '#FEF08A',
    visorColor: '#A3E635',
    visorEmissive: '#4D7C0F',
    jetpackColor: '#EA580C',
    flameColor: '#A3E635',
    accessory: 'alien_antennae',
    icon: '👽',
  },
];

export const CHARACTER_SIZES: CharacterSizeSpec[] = [
  {
    id: 'tiny',
    nameEn: 'Tiny Bean',
    nameRu: 'Малыш-боб',
    subtitleEn: 'Mini hero, giant helmet',
    subtitleRu: 'Крошечный пилот, большой шлем',
    scaleY: 0.68,
    scaleXZ: 0.84,
    headScale: 1.24,
  },
  {
    id: 'compact',
    nameEn: 'Compact',
    nameRu: 'Компактный',
    subtitleEn: 'Nimble & low-profile',
    subtitleRu: 'Ловкий и компактный',
    scaleY: 0.85,
    scaleXZ: 0.94,
    headScale: 1.1,
  },
  {
    id: 'standard',
    nameEn: 'Standard',
    nameRu: 'Стандарт',
    subtitleEn: 'Classic explorer proportions',
    subtitleRu: 'Классические пропорции',
    scaleY: 1.0,
    scaleXZ: 1.0,
    headScale: 1.0,
  },
  {
    id: 'tall',
    nameEn: 'Tall Lanky',
    nameRu: 'Долговязый',
    subtitleEn: 'Long strides, high view',
    subtitleRu: 'Длинный шаг, высокий рост',
    scaleY: 1.2,
    scaleXZ: 0.88,
    headScale: 0.94,
  },
  {
    id: 'giant',
    nameEn: 'Absolute Unit',
    nameRu: 'Гигант-крепыш',
    subtitleEn: 'Heavy-duty chonky legend',
    subtitleRu: 'Могучий космический богатырь',
    scaleY: 1.32,
    scaleXZ: 1.26,
    headScale: 1.04,
  },
];

export const DEFAULT_PILOT_PROFILE: PilotProfile = {
  nickname: 'Star Hopper',
  outfitId: 'retro_nasa',
  sizeId: 'standard',
};

const OUTFIT_MAP: Record<OutfitId, OutfitSpec> = Object.fromEntries(
  OUTFIT_CATALOG.map((o) => [o.id, o])
) as Record<OutfitId, OutfitSpec>;

const SIZE_MAP: Record<CharacterSizeId, CharacterSizeSpec> = Object.fromEntries(
  CHARACTER_SIZES.map((s) => [s.id, s])
) as Record<CharacterSizeId, CharacterSizeSpec>;

export function isValidOutfitId(value: unknown): value is OutfitId {
  return typeof value === 'string' && value in OUTFIT_MAP;
}

export function isValidCharacterSizeId(value: unknown): value is CharacterSizeId {
  return typeof value === 'string' && value in SIZE_MAP;
}

export function getOutfitById(id: OutfitId): OutfitSpec {
  return OUTFIT_MAP[id] ?? OUTFIT_CATALOG[0];
}

export function getSizeById(id: CharacterSizeId): CharacterSizeSpec {
  return SIZE_MAP[id] ?? CHARACTER_SIZES[2];
}

const CALLSIGNS_EN: readonly string[] = [
  'Captain Noodle',
  'Astro Duck',
  'Orbit Muffin',
  'Moon Waffle',
  'Zero-G Pickle',
  'Comet Biscuit',
  'Turbo Spud',
  'Cosmic Nacho',
  'Lunar Sprout',
  'Major Pancake',
  'Starlight Taco',
  'Nebula Nugget',
  'Crater Hopper',
  'Rocket Marshmallow',
  'Plasma Pretzel',
  'Solar Flamingo',
];

const CALLSIGNS_RU: readonly string[] = [
  'Капитан Пельмень',
  'Космо-Утка',
  'Орбитальный Пончик',
  'Лунный Блинок',
  'Турбо-Кактус',
  'Звёздный Пряник',
  'Кометный Сухарик',
  'Майор Вафля',
  'Невесомый Огурец',
  'Кратерный Прыгун',
  'Плазменный Кот',
  'Гагарин-Банан',
  'Солнечный Фламинго',
  'Титан-Пирожок',
  'Марсианский Ёжик',
  'Космо-Зефирка',
];

export function getRandomCallsign(lang: 'en' | 'ru'): string {
  const pool = lang === 'ru' ? CALLSIGNS_RU : CALLSIGNS_EN;
  const idx = Math.floor(Math.random() * pool.length);
  return pool[idx];
}
