import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Clock,
  Film,
  GraduationCap,
  HelpCircle,
  Play,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
import { useI18n, type Lang } from '../i18n/i18n';
import type { DifficultyId } from '../types/game';

export type SpotlightTarget =
  | 'launch'
  | 'throttle'
  | 'steering'
  | 'boosters'
  | 'fairing'
  | 'radar'
  | 'brake'
  | 'heat'
  | 'chute'
  | 'eva'
  | null;

export type WalkthroughTab = 'guide' | 'video';

export interface WalkthroughModalProps {
  open: boolean;
  difficulty: DifficultyId;
  initialTab?: WalkthroughTab;
  onClose: () => void;
  onSpotlightChange: (target: SpotlightTarget) => void;
}

const VIDEO_CHAPTERS = [
  { id: 'ch1', time: 0, timeLabel: '0:00', labelKey: 'wt.ch1' },
  { id: 'ch2', time: 16, timeLabel: '0:16', labelKey: 'wt.ch2' },
  { id: 'ch3', time: 36, timeLabel: '0:36', labelKey: 'wt.ch3' },
  { id: 'ch4', time: 54, timeLabel: '0:54', labelKey: 'wt.ch4' },
  { id: 'ch5', time: 74, timeLabel: '1:14', labelKey: 'wt.ch5' },
] as const;

interface WalkthroughLesson {
  id: string;
  shortTitle: string;
  title: string;
  spotlight: SpotlightTarget;
  spotlightHint: string;
  whatItIs: string;
  howItWorks: string;
  whenImportant: string;
  keepInMind: string;
}

function buildLessons(difficulty: DifficultyId, lang: Lang): WalkthroughLesson[] {
  if (lang === 'ru') {
    const brakeHowRu =
      difficulty === 'hard'
        ? 'На сложности «Командир» разверните корабль на 180°, чтобы оранжевый значок ⊗ оказался в центре радара, и дайте тягу основным двигателем.'
        : difficulty === 'normal'
        ? 'Удерживайте [B] для включения носовых тормозных двигателей ИЛИ развернитесь на 180° к значку ⊗ и включите основной двигатель для мощного торможения.'
        : 'Просто удерживайте [B] — автопилот сам развернёт ракету и плавно погасит вашу скорость тормозными двигателями.';

    return [
      {
        id: 'launch',
        shortTitle: 'Старт',
        title: '1. Старт и мощность двигателя',
        spotlight: 'launch',
        spotlightHint: 'Смотрите на кнопку ЗАПУСК (справа внизу) и шкалу МОЩНОСТЬ (слева внизу)',
        whatItIs:
          'Запуск двигателей и рычаг мощности задают, с какой силой ваша ракета разгоняется вперёд.',
        howItWorks:
          'Нажмите [ПРОБЕЛ] (или «ЗАПУСК») для старта. Клавиша [Shift] прибавляет мощность, [Ctrl] убавляет, а [Z] мгновенно выключает двигатели на 0%.',
        whenImportant:
          'Держите высокую тягу, чтобы оторваться от притяжения Земли, а выйдя в космос и набрав скорость — нажмите [Z], чтобы лететь накатом.',
        keepInMind:
          'В открытом космосе нет сопротивления воздуха — корабль продолжает лететь сам даже с выключенным двигателем! Наберите скорость, нажмите [Z] и берегите топливо для торможения и посадки.',
      },
      {
        id: 'steering',
        shortTitle: 'Штурвал',
        title: '2. Управление и повороты',
        spotlight: 'steering',
        spotlightHint: 'Смотрите на панель быстрых клавиш прямо над нижней консолью',
        whatItIs:
          'Ракета поворачивается в трёхмерном пространстве с помощью маневровых сопел и поворотного двигателя.',
        howItWorks:
          'Клавиши [W]/[S] наклоняют нос вверх и вниз, а [A]/[D] поворачивают влево и вправо в сторону голубой точки планеты на радаре.',
        whenImportant:
          'Поднявшись на пару сотен метров от старта, плавно направьте нос ракеты к ромбу выбранной планеты в небе и совместите точку с центром радара.',
        keepInMind:
          'Делайте короткие мягкие нажатия вместо того, чтобы зажимать клавиши! На лёгком и среднем режимах бортовой компьютер помогает стабилизировать и плавно доводить курс.',
      },
      {
        id: 'boosters',
        shortTitle: 'Ускорители',
        title: '3. Боковые ускорители (лишний вес)',
        spotlight: 'boosters',
        spotlightHint: 'Смотрите на шкалу БОКОВЫЕ УСКОРИТЕЛИ (слева) и кнопку [X] (справа)',
        whatItIs:
          'Две оранжевые стартовые ракеты по бокам корпуса, которые дают дополнительную тягу, чтобы преодолеть сильное притяжение Земли.',
        howItWorks:
          'Они включаются сами при старте. Следите за жёлтой шкалой «БОКОВЫЕ УСКОРИТЕЛИ» — как только она упадёт до 0%, нажмите [X].',
        whenImportant:
          'Нажимайте [X] (СБРОСИТЬ УСКОРИТЕЛИ) сразу же, как только их топливо закончится!',
        keepInMind:
          'Если забыть сбросить пустые ускорители, вы будете тащить в космос 12 тонн мёртвого металла и потратите почти половину основного бака впустую!',
      },
      {
        id: 'fairing',
        shortTitle: 'Обтекатель',
        title: '4. Носовой обтекатель',
        spotlight: 'fairing',
        spotlightHint: 'Смотрите на кнопку СБРОСИТЬ ОБТЕКАТЕЛЬ [F] (справа внизу)',
        whatItIs:
          'Заострённая защитная крышка на носу ракеты, которая оберегает корпус и парашют при прорыве сквозь плотную атмосферу.',
        howItWorks:
          'Нажмите [F] (СБРОСИТЬ ОБТЕКАТЕЛЬ), чтобы развести обе створки в стороны, когда подниметесь в разрежённый верхний слой или чёрный космос.',
        whenImportant:
          'Сбрасывайте его сразу после выхода из голубой атмосферы Земли — до подлёта к другой планете и до раскрытия парашюта.',
        keepInMind:
          'Если сбросить обтекатель слишком рано в плотном воздухе — корпус начнёт греться. А если забыть сбросить — ваш Парашют окажется заперт внутри при посадке!',
      },
      {
        id: 'radar',
        shortTitle: '3D-радар',
        title: '5. Стеклянный 3D-радар',
        spotlight: 'radar',
        spotlightHint: 'Смотрите на стеклянную сферу 3D-радара по центру внизу',
        whatItIs:
          'Прозрачная 3D-сфера, показывающая всё небо вокруг носа ракеты: слева, справа, сверху, снизу, спереди и позади вас.',
        howItWorks:
          'Перекрестие в центре — куда смотрит нос. Голубая точка — цель СПЕРЕДИ (рулите на неё). Пустая жёлтая стрелка на ободе — цель СЗАДИ (поворачивайте к стрелке). [Tab] меняет целевую планету.',
        whenImportant:
          'Используйте радар весь полёт, чтобы навести голубую точку точно в перекрестие перед разгоном.',
        keepInMind:
          'Когда точка ближе 8° к центру, захват становится ярко-зелёным («ЗАХВАТ ЦЕЛИ»). Улучшайте Радар в Ангаре, чтобы ловить далёкие Меркурий и Титан!',
      },
      {
        id: 'brake',
        shortTitle: 'Тормоз',
        title: '6. Когда и как тормозить',
        spotlight: 'brake',
        spotlightHint: 'Смотрите на кнопку ТОРМОЗ [B] и цветное внешнее кольцо радара',
        whatItIs:
          'Цветное кольцо вокруг радара сравнивает ваш тормозной путь с оставшимся расстоянием до планеты.',
        howItWorks: brakeHowRu,
        whenImportant:
          'ЗЕЛЁНЫЙ = летите спокойно · ЖЁЛТЫЙ = уберите тягу и приготовьтесь · ОРАНЖЕВЫЙ = ТОРМОЗИТЕ! · МИГАЮЩИЙ КРАСНЫЙ = слишком быстро, максимум тормоза!',
        keepInMind:
          'В космосе нет трения воздуха, которое остановит вас само. Если начать тормозить слишком поздно, вы пролетите мимо планеты или сгорите при входе!',
      },
      {
        id: 'heat',
        shortTitle: 'Нагрев',
        title: '7. Нагрев корабля и погода планет',
        spotlight: 'heat',
        spotlightHint: 'Смотрите на шкалу НАГРЕВ КОРАБЛЯ (слева внизу)',
        whatItIs:
          'Показывает температуру обшивки при быстром входе в плотную атмосферу или приближении к Солнцу.',
        howItWorks:
          'Не давайте шкале доходить до красной зоны: гасите скорость заранее перед атмосферой и ставьте более мощную Теплозащиту в Ангаре.',
        whenImportant:
          'Критично при посадке на Марс, Венеру и Титан, а также при сближении с раскалённым Меркурием.',
        keepInMind:
          'На Марсе дуют боковые пыльные бури, на Венере жара 740K и ураганы, а у Меркурия мощный солнечный жар — обязательно улучшите Теплозащиту в Ангаре перед Венерой и Меркурием!',
      },
      {
        id: 'chute',
        shortTitle: 'Посадка',
        title: '8. Парашют и мягкая посадка',
        spotlight: 'chute',
        spotlightHint: 'Смотрите на кнопки ПАРАШЮТ [P] и ПОСАДОЧНЫЕ ОПОРЫ [G] (справа)',
        whatItIs:
          'Тормозной купол и амортизирующие опоры, которые позволяют мягко сесть на поверхность без аварии.',
        howItWorks:
          'На планете с воздухом сначала притормозите, нажмите [P] для парашюта, выпустите опоры [G], держите ракету вертикально и слегка подгазовывайте [Shift] перед самой землёй (< 8 м/с).',
        whenImportant:
          'На финальном снижении: не открывайте парашют на огромной скорости (порвётся!) и всегда проверяйте, что опоры выпущены.',
        keepInMind:
          'На Луне и Меркурии НЕТ воздуха (вакуум) — парашют там бесполезен! На безвоздушных мирах нужно тормозить и садиться только двигателями.',
      },
      {
        id: 'eva',
        shortTitle: 'EVA и база',
        title: '9. Выход в космос (EVA), кристаллы и Ангар',
        spotlight: 'eva',
        spotlightHint: 'После посадки справа появится кнопка ВЫХОД В КОСМОС [E], а сверху — АНГАР',
        whatItIs:
          'EVA (внекорабельная деятельность) — выход космонавта наружу на поверхность планеты!',
        howItWorks:
          'После мягкой посадки нажмите [E], чтобы выйти. Ходите на [WASD], подлетайте на ранце [ПРОБЕЛ], удерживайте [E] у кристаллов для добычи, [F] — флаг, [O] — построить базу.',
        whenImportant:
          'Кристаллы нужны для улучшений в Ангаре, а построенные базы открывают новые стартовые площадки на далёких планетах!',
        keepInMind:
          'Сначала слетайте на Луну за кристаллами гелия-3, затем откройте Ангар и улучшите Баки, Двигатели, Радар и Теплозащиту для Марса, Венеры, Меркурия и Титана!',
      },
    ];
  }

  const brakeHow =
    difficulty === 'hard'
      ? 'On Hard (Commander), rotate your ship 180° until the orange ⊗ Retrograde icon sits in the center of your radar, then fire main engines to slow down.'
      : difficulty === 'normal'
      ? 'Hold [B] to fire reverse thrusters automatically, OR flip 180° onto the orange ⊗ icon and fire main engines for even stronger braking.'
      : 'Hold [B] and your flight computer automatically flips around and fires reverse thrusters to slow you down smoothly.';

  return [
    {
      id: 'launch',
      shortTitle: 'Launch',
      title: '1. Launch & Engine Power',
      spotlight: 'launch',
      spotlightHint: 'Look at IGNITE LAUNCH (bottom-right) & POWER bar (bottom-left)',
      whatItIs:
        'Your main engine ignition and throttle power control how hard your rocket pushes forward.',
      howItWorks:
        'Press [SPACE] (or click IGNITE LAUNCH) to lift off. Use [Shift] to add power, [Ctrl] to lower power, or [Z] to instantly cut engines to 0%.',
      whenImportant:
        'Use 100% power to escape heavy planet gravity, then tap [Z] to cut engines once you are moving fast in space.',
      keepInMind:
        'In empty space there is no air friction — you keep gliding forever with engines OFF! Get up to speed, press [Z] to coast, and save your fuel for braking and landing.',
    },
    {
      id: 'steering',
      shortTitle: 'Steer',
      title: '2. Steering Your Ship',
      spotlight: 'steering',
      spotlightHint: 'Look at the Quick Controls Strip above the bottom console',
      whatItIs:
        'Your rocket tilts and turns in 3D space using steering thrusters and engine gimbals.',
      howItWorks:
        'Tap [W]/[S] to pitch your nose Up/Down, and [A]/[D] to turn Left/Right toward the glowing cyan planet dot on your radar.',
      whenImportant:
        'After climbing a few hundred meters off the pad, gently steer toward your target diamond in the sky and center it on the radar.',
      keepInMind:
        'Use gentle short taps instead of holding keys down! On Easy & Normal, your flight computer helps steady and curve your ship toward wherever you point.',
    },
    {
      id: 'boosters',
      shortTitle: 'Boosters',
      title: '3. Side Boosters (Dead Weight)',
      spotlight: 'boosters',
      spotlightHint: 'Look at SIDE BOOSTERS gauge (bottom-left) & DROP SIDE BOOSTERS [X]',
      whatItIs:
        'Two orange strap-on launch rockets bolted to the sides of your ship that give extra punch to escape Earth’s heavy gravity.',
      howItWorks:
        'They fire automatically when you launch. Watch the yellow SIDE BOOSTERS fuel bar — once it hits 0%, press [X] to detach them.',
      whenImportant:
        'Press [X] (DROP SIDE BOOSTERS) immediately as soon as the yellow Side Boosters bar runs empty!',
      keepInMind:
        'If you forget to drop empty boosters, you drag 12 tons of useless dead metal through space and waste nearly half of your main fuel tank!',
    },
    {
      id: 'fairing',
      shortTitle: 'Nose Cone',
      title: '4. Nose Cone (Fairing)',
      spotlight: 'fairing',
      spotlightHint: 'Look at DROP NOSE CONE [F] switch (bottom-right)',
      whatItIs:
        'The pointed aerodynamic shell covering the top of your rocket that shields your ship and parachute while punching through thick air.',
      howItWorks:
        'Press [F] (DROP NOSE CONE) to pop the two shell halves off cleanly once you reach thin upper air or black space.',
      whenImportant:
        'Drop it right after leaving Earth’s thick blue atmosphere — before you cruise to another planet or try to open your parachute.',
      keepInMind:
        'Popping it too early in thick air heats up your ship — and forgetting to drop it traps your Parachute locked inside when you try to land!',
    },
    {
      id: 'radar',
      shortTitle: '3D Radar',
      title: '5. 3D Glass-Globe Radar',
      spotlight: 'radar',
      spotlightHint: 'Look at the Glass-Globe 3D Radar (bottom-center)',
      whatItIs:
        'A transparent 3D glass sphere showing the entire sky around your rocket nose — left, right, up, down, in front, and behind you.',
      howItWorks:
        'Center crosshair = where your nose points. Solid cyan dot = target planet is IN FRONT (steer toward it). Hollow amber rim arrow = planet is BEHIND YOU (turn toward the arrow). Press [Tab] to switch target planet.',
      whenImportant:
        'Use it constantly during space travel to line up your planet dot in the center crosshair before accelerating.',
      keepInMind:
        'When the dot sits within 8° of center, it turns bright green (LOCKED ON). You can also upgrade your Radar in the Hangar to lock distant worlds like Mercury and Titan!',
    },
    {
      id: 'brake',
      shortTitle: 'Brakes',
      title: '6. Hitting the Brakes',
      spotlight: 'brake',
      spotlightHint: 'Look at HIT BRAKES [B] switch & the colored Outer Ring on Radar',
      whatItIs:
        'The colored ring wrapping the outside of your radar compares how far you need to stop against how far away your target planet is.',
      howItWorks: brakeHow,
      whenImportant:
        'GREEN = Cruise safely · AMBER = Cut power & get ready · ORANGE = BRAKE NOW! · FLASHING RED = Too fast, max braking!',
      keepInMind:
        'Space has NO air friction to slow you down automatically. Waiting until the last second means zooming right past the planet or burning up on entry!',
    },
    {
      id: 'heat',
      shortTitle: 'Heat',
      title: '7. Ship Heat & Planet Weather',
      spotlight: 'heat',
      spotlightHint: 'Look at the SHIP HEAT gauge (bottom-left)',
      whatItIs:
        'Measures how hot your outer hull gets from slamming into thick atmospheres too fast or flying too close to the blazing Sun.',
      howItWorks:
        'Keep the Ship Heat bar below the red danger zone by braking before entering thick air, and by installing stronger Heat Shields in the Hangar.',
      whenImportant:
        'Critical when descending into Mars, Venus, or Titan, and whenever traveling inward toward sun-scorched Mercury.',
      keepInMind:
        'Mars has dust crosswinds, Venus has scorching 740K heat & acid gales, and Mercury has intense solar heat — upgrade your Heat Shield in the Hangar before attempting Venus or Mercury!',
    },
    {
      id: 'chute',
      shortTitle: 'Landing',
      title: '8. Parachute & Soft Touchdown',
      spotlight: 'chute',
      spotlightHint: 'Look at PARACHUTE [P] & LANDING LEGS [G] (bottom-right)',
      whatItIs:
        'Your striped braking canopy and shock-absorbing legs that bring you gently onto a planet surface without crashing.',
      howItWorks:
        'In an atmosphere, slow down first, press [P] to pop your parachute, press [G] for Landing Legs, keep upright, and gently tap [Shift] right before ground to land softly (< 8 m/s).',
      whenImportant:
        'During final descent — never open the chute while going too fast (it will shred!) and always check that legs are deployed before touchdown.',
      keepInMind:
        'The Moon and Mercury have NO air (vacuum) — parachutes do nothing there! On airless worlds you MUST brake and cushion your landing using your rocket engine.',
    },
    {
      id: 'eva',
      shortTitle: 'EVA & Base',
      title: '9. Spacewalk (EVA), Crystals & Upgrades',
      spotlight: 'eva',
      spotlightHint: 'After touchdown, SPACEWALK (EVA) [E] appears bottom-right & HANGAR at top',
      whatItIs:
        'EVA stands for Extra-Vehicular Activity — stepping outside your landed rocket as the astronaut to explore on foot!',
      howItWorks:
        'After safe touchdown, press [E] to step outside. Walk with [WASD], jetpack-hop with [SPACE], hold [E] near glowing crystals to mine, press [F] to plant your flag, and [O] to build an Outpost.',
      whenImportant:
        'Mining crystals and building Outposts lets you upgrade your rocket and launch freshly assembled rockets directly from distant worlds!',
      keepInMind:
        'Visit The Moon first to mine Helium-3 crystals, then open the Hangar to upgrade Fuel, Engines, Radar, and Heat Shield so you can conquer Mars, Venus, Mercury, and Titan!',
    },
  ];
}

function renderLessonIllustration(lessonId: string, lang: Lang) {
  const ru = lang === 'ru';
  switch (lessonId) {
    case 'launch':
      return (
        <svg viewBox="0 0 260 112" className="wt-svg" aria-hidden="true">
          <rect x="0" y="0" width="260" height="112" rx="8" fill="#0A1122" />
          <line x1="20" y1="96" x2="110" y2="96" stroke="#3B507A" strokeWidth="2" />
          <g transform="translate(62, 54)">
            <path d="M0 -34 L9 -16 L9 14 L-9 14 L-9 -16 Z" fill="#F4F1EA" stroke="#2CE6FF" strokeWidth="1.2" />
            <rect x="-15" y="-6" width="5" height="20" rx="2" fill="#FF5A26" />
            <rect x="10" y="-6" width="5" height="20" rx="2" fill="#FF5A26" />
            <polygon points="-7,14 7,14 0,36" fill="#FFB020" />
            <polygon points="-3,14 3,14 0,26" fill="#FFF3C4" />
          </g>
          <rect x="134" y="18" width="16" height="66" rx="8" fill="#131E36" stroke="#4D6491" strokeWidth="1.5" />
          <rect x="137" y="34" width="10" height="47" rx="5" fill="url(#wtFlameGrad)" />
          <defs>
            <linearGradient id="wtFlameGrad" x1="0" y1="1" x2="0" y2="0">
              <stop offset="0%" stopColor="#FF5A26" />
              <stop offset="100%" stopColor="#FFB020" />
            </linearGradient>
          </defs>
          <text x="160" y="33" fill="#38E59B" fontSize="9.5" fontFamily="JetBrains Mono, monospace" fontWeight="700">
            {ru ? '[ПРОБЕЛ] СТАРТ' : '[SPACE] LIFTOFF'}
          </text>
          <text x="160" y="54" fill="#F4F1EA" fontSize="9.5" fontFamily="JetBrains Mono, monospace">SHIFT / CTRL</text>
          <text x="160" y="66" fill="#9EB0CC" fontSize="8.5" fontFamily="Inter, sans-serif">
            {ru ? 'Мощность +/-' : 'Power Up / Down'}
          </text>
          <rect x="158" y="75" width="92" height="20" rx="5" fill="rgba(255,90,38,0.18)" stroke="#FF5A26" strokeWidth="1" />
          <text x="164" y="88" fill="#FFB020" fontSize="9" fontFamily="JetBrains Mono, monospace" fontWeight="700">
            {ru ? '[Z] 0% НАКАТ' : '[Z] 0% GLIDE'}
          </text>
        </svg>
      );

    case 'steering':
      return (
        <svg viewBox="0 0 260 112" className="wt-svg" aria-hidden="true">
          <rect x="0" y="0" width="260" height="112" rx="8" fill="#0A1122" />
          <path d="M48 86 Q 112 28, 206 38" fill="none" stroke="#2CE6FF" strokeWidth="2" strokeDasharray="5 4" />
          <circle cx="212" cy="38" r="14" fill="#247BA0" stroke="#2CE6FF" strokeWidth="1.8" />
          <circle cx="212" cy="38" r="19" fill="none" stroke="rgba(44,230,255,0.45)" strokeWidth="1" />
          <g transform="translate(88, 56) rotate(48)">
            <path d="M0 -18 L6 -6 L6 12 L-6 12 L-6 -6 Z" fill="#F4F1EA" />
            <polygon points="-4,12 4,12 0,22" fill="#FFB020" />
          </g>
          <g transform="translate(124, 60)" fontFamily="JetBrains Mono, monospace" fontSize="9" fontWeight="700">
            <rect x="26" y="0" width="20" height="18" rx="4" fill="#1E2942" stroke="#2CE6FF" />
            <text x="33" y="12" fill="#2CE6FF">W</text>
            <rect x="4" y="21" width="20" height="18" rx="4" fill="#1E2942" stroke="#2CE6FF" />
            <text x="11" y="33" fill="#2CE6FF">A</text>
            <rect x="26" y="21" width="20" height="18" rx="4" fill="#1E2942" stroke="#2CE6FF" />
            <text x="33" y="33" fill="#2CE6FF">S</text>
            <rect x="48" y="21" width="20" height="18" rx="4" fill="#1E2942" stroke="#2CE6FF" />
            <text x="55" y="33" fill="#2CE6FF">D</text>
            <text x="74" y="13" fill="#9EB0CC" fontSize="8.5" fontFamily="Inter, sans-serif">
              {ru ? 'Вверх / Вниз' : 'Up / Down'}
            </text>
            <text x="74" y="32" fill="#9EB0CC" fontSize="8.5" fontFamily="Inter, sans-serif">
              {ru ? 'Влево / Вправо' : 'Left / Right'}
            </text>
          </g>
        </svg>
      );

    case 'boosters':
      return (
        <svg viewBox="0 0 260 112" className="wt-svg" aria-hidden="true">
          <rect x="0" y="0" width="260" height="112" rx="8" fill="#0A1122" />
          <g transform="translate(88, 56)">
            <path d="M0 -34 L9 -16 L9 24 L-9 24 L-9 -16 Z" fill="#F4F1EA" />
            <polygon points="-5,24 5,24 0,38" fill="#2CE6FF" />
          </g>
          <g transform="translate(52, 66) rotate(-22)">
            <rect x="-5" y="-18" width="10" height="34" rx="4" fill="#FF5A26" stroke="#FFB020" strokeWidth="1.2" />
          </g>
          <g transform="translate(124, 66) rotate(22)">
            <rect x="-5" y="-18" width="10" height="34" rx="4" fill="#FF5A26" stroke="#FFB020" strokeWidth="1.2" />
          </g>
          <path d="M72 58 L60 62" stroke="#FFB020" strokeWidth="2" />
          <path d="M104 58 L116 62" stroke="#FFB020" strokeWidth="2" />
          <text x="146" y="32" fill="#FFB020" fontSize="9" fontFamily="JetBrains Mono, monospace" fontWeight="700">
            {ru ? 'УСКОРИТЕЛИ: 0%' : 'SIDE BOOSTERS: 0%'}
          </text>
          <rect x="146" y="38" width="100" height="8" rx="4" fill="#182238" stroke="#FFB020" strokeWidth="1" />
          <rect x="146" y="56" width="100" height="24" rx="6" fill="rgba(255,176,32,0.18)" stroke="#FFB020" strokeWidth="1.2" />
          <text x="152" y="71" fill="#F4F1EA" fontSize="9.5" fontFamily="JetBrains Mono, monospace" fontWeight="700">
            {ru ? 'НАЖМИТЕ [X]!' : 'PRESS [X] DROP!'}
          </text>
          <text x="146" y="95" fill="#9EB0CC" fontSize="8.5" fontFamily="Inter, sans-serif">
            {ru ? 'Сбросит 12 т груза' : 'Sheds 12t dead weight'}
          </text>
        </svg>
      );

    case 'fairing':
      return (
        <svg viewBox="0 0 260 112" className="wt-svg" aria-hidden="true">
          <rect x="0" y="0" width="260" height="112" rx="8" fill="#0A1122" />
          <path d="M0 90 Q 130 68, 260 90 L 260 112 L 0 112 Z" fill="rgba(44, 230, 255, 0.16)" />
          <path d="M0 90 Q 130 68, 260 90" fill="none" stroke="#2CE6FF" strokeWidth="1.2" strokeDasharray="4 3" />
          <text x="12" y="104" fill="#2CE6FF" fontSize="8" fontFamily="JetBrains Mono, monospace">
            {ru ? 'ПЛОТНЫЙ ВОЗДУХ' : 'THICK AIR BELOW'}
          </text>
          <text x="166" y="20" fill="#9EB0CC" fontSize="8" fontFamily="JetBrains Mono, monospace">
            {ru ? 'КОСМОС ВЫШЕ' : 'SPACE ABOVE'}
          </text>
          <g transform="translate(104, 60)">
            <rect x="-8" y="0" width="16" height="26" rx="2" fill="#F4F1EA" />
            <circle cx="0" cy="-6" r="6" fill="#FF5A26" stroke="#F4F1EA" strokeWidth="1.2" />
            <path d="M-16 -24 Q-26 -8 -18 8 L-13 6 L-13 -22 Z" fill="#CBD5E1" transform="rotate(-24 -16 -8)" />
            <path d="M16 -24 Q26 -8 18 8 L13 6 L13 -22 Z" fill="#CBD5E1" transform="rotate(24 16 -8)" />
          </g>
          <rect x="148" y="34" width="102" height="24" rx="6" fill="rgba(44,230,255,0.16)" stroke="#2CE6FF" strokeWidth="1.2" />
          <text x="155" y="49" fill="#2CE6FF" fontSize="9.5" fontFamily="JetBrains Mono, monospace" fontWeight="700">
            {ru ? 'НАЖМИТЕ [F]!' : 'PRESS [F] POP!'}
          </text>
          <text x="148" y="72" fill="#38E59B" fontSize="8.5" fontFamily="Inter, sans-serif">
            {ru ? 'Откроет парашют [P]' : 'Unlocks Parachute [P]'}
          </text>
        </svg>
      );

    case 'radar':
      return (
        <svg viewBox="0 0 260 112" className="wt-svg" aria-hidden="true">
          <rect x="0" y="0" width="260" height="112" rx="8" fill="#0A1122" />
          <g transform="translate(60, 56)">
            <circle cx="0" cy="0" r="42" fill="#0D162E" stroke="#38E59B" strokeWidth="3.5" />
            <ellipse cx="0" cy="0" rx="38" ry="14" fill="none" stroke="rgba(44,230,255,0.22)" />
            <ellipse cx="0" cy="0" rx="14" ry="38" fill="none" stroke="rgba(44,230,255,0.22)" />
            <line x1="-8" y1="0" x2="8" y2="0" stroke="#F4F1EA" strokeWidth="1.4" />
            <line x1="0" y1="-8" x2="0" y2="8" stroke="#F4F1EA" strokeWidth="1.4" />
            <line x1="0" y1="0" x2="18" y2="-16" stroke="#2CE6FF" strokeWidth="1.2" strokeDasharray="2 2" />
            <circle cx="18" cy="-16" r="5" fill="#2CE6FF" stroke="#F4F1EA" strokeWidth="1" />
            <g transform="translate(-31, 22) rotate(145)">
              <polygon points="6,0 -5,-5 -2,0 -5,5" fill="#0A1122" stroke="#FFB020" strokeWidth="1.8" />
            </g>
          </g>
          <circle cx="122" cy="28" r="5" fill="#2CE6FF" stroke="#F4F1EA" strokeWidth="1" />
          <text x="132" y="31" fill="#2CE6FF" fontSize="9" fontFamily="JetBrains Mono, monospace" fontWeight="700">
            {ru ? 'ВПЕРЕДИ (рули сюда)' : 'IN FRONT (Steer here)'}
          </text>
          <polygon points="127,56 117,51 120,56 117,61" fill="#0A1122" stroke="#FFB020" strokeWidth="1.6" />
          <text x="132" y="59" fill="#FFB020" fontSize="9" fontFamily="JetBrains Mono, monospace" fontWeight="700">
            {ru ? 'СЗАДИ (поверни туда)' : 'BEHIND (Turn toward)'}
          </text>
          <text x="118" y="86" fill="#38E59B" fontSize="8.8" fontFamily="JetBrains Mono, monospace">
            {ru ? '+ ЦЕНТР = ЗАХВАТ ЦЕЛИ!' : '+ CENTER = LOCKED ON!'}
          </text>
        </svg>
      );

    case 'brake':
      return (
        <svg viewBox="0 0 260 112" className="wt-svg" aria-hidden="true">
          <rect x="0" y="0" width="260" height="112" rx="8" fill="#0A1122" />
          <g transform="translate(56, 56)">
            <circle cx="0" cy="0" r="36" fill="#0D162E" stroke="#1E2942" strokeWidth="7" />
            <path d="M0 -36 A36 36 0 0 1 36 0" fill="none" stroke="#38E59B" strokeWidth="6" />
            <path d="M36 0 A36 36 0 0 1 0 36" fill="none" stroke="#FFB020" strokeWidth="6" />
            <path d="M0 36 A36 36 0 0 1 -36 0" fill="none" stroke="#FF5A26" strokeWidth="6" />
            <path d="M-36 0 A36 36 0 0 1 0 -36" fill="none" stroke="#FF4757" strokeWidth="6" />
            <circle cx="0" cy="0" r="10" fill="rgba(255,138,56,0.18)" stroke="#FF8A38" strokeWidth="2" />
            <line x1="-6" y1="-6" x2="6" y2="6" stroke="#FFB020" strokeWidth="2" />
            <line x1="6" y1="-6" x2="-6" y2="6" stroke="#FFB020" strokeWidth="2" />
          </g>
          <g fontFamily="JetBrains Mono, monospace" fontSize="8.5" fontWeight="700">
            <text x="108" y="25" fill="#38E59B">{ru ? '● ЗЕЛЁНЫЙ: Крейсер' : '● GREEN: Cruise Safely'}</text>
            <text x="108" y="45" fill="#FFB020">{ru ? '● ЖЁЛТЫЙ: Приготовься' : '● AMBER: Prepare to Brake'}</text>
            <text x="108" y="65" fill="#FF5A26">{ru ? '● ОРАНЖ: ЗАЖМИ [B]!' : '● ORANGE: HOLD [B] NOW!'}</text>
            <text x="108" y="85" fill="#FF4757">{ru ? '● КРАСНЫЙ: Перелёт!' : '● RED: Overshoot! Max Burn'}</text>
            <text x="108" y="102" fill="#9EB0CC" fontSize="8" fontFamily="Inter, sans-serif">
              {ru ? '⊗ = направление торможения' : '⊗ = Reverse braking direction'}
            </text>
          </g>
        </svg>
      );

    case 'heat':
      return (
        <svg viewBox="0 0 260 112" className="wt-svg" aria-hidden="true">
          <rect x="0" y="0" width="260" height="112" rx="8" fill="#0A1122" />
          <path d="M30 76 Q 66 24, 102 76" fill="none" stroke="#FF5A26" strokeWidth="4" opacity="0.85" />
          <path d="M38 82 Q 66 38, 94 82" fill="none" stroke="#FFB020" strokeWidth="2.5" />
          <g transform="translate(66, 66)">
            <path d="M0 -18 L8 -4 L8 14 L-8 14 L-8 -4 Z" fill="#F4F1EA" />
          </g>
          <text x="118" y="26" fill="#FF4757" fontSize="9" fontFamily="JetBrains Mono, monospace" fontWeight="700">
            {ru ? 'ПЕРЕГРЕВ КОРАБЛЯ' : 'SHIP HEAT WARNING'}
          </text>
          <rect x="118" y="33" width="128" height="10" rx="5" fill="#182238" stroke="#4D6491" />
          <rect x="118" y="33" width="102" height="10" rx="5" fill="url(#wtHeatBar)" />
          <defs>
            <linearGradient id="wtHeatBar" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#38E59B" />
              <stop offset="55%" stopColor="#FFB020" />
              <stop offset="100%" stopColor="#FF4757" />
            </linearGradient>
          </defs>
          <text x="118" y="61" fill="#FF8A5B" fontSize="8.5" fontFamily="Inter, sans-serif">
            {ru ? '• Марс: пыльные бури' : '• Mars: Dust crosswinds'}
          </text>
          <text x="118" y="76" fill="#FFD972" fontSize="8.5" fontFamily="Inter, sans-serif">
            {ru ? '• Венера: пекло 740K' : '• Venus: 740K scorching heat'}
          </text>
          <text x="118" y="91" fill="#2CE6FF" fontSize="8.5" fontFamily="Inter, sans-serif">
            {ru ? '• Улучши теплозащиту в Ангаре!' : '• Upgrade Heat Shield in Hangar!'}
          </text>
        </svg>
      );

    case 'chute':
      return (
        <svg viewBox="0 0 260 112" className="wt-svg" aria-hidden="true">
          <rect x="0" y="0" width="260" height="112" rx="8" fill="#0A1122" />
          <text x="12" y="18" fill="#38E59B" fontSize="8.5" fontFamily="JetBrains Mono, monospace" fontWeight="700">
            {ru ? 'ЕСТЬ ВОЗДУХ (Марс)' : 'WITH AIR (Mars/Titan)'}
          </text>
          <path d="M40 44 A22 20 0 0 1 84 44 Z" fill="#FF5A26" stroke="#F4F1EA" strokeWidth="1.2" />
          <line x1="44" y1="44" x2="62" y2="66" stroke="#CBD5E1" strokeWidth="1" />
          <line x1="80" y1="44" x2="62" y2="66" stroke="#CBD5E1" strokeWidth="1" />
          <rect x="57" y="66" width="10" height="16" rx="2" fill="#F4F1EA" />
          <line x1="57" y1="80" x2="51" y2="90" stroke="#38E59B" strokeWidth="2" />
          <line x1="67" y1="80" x2="73" y2="90" stroke="#38E59B" strokeWidth="2" />
          <line x1="16" y1="92" x2="112" y2="92" stroke="#38E59B" strokeWidth="1.5" />
          <text x="14" y="105" fill="#9EB0CC" fontSize="8" fontFamily="JetBrains Mono, monospace">
            {ru ? '[P] Купол + [G] Опоры' : '[P] Chute + [G] Legs'}
          </text>

          <line x1="130" y1="12" x2="130" y2="104" stroke="#283859" strokeWidth="1.2" strokeDasharray="3 3" />

          <text x="138" y="18" fill="#FFB020" fontSize="8.5" fontFamily="JetBrains Mono, monospace" fontWeight="700">
            {ru ? 'ВАКУУМ (Луна/Мерк)' : 'NO AIR (Moon/Merc)'}
          </text>
          <g transform="translate(194, 58)">
            <rect x="-6" y="-12" width="12" height="20" rx="2" fill="#F4F1EA" />
            <line x1="-6" y1="6" x2="-12" y2="16" stroke="#2CE6FF" strokeWidth="2" />
            <line x1="6" y1="6" x2="12" y2="16" stroke="#2CE6FF" strokeWidth="2" />
            <polygon points="-4,8 4,8 0,24" fill="#FFB020" />
          </g>
          <line x1="144" y1="92" x2="244" y2="92" stroke="#94A3B8" strokeWidth="1.5" />
          <text x="142" y="105" fill="#FFB020" fontSize="8" fontFamily="JetBrains Mono, monospace">
            {ru ? 'ТОЛЬКО ДВИГАТЕЛИ! <8 м/с' : 'ROCKETS ONLY! <8 m/s'}
          </text>
        </svg>
      );

    case 'eva':
    default:
      return (
        <svg viewBox="0 0 260 112" className="wt-svg" aria-hidden="true">
          <rect x="0" y="0" width="260" height="112" rx="8" fill="#0A1122" />
          <path d="M0 92 Q 130 82, 260 92 L260 112 L0 112 Z" fill="#1E2942" />
          <g transform="translate(48, 68)">
            <circle cx="0" cy="-14" r="7" fill="#F4F1EA" stroke="#2CE6FF" strokeWidth="1.4" />
            <rect x="-5" y="-6" width="10" height="14" rx="3" fill="#F4F1EA" />
            <rect x="-9" y="-5" width="4" height="10" rx="1" fill="#FF5A26" />
            <polygon points="-8,5 -6,5 -7,14" fill="#2CE6FF" />
          </g>
          <g transform="translate(110, 78)">
            <polygon points="0,-18 8,-4 5,10 -5,10 -8,-4" fill="#2CE6FF" stroke="#F4F1EA" strokeWidth="1.2" />
            <text x="-20" y="-24" fill="#2CE6FF" fontSize="8" fontFamily="JetBrains Mono, monospace" fontWeight="700">
              {ru ? '[E] ДОБЫТЬ' : '[E] MINE'}
            </text>
          </g>
          <g transform="translate(166, 66)">
            <line x1="0" y1="-16" x2="0" y2="20" stroke="#F4F1EA" strokeWidth="2" />
            <rect x="0" y="-16" width="18" height="11" fill="#FF5A26" />
            <text x="-12" y="-22" fill="#FFB020" fontSize="8" fontFamily="JetBrains Mono, monospace">
              {ru ? '[F] ФЛАГ' : '[F] FLAG'}
            </text>
          </g>
          <g transform="translate(222, 86)">
            <path d="M-20 0 A20 18 0 0 1 20 0 Z" fill="#243B64" stroke="#38E59B" strokeWidth="1.8" />
            <rect x="-5" y="-9" width="10" height="9" rx="1" fill="#38E59B" opacity="0.7" />
            <text x="-24" y="-24" fill="#38E59B" fontSize="8" fontFamily="JetBrains Mono, monospace" fontWeight="700">
              {ru ? '[O] БАЗА' : '[O] OUTPOST'}
            </text>
          </g>
        </svg>
      );
  }
}

export const WalkthroughModal: React.FC<WalkthroughModalProps> = ({
  open,
  difficulty,
  initialTab = 'guide',
  onClose,
  onSpotlightChange,
}) => {
  const { lang, t } = useI18n();
  const [activeTab, setActiveTab] = useState<WalkthroughTab>(initialTab);
  const [lessonIndex, setLessonIndex] = useState(0);
  const [activeChapterId, setActiveChapterId] = useState<string>('ch1');
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const lessons = buildLessons(difficulty, lang);
  const currentLesson = lessons[lessonIndex] ?? lessons[0];

  // Sync tab when modal opens with a requested initialTab
  useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
    }
  }, [open, initialTab]);

  // Only spotlight HUD controls while viewing the 9-step guide tab
  useEffect(() => {
    if (open && activeTab === 'guide') {
      onSpotlightChange(currentLesson.spotlight);
    } else {
      onSpotlightChange(null);
    }
  }, [open, activeTab, currentLesson.spotlight, onSpotlightChange]);

  useEffect(() => {
    return () => {
      onSpotlightChange(null);
    };
  }, [onSpotlightChange]);

  // Synchronize WebVTT subtitle tracks with active language whenever lang toggles
  useEffect(() => {
    if (!open || activeTab !== 'video') return;
    const video = videoRef.current;
    if (!video) return;

    const applyTrackMode = () => {
      const tracks = video.textTracks;
      for (let i = 0; i < tracks.length; i++) {
        const track = tracks[i];
        track.mode = track.language === lang ? 'showing' : 'hidden';
      }
    };

    applyTrackMode();
    video.addEventListener('loadedmetadata', applyTrackMode);
    return () => {
      video.removeEventListener('loadedmetadata', applyTrackMode);
    };
  }, [open, activeTab, lang]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (activeTab === 'guide' && e.key === 'ArrowRight') {
        e.preventDefault();
        setLessonIndex((idx) => Math.min(lessons.length - 1, idx + 1));
      } else if (activeTab === 'guide' && e.key === 'ArrowLeft') {
        e.preventDefault();
        setLessonIndex((idx) => Math.max(0, idx - 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, activeTab, lessons.length, onClose]);

  if (!open) return null;

  const isFirst = lessonIndex === 0;
  const isLast = lessonIndex === lessons.length - 1;

  const handleJumpChapter = (chapterId: string, seconds: number) => {
    setActiveChapterId(chapterId);
    const video = videoRef.current;
    if (!video) return;
    try {
      video.currentTime = seconds;
      const playPromise = video.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {});
      }
    } catch {
      // Ignore seek errors before metadata is loaded
    }
  };

  return (
    <>
      <div className="walkthrough-scrim" aria-hidden="true" />

      <div
        className={`walkthrough-overlay ${activeTab === 'video' ? 'is-video-mode' : ''}`}
        role="dialog"
        aria-modal="false"
        aria-labelledby="walkthrough-lesson-title"
      >
        <div className="walkthrough-card">
          {/* Header */}
          <div className="wt-header">
            <div className="wt-header-left">
              <span className="wt-kicker mono">
                {activeTab === 'video' ? (
                  <>
                    <Film size={13} />
                    {t('wt.videoKicker')}
                  </>
                ) : (
                  <>
                    <GraduationCap size={13} />
                    {t('wt.kicker', { n: lessonIndex + 1, total: lessons.length })}
                  </>
                )}
              </span>
              <h2 id="walkthrough-lesson-title" className="wt-title">
                {activeTab === 'video' ? t('wt.videoTitle') : currentLesson.title}
              </h2>
            </div>
            <button
              type="button"
              className="wt-close-btn"
              onClick={onClose}
              aria-label="Close Flight School Walkthrough"
              title="Esc"
            >
              <X size={16} />
            </button>
          </div>

          {/* Sleek Mode Switcher: 9-Step Visual Guide | Video Tutorial (1:30) */}
          <div className="wt-mode-switcher" role="tablist" aria-label="Walkthrough Mode">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'guide'}
              className={`wt-mode-btn ${activeTab === 'guide' ? 'is-active' : ''}`}
              onClick={() => setActiveTab('guide')}
            >
              <GraduationCap size={14} />
              <span>{t('wt.tabGuide')}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'video'}
              className={`wt-mode-btn ${activeTab === 'video' ? 'is-active' : ''}`}
              onClick={() => setActiveTab('video')}
            >
              <Film size={14} />
              <span>{t('wt.tabVideo')}</span>
            </button>
          </div>

          {activeTab === 'guide' ? (
            <>
              <div className="wt-step-tabs" role="tablist" aria-label="Flight School Topics">
                {lessons.map((lesson, idx) => (
                  <button
                    key={lesson.id}
                    type="button"
                    role="tab"
                    aria-selected={idx === lessonIndex}
                    className={`wt-step-tab ${idx === lessonIndex ? 'is-active' : ''} ${
                      idx < lessonIndex ? 'is-visited' : ''
                    }`}
                    onClick={() => setLessonIndex(idx)}
                  >
                    <span className="wt-tab-num mono">{idx + 1}</span>
                    <span className="wt-tab-label">{lesson.shortTitle}</span>
                  </button>
                ))}
              </div>

              <div className="wt-body">
                <div className="wt-spotlight-callout">
                  <Sparkles size={13} className="wt-spotlight-icon" />
                  <span>{currentLesson.spotlightHint}</span>
                </div>

                <div className="wt-visual-stage">
                  {renderLessonIllustration(currentLesson.id, lang)}
                </div>

                <div className="wt-blocks-grid">
                  <div className="wt-mini-block">
                    <span className="wt-block-kicker kicker-cyan">
                      <HelpCircle size={12} /> {t('wt.whatItIs')}
                    </span>
                    <p>{currentLesson.whatItIs}</p>
                  </div>

                  <div className="wt-mini-block">
                    <span className="wt-block-kicker kicker-mint">
                      <Wrench size={12} /> {t('wt.howItWorks')}
                    </span>
                    <p>{currentLesson.howItWorks}</p>
                  </div>

                  <div className="wt-mini-block wt-block-full">
                    <span className="wt-block-kicker kicker-orange">
                      <Clock size={12} /> {t('wt.whenImportant')}
                    </span>
                    <p>{currentLesson.whenImportant}</p>
                  </div>

                  <div className="wt-keep-in-mind wt-block-full">
                    <span className="wt-keep-kicker">
                      <AlertTriangle size={13} /> {t('wt.keepInMind')}
                    </span>
                    <p>{currentLesson.keepInMind}</p>
                  </div>
                </div>
              </div>

              <div className="wt-footer">
                <button
                  type="button"
                  className="wt-nav-btn"
                  disabled={isFirst}
                  onClick={() => setLessonIndex((i) => Math.max(0, i - 1))}
                >
                  <ChevronLeft size={15} />
                  <span>{t('wt.back')}</span>
                </button>

                <span className="wt-footer-hint mono">
                  <BookOpen size={12} /> {t('wt.pausedHint')}
                </span>

                {isLast ? (
                  <button
                    type="button"
                    className="wt-finish-btn"
                    onClick={onClose}
                  >
                    <Play size={14} />
                    <span>{t('wt.readyToFly')}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    className="wt-next-btn"
                    onClick={() => setLessonIndex((i) => Math.min(lessons.length - 1, i + 1))}
                  >
                    <span>{t('wt.next')}</span>
                    <ChevronRight size={15} />
                  </button>
                )}
              </div>
            </>
          ) : (
            <>
              <div className="wt-body wt-video-body">
                <div className="wt-video-frame">
                  <video
                    ref={videoRef}
                    controls
                    preload="none"
                    playsInline
                    className="walkthrough-video"
                    src="./media/launch-tutorial.mp4"
                    onTimeUpdate={(e) => {
                      const cur = e.currentTarget.currentTime;
                      let matched: string = VIDEO_CHAPTERS[0].id;
                      for (const ch of VIDEO_CHAPTERS) {
                        if (cur >= ch.time - 0.5) matched = ch.id;
                      }
                      setActiveChapterId(matched);
                    }}
                  >
                    <track
                      kind="subtitles"
                      src="./media/tutorial-en.vtt"
                      srcLang="en"
                      label="English"
                      default={lang === 'en'}
                    />
                    <track
                      kind="subtitles"
                      src="./media/tutorial-ru.vtt"
                      srcLang="ru"
                      label="Русский"
                      default={lang === 'ru'}
                    />
                  </video>
                </div>

                <p className="wt-video-sub-hint">{t('wt.videoSubHint')}</p>

                <div className="wt-chapters-list" role="list" aria-label="Video Chapters">
                  {VIDEO_CHAPTERS.map((ch) => (
                    <button
                      key={ch.id}
                      type="button"
                      className={`wt-chapter-btn ${
                        activeChapterId === ch.id ? 'is-active' : ''
                      }`}
                      onClick={() => handleJumpChapter(ch.id, ch.time)}
                    >
                      <span className="wt-chapter-time mono">{ch.timeLabel}</span>
                      <span className="wt-chapter-title">{t(ch.labelKey)}</span>
                      <Play size={12} className="wt-chapter-play" />
                    </button>
                  ))}
                </div>
              </div>

              <div className="wt-footer">
                <button
                  type="button"
                  className="wt-nav-btn"
                  onClick={() => setActiveTab('guide')}
                >
                  <GraduationCap size={14} />
                  <span>{t('wt.tabGuide')}</span>
                </button>

                <span className="wt-footer-hint mono">
                  <BookOpen size={12} /> {t('wt.pausedHint')}
                </span>

                <button
                  type="button"
                  className="wt-finish-btn"
                  onClick={onClose}
                >
                  <Play size={14} />
                  <span>{t('wt.readyToFly')}</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
};
