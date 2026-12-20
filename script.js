/* G0564: Tunnel Visibility — Core Engine & State Machine */
(function () {
  'use strict';

  const W = 800;
  const H = 500;
  const FIXED_DT_MAX = 0.05;

  const $ = (id) => document.getElementById(id);
  const canvas = $('game');
  const ctx = canvas.getContext('2d');

  // HiDPI crisp canvas backing store while keeping logical 800x500 coordinates.
  let dpr = 1;
  function resizeCanvas() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resizeCanvas();
  window.addEventListener('resize', resizeCanvas);

  const state = {
    mode: 'menu', // 'menu' | 'playing' | 'paused' | 'stageClear' | 'won' | 'lost'
    level: 1,
    elapsed: 0,
    distance: 0,
    score: 0,
    bestScore: loadBestScore(),
    combo: 1,
    maxCombo: 1,
    comboTimer: 0,
    nearMisses: 0,
    timer: 0,
    speed: 0,
    roadOffset: 0,
    cameraMode: 'cockpit',
    headlightsOn: true,
    highBeam: false,
    beamCharge: 100,
    beamLock: false,
    integrity: 3,
    maxIntegrity: 3,
    invuln: 0,
    oilTimer: 0,
    shake: 0,
    flash: 0,
    flashColor: '#ff5244',
    car: { x: 0, vx: 0, tilt: 0, aim: 0 },
    hazards: [],
    markers: [],
    particles: [],
    callouts: [],
    keys: {},
    touch: { left: false, right: false, gas: false, brake: false, beam: false }
  };

  let rafId = 0;
  let lastTime = 0;

  function setStatus(text, tone) {
    const el = $('status');
    if (!el) return;
    el.textContent = text;
    el.classList.remove('alert', 'good');
    if (tone) el.classList.add(tone);
  }

  function setLiveIndicator() {
    const dot = $('liveDot');
    const label = $('liveLabel');
    if (!dot || !label) return;
    dot.classList.remove('running', 'paused', 'danger');
    if (state.mode === 'playing') {
      if (state.level === 2 && state.timer > 0 && state.timer <= 10) {
        dot.classList.add('danger');
        label.textContent = 'CRITICAL TIME';
      } else {
        dot.classList.add('running');
        label.textContent = 'LIVE SESSION';
      }
    } else if (state.mode === 'paused') {
      dot.classList.add('paused');
      label.textContent = 'PAUSED';
    } else {
      label.textContent = 'STANDBY';
    }
  }

  function updateHeadlights(dt, steerInput) {
    // Headlights smoothly swivel into turns so players can scan ahead into corners.
    const targetAim = steerInput * 0.85;
    state.car.aim += (targetAim - state.car.aim) * Math.min(1, dt * 8.5);

    const wantsHigh = Boolean(
      state.keys[' '] || state.keys.shift || state.touch.beam || state.highBeamLatched
    );

    if (wantsHigh && !state.beamLock && state.beamCharge > 0) {
      if (!state.highBeam && window.TVAudio) window.TVAudio.playRelay(true);
      state.highBeam = true;
      const drainRate = state.level === 2 ? 32 : 24;
      state.beamCharge = Math.max(0, state.beamCharge - drainRate * dt);
      if (state.beamCharge <= 0.1) {
        state.beamCharge = 0;
        state.highBeam = false;
        state.beamLock = true;
        if (window.TVAudio) window.TVAudio.playRelay(false);
        setStatus('HIGH BEAM DEPLETED — RECHARGING CAPACITOR.', 'alert');
      }
    } else {
      if (state.highBeam && window.TVAudio) window.TVAudio.playRelay(false);
      state.highBeam = false;
      const rechargeRate = state.headlightsOn ? (state.level === 2 ? 15 : 20) : 34;
      state.beamCharge = Math.min(100, state.beamCharge + rechargeRate * dt);
      if (state.beamLock && state.beamCharge >= 20) {
        state.beamLock = false;
        setStatus('HIGH BEAM READY — HOLD SPACE TO PULSE.');
      }
    }
  }

  function updateDriving(dt) {
    const steerInput = (state.keys.d || state.keys.arrowright || state.touch.right ? 1 : 0) -
      (state.keys.a || state.keys.arrowleft || state.touch.left ? 1 : 0);
    const gas = Boolean(state.keys.w || state.keys.arrowup || state.touch.gas);
    const brake = Boolean(state.keys.s || state.keys.arrowdown || state.touch.brake);

    const cfg = window.TVLevels ? window.TVLevels.getConfig(state.level) : {
      cruiseSpeed: 30, minSpeed: 14, maxSpeed: 48
    };

    // Velocity target driven by throttle/brake inputs.
    let targetSpeed = cfg.cruiseSpeed;
    if (gas) targetSpeed = cfg.maxSpeed;
    else if (brake) targetSpeed = cfg.minSpeed;

    const accelRate = brake ? 4.2 : (gas ? 2.4 : 1.7);
    state.speed += (targetSpeed - state.speed) * Math.min(1, dt * accelRate);

    // Steering inertia (oil slick lowers grip and adds brief slide).
    if (state.oilTimer > 0) state.oilTimer = Math.max(0, state.oilTimer - dt);
    const grip = state.oilTimer > 0 ? 3.2 : 12.5;
    const maxLat = state.oilTimer > 0 ? 1.85 : 1.52;
    const speedFactor = 0.68 + Math.min(0.45, state.speed / 120);
    const targetVx = steerInput * maxLat * speedFactor + (state.oilTimer > 0 ? Math.sin(state.elapsed * 9) * 0.55 : 0);
    state.car.vx += (targetVx - state.car.vx) * Math.min(1, dt * grip);
    state.car.x += state.car.vx * dt;
    state.car.tilt += (steerInput * 0.9 - state.car.tilt) * Math.min(1, dt * 10);

    // Clamp to road shoulders (and shifting blast walls in Level 2).
    const bounds = window.TVLevels
      ? window.TVLevels.getSafeBounds(state.distance + 8, state.level)
      : { left: -1, right: 1, active: false };
    const margin = 0.14;
    const minX = Math.max(-0.88, bounds.left + margin);
    const maxX = Math.min(0.88, bounds.right - margin);
    if (state.car.x < minX) {
      state.car.x = minX;
      state.car.vx = Math.max(0, state.car.vx * -0.25);
      state.shake = Math.max(state.shake, 0.12);
    } else if (state.car.x > maxX) {
      state.car.x = maxX;
      state.car.vx = Math.min(0, state.car.vx * -0.25);
      state.shake = Math.max(state.shake, 0.12);
    }

    // Advance distance in meters.
    state.distance += state.speed * dt;
    state.roadOffset = (state.roadOffset + state.speed * dt) % 10000;

    return { steerInput, gas, brake };
  }

  function hazardHalfWidth(type) {
    if (type === 'barrier' || type === 'movingBarrier') return 0.22;
    if (type === 'oil') return 0.19;
    return 0.13;
  }

  function updateCollisions(dt) {
    if (state.invuln > 0) state.invuln = Math.max(0, state.invuln - dt);
    const carDist = state.distance + 9;
    const carHalfW = 0.095;

    for (const h of state.hazards) {
      // Update patrolling barriers strictly within their safe corridor.
      if (h.type === 'movingBarrier') {
        const b = window.TVLevels
          ? window.TVLevels.getSafeBounds(h.dist, state.level)
          : { left: -1, right: 1 };
        const minC = b.left + 0.26;
        const maxC = b.right - 0.26;
        const mid = (minC + maxC) * 0.5;
        const amp = Math.max(0.08, (maxC - minC) * 0.44);
        h.x = mid + Math.sin(state.elapsed * (h.speed || 1.7) + (h.phase || 0)) * amp;
      }

      if (h.hit) continue;
      const dz = h.dist - carDist;
      if (dz < -4 || dz > 5) continue;

      const dx = Math.abs(h.x - state.car.x);
      const hitThreshold = hazardHalfWidth(h.type) + carHalfW;

      if (dx < hitThreshold) {
        h.hit = true;
        if (h.type === 'oil') {
          state.oilTimer = 1.15;
          state.shake = Math.max(state.shake, 0.22);
          state.flash = 0.22;
          state.flashColor = '#46b5d1';
          if (window.TVAudio) window.TVAudio.playOil();
          setStatus('OIL SLICK — TRACTION REDUCED! COUNTER-STEER SMOOTHLY.', 'alert');
          continue;
        }

        if (state.invuln > 0) continue;
        state.integrity = Math.max(0, state.integrity - 1);
        state.invuln = 1.4;
        state.combo = 1;
        state.comboTimer = 0;
        state.speed *= 0.48;
        state.shake = 0.48;
        state.flash = 0.46;
        state.flashColor = '#eb5f52';
        if (typeof state.onImpact === 'function') state.onImpact(h.x, 0.08);
        if (window.TVAudio) window.TVAudio.playCrash();

        if (state.integrity <= 0) {
          if (typeof state.onFinish === 'function') {
            state.onFinish(false, 'Hull integrity lost after striking hidden tunnel hazards. Use low-speed caution and pulse High Beam (SPACE) earlier.');
          }
          return;
        }
        setStatus(`IMPACT! HULL INTEGRITY: ${state.integrity}/${state.maxIntegrity} — STEADY YOUR LINE.`, 'alert');
      }
    }
  }

  const BEST_KEY = 'g0564_tunnel_visibility_best';
  function loadBestScore() {
    try {
      const saved = parseInt(localStorage.getItem(BEST_KEY) || '0', 10);
      return Number.isFinite(saved) && saved > 0 ? saved : 0;
    } catch (_) {
      return 0;
    }
  }
  function saveBestScore(val) {
    if (val > state.bestScore) {
      state.bestScore = val;
      try {
        localStorage.setItem(BEST_KEY, String(val));
      } catch (_) {}
    }
  }

  function addScore(points) {
    state.score += Math.round(points);
    saveBestScore(state.score);
  }

  function bumpCombo(delta) {
    state.combo = Math.min(5, state.combo + delta);
    state.maxCombo = Math.max(state.maxCombo, state.combo);
    state.comboTimer = 4.6;
  }

  function pushCallout(text, x, y, color) {
    state.callouts.push({ text, x, y, color: color || '#ffe2a8', life: 0.9, maxLife: 0.9 });
  }

  function updateScoringAndMarkers(dt) {
    // Passive distance-based scoring scaled by speed and combo.
    addScore(state.speed * dt * (state.level === 2 ? 1.5 : 1.0));

    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) {
        state.combo = 1;
        state.comboTimer = 0;
      }
    }

    const carDist = state.distance + 9;
    const carHalfW = 0.095;

    // Collect signal markers.
    for (const m of state.markers) {
      if (m.collected) continue;
      const dz = m.dist - carDist;
      if (dz < -5 || dz > 6) continue;
      if (Math.abs(m.x - state.car.x) < 0.24) {
        m.collected = true;
        bumpCombo(1);
        const pts = 150 * state.combo;
        addScore(pts);
        state.beamCharge = Math.min(100, state.beamCharge + 14);
        if (window.TVAudio) window.TVAudio.playMarker(state.combo);
        if (typeof state.onMarker === 'function') state.onMarker(m.x, 0.08);
        pushCallout(`+${pts}  BEAM +14%`, W * 0.5 + (m.x - state.car.x) * 200, 290, '#ffe2a8');
        setStatus(`SIGNAL MARKER CAPTURED · +${pts} PTS (×${state.combo})`, 'good');
      }
    }

    // Near-miss bonus for closely dodging solid hazards.
    for (const h of state.hazards) {
      if (h.hit || h.nearMissed || h.type === 'oil') continue;
      if (h.dist < carDist - 1.5 && h.dist > carDist - 8) {
        const dx = Math.abs(h.x - state.car.x);
        const hitThreshold = hazardHalfWidth(h.type) + carHalfW;
        if (dx >= hitThreshold && dx < hitThreshold + 0.19) {
          h.nearMissed = true;
          state.nearMisses += 1;
          bumpCombo(1);
          const pts = 100 * state.combo;
          addScore(pts);
          if (window.TVAudio) window.TVAudio.playNearMiss();
          pushCallout(`NEAR MISS +${pts}`, W * 0.5 + (h.x < state.car.x ? -95 : 95), 255, '#7fd4e6');
        }
      }
    }
  }

  let lastCountdownSec = -1;
  function updateTimerAndExit(dt) {
    const cfg = window.TVLevels ? window.TVLevels.getConfig(state.level) : { timeLimit: 0, exitDist: 1000 };
    if (cfg.timeLimit > 0) {
      state.timer -= dt;
      const whole = Math.ceil(state.timer);
      if (whole <= 10 && whole > 0 && whole !== lastCountdownSec) {
        lastCountdownSec = whole;
        if (window.TVAudio) window.TVAudio.playTick(whole <= 5);
      }
      if (state.timer <= 0) {
        state.timer = 0;
        if (typeof state.onFinish === 'function') {
          state.onFinish(false, 'The 55-second countdown expired before you reached the tunnel exit. Balance speed with High-Beam pulses!');
        }
        return false;
      }
    }
    if (state.distance >= cfg.exitDist) {
      const timeBonus = cfg.timeLimit > 0 ? Math.round(state.timer * 25) : 300;
      addScore(timeBonus);
      if (typeof state.onFinish === 'function') {
        const msg = state.level === 1
          ? `Calibration complete! Time/Safety bonus +${timeBonus}. Level 02 unlocks shifting blast walls, curving geometry, and a 55-second countdown.`
          : `Tunnel conquered with ${Math.ceil(state.timer)}s to spare! Time bonus +${timeBonus}. Exceptional mastery of close-range visibility.`;
        state.onFinish(true, msg);
      }
      return false;
    }
    return true;
  }

  function spawnBurst(worldX, color, count) {
    const cx = W * 0.5 + (worldX - state.car.x) * 200;
    const cy = 365;
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 65 + Math.random() * 195;
      state.particles.push({
        x: cx,
        y: cy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 45,
        size: 2 + Math.random() * 3,
        color,
        life: 0.45 + Math.random() * 0.3,
        maxLife: 0.75
      });
    }
  }

  state.onImpact = (hx) => spawnBurst(hx, '#ff8e6b', 22);
  state.onMarker = (mx) => spawnBurst(mx, '#ffe2a8', 16);

  function updateFX(dt) {
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 1.4);
    if (state.flash > 0) state.flash = Math.max(0, state.flash - dt * 1.6);

    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 180 * dt;
      p.life -= dt;
      if (p.life <= 0) state.particles.splice(i, 1);
    }

    for (let i = state.callouts.length - 1; i >= 0; i--) {
      const c = state.callouts[i];
      c.y -= 42 * dt;
      c.life -= dt;
      if (c.life <= 0) state.callouts.splice(i, 1);
    }
  }

  function update(dt) {
    state.elapsed += dt;
    const { steerInput } = updateDriving(dt);
    updateHeadlights(dt, steerInput);
    if (window.TVAudio) window.TVAudio.updateEngine(state.speed, state.mode === 'playing', state.highBeam);
    if (!updateTimerAndExit(dt)) return;
    updateCollisions(dt);
    if (state.mode === 'playing') updateScoringAndMarkers(dt);
    updateFX(dt);
  }

  function render() {
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (window.TVRenderer && typeof window.TVRenderer.draw === 'function') {
      window.TVRenderer.draw(ctx, state, W, H);
    } else {
      ctx.fillStyle = '#05080c';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#f2c474';
      ctx.font = '600 14px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('TUNNEL VISIBILITY — ENGINE INITIALIZED', W / 2, H / 2);
    }
    ctx.restore();
  }

  function frame(now) {
    if (state.mode !== 'playing') {
      rafId = 0;
      render();
      return;
    }
    const rawDt = (now - lastTime) / 1000;
    lastTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), FIXED_DT_MAX);
    update(dt);
    render();
    rafId = requestAnimationFrame(frame);
  }

  function startLoop() {
    if (rafId) cancelAnimationFrame(rafId);
    lastTime = performance.now();
    rafId = requestAnimationFrame(frame);
  }

  function togglePause() {
    if (state.mode === 'playing') {
      state.mode = 'paused';
      setLiveIndicator();
      setStatus('SIMULATION PAUSED — PRESS P OR ESC TO RESUME.');
    } else if (state.mode === 'paused') {
      state.mode = 'playing';
      setLiveIndicator();
      startLoop();
    }
  }

  window.TV = { W, H, state, setStatus, setLiveIndicator, startLoop, togglePause, render };

  render();
})();
