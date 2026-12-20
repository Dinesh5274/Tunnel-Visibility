/* G0564: Tunnel Visibility — Pseudo-3D Perspective Renderer */
(function () {
  'use strict';

  const HORIZON_Y = 136;
  const BOTTOM_Y = 486;
  const PLAYER_Z = 0.06;
  const Z_FAR = 1.0;
  const CAM_K = 5.2;
  const P_FAR = 1 / (1 + Z_FAR * CAM_K);

  // Offscreen lightmap creates authentic close-range visibility cutoff.
  const lightCanvas = document.createElement('canvas');
  lightCanvas.width = 800;
  lightCanvas.height = 500;
  const lctx = lightCanvas.getContext('2d');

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

  function getBeamRange(state) {
    if (!state.headlightsOn && !state.highBeam) return 0;
    if (state.highBeam && state.beamCharge > 0) return state.level === 2 ? 0.56 : 0.64;
    return state.level === 2 ? 0.29 : 0.35;
  }

  function getBeamVisibility(worldX, z, state) {
    const range = getBeamRange(state);
    if (range <= 0) {
      return z < 0.095 ? Math.max(0, 1 - z / 0.095) * 0.65 : 0;
    }
    const dz = z - PLAYER_Z;
    if (dz < -0.02 || dz > range) return 0;
    const isHigh = state.highBeam && state.beamCharge > 0;
    const t = Math.max(0, dz / range);
    const beamCenter = state.car.x + (state.car.aim || 0) * 0.42 * t;
    const halfSpread = 0.24 + t * (isHigh ? 0.68 : 0.54);
    const distX = Math.abs(worldX - beamCenter);
    if (distX > halfSpread) return 0;
    const edgeFade = Math.min(1, (halfSpread - distX) / Math.max(0.08, halfSpread * 0.35));
    const depthFade = t < 0.72 ? 1 : Math.max(0, 1 - (t - 0.72) / 0.28);
    return edgeFade * depthFade;
  }

  function drawDarknessMask(ctx, state, W, H) {
    const baseDark = state.level === 2 ? 0.965 : 0.915;
    lctx.save();
    lctx.globalCompositeOperation = 'source-over';
    lctx.clearRect(0, 0, W, H);
    lctx.fillStyle = `rgba(2, 5, 10, ${baseDark})`;
    lctx.fillRect(0, 0, W, H);

    lctx.globalCompositeOperation = 'destination-out';

    const carP = project(state.car.x, PLAYER_Z, state, W);
    const originY = carP.y - 4;

    // Immediate ambient halo around the vehicle so the player always reads their lane edge.
    const haloR = state.headlightsOn ? 88 : 54;
    const halo = lctx.createRadialGradient(carP.x, carP.y - 12, 10, carP.x, carP.y - 12, haloR);
    halo.addColorStop(0, 'rgba(0,0,0,0.92)');
    halo.addColorStop(0.55, 'rgba(0,0,0,0.45)');
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    lctx.fillStyle = halo;
    lctx.beginPath();
    lctx.arc(carP.x, carP.y - 12, haloR, 0, Math.PI * 2);
    lctx.fill();

    // Dual close-range headlight cones.
    const beamZ = getBeamRange(state);
    if (beamZ > 0) {
      const tipXWorld = Math.max(-1.05, Math.min(1.05, state.car.x + (state.car.aim || 0) * 0.42));
      const tipP = project(tipXWorld, PLAYER_Z + beamZ, state, W);
      const isHigh = state.highBeam && state.beamCharge > 0;
      const spreadTip = tipP.halfW * (isHigh ? 0.88 : 0.72);
      const lampOffsets = [-18, 18];

      for (const ox of lampOffsets) {
        const lx = carP.x + ox;
        const grad = lctx.createLinearGradient(lx, originY, tipP.x + ox * 1.1, tipP.y);
        grad.addColorStop(0, 'rgba(0,0,0,1)');
        grad.addColorStop(0.58, isHigh ? 'rgba(0,0,0,0.96)' : 'rgba(0,0,0,0.88)');
        grad.addColorStop(0.86, isHigh ? 'rgba(0,0,0,0.48)' : 'rgba(0,0,0,0.34)');
        grad.addColorStop(1, 'rgba(0,0,0,0)');

        lctx.fillStyle = grad;
        lctx.beginPath();
        lctx.moveTo(lx - 8, originY);
        lctx.lineTo(tipP.x - spreadTip * 0.72 + ox * 1.1, tipP.y);
        lctx.lineTo(tipP.x + spreadTip * 0.72 + ox * 1.1, tipP.y);
        lctx.lineTo(lx + 8, originY);
        lctx.closePath();
        lctx.fill();
      }

      // Feathered elliptical road pool right inside the cutoff distance.
      const poolY = (originY + tipP.y) * 0.56;
      const poolRx = Math.max(90, spreadTip * 0.92);
      const poolRy = Math.max(58, (originY - tipP.y) * 0.62);
      lctx.save();
      lctx.translate(tipP.x * 0.65 + carP.x * 0.35, poolY);
      lctx.scale(1, poolRy / poolRx);
      const pool = lctx.createRadialGradient(0, 0, 8, 0, 0, poolRx);
      pool.addColorStop(0, isHigh ? 'rgba(0,0,0,0.98)' : 'rgba(0,0,0,0.90)');
      pool.addColorStop(0.65, 'rgba(0,0,0,0.52)');
      pool.addColorStop(1, 'rgba(0,0,0,0)');
      lctx.fillStyle = pool;
      lctx.beginPath();
      lctx.arc(0, 0, poolRx, 0, Math.PI * 2);
      lctx.fill();
      lctx.restore();
    }

    // Subtle overhead sodium fixture leaks so the tunnel path stays faintly legible.
    const ribCount = 8;
    const spacing = 1 / ribCount;
    const phase = ((state.distance * 0.0115) % spacing);
    for (let i = 0; i < ribCount; i++) {
      const z = i * spacing + (spacing - phase);
      if (z <= 0.1 || z > 0.95) continue;
      const p = project(0, z, state, W);
      const n = p.scale;
      const lampY = Math.max(8, p.y - (40 + n * 335));
      const r = 14 + n * 42;
      const lg = lctx.createRadialGradient(p.cx, lampY, 1, p.cx, lampY, r);
      lg.addColorStop(0, 'rgba(0,0,0,0.58)');
      lg.addColorStop(1, 'rgba(0,0,0,0)');
      lctx.fillStyle = lg;
      lctx.beginPath();
      lctx.arc(p.cx, lampY, r, 0, Math.PI * 2);
      lctx.fill();
    }

    lctx.restore();
    ctx.drawImage(lightCanvas, 0, 0, W, H);
  }

  function drawBeamGlow(ctx, state, W) {
    const beamZ = getBeamRange(state);
    if (beamZ <= 0) return;
    const isHigh = state.highBeam && state.beamCharge > 0;
    const carP = project(state.car.x, PLAYER_Z, state, W);
    const tipXWorld = Math.max(-1.05, Math.min(1.05, state.car.x + (state.car.aim || 0) * 0.42));
    const tipP = project(tipXWorld, PLAYER_Z + beamZ, state, W);
    const spreadTip = tipP.halfW * (isHigh ? 0.86 : 0.68);
    const originY = carP.y - 4;

    ctx.save();
    ctx.globalCompositeOperation = 'screen';

    for (const ox of [-18, 18]) {
      const lx = carP.x + ox;
      const g = ctx.createLinearGradient(lx, originY, tipP.x + ox, tipP.y);
      if (isHigh) {
        g.addColorStop(0, 'rgba(215, 246, 255, 0.34)');
        g.addColorStop(0.5, 'rgba(155, 224, 245, 0.14)');
        g.addColorStop(1, 'rgba(140, 210, 240, 0)');
      } else {
        g.addColorStop(0, 'rgba(255, 226, 172, 0.28)');
        g.addColorStop(0.55, 'rgba(255, 210, 140, 0.11)');
        g.addColorStop(1, 'rgba(255, 200, 120, 0)');
      }
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(lx - 5, originY);
      ctx.lineTo(tipP.x - spreadTip * 0.66 + ox, tipP.y);
      ctx.lineTo(tipP.x + spreadTip * 0.66 + ox, tipP.y);
      ctx.lineTo(lx + 5, originY);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }

  function draw(ctx, state, W, H) {
    drawBaseGeometry(ctx, state, W, H);
    drawDarknessMask(ctx, state, W, H);
    drawBeamGlow(ctx, state, W);
  }

  window.TVRenderer = {
    HORIZON_Y,
    BOTTOM_Y,
    PLAYER_Z,
    depthFactor,
    roadHalfWidth,
    curveShiftAt,
    wallBoundsAt,
    project,
    getBeamRange,
    getBeamVisibility,
    draw
  };
})();
