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
    bestScore: 0,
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

  function update(dt) {
    state.elapsed += dt;
    const { steerInput } = updateDriving(dt);
    updateHeadlights(dt, steerInput);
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
