import React, { useEffect } from 'react';
import { Compass, Gamepad2, Keyboard, ListChecks, X } from 'lucide-react';
import { DIFFICULTIES } from '../data/difficulty';
import type { DifficultyId } from '../types/game';

export interface RadarGuideModalProps {
  open: boolean;
  difficulty: DifficultyId;
  onClose: () => void;
}

const FLIGHT_STEPS = [
  { num: '01', title: 'Launch', desc: 'Press [SPACE] to ignite main core & solid side boosters.' },
  { num: '02', title: 'Gravity Turn', desc: 'Above 200 m, pitch gently toward your locked planet marker.' },
  { num: '03', title: 'Drop Boosters', desc: 'When side boosters run dry, press [X] to shed dead mass.' },
  { num: '04', title: 'Shed Fairing', desc: 'Once in thin air / space, press [F] to jettison the nose cone.' },
  { num: '05', title: 'Radar Cruise', desc: 'Keep the Solid Cyan Dot in the center crosshair and coast.' },
  { num: '06', title: 'Retro Brake', desc: 'When the outer ring turns Orange (BRAKE NOW), slow down!' },
  { num: '07', title: 'Parachute', desc: 'In atmospheres (not Moon/Mercury), press [P] after slowing.' },
  { num: '08', title: 'Touchdown', desc: 'Deploy landing legs [G], stay upright, and ease down softly.' },
];

export const RadarGuideModal: React.FC<RadarGuideModalProps> = ({
  open,
  difficulty,
  onClose,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const diffCfg = DIFFICULTIES[difficulty];

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="radar-guide-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="retro-modal radar-guide-modal">
        <div className="modal-header">
          <div className="modal-title-group">
            <span className="modal-kicker">PILOT AVIONICS BRIEFING</span>
            <h2 id="radar-guide-title" className="modal-title">
              <Compass size={20} className="title-icon-cyan" />
              How to Read the 3D Spatial Radar
            </h2>
          </div>
          <button
            type="button"
            className="modal-close-btn"
            onClick={onClose}
            aria-label="Close Radar Guide"
          >
            <X size={18} />
          </button>
        </div>

        <div className="modal-body guide-scroll">
          {/* Plain-English Metaphor Intro */}
          <section className="guide-intro-box">
            <div className="guide-intro-text">
              <h3>What is the Glass Sphere for?</h3>
              <p>
                Space is 3D — planets can be <strong>left, right, above, below, or right behind you</strong>.
                Think of the radar sphere like a transparent glass snow-globe mounted on your nose:
                the <strong>center crosshair is where your rocket points</strong>. Steer until the glowing
                cyan planet dot sits dead-center, then watch the colored ring around the outside to know
                the exact moment to brake!
              </p>
            </div>
            <div className="guide-diff-note">
              <span className="diff-note-kicker">ACTIVE MODE: {diffCfg.label.toUpperCase()}</span>
              <p>
                {difficulty === 'easy' &&
                  'Hold [B] anytime the outer ring turns Orange — autopilot automatically flips retrograde and brakes for you.'}
                {difficulty === 'normal' &&
                  'Hold [B] to fire nose retro-thrusters directly, or manually flip 180° onto the ⊗ Retrograde icon and burn main engines for extra stopping power.'}
                {difficulty === 'hard' &&
                  'Manual Commander Braking: Rotate your rocket 180° until the ⊗ Retrograde icon sits in the center crosshair, then throttle up main engines to brake!'}
              </p>
            </div>
          </section>

          {/* 4 Visual Symbol Key Cards */}
          <section className="guide-section">
            <h3 className="guide-section-title">1. Reading the Symbols Inside the Sphere</h3>
            <div className="guide-key-grid">
              <div className="guide-key-card">
                <svg className="guide-mini-svg" viewBox="0 0 64 64" aria-hidden="true">
                  <circle cx="32" cy="32" r="28" fill="#0B1328" stroke="#2B3B5E" strokeWidth="1.5" />
                  <line x1="32" y1="32" x2="45" y2="19" stroke="#2CE6FF" strokeWidth="1.5" strokeDasharray="3 2" />
                  <circle cx="45" cy="19" r="9" fill="rgba(44,230,255,0.22)" />
                  <circle cx="45" cy="19" r="5" fill="#2CE6FF" stroke="#F4F1EA" strokeWidth="1.2" />
                  <circle cx="32" cy="32" r="2" fill="#F4F1EA" />
                </svg>
                <div>
                  <h4>Solid Cyan Dot</h4>
                  <p>
                    Target is <strong>IN FRONT</strong> of you. Steer toward the dot (e.g., dot top-right
                    = pitch up &amp; yaw right) until it reaches center.
                  </p>
                </div>
              </div>

              <div className="guide-key-card">
                <svg className="guide-mini-svg" viewBox="0 0 64 64" aria-hidden="true">
                  <circle cx="32" cy="32" r="28" fill="#0B1328" stroke="#2B3B5E" strokeWidth="1.5" />
                  <line x1="32" y1="32" x2="14" y2="44" stroke="#FFB020" strokeWidth="1.2" strokeDasharray="2 3" />
                  <g transform="translate(12, 46) rotate(145)">
                    <polygon
                      points="7,0 -5,-5.5 -2,0 -5,5.5"
                      fill="#0B1020"
                      stroke="#FFB020"
                      strokeWidth="2"
                    />
                  </g>
                </svg>
                <div>
                  <h4>Hollow Amber Rim Arrow</h4>
                  <p>
                    Target is <strong>BEHIND YOU</strong>. Turn in the direction the rim arrow points until
                    it swings onto the front as a solid cyan dot.
                  </p>
                </div>
              </div>

              <div className="guide-key-card">
                <svg className="guide-mini-svg" viewBox="0 0 64 64" aria-hidden="true">
                  <circle cx="32" cy="32" r="28" fill="#0B1328" stroke="#2B3B5E" strokeWidth="1.5" />
                  <rect x="21" y="21" width="22" height="22" rx="3" fill="none" stroke="#38E59B" strokeWidth="1.5" />
                  <line x1="16" y1="32" x2="26" y2="32" stroke="#38E59B" strokeWidth="1.6" />
                  <line x1="38" y1="32" x2="48" y2="32" stroke="#38E59B" strokeWidth="1.6" />
                  <line x1="32" y1="16" x2="32" y2="26" stroke="#38E59B" strokeWidth="1.6" />
                  <line x1="32" y1="38" x2="32" y2="48" stroke="#38E59B" strokeWidth="1.6" />
                  <circle cx="32" cy="32" r="4.5" fill="#38E59B" />
                </svg>
                <div>
                  <h4>Center Crosshair — LOCKED ON</h4>
                  <p>
                    Within <strong>8° of center</strong>, the lock turns bright mint green. Fire throttle to
                    accelerate cleanly toward your destination!
                  </p>
                </div>
              </div>

              <div className="guide-key-card">
                <svg className="guide-mini-svg" viewBox="0 0 64 64" aria-hidden="true">
                  <circle cx="32" cy="32" r="28" fill="#0B1328" stroke="#2B3B5E" strokeWidth="1.5" />
                  <g transform="translate(32, 32)">
                    <circle cx="0" cy="0" r="10" fill="rgba(255,138,56,0.18)" stroke="#FF8A38" strokeWidth="2" />
                    <line x1="-6" y1="-6" x2="6" y2="6" stroke="#FFB020" strokeWidth="2" />
                    <line x1="6" y1="-6" x2="-6" y2="6" stroke="#FFB020" strokeWidth="2" />
                    <line x1="0" y1="-15" x2="0" y2="-10" stroke="#FF8A38" strokeWidth="1.8" />
                    <line x1="-15" y1="0" x2="-10" y2="0" stroke="#FF8A38" strokeWidth="1.8" />
                    <line x1="10" y1="0" x2="15" y2="0" stroke="#FF8A38" strokeWidth="1.8" />
                  </g>
                </svg>
                <div>
                  <h4>Retrograde X-Ring (⊗)</h4>
                  <p>
                    Points directly <strong>opposite your travel velocity</strong>. Point your nose here and
                    thrust to slow down cleanly for planetary capture.
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* Outer Braking Ring Colors */}
          <section className="guide-section">
            <h3 className="guide-section-title">
              2. Outer Braking Ring — Stopping Distance (d_eff vs. Target Distance)
            </h3>
            <div className="guide-ring-grid">
              <div className="ring-legend-card ring-mint">
                <span className="ring-dot" style={{ background: '#38E59B' }} />
                <div>
                  <strong>CRUISE (Mint)</strong>
                  <p>Plenty of room to coast or accelerate toward your target.</p>
                </div>
              </div>
              <div className="ring-legend-card ring-amber">
                <span className="ring-dot" style={{ background: '#FFB020' }} />
                <div>
                  <strong>PREPARE (Amber)</strong>
                  <p>Approaching braking gate — cut throttle and get ready to slow down.</p>
                </div>
              </div>
              <div className="ring-legend-card ring-orange">
                <span className="ring-dot" style={{ background: '#FF5A26' }} />
                <div>
                  <strong>BRAKE NOW (Orange)</strong>
                  <p>Stopping distance matches target distance — brake immediately!</p>
                </div>
              </div>
              <div className="ring-legend-card ring-red">
                <span className="ring-dot" style={{ background: '#FF4757' }} />
                <div>
                  <strong>OVERSHOOT (Flashing Red)</strong>
                  <p>Coming in too fast! Max retro burn right away to avoid flying past.</p>
                </div>
              </div>
            </div>
            <p className="guide-safe-note">
              <span className="ring-dot-inline" style={{ background: '#2CE6FF' }} />
              <strong>SAFE APPROACH (Cyan):</strong> You are slowed to safe capture speed — guide down for landing!
            </p>
          </section>

          {/* 8-Step Flight Sequence */}
          <section className="guide-section">
            <h3 className="guide-section-title">
              <ListChecks size={15} />
              3. 8-Step Flight Sequence Cheat Sheet
            </h3>
            <div className="guide-steps-grid">
              {FLIGHT_STEPS.map((step) => (
                <div key={step.num} className="guide-step-chip">
                  <span className="guide-step-num mono">{step.num}</span>
                  <div>
                    <strong>{step.title}</strong>
                    <p>{step.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Controls Summary */}
          <section className="guide-section">
            <div className="guide-controls-cols">
              <div className="guide-controls-box">
                <h4>
                  <Keyboard size={15} /> Keyboard Flight &amp; EVA
                </h4>
                <ul className="controls-list">
                  <li><kbd>SPACE</kbd> Launch Ignition / EVA Jetpack</li>
                  <li><kbd>W</kbd><kbd>S</kbd><kbd>A</kbd><kbd>D</kbd> Pitch &amp; Yaw (EVA Walk)</li>
                  <li><kbd>Q</kbd><kbd>E</kbd> Roll (or <kbd>E</kbd> Mine / Exit / Board)</li>
                  <li><kbd>SHIFT</kbd> / <kbd>CTRL</kbd> Throttle Up / Down</li>
                  <li><kbd>X</kbd> Drop Boosters · <kbd>F</kbd> Shed Fairing / Flag</li>
                  <li><kbd>B</kbd> Hold Retro Brake · <kbd>P</kbd> Parachute · <kbd>G</kbd> Legs</li>
                  <li><kbd>TAB</kbd> Cycle Target · <kbd>C</kbd> Chase / Cockpit View</li>
                </ul>
              </div>
              <div className="guide-controls-box">
                <h4>
                  <Gamepad2 size={15} /> Touch &amp; Mobile Controls
                </h4>
                <ul className="controls-list">
                  <li><strong>Left Thumbstick:</strong> Smooth 3D gimbal pitch/yaw or EVA walk</li>
                  <li><strong>Right Throttle Slider:</strong> Drag for precision thrust + MAX / CUT</li>
                  <li><strong>Stage Switches:</strong> Tap illuminated switches on bottom-right</li>
                  <li><strong>Touch Toggle:</strong> Show or hide touch controls anytime from top bar</li>
                </ul>
              </div>
            </div>
          </section>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn-primary-orange" onClick={onClose}>
            ROGER THAT — RETURN TO COCKPIT
          </button>
        </div>
      </div>
    </div>
  );
};
