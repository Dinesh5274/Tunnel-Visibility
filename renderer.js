/* G0564: Tunnel Visibility — Pseudo-3D Perspective Renderer */
(function () {
  'use strict';

  const HORIZON_Y = 136;
  const BOTTOM_Y = 486;
  const Z_FAR = 1.0;
  const CAM_K = 5.2;
  const P_FAR = 1 / (1 + Z_FAR * CAM_K);

  function depthFactor(z) {
    const cz = Math.max(0, Math.min(1.15, z));
    const p = 1 / (1 + cz * CAM_K);
    return Math.max(0, (p - P_FAR) / (1 - P_FAR));
  }

  function roadHalfWidth(z) {
    const n = depthFactor(z);
    return 46 + n * 314;
  }

  function curveShiftAt(z, state) {
    if (!state || state.level !== 2) return 0;
    const distPhase = state.distance * 0.011;
    const bend = Math.sin(distPhase) * 86 + Math.sin(distPhase * 0.43 + 1.1) * 44;
    return bend * z * z;
  }

  function wallBoundsAt(z, state) {
    if (window.TVLevels && typeof window.TVLevels.getSafeBounds === 'function') {
      return window.TVLevels.getSafeBounds(state.distance + z * 120, state.level);
    }
    return { left: -1, right: 1, active: false };
  }

  function project(worldX, z, state, W) {
    const n = depthFactor(z);
    const y = HORIZON_Y + n * (BOTTOM_Y - HORIZON_Y);
    const halfW = roadHalfWidth(z);
    const camShift = -(state.car ? state.car.x : 0) * 62 * (1 - n * 0.25);
    const curve = curveShiftAt(z, state);
    const cx = W * 0.5 + camShift + curve;
    return {
      x: cx + worldX * halfW,
      y,
      scale: n,
      halfW,
      cx
    };
  }

  function drawBaseGeometry(ctx, state, W, H) {
    // Deep ambient tunnel background.
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#04070a');
    bg.addColorStop(0.32, '#0a1118');
    bg.addColorStop(1, '#05080c');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Draw perspective road surface using layered horizontal strips for clean curves.
    const slices = 34;
    for (let i = slices - 1; i >= 0; i--) {
      const z0 = i / slices;
      const z1 = (i + 1) / slices;
      const p0 = project(0, z0, state, W);
      const p1 = project(0, z1, state, W);
      const band = Math.floor((state.distance * 0.16) + z0 * 14) % 2;

      // Tunnel ceiling / side walls around the slice.
      ctx.fillStyle = band ? '#0f161e' : '#0b1118';
      ctx.fillRect(0, p1.y, W, p0.y - p1.y + 1);

      // Asphalt surface.
      ctx.fillStyle = band ? '#1f262c' : '#192026';
      ctx.beginPath();
      ctx.moveTo(p1.cx - p1.halfW, p1.y);
      ctx.lineTo(p1.cx + p1.halfW, p1.y);
      ctx.lineTo(p0.cx + p0.halfW, p0.y + 1);
      ctx.lineTo(p0.cx - p0.halfW, p0.y + 1);
      ctx.closePath();
      ctx.fill();

      // Side concrete shoulders.
      const sh0 = p0.halfW * 0.08;
      const sh1 = p1.halfW * 0.08;
      ctx.fillStyle = band ? '#2d353c' : '#242b31';
      ctx.beginPath();
      ctx.moveTo(p1.cx - p1.halfW - sh1, p1.y);
      ctx.lineTo(p1.cx - p1.halfW, p1.y);
      ctx.lineTo(p0.cx - p0.halfW, p0.y + 1);
      ctx.lineTo(p0.cx - p0.halfW - sh0, p0.y + 1);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(p1.cx + p1.halfW, p1.y);
      ctx.lineTo(p1.cx + p1.halfW + sh1, p1.y);
      ctx.lineTo(p0.cx + p0.halfW + sh0, p0.y + 1);
      ctx.lineTo(p0.cx + p0.halfW, p0.y + 1);
      ctx.closePath();
      ctx.fill();

      // Subtle dashed center divider.
      if (band === 0) {
        const lw0 = Math.max(1.2, p0.scale * 5.2);
        const lw1 = Math.max(0.8, p1.scale * 5.2);
        ctx.fillStyle = 'rgba(222, 224, 214, 0.42)';
        ctx.beginPath();
        ctx.moveTo(p1.cx - lw1, p1.y);
        ctx.lineTo(p1.cx + lw1, p1.y);
        ctx.lineTo(p0.cx + lw0, p0.y + 1);
        ctx.lineTo(p0.cx - lw0, p0.y + 1);
        ctx.closePath();
        ctx.fill();
      }

      // Edge lines.
      const elw = Math.max(1, p0.scale * 4);
      ctx.fillStyle = 'rgba(218, 224, 226, 0.55)';
      ctx.fillRect(p0.cx - p0.halfW * 0.96, p0.y - 1, elw, Math.max(1, p0.y - p1.y + 2));
      ctx.fillRect(p0.cx + p0.halfW * 0.96 - elw, p0.y - 1, elw, Math.max(1, p0.y - p1.y + 2));

      // Wet asphalt longitudinal sheen.
      if (i % 3 === 0) {
        ctx.fillStyle = 'rgba(180, 200, 212, 0.045)';
        ctx.beginPath();
        ctx.ellipse(
          p0.cx + Math.sin(i * 1.9 + state.distance * 0.03) * p0.halfW * 0.45,
          p0.y,
          p0.halfW * 0.16,
          Math.max(1, p0.scale * 3.2),
          0, 0, Math.PI * 2
        );
        ctx.fill();
      }
    }

    // Tunnel vaulted concrete ribs, sodium ceiling strips, and reflector delineators.
    const ribCount = 10;
    const ribSpacing = 1 / ribCount;
    const ribPhase = ((state.distance * 0.0115) % ribSpacing);
    for (let i = ribCount - 1; i >= 0; i--) {
      const z = i * ribSpacing + (ribSpacing - ribPhase);
      if (z <= 0.01 || z > 1.02) continue;
      const p = project(0, z, state, W);
      const n = p.scale;
      const wallX = p.halfW * 1.09;
      const archTop = p.y - (58 + n * 355);

      // Concrete rib arch.
      ctx.strokeStyle = `rgba(92, 108, 120, ${0.14 + n * 0.34})`;
      ctx.lineWidth = Math.max(1.5, n * 14);
      ctx.beginPath();
      ctx.moveTo(p.cx - wallX, p.y);
      ctx.lineTo(p.cx - wallX, Math.max(-20, archTop + 40 * n));
      ctx.quadraticCurveTo(p.cx, archTop - 16 * n, p.cx + wallX, Math.max(-20, archTop + 40 * n));
      ctx.lineTo(p.cx + wallX, p.y);
      ctx.stroke();

      // Overhead sodium light fixture (every other rib).
      if (i % 2 === 0 && archTop > -10) {
        const fw = Math.max(10, n * 58);
        const fh = Math.max(2, n * 6);
        const lampY = Math.max(4, archTop + 18 * n);
        ctx.fillStyle = `rgba(255, 214, 148, ${0.2 + n * 0.45})`;
        ctx.fillRect(p.cx - fw / 2, lampY, fw, fh);

        // Soft road reflection beneath fixture.
        const pool = ctx.createRadialGradient(p.cx, p.y - n * 6, 1, p.cx, p.y - n * 6, p.halfW * 0.55);
        pool.addColorStop(0, `rgba(242, 196, 116, ${0.06 + n * 0.06})`);
        pool.addColorStop(1, 'rgba(242, 196, 116, 0)');
        ctx.fillStyle = pool;
        ctx.fillRect(p.cx - p.halfW * 0.6, p.y - 26 * n, p.halfW * 1.2, 52 * n);
      }

      // Roadside reflector posts.
      const postH = Math.max(3, n * 24);
      const postW = Math.max(2, n * 6.5);
      for (const side of [-1, 1]) {
        const px = p.cx + side * (p.halfW * 1.04);
        ctx.fillStyle = '#1b232a';
        ctx.fillRect(px - postW / 2, p.y - postH, postW, postH);
        const amber = (Math.floor(state.distance / 28) + i) % 2 === 0;
        ctx.fillStyle = amber
          ? `rgba(242, 196, 116, ${0.32 + n * 0.68})`
          : `rgba(235, 95, 82, ${0.28 + n * 0.62})`;
        ctx.fillRect(px - postW / 2, p.y - postH * 0.78, postW, Math.max(2, postH * 0.24));
      }
    }

    // Subtle tunnel aperture glow straight ahead.
    const vp = project(0, 1.0, state, W);
    const haze = ctx.createRadialGradient(vp.cx, vp.y, 4, vp.cx, vp.y, 130);
    haze.addColorStop(0, 'rgba(130, 160, 180, 0.16)');
    haze.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = haze;
    ctx.fillRect(vp.cx - 140, vp.y - 120, 280, 240);
  }

  function draw(ctx, state, W, H) {
    drawBaseGeometry(ctx, state, W, H);
  }

  window.TVRenderer = {
    HORIZON_Y,
    BOTTOM_Y,
    depthFactor,
    roadHalfWidth,
    curveShiftAt,
    wallBoundsAt,
    project,
    draw
  };
})();
