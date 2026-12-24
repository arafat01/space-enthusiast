import type { PlanetId, ResourceId } from '../types/game';

export interface DeployedRobotState {
  planetId: PlanetId;
  deployedAt: number;
  exploreElapsedS: number;
  discoveredCount: number; // 1..6
  unreadFacts: number;
}

export interface PlanetRobotBlueprint {
  readonly planetId: PlanetId;
  readonly code: string;
  readonly nameEn: string;
  readonly nameRu: string;
  readonly roleEn: string;
  readonly roleRu: string;
  readonly bodyColor: string;
  readonly accentColor: string;
  readonly eyeGlowColor: string;
  readonly cost: Partial<Record<ResourceId, number>>;
  readonly discoveryIntervalS: number;
  readonly factsEn: readonly string[];
  readonly factsRu: readonly string[];
}

export const ROBOT_CATALOG: Record<PlanetId, PlanetRobotBlueprint> = {
  earth: {
    planetId: 'earth',
    code: 'BOT-E1',
    nameEn: 'Sprout',
    nameRu: 'Росток',
    roleEn: 'Biosphere & atmospheric weather scout',
    roleRu: 'Разведчик биосферы и земной атмосферы',
    bodyColor: '#EAB308',
    accentColor: '#38E59B',
    eyeGlowColor: '#2CE6FF',
    cost: {},
    discoveryIntervalS: 28,
    factsEn: [
      'Earth is the only known world where liquid water flows stably across the surface, covering 71% of the planet.',
      'Earth’s magnetic field acts like an invisible shield, deflecting charged solar wind particles into glowing polar auroras.',
      'Our planet spins at roughly 1,670 km/h at the equator while orbiting the Sun at nearly 30 kilometers every single second.',
      'Earth’s atmosphere extends hundreds of kilometers upward, yet 99% of its air mass sits within the lowest 30 kilometers.',
      'Tectonic plates continuously recycle Earth’s crust, raising mountain chains and regulating the global carbon cycle over millions of years.',
      'Earth’s unusually large Moon stabilizes our 23.5° axial tilt, keeping seasons steady enough for complex life to thrive.',
    ],
    factsRu: [
      'Земля — единственный известный мир со стабильной жидкой водой на поверхности, покрывающей 71% планеты.',
      'Магнитное поле Земли работает как невидимый щит, отклоняя солнечный ветер и зажигая полярные сияния.',
      'Наша планета вращается на экваторе со скоростью около 1 670 км/ч и летит вокруг Солнца почти по 30 км в секунду.',
      'Атмосфера Земли тянется на сотни километров вверх, но 99% всего воздуха сосредоточено в нижних 30 километрах.',
      'Тектонические плиты непрерывно обновляют земную кору, поднимая горные хребты и регулируя климат миллионы лет.',
      'Необычно крупная Луна стабилизирует наклон земной оси (23,5°), сохраняя предсказуемую смену времён года.',
    ],
  },
  moon: {
    planetId: 'moon',
    code: 'BOT-L2',
    nameEn: 'Crater',
    nameRu: 'Кратер',
    roleEn: 'Regolith core sampler & lunar seismologist',
    roleRu: 'Исследователь реголита и лунотрясений',
    bodyColor: '#CBD5E1',
    accentColor: '#2CE6FF',
    eyeGlowColor: '#38BDF8',
    cost: { he3: 4 },
    discoveryIntervalS: 28,
    factsEn: [
      'With no wind or rain on the airless Moon, astronaut bootprints pressed into lunar dust can remain intact for millions of years.',
      'Lunar gravity is only 1/6th of Earth’s, allowing an astronaut in a heavy spacesuit to bound cleanly across craters.',
      'Because the Moon is tidally locked to Earth, the same familiar hemisphere always faces our home sky.',
      'Surface temperatures swing wildly from +120 °C in direct lunar noon to −170 °C during the two-week lunar night.',
      'Permanently shadowed craters near the lunar poles trap ancient water ice that never sees a single ray of sunlight.',
      'The Moon is slowly drifting away from Earth by about 3.8 centimeters every year due to ocean tidal friction.',
    ],
    factsRu: [
      'Из-за отсутствия ветра и дождей следы астронавтов в лунной пыли могут сохраняться нетронутыми миллионы лет.',
      'Гравитация на Луне в 6 раз слабее земной, поэтому даже в тяжёлом скафандре можно легко перепрыгивать кратеры.',
      'Луна находится в приливном захвате с Землёй, поэтому с нашей планеты всегда видна одна и та же её сторона.',
      'Температура на поверхности скачет от +120 °C в лунный полдень до −170 °C во время двухнедельной лунной ночи.',
      'В вечно затенённых кратерах у лунных полюсов хранится древний водяной лёд, не видевший солнечных лучей.',
      'Из-за приливного трения земных океанов Луна медленно удаляется от Земли примерно на 3,8 сантиметра каждый год.',
    ],
  },
  mars: {
    planetId: 'mars',
    code: 'BOT-M3',
    nameEn: 'Rusty',
    nameRu: 'Рыжик',
    roleEn: 'Canyon geologist & dust-devil tracker',
    roleRu: 'Геолог каньонов и охотник за пылевыми вихрями',
    bodyColor: '#EA580C',
    accentColor: '#FDE047',
    eyeGlowColor: '#38E59B',
    cost: { feIce: 5 },
    discoveryIntervalS: 28,
    factsEn: [
      'Mars gets its signature rusty red color from iron oxide dust blanketing its rocky plains and ancient riverbeds.',
      'Olympus Mons on Mars towers nearly 22 kilometers high — almost three times the height of Mount Everest.',
      'A Martian day, called a sol, lasts 24 hours and 39 minutes — remarkably close to a day back on Earth.',
      'Valles Marineris is a colossal canyon system stretching over 4,000 kilometers, long enough to span an entire continent.',
      'Fine red dust in Mars’s thin carbon-dioxide sky scatters light backward, creating hauntingly blue sunsets at dusk.',
      'Planet-wide dust storms on Mars can engulf the entire globe for weeks, though the thin air carries far less force than Earth gales.',
    ],
    factsRu: [
      'Характерный ржаво-красный цвет Марсу придаёт пыль из оксида железа, покрывающая скалы и древние русла рек.',
      'Вулкан Олимп на Марсе возвышается почти на 22 километра — это почти в три раза выше земного Эвереста.',
      'Марсианские сутки (сол) длятся 24 часа и 39 минут — удивительно близко к привычным земным суткам.',
      'Долина Маринера — гигантский каньон длиной более 4 000 километров, способный пересечь целый континент.',
      'Мелкая красная пыль в разреженном небе Марса рассеивает свет так, что закаты там имеют загадочный голубой оттенок.',
      'Глобальные пылевые бури способны накрыть весь Марс на недели, хотя из-за тонкого воздуха их напор слабее земных ураганов.',
    ],
  },
  venus: {
    planetId: 'venus',
    code: 'BOT-V4',
    nameEn: 'Cinder',
    nameRu: 'Искорка',
    roleEn: 'High-pressure thermal & cloud-deck probe',
    roleRu: 'Сверхпрочный зонд высокого давления и облаков',
    bodyColor: '#F59E0B',
    accentColor: '#EF4444',
    eyeGlowColor: '#FEF08A',
    cost: { sul: 5 },
    discoveryIntervalS: 28,
    factsEn: [
      'Venus is the hottest planet in the Solar System (~465 °C), hotter even than Mercury due to a runaway greenhouse effect.',
      'Venus spins backward compared to almost every other planet, meaning the Sun rises in the west and sets in the east.',
      'A single rotation of Venus takes 243 Earth days — longer than the 225 Earth days it takes to orbit the Sun!',
      'Surface atmospheric pressure on Venus is 92 times Earth’s — equivalent to diving nearly 900 meters beneath the ocean.',
      'Upper Venusian clouds whip around the planet in just four Earth days, driven by fierce super-rotating sulfuric gales.',
      'Bright reflective cloud decks make Venus the brightest natural object in Earth’s night sky after the Moon.',
    ],
    factsRu: [
      'Венера — самая горячая планета Солнечной системы (~465 °C): парниковый эффект разогревает её сильнее Меркурия.',
      'Венера вращается в обратную сторону, поэтому Солнце там восходит на западе и заходит на востоке.',
      'Один оборот Венеры вокруг своей оси длится 243 земных дня — дольше, чем её год длиной в 225 дней!',
      'Давление у поверхности Венеры в 92 раза выше земного — как на глубине почти 900 метров в океане.',
      'Верхние облака Венеры облетают всю планету всего за четыре земных дня благодаря сверхвращению атмосферы.',
      'Плотный отражающий слой облаков делает Венеру самым ярким объектом на ночном небе Земли после Луны.',
    ],
  },
  mercury: {
    planetId: 'mercury',
    code: 'BOT-H5',
    nameEn: 'Helios',
    nameRu: 'Гелиос',
    roleEn: 'Solar-shielded metallic core surveyor',
    roleRu: 'Термостойкий геолог металлического ядра',
    bodyColor: '#94A3B8',
    accentColor: '#FFB020',
    eyeGlowColor: '#FDE047',
    cost: { ti: 5 },
    discoveryIntervalS: 28,
    factsEn: [
      'Mercury races around the Sun at 47 km/s, completing an entire year in just 88 Earth days.',
      'A massive iron-nickel core makes up nearly 85% of Mercury’s radius — the densest metallic heart of any planet.',
      'With virtually no atmosphere to hold heat, Mercury plunges from +430 °C on its sunlit side to −180 °C at night.',
      'From Mercury’s surface, the Sun looks nearly three times wider and shines up to eleven times brighter than on Earth.',
      'As Mercury’s huge iron core slowly cooled and shrank, its crust wrinkled into giant cliff scarps up to 3 kilometers tall.',
      'Even closest to the Sun, deep polar craters stay permanently dark and harbor frozen water ice beneath insulating dust.',
    ],
    factsRu: [
      'Меркурий мчится вокруг Солнца со скоростью 47 км/с, совершая полный оборот всего за 88 земных дней.',
      'Гигантское железо-никелевое ядро занимает почти 85% радиуса Меркурия — самое массивное относительно размеров планеты.',
      'Без атмосферы температура на Меркурии падает с +430 °C на дневной стороне до −180 °C на ночной.',
      'С поверхности Меркурия Солнце кажется почти в три раза больше и светит до одиннадцати раз ярче, чем на Земле.',
      'Остывая и сжимаясь, ядро Меркурия покрыло планету гигантскими складками-обрывами высотой до 3 километров.',
      'Даже вблизи Солнца на дне вечно тёмных полярных кратеров Меркурия под слоем пыли сохраняется водяной лёд.',
    ],
  },
  titan: {
    planetId: 'titan',
    code: 'BOT-T6',
    nameEn: 'Frosty',
    nameRu: 'Снежок',
    roleEn: 'Cryogenic methane lake & haze explorer',
    roleRu: 'Исследователь метановых озёр и оранжевой дымки',
    bodyColor: '#0D9488',
    accentColor: '#38E59B',
    eyeGlowColor: '#67E8F9',
    cost: { ch4: 6 },
    discoveryIntervalS: 28,
    factsEn: [
      'Titan is the only moon in the Solar System with a thick nitrogen atmosphere — denser at the surface than Earth’s!',
      'Rivers, rainclouds, and vast seas on Titan are filled not with water, but with super-cold liquid methane and ethane at −179 °C.',
      'Because Titan has weak gravity (0.14g) and dense air, a human wearing strap-on wings could flap and fly like a bird.',
      'Titan is larger than the planet Mercury, making it Saturn’s largest moon and the second largest in our Solar System.',
      'Rocks and pebbles scattered across Titan’s plains are actually solid water ice frozen as hard as granite.',
      'Golden organic haze high in Titan’s sky is forged when sunlight splits methane molecules, resembling early pre-life Earth.',
    ],
    factsRu: [
      'Титан — единственный спутник с плотной азотной атмосферой, которая у поверхности даже гуще земной!',
      'Реки, дожди и моря Титана состоят не из воды, а из ледяного жидкого метана и этана при температуре −179 °C.',
      'Из-за слабой гравитации (0,14g) и плотного воздуха человек с крыльями смог бы взлететь на Титане как птица.',
      'Титан крупнее планеты Меркурий — это крупнейший спутник Сатурна и второй по величине в Солнечной системе.',
      'Камни и валуны на равнинах Титана на самом деле состоят из водяного льда, промёрзшего до твёрдости гранита.',
      'Золотистая органическая дымка в небе Титана рождается под солнечным светом и напоминает древнюю молодую Землю.',
    ],
  },
};

export const ROBOT_LIST: PlanetRobotBlueprint[] = [
  ROBOT_CATALOG.earth,
  ROBOT_CATALOG.moon,
  ROBOT_CATALOG.mars,
  ROBOT_CATALOG.venus,
  ROBOT_CATALOG.mercury,
  ROBOT_CATALOG.titan,
];
