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

  function update(dt) {
    state.elapsed += dt;
    state.roadOffset = (state.roadOffset + state.speed * dt) % 10000;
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
