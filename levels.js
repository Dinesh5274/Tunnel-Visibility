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

  function getSafeBounds() {
    return { left: -1, right: 1, active: false };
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

  function generate(level) {
    if (level === 1) return buildLevel1();
    // Placeholder fallback until Level 2 shifting course is added.
    return buildLevel1();
  }

  window.TVLevels = {
    getConfig,
    getSafeBounds,
    generate
  };
})();
