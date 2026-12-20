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

      // Shifting inner blast walls (Level 2 dynamic geometry).
      if (state.level === 2 && window.TVLevels) {
        const b0 = window.TVLevels.getSafeBounds(state.distance + z0 * 150, 2);
        const b1 = window.TVLevels.getSafeBounds(state.distance + z1 * 150, 2);
        if (b0.active || b1.active) {
          const wallColor = band ? '#c89535' : '#2b2822';
          const edgeColor = band ? '#ffe09b' : '#b88833';
          // Left encroaching barrier.
          if (b0.left > -0.99 || b1.left > -0.99) {
            ctx.fillStyle = wallColor;
            ctx.beginPath();
            ctx.moveTo(p1.cx - p1.halfW, p1.y);
            ctx.lineTo(p1.cx + b1.left * p1.halfW, p1.y);
            ctx.lineTo(p0.cx + b0.left * p0.halfW, p0.y + 1);
            ctx.lineTo(p0.cx - p0.halfW, p0.y + 1);
            ctx.closePath();
            ctx.fill();
            // Raised wall top face.
            const wh0 = 26 * p0.scale;
            const wh1 = 26 * p1.scale;
            ctx.fillStyle = edgeColor;
            ctx.beginPath();
            ctx.moveTo(p1.cx + b1.left * p1.halfW - 4 * p1.scale, p1.y - wh1);
            ctx.lineTo(p1.cx + b1.left * p1.halfW, p1.y);
            ctx.lineTo(p0.cx + b0.left * p0.halfW, p0.y + 1);
            ctx.lineTo(p0.cx + b0.left * p0.halfW - 4 * p0.scale, p0.y - wh0);
            ctx.closePath();
            ctx.fill();
          }
          // Right encroaching barrier.
          if (b0.right < 0.99 || b1.right < 0.99) {
            ctx.fillStyle = wallColor;
            ctx.beginPath();
            ctx.moveTo(p1.cx + b1.right * p1.halfW, p1.y);
            ctx.lineTo(p1.cx + p1.halfW, p1.y);
            ctx.lineTo(p0.cx + p0.halfW, p0.y + 1);
            ctx.lineTo(p0.cx + b0.right * p0.halfW, p0.y + 1);
            ctx.closePath();
            ctx.fill();
            const wh0 = 26 * p0.scale;
            const wh1 = 26 * p1.scale;
            ctx.fillStyle = edgeColor;
            ctx.beginPath();
            ctx.moveTo(p1.cx + b1.right * p1.halfW, p1.y);
            ctx.lineTo(p1.cx + b1.right * p1.halfW + 4 * p1.scale, p1.y - wh1);
            ctx.lineTo(p0.cx + b0.right * p0.halfW + 4 * p0.scale, p0.y - wh0);
            ctx.lineTo(p0.cx + b0.right * p0.halfW, p0.y + 1);
            ctx.closePath();
            ctx.fill();
          }
        }
      }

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

  function drawHazardSprite(ctx, h, state, W) {
    const z = (h.dist - state.distance) / 150;
    if (z <= 0.008 || z > 1.02) return;
    const p = project(h.x, z, state, W);
    const s = p.scale;
    const vis = getBeamVisibility(h.x, z, state);

    ctx.save();
    ctx.translate(p.x, p.y);

    // Subtle ground contact shadow.
    if (h.type !== 'oil') {
      ctx.fillStyle = 'rgba(0,0,0,0.48)';
      ctx.beginPath();
      ctx.ellipse(0, 2 * s, (h.type === 'barrier' || h.type === 'movingBarrier' ? 54 : 28) * s, 9 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    if (h.type === 'barrier' || h.type === 'movingBarrier') {
      const w = 104 * s;
      const bh = 38 * s;
      const isMoving = h.type === 'movingBarrier';

      // Concrete base feet.
      ctx.fillStyle = '#2b3238';
      ctx.fillRect(-w * 0.44, -bh * 0.25, w * 0.16, bh * 0.3);
      ctx.fillRect(w * 0.28, -bh * 0.25, w * 0.16, bh * 0.3);

      // Main slab.
      ctx.fillStyle = isMoving ? '#3b3424' : '#3a4046';
      ctx.fillRect(-w / 2, -bh, w, bh * 0.85);
      ctx.fillStyle = isMoving ? '#d9a43d' : '#b83f35';
      ctx.fillRect(-w / 2, -bh * 0.92, w, bh * 0.56);

      // Diagonal chevron stripes.
      ctx.save();
      ctx.beginPath();
      ctx.rect(-w / 2, -bh * 0.92, w, bh * 0.56);
      ctx.clip();
      ctx.fillStyle = isMoving ? '#181a1c' : '#f2dfc0';
      const step = Math.max(6, 18 * s);
      for (let x = -w; x < w; x += step) {
        ctx.beginPath();
        ctx.moveTo(x, -bh);
        ctx.lineTo(x + step * 0.45, -bh);
        ctx.lineTo(x + step * 0.1, -bh * 0.2);
        ctx.lineTo(x - step * 0.35, -bh * 0.2);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // Top rail & outline.
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = Math.max(0.8, 1.4 * s);
      ctx.strokeRect(-w / 2, -bh, w, bh * 0.85);

      // End reflector beacons (glow sharply when lit).
      const pulse = 0.65 + 0.35 * Math.sin(state.elapsed * (isMoving ? 14 : 6));
      for (const side of [-1, 1]) {
        const bx = side * (w * 0.42);
        const by = -bh * 1.06;
        ctx.fillStyle = isMoving ? `rgba(255, 198, 70, ${0.4 + vis * 0.6 * pulse})` : `rgba(255, 92, 76, ${0.35 + vis * 0.65 * pulse})`;
        ctx.beginPath();
        ctx.arc(bx, by, Math.max(2, 6 * s), 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (h.type === 'tire') {
      const rx = 24 * s;
      const ry = 13 * s;
      for (let row = 0; row < 2; row++) {
        const ty = -ry * (0.65 + row * 1.15);
        ctx.fillStyle = '#121619';
        ctx.beginPath();
        ctx.ellipse(0, ty, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#5a646b';
        ctx.lineWidth = Math.max(1.2, 4 * s);
        ctx.stroke();
        ctx.fillStyle = '#252c31';
        ctx.beginPath();
        ctx.ellipse(0, ty, rx * 0.42, ry * 0.42, 0, 0, Math.PI * 2);
        ctx.fill();
        // Reflective scuff band.
        ctx.strokeStyle = `rgba(220, 228, 232, ${0.15 + vis * 0.45})`;
        ctx.lineWidth = Math.max(0.8, 2 * s);
        ctx.beginPath();
        ctx.arc(0, ty, rx * 0.66, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();
      }
    } else if (h.type === 'crate') {
      const sz = 44 * s;
      const x0 = -sz / 2;
      const y0 = -sz * 0.94;
      ctx.fillStyle = '#8b633d';
      ctx.fillRect(x0, y0, sz, sz * 0.94);
      ctx.fillStyle = '#6e4d2e';
      ctx.fillRect(x0, y0, sz, sz * 0.22);
      ctx.strokeStyle = '#c69e70';
      ctx.lineWidth = Math.max(1, 2.2 * s);
      ctx.strokeRect(x0, y0, sz, sz * 0.94);
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x0 + sz, y0 + sz * 0.94);
      ctx.moveTo(x0 + sz, y0);
      ctx.lineTo(x0, y0 + sz * 0.94);
      ctx.stroke();
      // Amber hazard tape band.
      ctx.fillStyle = '#e5b85c';
      ctx.fillRect(x0 + sz * 0.1, y0 + sz * 0.38, sz * 0.8, sz * 0.16);
    } else if (h.type === 'cones') {
      for (const ox of [-16, 16]) {
        ctx.save();
        ctx.translate(ox * s, 0);
        const cw = 20 * s;
        const ch = 36 * s;
        ctx.fillStyle = '#24292e';
        ctx.fillRect(-cw * 0.62, -ch * 0.12, cw * 1.24, ch * 0.16);
        ctx.fillStyle = '#e2622f';
        ctx.beginPath();
        ctx.moveTo(0, -ch);
        ctx.lineTo(cw * 0.48, -ch * 0.08);
        ctx.lineTo(-cw * 0.48, -ch * 0.08);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#f2f4f5';
        ctx.beginPath();
        ctx.moveTo(-cw * 0.18, -ch * 0.62);
        ctx.lineTo(cw * 0.18, -ch * 0.62);
        ctx.lineTo(cw * 0.28, -ch * 0.42);
        ctx.lineTo(-cw * 0.28, -ch * 0.42);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    } else if (h.type === 'oil') {
      const rx = 56 * s;
      const ry = 18 * s;
      const og = ctx.createRadialGradient(-rx * 0.2, -ry * 0.1, 2 * s, 0, 0, rx);
      og.addColorStop(0, '#0a0e12');
      og.addColorStop(0.55, '#192a34');
      og.addColorStop(0.82, '#2d2336');
      og.addColorStop(1, 'rgba(10,14,18,0)');
      ctx.fillStyle = og;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0.08, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(120, 210, 225, ${0.15 + vis * 0.45})`;
      ctx.lineWidth = Math.max(1, 2 * s);
      ctx.beginPath();
      ctx.ellipse(-rx * 0.15, -ry * 0.15, rx * 0.55, ry * 0.45, -0.1, 0.2, 2.2);
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawMarkerSprite(ctx, m, state, W) {
    if (m.collected) return;
    const z = (m.dist - state.distance) / 150;
    if (z <= 0.01 || z > 1.0) return;
    const p = project(m.x, z, state, W);
    const s = p.scale;
    const bob = Math.sin(state.elapsed * 5 + m.dist) * 8 * s;
    const vis = getBeamVisibility(m.x, z, state);

    ctx.save();
    ctx.translate(p.x, p.y - 24 * s + bob);

    // Outer pulsing ring.
    const ringR = (18 + Math.sin(state.elapsed * 6) * 2.5) * s;
    ctx.strokeStyle = `rgba(255, 222, 148, ${0.42 + vis * 0.58})`;
    ctx.lineWidth = Math.max(1.2, 2.4 * s);
    ctx.beginPath();
    ctx.arc(0, 0, ringR, 0, Math.PI * 2);
    ctx.stroke();

    // Inner diamond core.
    const dr = 11 * s;
    ctx.fillStyle = '#f5ca73';
    ctx.beginPath();
    ctx.moveTo(0, -dr);
    ctx.lineTo(dr * 0.8, 0);
    ctx.lineTo(0, dr);
    ctx.lineTo(-dr * 0.8, 0);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#fff5da';
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(1.5, 3.8 * s), 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawEntities(ctx, state, W) {
    const items = [];
    for (const h of state.hazards || []) {
      if (h.dist > state.distance - 2 && h.dist < state.distance + 152) {
        items.push({ kind: 'h', dist: h.dist, ref: h });
      }
    }
    for (const m of state.markers || []) {
      if (!m.collected && m.dist > state.distance - 2 && m.dist < state.distance + 152) {
        items.push({ kind: 'm', dist: m.dist, ref: m });
      }
    }
    // Painter's algorithm: farthest first.
    items.sort((a, b) => b.dist - a.dist);
    for (const it of items) {
      if (it.kind === 'h') drawHazardSprite(ctx, it.ref, state, W);
      else drawMarkerSprite(ctx, it.ref, state, W);
    }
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

  function drawExitPortal(ctx, state, W, H, onLightMask) {
    const cfg = window.TVLevels ? window.TVLevels.getConfig(state.level) : { exitDist: 1000 };
    const rem = cfg.exitDist - state.distance;
    if (rem > 280 || rem < -20) return;

    const z = Math.max(0.02, Math.min(1.0, rem / 155));
    const p = project(0, z, state, W);
    const s = p.scale;
    const intensity = Math.max(0, Math.min(1, 1 - rem / 280));
    const archW = p.halfW * 0.96;
    const archH = Math.max(32, s * 255);

    if (onLightMask) {
      const r = Math.max(40, archW * (1.2 + intensity * 1.1));
      const lg = lctx.createRadialGradient(p.cx, p.y - archH * 0.42, 4, p.cx, p.y - archH * 0.42, r);
      lg.addColorStop(0, `rgba(0,0,0,${Math.min(1, 0.4 + intensity * 0.8)})`);
      lg.addColorStop(0.55, `rgba(0,0,0,${intensity * 0.48})`);
      lg.addColorStop(1, 'rgba(0,0,0,0)');
      lctx.fillStyle = lg;
      lctx.beginPath();
      lctx.arc(p.cx, p.y - archH * 0.42, r, 0, Math.PI * 2);
      lctx.fill();
      return;
    }

    ctx.save();
    // Bright sunlit arch opening.
    const grad = ctx.createRadialGradient(p.cx, p.y - archH * 0.35, 2, p.cx, p.y - archH * 0.35, archW * 1.25);
    grad.addColorStop(0, `rgba(255, 250, 232, ${0.42 + intensity * 0.58})`);
    grad.addColorStop(0.55, `rgba(246, 212, 146, ${0.28 + intensity * 0.5})`);
    grad.addColorStop(1, 'rgba(246, 212, 146, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(p.cx - archW, p.y);
    ctx.lineTo(p.cx - archW, p.y - archH * 0.72);
    ctx.quadraticCurveTo(p.cx, p.y - archH * 1.28, p.cx + archW, p.y - archH * 0.72);
    ctx.lineTo(p.cx + archW, p.y);
    ctx.closePath();
    ctx.fill();

    // Overhead EXIT gantry sign.
    if (s > 0.1) {
      const signW = Math.max(46, s * 116);
      const signH = Math.max(14, s * 28);
      const signY = Math.max(14, p.y - archH * 0.94 - signH);
      ctx.fillStyle = '#18543d';
      ctx.strokeStyle = '#9be8c1';
      ctx.lineWidth = Math.max(1, 2 * s);
      ctx.fillRect(p.cx - signW / 2, signY, signW, signH);
      ctx.strokeRect(p.cx - signW / 2, signY, signW, signH);
      ctx.fillStyle = '#ecfff5';
      ctx.font = `700 ${Math.max(8, Math.round(14 * s))}px Inter, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('EXIT', p.cx, signY + signH / 2 + 0.5);
    }

    // Checkered finish strip across the asphalt at the portal base.
    const cells = 12;
    const cw = (archW * 2) / cells;
    const ch = Math.max(3, s * 14);
    for (let i = 0; i < cells; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.88)' : 'rgba(20,24,28,0.85)';
      ctx.fillRect(p.cx - archW + i * cw, p.y - ch / 2, cw + 0.5, ch);
    }

    // Full-screen daylight burst right at the exit threshold.
    if (rem < 26) {
      const burst = Math.max(0, 1 - rem / 26) * 0.65;
      ctx.fillStyle = `rgba(255, 248, 226, ${burst})`;
      ctx.fillRect(0, 0, W, H);
    }
    ctx.restore();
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

    // Carve exit daylight glow through darkness mask.
    drawExitPortal(ctx, state, W, H, true);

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

  function drawChaseCar(ctx, state, W) {
    if (state.invuln > 0 && Math.floor(state.elapsed * 16) % 2 === 0) return;
    const p = project(state.car.x, PLAYER_Z, state, W);
    const braking = Boolean(state.keys.s || state.keys.arrowdown || state.touch.brake);

    ctx.save();
    ctx.translate(p.x, p.y + 8);
    ctx.rotate((state.car.tilt || 0) * 0.065);

    // Undercar shadow & warm road reflection.
    ctx.fillStyle = 'rgba(0,0,0,0.72)';
    ctx.beginPath();
    ctx.ellipse(0, 26, 40, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    // Tires.
    ctx.fillStyle = '#0a0e11';
    ctx.fillRect(-35, 8, 9, 20);
    ctx.fillRect(26, 8, 9, 20);
    ctx.fillRect(-33, -18, 7, 14);
    ctx.fillRect(26, -18, 7, 14);

    // Sculpted coupe silhouette.
    const body = ctx.createLinearGradient(-34, 0, 34, 0);
    body.addColorStop(0, '#1e252b');
    body.addColorStop(0.28, '#4e5962');
    body.addColorStop(0.5, '#7c878f');
    body.addColorStop(0.72, '#47525a');
    body.addColorStop(1, '#1c2329');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(-26, -24);
    ctx.quadraticCurveTo(0, -30, 26, -24);
    ctx.lineTo(34, 4);
    ctx.lineTo(32, 22);
    ctx.quadraticCurveTo(0, 26, -32, 22);
    ctx.lineTo(-34, 4);
    ctx.closePath();
    ctx.fill();

    // Roofline & rear window.
    ctx.fillStyle = '#0f161c';
    ctx.beginPath();
    ctx.moveTo(-20, -21);
    ctx.quadraticCurveTo(0, -25, 20, -21);
    ctx.lineTo(24, -4);
    ctx.lineTo(-24, -4);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(220,235,244,0.22)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-16, -18);
    ctx.lineTo(16, -18);
    ctx.stroke();

    // Rear deck spoiler lip.
    ctx.fillStyle = '#182027';
    ctx.fillRect(-31, -2, 62, 4);

    // Taillight bar (brightens sharply on braking).
    const brakeGlow = braking ? 1 : 0.72;
    ctx.save();
    ctx.shadowColor = '#f24b3d';
    ctx.shadowBlur = braking ? 24 : 13;
    ctx.fillStyle = braking ? '#ff5547' : '#d63e32';
    ctx.fillRect(-28, 7, 17, 4.5);
    ctx.fillRect(11, 7, 17, 4.5);
    ctx.fillStyle = `rgba(255, 195, 185, ${brakeGlow})`;
    ctx.fillRect(-26, 8.2, 13, 2);
    ctx.fillRect(13, 8.2, 13, 2);
    ctx.restore();

    // License plate & twin exhausts.
    ctx.fillStyle = '#0c1116';
    ctx.fillRect(-24, 18, 48, 6);
    ctx.fillStyle = '#d4dde2';
    ctx.fillRect(-9, 13, 18, 4);
    ctx.fillStyle = '#8b979e';
    ctx.fillRect(-19, 19, 7, 3.5);
    ctx.fillRect(12, 19, 7, 3.5);

    ctx.restore();
  }

  function drawCockpit(ctx, state, W, H) {
    const tilt = state.car.tilt || 0;
    const kmh = Math.round(state.speed * 2.55);
    const isHigh = state.highBeam && state.beamCharge > 0;
    ctx.save();

    // Subtle A-pillars flanking the far screen edge.
    ctx.fillStyle = 'rgba(4, 7, 11, 0.94)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(34, 0);
    ctx.lineTo(84, 412);
    ctx.lineTo(0, 440);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(W, 0);
    ctx.lineTo(W - 34, 0);
    ctx.lineTo(W - 84, 412);
    ctx.lineTo(W, 440);
    ctx.closePath();
    ctx.fill();

    // Thin metallic pillar trim.
    ctx.strokeStyle = 'rgba(130, 150, 165, 0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(33, 0);
    ctx.lineTo(83, 412);
    ctx.moveTo(W - 33, 0);
    ctx.lineTo(W - 83, 412);
    ctx.stroke();

    // Compact rear-view mirror.
    ctx.fillStyle = '#090e13';
    ctx.beginPath();
    ctx.roundRect(W / 2 - 58, 10, 116, 22, 6);
    ctx.fill();
    ctx.fillStyle = '#25333d';
    ctx.beginPath();
    ctx.roundRect(W / 2 - 52, 13, 104, 15, 4);
    ctx.fill();
    ctx.fillStyle = state.level === 2 ? 'rgba(242, 196, 116, 0.25)' : 'rgba(160, 190, 210, 0.22)';
    ctx.beginPath();
    ctx.arc(W / 2 + tilt * 12, 20, 4, 0, Math.PI * 2);
    ctx.fill();

    // Low sleek dashboard cowl (stays below y=408 so bumper line is never hidden).
    const dash = ctx.createLinearGradient(0, 404, 0, H);
    dash.addColorStop(0, '#222b32');
    dash.addColorStop(0.24, '#11181e');
    dash.addColorStop(1, '#05080c');
    ctx.fillStyle = dash;
    ctx.beginPath();
    ctx.moveTo(0, 434);
    ctx.quadraticCurveTo(W / 2, 396, W, 434);
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(180, 198, 210, 0.24)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, 434);
    ctx.quadraticCurveTo(W / 2, 396, W, 434);
    ctx.stroke();

    // Left instrument cluster: Speed + RPM arc.
    ctx.fillStyle = '#070c10';
    ctx.beginPath();
    ctx.roundRect(76, 428, 178, 58, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(190, 206, 216, 0.24)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = '#8fa0aa';
    ctx.font = '600 8px Inter, sans-serif';
    ctx.fillText('SPEED', 92, 443);
    ctx.fillStyle = '#f2c474';
    ctx.font = '700 22px Inter, sans-serif';
    ctx.fillText(String(kmh).padStart(3, '0'), 92, 469);
    ctx.fillStyle = '#8fa0aa';
    ctx.font = '600 8px Inter, sans-serif';
    ctx.fillText('KM/H', 142, 469);

    ctx.strokeStyle = 'rgba(160, 180, 192, 0.2)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(214, 463, 20, Math.PI, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = kmh > 125 ? '#eb5f52' : '#f2c474';
    ctx.beginPath();
    ctx.arc(214, 463, 20, Math.PI, Math.PI + Math.PI * Math.min(1, kmh / 155));
    ctx.stroke();

    // Right console: Live Beam Charge & Mode LED bar.
    ctx.fillStyle = '#070c10';
    ctx.beginPath();
    ctx.roundRect(W - 254, 428, 178, 58, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(190, 206, 216, 0.24)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = '#8fa0aa';
    ctx.font = '600 8px Inter, sans-serif';
    ctx.fillText('HEADLAMP ARRAY', W - 238, 443);
    ctx.fillStyle = isHigh ? '#7fd4e6' : (state.headlightsOn ? '#f2c474' : '#eb5f52');
    ctx.font = '700 11px Inter, sans-serif';
    ctx.fillText(isHigh ? 'HIGH BEAM PULSE' : (state.headlightsOn ? 'LOW BEAM ACTIVE' : 'LIGHTS OFF'), W - 238, 460);

    // Charge bar.
    ctx.fillStyle = '#151e26';
    ctx.fillRect(W - 238, 468, 146, 7);
    ctx.fillStyle = state.beamCharge < 22 ? '#eb5f52' : (isHigh ? '#7fd4e6' : '#f2c474');
    ctx.fillRect(W - 238, 468, 146 * (state.beamCharge / 100), 7);

    // Center steering wheel coupled to live steering input.
    ctx.save();
    ctx.translate(W / 2, 486);
    ctx.rotate(tilt * 0.24);
    ctx.strokeStyle = '#06090c';
    ctx.lineWidth = 16;
    ctx.beginPath();
    ctx.arc(0, 0, 62, Math.PI * 1.07, Math.PI * 1.93);
    ctx.stroke();
    ctx.strokeStyle = '#4e5b65';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 62, Math.PI * 1.07, Math.PI * 1.93);
    ctx.stroke();
    // Amber center-top racing stripe on the wheel!
    ctx.strokeStyle = '#f2c474';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, 62, Math.PI * 1.47, Math.PI * 1.53);
    ctx.stroke();
    // Spokes.
    ctx.strokeStyle = '#151d24';
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-52, -30);
    ctx.lineTo(-10, -2);
    ctx.lineTo(10, -2);
    ctx.lineTo(52, -30);
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -40);
    ctx.stroke();
    ctx.fillStyle = '#202931';
    ctx.beginPath();
    ctx.arc(0, 0, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f2c474';
    ctx.font = '700 7px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('0564', 0, 2.5);
    ctx.restore();

    ctx.restore();
  }

  function drawAtmosphereFX(ctx, state, W, H) {
    // Illuminated dust motes drifting through the headlight beams.
    const beamZ = getBeamRange(state);
    if (beamZ > 0) {
      const carP = project(state.car.x, PLAYER_Z, state, W);
      const isHigh = state.highBeam && state.beamCharge > 0;
      ctx.save();
      ctx.fillStyle = isHigh ? 'rgba(220, 248, 255, 0.55)' : 'rgba(255, 234, 190, 0.45)';
      const count = isHigh ? 24 : 14;
      for (let i = 0; i < count; i++) {
        const tz = ((i * 0.137 + state.elapsed * (0.45 + (i % 4) * 0.12)) % 1) * beamZ;
        const spread = ((Math.sin(i * 19.3) * 0.5)) * (0.35 + tz * 1.15);
        const dp = project(state.car.x + spread + (state.car.aim || 0) * 0.3 * tz, PLAYER_Z + tz, state, W);
        if (Math.abs(dp.x - carP.x) > 250) continue;
        const r = Math.max(0.8, (1.1 + (i % 3) * 0.5) * dp.scale);
        ctx.globalAlpha = (1 - tz / beamZ) * 0.45;
        ctx.beginPath();
        ctx.arc(dp.x, dp.y - (8 + (i * 13) % 52) * dp.scale, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Peripheral velocity streaks when driving fast.
    if (state.speed > 26) {
      ctx.save();
      const alpha = Math.min(0.28, (state.speed - 26) / 110);
      ctx.strokeStyle = `rgba(210, 228, 238, ${alpha})`;
      ctx.lineWidth = 1.2;
      for (let i = 0; i < 16; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const y = ((i * 41 + state.roadOffset * 14) % (H - 70)) + 20;
        const x = side < 0 ? 12 + ((i * 17) % 68) : W - 12 - ((i * 17) % 68);
        const len = 16 + state.speed * 0.55;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + side * 6, y + len);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Active impact sparks & marker burst particles.
    for (const p of state.particles || []) {
      const a = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.5 + a * 0.6), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Floating score / near-miss callouts.
    for (const c of state.callouts || []) {
      const a = Math.max(0, c.life / c.maxLife);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.font = '700 13px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#070b0f';
      ctx.fillText(c.text, c.x + 1, c.y + 1);
      ctx.fillStyle = c.color;
      ctx.fillText(c.text, c.x, c.y);
      ctx.restore();
    }

    // Compact diegetic HUD readout inside top-left of viewport.
    ctx.save();
    ctx.fillStyle = 'rgba(232, 238, 242, 0.78)';
    ctx.font = '600 10px Inter, sans-serif';
    ctx.fillText(state.level === 1 ? 'SECTOR 01  ·  CALIBRATION' : 'SECTOR 02  ·  DEEP SHIFT', 18, 24);
    ctx.fillStyle = state.highBeam ? '#7fd4e6' : (state.headlightsOn ? '#f2c474' : '#eb5f52');
    ctx.fillText(state.highBeam ? 'HIGH BEAM  ·  BOOST ACTIVE' : (state.headlightsOn ? 'LOW BEAM  ·  CLOSE RANGE' : 'BEAM OFF  ·  STEALTH RECHARGE'), 18, 40);

    // Level 1 opening onboarding tip.
    if (state.level === 1 && state.mode === 'playing' && state.distance < 120) {
      const a = Math.min(1, (120 - state.distance) / 40);
      ctx.globalAlpha = a * 0.92;
      ctx.fillStyle = 'rgba(12, 18, 24, 0.78)';
      ctx.strokeStyle = 'rgba(242, 196, 116, 0.5)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(W / 2 - 175, 58, 350, 26, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffe2a8';
      ctx.textAlign = 'center';
      ctx.font = '600 10px Inter, sans-serif';
      ctx.fillText('A / D STEER   ·   HOLD SPACE FOR HIGH BEAM   ·   REACH 1000M EXIT', W / 2, 75);
    }

    // Level 2 shifting-wall warning indicator.
    if (state.level === 2 && state.mode === 'playing') {
      const ahead = window.TVLevels ? window.TVLevels.getSafeBounds(state.distance + 60, 2) : { active: false };
      if (ahead.active && (ahead.right - ahead.left) < 1.38) {
        const pulse = 0.65 + 0.35 * Math.sin(state.elapsed * 12);
        ctx.globalAlpha = pulse;
        ctx.fillStyle = 'rgba(255, 198, 92, 0.95)';
        ctx.textAlign = 'center';
        ctx.font = '700 10.5px Inter, sans-serif';
        ctx.fillText('⚠ SHIFTING TUNNEL WALLS AHEAD', W / 2, 68);
      }
    }
    ctx.restore();

    // Screen impact / oil slick edge flash.
    if (state.flash > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(0.45, state.flash);
      const fg = ctx.createRadialGradient(W / 2, H / 2, 120, W / 2, H / 2, 460);
      fg.addColorStop(0, 'rgba(0,0,0,0)');
      fg.addColorStop(1, state.flashColor || '#eb5f52');
      ctx.fillStyle = fg;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
  }

  function draw(ctx, state, W, H) {
    ctx.save();
    if (state.shake > 0) {
      const mag = state.shake * 16;
      ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
    }
    drawBaseGeometry(ctx, state, W, H);
    drawExitPortal(ctx, state, W, H, false);
    drawEntities(ctx, state, W);
    drawDarknessMask(ctx, state, W, H);
    drawBeamGlow(ctx, state, W);
    if (state.cameraMode === 'chase') drawChaseCar(ctx, state, W);
    else drawCockpit(ctx, state, W, H);
    drawAtmosphereFX(ctx, state, W, H);
    ctx.restore();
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
