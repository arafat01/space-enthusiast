# Space Enthusiast — Game Design & Physics Specification

**Version:** 1.0 (Implementation-Ready)  
**Target Stack:** Three.js + React + TypeScript (Responsive 3D Web App)  
**Design Pillar:** Approachable Arcade-Realistic Spaceflight (*Outer Wilds* immediacy + *Kerbal-lite* staging, thermal, and atmospheric trade-offs)

---

## 0. Coordinate System, Units & Simulation Architecture

### 0.1 Canonical Units
All physics constants use a self-consistent unit system so `a = F / m` requires zero conversion factors in TypeScript:

| Quantity | Unit | Notes |
|---|---|---|
| Length / Altitude / Distance | `u` (Three.js world units) | Displayed in HUD as `m` (1 u = 1 m) below `1,000 u`, and `km` (`u / 1000`) above `1,000 u`. |
| Time | `s` (seconds) | Fixed physics step `FIXED_DT = 1 / 60` (`0.016667 s`), frame delta clamped to `<= 0.1 s`. |
| Velocity | `u/s` | Displayed as `m/s`. |
| Mass | `t` (metric tons) | `1 t = 1,000 kg`. |
| Force / Thrust / Drag | `kN` (kilonewtons) | `1 kN / 1 t = 1 u/s²` exactly. |
| Gravity Reference | `g0 = 9.81 u/s²` | `1.0g` surface acceleration. |
| Temperature | `K` (Kelvin) | Displayed as `°C` (`K - 273`) or `% Heat Limit` on HUD. |
| Angles | `rad` internally (`deg` in spec/UI) | Right-handed Three.js coordinate system. |

### 0.2 Ship-Local Frame (Right-Handed Three.js Basis)
To match Three.js cylindrical/conical rocket meshes standing upright on a launchpad:
- **`+Y_local`**: Nose / Forward Thrust axis (main engine pushes along `+Y_local`; retro-thrusters push along `-Y_local`).
- **`-Y_local`**: Aft / Main Engine nozzle & exhaust plume direction.
- **`+X_local`**: Starboard (Right).
- **`+Z_local`**: Dorsal (towards chase camera).
- **Rendering Note**: Initialize `WebGLRenderer({ logarithmicDepthBuffer: true })` with `camera.near = 0.2`, `camera.far = 65000` to prevent Z-fighting across both 1 u ship details and 30,000 u interplanetary sightlines.

### 0.3 Reference Frames & World Motion
- **Celestial Positions**: Planets occupy fixed 3D coordinates (static orbital layout) so flight times, sightlines, and radar trajectories remain deterministic and approachable. Planets spin visually via cloud/ring shaders without complicating surface launchpad coordinate frames.
- **Gravity Model**: Active only inside a planet's Sphere of Influence (`r <= R_SOI`). Outside all planetary SOIs (Deep Space Cruise), gravity is `0` (pure Newtonian coasting) except inside the Sun Danger Zone (`r_sun < 2,000 u`).

---

## 1. Toy-Scale 3D Solar System Constants

### 1.1 Celestial Layout & Physical Constants Table

The **Sun** sits at the origin `(0, 0, 0)` with visual radius `R_sun = 450 u`, corona glow out to `900 u`, and a solar danger/gravity zone inside `r_sun < 2,000 u`.  
**Saturn** (non-landable visual backdrop for Titan) sits at `(23800, 1650, 15100)` with `R_saturn = 850 u`, ring inner radius `1,050 u`, ring outer radius `2,050 u`, ring axial tilt `26.7°` (`3,350 u` from Titan center; `1,205 u` clear of Titan's surface / `1,085 u` clear of its atmosphere, well outside Titan's SOI).

| Planet | World Position `(x, y, z)` `[u]` | Radius `R` `[u]` | SOI Radius `R_SOI` `[u]` | Surface Gravity `g` `[u/s²]` (`×g0`) | Grav. Param `μ = g·R²` `[u³/s²]` | Atmo Ceiling `h_atm` `[u]` | Scale Height `H_s` `[u]` | Surface Density `ρ₀` `[rel]` | Ambient Temp `T_atm` `[K]` | Conv. Coeff `h_conv` `[1/s]` | Base Wind Vector `v_wind` `[u/s]` & Gust | Primary Resource | Upgrade Gate |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| **Earth** *(Home Base)* | `(8500, 0, 2200)` | `120` | `720` | `9.81` (`1.00g`) | `141,264` | `75` | `22` | `1.00` | `290` | `0.25` | `(3.0, 0, 1.5)` ± `2.0` gust | None *(Home Hangar)* | None |
| **The Moon** | `(10200, 450, 5800)` | `60` | `360` | `1.57` (`0.16g`) | `5,652` | `0` *(Vacuum)* | `0` | `0.00` | `250` *(Space)* | `0.00` | `(0, 0, 0)` | **Helium-3 Crystals** (`He3`) | None *(Tier 1)* |
| **Mars** | `(15200, -320, 4800)` | `90` | `520` | `3.73` (`0.38g`) | `30,213` | `55` | `17` | `0.14` | `215` | `0.08` | `(9.5, 0, -6.0)` ± `7.5` dust storm | **Iron-Ice Cores** (`FeIce`) | Fuel T2 *(recommended)* |
| **Venus** | `(5200, -180, -3400)` | `115` | `680` | `8.83` (`0.90g`) | `116,777` | `105` | `32` | `4.20` | `740` | `0.50` | `(-13.0, 0, 8.5)` ± `9.0` gale | **Sulfur Crystals** (`Sul`) | **Heat Shield T2+** |
| **Mercury** | `(-1200, 180, -2500)` | `70` | `400` | `3.73` (`0.38g`) | `18,277` | `0` *(Vacuum)* | `0` | `0.00` | `250` *(Solar flux)* | `0.00` | `(0, 0, 0)` | **Titanium Ore** (`Ti`) | **Heat Shield T2+ & Radar T2+** |
| **Titan** *(Saturn)* | `(21500, 850, 12800)` | `95` | `540` | `1.37` (`0.14g`) | `12,364` | `120` | `38` | `2.10` | `94` | `0.40` | `(5.0, 0, -4.0)` ± `3.5` + methane rain | **Methane Cryo-Crystals** (`CH4`) | **Radar T3+ & Fuel T3+** *(or T2 via Mars Outpost)* |

### 1.2 Interplanetary Distances, Cruise Speeds & Estimated Flight Times

| Route | Center-to-Center Distance `[u]` | Typical Cruise Speed `[u/s]` | Estimated Total Flight Time `[s]` | One-Way Core Δv `[u/s]` | Notes |
|---|---|---|---|---|---|
| **Earth → The Moon** | `4,007` | `130` | **48 s** *(45–55 s)* | `~240` | Vacuum landing; parachute ineffective. |
| **Earth → Venus** | `6,502` | `155` | **66 s** *(60–75 s)* | `~275` | High aero-drag saves braking Δv; extreme heat + gusts. |
| **Earth → Mars** | `7,194` | `165` | **70 s** *(65–80 s)* | `~305` | Thin atmosphere; chute slows to `~39 u/s`, retros required. |
| **Earth → Mercury** | `10,780` | `195` | **88 s** *(80–100 s)* | `~390` | Trajectory skims `1,733 u` past Sun; intense solar thermal spike. |
| **Venus Outpost → Mercury** | `6,473` | `165` | **62 s** *(55–70 s)* | `~310` | Forward staging shortcut; avoids Sun-skim peak. |
| **Earth → Titan** | `16,795` | `225` | **112 s** *(105–125 s)* | `~380` | Requires Radar T3 (`18,500 u`) + Fuel T3; thick haze obscures ground. |
| **Mars Outpost → Titan** | `10,250` | `190` | **74 s** *(68–82 s)* | `~300` | Forward staging shortcut; reachable with Radar T2 (`12,500 u`). |

---

## 2. Core Physics Equations

### 2.1 Gravity with C1 Smooth SOI Fade-Out
Inside the nearest planet's SOI (`r = ||p_ship - p_planet|| <= R_SOI`):

$$g_{\text{mag}}(r) = \frac{\mu_i}{\max(r, R_i)^2} \cdot \text{fade}(r, 0.85 R_{\text{SOI},i}, R_{\text{SOI},i})$$

$$\text{fade}(r, r_0, r_1) = \begin{cases} 1 & r \le r_0 \\ 1 - t^2(3 - 2t),\;\; t = \dfrac{r - r_0}{r_1 - r_0} & r_0 < r < r_1 \\ 0 & r \ge r_1 \end{cases}$$

$$\mathbf{a}_{\text{grav}} = -g_{\text{mag}}(r) \cdot \frac{\mathbf{p}_{\text{ship}} - \mathbf{p}_{\text{planet}}}{r}$$

*Sun Danger Zone (`r_sun < 2,000 u`)*: $\mathbf{a}_{\text{sun}} = -\dfrac{1.2 \times 10^7}{r_{\text{sun}}^2} \cdot \text{fade}(r_{\text{sun}}, 1600, 2000)\,\hat{\mathbf{r}}_{\text{sun}}$.

### 2.2 Mass, Staging & Rocket Propulsion
Total instantaneous spacecraft mass (in `t`):

$$m(t) = m_{\text{core\_dry}} + m_{\text{core\_fuel}}(t) + \mathbb{I}_{\text{boosters}}\big(m_{\text{booster\_dry}} + m_{\text{booster\_fuel}}(t)\big) + \mathbb{I}_{\text{fairing}}\, m_{\text{fairing}}$$

| Component | Mass `[t]` | Notes |
|---|---|---|
| Core Spacecraft Dry (`m_core_dry`) | `10.0` | Includes capsule, engine, legs, heat shield. |
| Core Fuel Capacity (`m_core_fuel_max`) | `12.0 / 18.0 / 26.0 / 36.0` | Tiers 1–4 (`100 / 160 / 240 / 340` HUD Fuel Units). |
| Twin SRB Boosters Dry (`m_booster_dry`) | `12.0` | Combined dead casing mass (`+54.5%` penalty if not jettisoned!). |
| Twin SRB Boosters Fuel (`m_booster_fuel_max`) | `16.0` | Fixed `10.0 s` burn (`1.6 t/s`, `F_booster = 560 kN`, `v_e = 350 u/s`). |
| Aerodynamic Nose Fairing (`m_fairing`) | `2.5` | Protects ascent aero (`C_d·A = 0.007`); blocks parachute until shed. |

- **Main Engine Fuel Burn Rate**:
  $$\dot{m}_{\text{core}} = \text{throttle} \cdot \frac{F_{\text{main}}}{v_e} \cdot k_{\text{fuel\_diff}}$$
  where $k_{\text{fuel\_diff}}$ is the difficulty fuel multiplier (`0.70 / 1.00 / 1.20`).
- **TWR Guarantee**: Worst-case Earth liftoff (Tier 1 Engine `420 kN` + Boosters `560 kN` = `980 kN` carrying Tier 4 Fuel Tank `76.5 t` = `750.5 kN` weight) yields **TWR = `1.31`**, guaranteeing no upgrade order can ever soft-lock launch.
- **Tsiolkovsky Δv Impact of Forgetting Boosters (Tier 1 Core, `v_e = 600 u/s`)**:
  - Clean (`m_dry = 10 t`, `m_wet = 22 t`): $\Delta v = 600 \ln(22/10) = \mathbf{473\text{ u/s}}$.
  - Empty Boosters Kept (`m_dry = 22 t`, `m_wet = 34 t`): $\Delta v = 600 \ln(34/22) = \mathbf{261\text{ u/s}}$ (**−44.8% Δv loss**).

### 2.3 Atmosphere, Wind, Drag & Parachute Physics
For altitude $h = r - R_i$:

$$\rho(h) = \begin{cases} \rho_{0,i}\,\exp\!\left(-\dfrac{h}{H_{s,i}}\right)\left(1 - \left(\dfrac{h}{h_{\text{atm},i}}\right)^2\right) & 0 \le h < h_{\text{atm},i} \\ 0 & h \ge h_{\text{atm},i} \end{cases}$$

**Dynamic Wind Field** (tangent to local planet surface, scales with `k_wind_diff`):
$$\mathbf{v}_{\text{wind}}(h, t) = k_{\text{wind\_diff}} \cdot \frac{\rho(h)}{\rho_{0,i}} \cdot \Big(\mathbf{v}_{\text{base},i} + \mathbf{g}_{\text{gust},i}\big(0.6\sin(0.35t) + 0.4\sin(0.91t + 1.7)\big)\Big)$$
projected onto the local horizontal tangent plane at the ship's position.

**Aerodynamic Drag Force (`kN`)**:
$$\mathbf{v}_{\text{rel}} = \mathbf{v}_{\text{ship}} - \mathbf{v}_{\text{wind}}, \qquad q = \tfrac{1}{2}\,\rho(h)\,\|\mathbf{v}_{\text{rel}}\|^2$$
$$\mathbf{F}_{\text{drag}} = -q \cdot (C_d A)_{\text{eff}} \cdot \hat{\mathbf{v}}_{\text{rel}}$$

Where effective drag area $(C_d A)_{\text{eff}}$ is:
- Streamlined (Fairing ON, no chute): `0.007` (`+0.004` if boosters attached)
- Blunt Capsule (Fairing OFF, no chute): `0.020` (`+0.008` if boosters attached)
- Parachute Deployed (`chuteInflate ∈ [0, 1]` over `2.0 s`: `0→0.3` drogue in `0.5 s`, `0.3→1.0` main in `1.5 s`):
  $$(C_d A)_{\text{eff}} = 0.020 + \text{chuteInflate} \cdot (C_d A)_{\text{chute,tier}}$$
  with $(C_d A)_{\text{chute}}$ = `0.50 / 0.65 / 0.78 / 0.90` across Tiers 1–4.

**Resulting Terminal Velocities (`m = 14 t`, Tier 1 Parachute `0.50`)**:
- **Earth**: `108 u/s` (no chute) → **`23.4 u/s`** (with chute) → Landing rockets scrub final `23 → <8 u/s`.
- **Mars**: `178 u/s` (no chute) → **`38.6 u/s`** (with chute) → Powered descent mandatory.
- **Venus**: `54 u/s` (no chute) → **`10.8 u/s`** (with chute) → Gentle landing burn + wind counter.
- **Titan**: `30 u/s` (no chute) → **`6.0 u/s`** (with chute) → Soft float down in methane haze.
- **Moon / Mercury**: `ρ = 0` → **`F_chute = 0 kN`** (Parachute ineffective; full powered descent).

### 2.4 Thermal Dynamics (`dT/dt` in `K/s`)

$$\frac{dT}{dt} = k_{\text{heat\_diff}}\,\big(Q_{\text{aero}} + Q_{\text{solar}}\big) + Q_{\text{conv}} - Q_{\text{rad}}$$

1. **Aerodynamic Entry Heating**:
   $$Q_{\text{aero}} = 2.2 \times 10^{-4} \cdot \sqrt{\rho(h)} \cdot \|\mathbf{v}_{\text{rel}}\|^3 \cdot s_{\text{shield}} \cdot f_{\text{fairing}}$$
   where $s_{\text{shield}} = [1.00,\; 0.72,\; 0.50,\; 0.32]$ (Heat Shield Tiers 1–4) and $f_{\text{fairing}} = 2.5$ if ascending above `40 u/s` with fairing shed prematurely (`alt < 0.6·h_atm`), else `1.0`.
2. **Solar Radiative Heating** (`R_ref = 2,779 u`, Mercury distance):
   $$Q_{\text{solar}} = 240 \cdot \max\!\left(0,\; \left(\frac{2779}{r_{\text{sun}}}\right)^2 - 0.12\right) \cdot s_{\text{shield}}$$
   - Zero at Earth (`r_sun = 8,780 u`); reaches `211 K/s` (T1) on Mercury and `588 K/s` (T1) at Sun-skim (`1,733 u`), fatally exceeding T1 `T_max = 1,100 K` unless Heat Shield T2+ (`T_max = 1,750 K`) is installed.
3. **Atmospheric Convection**:
   $$Q_{\text{conv}} = h_{\text{conv},i} \cdot \frac{\rho(h)}{\rho_{0,i}} \cdot (T_{\text{atm},i} - T)$$
   *(Cools on Earth/Mars/Titan; heats hull relentlessly toward `740 K` on Venus).*
4. **Blackbody Radiative Cooling**:
   $$Q_{\text{rad}} = 1.0 \times 10^{-10} \cdot \max(0,\; T^4 - 250^4)$$

- **Overheat Warning**: `T >= 0.80 * T_max` (amber HUD + alarm); **Critical**: `T >= 0.92 * T_max` (crimson screen vignette); **Hull Melt Failure**: `T >= T_max` (`1,100 / 1,750 / 2,400 / 3,200 K`).

---

## 3. 8-Step Flight Sequence State Machine & Corner-Case Matrix

### 3.1 Flight Sequence State Machine

```mermaid
stateDiagram-v2
    [*] --> PRELAUNCH
    PRELAUNCH --> LAUNCH : Throttle > 0 or [Space]
    LAUNCH --> GRAVITY_TURN : alt > 18 u
    GRAVITY_TURN --> BOOSTER_SEP : boosterFuel <= 0
    BOOSTER_SEP --> FAIRING_SEP : alt > h_atm (or > 40 u vacuum)
    FAIRING_SEP --> RADAR_CRUISE : r > R_SOI_origin
    RADAR_CRUISE --> RETRO_BRAKING : zone in [PREPARE, BRAKE_NOW] or r < R_SOI_target
    RETRO_BRAKING --> PARACHUTE_DEPLOY : rho > 0 & alt < 0.75*h_atm & [P]
    RETRO_BRAKING --> LANDING_ROCKETS : rho == 0 & alt < 120 u
    PARACHUTE_DEPLOY --> LANDING_ROCKETS : alt < 55 u
    LANDING_ROCKETS --> EVA_SURFACE : Safe Touchdown & [E] Exit
    EVA_SURFACE --> PRELAUNCH : Board Rocket [E]
    LAUNCH --> FAILURE : Crash / Overheat
    GRAVITY_TURN --> FAILURE : Crash / Overheat
    RADAR_CRUISE --> FAILURE : Solar Melt / Fuel Empty
    RETRO_BRAKING --> FAILURE : Overheat / Overshoot Impact
    PARACHUTE_DEPLOY --> FAILURE : Chute Rip Impact
    LANDING_ROCKETS --> FAILURE : Hard Impact / Tip-Over
    FAILURE --> RETRO_BRAKING : Easy Checkpoint Retry
    FAILURE --> PRELAUNCH : Reset to Outpost/Earth
```

| Step | State Enum | Trigger Condition | Player Controls & Goal | HUD Guidance |
|---|---|---|---|---|
| **1** | `LAUNCH` | Pad ignition (`[Space]` / throttle > 0) | Hold throttle `[Shift/W]` to ignite Main + Twin SRB Boosters; climb vertically clear of tower (`0 → 18 u`). | Liftoff TWR bar, vertical speed, Booster burn timer (`10.0 s`). |
| **2** | `GRAVITY_TURN` | `alt >= 18 u` | Pitch (`[W/S/A/D]` or joystick) toward target planet azimuth (`15°→65°` pitch program). | Navball magenta pitch-guide arc toward locked destination. |
| **3** | `BOOSTER_SEP` | `boosterFuel <= 0` (`t ≈ 10 s`) | Press `[X]` to jettison empty twin SRB casings (`4 u/s` lateral kick, drops `12.0 t`). | Flashing prompt: `BOOSTERS EMPTY — PRESS [X] TO DROP DEAD WEIGHT`. |
| **4** | `FAIRING_SEP` | `alt > h_atm` (or `> 40 u` in vacuum) | Press `[F]` to split & shed nose cone (`2.5 t`), exposing parachute bay. | Flashing prompt: `EXITED ATMOSPHERE — PRESS [F] TO SHED NOSE CONE`. |
| **5** | `RADAR_CRUISE` | `r > R_SOI` of origin world | Select destination `[Tab]`, align nose to 3D radar arrow, burn to cruise speed (`130–225 u/s`), then cut throttle & coast. | 3D cockpit radar arrow, `d_target`, `v_close`, `d_brake` bar, solar heat gauge. |
| **6** | `RETRO_BRAKING` | Enter `PREPARE` / `BRAKE NOW` zone or target SOI | Hold `[B]` (Easy/Normal) or manual 180° flip + throttle (Hard) to scrub closing speed below `45 u/s`. | Pulsing `BRAKE NOW` banner, live `d_brake` vs `d_target` bar, countdown `T-Xs`. |
| **7** | `PARACHUTE_DEPLOY` | Target `rho_0 > 0`, `alt < 0.75·h_atm`, `q <= q_max` | Press `[P]` to deploy Drogue + Main Canopy. *(Auto-skipped on Moon & Mercury with vacuum banner).* | `CHUTE READY [P]` green badge + dynamic pressure `q / q_max` bar. |
| **8** | `LANDING_ROCKETS` | `alt < 55 u` (atmo) or `alt < 120 u` (vacuum) | Deploy legs `[G]` (auto `< 40 u` on Easy/Normal). Feather throttle `[Space/Shift]` & level tilt for soft touchdown. | Radar altimeter, vertical/horizontal speed green bands, tilt horizon, shadow target ring. |
| **9** | `EVA_SURFACE` | Safe Touchdown (`v_vert`, `v_horiz`, `tilt` in spec) | Press `[E]` to exit lander in 3rd-person EVA. Walk `[WASD]`, jetpack `[Space]`, mine crystals `[E]`, build Outpost `[O]`, board `[E]`. | EVA jetpack fuel, suit thermal timer, crystal counter (`X/Y`), distance to lander, Outpost blueprint button. |

### 3.2 EVA 3rd-Person Surface Loop Physics
- **Walk Speed**: `6.5 u/s` tangent to local planet sphere (`up = normalize(p_eva - p_planet)`).
- **EVA Jetpack Acceleration**: `a_jetpack = 1.65 * g_planet + 2.8 u/s²` (ensures crisp hover/jump on every planet while preserving low-g moon-bounce feel on Moon/Titan; jetpack fuel `100%` regenerates at `35%/s` while grounded).
- **Crystal Collection**: 6–8 mineral clusters spawn within `15–55 u` of landing site; interact radius `3.5 u`, harvest time `1.2 s`, yields `2–3` units per cluster (`12–18` units/trip + `+5` First-Landing Science Bonus per world).
- **Board / Re-Launch**: Interact within `5.0 u` of lander hatch (`[E]`). Taking off from an unimproved surface runs on Core Main Engine (guaranteed TWR `>= 1.70` on all worlds including Venus); taking off from a built **Outpost Launchpad** grants free 100% refuel, fresh SRB boosters, fresh nose cone/chute, and full Hangar upgrade access.

### 3.3 Corner-Case Matrix (Penalties & UI Alerts)

| Corner Case | Detection Condition | Physical / Gameplay Penalty | UI / Audio Alert |
|---|---|---|---|
| **1. Forgot to Drop Empty Boosters** | `boosterFuel <= 0 && boostersAttached` | `+12.0 t` dead mass (`-35%` accel, `-45%` core Δv), `+0.008` blunt drag area, `-35%` rotational torque authority. | Persistent amber badge `DEAD WEIGHT (+12t) — PRESS [X]` + metallic rattle SFX on thrust. |
| **2. Chute Deploy Before Shedding Nose Cone** | `fairingAttached && chuteInput` | Parachute **fails to deploy** (physically trapped inside nose shroud). | Red flash `CHUTE BLOCKED — SHED NOSE CONE FIRST [F]` + mechanical thud SFX. |
| **3. Shedding Nose Cone Too Early** | `!fairingAttached && alt < 0.6·h_atm && v > 40` | Ascent drag triples (`C_d·A: 0.007 → 0.020`) and aerodynamic nose heating multiplies by `2.5×`. | Amber warning `AERO EXPOSURE — HIGH DRAG & HEAT`. |
| **4. Chute Deploy on Vacuum Worlds (Moon / Mercury)** | `planet.rho_0 === 0 && chuteInput` | Parachute **disabled / zero drag** (`F_chute = 0 kN`); ribbon flutters limp if forced visually, zero braking effect. | Red banner `VACUUM WORLD — PARACHUTE INEFFECTIVE! USE LANDING ROCKETS`. |
| **5. Chute Deploy Too Fast (Over-Pressure)** | `q > q_max_chute` during deploy | **Normal/Hard**: Parachute **shreds & detaches** (`chuteDestroyed = true`), leaving player on landing rockets only. **Easy**: Auto-arm waits until `q <= q_max`. | Crimson alert `CHUTE SHREDDED — EXCESS DYNAMIC PRESSURE` + rip SFX. |
| **6. Overheating on Venus / Mercury (No Heat Shield)** | `T >= 0.80·T_max` → `T >= T_max` | Thermal alarm at `80%`, smoke/sparks at `92%`, **hull structural failure (explosion)** at `100%` (`T_max`). | Klaxon + pulsing heat gauge `THERMAL CRITICAL — UPGRADE HEAT SHIELD`. |
| **7. Running Out of Fuel** | `coreFuel <= 0` | Main engine & retro-thrusters cut out immediately (`F = 0`). Attitude RCS retains tiny emergency reserve (`15%` torque) so player can still align for atmospheric/chute emergency landing. | Red banner `FUEL DEPLETED — EMERGENCY RCS ONLY` + `RESCUE TO OUTPOST` option if stranded in space (`v` away from planet for `> 5 s`). |
| **8. Hard Crash / Tilted Touchdown / No Legs** | Surface contact with `v_vert > v_safe_v` OR `v_horiz > v_safe_h` OR `tilt > tilt_max` OR (Hard & `!legsDeployed`) | Impact energy triggers explosion/hull shatter + camera shake. If `v_vert` is within `1.0–1.3×` limit on Easy/Normal, sparks & heavy bounce instead of instant death (forgiving landing gear flex). | `IMPACT FAILURE: TOO FAST (X m/s)` or `TIP-OVER (X°)` + `RETRY APPROACH` (Easy) or `RELAUNCH`. |
| **9. Re-Entry Without Retro-Braking (`OVERSHOOT`)** | `zone === 'OVERSHOOT'` entering atmosphere | Extreme `v³` aero-heating spikes `T > T_max` within `1–2 s`, or high-speed surface impact. | Flashing `OVERSHOOT — FULL RETRO BURN!` + cockpit klaxon. |

---

## 4. Cockpit Radar & Braking Math

### 4.1 Target Vector in Ship-Local Frame (3D Navball & Radar Arrow)
Given ship world position $\mathbf{p}_s$, velocity $\mathbf{v}_s$, orientation quaternion $\mathbf{q}_s$, and locked target planet position $\mathbf{p}_t$, velocity $\mathbf{v}_t$ (`(0,0,0)`), radius $R_t$:

$$\mathbf{r}_{\text{world}} = \mathbf{p}_t - \mathbf{p}_s, \qquad d_{\text{center}} = \|\mathbf{r}_{\text{world}}\|, \qquad \hat{\mathbf{u}}_{\text{world}} = \frac{\mathbf{r}_{\text{world}}}{\max(10^{-5},\, d_{\text{center}})}$$

Transform target direction into Ship-Local frame (`+Y_local` = nose):

$$\hat{\mathbf{u}}_{\text{local}} = \mathbf{q}_s^{-1} \cdot \hat{\mathbf{u}}_{\text{world}} = (u_x,\; u_y,\; u_z)$$

- **Nose Alignment Angle**: $\theta_{\text{align}} = \arccos(\text{clamp}(u_y, -1, 1))$ (`0°` = dead-on nose).
- **3D Cockpit Arrow Rotation**: Rotate local arrow mesh (`+Y` tip) via `Quaternion.setFromUnitVectors(UP_Y, u_local)`.
- **2D HUD Edge Reticle Azimuth** (when target is outside camera FOV): $\phi = \text{atan2}(u_x, -u_z)$.
- **Target Approach Distance** (to safe braking margin above surface):
  $$h_{\text{margin}} = \max(60,\; 0.5\,h_{\text{atm},t}), \qquad d_{\text{target}} = \max(0,\; d_{\text{center}} - R_t - h_{\text{margin}})$$

### 4.2 Closing Speed, Lateral Drift & Braking Distance

$$\mathbf{v}_{\text{rel}} = \mathbf{v}_s - \mathbf{v}_t$$
$$v_{\text{close}} = \mathbf{v}_{\text{rel}} \cdot \hat{\mathbf{u}}_{\text{world}} \qquad (\text{positive = approaching})$$
$$v_{\text{lat}} = \|\mathbf{v}_{\text{rel}} - v_{\text{close}}\,\hat{\mathbf{u}}_{\text{world}}\|$$

Effective net braking deceleration $a_{\text{brake}}$ (accounts for active difficulty braking thrust and local radial gravity pulling *toward* the target inside SOI):

$$a_{\text{brake}} = \max\!\left(2.0,\; \frac{F_{\text{brake\_active}}}{m_{\text{current}}} - g_{\text{radial\_toward\_target}}\right)$$

where:
- **Easy**: $F_{\text{brake\_active}} = F_{\text{main}}$ (auto-retrograde uses main engine).
- **Normal**: $F_{\text{brake\_active}} = 0.60 \cdot F_{\text{main}}$ if nose points toward target (`u_y > 0`, using nose retro-thrusters), or `1.00 * F_main` if manually flipped retrograde (`u_y < -0.5`).
- **Hard**: $F_{\text{brake\_active}} = F_{\text{main}}$ (manual 180° flip required).

**Braking Distance Formula** & **Effective Stopping Distance** (with `t_react = 2.0 s` flip/spool margin):

$$d_{\text{brake}} = \frac{\max(0,\, v_{\text{close}})^2}{2 \cdot a_{\text{brake}}}, \qquad d_{\text{eff}} = d_{\text{brake}} + \max(0,\, v_{\text{close}}) \cdot t_{\text{react}}$$

**Time to Burn Gate**:
$$t_{\text{to\_burn}} = \frac{d_{\text{target}} - d_{\text{eff}}}{\max(1.0,\, v_{\text{close}})}$$

### 4.3 Safe-Braking Zone Thresholds
Evaluated whenever $v_{\text{close}} > 10\text{ u/s}$ using safety ratio $\rho_{\text{brake}} = \dfrac{d_{\text{target}}}{\max(1.0,\, d_{\text{eff}})}$:

| Zone Enum | Threshold | HUD Color | Audio / Visual Behavior |
|---|---|---|---|
| **`CRUISE`** | $\rho_{\text{brake}} > 2.20$ | `#22C55E` (Green) | Calm telemetry; coast or accelerate to cruise speed. |
| **`PREPARE`** | $1.25 < \rho_{\text{brake}} \le 2.20$ | `#F59E0B` (Amber) | Double chime; display `PREPARE TO BRAKE (T-Xs)`; Hard mode shows retrograde navball marker pulse. |
| **`BRAKE_NOW`** | $0.90 \le \rho_{\text{brake}} \le 1.25$ | `#EF4444` (Orange-Red) | Pulsing banner `BRAKE NOW! HOLD [B]` (or `FLIP & BURN!` on Hard); steady rhythmic ping. |
| **`OVERSHOOT`** | $\rho_{\text{brake}} < 0.90$ | `#DC2626` (Flashing Crimson) | Cockpit klaxon; `OVERSHOOT WARNING — MAX RETRO / DIVERT!`. |

*(When $v_{\text{close}} \le 10\text{ u/s}$ inside target SOI, zone switches to **`APPROACH_SAFE`** `#38BDF8` Sky Blue).*

---

## 5. Difficulty Modes Parameter Table

| Parameter | Easy (*Cadet*) | Normal (*Explorer*) | Hard (*Commander*) |
|---|---|---|---|
| **SAS Auto-Leveling PD Gain** (`k_p` / `k_d`) | `6.0 / 3.8` (Strong auto-upright & attitude lock) | `3.2 / 2.4` (Gentle damping & landing level assist) | `0.8 / 1.4` (Rate damping only; manual leveling) |
| **Hold-to-Brake `[B]` Behavior** | **Auto-Retrograde + Auto-Burn**: Rotates 180° automatically & fires Main Engine (`1.0·F_main`), auto-cut at `v_close <= 5 u/s`. | **Nose Retro-Thrusters**: Fires dedicated forward retro-thrusters (`0.60·F_main`) without flipping; manual 180° flip also allowed for `1.0·F_main`. | **Manual 180° Flip Only**: `[B]` disabled (`MANUAL RETRO REQUIRED`); player rotates onto retrograde navball marker & throttles manually. |
| **Base Safe Touchdown Vertical Speed** *(T1 Gear)* | `<= 12.0 u/s` | `<= 8.0 u/s` | `<= 5.0 u/s` |
| **Base Safe Touchdown Horizontal Speed** *(T1 Gear)* | `<= 8.0 u/s` | `<= 4.5 u/s` | `<= 2.5 u/s` |
| **Base Safe Touchdown Tilt Tolerance** *(T1 Gear)* | `<= 25°` | `<= 16°` | `<= 10°` |
| **Wind Force Multiplier (`k_wind_diff`)** | `0.40×` | `1.00×` | `1.50×` |
| **Heat Accumulation Multiplier (`k_heat_diff`)** | `0.60×` | `1.00×` | `1.35×` |
| **Fuel Consumption Multiplier (`k_fuel_diff`)** | `0.70×` | `1.00×` | `1.20×` |
| **Parachute Over-Pressure Safeguard** | Auto-delays canopy open until `q <= q_max` | Manual timing; shreds if `q > q_max` | Manual timing; shreds if `q > 0.85·q_max` |
| **Landing Legs Auto-Deploy (`alt < 40 u`)** | Enabled | Enabled | Disabled (must press `[G]`) |
| **Approach Checkpoint Retry** | **Enabled** (Auto-saves at `0.95·R_SOI` entry; instant retry on crash/overheat) | Disabled (Relaunch from last Outpost/Earth; cargo kept) | Disabled (Relaunch from last Outpost/Earth; unbanked trip cargo lost) |

---

## 6. Upgrade & Resource Economy

### 6.1 Planetary Resource Yield & Economy Pacing
- Each planetary EVA expedition spawns **6–8 crystal nodes** within `15–55 u` of touchdown, yielding **12–18 units** of that world's resource.
- **First-Landing Science Bonus**: `+5 units` of the local resource upon first safe touchdown on each of the 5 non-Earth worlds.
- **Progression Loop (Zero Deadlocks)**:
  1. **Earth (T1)** → **Moon** (`He3`) → Unlock **Fuel T2** (`10 He3`) & **Heat Shield T2** (`12 He3`) + optional **Lunar Outpost**.
  2. **Mars** (`FeIce`) & **Venus** (`Sul`) in *either order* → Unlock **Radar T2**, **Engines T2**, **Heat Shield T3**, **Fuel T3**, **Mars/Venus Outposts**.
  3. **Mercury** (`Ti`, gated by Heat Shield T2+ & Radar T2+) → Unlock **Radar T3** (Titan range + Haze Lidar).
  4. **Titan** (`CH4`, gated by Radar T3+ & Fuel T3+) → Unlock **Tier 4 Apex Upgrades** & **Titan Outpost**.

### 6.2 5 Upgradeable Ship Systems (4 Tiers Each)

#### 1. Fuel Tanks (`fuel`)
| Tier | Name | Capacity (`Fuel Units` / `Mass t`) | Clean Core Δv *(at matching Engine Tier)* | Resource Cost |
|---|---|---|---|---|
| **T1** | Standard Alloy Tank | `100` / `12.0 t` | `473 u/s` | Starter (Free) |
| **T2** | Composite Cryo Tank | `160` / `18.0 t` | `680 u/s` | `10 He3` |
| **T3** | Toroidal High-Pressure Tank | `240` / `26.0 t` | `922 u/s` | `12 FeIce, 12 Sul` |
| **T4** | Quantum-Slush Methane Tank | `340` / `36.0 t` | `1,190 u/s` | `14 Ti, 14 CH4` |

#### 2. Engines & Landing Thrusters (`engines`)
| Tier | Name | Main Thrust `F_main` `[kN]` | Exhaust Vel `v_e` `[u/s]` | Max Safe Cruise `[u/s]` | RCS Torque Mult | Resource Cost |
|---|---|---|---|---|---|---|
| **T1** | Kerolox Mk-I Bell | `420` | `600` | `155` | `1.00×` | Starter (Free) |
| **T2** | Methalox Gimbal Mk-II | `500` | `660` | `185` | `1.25×` | `8 He3, 6 FeIce` |
| **T3** | Aerospike Vector Mk-III | `590` | `720` | `215` | `1.50×` | `10 FeIce, 10 Sul, 8 Ti` |
| **T4** | Fusion-Augmented Torch | `680` | `780` | `250` | `1.80×` | `16 Ti, 12 CH4` |

#### 3. Heat Shield (`heatShield`)
| Tier | Name | Max Hull Temp `T_max` `[K]` | Heat Flux Mult `s_shield` | Planetary Unlocks | Resource Cost |
|---|---|---|---|---|---|
| **T1** | Carbon-Composite Skin | `1,100 K` | `1.00×` | Earth, Moon, Mars, Titan | Starter (Free) |
| **T2** | Ablative Phenolic Shield | `1,750 K` | `0.72×` | **Unlocks Venus & Mercury** | `12 He3` |
| **T3** | Ceramic-Titanium Tile Array | `2,400 K` | `0.50×` | Comfort margin on Venus/Mercury | `10 FeIce, 14 Sul` |
| **T4** | Active Cryo-Reflective Hull | `3,200 K` | `0.32×` | High-speed aero-capture & Sun-skim | `12 Sul, 14 Ti, 10 CH4` |

#### 4. Radar & Nav Computer (`radar`)
| Tier | Name | Max Lock Range `[u]` | Unlocked Capabilities | Resource Cost |
|---|---|---|---|---|
| **T1** | Short-Range Optical Nav | `8,500` | Moon/Venus/Mars lock, 3D arrow, closing speed | Starter (Free) |
| **T2** | Deep-Space Doppler Array | `12,500` | **Unlocks Mercury lock** + live `d_brake` bar & zone alerts | `6 He3, 10 FeIce` |
| **T3** | Haze-Penetrating Lidar | `18,500` | **Unlocks Titan direct lock** + 3D wireframe ground/pad beacon through Titan haze & Mars dust + EVA crystal radar | `10 Sul, 12 Ti` |
| **T4** | Quantum Predictive Suite | `30,000` | System-wide lock + predictive landing impact reticle + rich crystal vein scanner | `12 Ti, 16 CH4` |

#### 5. Parachute & Landing Gear (`landing`)
| Tier | Name | Chute Drag `(C_d·A)` | Max Safe Dyn. Press `q_max` | Touchdown Speed / Tilt Bonus | Resource Cost |
|---|---|---|---|---|---|
| **T1** | Nylon Canopy & Rigid Struts | `0.50` | `1,800` | `+0%` / `+0°` | Starter (Free) |
| **T2** | Kevlar Drogue + Hydraulic Legs | `0.65` | `2,600` | `+20%` speed / `+4°` tilt | `6 He3, 8 FeIce` |
| **T3** | Supersonic Ribbon + Active Struts | `0.78` | `3,600` | `+35%` speed / `+7°` tilt | `12 FeIce, 10 Sul` |
| **T4** | Titanium Mesh + Mag-Cushion Pads | `0.90` | `5,000` | `+50%` speed / `+10°` tilt | `12 Sul, 10 Ti, 12 CH4` |

### 6.3 Planetary Outpost Launchpads
Constructed during EVA (`[O]`). Once built, an Outpost permanently unlocks that planet as a selectable **Spawn / Refuel / Hangar Launchpad** (with fresh boosters & fairing) and serves as a forward staging base:

| Outpost | Build Cost | Strategic Benefit |
|---|---|---|
| **Earth Spaceport** | Unlocked | Home base & starter hangar. |
| **Lunar Outpost** | `10 He3` | Zero-drag `0.16g` launchpad; saves `~75 u/s` Earth ascent Δv. |
| **Mars Outpost** | `12 FeIce, 6 He3` | Cuts Titan distance from `16,795 u` → **`10,250 u`** (reachable with Radar T2 / Fuel T2!). |
| **Venus Aerostat Pad** | `12 Sul, 8 FeIce` | Cuts Mercury distance from `10,780 u` → **`6,473 u`** (bypasses Sun-skim thermal spike!). |
| **Mercury Solar Outpost** | `12 Ti, 8 Sul` | Instant Titanium mining base & solar science hub. |
| **Titan Cryo-Outpost** | `14 CH4, 10 Ti` | Endgame Saturn-view launchpad & Victory Milestone. |

---

## 7. Implementation-Ready TypeScript Interfaces

```ts
export type PlanetId = 'earth' | 'moon' | 'mars' | 'venus' | 'mercury' | 'titan';
export type ResourceId = 'he3' | 'feIce' | 'sul' | 'ti' | 'ch4';
export type DifficultyId = 'easy' | 'normal' | 'hard';
export type UpgradeKey = 'fuel' | 'engines' | 'heatShield' | 'radar' | 'landing';

export type FlightPhase =
  | 'PRELAUNCH'
  | 'LAUNCH'
  | 'GRAVITY_TURN'
  | 'BOOSTER_SEP'
  | 'FAIRING_SEP'
  | 'RADAR_CRUISE'
  | 'RETRO_BRAKING'
  | 'PARACHUTE_DEPLOY'
  | 'LANDING_ROCKETS'
  | 'EVA_SURFACE'
  | 'FAILURE';

export type BrakingZone = 'CRUISE' | 'PREPARE' | 'BRAKE_NOW' | 'OVERSHOOT' | 'APPROACH_SAFE';

export interface Vec3Tuple {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface PlanetConfig {
  readonly id: PlanetId;
  readonly name: string;
  readonly position: Vec3Tuple;
  readonly radius: number;            // u
  readonly soiRadius: number;         // u
  readonly surfaceGravity: number;    // u/s^2
  readonly mu: number;                // g * R^2
  readonly atmoHeight: number;        // u (0 = vacuum)
  readonly scaleHeight: number;       // u
  readonly surfaceDensity: number;    // relative rho_0 (0 = vacuum)
  readonly ambientTemp: number;       // K
  readonly convCoeff: number;         // 1/s
  readonly windBase: Vec3Tuple;       // u/s
  readonly windGust: number;          // u/s
  readonly resource: ResourceId | null;
  readonly hasHaze: boolean;          // true for Titan (and dust on Mars)
}

export interface ShipPhysicsState {
  position: Vec3Tuple;
  velocity: Vec3Tuple;
  quaternion: [number, number, number, number];
  angularVelocity: Vec3Tuple;
  coreFuel: number;                   // t (0 .. maxCoreFuel)
  boosterFuel: number;                // t (0 .. 16)
  boostersAttached: boolean;
  boostersIgnited: boolean;
  fairingAttached: boolean;
  chuteState: 'STOWED' | 'DEPLOYING' | 'OPEN' | 'DESTROYED';
  chuteInflate: number;               // 0 .. 1
  legsDeployed: boolean;
  throttle: number;                   // 0 .. 1
  brakingActive: boolean;
  temperature: number;                // K
  phase: FlightPhase;
  dominantPlanet: PlanetId | null;
  lockedTarget: PlanetId | null;
}

export interface RadarTelemetry {
  targetId: PlanetId | null;
  inRadarRange: boolean;
  localTargetDir: Vec3Tuple;          // unit vector in ship-local frame (+Y = nose)
  alignmentAngleDeg: number;          // 0..180 deg off nose
  surfaceDistance: number;            // d_target (to safe margin) [u]
  closingSpeed: number;               // v_close [u/s]
  lateralSpeed: number;               // v_lat [u/s]
  brakingAccel: number;               // a_brake [u/s^2]
  brakingDistance: number;            // d_brake = v^2 / (2*a) [u]
  effectiveStopDistance: number;      // d_brake + v * t_react [u]
  timeToBurnGate: number;             // s
  zone: BrakingZone;
}

export interface DifficultyConfig {
  readonly id: DifficultyId;
  readonly sasKp: number;
  readonly sasKd: number;
  readonly brakeMode: 'AUTO_RETROGRADE' | 'NOSE_RETRO_THRUSTERS' | 'MANUAL_FLIP';
  readonly safeVertSpeed: number;     // u/s (base T1)
  readonly safeHorizSpeed: number;    // u/s (base T1)
  readonly safeTiltDeg: number;       // deg (base T1)
  readonly windMult: number;
  readonly heatMult: number;
  readonly fuelMult: number;
  readonly autoSafeChute: boolean;
  readonly autoDeployLegs: boolean;
  readonly checkpointEnabled: boolean;
}
```
