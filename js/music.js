// 성간 개척 일지 : 실시간 합성 배경음악·항행음 (Web Audio, 외부 음원 없음)
// 분위기를 참고해 직접 만든 패드·드론·타격입니다. 원곡 선율이나 화성 진행은 쓰지 않습니다.
(function (G) {
  const Music = G.Music = G.Music || {};
  const LS_KEY = 'sgl-audio';
  const DEF = { music: true, musicVol: 0.55, sfx: true, sfxVol: 0.8 };
  const XF = 3.2; // 구역 전환 크로스페이드(초)

  // 구역별 색채. 이름은 게임 구역 id만 쓰고, 원작 고유 이름은 쓰지 않습니다.
  const PAL = {
    frontier: {
      id: 'frontier', root: 98.0,
      scale: [0, 2, 3, 5, 7, 9, 10],
      chords: [[0, 3, 7, 10], [2, 5, 9, 14], [5, 8, 12, 15], [7, 10, 14, 17]],
      padType: 'sine', droneType: 'triangle',
      padGain: 0.11, droneGain: 0.13, noiseGain: 0.018, noiseF: 420, noiseQ: 0.6,
      filter: 480, lfoHz: 0.05, lfoDepth: 70, pulse: 0, pulseHz: 0.4,
      percKind: 'soft', percMs: 2800, percVol: 0.07, wet: 0.28,
      leadEvery: 22, leadVol: 0.045, tempo: 52
    },
    bargen: {
      id: 'bargen', root: 73.42,
      scale: [0, 1, 3, 5, 7, 8, 10],
      chords: [[0, 3, 7], [0, 5, 7, 10], [1, 5, 8, 12], [0, 3, 6, 10]],
      padType: 'sawtooth', droneType: 'sawtooth',
      padGain: 0.07, droneGain: 0.16, noiseGain: 0.03, noiseF: 280, noiseQ: 1.1,
      filter: 260, lfoHz: 0.04, lfoDepth: 40, pulse: 0.12, pulseHz: 1.2,
      percKind: 'metal', percMs: 1500, percVol: 0.11, wet: 0.22,
      leadEvery: 28, leadVol: 0.04, tempo: 68
    },
    herion: {
      id: 'herion', root: 130.81,
      scale: [0, 2, 4, 6, 7, 9, 11],
      chords: [[0, 4, 7, 11], [2, 6, 9, 14], [0, 7, 11, 16], [5, 9, 12, 18]],
      padType: 'sine', droneType: 'sine',
      padGain: 0.13, droneGain: 0.08, noiseGain: 0.01, noiseF: 1800, noiseQ: 0.5,
      filter: 920, lfoHz: 0.07, lfoDepth: 120, pulse: 0, pulseHz: 0.3,
      percKind: 'chime', percMs: 3800, percVol: 0.06, wet: 0.36,
      leadEvery: 16, leadVol: 0.05, tempo: 48
    },
    nirel: {
      id: 'nirel', root: 55.0,
      scale: [0, 1, 3, 6, 7, 8, 11],
      chords: [[0, 1, 6, 7], [0, 3, 6, 10], [1, 6, 8, 13], [0, 6, 11, 12]],
      padType: 'triangle', droneType: 'sine',
      padGain: 0.1, droneGain: 0.18, noiseGain: 0.035, noiseF: 160, noiseQ: 1.4,
      filter: 190, lfoHz: 0.09, lfoDepth: 50, pulse: 0.38, pulseHz: 0.72,
      percKind: 'organic', percMs: 2100, percVol: 0.08, wet: 0.3,
      leadEvery: 26, leadVol: 0.035, tempo: 46
    }
  };
  Music.PAL = PAL;
  Music.LS_KEY = LS_KEY;
  Music.XF = XF;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function midiToHz(root, semis) { return root * Math.pow(2, semis / 12); }

  function readPref() {
    const p = Object.assign({}, DEF);
    try {
      const raw = (typeof localStorage !== 'undefined') && localStorage.getItem(LS_KEY);
      if (raw) {
        const o = JSON.parse(raw);
        if (typeof o.music === 'boolean') p.music = o.music;
        if (typeof o.sfx === 'boolean') p.sfx = o.sfx;
        if (typeof o.musicVol === 'number') p.musicVol = clamp(o.musicVol, 0, 1);
        if (typeof o.sfxVol === 'number') p.sfxVol = clamp(o.sfxVol, 0, 1);
      } else if (typeof G.state === 'function') {
        const S = G.state();
        if (S && S.settings && S.settings.sound === false) p.sfx = false;
      }
    } catch (e) { /* 저장 실패는 기본값 */ }
    return p;
  }
  function writePref(p) {
    try { if (typeof localStorage !== 'undefined') localStorage.setItem(LS_KEY, JSON.stringify(p)); } catch (e) { /* 무시 */ }
    try {
      if (typeof G.state === 'function') {
        const S = G.state();
        if (S) { S.settings = S.settings || {}; S.settings.sound = p.sfx; S.settings.music = p.music; }
      }
    } catch (e) { /* 무시 */ }
  }

  let pref = readPref();
  Music.pref = () => Object.assign({}, pref);
  Music.setPref = (part) => {
    pref = Object.assign({}, pref, part);
    if (typeof pref.musicVol === 'number') pref.musicVol = clamp(pref.musicVol, 0, 1);
    if (typeof pref.sfxVol === 'number') pref.sfxVol = clamp(pref.sfxVol, 0, 1);
    writePref(pref);
    applyLevels();
    if (unlocked && pref.music && !live) startLive();
    if (live && !pref.music) stopMusicGraph(true);
  };
  Music.sfxLevel = () => (pref.sfx ? pref.sfxVol : 0);
  Music.musicLevel = () => (pref.music ? pref.musicVol : 0);

  let unlocked = false;
  Music.unlocked = () => unlocked;

  function isLight() {
    if (typeof window === 'undefined') return false;
    try { return (window.innerWidth || 900) < 720; } catch (e) { return false; }
  }

  function makeNoise(ac, sec) {
    const n = Math.max(1, Math.floor(ac.sampleRate * (sec || 1.4)));
    const buf = ac.createBuffer(1, n, ac.sampleRate);
    const d = buf.getChannelData(0);
    let v = 0;
    for (let i = 0; i < n; i++) { v = v * 0.96 + (Math.random() * 2 - 1) * 0.35; d[i] = v * 0.7 + (Math.random() * 2 - 1) * 0.3; }
    return buf;
  }

  function startAt(node, t) {
    try { node.start(t); } catch (e) { try { node.start(); } catch (e2) { /* 이미 시작됨 */ } }
  }

  function createGraph(ac, opt) {
    const light = !!(opt && opt.light);
    const t0 = (ac.currentTime && ac.currentTime > 0) ? ac.currentTime : 0;
    let nCount = 0;
    const track = (x) => { nCount++; return x; };

    const noiseBuf = makeNoise(ac, light ? 1.0 : 1.6);
    const musicBus = track(ac.createGain()); musicBus.gain.value = 1;
    const sfxBus = track(ac.createGain()); sfxBus.gain.value = 1;
    const musicMaster = track(ac.createGain()); musicMaster.gain.value = 0;
    const sfxMaster = track(ac.createGain()); sfxMaster.gain.value = 0;
    const comp = track(ac.createDynamicsCompressor());
    comp.threshold.value = -16; comp.knee.value = 10; comp.ratio.value = 3.5;
    comp.attack.value = 0.02; comp.release.value = 0.22;
    musicMaster.connect(comp); sfxMaster.connect(comp); comp.connect(ac.destination);

    const wet = track(ac.createGain()); wet.gain.value = 0.28;
    const delay = track(ac.createDelay(0.55)); delay.delayTime.value = light ? 0.24 : 0.34;
    const df = track(ac.createBiquadFilter()); df.type = 'lowpass'; df.frequency.value = 1600; df.Q.value = 0.4;
    const fb = track(ac.createGain()); fb.gain.value = light ? 0.28 : 0.38;
    musicBus.connect(musicMaster);
    musicBus.connect(wet); wet.connect(delay); delay.connect(df); df.connect(fb); fb.connect(delay); delay.connect(musicMaster);

    function makeBed() {
      const bedGain = track(ac.createGain()); bedGain.gain.value = 0;
      const pulseMul = track(ac.createGain()); pulseMul.gain.value = 0;
      const one = track(ac.createConstantSource()); one.offset.value = 1;
      const pulse = track(ac.createOscillator()); pulse.type = 'sine'; pulse.frequency.value = 0.6;
      const pulseDepth = track(ac.createGain()); pulseDepth.gain.value = 0;
      one.connect(pulseMul.gain); pulse.connect(pulseDepth); pulseDepth.connect(pulseMul.gain);
      startAt(one, t0); startAt(pulse, t0);

      const filt = track(ac.createBiquadFilter()); filt.type = 'lowpass'; filt.frequency.value = 400; filt.Q.value = 0.65;
      filt.connect(pulseMul); pulseMul.connect(bedGain); bedGain.connect(musicBus);

      const lfo = track(ac.createOscillator()); lfo.type = 'sine'; lfo.frequency.value = 0.06;
      const lfoG = track(ac.createGain()); lfoG.gain.value = 60;
      lfo.connect(lfoG); lfoG.connect(filt.frequency); startAt(lfo, t0);

      const nDrone = light ? 1 : 2, drones = [];
      for (let i = 0; i < nDrone; i++) {
        const o = track(ac.createOscillator()), g = track(ac.createGain());
        o.type = 'sine'; o.frequency.value = 55; g.gain.value = 0;
        o.connect(g); g.connect(filt); startAt(o, t0); drones.push({ o, g });
      }
      const nPad = light ? 2 : 3, pads = [];
      for (let i = 0; i < nPad; i++) {
        const o = track(ac.createOscillator()), g = track(ac.createGain());
        o.type = 'sine'; o.frequency.value = 220; g.gain.value = 0;
        o.connect(g); g.connect(filt); startAt(o, t0); pads.push({ o, g });
      }
      const noise = track(ac.createBufferSource()); noise.buffer = noiseBuf; noise.loop = true;
      const nf = track(ac.createBiquadFilter()); nf.type = 'bandpass'; nf.frequency.value = 400; nf.Q.value = 0.7;
      const ng = track(ac.createGain()); ng.gain.value = 0;
      noise.connect(nf); nf.connect(ng); ng.connect(bedGain); startAt(noise, t0);
      return { bedGain, filt, pulse, pulseDepth, lfo, lfoG, drones, pads, nf, ng, pal: null, chord: 0 };
    }

    const beds = [makeBed(), makeBed()];
    let cur = 0, sector = 'frontier', section = 0;

    function applyChord(bed, pal, ci, t, ramp) {
      const r = ramp == null ? 0.9 : ramp;
      const snap = r < 0.2;
      const ch = pal.chords[ci % pal.chords.length];
      const at = Math.max(t, ac.currentTime || 0);
      const setHz = (param, hz) => {
        try {
          param.cancelScheduledValues(at);
          if (snap) param.setValueAtTime(hz, at);
          else param.setTargetAtTime(hz, at, r * 0.4);
        } catch (e) { param.value = hz; }
      };
      const setG = (param, gv, tau) => {
        try {
          param.cancelScheduledValues(at);
          if (snap) param.setValueAtTime(gv, at);
          else param.setTargetAtTime(gv, at, tau);
        } catch (e) { param.value = gv; }
      };
      bed.drones.forEach((d, i) => {
        const hz = midiToHz(pal.root, i === 0 ? 0 : -12 + (ch[0] || 0));
        setHz(d.o.frequency, Math.max(20, hz));
        d.o.type = pal.droneType;
        setG(d.g.gain, pal.droneGain * (i === 0 ? 1 : 0.45), 0.3);
      });
      bed.pads.forEach((p, i) => {
        const semi = ch[i % ch.length] + (i >= ch.length ? 12 : 0);
        const det = (i - 1) * 0.12;
        const hz = midiToHz(pal.root, semi) * Math.pow(2, det / 12);
        setHz(p.o.frequency, Math.max(30, hz));
        p.o.type = pal.padType;
        setG(p.g.gain, pal.padGain * (0.85 + 0.15 * (i === 0 ? 1 : 0.7)), 0.35);
      });
      try { bed.filt.frequency.setTargetAtTime(pal.filter, at, 0.6); } catch (e) { bed.filt.frequency.value = pal.filter; }
      try { bed.lfo.frequency.setTargetAtTime(pal.lfoHz, at, 0.5); bed.lfoG.gain.setTargetAtTime(pal.lfoDepth, at, 0.5); } catch (e) { }
      try { bed.pulse.frequency.setTargetAtTime(pal.pulseHz, at, 0.4); bed.pulseDepth.gain.setTargetAtTime(pal.pulse * 0.35, at, 0.4); } catch (e) { }
      try { bed.nf.frequency.setTargetAtTime(pal.noiseF, at, 0.5); bed.nf.Q.setTargetAtTime(pal.noiseQ, at, 0.5); bed.ng.gain.setTargetAtTime(pal.noiseGain, at, 0.4); } catch (e) { }
      bed.pal = pal; bed.chord = ci % pal.chords.length;
    }

    function fadeBed(bed, level, t, dur) {
      const at = Math.max(t, ac.currentTime || 0);
      try {
        bed.bedGain.gain.cancelScheduledValues(at);
        bed.bedGain.gain.setValueAtTime(bed.bedGain.gain.value || 0.0001, at);
        bed.bedGain.gain.linearRampToValueAtTime(level, at + Math.max(0.05, dur));
      } catch (e) { bed.bedGain.gain.value = level; }
    }

    function setSector(id, t, fade) {
      const pal = PAL[id] || PAL.frontier;
      const at = t == null ? ((ac.currentTime && ac.currentTime > 0) ? ac.currentTime : 0) : t;
      const fd = fade == null ? XF : fade;
      if (sector === pal.id && beds[cur].pal) {
        applyChord(beds[cur], pal, beds[cur].chord, at, 0.8);
        try { wet.gain.setTargetAtTime(pal.wet, at, 0.5); } catch (e) { wet.gain.value = pal.wet; }
        return;
      }
      const nxt = 1 - cur;
      applyChord(beds[nxt], pal, 0, at, fd * 0.4);
      fadeBed(beds[nxt], 1, at, fd);
      fadeBed(beds[cur], 0, at, fd);
      try { wet.gain.setTargetAtTime(pal.wet, at, fd * 0.4); } catch (e) { wet.gain.value = pal.wet; }
      cur = nxt; sector = pal.id; section = 0;
    }

    function advanceSection(t) {
      const pal = PAL[sector] || PAL.frontier;
      const bed = beds[cur];
      section += 1;
      const ci = section % pal.chords.length;
      applyChord(bed, pal, ci, t, 1.1);
      // 가끔 필터를 조금 밀어 루프가 단조롭지 않게
      const wob = pal.filter * (1 + 0.12 * Math.sin(section * 1.7));
      try { bed.filt.frequency.setTargetAtTime(wob, t, 1.2); } catch (e) { }
    }

    // 타격: 짧은 노드만 만들고 곧 멈춤. 동시에 너무 많이 안 쌓이게 셈.
    let hits = 0;
    const HIT_MAX = light ? 2 : 3;
    function perc(kind, t, vol) {
      if (hits >= HIT_MAX) return;
      hits++;
      const done = () => { hits = Math.max(0, hits - 1); };
      const gEnd = t + 0.35;
      try {
        if (kind === 'metal') {
          const src = ac.createBufferSource(); src.buffer = noiseBuf;
          const f = ac.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 900;
          const g = ac.createGain();
          g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
          src.connect(f); f.connect(g); g.connect(musicBus);
          src.start(t); src.stop(t + 0.13);
          const o = ac.createOscillator(); o.type = 'square'; o.frequency.setValueAtTime(190, t); o.frequency.exponentialRampToValueAtTime(68, t + 0.09);
          const lf = ac.createBiquadFilter(); lf.type = 'lowpass'; lf.frequency.value = 520;
          const og = ac.createGain(); og.gain.setValueAtTime(vol * 0.35, t); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
          o.connect(lf); lf.connect(og); og.connect(musicBus); o.start(t); o.stop(t + 0.12);
        } else if (kind === 'chime') {
          const o = ac.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(midiToHz((PAL[sector] || PAL.herion).root, 24 + ((section * 3) % 7)), t);
          const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
          o.connect(g); g.connect(musicBus); o.start(t); o.stop(t + 0.72);
        } else if (kind === 'organic') {
          const src = ac.createBufferSource(); src.buffer = noiseBuf;
          const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 240;
          const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
          src.connect(f); f.connect(g); g.connect(musicBus); src.start(t); src.stop(t + 0.3);
          const o = ac.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(42, t); o.frequency.exponentialRampToValueAtTime(28, t + 0.2);
          const og = ac.createGain(); og.gain.setValueAtTime(vol * 0.5, t); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
          o.connect(og); og.connect(musicBus); o.start(t); o.stop(t + 0.26);
        } else {
          const src = ac.createBufferSource(); src.buffer = noiseBuf;
          const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 700; f.Q.value = 0.8;
          const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol * 0.7, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
          src.connect(f); f.connect(g); g.connect(musicBus); src.start(t); src.stop(t + 0.2);
        }
      } catch (e) { hits = Math.max(0, hits - 1); return; }
      const wait = Math.max(50, (gEnd - (ac.currentTime || t)) * 1000);
      if (typeof setTimeout === 'function') setTimeout(done, wait + 30);
      else hits = Math.max(0, hits - 1);
    }

    // 짧은 리드 모티프(절차적, 짧은 음형만)
    let leadBusy = false;
    function lead(t, pal) {
      if (leadBusy) return;
      leadBusy = true;
      const sc = pal.scale;
      const notes = [0, 2, 3, 1, 4].map((i, k) => sc[(i + section + k) % sc.length] + (k === 4 ? 12 : 0));
      let tt = t;
      notes.forEach((semi, i) => {
        const o = ac.createOscillator(); o.type = pal.id === 'bargen' ? 'triangle' : 'sine';
        const hz = midiToHz(pal.root, 12 + semi);
        o.frequency.setValueAtTime(hz, tt);
        const g = ac.createGain();
        const d = 0.22 + (i === notes.length - 1 ? 0.25 : 0);
        g.gain.setValueAtTime(0.0001, tt); g.gain.exponentialRampToValueAtTime(pal.leadVol, tt + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, tt + d);
        o.connect(g); g.connect(musicBus); o.start(tt); o.stop(tt + d + 0.02);
        tt += 0.2 + (i % 2) * 0.07;
      });
      const wait = Math.max(50, (tt - (ac.currentTime || t) + 0.3) * 1000);
      if (typeof setTimeout === 'function') setTimeout(() => { leadBusy = false; }, wait);
      else leadBusy = false;
    }

    // 워프 웅웅 / 관문 상승 / 도착 — 재사용하는 노드 + 짧은 원샷
    const warpOsc = track(ac.createOscillator()); warpOsc.type = 'sawtooth'; warpOsc.frequency.value = 48;
    const warpN = track(ac.createBufferSource()); warpN.buffer = noiseBuf; warpN.loop = true;
    const warpF = track(ac.createBiquadFilter()); warpF.type = 'lowpass'; warpF.frequency.value = 180;
    const warpG = track(ac.createGain()); warpG.gain.value = 0;
    warpOsc.connect(warpF); warpN.connect(warpF); warpF.connect(warpG); warpG.connect(sfxBus);
    startAt(warpOsc, t0); startAt(warpN, t0);
    sfxBus.connect(sfxMaster);

    function setWarp(level, t) {
      const at = t == null ? ((ac.currentTime && ac.currentTime > 0) ? ac.currentTime : 0) : t;
      const v = clamp(level, 0, 1) * 0.07;
      try {
        warpG.gain.cancelScheduledValues(at);
        warpG.gain.setTargetAtTime(v < 0.0002 ? 0 : v, at, 0.25);
        warpF.frequency.setTargetAtTime(140 + 220 * clamp(level, 0, 1), at, 0.3);
        warpOsc.frequency.setTargetAtTime(42 + 30 * clamp(level, 0, 1), at, 0.3);
      } catch (e) { warpG.gain.value = v; }
    }

    function gateRise(t, dur) {
      const at = t == null ? ((ac.currentTime && ac.currentTime > 0) ? ac.currentTime : 0) : t;
      const d = dur || 2.1;
      const vols = [0.05, 0.035, 0.028];
      const f0 = [180, 270, 405], f1 = [720, 1080, 1620];
      vols.forEach((v, i) => {
        try {
          const o = ac.createOscillator(); o.type = 'sine';
          o.frequency.setValueAtTime(f0[i], at); o.frequency.exponentialRampToValueAtTime(f1[i], at + d);
          const g = ac.createGain();
          g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(v, at + 0.15); g.gain.exponentialRampToValueAtTime(v * 0.8, at + d * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, at + d);
          o.connect(g); g.connect(sfxBus); o.start(at); o.stop(at + d + 0.05);
        } catch (e) { /* 무시 */ }
      });
    }

    function arrive(t) {
      const at = t == null ? ((ac.currentTime && ac.currentTime > 0) ? ac.currentTime : 0) : t;
      const pal = PAL[sector] || PAL.frontier;
      [0, 7, 12].forEach((semi, i) => {
        try {
          const o = ac.createOscillator(); o.type = 'sine';
          o.frequency.setValueAtTime(midiToHz(pal.root, 12 + semi), at);
          const g = ac.createGain();
          g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(0.06 - i * 0.01, at + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, at + 1.4);
          o.connect(g); g.connect(sfxBus); o.start(at); o.stop(at + 1.45);
        } catch (e) { /* 무시 */ }
      });
    }

    function setMusicGain(v, t, ramp) {
      const at = t == null ? ((ac.currentTime && ac.currentTime > 0) ? ac.currentTime : 0) : t;
      const r = ramp == null ? 0.2 : ramp;
      try { musicMaster.gain.cancelScheduledValues(at); musicMaster.gain.setTargetAtTime(v, at, r); } catch (e) { musicMaster.gain.value = v; }
    }
    function setSfxGain(v, t) {
      const at = t == null ? ((ac.currentTime && ac.currentTime > 0) ? ac.currentTime : 0) : t;
      try { sfxMaster.gain.cancelScheduledValues(at); sfxMaster.gain.setTargetAtTime(v, at, 0.05); } catch (e) { sfxMaster.gain.value = v; }
    }

    function scheduleSpan(tStart, dur, id) {
      if (id) setSector(id, tStart, 0.01);
      const pal = PAL[sector] || PAL.frontier;
      setSector(pal.id, tStart, 0.01);
      fadeBed(beds[cur], 1, tStart, 0.05);
      fadeBed(beds[1 - cur], 0, tStart, 0.05);
      const step = 8;
      for (let s = step; s < dur - 0.2; s += step) advanceSection(tStart + s);
      const hitEvery = pal.percMs / 1000;
      for (let t = tStart + 0.6; t < tStart + dur - 0.2; t += hitEvery) {
        hits = 0;
        perc(pal.percKind, t, pal.percVol);
        if (pal.percKind === 'metal' && Math.floor(t / hitEvery) % 4 === 2) perc('metal', t + 0.18, pal.percVol * 0.55);
      }
      for (let t = tStart + pal.leadEvery * 0.4; t < tStart + dur - 1.2; t += pal.leadEvery * 0.5) {
        leadBusy = false; lead(t, pal);
      }
    }

    return {
      ac, light, nodeCount: () => nCount, sfxIn: () => sfxBus,
      setSector, advanceSection, perc, lead, setWarp, gateRise, arrive,
      setMusicGain, setSfxGain, scheduleSpan,
      getSector: () => sector, getSection: () => section,
      palOf: (id) => PAL[id] || PAL.frontier
    };
  }

  // ---- 실시간 ----
  let live = null, hidden = false, timer = null, nextEv = 0;
  let lastSec = null, warpLv = 0, gateTok = null, arriveTok = false;

  function applyLevels() {
    if (!live) return;
    const t = live.ac.currentTime || 0;
    const mg = (!unlocked || hidden || !pref.music) ? 0 : pref.musicVol;
    const sg = (!unlocked || hidden) ? 0 : (pref.sfx ? pref.sfxVol : 0);
    live.setMusicGain(mg, t, hidden ? 0.05 : 0.25);
    live.setSfxGain(sg, t);
  }

  function pump() {
    if (!live || !pref.music || hidden || !unlocked) return;
    const ac = live.ac;
    const t = ac.currentTime;
    if (t < nextEv) return;
    const pal = live.palOf(live.getSector());
    const bar = Math.max(1.2, pal.percMs / 1000);
    live.perc(pal.percKind, t + 0.06, pal.percVol);
    const sec = live.getSection();
    if (Math.floor((t + 0.06) / 8) > sec) live.advanceSection(t + 0.08);
    if ((sec + Math.floor(t)) % Math.max(4, Math.round(pal.leadEvery / 4)) === 0) live.lead(t + 0.2, pal);
    nextEv = t + bar;
  }

  function startLive() {
    const ac = ensureAC();
    if (!ac || ac.state === 'suspended') return;
    if (live) { applyLevels(); return; }
    live = createGraph(ac, { light: isLight() });
    const t = ac.currentTime || 0;
    const id = lastSec || 'frontier';
    live.setSector(id, t, 0.01);
    applyLevels();
    nextEv = t + 0.8;
    if (timer) clearInterval(timer);
    timer = setInterval(pump, 200);
  }

  function stopMusicGraph(keepSfx) {
    if (!live) return;
    const t = live.ac.currentTime || 0;
    live.setMusicGain(0, t, 0.15);
    if (!keepSfx) { if (timer) { clearInterval(timer); timer = null; } }
  }

  function ensureAC() {
    if (G.Art && G.Art.ensureAC) return G.Art.ensureAC();
    return null;
  }

  Music.onUnlock = () => {
    unlocked = true;
    if (pref.music) startLive();
    else {
      const ac = ensureAC();
      if (ac && ac.state !== 'suspended' && !live) live = createGraph(ac, { light: isLight() });
      applyLevels();
    }
  };
  Music.setHidden = (h) => {
    hidden = !!h;
    const ac = (G.Art && G.Art.getAC && G.Art.getAC()) || (live && live.ac);
    if (hidden) {
      applyLevels();
      if (ac && ac.suspend && ac.state === 'running') { try { ac.suspend(); } catch (e) { /* 무시 */ } }
    } else {
      if (ac && ac.resume && ac.state === 'suspended' && unlocked) { try { ac.resume(); } catch (e) { /* 제스처 필요할 수 있음 */ } }
      applyLevels();
    }
  };
  Music.sync = (S, SP) => {
    if (!unlocked) return;
    if (pref.music && !live) startLive();
    if (!live) return;
    const sys = (SP && SP.sys) || (S && S.loc && S.loc.sys);
    const id = (G.sectorOf && sys != null && G.sectorOf(sys) && G.sectorOf(sys).id) || 'frontier';
    if (id !== lastSec) { lastSec = id; if (pref.music) live.setSector(id); }
    let w = 0;
    if (SP && SP.warp) {
      const p = SP.warp.t / Math.max(0.2, SP.warp.dur || 1);
      w = SP.warp.phase === 'align' ? 0.25 + 0.25 * Math.min(1, p * 3) : 0.55 + 0.45 * Math.min(1, p);
    }
    if (w !== warpLv) { warpLv = w; live.setWarp(w); }
    if (SP && SP.gating) {
      if (gateTok !== SP.gating) {
        gateTok = SP.gating;
        arriveTok = false;
        if (SP.gating.phase === 'enter') live.gateRise(null, Math.min(2.4, SP.gating.durEnter || 2.2));
        else live.gateRise(null, 1.4);
      }
    } else {
      if (gateTok) { gateTok = null; if (!arriveTok) { live.arrive(); arriveTok = true; } }
    }
    if (SP && SP.arrFx > 0.65 && SP.prismFx && !arriveTok) { live.arrive(); arriveTok = true; }
    if (SP && !(SP.arrFx > 0.05) && !SP.gating) arriveTok = false;
  };
  Music.nodeCount = () => (live ? live.nodeCount() : 0);
  Music.live = () => live;
  Music.budget = (light) => (light ? 50 : 70);

  // 미리듣기·테스트용: 주어진 OfflineAudioContext에 그래프를 만들고 일정을 넣음
  Music.renderPreview = (ac, sector, dur, kind) => {
    const g = createGraph(ac, { light: false });
    const t0 = 0;
    const pal = PAL[sector] || PAL.frontier;
    g.setSfxGain(0.8, t0);
    g.setMusicGain(0.55, t0, 0.01);
    if (kind === 'warp') {
      g.setMusicGain(0.2, t0, 0.01);
      g.setWarp(1, t0);
    } else if (kind === 'gate') {
      g.setMusicGain(0.15, t0, 0.01);
      g.setSector(sector || 'frontier', t0, 0.01);
      g.gateRise(t0, Math.min(dur || 3, 2.4));
    } else if (kind === 'arrive') {
      g.setMusicGain(0.2, t0, 0.01);
      g.setSector(sector || 'frontier', t0, 0.01);
      g.arrive(t0);
    } else {
      lastSec = pal.id;
      g.scheduleSpan(t0, dur || 10, pal.id);
    }
    return g;
  };
  Music.createGraph = createGraph;
  Music.readPref = readPref;

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => Music.setHidden(document.hidden));
    window.addEventListener('pagehide', () => Music.setHidden(true));
    window.addEventListener('pageshow', () => Music.setHidden(document.hidden));
  }
})(typeof window !== 'undefined' ? (window.G = window.G || {}) : (globalThis.G = globalThis.G || {}));
