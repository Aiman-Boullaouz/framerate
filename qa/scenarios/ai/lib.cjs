function inPage([frames, stopOnKo]) {
  const g = window.__game;
  const KEYS = new Set(['U', 'D', 'L', 'R']);
  const bad = [];
  const nanPaths = [];
  const findNaN = (v, p) => {
    if (typeof v === 'number') { if (!Number.isFinite(v)) nanPaths.push(p); return; }
    if (v && typeof v === 'object') for (const k in v) findNaN(v[k], p + '.' + k);
  };
  const m = { frames: 0, stateFrames: {}, maxStateT: {}, rope: 0, ropeRun: 0, maxRopeRun: 0, stillRun: 0, maxStillRun: 0, maxStillAt: null, typingFrames: 0, typingMoveFrames: 0, koFrame: null, maxDist: 0, distSum: 0, farRun: 0, maxFarRun: 0 };
  let prev = null;
  const startEv = g.events().length;
  for (let i = 0; i < frames; i++) {
    const s = g.step(1, 1 / 60, { render: 'none' });
    m.frames++;
    const c = s.cpu, p = s.player, it = c.intent;
    findNaN(s, 'state');
    const len = Math.hypot(it.move.x, it.move.z);
    if (len > 1.003) bad.push(`f${s.frame} move len ${len}`);
    if (Object.keys(it).sort().join() !== 'codeKeys,jab,move,quickstep') bad.push(`f${s.frame} intent fields ${Object.keys(it)}`);
    for (const k of it.codeKeys) if (!KEYS.has(k)) bad.push(`f${s.frame} bad key ${k}`);
    for (const k of ['jab', 'quickstep']) if (typeof it[k] !== 'boolean') bad.push(`f${s.frame} ${k} not bool`);
    m.stateFrames[c.state] = (m.stateFrames[c.state] || 0) + 1;
    m.maxStateT[c.state] = Math.max(m.maxStateT[c.state] || 0, c.stateT);
    if (c.code.length) { m.typingFrames++; if (prev && Math.hypot(c.pos.x - prev.pos.x, c.pos.z - prev.pos.z) > 1e-3) m.typingMoveFrames++; }
    const rope = Math.max(Math.abs(c.pos.x), Math.abs(c.pos.z)) > 5.4 && Math.max(Math.abs(p.pos.x), Math.abs(p.pos.z)) < 4.5 && c.state !== "special";
    if (rope) { m.rope++; m.ropeRun++; m.maxRopeRun = Math.max(m.maxRopeRun, m.ropeRun); } else m.ropeRun = 0;
    const d = Math.hypot(p.pos.x - c.pos.x, p.pos.z - c.pos.z);
    m.distSum += d; m.maxDist = Math.max(m.maxDist, d);
    if (d > 3.5) { m.farRun++; m.maxFarRun = Math.max(m.maxFarRun, m.farRun); } else m.farRun = 0;
    if (c.state !== "special" && prev && Math.hypot(c.pos.x - prev.pos.x, c.pos.z - prev.pos.z) < 1e-3 && s.time.dt > 0) {
      m.stillRun++;
      if (m.stillRun > m.maxStillRun) { m.maxStillRun = m.stillRun; m.maxStillAt = { frame: s.frame, state: c.state, pos: c.pos }; }
    } else if (s.time.dt > 0) m.stillRun = 0;
    prev = c;
    if (s.phase === 'ko' && m.koFrame == null) { m.koFrame = i; if (stopOnKo) break; }
  }
  const ev = g.events().slice(startEv);
  const count = (n, f) => ev.filter((e) => e.name === n && (!f || f(e))).length;
  const cpuF = (e) => e.fighter === 'cpu';
  const cnt = {
    cpuJab: count('swing', (e) => e.fighter === 'cpu' && e.kind === 'jab'),
    cpuHits: count('hit', (e) => e.attacker === 'cpu'),
    playerHits: count('hit', (e) => e.attacker === 'player'),
    cpuQuickstep: count('quickstep', cpuF),
    cpuSideQs: count('quickstep', (e) => cpuF(e) && Math.abs(e.dir.x) > 0.5),
    cpuCodeKey: count('codeKey', cpuF),
    cpuCodeFail: count('codeFail', cpuF),
    cpuCodeFire: ev.filter((e) => e.name === 'codeFire' && cpuF(e)).map((e) => e.combo),
    cpuUlt: count('ultimateStart', cpuF),
    cpuComboEnd: count('comboEnd', cpuF) + count('ultimateEnd', cpuF),
    playerWhiffDodged: count('whiff', (e) => e.attacker === 'player' && e.dodged),
    playerWhiff: count('whiff', (e) => e.attacker === 'player'),
    playerSwing: count('swing', (e) => e.fighter === 'player'),
    cpuParry: count('parry', (e) => e.parrier === 'cpu'),
    playerParry: count('parry', (e) => e.parrier === 'player'),
    cpuCodeClear: count('codeClear', cpuF),
    ko: ev.filter((e) => e.name === 'ko').map((e) => e.winner),
  };
  m.avgDist = m.distSum / m.frames;
  delete m.distSum;
  return { m, cnt, bad: bad.slice(0, 20), badCount: bad.length, nan: [...new Set(nanPaths)].slice(0, 20), final: g.state() };
}

async function runAI(t, frames, { stopOnKo = false } = {}) {
  return t.page.evaluate(inPage, [frames, stopOnKo]);
}

module.exports = { runAI };
