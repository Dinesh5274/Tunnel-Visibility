/* G0564: Tunnel Visibility — Procedural Web Audio Engine */
(function () {
  'use strict';

  let ctx = null;
  let muted = false;
  let engineOsc1 = null;
  let engineOsc2 = null;
  let engineFilter = null;
  let engineGain = null;

  function ensureContext() {
    if (muted) return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function startEngineNodes() {
    const ac = ensureContext();
    if (!ac || engineOsc1) return;
    engineOsc1 = ac.createOscillator();
    engineOsc2 = ac.createOscillator();
    engineFilter = ac.createBiquadFilter();
    engineGain = ac.createGain();

    engineOsc1.type = 'sawtooth';
    engineOsc2.type = 'triangle';
    engineOsc1.frequency.value = 52;
    engineOsc2.frequency.value = 104;

    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 190;
    engineFilter.Q.value = 3.2;

    engineGain.gain.value = 0.0001;

    engineOsc1.connect(engineFilter);
    engineOsc2.connect(engineFilter);
    engineFilter.connect(engineGain);
    engineGain.connect(ac.destination);

    engineOsc1.start();
    engineOsc2.start();
  }

  function updateEngine(speed, playing, highBeam) {
    if (muted || !playing) {
      if (engineGain && ctx) {
        engineGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.08);
      }
      return;
    }
    startEngineNodes();
    if (!ctx || !engineOsc1) return;
    const now = ctx.currentTime;
    const ratio = Math.max(0, Math.min(1.5, speed / 42));
    const baseFreq = 46 + ratio * 68;
    engineOsc1.frequency.setTargetAtTime(baseFreq, now, 0.06);
    engineOsc2.frequency.setTargetAtTime(baseFreq * 1.99, now, 0.06);
    engineFilter.frequency.setTargetAtTime(160 + ratio * 290 + (highBeam ? 90 : 0), now, 0.08);
    engineGain.gain.setTargetAtTime(0.032 + Math.min(0.028, ratio * 0.022), now, 0.08);
  }

  function playTone(freqStart, freqEnd, dur, type, vol) {
    const ac = ensureContext();
    if (!ac) return;
    const now = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + dur);
    }
    gain.gain.setValueAtTime(vol || 0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  function playNoise(dur, filterFreq, vol) {
    const ac = ensureContext();
    if (!ac) return;
    const len = Math.floor(ac.sampleRate * dur);
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    }
    const src = ac.createBufferSource();
    src.buffer = buf;
    const filter = ac.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq || 600;
    const gain = ac.createGain();
    gain.gain.setValueAtTime(vol || 0.14, ac.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ac.destination);
    src.start();
  }

  function playRelay(on) {
    playTone(on ? 520 : 340, on ? 760 : 210, 0.055, 'square', 0.032);
  }

  function playMarker(combo) {
    const root = 440 + Math.min(5, combo || 1) * 65;
    playTone(root, root * 1.5, 0.16, 'triangle', 0.075);
    setTimeout(() => playTone(root * 1.5, root * 2, 0.2, 'sine', 0.055), 55);
  }

  function playNearMiss() {
    playNoise(0.14, 1500, 0.06);
    playTone(620, 940, 0.11, 'sine', 0.04);
  }

  function playOil() {
    playNoise(0.32, 420, 0.09);
    playTone(220, 120, 0.24, 'sawtooth', 0.04);
  }

  function playCrash() {
    playNoise(0.38, 280, 0.22);
    playTone(135, 36, 0.34, 'sawtooth', 0.18);
  }

  function playTick(urgent) {
    playTone(urgent ? 980 : 720, urgent ? 880 : 680, 0.07, 'square', urgent ? 0.06 : 0.035);
  }

  function playWin() {
    const notes = [392, 493.88, 587.33, 783.99];
    notes.forEach((f, idx) => {
      setTimeout(() => playTone(f, f * 1.005, 0.48, 'triangle', 0.065), idx * 95);
    });
  }

  function setMuted(val) {
    muted = Boolean(val);
    if (muted && engineGain && ctx) {
      engineGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.04);
    }
    return muted;
  }

  function isMuted() {
    return muted;
  }

  function toggleMute() {
    return setMuted(!muted);
  }

  window.TVAudio = {
    unlock: ensureContext,
    updateEngine,
    playRelay,
    playMarker,
    playNearMiss,
    playOil,
    playCrash,
    playTick,
    playWin,
    setMuted,
    isMuted,
    toggleMute
  };
})();
