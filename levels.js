/* G0564: Tunnel Visibility — Level Definitions & Deterministic Course Generator */
(function () {
  'use strict';

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const CONFIGS = {
    1: {
      level: 1,
      name: 'CALIBRATION',
      title: 'LEVEL 01 · CALIBRATION TUNNEL',
      subtitle: 'Low-hazard training run — learn the close-range beam.',
      exitDist: 1000,
      timeLimit: 0,
      cruiseSpeed: 32,
      minSpeed: 14,
      maxSpeed: 48,
      maxIntegrity: 3,
      darkness: 0.915,
      hasShiftingWalls: false,
      hasCurves: false
    },
    2: {
      level: 2,
      name: 'DEEP SHIFT',
      title: 'LEVEL 02 · DEEP SHIFT TUNNEL',
      subtitle: 'Shifting walls, curves, patrolling barriers, and 55s countdown.',
      exitDist: 1400,
      timeLimit: 55,
      cruiseSpeed: 39,
      minSpeed: 16,
      maxSpeed: 60,
      maxIntegrity: 2,
      darkness: 0.965,
      hasShiftingWalls: true,
      hasCurves: true
    }
  };

  function getConfig(level) {
    return CONFIGS[level] || CONFIGS[1];
  }

  function getSafeBounds(dist, level) {
    if (level !== 2) return { left: -1, right: 1, active: false };
    // Smooth shifting safe corridor: stays wide open at the start & exit, narrows rhythmically in between.
    const intro = Math.min(1, Math.max(0, (dist - 120) / 140));
    const outro = Math.min(1, Math.max(0, (1320 - dist) / 140));
    const env = intro * outro;
    if (env <= 0.02) return { left: -1, right: 1, active: false };

    const center = Math.sin(dist * 0.0085) * 0.24 * env;
    const squeeze = (0.12 + 0.14 * (0.5 + 0.5 * Math.sin(dist * 0.015 + 0.9))) * env;
    const halfWidth = Math.max(0.56, 1.0 - squeeze);
    const left = Math.max(-1, center - halfWidth);
    const right = Math.min(1, center + halfWidth);
    return { left, right, active: left > -0.97 || right < 0.97 };
  }

  function buildLevel1() {
    const rng = mulberry32(56401);
    const hazards = [
      // Gentle curated onboarding stretch.
      { dist: 95, x: -0.45, type: 'cones', hit: false },
      { dist: 155, x: 0.42, type: 'tire', hit: false },
      { dist: 225, x: 0.0, type: 'barrier', hit: false },
      { dist: 295, x: -0.48, type: 'crate', hit: false }
    ];
    const markers = [
      { dist: 60, x: 0.0, collected: false },
      { dist: 125, x: 0.25, collected: false },
      { dist: 190, x: -0.28, collected: false },
      { dist: 260, x: 0.46, collected: false }
    ];

    const types = ['cones', 'tire', 'crate', 'barrier'];
    let d = 355;
    let lastX = -0.48;
    while (d < 925) {
      const type = types[Math.floor(rng() * types.length)];
      let x;
      do {
        x = (rng() * 1.24) - 0.62;
      } while (Math.abs(x - lastX) < 0.25);
      lastX = x;
      hazards.push({ dist: d, x, type, hit: false });

      // Place a rewarding marker on the clear flank.
      if (rng() > 0.35) {
        const mx = x > 0 ? Math.max(-0.68, x - 0.72) : Math.min(0.68, x + 0.72);
        markers.push({ dist: d + 12, x: mx, collected: false });
      }
      d += 58 + rng() * 24;
    }

    return { hazards, markers };
  }

  function buildLevel2() {
    const rng = mulberry32(56402);
    const hazards = [
      { dist: 105, x: 0.35, type: 'barrier', hit: false },
      { dist: 165, x: -0.25, type: 'oil', hit: false },
      { dist: 225, x: 0.0, type: 'movingBarrier', hit: false, speed: 1.55, phase: 0.4 }
    ];
    const markers = [
      { dist: 72, x: 0.0, collected: false },
      { dist: 145, x: -0.35, collected: false },
      { dist: 200, x: 0.28, collected: false }
    ];

    const types = ['barrier', 'tire', 'crate', 'cones', 'oil', 'movingBarrier'];
    let d = 285;
    let lastX = 0;
    while (d < 1310) {
      const b = getSafeBounds(d, 2);
      const roll = rng();
      let type;
      if (roll < 0.22) type = 'movingBarrier';
      else if (roll < 0.36) type = 'oil';
      else if (roll < 0.58) type = 'barrier';
      else if (roll < 0.74) type = 'crate';
      else if (roll < 0.88) type = 'tire';
      else type = types[Math.floor(rng() * 4)];

      const safeMin = b.left + 0.24;
      const safeMax = b.right - 0.24;
      const span = Math.max(0.2, safeMax - safeMin);
      let x = safeMin + rng() * span;
      if (Math.abs(x - lastX) < 0.22) {
        x = safeMin + ((x - safeMin + span * 0.5) % span);
      }
      lastX = x;

      hazards.push({
        dist: d,
        x,
        type,
        hit: false,
        speed: 1.35 + rng() * 0.9,
        phase: rng() * Math.PI * 2
      });

      if (rng() > 0.32) {
        const mx = x > (b.left + b.right) * 0.5
          ? Math.max(safeMin, x - 0.46)
          : Math.min(safeMax, x + 0.46);
        markers.push({ dist: d + 14, x: mx, collected: false });
      }

      d += 46 + rng() * 20;
    }

    return { hazards, markers };
  }

  function generate(level) {
    return level === 2 ? buildLevel2() : buildLevel1();
  }

  window.TVLevels = {
    getConfig,
    getSafeBounds,
    generate
  };
})();
