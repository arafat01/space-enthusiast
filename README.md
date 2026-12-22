# Space Enthusiast

A responsive 3D WebGL solar-system rocket flight and planetary exploration game built with **Three.js**, **React**, and **TypeScript** in a **Retro-NASA Stylized 3D** aesthetic.

## Features

- **Full 8-Step Rocket Flight Sequence:** Launch ignition → Gravity turn → Drop dead-weight twin SRB boosters (`[X]`) → Shed aerodynamic nose fairing (`[F]`) → Radar-guided interplanetary cruise (`[Tab]`) → Retro-braking (`[B]`) → Atmosphere-aware parachute deployment (`[P]`) → Landing rockets, unfolding legs (`[G]`), and touchdown.
- **6 Playable Solar System Worlds with Distinct Physics & Weather:**
  - **Earth** (`1.00g`) — Home Spaceport & Hangar
  - **The Moon** (`0.16g`, Vacuum) — Airless craters & Helium-3 crystals (parachutes disabled — master powered landing!)
  - **Mars** (`0.38g`, Thin Air) — Swirling dust storm crosswinds & Iron-Ice cores
  - **Venus** (`0.90g`, Dense Atmosphere) — 740 K thermal crucible, fierce gales & Sulfur crystals (requires Heat Shield T2+)
  - **Mercury** (`0.38g`, Vacuum) — Intense solar proximity heat & Titanium ore
  - **Titan** (`0.14g`, Thick Orange Haze) — Methane rain, floaty parachute descent, Saturn + tilted rings overhead, and Methane Cryo-Crystals
- **Switchable 3rd-Person Chase & 1st-Person 3D Cockpit View (`[C]`):** Includes an intuitive **Glass-Globe 3D Spatial Radar** with front/rear indicators, color-coded outer Braking Gauge ring, 3D sky waypoint diamond, and a built-in **`GUIDE` (`[H]`)** modal.
- **3 Difficulty Modes (`Easy`, `Normal`, `Hard`):** Scales SAS auto-leveling, retro-braking assistance, wind/heat/fuel multipliers, parachute safety, touchdown tolerances, and Easy-mode Approach Checkpoints.
- **Playable 3rd-Person Astronaut EVA (`[E]`):** Step out onto any landed world to walk and jetpack-hop in local gravity, harvest glowing planetary crystals, plant your explorer flag (`[F]`), build permanent **Outpost Launchpads** (`[O]`), and upgrade 5 ship systems across 4 tiers in the Hangar.
- **Desktop + Mobile Support & Procedural Web Audio:** Full keyboard/mouse controls, toggleable mobile touch joystick/throttle controls, and zero-asset Web Audio engine sound effects.

## Run Locally

```bash
npm install
npm run dev
```

Then open the local URL printed by Vite (typically `http://localhost:5173`) in your browser.

## Production Build

```bash
npm run build
npm run preview
```

## Controls Quick Reference

| Action | Desktop Key |
|---|---|
| Ignite Launch (on pad) | `Space` |
| Throttle Up / Down | `Shift` / `Ctrl` (or click throttle bar) |
| Cut Engines to 0% | `Z` |
| Pitch Up/Down · Turn Left/Right · Roll | `W/S`, `A/D`, `Q/E` |
| Drop Twin Boosters | `X` |
| Shed Nose Fairing | `F` (flight) |
| Hold Retro-Brake | `B` |
| Deploy Parachute | `P` |
| Toggle Landing Legs | `G` |
| Switch 3rd-Person / Cockpit Camera | `C` |
| Cycle Radar Target Planet | `Tab` |
| Open 3D Radar Guide | `H` |
| Exit Rocket / Mine Crystals / Board | `E` |
| Plant Explorer Flag (EVA) | `F` |
| Build Outpost Launchpad (EVA) | `O` |

## Design & Architecture Docs

- Physics & systems specification: `docs/game-design-spec.md`
- Figma-ready design tokens & layered SVGs: `design/tokens.json` and `design/svg/`
