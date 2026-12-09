import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import esbuild from 'esbuild';

const ROOT = path.resolve(import.meta.dirname, '..');

async function loadTsModule(relPath) {
  const entry = path.join(ROOT, relPath);
  const res = await esbuild.build({
    entryPoints: [entry],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
    target: 'node20',
  });
  const code = res.outputFiles[0].text;
  const dataUrl = `data:text/javascript;base64,${Buffer.from(code, 'utf8').toString('base64')}`;
  return import(dataUrl);
}

test('V2 spatial layout: zero pegs on pet face, cannon mouth, or keyboard/mouse; elevated crown halo for 3D & tall hats', async () => {
  const phys = await loadTsModule('src/pachinkoPhysics.ts');
  const types = await loadTsModule('src/pachinkoTypes.ts');

  const sim = new phys.PachinkoSimulation(() => 0.42);
  // 2D none -> crown -> hat -> tall must strictly ascend (smaller Y), and NEVER enter face zone (>= 115px)
  const ys2d = ['none', 'crown', 'hat', 'tall'].map((tier) => {
    sim.resize(420, 440, tier, false);
    return sim.headHaloTopY;
  });
  assert.ok(ys2d[3] < ys2d[2] && ys2d[2] < ys2d[1] && ys2d[1] < ys2d[0], `Expected ascending halo Y: ${ys2d}`);
  assert.ok(ys2d[0] <= 86, `2D halo top should sit above head (<=86px), got ${ys2d[0]}`);

  // 3D cat halo must sit even higher above ears
  sim.resize(420, 440, 'none', true);
  assert.ok(sim.headHaloTopY <= 72, `3D cat halo top should sit above ears (<=72px), got ${sim.headHaloTopY}`);

  for (const board of types.PACHINKO_BOARDS) {
    sim.startNewRun(board.id, 5, false);
    assert.ok(sim.pegs.length >= 18, `Board ${board.id} should have >= 18 pegs`);
    assert.ok(sim.goldTotalInBoard >= 6, `Board ${board.id} should have >= 6 Gold targets`);
    for (const peg of sim.pegs) {
      // Zero pegs over keyboard & mouse (y <= 0.66 * h)
      assert.ok(peg.y <= sim.height * 0.66, `Peg y=${peg.y} intruded into keyboard/mouse zone on ${board.id}`);
      // Zero pegs in center pet face/body zone or blocking cannon mouth
      const inCenterColumn = peg.x > sim.width * 0.34 && peg.x < sim.width * 0.66;
      assert.equal(inCenterColumn, false, `Peg (${peg.x},${peg.y}) intruded into central pet/cannon corridor on ${board.id}`);
    }
  }
});

test('V2 gameplay mechanics: 1-bounce trajectory, immediate Midas transmutation, Twin-Star link, Crown Gate, Aurora Clear', async () => {
  const phys = await loadTsModule('src/pachinkoPhysics.ts');

  let seed = 1337;
  const rng = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const sim = new phys.PachinkoSimulation(rng);

  // 1. Accurate 1-bounce preview hits halo or peg
  sim.startNewRun('archway', 5, true);
  sim.setAimTarget(sim.headBumperX, sim.headHaloTopY);
  const traj = sim.computeAimTrajectory(30);
  assert.ok(traj.points.length >= 2);
  assert.ok(traj.hitPoint !== null, 'Expected trajectory preview to detect impact point');
  assert.ok(traj.bouncePoints.length >= 2, 'Expected 1-bounce reflection preview dots');

  // 2. Immediate Midas Touch transmutation on draft pick (fixes dead-code bug!)
  const goldBefore = sim.countRemainingGoldPegs();
  sim.draftOptions = [{ spec: { id: 'midas_touch', icon: '⭐', color: '#fbbf24', nameKey: '', descKey: '' }, nextLevel: 1 }];
  sim.phase = 'draft';
  assert.equal(sim.chooseDraftRelic('midas_touch'), true);
  assert.equal(sim.countRemainingGoldPegs(), goldBefore + 4, 'Midas Touch must immediately convert 4 live pegs to Gold');

  // 3. Head-bonk + Twin Split + Portal Loop
  sim.activeRelics.set('head_split', 1);
  sim.activeRelics.set('portal_loop', 1);
  sim.setAimTarget(sim.headBumperX, sim.headHaloTopY);
  assert.equal(sim.launchMarble(true), true);
  let sawBonk = false;
  let sawSplit = false;
  let sawPortal = false;
  for (let i = 0; i < 700; i++) {
    const evs = sim.step(1 / 60);
    for (const e of evs) {
      if (e.type === 'head_bonk') sawBonk = true;
      if (e.type === 'split') sawSplit = true;
      if (e.type === 'portal') sawPortal = true;
    }
    if (sim.phase === 'draft' || sim.phase === 'round_over') break;
  }
  assert.equal(sawBonk, true);
  assert.equal(sawSplit, true);
  assert.equal(sawPortal, true);

  // 4. Constellation board paired twin-star link
  sim.startNewRun('constellation', 5, false);
  const paired = sim.pegs.filter((p) => p.pairId === 1);
  assert.equal(paired.length, 2, 'Constellation board must have paired twin stars');

  // 5. Crown Vault x2 Golden Gate boost
  sim.startNewRun('crown_vault', 5, false);
  sim.setAimTarget(sim.width * 0.5, sim.gateY + 40);
  sim.launchMarble(false);
  let sawGateBoost = false;
  for (let i = 0; i < 60; i++) {
    const evs = sim.step(1 / 60);
    if (evs.some((e) => e.type === 'gate_boost')) sawGateBoost = true;
  }
  assert.equal(sawGateBoost, true, 'Crown Vault top gate must supercharge marbles passing through');
});

test('Skin Plaza HSL brightness guard, silent typing charge, theme unlocks & 9-locale parity', async () => {
  const types = await loadTsModule('src/pachinkoTypes.ts');

  // Dark coats & dark eyes must be lifted to luminous hues (never muddy dark brown/black!)
  const blackCatPal = types.resolvePaletteForTheme('skin_sync', {
    id: 'black',
    name: '小黑猫',
    isPlaza: false,
    is3d: true,
    primary: '#141314',
    secondary: '#1d1f24',
    glow: '#634126',
    headwearTier: 'none',
  });
  assert.notEqual(blackCatPal.primary, '#141314');
  assert.notEqual(blackCatPal.glow, '#634126');

  const st = types.normalizePachinkoPersisted(null);
  const r = types.applySilentTypingCharge(st, 300);
  assert.equal(r.gainedFocusMarbles, 2);
  assert.equal(r.gainedGoldMarbles, 2);

  const localesDir = path.join(ROOT, 'locales');
  const files = fs.readdirSync(localesDir).filter((f) => f.endsWith('.json'));
  assert.equal(files.length, 9);
  const enData = JSON.parse(fs.readFileSync(path.join(localesDir, 'en-US.json'), 'utf8'));
  const expectedKeys = Object.keys(enData.pachinko).sort();
  assert.ok(expectedKeys.length >= 60, `Expected >=60 pachinko i18n keys, got ${expectedKeys.length}`);
  for (const f of files) {
    const data = JSON.parse(fs.readFileSync(path.join(localesDir, f), 'utf8'));
    assert.deepEqual(Object.keys(data.pachinko || {}).sort(), expectedKeys, `${f} pachinko key mismatch`);
  }
});
