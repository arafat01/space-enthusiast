import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Clock,
  GraduationCap,
  HelpCircle,
  Play,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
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

export interface WalkthroughModalProps {
  open: boolean;
  difficulty: DifficultyId;
  onClose: () => void;
  onSpotlightChange: (target: SpotlightTarget) => void;
}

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

function buildLessons(difficulty: DifficultyId): WalkthroughLesson[] {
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

function renderLessonIllustration(lessonId: string) {
  switch (lessonId) {
    case 'launch':
      return (
        <svg viewBox="0 0 260 112" className="wt-svg" aria-hidden="true">
          <rect x="0" y="0" width="260" height="112" rx="8" fill="#0A1122" />
          {/* Launchpad & rocket */}
          <line x1="20" y1="96" x2="110" y2="96" stroke="#3B507A" strokeWidth="2" />
          <g transform="translate(62, 54)">
            <path d="M0 -34 L9 -16 L9 14 L-9 14 L-9 -16 Z" fill="#F4F1EA" stroke="#2CE6FF" strokeWidth="1.2" />
            <rect x="-15" y="-6" width="5" height="20" rx="2" fill="#FF5A26" />
            <rect x="10" y="-6" width="5" height="20" rx="2" fill="#FF5A26" />
            <polygon points="-7,14 7,14 0,36" fill="#FFB020" />
            <polygon points="-3,14 3,14 0,26" fill="#FFF3C4" />
          </g>
          {/* Power gauge */}
          <rect x="134" y="18" width="16" height="66" rx="8" fill="#131E36" stroke="#4D6491" strokeWidth="1.5" />
          <rect x="137" y="34" width="10" height="47" rx="5" fill="url(#wtFlameGrad)" />
          <defs>
            <linearGradient id="wtFlameGrad" x1="0" y1="1" x2="0" y2="0">
              <stop offset="0%" stopColor="#FF5A26" />
              <stop offset="100%" stopColor="#FFB020" />
            </linearGradient>
          </defs>
          <text x="160" y="33" fill="#38E59B" fontSize="10" fontFamily="JetBrains Mono, monospace" fontWeight="700">[SPACE] LIFTOFF</text>
          <text x="160" y="54" fill="#F4F1EA" fontSize="9.5" fontFamily="JetBrains Mono, monospace">SHIFT / CTRL</text>
          <text x="160" y="66" fill="#9EB0CC" fontSize="8.5" fontFamily="Inter, sans-serif">Power Up / Down</text>
          <rect x="158" y="75" width="88" height="20" rx="5" fill="rgba(255,90,38,0.18)" stroke="#FF5A26" strokeWidth="1" />
          <text x="166" y="88" fill="#FFB020" fontSize="9.5" fontFamily="JetBrains Mono, monospace" fontWeight="700">[Z] 0% GLIDE</text>
        </svg>
      );

    case 'steering':
      return (
        <svg viewBox="0 0 260 112" className="wt-svg" aria-hidden="true">
          <rect x="0" y="0" width="260" height="112" rx="8" fill="#0A1122" />
          {/* Curved flight arc */}
          <path d="M48 86 Q 112 28, 206 38" fill="none" stroke="#2CE6FF" strokeWidth="2" strokeDasharray="5 4" />
          {/* Target Planet */}
          <circle cx="212" cy="38" r="14" fill="#247BA0" stroke="#2CE6FF" strokeWidth="1.8" />
          <circle cx="212" cy="38" r="19" fill="none" stroke="rgba(44,230,255,0.45)" strokeWidth="1" />
          {/* Tilted rocket */}
          <g transform="translate(88, 56) rotate(48)">
            <path d="M0 -18 L6 -6 L6 12 L-6 12 L-6 -6 Z" fill="#F4F1EA" />
            <polygon points="-4,12 4,12 0,22" fill="#FFB020" />
          </g>
          {/* WASD badge cluster */}
          <g transform="translate(132, 60)" fontFamily="JetBrains Mono, monospace" fontSize="9" fontWeight="700">
            <rect x="26" y="0" width="20" height="18" rx="4" fill="#1E2942" stroke="#2CE6FF" />
            <text x="33" y="12" fill="#2CE6FF">W</text>
            <rect x="4" y="21" width="20" height="18" rx="4" fill="#1E2942" stroke="#2CE6FF" />
            <text x="11" y="33" fill="#2CE6FF">A</text>
            <rect x="26" y="21" width="20" height="18" rx="4" fill="#1E2942" stroke="#2CE6FF" />
            <text x="33" y="33" fill="#2CE6FF">S</text>
            <rect x="48" y="21" width="20" height="18" rx="4" fill="#1E2942" stroke="#2CE6FF" />
            <text x="55" y="33" fill="#2CE6FF">D</text>
            <text x="74" y="13" fill="#9EB0CC" fontSize="8.5" fontFamily="Inter, sans-serif">Up / Down</text>
            <text x="74" y="32" fill="#9EB0CC" fontSize="8.5" fontFamily="Inter, sans-serif">Left / Right</text>
          </g>
        </svg>
      );

    case 'boosters':
      return (
        <svg viewBox="0 0 260 112" className="wt-svg" aria-hidden="true">
          <rect x="0" y="0" width="260" height="112" rx="8" fill="#0A1122" />
          {/* Core rocket */}
          <g transform="translate(92, 56)">
            <path d="M0 -34 L9 -16 L9 24 L-9 24 L-9 -16 Z" fill="#F4F1EA" />
            <polygon points="-5,24 5,24 0,38" fill="#2CE6FF" />
          </g>
          {/* Detaching orange boosters */}
          <g transform="translate(56, 66) rotate(-22)">
            <rect x="-5" y="-18" width="10" height="34" rx="4" fill="#FF5A26" stroke="#FFB020" strokeWidth="1.2" />
          </g>
          <g transform="translate(128, 66) rotate(22)">
            <rect x="-5" y="-18" width="10" height="34" rx="4" fill="#FF5A26" stroke="#FFB020" strokeWidth="1.2" />
          </g>
          {/* Separation arrows */}
          <path d="M76 58 L64 62" stroke="#FFB020" strokeWidth="2" markerEnd="" />
          <path d="M108 58 L120 62" stroke="#FFB020" strokeWidth="2" />
          {/* Empty bar callout */}
          <text x="150" y="32" fill="#FFB020" fontSize="9.5" fontFamily="JetBrains Mono, monospace" fontWeight="700">SIDE BOOSTERS: 0%</text>
          <rect x="150" y="38" width="94" height="8" rx="4" fill="#182238" stroke="#FFB020" strokeWidth="1" />
          <rect x="150" y="56" width="94" height="24" rx="6" fill="rgba(255,176,32,0.18)" stroke="#FFB020" strokeWidth="1.2" />
          <text x="158" y="71" fill="#F4F1EA" fontSize="10" fontFamily="JetBrains Mono, monospace" fontWeight="700">PRESS [X] DROP!</text>
          <text x="150" y="95" fill="#9EB0CC" fontSize="8.5" fontFamily="Inter, sans-serif">Sheds 12t dead weight</text>
        </svg>
      );

    case 'fairing':
      return (
        <svg viewBox="0 0 260 112" className="wt-svg" aria-hidden="true">
          <rect x="0" y="0" width="260" height="112" rx="8" fill="#0A1122" />
          {/* Atmosphere horizon curve */}
          <path d="M0 90 Q 130 68, 260 90 L 260 112 L 0 112 Z" fill="rgba(44, 230, 255, 0.16)" />
          <path d="M0 90 Q 130 68, 260 90" fill="none" stroke="#2CE6FF" strokeWidth="1.2" strokeDasharray="4 3" />
          <text x="12" y="104" fill="#2CE6FF" fontSize="8.5" fontFamily="JetBrains Mono, monospace">THICK AIR BELOW</text>
          <text x="168" y="20" fill="#9EB0CC" fontSize="8.5" fontFamily="JetBrains Mono, monospace">SPACE ABOVE</text>
          {/* Rocket top + parachute capsule revealed */}
          <g transform="translate(106, 60)">
            <rect x="-8" y="0" width="16" height="26" rx="2" fill="#F4F1EA" />
            <circle cx="0" cy="-6" r="6" fill="#FF5A26" stroke="#F4F1EA" strokeWidth="1.2" />
            {/* Left & Right nose cone shells popping off */}
            <path d="M-16 -24 Q-26 -8 -18 8 L-13 6 L-13 -22 Z" fill="#CBD5E1" transform="rotate(-24 -16 -8)" />
            <path d="M16 -24 Q26 -8 18 8 L13 6 L13 -22 Z" fill="#CBD5E1" transform="rotate(24 16 -8)" />
          </g>
          <rect x="150" y="34" width="98" height="24" rx="6" fill="rgba(44,230,255,0.16)" stroke="#2CE6FF" strokeWidth="1.2" />
          <text x="158" y="49" fill="#2CE6FF" fontSize="10" fontFamily="JetBrains Mono, monospace" fontWeight="700">PRESS [F] POP!</text>
          <text x="150" y="72" fill="#38E59B" fontSize="8.5" fontFamily="Inter, sans-serif">Unlocks Parachute [P]</text>
        </svg>
      );

    case 'radar':
      return (
        <svg viewBox="0 0 260 112" className="wt-svg" aria-hidden="true">
          <rect x="0" y="0" width="260" height="112" rx="8" fill="#0A1122" />
          {/* Mini Glass Globe */}
          <g transform="translate(64, 56)">
            <circle cx="0" cy="0" r="42" fill="#0D162E" stroke="#38E59B" strokeWidth="3.5" />
            <ellipse cx="0" cy="0" rx="38" ry="14" fill="none" stroke="rgba(44,230,255,0.22)" />
            <ellipse cx="0" cy="0" rx="14" ry="38" fill="none" stroke="rgba(44,230,255,0.22)" />
            {/* Crosshair */}
            <line x1="-8" y1="0" x2="8" y2="0" stroke="#F4F1EA" strokeWidth="1.4" />
            <line x1="0" y1="-8" x2="0" y2="8" stroke="#F4F1EA" strokeWidth="1.4" />
            {/* Cyan dot in front */}
            <line x1="0" y1="0" x2="18" y2="-16" stroke="#2CE6FF" strokeWidth="1.2" strokeDasharray="2 2" />
            <circle cx="18" cy="-16" r="5" fill="#2CE6FF" stroke="#F4F1EA" strokeWidth="1" />
            {/* Amber rim arrow */}
            <g transform="translate(-31, 22) rotate(145)">
              <polygon points="6,0 -5,-5 -2,0 -5,5" fill="#0A1122" stroke="#FFB020" strokeWidth="1.8" />
            </g>
          </g>
          <circle cx="132" cy="28" r="5" fill="#2CE6FF" stroke="#F4F1EA" strokeWidth="1" />
          <text x="144" y="31" fill="#2CE6FF" fontSize="9.5" fontFamily="JetBrains Mono, monospace" fontWeight="700">IN FRONT (Steer here)</text>
          <polygon points="137,56 127,51 130,56 127,61" fill="#0A1122" stroke="#FFB020" strokeWidth="1.6" />
          <text x="144" y="59" fill="#FFB020" fontSize="9.5" fontFamily="JetBrains Mono, monospace" fontWeight="700">BEHIND (Turn toward)</text>
          <text x="128" y="86" fill="#38E59B" fontSize="9" fontFamily="JetBrains Mono, monospace">+ CENTER = LOCKED ON!</text>
        </svg>
      );

    case 'brake':
      return (
        <svg viewBox="0 0 260 112" className="wt-svg" aria-hidden="true">
          <rect x="0" y="0" width="260" height="112" rx="8" fill="#0A1122" />
          {/* 4-color Braking Ring Arc */}
          <g transform="translate(60, 56)">
            <circle cx="0" cy="0" r="36" fill="#0D162E" stroke="#1E2942" strokeWidth="7" />
            <path d="M0 -36 A36 36 0 0 1 36 0" fill="none" stroke="#38E59B" strokeWidth="6" />
            <path d="M36 0 A36 36 0 0 1 0 36" fill="none" stroke="#FFB020" strokeWidth="6" />
            <path d="M0 36 A36 36 0 0 1 -36 0" fill="none" stroke="#FF5A26" strokeWidth="6" />
            <path d="M-36 0 A36 36 0 0 1 0 -36" fill="none" stroke="#FF4757" strokeWidth="6" />
            {/* Retrograde X-Ring */}
            <circle cx="0" cy="0" r="10" fill="rgba(255,138,56,0.18)" stroke="#FF8A38" strokeWidth="2" />
            <line x1="-6" y1="-6" x2="6" y2="6" stroke="#FFB020" strokeWidth="2" />
            <line x1="6" y1="-6" x2="-6" y2="6" stroke="#FFB020" strokeWidth="2" />
          </g>
          <g fontFamily="JetBrains Mono, monospace" fontSize="9" fontWeight="700">
            <text x="116" y="25" fill="#38E59B">● GREEN: Cruise Safely</text>
            <text x="116" y="45" fill="#FFB020">● AMBER: Prepare to Brake</text>
            <text x="116" y="65" fill="#FF5A26">● ORANGE: HOLD [B] NOW!</text>
            <text x="116" y="85" fill="#FF4757">● RED: Overshoot! Max Burn</text>
            <text x="116" y="102" fill="#9EB0CC" fontSize="8" fontFamily="Inter, sans-serif">⊗ = Reverse braking direction</text>
          </g>
        </svg>
      );

    case 'heat':
      return (
        <svg viewBox="0 0 260 112" className="wt-svg" aria-hidden="true">
          <rect x="0" y="0" width="260" height="112" rx="8" fill="#0A1122" />
          {/* Hot reentry shockwave around rocket */}
          <path d="M32 76 Q 68 24, 104 76" fill="none" stroke="#FF5A26" strokeWidth="4" opacity="0.85" />
          <path d="M40 82 Q 68 38, 96 82" fill="none" stroke="#FFB020" strokeWidth="2.5" />
          <g transform="translate(68, 66)">
            <path d="M0 -18 L8 -4 L8 14 L-8 14 L-8 -4 Z" fill="#F4F1EA" />
          </g>
          {/* Heat gauge */}
          <text x="122" y="26" fill="#FF4757" fontSize="9.5" fontFamily="JetBrains Mono, monospace" fontWeight="700">SHIP HEAT WARNING</text>
          <rect x="122" y="33" width="122" height="10" rx="5" fill="#182238" stroke="#4D6491" />
          <rect x="122" y="33" width="98" height="10" rx="5" fill="url(#wtHeatBar)" />
          <defs>
            <linearGradient id="wtHeatBar" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#38E59B" />
              <stop offset="55%" stopColor="#FFB020" />
              <stop offset="100%" stopColor="#FF4757" />
            </linearGradient>
          </defs>
          <text x="122" y="61" fill="#FF8A5B" fontSize="8.5" fontFamily="Inter, sans-serif">• Mars: Dust crosswinds</text>
          <text x="122" y="76" fill="#FFD972" fontSize="8.5" fontFamily="Inter, sans-serif">• Venus: 740K scorching heat</text>
          <text x="122" y="91" fill="#2CE6FF" fontSize="8.5" fontFamily="Inter, sans-serif">• Upgrade Heat Shield in Hangar!</text>
        </svg>
      );

    case 'chute':
      return (
        <svg viewBox="0 0 260 112" className="wt-svg" aria-hidden="true">
          <rect x="0" y="0" width="260" height="112" rx="8" fill="#0A1122" />
          {/* Left: Atmosphere landing with parachute */}
          <text x="18" y="18" fill="#38E59B" fontSize="9" fontFamily="JetBrains Mono, monospace" fontWeight="700">WITH AIR (Mars/Titan)</text>
          <path d="M40 44 A22 20 0 0 1 84 44 Z" fill="#FF5A26" stroke="#F4F1EA" strokeWidth="1.2" />
          <line x1="44" y1="44" x2="62" y2="66" stroke="#CBD5E1" strokeWidth="1" />
          <line x1="80" y1="44" x2="62" y2="66" stroke="#CBD5E1" strokeWidth="1" />
          <rect x="57" y="66" width="10" height="16" rx="2" fill="#F4F1EA" />
          <line x1="57" y1="80" x2="51" y2="90" stroke="#38E59B" strokeWidth="2" />
          <line x1="67" y1="80" x2="73" y2="90" stroke="#38E59B" strokeWidth="2" />
          <line x1="16" y1="92" x2="112" y2="92" stroke="#38E59B" strokeWidth="1.5" />
          <text x="20" y="105" fill="#9EB0CC" fontSize="8.5" fontFamily="JetBrains Mono, monospace">[P] Chute + [G] Legs</text>

          {/* Divider */}
          <line x1="130" y1="12" x2="130" y2="104" stroke="#283859" strokeWidth="1.2" strokeDasharray="3 3" />

          {/* Right: Vacuum Moon/Mercury */}
          <text x="142" y="18" fill="#FFB020" fontSize="9" fontFamily="JetBrains Mono, monospace" fontWeight="700">NO AIR (Moon/Merc)</text>
          <g transform="translate(194, 58)">
            <rect x="-6" y="-12" width="12" height="20" rx="2" fill="#F4F1EA" />
            <line x1="-6" y1="6" x2="-12" y2="16" stroke="#2CE6FF" strokeWidth="2" />
            <line x1="6" y1="6" x2="12" y2="16" stroke="#2CE6FF" strokeWidth="2" />
            <polygon points="-4,8 4,8 0,24" fill="#FFB020" />
          </g>
          <line x1="144" y1="92" x2="244" y2="92" stroke="#94A3B8" strokeWidth="1.5" />
          <text x="146" y="105" fill="#FFB020" fontSize="8.5" fontFamily="JetBrains Mono, monospace">ROCKETS ONLY! &lt;8 m/s</text>
        </svg>
      );

    case 'eva':
    default:
      return (
        <svg viewBox="0 0 260 112" className="wt-svg" aria-hidden="true">
          <rect x="0" y="0" width="260" height="112" rx="8" fill="#0A1122" />
          <path d="M0 92 Q 130 82, 260 92 L260 112 L0 112 Z" fill="#1E2942" />
          {/* Astronaut */}
          <g transform="translate(52, 68)">
            <circle cx="0" cy="-14" r="7" fill="#F4F1EA" stroke="#2CE6FF" strokeWidth="1.4" />
            <rect x="-5" y="-6" width="10" height="14" rx="3" fill="#F4F1EA" />
            <rect x="-9" y="-5" width="4" height="10" rx="1" fill="#FF5A26" />
            <polygon points="-8,5 -6,5 -7,14" fill="#2CE6FF" />
          </g>
          {/* Glowing Crystal */}
          <g transform="translate(114, 78)">
            <polygon points="0,-18 8,-4 5,10 -5,10 -8,-4" fill="#2CE6FF" stroke="#F4F1EA" strokeWidth="1.2" />
            <text x="-16" y="-24" fill="#2CE6FF" fontSize="8.5" fontFamily="JetBrains Mono, monospace" fontWeight="700">[E] MINE</text>
          </g>
          {/* Flag */}
          <g transform="translate(166, 66)">
            <line x1="0" y1="-16" x2="0" y2="20" stroke="#F4F1EA" strokeWidth="2" />
            <rect x="0" y="-16" width="18" height="11" fill="#FF5A26" />
            <text x="-10" y="-22" fill="#FFB020" fontSize="8.5" fontFamily="JetBrains Mono, monospace">[F] FLAG</text>
          </g>
          {/* Outpost Dome */}
          <g transform="translate(222, 86)">
            <path d="M-20 0 A20 18 0 0 1 20 0 Z" fill="#243B64" stroke="#38E59B" strokeWidth="1.8" />
            <rect x="-5" y="-9" width="10" height="9" rx="1" fill="#38E59B" opacity="0.7" />
            <text x="-28" y="-24" fill="#38E59B" fontSize="8.5" fontFamily="JetBrains Mono, monospace" fontWeight="700">[O] OUTPOST</text>
          </g>
        </svg>
      );
  }
}

export const WalkthroughModal: React.FC<WalkthroughModalProps> = ({
  open,
  difficulty,
  onClose,
  onSpotlightChange,
}) => {
  const [lessonIndex, setLessonIndex] = useState(0);
  const lessons = buildLessons(difficulty);
  const currentLesson = lessons[lessonIndex] ?? lessons[0];

  useEffect(() => {
    if (open) {
      onSpotlightChange(currentLesson.spotlight);
    } else {
      onSpotlightChange(null);
    }
  }, [open, currentLesson.spotlight, onSpotlightChange]);

  useEffect(() => {
    return () => {
      onSpotlightChange(null);
    };
  }, [onSpotlightChange]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setLessonIndex((idx) => Math.min(lessons.length - 1, idx + 1));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setLessonIndex((idx) => Math.max(0, idx - 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, lessons.length, onClose]);

  if (!open) return null;

  const isFirst = lessonIndex === 0;
  const isLast = lessonIndex === lessons.length - 1;

  return (
    <>
      {/* Soft framing scrim that lets spotlighted live HUD controls shine right through */}
      <div className="walkthrough-scrim" aria-hidden="true" />

      <div
        className="walkthrough-overlay"
        role="dialog"
        aria-modal="false"
        aria-labelledby="walkthrough-lesson-title"
      >
        <div className="walkthrough-card">
          {/* Header */}
          <div className="wt-header">
            <div className="wt-header-left">
              <span className="wt-kicker mono">
                <GraduationCap size={13} />
                INTERACTIVE FLIGHT SCHOOL · LESSON {lessonIndex + 1} / {lessons.length}
              </span>
              <h2 id="walkthrough-lesson-title" className="wt-title">
                {currentLesson.title}
              </h2>
            </div>
            <button
              type="button"
              className="wt-close-btn"
              onClick={onClose}
              aria-label="Close Flight School Walkthrough"
              title="Close Flight School [Esc]"
            >
              <X size={16} />
            </button>
          </div>

          {/* Clickable 9-Lesson Step Tabs */}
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

          {/* Scrollable Lesson Body */}
          <div className="wt-body">
            {/* Spotlight Beacon Bar */}
            <div className="wt-spotlight-callout">
              <Sparkles size={13} className="wt-spotlight-icon" />
              <span>{currentLesson.spotlightHint}</span>
            </div>

            {/* Visual SVG Diagram Stage */}
            <div className="wt-visual-stage">
              {renderLessonIllustration(currentLesson.id)}
            </div>

            {/* 4 Structured Mini-Blocks */}
            <div className="wt-blocks-grid">
              <div className="wt-mini-block">
                <span className="wt-block-kicker kicker-cyan">
                  <HelpCircle size={12} /> WHAT IT IS
                </span>
                <p>{currentLesson.whatItIs}</p>
              </div>

              <div className="wt-mini-block">
                <span className="wt-block-kicker kicker-mint">
                  <Wrench size={12} /> HOW IT WORKS
                </span>
                <p>{currentLesson.howItWorks}</p>
              </div>

              <div className="wt-mini-block wt-block-full">
                <span className="wt-block-kicker kicker-orange">
                  <Clock size={12} /> WHEN IT&apos;S IMPORTANT
                </span>
                <p>{currentLesson.whenImportant}</p>
              </div>

              <div className="wt-keep-in-mind wt-block-full">
                <span className="wt-keep-kicker">
                  <AlertTriangle size={13} /> KEEP IN MIND...
                </span>
                <p>{currentLesson.keepInMind}</p>
              </div>
            </div>
          </div>

          {/* Footer Navigation */}
          <div className="wt-footer">
            <button
              type="button"
              className="wt-nav-btn"
              disabled={isFirst}
              onClick={() => setLessonIndex((i) => Math.max(0, i - 1))}
            >
              <ChevronLeft size={15} />
              <span>BACK</span>
            </button>

            <span className="wt-footer-hint mono">
              <BookOpen size={12} /> GAME PAUSED WHILE LEARNING
            </span>

            {isLast ? (
              <button
                type="button"
                className="wt-finish-btn"
                onClick={onClose}
              >
                <Play size={14} />
                <span>READY TO FLY!</span>
              </button>
            ) : (
              <button
                type="button"
                className="wt-next-btn"
                onClick={() => setLessonIndex((i) => Math.min(lessons.length - 1, i + 1))}
              >
                <span>NEXT</span>
                <ChevronRight size={15} />
              </button>
            )}
          </div>
        </div>
      </div>
    </>
  );
};
