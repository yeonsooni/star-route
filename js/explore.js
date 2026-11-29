// 성간 개척 일지 — 구역·안개 탐험 (관문 조건·임무 등급은 자리만 둠)
(function (G) {
  'use strict';

  // ---- 구역: 시작은 변경(현재 분위기), 나머지 셋은 독자적인 개념 ----
  G.sectors = {
    frontier: {
      id: 'frontier', name: '개척 변경', style: 'frontier',
      pal: { accent: '#cc8452', sky: '#6f93bd', ochre: '#bb9a6c', nebula: [0.12, 0.14, 0.20], star: null, mote: 'rgba(210,200,180,0.35)' },
      bg: 'bluenebula', mote: 'dust',
    },
    herion: {
      id: 'herion', name: '헤리온 유산권', style: 'crystal',
      pal: { accent: '#c4a05a', sky: '#6a9aaa', ochre: '#c4a86a', nebula: [0.32, 0.22, 0.08], nebulaA: 0.38, star: ['#ffe2a8', '#ffc36a'], mote: 'rgba(255,214,140,0.45)' },
      bg: 'galaxy', mote: 'gold',
    },
    bargen: {
      id: 'bargen', name: '바르겐 주조권', style: 'forge',
      pal: { accent: '#b8895a', sky: '#6a7a8a', ochre: '#9a7a58', nebula: [0.10, 0.13, 0.20], nebulaA: 0.32, star: ['#d8d2c8', '#8a9aaa'], mote: 'rgba(160,170,180,0.35)' },
      bg: 'milkyway', mote: 'smog',
    },
    nirel: {
      id: 'nirel', name: '니렐 군락권', style: 'veil',
      pal: { accent: '#a8786a', sky: '#7a6a94', ochre: '#8a6a78', nebula: [0.24, 0.07, 0.16], nebulaA: 0.34, star: ['#e8b8c8', '#a05070'], mote: 'rgba(180,110,150,0.4)' },
      bg: 'rednebula', mote: 'spore',
    },
  };

  // 지역 → 구역. r1은 시작 변경을 유지.
  const REG_SEC = { r1: 'frontier', r2: 'herion', r3: 'bargen', r4: 'bargen', r5: 'nirel' };
  Object.keys(G.regions || {}).forEach(id => { if (G.regions[id]) G.regions[id].sector = REG_SEC[id] || 'frontier'; });
  Object.values(G.systems || {}).forEach(sys => {
    const sec = G.sectors[REG_SEC[sys.region] || 'frontier'];
    sys.sector = sec.id;
    // 나중에 임무 등급을 붙일 자리. 지금은 보안만으로 값을 채워 두고 쓰지 않음.
    sys.missionTier = G.secClass(sys.sec) === 'high' ? 1 : G.secClass(sys.sec) === 'low' ? 2 : 3;
    // 나중에 관문 통과 조건을 붙일 자리. 지금은 비움(항상 통과).
    sys.gateReq = null;
  });

  G.sectorOf = (sysId) => {
    const sys = G.systems[sysId];
    return G.sectors[(sys && sys.sector) || 'frontier'] || G.sectors.frontier;
  };
  G.sectorStyle = (sysId) => G.sectorOf(sysId).style;

  // 관문 조건·임무 등급 API는 나중에 채움. 지금은 항상 허용 / 자리만.
  G.gateRules = {};
  G.canJumpTo = (s, from, to) => {
    const rule = ((G.gateRules[from] || {})[to]) || (G.systems[to] && G.systems[to].gateReq);
    if (!rule) return { ok: true };
    return { ok: true };
  };
  G.missionTierOf = (sysId) => (G.systems[sysId] && G.systems[sysId].missionTier) || 1;

  // ---- 지역 해적 (문장 + 이름). 기존 골드렉·넥서스는 유지하고, 새 구역만 추가. ----
  if (G.factions) {
    G.factions.solgasi = { id: 'solgasi', name: '솔가시단', kind: 'pirate', color: '#d4b06a', short: '솔가시' };
    G.factions.cinder = { id: 'cinder', name: '잿빛 닻단', kind: 'pirate', color: '#c08050', short: '잿빛 닻' };
    if (G.factions.raven && !G.factions.raven.short) G.factions.raven.short = '골드렉';
    if (G.factions.void && !G.factions.void.short) G.factions.void.short = '넥서스';
  }
  const PIRATE_OF = { frontier: 'raven', herion: 'solgasi', bargen: 'cinder', nirel: 'void' };
  Object.keys(G.regions || {}).forEach(id => {
    const sec = REG_SEC[id];
    if (sec && PIRATE_OF[sec]) G.regions[id].pirate = PIRATE_OF[sec];
  });
  if (G.pirateNames) {
    G.pirateNames.solgasi = { f: '솔가시 척후정', d: '솔가시 습격선', c: '솔가시 약탈선', bc: '솔가시 파수선', bs: '솔가시 성흔함' };
    G.pirateNames.cinder = { f: '잿빛 정찰정', d: '잿빛 습격선', c: '잿빛 강탈선', bc: '잿빛 철갑선', bs: '잿빛 모항선' };
  }

  // ---- 성계별 고유 발견 (유적·이상·표지). 기존 천체 난수 위치는 건드리지 않음. ----
  G.landmarks = {
    1: { id: 'lm1', name: '개척 기념탑', kind: 'monument', blurb: '연합이 이 변경에 처음 발을 들인 자리를 기리는 얇은 탑입니다.' },
    2: { id: 'lm2', name: '초기 측량 표지', kind: 'marker', blurb: '오래된 항법 부표가 아직 희미한 신호를 내고 있습니다.' },
    3: { id: 'lm3', name: '태양광 거울 잔해', kind: 'ruin', blurb: '부서진 반사판이 항성빛을 산산이 흩뿌립니다.' },
    4: { id: 'lm4', name: '침묵하는 송신탑', kind: 'ruin', blurb: '수신만 하고 송신은 멈춘 탑입니다. 누구를 기다리던 것인지는 모릅니다.' },
    5: { id: 'lm5', name: '버려진 측량 캠프', kind: 'camp', blurb: '텐트와 계측기가 그대로 떠 있습니다. 일지는 중간에 끊깁니다.' },
    6: { id: 'lm6', name: '첫 점프 기념 고리', kind: 'monument', blurb: '이 변경에서 처음 관문을 연 항해를 기리는 작은 고리입니다.' },
    7: { id: 'lm7', name: '헤리온 태양문', kind: 'ruin', blurb: '상아빛 아치 사이로 잔광이 흐릅니다. 통로인지는 알 수 없습니다.' },
    8: { id: 'lm8', name: '수정 합창 기둥', kind: 'crystal', blurb: '가느다란 결정이 항성풍에 맞춰 낮은 진동을 냅니다.' },
    9: { id: 'lm9', name: '황금 기록고', kind: 'ruin', blurb: '벽에 새긴 문양은 빛에 따라 다른 무늬로 보입니다.' },
    10: { id: 'lm10', name: '빛줄기 회랑', kind: 'crystal', blurb: '부유하는 청동 기둥이 창백한 빛줄기를 붙잡고 있습니다.' },
    11: { id: 'lm11', name: '부서진 광환', kind: 'ruin', blurb: '한때 성계를 둘러쌌을 고리의 조각이 궤도를 떠돕니다.' },
    12: { id: 'lm12', name: '부유 결정 아치', kind: 'crystal', blurb: '두 개의 큰 결정이 서로를 향해 휘어 아치를 이룹니다.' },
    13: { id: 'lm13', name: '버려진 조선 도크', kind: 'foundry', blurb: '크레인은 멈추고, 도크 바닥엔 절단된 골재만 남았습니다.' },
    14: { id: 'lm14', name: '냉각 탑 군집', kind: 'foundry', blurb: '거대한 방열 탑이 성운 속에 줄지어 서 있습니다.' },
    15: { id: 'lm15', name: '정전된 제련로', kind: 'foundry', blurb: '노심은 식었지만 잔열 표시는 아직 깜빡입니다.' },
    16: { id: 'lm16', name: '용광로 무덤', kind: 'ruin', blurb: '여러 기의 용해로가 서로 녹아 붙어 하나의 덩어리가 되었습니다.' },
    17: { id: 'lm17', name: '녹슨 궤도 크레인', kind: 'foundry', blurb: '암은 반쯤 접힌 채 멈췄고, 경고등이 가끔 돌아갑니다.' },
    18: { id: 'lm18', name: '부유 컨테이너 무덤', kind: 'wreck', blurb: '식별 도색이 지워진 화물칸이 무리를 이뤄 떠 있습니다.' },
    19: { id: 'lm19', name: '밀수 부표 고리', kind: 'marker', blurb: '비공식 항로를 표시하던 부표들이 고리처럼 남아 있습니다.' },
    20: { id: 'lm20', name: '타버린 보급창', kind: 'wreck', blurb: '외벽은 그을리고, 안쪽은 비어 있습니다.' },
    21: { id: 'lm21', name: '경적 부표 잔해', kind: 'marker', blurb: '주기적으로 짧은 경적을 울리는 부서진 항법 부표입니다.' },
    22: { id: 'lm22', name: '해체된 부두', kind: 'foundry', blurb: '부두 골조만 남고, 정박 클램프는 모두 잘려 있습니다.' },
    23: { id: 'lm23', name: '재 덮인 통신탑', kind: 'ruin', blurb: '안테나는 꺾였고, 재처럼 고운 먼지가 표면을 덮습니다.' },
    24: { id: 'lm24', name: '껍질 둥지', kind: 'nest', blurb: '키틴질 벽이 서서히 숨 쉬듯 수축합니다.' },
    25: { id: 'lm25', name: '맥동하는 포자낭', kind: 'nest', blurb: '반투명한 주머니가 천천히 부풀었다 가라앉습니다.' },
    26: { id: 'lm26', name: '신경 다리 잔해', kind: 'organic', blurb: '가닥가닥의 조직이 두 바위 덩어리를 잇고 있습니다.' },
    27: { id: 'lm27', name: '융합된 함체 뼈대', kind: 'organic', blurb: '함선 잔해가 조직에 삼켜져 하나의 뼈대가 되었습니다.' },
    28: { id: 'lm28', name: '군체 심장 공동', kind: 'nest', blurb: '깊은 공동에서 낮은 박동이 느껴집니다. 가까이 오래 있기는 어렵습니다.' },
  };

  const _celestials = G.celestials;
  G.celestials = (sysId) => {
    const out = _celestials(sysId);
    const lm = G.landmarks[sysId];
    if (lm) {
      const r = G.srand(G.hash('lm' + sysId));
      const a = r() * Math.PI * 2, d = 6 + r() * 8;
      out.push({ id: 'lm:' + sysId, kind: 'landmark', name: lm.name, ref: sysId, landmark: lm.id, pos: { x: Math.cos(a) * d, y: Math.sin(a) * d } });
    }
    return out;
  };

  const _starOf = G.starOf;
  G.starOf = (sysId) => {
    const st = _starOf(sysId);
    const pal = G.sectorOf(sysId).pal;
    if (pal && pal.star) { st.core = pal.star[0]; st.glow = pal.star[1]; }
    return st;
  };

  // ---- 안개 / 식별 ----
  G.ensureExplore = (s) => {
    if (!s) return s;
    s.explored = s.explored || {};
    s.knownCel = s.knownCel || {};
    s.foundLm = s.foundLm || {};
    s.foundPirate = s.foundPirate || {};
    if (s.standings) {
      if (s.standings.solgasi == null) s.standings.solgasi = -2;
      if (s.standings.cinder == null) s.standings.cinder = -2;
    }
    return s;
  };

  G.migrateExplore = (s) => {
    G.ensureExplore(s);
    if (s._fogMigrated) return s;
    const hasOld = s.visited && Object.keys(s.visited).length > 0;
    const locSys = s.loc && s.loc.sys;
    const started = !!(s.tut && (s.tut.done || s.tut.step > 0)) || (s.log && s.log.length > 1) || hasOld;
    if (started && Object.keys(s.explored).length === 0) {
      const mark = (id) => { if (G.systems[id]) s.explored[id] = 1; };
      Object.keys(s.visited || {}).forEach(k => {
        if (G.systems[k]) mark(k);
        const m = /^sys\|(.+)$/.exec(k);
        if (m) mark(m[1]);
        if (k.includes('|')) s.knownCel[k] = 1;
      });
      if (locSys) mark(locSys);
      Object.keys(s.hangars || {}).forEach(st => { const stn = G.stations[st]; if (stn) mark(stn.sys); });
      // 예전에 가 본 성계는 천체 이름도 그대로 두어, 갑자기 안개가 덮이지 않게 함
      Object.keys(s.explored).forEach(id => {
        G.celestials(id).forEach(c => { s.knownCel[id + '|' + c.id] = 1; });
        if (G.landmarks[id]) s.foundLm[id] = 1;
        const pir = G.regions[G.systems[id].region] && G.regions[G.systems[id].region].pirate;
        if (pir) s.foundPirate[pir] = 1;
      });
    }
    s._fogMigrated = 1;
    return s;
  };

  G.initExploreNew = (s) => {
    G.ensureExplore(s);
    const sys = G.stations[G.START_STATION].sys;
    s.explored = { [sys]: 1 };
    s.knownCel = { [sys + '|st:' + G.START_STATION]: 1 };
    s.foundLm = {};
    s.foundPirate = {};
    const pir = G.regions[G.systems[sys].region] && G.regions[G.systems[sys].region].pirate;
    if (pir) G.notePirate(s, pir);
    s._fogMigrated = 1;
    return s;
  };

  G.sysExplored = (s, id) => !!(s && s.explored && s.explored[id]);
  G.sysVisible = (s, id) => {
    if (G.sysExplored(s, id)) return true;
    const sys = G.systems[id]; if (!sys) return false;
    return (sys.links || []).some(l => G.sysExplored(s, l));
  };
  G.sysLabel = (s, id) => {
    const sys = G.systems[id]; if (!sys) return '미지 영역';
    return G.sysExplored(s, id) ? sys.name : '미지 영역';
  };
  G.revealSystem = (s, id) => {
    G.ensureExplore(s);
    if (!G.systems[id] || s.explored[id]) return false;
    s.explored[id] = 1;
    const pir = G.regions[G.systems[id].region] && G.regions[G.systems[id].region].pirate;
    if (pir) G.notePirate(s, pir);
    G.log(s, `${G.systems[id].name} 성계를 탐사 일지에 기록했습니다. (${G.sectorOf(id).name})`, 'good');
    return true;
  };
  G.isKnownCel = (s, sys, celId) => !!(s && s.knownCel && s.knownCel[sys + '|' + celId]);
  G.markKnownCel = (s, sys, celId) => {
    G.ensureExplore(s);
    const k = sys + '|' + celId;
    if (s.knownCel[k]) return false;
    s.knownCel[k] = 1;
    if (String(celId).indexOf('lm:') === 0) G.noteLandmark(s, sys);
    return true;
  };
  G.noteLandmark = (s, sys) => {
    G.ensureExplore(s);
    const lm = G.landmarks[sys]; if (!lm || s.foundLm[sys]) return false;
    s.foundLm[sys] = 1;
    G.log(s, `발견: ${lm.name} — ${lm.blurb}`, 'news');
    return true;
  };
  G.notePirate = (s, fac) => {
    G.ensureExplore(s);
    if (!fac || !G.factions[fac] || G.factions[fac].kind !== 'pirate' || s.foundPirate[fac]) return false;
    s.foundPirate[fac] = 1;
    G.log(s, `해적 문장을 기록했습니다: ${G.factions[fac].name}`, 'news');
    return true;
  };

  G.celTitle = (s, sys, cel) => {
    if (!cel) return '미확인 신호';
    const id = cel.id;
    if (!G.isKnownCel(s, sys, id)) return '미확인 신호';
    if (cel.kind === 'gate') {
      const dest = cel.ref;
      return G.sysExplored(s, dest) ? (`관문 (${G.systems[dest].name})`) : '관문 (미지)';
    }
    return cel.name;
  };
  G.entTitle = (s, sp, e, dist) => {
    if (!e) return '미확인 신호';
    if (e.kind === 'npc') {
      if ((dist == null || dist > 28000) && !G.isKnownCel(s, sp.sys, e.id)) return '미확인 함선';
      G.notePirate(s, e.faction);
      return e.name;
    }
    if (e.kind === 'roid' || e.kind === 'can' || e.kind === 'wreck' || e.kind === 'beacon') return e.name;
    // 기지·관문·행성 엔티티: 가까우면 식별
    const celId = e.kind === 'station' ? (e.ref ? 'st:' + e.ref : null)
      : e.kind === 'gate' ? (e.ref ? 'gt:' + (sp && sp.sys === e.ref ? e.ref : e.ref) : null)
      : null;
    // arrive already marks the current celestial. Local structure ents share the site.
    if (e.kind === 'station' || e.kind === 'gate' || e.kind === 'planet' || e.kind === 'landmark') {
      const key = e.kind === 'station' ? 'st:' + e.ref
        : e.kind === 'gate' ? 'gt:' + e.ref
        : e.kind === 'planet' ? e.id
        : e.id;
      if (dist != null && dist < 30000) G.markKnownCel(s, sp.sys, key);
      return G.celTitle(s, sp.sys, { id: key, kind: e.kind, name: e.name, ref: e.ref });
    }
    return e.name;
  };

  G.journal = (s) => {
    G.ensureExplore(s);
    const systems = Object.keys(s.explored).filter(id => G.systems[id]).sort((a, b) => (+a) - (+b)).map(id => ({
      id, name: G.systems[id].name, sector: G.sectorOf(id), sec: G.systems[id].sec, region: G.regions[G.systems[id].region],
    }));
    const landmarks = Object.keys(s.foundLm).filter(id => G.landmarks[id]).sort((a, b) => (+a) - (+b)).map(id => ({
      sys: id, sysName: G.systems[id] ? G.systems[id].name : id, lm: G.landmarks[id], sector: G.sectorOf(id),
    }));
    const pirates = Object.keys(s.foundPirate).filter(id => G.factions[id]).map(id => G.factions[id]);
    return { systems, landmarks, pirates };
  };

  // 해적 문장: 시드 고정 SVG (바깥 그림 없음)
  G.emblemSvg = (facId, size) => {
    size = size || 72;
    const f = G.factions[facId] || { color: '#888', name: facId };
    const col = f.color || '#888';
    const r = G.srand(G.hash('emb' + facId));
    const ink = '#1a1612', paper = '#14110e';
    const c2 = `rgba(255,255,255,0.18)`;
    let inner = '';
    const shield = `<path d="M${size * 0.5} ${size * 0.1} L${size * 0.86} ${size * 0.28} L${size * 0.8} ${size * 0.68} L${size * 0.5} ${size * 0.9} L${size * 0.2} ${size * 0.68} L${size * 0.14} ${size * 0.28} Z" fill="${paper}" stroke="${col}" stroke-width="3"/>`;
    if (facId === 'raven') {
      inner = `${shield}<path d="M${size * 0.5} ${size * 0.28} L${size * 0.68} ${size * 0.58} L${size * 0.5} ${size * 0.5} L${size * 0.32} ${size * 0.58} Z" fill="${col}"/>
        <path d="M${size * 0.38} ${size * 0.42} Q${size * 0.28} ${size * 0.55} ${size * 0.22} ${size * 0.4}" stroke="${col}" stroke-width="2" fill="none"/>
        <path d="M${size * 0.62} ${size * 0.42} Q${size * 0.72} ${size * 0.55} ${size * 0.78} ${size * 0.4}" stroke="${col}" stroke-width="2" fill="none"/>`;
    } else if (facId === 'void') {
      inner = `${shield}<circle cx="${size * 0.5}" cy="${size * 0.48}" r="${size * 0.16}" fill="none" stroke="${col}" stroke-width="2.5"/>
        <circle cx="${size * 0.5}" cy="${size * 0.48}" r="${size * 0.07}" fill="${col}"/>
        <path d="M${size * 0.5} ${size * 0.22} L${size * 0.5} ${size * 0.32} M${size * 0.5} ${size * 0.64} L${size * 0.5} ${size * 0.76}
                 M${size * 0.28} ${size * 0.36} L${size * 0.38} ${size * 0.42} M${size * 0.72} ${size * 0.36} L${size * 0.62} ${size * 0.42}" stroke="${col}" stroke-width="2"/>`;
    } else if (facId === 'solgasi') {
      inner = `${shield}<path d="M${size * 0.5} ${size * 0.22} L${size * 0.62} ${size * 0.48} L${size * 0.5} ${size * 0.74} L${size * 0.38} ${size * 0.48} Z" fill="${col}" opacity="0.9"/>
        <path d="M${size * 0.5} ${size * 0.3} L${size * 0.5} ${size * 0.18} M${size * 0.4} ${size * 0.4} L${size * 0.26} ${size * 0.32} M${size * 0.6} ${size * 0.4} L${size * 0.74} ${size * 0.32}" stroke="${col}" stroke-width="2"/>`;
    } else if (facId === 'cinder') {
      inner = `${shield}<rect x="${size * 0.34}" y="${size * 0.34}" width="${size * 0.32}" height="${size * 0.28}" fill="none" stroke="${col}" stroke-width="2.5"/>
        <path d="M${size * 0.3} ${size * 0.62} L${size * 0.7} ${size * 0.62} L${size * 0.64} ${size * 0.72} L${size * 0.36} ${size * 0.72} Z" fill="${col}"/>
        <circle cx="${size * 0.5}" cy="${size * 0.46}" r="${size * 0.06}" fill="${col}"/>`;
    } else {
      inner = `${shield}<circle cx="${size * 0.5}" cy="${size * 0.5}" r="${size * 0.16}" fill="${col}"/>`;
    }
    // 시드에 따른 작은 표식 — 문장마다 조금씩 다르게
    const dots = 2 + Math.floor(r() * 3);
    for (let i = 0; i < dots; i++) {
      const ang = r() * Math.PI * 2, rr = size * (0.3 + r() * 0.12);
      inner += `<circle cx="${(size * 0.5 + Math.cos(ang) * rr).toFixed(1)}" cy="${(size * 0.48 + Math.sin(ang) * rr).toFixed(1)}" r="1.6" fill="${c2}"/>`;
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="${f.name}">
      <rect width="100%" height="100%" fill="${ink}"/>${inner}</svg>`;
  };
})(typeof window !== 'undefined' ? (window.G = window.G || {}) : (globalThis.G = globalThis.G || {}));
