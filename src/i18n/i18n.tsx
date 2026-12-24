import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { DIFFICULTIES } from '../data/difficulty';
import { PLANETS, RESOURCE_META } from '../data/planets';
import { UPGRADE_CATALOG } from '../data/upgrades';
import type {
  DifficultyId,
  FailureReport,
  HudAlert,
  PlanetId,
  ResourceId,
  UpgradeKey,
} from '../types/game';

export type Lang = 'en' | 'ru';

const LANG_STORAGE_KEY = 'space_enthusiast_lang_v1';

function loadInitialLang(): Lang {
  if (typeof window === 'undefined' || !window.localStorage) return 'en';
  try {
    const stored = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (stored === 'ru' || stored === 'en') return stored;
  } catch {
    // Ignore storage read errors
  }
  return 'en';
}

// Lightweight global store so LanguageSwitcher stays synchronized everywhere,
// both inside and outside an explicit <LanguageProvider>.
let globalLang: Lang = loadInitialLang();
const langListeners = new Set<(next: Lang) => void>();

function setGlobalLang(next: Lang): void {
  if (globalLang === next) return;
  globalLang = next;
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, next);
    } catch {
      // Ignore storage write errors
    }
  }
  for (const listener of langListeners) {
    listener(next);
  }
}

function subscribeLang(listener: (next: Lang) => void): () => void {
  langListeners.add(listener);
  return () => {
    langListeners.delete(listener);
  };
}

/* =========================================================================
   LOCALIZED DATA TABLES (Planets, Resources, Difficulties, Upgrades)
   ========================================================================= */

const PLANETS_RU: Record<
  PlanetId,
  { name: string; subtitle: string; weather: string; outpostName: string }
> = {
  earth: {
    name: 'Земля',
    subtitle: 'Родной космодром',
    weather: 'Ясно · Лёгкий ветер',
    outpostName: 'Космодром Земли',
  },
  moon: {
    name: 'Луна',
    subtitle: 'Безвоздушный мир кратеров',
    weather: 'Вакуум · Нет атмосферы',
    outpostName: 'Лунная база',
  },
  mars: {
    name: 'Марс',
    subtitle: 'Красная планета пыльных бурь',
    weather: 'Разреженный воздух · Порывы пыли',
    outpostName: 'Марсианская база',
  },
  venus: {
    name: 'Венера',
    subtitle: 'Сверхплотное огненное пекло',
    weather: 'Жара 740K · Кислотные ураганы',
    outpostName: 'Аэростат Венеры',
  },
  mercury: {
    name: 'Меркурий',
    subtitle: 'Опалённый Солнцем металлический мир',
    weather: 'Вакуум · Сильный солнечный жар',
    outpostName: 'Солнечная база Меркурия',
  },
  titan: {
    name: 'Титан',
    subtitle: 'Туманный метановый спутник Сатурна',
    weather: 'Плотная оранжевая дымка · Метановый дождь',
    outpostName: 'Крио-база Титана',
  },
};

const RESOURCES_RU: Record<ResourceId, { name: string; short: string }> = {
  he3: { name: 'Кристаллы гелия-3', short: 'He3' },
  feIce: { name: 'Железо-ледяные ядра', short: 'FeIce' },
  sul: { name: 'Серные кристаллы', short: 'Sul' },
  ti: { name: 'Титановая руда', short: 'Ti' },
  ch4: { name: 'Метановые крио-кристаллы', short: 'CH4' },
};

const DIFFICULTIES_RU: Record<DifficultyId, { label: string; subtitle: string }> = {
  easy: {
    label: 'Лёгкий — Кадет',
    subtitle:
      'Сильная стабилизация корабля, авто-торможение на [B], безопасный авто-парашют и контрольная точка перед посадкой.',
  },
  normal: {
    label: 'Средний — Исследователь',
    subtitle:
      'Сбалансированное управление, носовые тормозные двигатели на [B] (или разворот на 180°), полная погода на планетах.',
  },
  hard: {
    label: 'Сложный — Командир',
    subtitle:
      'Минимальная стабилизация, ручной разворот на 180° для торможения, ручные опоры [G], сильный ветер и строгая посадка.',
  },
};

const UPGRADES_RU: Record<
  UpgradeKey,
  {
    title: string;
    description: string;
    tiers: { name: string; summary: string }[];
  }
> = {
  fuel: {
    title: 'Топливные баки',
    description: 'Увеличивает запас топлива и дальность межпланетных перелётов.',
    tiers: [
      { name: 'Базовый сплавной бак', summary: '100 топлива (12 т)' },
      { name: 'Композитный крио-бак', summary: '160 топлива (18 т) — до Марса и Венеры' },
      { name: 'Тороидальный бак давления', summary: '240 топлива (26 т) — дальний космос' },
      { name: 'Квантовый шуго-бак', summary: '340 топлива (36 т) — вся Солнечная система' },
    ],
  },
  engines: {
    title: 'Двигатели и маневровые',
    description: 'Повышает тягу, экономичность, мощность торможения и манёвренность.',
    tiers: [
      { name: 'Керосиновый Mk-I', summary: '420 кН · Ve 600' },
      { name: 'Метановый с вектором Mk-II', summary: '500 кН · Ve 660 · 1.25× рули' },
      { name: 'Клиновоздушный Mk-III', summary: '590 кН · Ve 720 · 1.5× рули' },
      { name: 'Термоядерный факел', summary: '680 кН · Ve 780 · 1.8× рули' },
    ],
  },
  heatShield: {
    title: 'Теплозащита',
    description: 'Повышает предел нагрева и снижает жар атмосферы и Солнца для Венеры и Меркурия.',
    tiers: [
      { name: 'Углепластиковая обшивка', summary: 'Предел 1 100 K' },
      { name: 'Абляционный фенольный щит', summary: '1 750 K · Открывает Венеру и Меркурий' },
      { name: 'Керамо-титановая броня', summary: '2 400 K · −50% нагрева' },
      { name: 'Крио-отражающий корпус', summary: '3 200 K · −68% нагрева' },
    ],
  },
  radar: {
    title: 'Радар и навигация',
    description: 'Увеличивает дальность захвата планет и открывает лидар сквозь дымку.',
    tiers: [
      { name: 'Оптический нави-прицел', summary: 'Захват 8.5 км (Луна, Марс, Венера)' },
      { name: 'Дальний доплер-радар', summary: 'Захват 12.5 км (открывает Меркурий)' },
      { name: 'Сквозной лидар', summary: 'Захват 18.5 км (прямой захват Титана)' },
      { name: 'Квантовый прогноз-комплекс', summary: 'Захват 30 км по всей системе' },
    ],
  },
  landing: {
    title: 'Парашют и посадочные опоры',
    description: 'Усиленный купол, высокая стойкость к скорости раскрытия и мягкие амортизаторы.',
    tiers: [
      { name: 'Нейлоновый купол и стойки', summary: 'Базовый парашют и допуски посадки' },
      { name: 'Кевлар и гидравлика', summary: '+30% торможение купола · +20% запас удара' },
      { name: 'Сверхзвуковые ленты и актив-опоры', summary: '+56% торможение · +35% запас удара' },
      { name: 'Титановая сетка и магнито-подушки', summary: '+80% торможение · +50% запас удара' },
    ],
  },
};

/* =========================================================================
   TRANSLATION DICTIONARY (EN & RU)
   ========================================================================= */

const DICT: Record<Lang, Record<string, string>> = {
  en: {
    // Title & Modals
    'title.kicker': 'SPACE ENTHUSIAST · 3D AVIONICS',
    'title.heading': 'SPACE ENTHUSIAST',
    'title.tagline':
      'Launch rockets across 6 worlds, navigate by 3D radar, and explore on foot.',
    'title.worldsStats': '{worlds}/6 WORLDS · {outposts} OUTPOSTS',
    'title.selectDiff': 'DIFFICULTY',
    'title.continueMission': 'CONTINUE MISSION',
    'title.launchMission': 'LAUNCH MISSION',
    'title.walkthroughBtn': 'FLIGHT SCHOOL',
    'title.practiceLanding': 'MOON LANDING',
    'title.walkthroughNote': 'New pilot? Try the 1-min tour or practice a Moon landing!',
    'title.radarGuideBtn': '3D RADAR GUIDE',
    'title.activePad': 'PAD: {pad}',
    'title.resetSave': 'Reset',
    'title.customizePilot': 'Customize',

    // Failure Modal
    'fail.kicker': 'TELEMETRY LOSS · POST-MORTEM ANALYSIS',
    'fail.impactSpeed': 'IMPACT SPEED',
    'fail.landingTilt': 'LANDING TILT',
    'fail.peakTemp': 'PEAK HULL TEMP',
    'fail.tipKicker': 'FLIGHT DIRECTOR TIP',
    'fail.reassurance': 'Your collected resources, upgrades, and built Outposts are safely preserved.',
    'fail.retryCheckpoint': 'RETRY APPROACH CHECKPOINT',
    'fail.relaunchOutpost': 'FREE RELAUNCH ({pad})',
    'fail.hangar': 'HANGAR',

    // Discovery Banner
    'disc.victoryKicker': 'SPACE ENTHUSIAST EXPEDITION COMPLETE · TITAN CONQUERED',
    'disc.firstKicker': 'FIRST PLANETARY LANDING DISCOVERY',
    'disc.victoryTitle': 'VICTORY ON {planet}!',
    'disc.welcomeTitle': 'WELCOME TO {planet}',
    'disc.victorySub':
      'You mastered every world from Earth to Saturn’s hazy methane moon! Continue free-roam exploration, plant flags, or max out every Tier 4 upgrade.',
    'disc.defaultBonus': '+5 {res} First Discovery Science Bonus!',
    'disc.genericBonus': '+5 Expedition Science Bonus!',

    // Top Bar & Flight HUD
    'hud.targetTab': 'TARGET [TAB]',
    'hud.none': 'NONE',
    'hud.deepSpace': 'DEEP SPACE',
    'hud.vacuumSpace': 'Interplanetary Vacuum',
    'hud.paused': 'PAUSED',
    'hud.flightSchool': 'FLIGHT SCHOOL',
    'hud.hangar': 'HANGAR',
    'hud.cockpit': 'COCKPIT',
    'hud.chase': 'CHASE',
    'hud.radarGuide': 'GUIDE',
    'hud.menu': 'Menu',
    'hud.flightSequence': 'FLIGHT SEQUENCE',
    'hud.na': '(N/A)',

    // Checklist labels
    'step.launch': 'Launch',
    'step.gravity': 'Steer Up',
    'step.boosters': 'Drop Side Boosters',
    'step.fairing': 'Drop Nose Cone',
    'step.cruise': 'Radar Cruise',
    'step.brake': 'Hit Brakes',
    'step.chute': 'Parachute',
    'step.touchdown': 'Touchdown',

    // Live checklist cues
    'cue.prelaunch': 'Press [SPACE] or tap IGNITE LAUNCH to fire main core & side boosters.',
    'cue.launch': 'Liftoff! Climb straight through dense lower atmosphere.',
    'cue.gravity': 'Pitch gently with [W/A/S/D] toward your target diamond & radar cyan dot.',
    'cue.boostersEmpty': 'Side Boosters empty — press [X] to drop 12t of dead weight!',
    'cue.boostersDone': 'Side Boosters dropped cleanly. Continue climbing.',
    'cue.fairingReady': 'Thin air reached — press [F] to drop Nose Cone & unlock Parachute.',
    'cue.fairingDone': 'Nose Cone dropped. Proceed to space cruise.',
    'cue.cruiseFront': 'Center the Cyan Dot in the radar crosshair and press [Z] to glide & save fuel.',
    'cue.cruiseBehind': 'Target is behind you — turn toward the Hollow Amber Rim Arrow!',
    'cue.brakeHard': 'Flip 180° onto the ⊗ Retrograde icon and fire main engines to slow down!',
    'cue.brakeNormal': 'Hold [B] (Hit Brakes) for reverse thrusters, or flip 180° onto ⊗ & burn!',
    'cue.brakeEasy': 'Hold [B] (Hit Brakes) — autopilot flips around and slows you down!',
    'cue.chuteNoAtmo': '{planet} has NO air (vacuum) — skip Parachute, slow down with rockets!',
    'cue.chuteNeedFairing': 'Drop Nose Cone [F] first before opening Parachute [P]!',
    'cue.chuteReady': 'Slow below safe speed, then press [P] to open Parachute canopy.',
    'cue.touchdownLanded': 'Touchdown confirmed! Press [E] for Spacewalk (EVA) to mine crystals & build an Outpost.',
    'cue.touchdownLegsOn': 'Landing Legs locked! Stay upright (<15°) and ease down gently (<8 m/s).',
    'cue.touchdownLegsOff': 'Press [G] to deploy Landing Legs, stay upright, and touch down softly!',

    // Quick Controls Strip
    'ctrl.noseUpDown': 'Nose Up/Down',
    'ctrl.turnLR': 'Turn Left/Right',
    'ctrl.power': 'Power',
    'ctrl.cut0': 'Cut 0%',
    'ctrl.hitBrakes': 'Hit Brakes',
    'ctrl.cockpit': 'Cockpit',
    'ctrl.clickSkyMouse': 'Click Sky: Mouse Steer',
    'ctrl.mouseToggle': 'Toggle',
    'hud.mouseSteer': 'MOUSE [M]',
    'hud.mouseActivePill': 'MOUSE ACTIVE · [ESC] CURSOR',
    'hud.panelsBtn': 'HUD',
    'hud.panelsTitle': 'HUD PANELS',
    'hud.optChecklist': 'Flight Checklist [L]',
    'hud.optControls': 'Control Hints',
    'hud.optControlsHint': 'Auto-hides after learning',
    'hud.optPlanetLabels': 'Planet Sky Labels',
    'hud.optMinimalHud': 'Minimal HUD [V]',
    'hud.whisperLaunch': 'Launch',
    'hud.whisperExitEva': 'Exit',
    'hud.pilotLockerTip': 'Pilot Locker — Nickname, Outfit & Size',

    // Compact Telemetry & Switches
    'inst.pwrShort': 'PWR',
    'inst.fuelShort': 'FUEL',
    'inst.srbShort': 'SRB',
    'inst.heatShort': 'HEAT',
    'inst.spdShort': 'SPD',
    'sw.boostersShort': 'Boosters',
    'sw.coneShort': 'Cone',
    'sw.brakeShort': 'Brake',
    'sw.chuteShort': 'Chute',
    'sw.legsShort': 'Legs',
    'eva.mineShort': 'Mine',
    'eva.flagShort': 'Flag',
    'eva.outpostShort': 'Outpost',
    'eva.boardShort': 'Board',
    'eva.hangarShort': 'Hangar',
    'mobile.launch': 'LAUNCH',
    'mobile.eva': 'EXIT EVA',

    // Pilot Customizer Modal
    'pilot.kicker': 'CREW QUARTERS · PILOT LOCKER',
    'pilot.title': 'Astronaut Profile & Suit Locker',
    'pilot.callsignLabel': 'PILOT NICKNAME',
    'pilot.callsignPlaceholder': 'Enter callsign...',
    'pilot.randomBtn': 'Random Callsign',
    'pilot.sizeSection': 'CHARACTER SIZE',
    'pilot.outfitSection': 'SPACESUIT OUTFITS (20 STYLES)',
    'pilot.doneBtn': 'DONE — READY FOR LAUNCH',
    'pilot.dragHint': 'Drag to rotate 360° · Scroll to zoom',
    'pilot.resetView': 'Reset View',
    'pilot.autoSpin': 'Auto-Spin',
    'pilot.emotesTitle': 'TEST EMOTES [1–5]',

    // EVA Emotes
    'emote.peace': 'Peace',
    'emote.dance': 'Dance',
    'emote.wave': 'Wave',
    'emote.moonwalk': 'Moonwalk',
    'emote.flex': 'Flex',
    'emote.toast.peace': '✌️ Peace!',
    'emote.toast.dance': "🕺 Groovin'!",
    'emote.toast.wave': '👋 Hello Space!',
    'emote.toast.moonwalk': '🌙 Moonwalk!',
    'emote.toast.flex': '💪 Flex & Fireworks!',

    // Scenarios & Modes
    'mode.campaign': 'CAMPAIGN',
    'mode.freeflight': 'FREE FLIGHT',
    'diff.easyShort': 'Easy',
    'diff.normalShort': 'Normal',
    'diff.hardShort': 'Hard',
    'title.resumeLast': 'RESUME LAST MISSION',
    'title.startNew': 'START NEW GAME',
    'title.campaignTitle': 'Solar Expedition',
    'title.campaignDesc': 'Earth → Titan journey, mine minerals & build all 6 Space Stations.',
    'title.freeflightTitle': 'Free Flight (Sandbox)',
    'title.freeflightDesc': 'All Tier 4 upgrades & all 6 launchpads unlocked for free exploration.',
    'title.stationsBtn': 'Stations ({built}/6)',
    'title.savesBtn': 'Saved ({count})',
    'hud.stationsTip': 'Space Stations Blueprint & Showcase',
    'hud.savesTip': 'Saved Expeditions & Save Codes',

    // Live Station Construction HUD
    'build.building': 'BUILDING {station}',
    'build.stage1': 'Stage 1/4: Foundation',
    'build.stage2': 'Stage 2/4: Framework',
    'build.stage3': 'Stage 3/4: Modules',
    'build.stage4': 'Stage 4/4: Power-Up',
    'build.fastForward': '4× Fast-Forward',

    // Space Stations Modal
    'stations.kicker': 'INTERPLANETARY INFRASTRUCTURE',
    'stations.title': 'Space Stations · {built} / 6 Built',
    'stations.activePerks': 'ACTIVE PERKS',
    'stations.perkFuel': '+{pct}% Fuel',
    'stations.perkThrust': '+{pct}% Thrust',
    'stations.perkMining': '+{pct}% Mining',
    'stations.perkHeat': '+{k}K Heat',
    'stations.perkJetpack': '+{pct}% Jetpack',
    'stations.perkRadar': '+{pct}% Radar',
    'stations.perkWarp': 'Warp Network',
    'stations.statusBuilt': 'BUILT',
    'stations.statusBuilding': 'BUILDING {pct}%',
    'stations.statusReady': 'READY',
    'stations.statusLocked': 'LOCKED',
    'stations.whatGives': 'WHAT THIS STATION GIVES YOU',
    'stations.blueprintTitle': 'CONSTRUCTION BLUEPRINT',
    'stations.buildTime': 'Build time: {sec}s (4× fast-forward available)',
    'stations.instantHome': 'Home Command HQ — Operational from Day 1',
    'stations.freeSandbox': 'Free in Sandbox Mode',
    'stations.mineOn': 'Mine on {planet}',
    'stations.launchHere': 'LAUNCH FROM STATION',
    'stations.lockRadar': 'LOCK PLANET ON RADAR',
    'stations.close': 'CLOSE',

    // Save Manager Modal
    'saves.kicker': 'EXPEDITION ARCHIVE · MULTI-SLOT SAVES',
    'saves.title': 'Saved Expeditions & Run History',
    'saves.empty': 'No saved expeditions yet. Start a Solar Expedition or Free Flight!',
    'saves.activeBadge': 'ACTIVE',
    'saves.stationsStat': '{built}/6 Stations',
    'saves.landingsStat': '{count} Landings',
    'saves.locEva': '{planet} · EVA',
    'saves.locFlight': '{planet} · Flight',
    'saves.locSpace': 'Deep Space',
    'saves.resume': 'Resume',
    'saves.copyCode': 'Copy Code',
    'saves.copied': 'Copied!',
    'saves.delete': 'Delete',
    'saves.confirmDelete': 'Confirm?',
    'saves.cancel': 'Cancel',
    'saves.newCampaign': '+ New Campaign',
    'saves.newFreeFlight': '+ New Free Flight',
    'saves.importTitle': 'TRANSFER SAVE CODE (CROSS-DEVICE)',
    'saves.importPlaceholder': 'Paste SE2:... save code here',
    'saves.importBtn': 'Import & Load',
    'saves.importSuccess': 'Save imported and loaded!',
    'saves.importEmpty': 'Please paste a valid SE2:... code first.',

    // Ship Designer Workshop
    'ship.kicker': 'ORBITAL WORKSHOP · CUSTOM ROCKET',
    'ship.title': 'Spaceship Designer',
    'ship.nameLabel': 'SHIP NAME',
    'ship.namePlaceholder': 'Enter ship name...',
    'ship.randomName': 'Random Name',
    'ship.liverySection': 'HULL PAINT LIVERY (10)',
    'ship.noseSection': 'NOSE CONE STYLE (4)',
    'ship.finSection': 'TAIL FIN STYLE (4)',
    'ship.boosterSection': 'SIDE BOOSTER PACK (4)',
    'ship.plumeSection': 'EXHAUST PLUME COLOR (5)',
    'ship.decalSection': 'HULL EMBLEM / DECAL (6)',
    'ship.doneBtn': 'DONE — APPLY SHIP DESIGN',
    'ship.customizeBtn': 'Customize Ship',
    'hud.shipTip': 'Spaceship Workshop — Customize Paint, Nose, Fins & Plume',
    'title.shipBtn': 'Ship',

    // WALL-E Explorer Robots & Planet Facts
    'robots.kicker': 'AUTONOMOUS SCIENCE SCOUTS',
    'robots.title': 'Explorer Robots · {deployed} / 6 Deployed',
    'robots.factsFound': '{found} / 36 Facts Found',
    'robots.statusExploring': 'EXPLORING · {count}/6',
    'robots.statusNew': '+{count} NEW',
    'robots.statusReady': 'READY',
    'robots.statusNeedStation': 'BUILD STATION FIRST',
    'robots.patrollingNear': 'Patrolling near {station}',
    'robots.deployBtn': 'DEPLOY EXPLORER ROBOT',
    'robots.freeEarth': 'Free on Earth',
    'robots.freeSandbox': 'Free in Sandbox Mode',
    'robots.needStationHint':
      'Build {station} on {planet} first so this robot has a charging hub to patrol around!',
    'robots.factsTitle': 'DISCOVERED PLANET FACTS ({count} / 6)',
    'robots.factsEmpty': 'Deploy this robot to start roving around the station and logging fascinating planet facts!',
    'robots.scanning': '🔍 Exploring around station… next fact in {sec}s',
    'robots.allFound': '✨ All 6 planet facts discovered!',
    'robots.projectsTitle': 'PLANET PROJECTS ({built} / 3)',
    'robots.builtPlay': 'BUILT · PLAY ON PLANET',
    'robots.buildingLeft': '{pct}% · {time} left',
    'robots.unlockAfterFacts': 'Unlocks after all 6 facts',
    'robots.queuedNext': 'Queued next',
    'robots.instantBuild': 'Instant Build (Sandbox)',
    'eva.callBot': 'Call Bot',
    'eva.botOnTheWay': 'On the way...',
    'eva.botRolling': '{code} "{name}" is rolling over to you…',
    'eva.botStatusFacts': 'Scanning planet facts ({count}/6)',
    'eva.botStatusBuilding': 'Building {toy} · {time} left',
    'eva.botStatusAllReady': "All 3 attractions ready — let's play!",
    'eva.openBotMenu': 'Open Bot Menu',
    'hud.robotsTip': 'WALL-E Explorer Robots & Discovered Planet Facts',
    'title.robotsBtn': 'Bots ({deployed}/6)',

    // Telemetry Cluster
    'inst.power': 'POWER',
    'inst.cutZ': 'CUT [Z]',
    'inst.coreFuel': 'CORE FUEL',
    'inst.sideBoosters': 'SIDE BOOSTERS',
    'inst.dropped': 'DROPPED',
    'inst.shipHeat': 'SHIP HEAT',
    'inst.alt': 'ALT',
    'inst.climb': 'CLIMB',
    'inst.drift': 'DRIFT',
    'inst.tilt': 'TILT',

    // Tooltips
    'tip.prevTarget': 'Previous Target',
    'tip.nextTarget': 'Next Target',
    'tip.flightSchool': 'Open Interactive 9-Lesson Visual Flight School (pauses game)',
    'tip.hangar': 'Open Rocket Hangar to upgrade Fuel, Engines, Radar & Heat Shield',
    'tip.camera': 'Switch between Chase View and Inside Cockpit View [C]',
    'tip.touch': 'Toggle On-Screen Touch Controls',
    'tip.mouseSteer': 'Toggle Mouse Flight Steering — click 3D sky to lock mouse, ESC to unlock',
    'tip.mute': 'Mute Audio',
    'tip.unmute': 'Unmute Audio',
    'tip.radarGuide': 'Quick Reference: How to Read the 3D Radar [H]',
    'tip.menu': 'Return to Title Menu',
    'tip.power': 'Engine power — hold Shift/Ctrl to adjust, click the bar, or press Z to glide at 0%',
    'tip.cutZ': 'Cut engines to 0% [Z]',
    'tip.sideBoosters': 'Side Boosters — strap-on orange rockets that help you escape Earth. Press [X] to drop them once 0%!',
    'tip.shipHeat': 'Ship Heat — rises when entering thick air too fast or flying near the Sun. Upgrade Heat Shield in Hangar!',
    'tip.alt': 'Altitude above the nearest planet surface',
    'tip.climb': 'Climb / fall speed (m/s). Keep slower than -8 m/s when touching down!',
    'tip.drift': 'Sideways drift speed across the ground (m/s). Slow drift before landing.',
    'tip.tilt': 'Rocket tilt angle from straight upright (0° = vertical). Land under 16°!',
    'tip.launchCta': 'Ignite main engine & orange side boosters for liftoff [SPACE]',
    'tip.evaCta': 'Step outside as the astronaut [E] to mine crystals, plant your flag & build an Outpost',
    'tip.dropBoosters': "Drop the two empty orange side rockets [X] once their bar hits 0% so you don't waste fuel",
    'tip.dropFairing': 'Pop off the pointed Nose Cone [F] once in space — required to free your Parachute!',
    'tip.brake': 'Hold [B] to fire reverse braking thrusters when the outer radar ring turns Amber or Orange',
    'tip.chute': 'Open striped Parachute [P] in planets with air (does not work on airless Moon or Mercury!)',
    'tip.legs': 'Extend shock-absorbing Landing Legs [G] before touching down on any planet',

    // Stage Switches & Braking Banners
    'sw.igniteLaunch': '[SPACE] IGNITE LAUNCH',
    'sw.spacewalkEva': '[E] SPACEWALK (EVA)',
    'sw.dropBoosters': 'DROP SIDE BOOSTERS',
    'sw.dropFairing': 'DROP NOSE CONE',
    'sw.hitBrakes': 'HIT BRAKES',
    'sw.parachute': 'PARACHUTE',
    'sw.landingLegs': 'LANDING LEGS',
    'sw.armed': 'ARMED',
    'sw.emptyDrop': 'EMPTY — DROP!',
    'sw.burn': '{pct}% BURN',
    'sw.dropInSpace': 'DROP IN SPACE',
    'sw.sealed': 'SEALED',
    'sw.braking': 'BRAKING',
    'sw.holdToSlow': 'HOLD TO SLOW',
    'sw.ready': 'READY',
    'sw.open': 'OPEN',
    'sw.deploying': 'DEPLOYING',
    'sw.destroyed': 'DESTROYED',
    'sw.noAir': 'NO AIR',
    'sw.dropNoseConeFirst': 'DROP NOSE CONE FIRST',
    'sw.deployedLocked': 'DEPLOYED & LOCKED',
    'sw.stowed': 'STOWED',

    'banner.overshootHard': 'OVERSHOOT! FLIP 180° & FULL THROTTLE!',
    'banner.overshootAssist': 'OVERSHOOT! HOLD [B] MAX RETRO BURN!',
    'banner.brakeHard': 'BRAKE NOW — FLIP 180° TO ⊗ & THROTTLE',
    'banner.brakeAssist': 'BRAKE NOW — HOLD [B]',
    'banner.prepare': 'APPROACHING BRAKE GATE — CUT THROTTLE & PREPARE',

    // Cockpit Radar
    'radar.navTarget': 'NAV TARGET',
    'radar.noLock': 'NO LOCK',
    'radar.selectTarget': 'SELECT TARGET [TAB]',
    'radar.outOfRange': 'OUT OF RADAR RANGE',
    'radar.lockedOn': 'LOCKED',
    'radar.inFront': 'FRONT',
    'radar.behind': 'BEHIND',
    'radar.movingAway': 'AWAY',
    'hud.clickToLock': 'Click to lock radar on {planet}',
    'radar.dist': 'DIST',
    'radar.closeSpd': 'SPD',
    'radar.stopDist': 'STOP',
    'radar.zone.CRUISE': 'CRUISE',
    'radar.zone.PREPARE': 'PREPARE',
    'radar.zone.BRAKE_NOW': 'BRAKE!',
    'radar.zone.OVERSHOOT': 'OVERSHOOT',
    'radar.zone.APPROACH_SAFE': 'SAFE',
    'radar.hintHard': 'ALIGN ⊗ & BURN',
    'radar.hintNormal': 'HOLD [B] OR FLIP ⊗',
    'radar.hintEasy': 'HOLD [B] AUTO-BRAKE',
    'radar.guideTitle': 'How to Read the 3D Radar',
    'unit.m': 'm',
    'unit.km': 'km',
    'unit.ms': 'm/s',

    // EVA HUD
    'eva.surfaceTitle': 'SURFACE EVA · {planet}',
    'eva.mining': 'MINING ',
    'eva.near': 'NEAR ',
    'eva.miningHint': 'Hold [E] or press & hold MINE button to extract',
    'eva.jetpack': 'EVA JETPACK',
    'eva.jetpackHint': 'Hold [SPACE] for thrust',
    'eva.crystalsLeft': 'CRYSTALS LEFT',
    'eva.landerDist': 'LANDER DIST',
    'eva.mineCrystal': 'MINE CRYSTAL',
    'eva.holdE': 'HOLD E',
    'eva.flagPlanted': 'FLAG PLANTED',
    'eva.plantFlag': 'PLANT FLAG',
    'eva.outpostBuilt': 'OUTPOST BUILT',
    'eva.buildOutpost': 'BUILD OUTPOST',
    'eva.boardRocket': 'BOARD ROCKET',
    'eva.walkCloser': 'WALK CLOSER',
    'eva.openHangar': 'OPEN HANGAR',
    'eva.upgrades': 'UPGRADES',
    'eva.ctrlClickLook': 'Click Screen: Mouse-Look (GTA/CS2)',
    'eva.ctrlWalk': 'Walk',
    'eva.ctrlSprint': 'Sprint',
    'eva.ctrlJumpJet': 'Jump / Jetpack',
    'eva.ctrlMineBoard': 'Mine / Board',
    'eva.ctrlMouseLookActive': 'MOUSE-LOOK ACTIVE',
    'eva.ctrlEscCursor': 'FOR CURSOR',
    'eva.ctrlMove': 'Move',
    'eva.ctrlJetpackShort': 'Jetpack',

    // Hangar Modal
    'hangar.kicker': 'VEHICLE ASSEMBLY & OUTPOST BAY',
    'hangar.title': 'Rocket Hangar & Launchpads',
    'hangar.collectedRes': 'COLLECTED RESOURCES',
    'hangar.upgradesSection': 'ROCKET ENGINEERING UPGRADES (TIERS 1–4)',
    'hangar.installed': 'INSTALLED',
    'hangar.nextTier': 'NEXT: TIER {tier}',
    'hangar.upgradeTo': 'UPGRADE TO TIER {tier}',
    'hangar.insufficient': 'INSUFFICIENT RESOURCES',
    'hangar.maxTier': 'MAX TIER INSTALLED',
    'hangar.outpostsSection': 'OUTPOST LAUNCHPAD SWITCHER (FRESH MULTI-STAGE ROCKET)',
    'hangar.active': 'ACTIVE',
    'hangar.assembleLaunch': 'ASSEMBLE & LAUNCH HERE',
    'hangar.lockedHint': 'Land on {planet} & build Outpost ({cost})',
    'hangar.returnPad': 'RETURN TO LAUNCHPAD',

    // Mobile Controls
    'mobile.gimbalSteer': 'GIMBAL STEER',
    'mobile.evaWalk': 'EVA WALK',
    'mobile.max': 'MAX',
    'mobile.cut': 'CUT',
    'mobile.brake': 'BRAKE',
    'mobile.jetpack': 'JETPACK',

    // Radar Guide Modal
    'guide.kicker': 'PILOT AVIONICS BRIEFING',
    'guide.title': 'How to Read the 3D Spatial Radar',
    'guide.whatSphereTitle': 'What is the Glass Sphere for?',
    'guide.whatSphereBody':
      'Space is 3D — planets can be left, right, above, below, or right behind you. Think of the radar sphere like a transparent glass snow-globe mounted on your nose: the center crosshair is where your rocket points. Steer until the glowing cyan planet dot sits dead-center, then watch the colored ring around the outside to know the exact moment to brake!',
    'guide.activeMode': 'ACTIVE MODE: {mode}',
    'guide.diffEasy':
      'Hold [B] anytime the outer ring turns Orange — autopilot automatically flips retrograde and brakes for you.',
    'guide.diffNormal':
      'Hold [B] to fire reverse thrusters directly, or manually flip 180° onto the ⊗ Retrograde icon and burn main engines for extra stopping power.',
    'guide.diffHard':
      'Manual Commander Braking: Rotate your rocket 180° until the ⊗ Retrograde icon sits in the center crosshair, then throttle up main engines to brake!',
    'guide.sec1': '1. Reading the Symbols Inside the Sphere',
    'guide.sym1Title': 'Solid Cyan Dot',
    'guide.sym1Desc':
      'Target is IN FRONT of you. Steer toward the dot (e.g., dot top-right = pitch up & yaw right) until it reaches center.',
    'guide.sym2Title': 'Hollow Amber Rim Arrow',
    'guide.sym2Desc':
      'Target is BEHIND YOU. Turn in the direction the rim arrow points until it swings onto the front as a solid cyan dot.',
    'guide.sym3Title': 'Center Crosshair — LOCKED ON',
    'guide.sym3Desc':
      'Within 8° of center, the lock turns bright mint green. Fire engine power to accelerate cleanly toward your destination!',
    'guide.sym4Title': 'Retrograde X-Ring (⊗)',
    'guide.sym4Desc':
      'Points directly opposite your travel velocity. Point your nose here and thrust to slow down cleanly for planetary capture.',
    'guide.sec2': '2. Outer Braking Ring — Stopping Distance (d_eff vs. Target Distance)',
    'guide.ringMintTitle': 'CRUISE (Mint)',
    'guide.ringMintDesc': 'Plenty of room to coast or accelerate toward your target.',
    'guide.ringAmberTitle': 'PREPARE (Amber)',
    'guide.ringAmberDesc': 'Approaching braking gate — cut power and get ready to slow down.',
    'guide.ringOrangeTitle': 'BRAKE NOW (Orange)',
    'guide.ringOrangeDesc': 'Stopping distance matches target distance — brake immediately!',
    'guide.ringRedTitle': 'OVERSHOOT (Flashing Red)',
    'guide.ringRedDesc': 'Coming in too fast! Max retro burn right away to avoid flying past.',
    'guide.safeApproachTitle': 'SAFE APPROACH (Cyan):',
    'guide.safeApproachDesc': 'You are slowed to safe capture speed — guide down for landing!',
    'guide.sec3': '3. 8-Step Flight Sequence Cheat Sheet',
    'guide.step1': 'Press [SPACE] to ignite main core & orange side boosters.',
    'guide.step2': 'Above 200 m, pitch gently toward your locked planet marker.',
    'guide.step3': 'When side boosters run dry (0%), press [X] to shed dead weight.',
    'guide.step4': 'Once in thin air / space, press [F] to drop the nose cone.',
    'guide.step5': 'Keep the Solid Cyan Dot in center crosshair and press [Z] to glide.',
    'guide.step6': 'When the outer ring turns Orange (BRAKE NOW), slow down!',
    'guide.step7': 'In atmospheres (not Moon/Mercury), press [P] after slowing.',
    'guide.step8': 'Deploy landing legs [G], stay upright, and ease down softly.',
    'guide.kbTitle': 'Keyboard Flight & EVA',
    'guide.kb1': 'Launch Ignition / EVA Jetpack',
    'guide.kb2': 'Pitch & Yaw (EVA Walk)',
    'guide.kb3': 'Roll (or [E] Mine / Spacewalk / Board)',
    'guide.kb4': 'Power Up / Down · [Z] Cut to 0%',
    'guide.kb5': '[X] Drop Boosters · [F] Nose Cone / Flag',
    'guide.kb6': '[B] Hit Brakes · [P] Parachute · [G] Legs',
    'guide.kb7': '[TAB] Switch Target · [C] Chase / Cockpit View',
    'guide.touchTitle': 'Touch & Mobile Controls',
    'guide.touch1': 'Left Thumbstick: Smooth 3D gimbal steering or EVA walk',
    'guide.touch2': 'Right Power Slider: Drag for precision thrust + MAX / CUT',
    'guide.touch3': 'Stage Switches: Tap illuminated switches on bottom-right',
    'guide.touch4': 'Touch Toggle: Show or hide touch controls anytime from top bar',
    'guide.closeBtn': 'ROGER THAT — RETURN TO COCKPIT',

    // Walkthrough Modal UI
    'wt.kicker': 'INTERACTIVE FLIGHT SCHOOL · LESSON {n} / {total}',
    'wt.practiceLanding': 'Practice Moon Landing',
    'wt.practiceLandingTitle': 'Jump to 135 m above the Moon to practice landing, touchdown & Spacewalk (EVA)',
    'wt.whatItIs': 'WHAT IT IS',
    'wt.howItWorks': 'HOW IT WORKS',
    'wt.whenImportant': "WHEN IT'S IMPORTANT",
    'wt.keepInMind': 'KEEP IN MIND...',
    'wt.back': 'BACK',
    'wt.next': 'NEXT',
    'wt.pausedHint': 'GAME PAUSED WHILE LEARNING',
    'wt.readyToFly': 'READY TO FLY!',
  },

  ru: {
    // Title & Modals
    'title.kicker': 'КОСМИЧЕСКИЙ ЭНТУЗИАСТ · 3D-АВИОНИКА',
    'title.heading': 'SPACE ENTHUSIAST',
    'title.tagline':
      'Запускайте ракеты к 6 мирам, летите по 3D-радару и гуляйте по планетам.',
    'title.worldsStats': '{worlds}/6 МИРОВ · БАЗ: {outposts}',
    'title.selectDiff': 'СЛОЖНОСТЬ',
    'title.continueMission': 'ПРОДОЛЖИТЬ МИССИЮ',
    'title.launchMission': 'НАЧАТЬ МИССИЮ',
    'title.walkthroughBtn': 'ШКОЛА ПОЛЁТОВ',
    'title.practiceLanding': 'ПОСАДКА НА ЛУНУ',
    'title.walkthroughNote': 'Впервые здесь? Пройдите быстрый тур или посадку на Луну!',
    'title.radarGuideBtn': 'КАК ЧИТАТЬ 3D-РАДАР',
    'title.activePad': 'ПЛОЩАДКА: {pad}',
    'title.resetSave': 'Сброс',
    'title.customizePilot': 'Настроить',

    // Failure Modal
    'fail.kicker': 'ПОТЕРЯ ТЕЛЕМЕТРИИ · РАЗБОР ПОЛЁТА',
    'fail.impactSpeed': 'СКОРОСТЬ УДАРА',
    'fail.landingTilt': 'НАКЛОН ПОСАДКИ',
    'fail.peakTemp': 'МАКС. НАГРЕВ',
    'fail.tipKicker': 'СОВЕТ РУКОВОДИТЕЛЯ ПОЛЁТОВ',
    'fail.reassurance': 'Все собранные ресурсы, улучшения и построенные базы сохранены.',
    'fail.retryCheckpoint': 'ПОВТОРИТЬ С КОНТРОЛЬНОЙ ТОЧКИ',
    'fail.relaunchOutpost': 'БЕСПЛАТНЫЙ СТАРТ ({pad})',
    'fail.hangar': 'АНГАР',

    // Discovery Banner
    'disc.victoryKicker': 'ЭКСПЕДИЦИЯ ЗАВЕРШЕНА · ТИТАН ПОКОРЁН',
    'disc.firstKicker': 'ПЕРВАЯ ПОСАДКА НА НОВОЙ ПЛАНЕТЕ',
    'disc.victoryTitle': 'ПОБЕДА НА ПЛАНЕТЕ {planet}!',
    'disc.welcomeTitle': 'ДОБРО ПОЖАЛОВАТЬ: {planet}',
    'disc.victorySub':
      'Вы покорили все миры от Земли до туманного спутника Сатурна! Продолжайте свободные полёты, ставьте флаги и улучшите корабль до 4-го уровня.',
    'disc.defaultBonus': '+5 {res} — научный бонус за открытие!',
    'disc.genericBonus': '+5 — научный бонус экспедиции!',

    // Top Bar & Flight HUD
    'hud.targetTab': 'ЦЕЛЬ [TAB]',
    'hud.none': 'НЕТ',
    'hud.deepSpace': 'ОТКРЫТЫЙ КОСМОС',
    'hud.vacuumSpace': 'Межпланетный вакуум',
    'hud.paused': 'ПАУЗА',
    'hud.flightSchool': 'ШКОЛА ПОЛЁТОВ',
    'hud.hangar': 'АНГАР',
    'hud.cockpit': 'КАБИНА',
    'hud.chase': 'ВИД СНАРУЖИ',
    'hud.radarGuide': 'СПРАВКА',
    'hud.menu': 'Меню',
    'hud.flightSequence': 'ЭТАПЫ ПОЛЁТА',
    'hud.na': '(Н/Д)',

    // Checklist labels
    'step.launch': 'Старт',
    'step.gravity': 'Набор высоты',
    'step.boosters': 'Сбросить ускорители',
    'step.fairing': 'Сбросить обтекатель',
    'step.cruise': 'Полёт по радару',
    'step.brake': 'Торможение',
    'step.chute': 'Парашют',
    'step.touchdown': 'Посадка',

    // Live checklist cues
    'cue.prelaunch': 'Нажмите [ПРОБЕЛ] или «ЗАПУСК», чтобы зажечь двигатели и ускорители.',
    'cue.launch': 'Старт! Поднимайтесь вверх через плотные слои атмосферы.',
    'cue.gravity': 'Плавно наводитесь клавишами [W/A/S/D] на ромб цели и голубую точку радара.',
    'cue.boostersEmpty': 'Боковые ускорители пусты — нажмите [X], чтобы сбросить 12 т лишнего груза!',
    'cue.boostersDone': 'Ускорители сброшены чисто. Продолжайте набор высоты.',
    'cue.fairingReady': 'Вы вышли в разреженный космос — нажмите [F], чтобы сбросить обтекатель и открыть парашют.',
    'cue.fairingDone': 'Обтекатель сброшен. Переходите к межпланетному перелёту.',
    'cue.cruiseFront': 'Удерживайте голубую точку в перекрестии радара и нажмите [Z], чтобы лететь накатом и беречь топливо.',
    'cue.cruiseBehind': 'Цель позади вас — поворачивайте в сторону жёлтой стрелки на ободе радара!',
    'cue.brakeHard': 'Развернитесь на 180° к значку ⊗ и дайте тягу основным двигателем!',
    'cue.brakeNormal': 'Удерживайте [B] (Тормоз) для тормозных сопел, или развернитесь к ⊗ и дайте тягу!',
    'cue.brakeEasy': 'Удерживайте [B] (Тормоз) — автопилот сам развернёт корабль и погасит скорость!',
    'cue.chuteNoAtmo': 'На планете {planet} НЕТ воздуха (вакуум) — парашют не сработает, тормозите двигателями!',
    'cue.chuteNeedFairing': 'Сначала сбросьте обтекатель [F], иначе парашют заблокирован!',
    'cue.chuteReady': 'Снизьте скорость до безопасной, затем нажмите [P] для раскрытия парашюта.',
    'cue.touchdownLanded': 'Посадка выполнена! Нажмите [E] для выхода в космос (EVA): добывайте кристаллы и стройте базу.',
    'cue.touchdownLegsOn': 'Опоры выпущены! Держите ракету ровно (<15°) и садитесь мягко (<8 м/с).',
    'cue.touchdownLegsOff': 'Нажмите [G], чтобы выпустить посадочные опоры, и садитесь мягко!',

    // Quick Controls Strip
    'ctrl.noseUpDown': 'Нос вверх/вниз',
    'ctrl.turnLR': 'Влево/вправо',
    'ctrl.power': 'Мощность',
    'ctrl.cut0': 'Стоп 0%',
    'ctrl.hitBrakes': 'Тормоз',
    'ctrl.cockpit': 'Кабина',
    'ctrl.clickSkyMouse': 'Клик по небу: мышь',
    'ctrl.mouseToggle': 'Мышь',
    'hud.mouseSteer': 'МЫШЬ [M]',
    'hud.mouseActivePill': 'МЫШЬ АКТИВНА · [ESC] КУРСОР',
    'hud.panelsBtn': 'HUD',
    'hud.panelsTitle': 'ПАНЕЛИ ЭКРАНА',
    'hud.optChecklist': 'Этапы полёта [L]',
    'hud.optControls': 'Подсказки управления',
    'hud.optControlsHint': 'Скрываются после обучения',
    'hud.optPlanetLabels': 'Метки планет в небе',
    'hud.optMinimalHud': 'Минимальный HUD [V]',
    'hud.whisperLaunch': 'Старт',
    'hud.whisperExitEva': 'Выйти',
    'hud.pilotLockerTip': 'Шкафчик пилота — Позывной, костюм и рост',

    // Compact Telemetry & Switches
    'inst.pwrShort': 'ТЯГА',
    'inst.fuelShort': 'БАК',
    'inst.srbShort': 'УСК',
    'inst.heatShort': 'ЖАР',
    'inst.spdShort': 'СКР',
    'sw.boostersShort': 'Ускорит.',
    'sw.coneShort': 'Конус',
    'sw.brakeShort': 'Тормоз',
    'sw.chuteShort': 'Купол',
    'sw.legsShort': 'Опоры',
    'eva.mineShort': 'Добыть',
    'eva.flagShort': 'Флаг',
    'eva.outpostShort': 'База',
    'eva.boardShort': 'В ракету',
    'eva.hangarShort': 'Ангар',
    'mobile.launch': 'СТАРТ',
    'mobile.eva': 'ВЫХОД EVA',

    // Pilot Customizer Modal
    'pilot.kicker': 'КАЮТА ЭКИПАЖА · ШКАФЧИК ПИЛОТА',
    'pilot.title': 'Профиль космонавта и скафандры',
    'pilot.callsignLabel': 'ПОЗЫВНОЙ ПИЛОТА',
    'pilot.callsignPlaceholder': 'Введите позывной...',
    'pilot.randomBtn': 'Случайный позывной',
    'pilot.sizeSection': 'РАЗМЕР ПЕРСОНАЖА',
    'pilot.outfitSection': 'СКАФАНДРЫ И КОСТЮМЫ (20 СТИЛЕЙ)',
    'pilot.doneBtn': 'ГОТОВО — К СТАРТУ',
    'pilot.dragHint': 'Вращайте мышью 360° · Колёсико — масштаб',
    'pilot.resetView': 'Сброс вида',
    'pilot.autoSpin': 'Авто-вращение',
    'pilot.emotesTitle': 'ТЕСТ ЭМОЦИЙ [1–5]',

    // EVA Emotes
    'emote.peace': 'Мир',
    'emote.dance': 'Танец',
    'emote.wave': 'Привет',
    'emote.moonwalk': 'Луноход',
    'emote.flex': 'Флекс',
    'emote.toast.peace': '✌️ Мир космосу!',
    'emote.toast.dance': '🕺 Танцы в невесомости!',
    'emote.toast.wave': '👋 Привет, космос!',
    'emote.toast.moonwalk': '🌙 Лунная походка!',
    'emote.toast.flex': '💪 Сила и фейерверк!',

    // Scenarios & Modes
    'mode.campaign': 'КАМПАНИЯ',
    'mode.freeflight': 'СВОБОДНЫЙ ПОЛЁТ',
    'diff.easyShort': 'Лёгкий',
    'diff.normalShort': 'Средний',
    'diff.hardShort': 'Сложный',
    'title.resumeLast': 'ПРОДОЛЖИТЬ ПОСЛЕДНЮЮ МИССИЮ',
    'title.startNew': 'НАЧАТЬ НОВУЮ ИГРУ',
    'title.campaignTitle': 'Солнечная экспедиция',
    'title.campaignDesc': 'Путь Земля → Титан: добыча минералов и постройка всех 6 станций.',
    'title.freeflightTitle': 'Свободный полёт (Песочница)',
    'title.freeflightDesc': 'Все улучшения 4 ур. и все 6 площадок открыты сразу для полётов.',
    'title.stationsBtn': 'Станции ({built}/6)',
    'title.savesBtn': 'Сохранения ({count})',
    'hud.stationsTip': 'Чертежи и обзор космических станций',
    'hud.savesTip': 'Сохранённые экспедиции и коды переноса',

    // Live Station Construction HUD
    'build.building': 'СТРОИТЕЛЬСТВО: {station}',
    'build.stage1': 'Этап 1/4: Фундамент',
    'build.stage2': 'Этап 2/4: Каркас',
    'build.stage3': 'Этап 3/4: Модули',
    'build.stage4': 'Этап 4/4: Запуск питания',
    'build.fastForward': '4× Ускорение',

    // Space Stations Modal
    'stations.kicker': 'МЕЖПЛАНЕТНАЯ ИНФРАСТРУКТУРА',
    'stations.title': 'Космические станции · {built} / 6 построено',
    'stations.activePerks': 'АКТИВНЫЕ БОНУСЫ',
    'stations.perkFuel': '+{pct}% Топливо',
    'stations.perkThrust': '+{pct}% Тяга',
    'stations.perkMining': '+{pct}% Добыча',
    'stations.perkHeat': '+{k}K Жар',
    'stations.perkJetpack': '+{pct}% Ранец',
    'stations.perkRadar': '+{pct}% Радар',
    'stations.perkWarp': 'Варп-сеть',
    'stations.statusBuilt': 'ПОСТРОЕНА',
    'stations.statusBuilding': 'СТРОЙКА {pct}%',
    'stations.statusReady': 'ГОТОВО К СТРОЙКЕ',
    'stations.statusLocked': 'НЕ ПОСТРОЕНА',
    'stations.whatGives': 'ЧТО ДАЁТ ЭТА СТАНЦИЯ',
    'stations.blueprintTitle': 'ЧЕРТЁЖ СТРОИТЕЛЬСТВА',
    'stations.buildTime': 'Время постройки: {sec}с (доступно ускорение 4×)',
    'stations.instantHome': 'Главный космодром Земли — работает с первого дня',
    'stations.freeSandbox': 'Бесплатно в Свободном полёте',
    'stations.mineOn': 'Добыть: {planet}',
    'stations.launchHere': 'СТАРТ СО СТАНЦИИ',
    'stations.lockRadar': 'ЗАХВАТИТЬ ПЛАНЕТУ НА РАДАРЕ',
    'stations.close': 'ЗАКРЫТЬ',

    // Save Manager Modal
    'saves.kicker': 'АРХИВ ЭКСПЕДИЦИЙ · СЛОТЫ СОХРАНЕНИЙ',
    'saves.title': 'Сохранённые игры и история полётов',
    'saves.empty': 'Сохранённых игр пока нет. Начните Кампанию или Свободный полёт!',
    'saves.activeBadge': 'АКТИВНО',
    'saves.stationsStat': 'Станций: {built}/6',
    'saves.landingsStat': 'Посадок: {count}',
    'saves.locEva': '{planet} · EVA',
    'saves.locFlight': '{planet} · Полёт',
    'saves.locSpace': 'Открытый космос',
    'saves.resume': 'Продолжить',
    'saves.copyCode': 'Код',
    'saves.copied': 'Скопировано!',
    'saves.delete': 'Удалить',
    'saves.confirmDelete': 'Точно?',
    'saves.cancel': 'Отмена',
    'saves.newCampaign': '+ Новая кампания',
    'saves.newFreeFlight': '+ Свободный полёт',
    'saves.importTitle': 'ПЕРЕНОС СОХРАНЕНИЯ ПО КОДУ (МЕЖДУ УСТРОЙСТВАМИ)',
    'saves.importPlaceholder': 'Вставьте код SE2:... сюда',
    'saves.importBtn': 'Импорт и запуск',
    'saves.importSuccess': 'Сохранение успешно загружено!',
    'saves.importEmpty': 'Сначала вставьте корректный код SE2:...',

    // Ship Designer Workshop
    'ship.kicker': 'ОРБИТАЛЬНЫЙ ЦЕХ · КАСТОМИЗАЦИЯ',
    'ship.title': 'Конструктор ракеты',
    'ship.nameLabel': 'НАЗВАНИЕ КОРАБЛЯ',
    'ship.namePlaceholder': 'Введите название...',
    'ship.randomName': 'Случайное имя',
    'ship.liverySection': 'РАСКРАСКА КОРПУСА (10)',
    'ship.noseSection': 'НОСОВОЙ ОБТЕКАТЕЛЬ (4)',
    'ship.finSection': 'ХВОСТОВЫЕ СТАБИЛИЗАТОРЫ (4)',
    'ship.boosterSection': 'БОКОВЫЕ УСКОРИТЕЛИ (4)',
    'ship.plumeSection': 'ЦВЕТ ПЛАМЕНИ ДВИГАТЕЛЯ (5)',
    'ship.decalSection': 'ЭМБЛЕМА НА КОРПУСЕ (6)',
    'ship.doneBtn': 'ГОТОВО — ПРИМЕНИТЬ ДИЗАЙН',
    'ship.customizeBtn': 'Дизайн корабля',
    'hud.shipTip': 'Конструктор ракеты — цвет, нос, крылья, ускорители и пламя',
    'title.shipBtn': 'Корабль',

    // WALL-E Explorer Robots & Planet Facts
    'robots.kicker': 'АВТОНОМНЫЕ РОБОТЫ-РАЗВЕДЧИКИ',
    'robots.title': 'Роботы-исследователи · {deployed} / 6 запущено',
    'robots.factsFound': 'Фактов: {found} / 36',
    'robots.statusExploring': 'В ПОИСКЕ · {count}/6',
    'robots.statusNew': '+{count} НОВ.',
    'robots.statusReady': 'ГОТОВ',
    'robots.statusNeedStation': 'СНАЧАЛА СТАНЦИЯ',
    'robots.patrollingNear': 'Патрулирует у станции «{station}»',
    'robots.deployBtn': 'ЗАПУСТИТЬ РОБОТА-РАЗВЕДЧИКА',
    'robots.freeEarth': 'Бесплатно на Земле',
    'robots.freeSandbox': 'Бесплатно в Свободном полёте',
    'robots.needStationHint':
      'Сначала постройте станцию «{station}» на планете {planet}, чтобы у робота была база для зарядки и патрулирования!',
    'robots.factsTitle': 'ОТКРЫТЫЕ ФАКТЫ О ПЛАНЕТЕ ({count} / 6)',
    'robots.factsEmpty': 'Запустите этого робота, чтобы он начал исследовать окрестности и собирать интересные факты о планете!',
    'robots.scanning': '🔍 Исследует окрестности… следующий факт через {sec}с',
    'robots.allFound': '✨ Все 6 фактов о планете открыты!',
    'robots.projectsTitle': 'ПРОЕКТЫ НА ПЛАНЕТЕ ({built} / 3)',
    'robots.builtPlay': 'ГОТОВО · ИГРАЙ НА ПЛАНЕТЕ',
    'robots.buildingLeft': '{pct}% · осталось {time}',
    'robots.unlockAfterFacts': 'Откроется после всех 6 фактов',
    'robots.queuedNext': 'Следующий в очереди',
    'robots.instantBuild': 'Построить сразу (Песочница)',
    'eva.callBot': 'Позвать бота',
    'eva.botOnTheWay': 'Уже едет...',
    'eva.botRolling': '{code} «{name}» едет к тебе…',
    'eva.botStatusFacts': 'Ищет факты о планете ({count}/6)',
    'eva.botStatusBuilding': 'Строит «{toy}» · осталось {time}',
    'eva.botStatusAllReady': 'Все 3 аттракциона готовы — погнали играть!',
    'eva.openBotMenu': 'Меню робота',
    'hud.robotsTip': 'Роботы-исследователи WALL-E и открытые факты о планетах',
    'title.robotsBtn': 'Роботы ({deployed}/6)',

    // Telemetry Cluster
    'inst.power': 'МОЩНОСТЬ',
    'inst.cutZ': 'СТОП [Z]',
    'inst.coreFuel': 'ОСНОВНОЕ ТОПЛИВО',
    'inst.sideBoosters': 'БОКОВЫЕ УСКОРИТЕЛИ',
    'inst.dropped': 'СБРОШЕНЫ',
    'inst.shipHeat': 'НАГРЕВ КОРАБЛЯ',
    'inst.alt': 'ВЫСОТА',
    'inst.climb': 'ВЕРТИК.',
    'inst.drift': 'СНОС',
    'inst.tilt': 'НАКЛОН',

    // Tooltips
    'tip.prevTarget': 'Предыдущая цель',
    'tip.nextTarget': 'Следующая цель',
    'tip.flightSchool': 'Открыть Школу полётов — 9 наглядных уроков (игра на паузе)',
    'tip.hangar': 'Открыть Ангар для улучшения баков, двигателей, радара и теплозащиты',
    'tip.camera': 'Переключить вид снаружи / из кабины [C]',
    'tip.touch': 'Показать или скрыть сенсорное управление',
    'tip.mouseSteer': 'Управление полётом мышью — кликните по небу для захвата мыши, ESC чтобы освободить',
    'tip.mute': 'Выключить звук',
    'tip.unmute': 'Включить звук',
    'tip.radarGuide': 'Справка: как читать 3D-радар [H]',
    'tip.menu': 'Вернуться в главное меню',
    'tip.power': 'Мощность двигателя — Shift/Ctrl для регулировки, клик по шкале или [Z] для выключения на 0%',
    'tip.cutZ': 'Выключить двигатели на 0% [Z]',
    'tip.sideBoosters': 'Боковые ускорители — стартовые ракеты по бокам. Нажмите [X], как только шкала достигнет 0%!',
    'tip.shipHeat': 'Нагрев корабля — растёт при быстром входе в атмосферу или рядом с Солнцем. Улучшите теплозащиту в Ангаре!',
    'tip.alt': 'Высота над поверхностью ближайшей планеты',
    'tip.climb': 'Вертикальная скорость (м/с). При посадке держите ниже 8 м/с!',
    'tip.drift': 'Боковой снос относительно грунта (м/с). Гасите перед касанием.',
    'tip.tilt': 'Наклон ракеты от вертикали (0° = строго вертикально). Для посадки нужно <16°!',
    'tip.launchCta': 'Зажечь основной двигатель и боковые ускорители для старта [ПРОБЕЛ]',
    'tip.evaCta': 'Выйти на поверхность в скафандре [E]: добывать кристаллы, поставить флаг и построить базу',
    'tip.dropBoosters': 'Сбросить пустые боковые ускорители [X] при 0%, чтобы не тащить 12 тонн мёртвого груза',
    'tip.dropFairing': 'Сбросить носовой обтекатель [F] после выхода в космос — без этого парашют не раскроется!',
    'tip.brake': 'Удерживайте [B] для торможения, когда кольцо радара станет жёлтым или оранжевым',
    'tip.chute': 'Раскрыть парашют [P] в атмосфере (в вакууме на Луне и Меркурии не работает!)',
    'tip.legs': 'Выпустить посадочные опоры [G] перед касанием поверхности планеты',

    // Stage Switches & Braking Banners
    'sw.igniteLaunch': '[ПРОБЕЛ] ЗАПУСК',
    'sw.spacewalkEva': '[E] ВЫХОД В КОСМОС (EVA)',
    'sw.dropBoosters': 'СБРОСИТЬ УСКОРИТЕЛИ',
    'sw.dropFairing': 'СБРОСИТЬ ОБТЕКАТЕЛЬ',
    'sw.hitBrakes': 'ТОРМОЗ',
    'sw.parachute': 'ПАРАШЮТ',
    'sw.landingLegs': 'ПОСАДОЧНЫЕ ОПОРЫ',
    'sw.armed': 'ГОТОВЫ',
    'sw.emptyDrop': 'ПУСТЫ — СБРОСЬ!',
    'sw.burn': '{pct}% ТЯГА',
    'sw.dropInSpace': 'СБРОСЬ В КОСМОСЕ',
    'sw.sealed': 'ЗАКРЫТ',
    'sw.braking': 'ТОРМОЖЕНИЕ',
    'sw.holdToSlow': 'УДЕРЖИВАЙТЕ',
    'sw.ready': 'ГОТОВ',
    'sw.open': 'РАСКРЫТ',
    'sw.deploying': 'РАСКРЫТИЕ',
    'sw.destroyed': 'ПОРВАН',
    'sw.noAir': 'НЕТ ВОЗДУХА',
    'sw.dropNoseConeFirst': 'СНАЧАЛА ОБТЕКАТЕЛЬ',
    'sw.deployedLocked': 'ВЫПУЩЕНЫ',
    'sw.stowed': 'УБРАНЫ',

    'banner.overshootHard': 'ПЕРЕЛЁТ! РАЗВОРОТ 180° И ПОЛНАЯ ТЯГА!',
    'banner.overshootAssist': 'ПЕРЕЛЁТ! ЗАЖМИТЕ [B] — МАКС. ТОРМОЗ!',
    'banner.brakeHard': 'ТОРМОЗИТЕ! РАЗВОРОТ 180° НА ⊗ И ТЯГА',
    'banner.brakeAssist': 'ТОРМОЗИТЕ! УДЕРЖИВАЙТЕ [B]',
    'banner.prepare': 'ПРИГОТОВИТЬСЯ К ТОРМОЖЕНИЮ — СБРОСЬТЕ ТЯГУ',

    // Cockpit Radar
    'radar.navTarget': 'ЦЕЛЬ',
    'radar.noLock': 'НЕТ ЗАХВАТА',
    'radar.selectTarget': 'ВЫБЕРИТЕ ЦЕЛЬ [TAB]',
    'radar.outOfRange': 'ВНЕ ДАЛЬНОСТИ РАДАРА',
    'radar.lockedOn': 'ЗАХВАТ',
    'radar.inFront': 'ВПЕРЕДИ',
    'radar.behind': 'СЗАДИ',
    'radar.movingAway': 'ОТДАЛ.',
    'hud.clickToLock': 'Нажмите, чтобы захватить цель: {planet}',
    'radar.dist': 'ДИСТ',
    'radar.closeSpd': 'СКР',
    'radar.stopDist': 'СТОП',
    'radar.zone.CRUISE': 'КРЕЙСЕР',
    'radar.zone.PREPARE': 'ГОТОВЬСЯ',
    'radar.zone.BRAKE_NOW': 'ТОРМОЗ!',
    'radar.zone.OVERSHOOT': 'ПЕРЕЛЁТ',
    'radar.zone.APPROACH_SAFE': 'НОРМА',
    'radar.hintHard': 'НА ⊗ И ТЯГА',
    'radar.hintNormal': '[B] ИЛИ РАЗВОРОТ ⊗',
    'radar.hintEasy': '[B] АВТО-ТОРМОЗ',
    'radar.guideTitle': 'Как читать 3D-радар',
    'unit.m': 'м',
    'unit.km': 'км',
    'unit.ms': 'м/с',

    // EVA HUD
    'eva.surfaceTitle': 'ВЫХОД НА ПОВЕРХНОСТЬ (EVA) · {planet}',
    'eva.mining': 'ДОБЫЧА: ',
    'eva.near': 'РЯДОМ: ',
    'eva.miningHint': 'Удерживайте [E] или кнопку ДОБЫТЬ для сбора',
    'eva.jetpack': 'РАНЕЦ EVA',
    'eva.jetpackHint': 'Удерживайте [ПРОБЕЛ] для полёта',
    'eva.crystalsLeft': 'ОСТАЛОСЬ КРИСТАЛЛОВ',
    'eva.landerDist': 'ДО КОРАБЛЯ',
    'eva.mineCrystal': 'ДОБЫТЬ КРИСТАЛЛ',
    'eva.holdE': 'УДЕРЖ. E',
    'eva.flagPlanted': 'ФЛАГ УСТАНОВЛЕН',
    'eva.plantFlag': 'ПОСТАВИТЬ ФЛАГ',
    'eva.outpostBuilt': 'БАЗА ПОСТРОЕНА',
    'eva.buildOutpost': 'ПОСТРОИТЬ БАЗУ',
    'eva.boardRocket': 'В РАКЕТУ',
    'eva.walkCloser': 'ПОДОЙДИТЕ БЛИЖЕ',
    'eva.openHangar': 'ОТКРЫТЬ АНГАР',
    'eva.upgrades': 'УЛУЧШЕНИЯ',
    'eva.ctrlClickLook': 'Клик по экрану: обзор мышью (GTA/CS2)',
    'eva.ctrlWalk': 'Ходьба',
    'eva.ctrlSprint': 'Бег',
    'eva.ctrlJumpJet': 'Прыжок / Ранец',
    'eva.ctrlMineBoard': 'Добыть / В ракету',
    'eva.ctrlMouseLookActive': 'ОБЗОР МЫШЬЮ АКТИВЕН',
    'eva.ctrlEscCursor': 'КУРСОР',
    'eva.ctrlMove': 'Движение',
    'eva.ctrlJetpackShort': 'Ранец',

    // Hangar Modal
    'hangar.kicker': 'СБОРОЧНЫЙ ЦЕХ И КОСМИЧЕСКИЕ БАЗЫ',
    'hangar.title': 'Ангар и стартовые площадки',
    'hangar.collectedRes': 'СОБРАННЫЕ РЕСУРСЫ',
    'hangar.upgradesSection': 'ИНЖЕНЕРНЫЕ УЛУЧШЕНИЯ РАКЕТЫ (УРОВНИ 1–4)',
    'hangar.installed': 'УСТАНОВЛЕНО',
    'hangar.nextTier': 'ДАЛЕЕ: УРОВЕНЬ {tier}',
    'hangar.upgradeTo': 'УЛУЧШИТЬ ДО УР. {tier}',
    'hangar.insufficient': 'НЕ ХВАТАЕТ РЕСУРСОВ',
    'hangar.maxTier': 'МАКСИМАЛЬНЫЙ УРОВЕНЬ',
    'hangar.outpostsSection': 'СТАРТОВЫЕ ПЛОЩАДКИ БАЗ (НОВАЯ МНОГОСТУПЕНЧАТАЯ РАКЕТА)',
    'hangar.active': 'АКТИВНА',
    'hangar.assembleLaunch': 'СОБРАТЬ И ЗАПУСТИТЬ ЗДЕСЬ',
    'hangar.lockedHint': 'Приземлитесь на планету {planet} и постройте базу ({cost})',
    'hangar.returnPad': 'ВЕРНУТЬСЯ НА ПЛОЩАДКУ',

    // Mobile Controls
    'mobile.gimbalSteer': 'ШТУРВАЛ',
    'mobile.evaWalk': 'ХОДЬБА EVA',
    'mobile.max': 'МАКС',
    'mobile.cut': 'СТОП',
    'mobile.brake': 'ТОРМОЗ',
    'mobile.jetpack': 'РАНЕЦ',

    // Radar Guide Modal
    'guide.kicker': 'ИНСТРУКТАЖ ПО АВИОНИКЕ',
    'guide.title': 'Как читать 3D-радар',
    'guide.whatSphereTitle': 'Зачем нужна стеклянная сфера?',
    'guide.whatSphereBody':
      'Космос трёхмерный — планеты могут быть слева, справа, выше, ниже или прямо за спиной. Представьте стеклянный шар на носу ракеты: центральное перекрестие показывает, куда направлен нос. Поворачивайте корабль, пока голубая точка планеты не окажется в центре, а по цветному кольцу снаружи легко понять, когда пора тормозить!',
    'guide.activeMode': 'ТЕКУЩИЙ РЕЖИМ: {mode}',
    'guide.diffEasy':
      'Удерживайте [B], как только внешнее кольцо станет оранжевым — автопилот сам развернёт корабль и затормозит.',
    'guide.diffNormal':
      'Удерживайте [B] для носовых тормозных двигателей или развернитесь на 180° к значку ⊗ и включите основной двигатель для сильного торможения.',
    'guide.diffHard':
      'Ручное торможение командира: разверните ракету на 180°, чтобы значок ⊗ оказался в центре радара, и дайте тягу основным двигателем!',
    'guide.sec1': '1. Значки внутри сферы радара',
    'guide.sym1Title': 'Сплошная голубая точка',
    'guide.sym1Desc':
      'Цель ВПЕРЕДИ вас. Рулите в сторону точки (например, точка справа вверху — тяните вверх и вправо), пока она не станет в центр.',
    'guide.sym2Title': 'Пустая жёлтая стрелка на ободе',
    'guide.sym2Desc':
      'Цель СЗАДИ вас. Поворачивайте в сторону стрелки, пока цель не окажется спереди в виде голубой точки.',
    'guide.sym3Title': 'Перекрестие — ЗАХВАТ ЦЕЛИ',
    'guide.sym3Desc':
      'В пределах 8° от центра захват становится мятно-зелёным. Можно смело разгоняться к планете!',
    'guide.sym4Title': 'Ретроградный значок (⊗)',
    'guide.sym4Desc':
      'Указывает строго против направления вашего полёта. Наведите нос на ⊗ и дайте тягу, чтобы погасить скорость.',
    'guide.sec2': '2. Внешнее кольцо торможения (тормозной путь d_eff к дистанции)',
    'guide.ringMintTitle': 'КРЕЙСЕР (Мятный)',
    'guide.ringMintDesc': 'Запаса дистанции достаточно — летите накатом или разгоняйтесь.',
    'guide.ringAmberTitle': 'ПРИГОТОВИТЬСЯ (Янтарный)',
    'guide.ringAmberDesc': 'Вы близко к точке торможения — уберите тягу и приготовьтесь.',
    'guide.ringOrangeTitle': 'ТОРМОЗИТЕ! (Оранжевый)',
    'guide.ringOrangeDesc': 'Тормозной путь равен расстоянию до цели — тормозите прямо сейчас!',
    'guide.ringRedTitle': 'ПЕРЕЛЁТ! (Мигающий красный)',
    'guide.ringRedDesc': 'Слишком высокая скорость! Максимальное торможение, чтобы не пролететь мимо.',
    'guide.safeApproachTitle': 'БЕЗОПАСНЫЙ ЗАХОД (Голубой):',
    'guide.safeApproachDesc': 'Скорость погашена — плавно снижайтесь к посадке!',
    'guide.sec3': '3. Памятка: 8 этапов полёта',
    'guide.step1': 'Нажмите [ПРОБЕЛ] для запуска основного двигателя и ускорителей.',
    'guide.step2': 'Выше 200 м плавно наклоняйте ракету в сторону выбранной планеты.',
    'guide.step3': 'Когда боковые ускорители опустеют (0%), нажмите [X], чтобы сбросить лишний вес.',
    'guide.step4': 'Выйдя в космос, нажмите [F], чтобы сбросить носовой обтекатель.',
    'guide.step5': 'Удерживайте голубую точку в центре радара и нажмите [Z], чтобы лететь накатом.',
    'guide.step6': 'Когда внешнее кольцо станет оранжевым (ТОРМОЗИТЕ!), сбрасывайте скорость!',
    'guide.step7': 'На планетах с атмосферой (не Луна/Меркурий) нажмите [P] после торможения.',
    'guide.step8': 'Выпустите опоры [G], держите ракету ровно и плавно коснитесь грунта.',
    'guide.kbTitle': 'Клавиатура (Полёт и EVA)',
    'guide.kb1': 'Старт ракеты / Реактивный ранец EVA',
    'guide.kb2': 'Тангаж и поворот (ходьба в EVA)',
    'guide.kb3': 'Крен (или [E] Добыть / Выход / В ракету)',
    'guide.kb4': 'Мощность вверх/вниз · [Z] Стоп 0%',
    'guide.kb5': '[X] Сбросить ускорители · [F] Обтекатель / Флаг',
    'guide.kb6': '[B] Тормоз · [P] Парашют · [G] Опоры',
    'guide.kb7': '[TAB] Сменить цель · [C] Вид снаружи / Кабина',
    'guide.touchTitle': 'Сенсорное управление',
    'guide.touch1': 'Левый джойстик: плавный поворот в 3D или ходьба в EVA',
    'guide.touch2': 'Правый ползунок: точная мощность + кнопки МАКС / СТОП',
    'guide.touch3': 'Тумблеры ступеней: нажимайте светящиеся кнопки справа внизу',
    'guide.touch4': 'Значок геймпада сверху: показать или скрыть сенсорный режим',
    'guide.closeBtn': 'ПОНЯТНО — ВЕРНУТЬСЯ В КАБИНУ',

    // Walkthrough Modal UI
    'wt.kicker': 'ИНТЕРАКТИВНАЯ ШКОЛА ПОЛЁТОВ · УРОК {n} / {total}',
    'wt.practiceLanding': 'Тренировка посадки (Луна)',
    'wt.practiceLandingTitle': 'Переместиться на 135 м над Луной — отработайте посадку и выход в космос (EVA)',
    'wt.whatItIs': 'ЧТО ЭТО',
    'wt.howItWorks': 'КАК РАБОТАЕТ',
    'wt.whenImportant': 'КОГДА ЭТО ВАЖНО',
    'wt.keepInMind': 'ИМЕЙТЕ В ВИДУ...',
    'wt.back': 'НАЗАД',
    'wt.next': 'ДАЛЕЕ',
    'wt.pausedHint': 'ИГРА НА ПАУЗЕ ВО ВРЕМЯ ОБУЧЕНИЯ',
    'wt.readyToFly': 'ГОТОВ К ПОЛЁТУ!',
  },
};

/* =========================================================================
   ENGINE ALERT & FAILURE POST-MORTEM TRANSLATORS (RU)
   ========================================================================= */

function translateAlertRu(alert: HudAlert): HudAlert {
  const title = alert.title;
  const detail = alert.detail;

  // Dynamic patterns first
  const crystalMatch = title.match(/^\+(\d+)\s+([A-Z0-9]+)\s+COLLECTED$/i);
  if (crystalMatch) {
    const amt = crystalMatch[1];
    const code = crystalMatch[2];
    const resEntry = (Object.entries(RESOURCE_META) as [ResourceId, (typeof RESOURCE_META)[ResourceId]][])
      .find(([, m]) => m.short.toUpperCase() === code.toUpperCase());
    return {
      ...alert,
      title: `+${amt} ${code} СОБРАНО`,
      detail: resEntry ? RESOURCES_RU[resEntry[0]].name : detail,
    };
  }

  const evaMatch = title.match(/^SPACEWALK\s+—\s+(.+)$/i);
  if (evaMatch) {
    return {
      ...alert,
      title: `ВЫХОД В КОСМОС — ${translatePlanetNameInText(evaMatch[1])}`,
      detail: 'Добывайте кристаллы [Удерж. E], ставьте флаг [F] или стройте базу [O].',
    };
  }

  const readyAtMatch = title.match(/^READY AT\s+(.+)$/i);
  if (readyAtMatch) {
    return {
      ...alert,
      title: `ГОТОВ К СТАРТУ: ${translateOutpostNameInText(readyAtMatch[1])}`,
      detail: 'Топливо, боковые ускорители и обтекатель готовы.',
    };
  }

  const builtMatch = title.match(/^(.+)\s+BUILT!$/i);
  if (builtMatch) {
    return {
      ...alert,
      title: `БАЗА ПОСТРОЕНА: ${translateOutpostNameInText(builtMatch[1])}!`,
      detail: 'Открыта стартовая площадка, заправка и доступ к Ангару.',
    };
  }

  if (title.startsWith('UPGRADED:')) {
    return {
      ...alert,
      title: `УЛУЧШЕНО: ${title.slice('UPGRADED:'.length).trim()}`,
    };
  }

  const EXACT_ALERTS: Record<string, { title: string; detail?: string }> = {
    'IGNITION — LIFTOFF!': {
      title: 'ЗАЖИГАНИЕ — СТАРТ!',
      detail: 'Рулите [W/A/S/D] · [Shift/Ctrl] Мощность · [Z] Стоп 0%',
    },
    'LIFTOFF!': {
      title: 'СТАРТ!',
      detail: 'Двигатели выведены на режим подъёма.',
    },
    'SIDE BOOSTERS EMPTY — PRESS [X]': {
      title: 'УСКОРИТЕЛИ ПУСТЫ — НАЖМИТЕ [X]',
      detail: 'Сбросьте пустые ускорители, чтобы сэкономить топливо.',
    },
    'SIDE BOOSTERS DROPPED': {
      title: 'БОКОВЫЕ УСКОРИТЕЛИ СБРОШЕНЫ',
      detail: 'Мёртвый груз отделён — ракета стала легче!',
    },
    'NOSE CONE DROPPED': {
      title: 'ОБТЕКАТЕЛЬ СБРОШЕН',
      detail: 'Парашют разблокирован для посадки в атмосфере.',
    },
    'HIGH AIR DRAG & SHIP HEAT': {
      title: 'СИЛЬНОЕ СОПРОТИВЛЕНИЕ И НАГРЕВ',
      detail: 'Обтекатель сброшен слишком рано в плотной атмосфере!',
    },
    'PARACHUTE BLOCKED': {
      title: 'ПАРАШЮТ ЗАБЛОКИРОВАН',
      detail: 'Сначала сбросьте носовой обтекатель клавишей [F]!',
    },
    'NO AIR — PARACHUTE OFF': {
      title: 'НЕТ ВОЗДУХА — ПАРАШЮТ НЕ РАБОТАЕТ',
      detail: 'Здесь вакуум! Гасите скорость тормозными двигателями.',
    },
    'PARACHUTE OPENED': {
      title: 'ПАРАШЮТ РАСКРЫТ',
      detail: 'Купол наполнен — скорость снижения падает.',
    },
    'PARACHUTE RIPPED!': {
      title: 'ПАРАШЮТ ПОРВАН!',
      detail: 'Слишком высокая скорость при раскрытии — садитесь на двигателях!',
    },
    'SHIP HEAT WARNING': {
      title: 'ВНИМАНИЕ: ПЕРЕГРЕВ КОРАБЛЯ',
      detail: 'Сбросьте скорость или улучшите теплозащиту в Ангаре!',
    },
    'OUT OF FUEL': {
      title: 'ТОПЛИВО ЗАКОНЧИЛОСЬ',
      detail: 'Основной бак пуст.',
    },
    'SAFE LANDING!': {
      title: 'УСПЕШНАЯ ПОСАДКА!',
      detail: 'Нажмите [E], чтобы выйти на поверхность (EVA).',
    },
    'HARD BOUNCE': {
      title: 'ЖЁСТКИЙ ОТСКОК',
      detail: 'Смягчите снижение коротким импульсом двигателя!',
    },
    'APPROACH CHECKPOINT SAVED': {
      title: 'КОНТРОЛЬНАЯ ТОЧКА СОХРАНЕНА',
      detail: 'Вход в сферу тяготения — при аварии можно повторить заход.',
    },
    'APPROACH CHECKPOINT RESTORED': {
      title: 'КОНТРОЛЬНАЯ ТОЧКА ЗАГРУЖЕНА',
      detail: 'Возврат к безопасному заходу на посадку.',
    },
    'SHIP DAMAGED': {
      title: 'КОРАБЛЬ ПОВРЕЖДЁН',
    },
    'CARGO BANKED': {
      title: 'ГРУЗ ПЕРЕДАН НА СКЛАД',
      detail: 'Собранные кристаллы сохранены в Ангаре.',
    },
    'UNBANKED CARGO LOST': {
      title: 'НЕДОСТАВЛЕННЫЙ ГРУЗ ПОТЕРЯН',
      detail: 'В сложном режиме авария уничтожает образцы на борту.',
    },
    'NO PROPELLANT': {
      title: 'НЕТ ТОПЛИВА',
      detail: 'Вернитесь в Ангар базы или на Землю для дозаправки.',
    },
    'TOO FAR FROM LANDER': {
      title: 'СЛИШКОМ ДАЛЕКО ОТ РАКЕТЫ',
      detail: 'Подойдите ближе 7 м к кораблю, чтобы подняться на борт.',
    },
    'BOARDED LANDER': {
      title: 'ВЫ НА БОРТУ РАКЕТЫ',
      detail: 'Нажмите [Пробел] для старта или откройте Ангар.',
    },
    'FLAG PLANTED': {
      title: 'ФЛАГ УСТАНОВЛЕН',
      detail: 'Место высадки успешно отмечено на поверхности!',
    },
    'OUTPOST ALREADY BUILT': {
      title: 'БАЗА УЖЕ ПОСТРОЕНА',
      detail: 'Стартовая площадка и Ангар уже работают.',
    },
    'INSUFFICIENT RESOURCES': {
      title: 'НЕ ХВАТАЕТ РЕСУРСОВ',
      detail: 'Добудьте больше кристаллов на поверхности планет.',
    },
    'OUTPOST REQUIRED': {
      title: 'НУЖНА БАЗА НА ПЛАНЕТЕ',
      detail: 'Сначала приземлитесь на эту планету и постройте базу.',
    },
    'Landing legs deployed': {
      title: 'Посадочные опоры выпущены',
    },
    'Landing legs stowed': {
      title: 'Посадочные опоры убраны',
    },
  };

  const mapped = EXACT_ALERTS[title];
  if (mapped) {
    return {
      ...alert,
      title: mapped.title,
      detail: mapped.detail ?? detail,
    };
  }

  return alert;
}

function translatePlanetNameInText(raw: string): string {
  const upper = raw.trim().toUpperCase();
  for (const id of Object.keys(PLANETS) as PlanetId[]) {
    if (PLANETS[id].name.toUpperCase() === upper) {
      return PLANETS_RU[id].name.toUpperCase();
    }
  }
  return raw;
}

function translateOutpostNameInText(raw: string): string {
  const upper = raw.trim().toUpperCase();
  for (const id of Object.keys(PLANETS) as PlanetId[]) {
    if (PLANETS[id].outpostName.toUpperCase() === upper) {
      return PLANETS_RU[id].outpostName.toUpperCase();
    }
  }
  return raw;
}

function translateFailureRu(report: FailureReport): FailureReport {
  switch (report.reason) {
    case 'IMPACT_FAST':
      return {
        ...report,
        title: 'Слишком жёсткая посадка',
        detail: `Корабль ударился о поверхность на скорости ${
          report.impactSpeed !== undefined ? report.impactSpeed.toFixed(1) : 'высокой'
        } м/с — корпус не выдержал перегрузки.`,
        tip: 'Начинайте тормозить заранее, когда кольцо радара становится оранжевым! В атмосфере откройте парашют [P], а в вакууме (Луна, Меркурий) гасите скорость двигателями ниже 8 м/с.',
      };
    case 'IMPACT_TILT':
      return {
        ...report,
        title: 'Опрокидывание при посадке',
        detail: `Корабль коснулся грунта под углом ${
          report.tiltDeg !== undefined ? Math.round(report.tiltDeg) : 'слишком большим'
        }° и завалился на бок.`,
        tip: 'Перед посадкой выровняйте нос строго вертикально (наклон < 15°) и погасите боковой снос короткими нажатиями [W/A/S/D].',
      };
    case 'NO_LEGS':
      return {
        ...report,
        title: 'Посадка без опор',
        detail: 'Двигательное сопло ударилось о грунт — посадочные опоры не были выпущены!',
        tip: 'Всегда нажимайте [G] (Посадочные опоры) перед касанием поверхности и следите за зелёным индикатором «ВЫПУЩЕНЫ».',
      };
    case 'OVERHEAT':
      return {
        ...report,
        title: 'Перегрев корпуса',
        detail: `Температура обшивки достигла ${
          report.temperature !== undefined ? Math.round(report.temperature) : 'критических'
        } K — теплозащита разрушена.`,
        tip: 'Гасите скорость заранее [B] перед входом в плотную атмосферу, не сбрасывайте обтекатель слишком рано, а для Венеры и Меркурия улучшите Теплозащиту в Ангаре.',
      };
    case 'SUN_MELT':
      return {
        ...report,
        title: 'Испарение у Солнца',
        detail: 'Корабль подошёл слишком близко к солнечной короне и расплавился от чудовищного жара.',
        tip: 'Держите безопасную дистанцию от Солнца при перелёте к Меркурию и установите улучшенную Теплозащиту в Ангаре.',
      };
    case 'FUEL_STRANDED':
    default:
      return {
        ...report,
        title: 'Топливо полностью исчерпано',
        detail: 'Корабль остался без топлива в открытом космосе.',
        tip: 'Сбрасывайте пустые боковые ускорители [X] при 0%, выключайте тягу на [Z] для полёта накатом в космосе и улучшайте Топливные баки в Ангаре.',
      };
  }
}

/* =========================================================================
   CONTEXT & HOOK
   ========================================================================= */

export interface I18nContextValue {
  lang: Lang;
  setLang: (lang: Lang) => void;
  t: (key: string, params?: Record<string, string | number>) => string;
  planetName: (id: PlanetId) => string;
  planetSubtitle: (id: PlanetId) => string;
  planetWeather: (id: PlanetId) => string;
  planetOutpostName: (id: PlanetId) => string;
  resourceName: (id: ResourceId) => string;
  resourceShort: (id: ResourceId) => string;
  difficultyLabel: (id: DifficultyId) => string;
  difficultySubtitle: (id: DifficultyId) => string;
  upgradeTitle: (key: UpgradeKey) => string;
  upgradeDesc: (key: UpgradeKey) => string;
  upgradeTierName: (key: UpgradeKey, tier: number) => string;
  upgradeTierSummary: (key: UpgradeKey, tier: number) => string;
  translateAlert: (alert: HudAlert) => HudAlert;
  translateFailure: (report: FailureReport) => FailureReport;
  formatDist: (meters: number) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

function createI18nValue(lang: Lang, setLang: (next: Lang) => void): I18nContextValue {
  const t = (key: string, params?: Record<string, string | number>): string => {
    let template = DICT[lang][key] ?? DICT.en[key] ?? key;
    if (params) {
      for (const [k, v] of Object.entries(params)) {
        template = template.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
      }
    }
    return template;
  };

  const planetName = (id: PlanetId): string =>
    lang === 'ru' ? PLANETS_RU[id].name : PLANETS[id].name;

  const planetSubtitle = (id: PlanetId): string =>
    lang === 'ru' ? PLANETS_RU[id].subtitle : PLANETS[id].subtitle;

  const planetWeather = (id: PlanetId): string =>
    lang === 'ru' ? PLANETS_RU[id].weather : PLANETS[id].weatherLabel;

  const planetOutpostName = (id: PlanetId): string =>
    lang === 'ru' ? PLANETS_RU[id].outpostName : PLANETS[id].outpostName;

  const resourceName = (id: ResourceId): string =>
    lang === 'ru' ? RESOURCES_RU[id].name : RESOURCE_META[id].name;

  const resourceShort = (id: ResourceId): string =>
    lang === 'ru' ? RESOURCES_RU[id].short : RESOURCE_META[id].short;

  const difficultyLabel = (id: DifficultyId): string =>
    lang === 'ru' ? DIFFICULTIES_RU[id].label : DIFFICULTIES[id].label;

  const difficultySubtitle = (id: DifficultyId): string =>
    lang === 'ru' ? DIFFICULTIES_RU[id].subtitle : DIFFICULTIES[id].subtitle;

  const upgradeTitle = (key: UpgradeKey): string => {
    if (lang === 'ru') return UPGRADES_RU[key].title;
    return UPGRADE_CATALOG.find((c) => c.key === key)?.title ?? key;
  };

  const upgradeDesc = (key: UpgradeKey): string => {
    if (lang === 'ru') return UPGRADES_RU[key].description;
    return UPGRADE_CATALOG.find((c) => c.key === key)?.description ?? '';
  };

  const upgradeTierName = (key: UpgradeKey, tier: number): string => {
    const idx = Math.max(0, Math.min(3, tier - 1));
    if (lang === 'ru') return UPGRADES_RU[key].tiers[idx]?.name ?? '';
    return UPGRADE_CATALOG.find((c) => c.key === key)?.tiers[idx]?.name ?? '';
  };

  const upgradeTierSummary = (key: UpgradeKey, tier: number): string => {
    const idx = Math.max(0, Math.min(3, tier - 1));
    if (lang === 'ru') return UPGRADES_RU[key].tiers[idx]?.summary ?? '';
    return UPGRADE_CATALOG.find((c) => c.key === key)?.tiers[idx]?.summary ?? '';
  };

  const translateAlert = (alert: HudAlert): HudAlert =>
    lang === 'ru' ? translateAlertRu(alert) : alert;

  const translateFailure = (report: FailureReport): FailureReport =>
    lang === 'ru' ? translateFailureRu(report) : report;

  const formatDist = (meters: number): string => {
    if (!Number.isFinite(meters)) return '---';
    const abs = Math.abs(meters);
    const kmUnit = t('unit.km');
    const mUnit = t('unit.m');
    if (abs >= 10000) return `${(meters / 1000).toFixed(1)} ${kmUnit}`;
    if (abs >= 1000) return `${(meters / 1000).toFixed(2)} ${kmUnit}`;
    return `${Math.round(meters)} ${mUnit}`;
  };

  return {
    lang,
    setLang,
    t,
    planetName,
    planetSubtitle,
    planetWeather,
    planetOutpostName,
    resourceName,
    resourceShort,
    difficultyLabel,
    difficultySubtitle,
    upgradeTitle,
    upgradeDesc,
    upgradeTierName,
    upgradeTierSummary,
    translateAlert,
    translateFailure,
    formatDist,
  };
}

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<Lang>(globalLang);

  useEffect(() => {
    return subscribeLang(setLangState);
  }, []);

  const value = useMemo(() => createI18nValue(lang, setGlobalLang), [lang]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
};

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  const [fallbackLang, setFallbackLang] = useState<Lang>(globalLang);

  useEffect(() => {
    if (ctx) return;
    setFallbackLang(globalLang);
    return subscribeLang(setFallbackLang);
  }, [ctx]);

  const fallbackValue = useMemo(
    () => createI18nValue(fallbackLang, setGlobalLang),
    [fallbackLang]
  );

  return ctx ?? fallbackValue;
}

/* =========================================================================
   INLINE CRISP SVG COUNTRY FLAGS + LANGUAGE SWITCHER COMPONENT
   ========================================================================= */

const UkFlagSvg: React.FC = () => (
  <svg
    className="lang-flag-svg"
    viewBox="0 0 24 16"
    width="18"
    height="12"
    aria-hidden="true"
  >
    <clipPath id="ukFlagClip">
      <rect width="24" height="16" rx="2" />
    </clipPath>
    <g clipPath="url(#ukFlagClip)">
      <rect width="24" height="16" fill="#012169" />
      <path d="M0 0 L24 16 M24 0 L0 16" stroke="#FFFFFF" strokeWidth="3.2" />
      <path d="M0 0 L24 16 M24 0 L0 16" stroke="#C8102E" strokeWidth="1.5" />
      <path d="M12 0 V16 M0 8 H24" stroke="#FFFFFF" strokeWidth="4.6" />
      <path d="M12 0 V16 M0 8 H24" stroke="#C8102E" strokeWidth="2.6" />
    </g>
  </svg>
);

const RuFlagSvg: React.FC = () => (
  <svg
    className="lang-flag-svg"
    viewBox="0 0 24 16"
    width="18"
    height="12"
    aria-hidden="true"
  >
    <clipPath id="ruFlagClip">
      <rect width="24" height="16" rx="2" />
    </clipPath>
    <g clipPath="url(#ruFlagClip)">
      <rect width="24" height="5.34" y="0" fill="#FFFFFF" />
      <rect width="24" height="5.34" y="5.33" fill="#0039A6" />
      <rect width="24" height="5.34" y="10.66" fill="#D52B1E" />
    </g>
  </svg>
);

export interface LanguageSwitcherProps {
  compact?: boolean;
}

export const LanguageSwitcher: React.FC<LanguageSwitcherProps> = ({ compact = false }) => {
  const { lang, setLang } = useI18n();

  return (
    <div
      className={`lang-switcher ${compact ? 'is-compact' : ''}`}
      role="group"
      aria-label="Language Switcher"
    >
      <button
        type="button"
        className={`lang-btn ${lang === 'en' ? 'is-active' : ''}`}
        onClick={() => setLang('en')}
        title="English"
        aria-label="Switch language to English"
        aria-pressed={lang === 'en'}
      >
        <UkFlagSvg />
        <span className="mono">EN</span>
      </button>
      <button
        type="button"
        className={`lang-btn ${lang === 'ru' ? 'is-active' : ''}`}
        onClick={() => setLang('ru')}
        title="Русский"
        aria-label="Переключить язык на русский"
        aria-pressed={lang === 'ru'}
      >
        <RuFlagSvg />
        <span className="mono">RU</span>
      </button>
    </div>
  );
};
