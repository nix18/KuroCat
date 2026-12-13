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

test('Skin Plaza HSL brightness guard, silent typing charge, theme unlocks & 10-locale parity', async () => {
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
  assert.equal(files.length, 10);
  const enData = JSON.parse(fs.readFileSync(path.join(localesDir, 'en-US.json'), 'utf8'));
  const expectedKeys = Object.keys(enData.pachinko).sort();
  assert.ok(expectedKeys.length >= 75, `Expected >=75 pachinko i18n keys, got ${expectedKeys.length}`);
  for (const f of files) {
    const data = JSON.parse(fs.readFileSync(path.join(localesDir, f), 'utf8'));
    assert.deepEqual(Object.keys(data.pachinko || {}).sort(), expectedKeys, `${f} pachinko key mismatch`);
  }
});

test('V3 typing-linked pinball: keycap launch, paw flippers, tail whip, crystal chest, live gaze, 0-FPS sleep & Starlight Orbit tiers', async () => {
  const phys = await loadTsModule('src/pachinkoPhysics.ts');
  const types = await loadTsModule('src/pachinkoTypes.ts');

  const sim = new phys.PachinkoSimulation(() => 0.42);
  sim.setPlayMode('companion');
  sim.startNewRun('archway', 5, false);
  assert.equal(sim.isVisuallyIdle(), true, 'Fresh companion board with 0 marbles must be visually idle for 0-FPS sleep');
  assert.equal(sim.getFocusMarbleNormalized(), null);

  // 1. Keycap upward launch + live gaze tracking
  assert.equal(sim.launchFromKeycap(0.28, false, false), true);
  assert.equal(sim.marbles.length, 1);
  assert.equal(sim.isVisuallyIdle(), false);
  const gaze = sim.getFocusMarbleNormalized();
  assert.ok(gaze && gaze.nx > 0 && gaze.nx < 1 && gaze.ny > 0 && gaze.ny < 1, 'Expected valid normalized marble gaze');

  // 2. Left Paw Flipper saves a falling marble on the left flank
  sim.marbles[0].x = sim.leftFlipperX + 22;
  sim.marbles[0].y = sim.flipperY - 4;
  sim.marbles[0].vy = 220;
  const flipEvs = sim.applyTypingImpulse(1.0, 0.25, true, '#7dd3fc');
  assert.ok(flipEvs.some((e) => e.type === 'flipper_save'), 'Left-half keystroke must trigger Left Paw Flipper save');
  assert.ok(sim.marbles[0].vy < -300, 'Flipper save must launch marble sharply upward');

  // 3. Sustained fast typing (>=5 CPS) triggers Typing Flow FEVER x2
  let sawTypingFever = false;
  for (let i = 0; i < 18; i++) {
    const evs = sim.applyTypingImpulse(2.0 + i * 0.12, 0.2 + (i % 5) * 0.14, i % 2 === 0, '#7dd3fc');
    if (evs.some((e) => e.type === 'typing_fever')) sawTypingFever = true;
  }
  assert.equal(sawTypingFever, true, 'Sustained >=5 CPS typing must trigger Typing Flow FEVER');
  assert.ok(sim.feverTimer > 0);

  // 4. Third-Hand Tail-Whip supercharges low marble into Tail-Crit Orb
  sim.marbles[0].y = sim.height * 0.65;
  sim.marbles[0].tailCrit = false;
  const tailEvs = sim.triggerTailWhip(0.75);
  assert.ok(tailEvs.some((e) => e.type === 'tail_whip'));
  assert.equal(sim.marbles[0].tailCrit, true, 'Tail-Whip must supercharge low marble into Tail-Crit');

  // 5. Starlight Crystal Chest cracks after taking 3 damage (Tail-Crit deals 2 dmg!)
  sim.chest.hp = 2;
  sim.chest.cracked = false;
  sim.chest.hitCooldown = 0;
  sim.marbles[0].x = sim.chest.x;
  sim.marbles[0].y = sim.chest.y + sim.chest.r + sim.marbles[0].r - 2;
  sim.marbles[0].vx = 0;
  sim.marbles[0].vy = -260;
  const chestEvs = sim.step(1 / 60);
  assert.ok(chestEvs.some((e) => e.type === 'chest_cracked'), 'Tail-Crit hit on 2-HP Crystal Chest must crack it');
  assert.equal(sim.chest.cracked, true);

  // 6. Wearable Starlight Orbit tier progression (0 -> 1 -> 2 -> 3 -> 4) & persistence normalization
  assert.equal(types.computeStarOrbitTier(0, 0, 0, 0), 0);
  assert.equal(types.computeStarOrbitTier(800, 0, 2, 0), 1);
  assert.equal(types.computeStarOrbitTier(3000, 1, 4, 1), 2);
  assert.equal(types.computeStarOrbitTier(9000, 2, 8, 3), 3);
  assert.equal(types.computeStarOrbitTier(20000, 5, 10, 5), 4);
  const norm = types.normalizePachinkoPersisted({ totalScore: 3200, wearStarOrbit: true, playMode: 'companion' });
  assert.equal(norm.starOrbitTier, 2);
  assert.equal(norm.wearStarOrbit, true);
  assert.equal(norm.playMode, 'companion');

  // 7. Mouse lower-threshold trigger weights (3 clicks = 1 companion starball, 4x silent gold charge)
  assert.equal(types.KEYS_PER_COMPANION_LAUNCH / types.MOUSE_CLICK_COMPANION_WEIGHT, 3);
  assert.ok(types.MOUSE_CLICK_CHARGE_WEIGHT >= 4);
  const after30Clicks = types.applySilentTypingCharge(types.normalizePachinkoPersisted({}), 30 * types.MOUSE_CLICK_CHARGE_WEIGHT);
  assert.equal(after30Clicks.gainedGoldMarbles, 1, '30 mouse clicks must silently charge 1 Gold Marble');

  // 8. Optional MCP / AI synthetic key trigger defaults true & persists false cleanly
  assert.equal(types.normalizePachinkoPersisted({}).mcpTrigger, true);
  assert.equal(types.normalizePachinkoPersisted({ mcpTrigger: false }).mcpTrigger, false);

  // 9. Overflow-safe score arithmetic & locale-aware automatic unit scaling
  assert.equal(types.formatPachinkoScore(0, 'zh-CN'), '0');
  assert.equal(types.formatPachinkoScore(-42, 'zh-CN'), '0');
  assert.equal(types.formatPachinkoScore(NaN, 'en-US'), '0');
  assert.equal(types.formatPachinkoScore(9999, 'zh-CN'), '9999');
  assert.equal(types.formatPachinkoScore(9999, 'en-US'), '9999');
  assert.equal(types.formatPachinkoScore(10000, 'zh-CN'), '1万');
  assert.equal(types.formatPachinkoScore(12540, 'zh-CN'), '1.25万');
  assert.equal(types.formatPachinkoScore(123456, 'zh-CN'), '12.3万');
  assert.equal(types.formatPachinkoScore(99_995_000, 'zh-CN'), '1亿');
  assert.equal(types.formatPachinkoScore(128_000_000, 'zh-CN'), '1.28亿');
  assert.equal(types.formatPachinkoScore(128_000_000, 'zh-TW'), '1.28億');
  assert.equal(types.formatPachinkoScore(128_000_000, 'ja-JP'), '1.28億');
  assert.equal(types.formatPachinkoScore(128_000_000, 'ko-KR'), '1.28억');
  assert.equal(types.formatPachinkoScore(999_999_999_999, 'zh-CN'), '1兆');
  assert.equal(types.formatPachinkoScore(10000, 'en-US'), '10K');
  assert.equal(types.formatPachinkoScore(12540, 'en-US'), '12.5K');
  assert.equal(types.formatPachinkoScore(999_500, 'en-US'), '1M');
  assert.equal(types.formatPachinkoScore(1_250_000, 'en-US'), '1.25M');
  assert.equal(types.formatPachinkoScore(999_999_999, 'en-US'), '1B');
  assert.equal(types.formatPachinkoScore(1_500_000_000_000, 'en-US'), '1.5T');
  assert.equal(types.formatPachinkoScore(types.MAX_PACHINKO_SCORE, 'zh-CN'), '9007兆');
  assert.equal(types.formatPachinkoScore(types.MAX_PACHINKO_SCORE, 'en-US'), '9.01Qa');
  assert.equal(types.formatPachinkoScore(Infinity, 'en-US'), '9.01Qa');
  assert.equal(types.addPachinkoScore(types.MAX_PACHINKO_SCORE - 10, 50), types.MAX_PACHINKO_SCORE);
  assert.equal(
    types.normalizePachinkoPersisted({ highScore: 5_000_000_000, totalScore: 12_000_000_000 }).highScore,
    5_000_000_000,
  );
});

test('Regression guards: eligible-only relic drafts, companion idle-sleep snapshot flush & Starlight Orbit unlock sync', async () => {
  const phys = await loadTsModule('src/pachinkoPhysics.ts');
  const types = await loadTsModule('src/pachinkoTypes.ts');

  // 1. Relic draft must NEVER exceed MAX_ACTIVE_RELICS (3) or offer Lv.3 maxed relics
  const sim = new phys.PachinkoSimulation(() => 0.37);
  sim.startNewRun('archway', 5, false);
  sim.activeRelics.set('chain_bolt', 3); // already maxed
  sim.activeRelics.set('head_split', 1); // eligible
  sim.activeRelics.set('midas_touch', 2); // eligible

  assert.equal(sim.openDraft(), true, 'Expected draft with 2 eligible upgrades to open');
  assert.equal(sim.phase, 'draft');
  assert.equal(sim.draftOptions.length, 2, 'Draft must offer only the 2 eligible relics instead of overflowing');
  const ids2 = sim.draftOptions.map((o) => o.spec.id).sort();
  assert.deepEqual(ids2, ['head_split', 'midas_touch']);
  assert.equal(sim.chooseDraftRelic('midas_touch'), true);
  assert.equal(sim.activeRelics.size, 3);
  assert.equal(sim.getRelicLevel('midas_touch'), 3);

  // Only 1 eligible upgrade left (head_split Lv.1 -> Lv.2)
  assert.equal(sim.openDraft(), true);
  assert.equal(sim.draftOptions.length, 1);
  assert.equal(sim.draftOptions[0].spec.id, 'head_split');
  assert.equal(sim.draftOptions[0].nextLevel, 2);

  // Max all 3 active relics -> exhausted upgrade pool must skip draft cleanly & keep aiming/rebuilding board
  sim.activeRelics.set('head_split', 3);
  sim.phase = 'aiming';
  assert.equal(sim.openDraft(), false, 'Exhausted relic pool must not open an empty/invalid draft');
  assert.equal(sim.draftOptions.length, 0);
  assert.equal(sim.phase, 'aiming');

  // Step through a ball drain on a board-clear with exhausted relics -> rebuilds board without entering draft
  sim.pendingBoardClear = true;
  sim.ballsFiredInRun = 1;
  sim.marblesLeft = 2;
  sim.marbles = [{
    id: 99, x: 100, y: sim.height + 30, vx: 0, vy: 200, r: 8,
    isGold: false, gateBoosted: false, tailCrit: false, fromTyping: false,
    isSplit: false, portalUses: 99, hitCount: 2, stallTime: 0, flightScore: 0, trail: [],
  }];
  const drainEvs = sim.step(1 / 60);
  assert.equal(drainEvs.some((e) => e.type === 'draft_ready'), false);
  assert.equal(sim.phase, 'aiming');
  assert.equal(sim.activeRelics.size, 3);

  // 1b. Companion launches & tail-whip spawns must track per-marble flightScore and never inflate corner bonus or bestSingleBall
  const compSim = new phys.PachinkoSimulation(() => 0.42);
  compSim.setPlayMode('companion');
  compSim.startNewRun('archway', 5, false);
  assert.equal(compSim.launchFromKeycap(0.3, false, false), true);
  // Flight 1 scores 865 pts and exits
  compSim.marbles[0].flightScore = 865;
  compSim.score = 865;
  compSim.ballScore = 865;
  compSim.bestRunBallScore = 865;
  compSim.marbles = [];
  // Flight 2 launches, hits nothing, and drops straight into the left corner pocket
  assert.equal(compSim.launchFromKeycap(0.25, false, false), true);
  assert.equal(compSim.marbles[0].flightScore, 0);
  assert.equal(compSim.ballScore, 0);
  compSim.marbles[0].x = compSim.width * 0.1;
  compSim.marbles[0].y = compSim.height + 24;
  compSim.marbles[0].vy = 220;
  compSim.marbles[0].portalUses = 99;
  const cornerEvs = compSim.step(1 / 60);
  const bucketEv = cornerEvs.find((e) => e.type === 'bucket_bonus');
  assert.ok(bucketEv, 'Expected corner pocket bonus event');
  assert.equal(bucketEv.points, 60, 'Zero-hit companion flight must only earn flat 60-pt corner bonus, not 25% of prior flights');
  assert.equal(compSim.bestRunBallScore, 865, 'bestSingleBall must stay at single-flight max (865), not accumulate session total');
  // Tail-whip spawn on empty companion board also starts with flightScore=0
  compSim.tailWhipCooldown = 0;
  compSim.ballScore = 500;
  compSim.triggerTailWhip(0.75);
  assert.equal(compSim.marbles.length, 1);
  assert.equal(compSim.marbles[0].flightScore, 0);
  assert.equal(compSim.ballScore, 0);

  // 2. Companion idle-sleep must publish flushed progress before pausing rAF so later typing charges never wipe score,
  //    and crossing an orbit milestone must forward the upgraded tier to onWearStarOrbitChange + snapshot.
  const prevWindow = globalThis.window;
  const prevDocument = globalThis.document;
  const prevRaf = globalThis.requestAnimationFrame;
  const prevCaf = globalThis.cancelAnimationFrame;
  const prevPerf = globalThis.performance;

  let fakeNow = 1000;
  let nextRafId = 1;
  const rafQueue = new Map();
  const makeClassList = () => {
    const set = new Set();
    return {
      add: (...c) => c.forEach((x) => set.add(x)),
      remove: (...c) => c.forEach((x) => set.delete(x)),
      toggle: (c, force) => (force === undefined ? (set.has(c) ? set.delete(c) : set.add(c)) : (force ? set.add(c) : set.delete(c))),
      contains: (c) => set.has(c),
    };
  };
  const makeEl = () => ({
    classList: makeClassList(),
    style: {},
    dataset: {},
    textContent: '',
    title: '',
    disabled: false,
    width: 420,
    height: 440,
    parentElement: { getBoundingClientRect: () => ({ width: 420, height: 440, left: 0, top: 0 }), appendChild: () => {} },
    getBoundingClientRect: () => ({ width: 420, height: 440, left: 0, top: 0 }),
    addEventListener: () => {},
    removeEventListener: () => {},
    setAttribute: () => {},
    appendChild: () => {},
    remove: () => {},
    getContext: () =>
      new Proxy(
        {
          createLinearGradient: () => ({ addColorStop: () => {} }),
          createRadialGradient: () => ({ addColorStop: () => {} }),
          measureText: (s) => ({ width: String(s).length * 7 }),
        },
        {
          get(target, prop) {
            if (prop in target) return target[prop];
            return () => {};
          },
        },
      ),
  });

  try {
    globalThis.performance = { now: () => fakeNow };
    globalThis.requestAnimationFrame = (cb) => {
      const id = nextRafId++;
      rafQueue.set(id, cb);
      return id;
    };
    globalThis.cancelAnimationFrame = (id) => {
      rafQueue.delete(id);
    };
    globalThis.document = { createElement: () => makeEl() };
    globalThis.window = {
      innerWidth: 420,
      innerHeight: 440,
      devicePixelRatio: 1,
      addEventListener: () => {},
      removeEventListener: () => {},
      setTimeout: () => 1,
      clearTimeout: () => {},
    };

    const overlayMod = await loadTsModule('src/pachinkoOverlay.ts');
    const canvas = makeEl();
    const barEl = makeEl();
    const modalEl = makeEl();

    let hostPersisted = types.normalizePachinkoPersisted({ playMode: 'companion', totalScore: 760, bestCombo: 2 });
    const orbitSyncCalls = [];
    const snapshots = [];

    const ctrl = new overlayMod.PachinkoOverlayController(canvas, barEl, modalEl, hostPersisted, {
      onSnapshotChange(snap) {
        hostPersisted = types.normalizePachinkoPersisted(snap);
        snapshots.push(snap);
      },
      onExitRequested() {},
      onTriggerPetReaction() {},
      onWearStarOrbitChange(wear, tier) {
        orbitSyncCalls.push({ wear, tier });
      },
      getCharacterTheme: () => ({
        id: 'black', name: 'Black', isPlaza: false, is3d: false,
        primary: '#7dd3fc', secondary: '#c4b5fd', glow: '#38bdf8', headwearTier: 'none',
      }),
      isSoundMuted: () => true,
      getSoundVolume: () => 0,
    });

    ctrl.start();
    // Press 12 keys to launch a companion starball
    for (let i = 0; i < types.KEYS_PER_COMPANION_LAUNCH; i++) {
      ctrl.onGlobalKeyDown({ vk: 65 + i, keyNormX: 0.3, isLeftHalf: true, isTailKey: false, isEnterOrSpace: false });
    }
    // Step simulation frames until ball scores and board returns to idle, then sleep (1.5s)
    // Guarantee non-zero companion score crossing the 800-point Lv.1 Starlight Orbit threshold
    ctrl.sim.score += 60;
    ctrl.sim.pegsHitInRun += 2;
    ctrl.sim.marbles = [];
    ctrl.sim.particles = [];
    ctrl.sim.floatingTexts = [];
    ctrl.sim.lightningArcs = [];
    ctrl.sim.shockwaves = [];
    ctrl.sim.keyRipples = [];
    ctrl.sim.headBumperBounce = 0;
    ctrl.sim.leftFlipperSwing = 0;
    ctrl.sim.rightFlipperSwing = 0;
    ctrl.sim.tailWhipArcLife = 0;
    ctrl.sim.shakeTimer = 0;
    ctrl.sim.catcherFlash = 0;
    ctrl.sim.gateFlash = 0;
    ctrl.sim.chest.flash = 0;
    ctrl.sim.feverTimer = 0;

    let steps = 0;
    while (rafQueue.size > 0 && steps < 400) {
      const entries = Array.from(rafQueue.entries());
      rafQueue.clear();
      fakeNow += 40;
      for (const [, cb] of entries) cb(fakeNow);
      steps++;
    }

    assert.ok(hostPersisted.totalScore >= 820, `Idle sleep must publish flushed score to host, got ${hostPersisted.totalScore}`);
    assert.equal(hostPersisted.starOrbitTier, 1, 'Crossing 800 totalScore must persist Starlight Orbit Lv.1');
    assert.ok(orbitSyncCalls.some((c) => c.wear === true && c.tier === 1), 'onWearStarOrbitChange must receive upgraded tier=1');

    // Simulate next real key after idle sleep calling recordPachinkoTypingCharge() -> applyPersistedState()
    const charged = types.applySilentTypingCharge(hostPersisted, 1).next;
    ctrl.applyPersistedState(charged);
    assert.ok(ctrl.getSnapshot().totalScore >= 820, 'Post-idle key must NOT wipe flushed companion score');

    // 3. Companion auto_relic discovered with zero remaining score/peg/clear deltas must STILL persist discoveredRelics
    ctrl.sim.activeRelics.set('prism_echo', 1);
    ctrl.handleEvents([{ type: 'auto_relic', relicId: 'prism_echo', relicLevel: 1 }]);
    assert.ok(
      hostPersisted.discoveredRelics.includes('prism_echo'),
      'Zero-delta auto_relic must still persist newly discovered relic into discoveredRelics',
    );

    // 4. Manual Focus mode: board_clear replenishes focusMarbles, and Focus exhaustion on tryLaunch commits run stats!
    const focusHost = types.normalizePachinkoPersisted({
      playMode: 'manual',
      ruleMode: 'focus',
      focusMarbles: 0,
      totalScore: 0,
      highScore: 0,
    });
    let focusLatest = focusHost;
    const focusCtrl = new overlayMod.PachinkoOverlayController(makeEl(), makeEl(), makeEl(), focusHost, {
      onSnapshotChange(snap) {
        focusLatest = types.normalizePachinkoPersisted(snap);
      },
      onExitRequested() {},
      onTriggerPetReaction() {},
      getCharacterTheme: () => ({
        id: 'black', name: 'Black', isPlaza: false, is3d: false,
        primary: '#7dd3fc', secondary: '#c4b5fd', glow: '#38bdf8', headwearTier: 'none',
      }),
      isSoundMuted: () => true,
      getSoundVolume: () => 0,
    });
    focusCtrl.start();
    // Board clear in Focus mode must grant +1 focusMarble to match sim.marblesLeft += 1
    focusCtrl.handleEvents([{ type: 'board_clear', points: 500 }]);
    assert.equal(focusLatest.focusMarbles, 1, 'board_clear in Focus mode must replenish +1 focusMarble');
    // Force Focus balance to 0 while run has uncommitted 860 pts and attempt to launch -> must commit run stats!
    focusCtrl.persisted.focusMarbles = 0;
    focusCtrl.sim.phase = 'aiming';
    focusCtrl.sim.marblesLeft = 1;
    focusCtrl.sim.ballsFiredInRun = 2;
    focusCtrl.sim.score = 860;
    focusCtrl.sim.boardsClearedInRun = 1;
    focusCtrl.tryLaunch();
    assert.equal(focusCtrl.sim.phase, 'round_over');
    assert.equal(focusLatest.totalScore, 860, 'Focus exhaustion must commit run score instead of dropping it');
    assert.equal(focusLatest.highScore, 860);
    assert.equal(focusLatest.boardsCleared, 1);
    focusCtrl.dispose();

    // 5. Chain Bolt secondary hits must attribute points to the originating marble's flightScore (without recursing)
    const boltSim = new phys.PachinkoSimulation(() => 0.42);
    boltSim.setPlayMode('companion');
    boltSim.startNewRun('archway', 5, false);
    boltSim.activeRelics.set('chain_bolt', 1);
    assert.equal(boltSim.launchFromKeycap(0.3, false, false), true);
    const targetPeg = boltSim.pegs.find((p) => p.kind === 'normal' && !p.hit);
    assert.ok(targetPeg);
    const boltMarble = boltSim.marbles[0];
    boltMarble.hitCount = 2; // next peg hit will be hitCount === 3 -> triggers Chain Bolt!
    boltMarble.x = targetPeg.x;
    boltMarble.y = targetPeg.y + targetPeg.r + boltMarble.r - 1;
    boltMarble.vx = 0;
    boltMarble.vy = -120;
    const boltEvs = boltSim.step(1 / 60);
    assert.ok(boltEvs.some((e) => e.type === 'lightning'), '3rd peg hit with chain_bolt must trigger lightning');
    assert.equal(
      boltMarble.flightScore,
      boltSim.score,
      'Chain Bolt secondary hit points must be attributed to originating marble flightScore',
    );
    assert.equal(boltSim.bestRunBallScore, boltSim.score);

    // 6. Restarting a live Companion run before the 1.5s idle flush must still persist earned score & pegs
    const restartHost = types.normalizePachinkoPersisted({ playMode: 'companion', totalScore: 0, totalPegsHit: 0 });
    let restartLatest = restartHost;
    const restartCtrl = new overlayMod.PachinkoOverlayController(makeEl(), makeEl(), makeEl(), restartHost, {
      onSnapshotChange(snap) {
        restartLatest = types.normalizePachinkoPersisted(snap);
      },
      onExitRequested() {},
      onTriggerPetReaction() {},
      getCharacterTheme: () => ({
        id: 'black', name: 'Black', isPlaza: false, is3d: false,
        primary: '#7dd3fc', secondary: '#c4b5fd', glow: '#38bdf8', headwearTier: 'none',
      }),
      isSoundMuted: () => true,
      getSoundVolume: () => 0,
    });
    restartCtrl.start();
    restartCtrl.sim.score = 100;
    restartCtrl.sim.pegsHitInRun = 1;
    restartCtrl.beginFreshRun();
    restartCtrl.emitSnapshot();
    restartCtrl.stop();
    assert.equal(restartLatest.totalScore, 100, 'Restarting before idle flush must preserve earned score');
    assert.equal(restartLatest.totalPegsHit, 1, 'Restarting before idle flush must preserve earned peg hits');
    restartCtrl.dispose();

    // 7. Replenishing Focus balance via applyPersistedState while showing empty-Focus modal must switch primary CTA from Switch-to-Casual to Play-Again
    const createdBtns = [];
    const origCreateEl = globalThis.document.createElement;
    globalThis.document.createElement = (tag) => {
      const el = origCreateEl(tag);
      el._listeners = {};
      el.addEventListener = (ev, fn) => {
        el._listeners[ev] = fn;
      };
      if (tag === 'button') createdBtns.push(el);
      return el;
    };
    const refillHost = types.normalizePachinkoPersisted({ playMode: 'manual', ruleMode: 'focus', focusMarbles: 0 });
    let refillLatest = refillHost;
    const refillCtrl = new overlayMod.PachinkoOverlayController(makeEl(), makeEl(), makeEl(), refillHost, {
      onSnapshotChange(snap) {
        refillLatest = types.normalizePachinkoPersisted(snap);
      },
      onExitRequested() {},
      onTriggerPetReaction() {},
      getCharacterTheme: () => ({
        id: 'black', name: 'Black', isPlaza: false, is3d: false,
        primary: '#7dd3fc', secondary: '#c4b5fd', glow: '#38bdf8', headwearTier: 'none',
      }),
      isSoundMuted: () => true,
      getSoundVolume: () => 0,
    });
    refillCtrl.start();
    assert.equal(refillCtrl.sim.phase, 'round_over');
    createdBtns.length = 0;
    refillCtrl.applyPersistedState(types.normalizePachinkoPersisted({ ...refillHost, focusMarbles: 1 }));
    const playAgainBtn = createdBtns.find((b) => b.className === 'pachinko-primary-btn');
    assert.ok(playAgainBtn, 'Replenishing focusMarbles from 0 -> 1 must re-render primary modal button');
    playAgainBtn._listeners.click({ stopPropagation() {} });
    assert.equal(refillLatest.ruleMode, 'focus', 'Clicking refreshed primary button must stay in Focus mode, not switch to Casual');
    assert.equal(refillCtrl.sim.phase, 'aiming', 'Clicking refreshed primary button must start a fresh Focus run');
    assert.equal(refillCtrl.sim.marblesLeft, 1);
    refillCtrl.dispose();
    globalThis.document.createElement = origCreateEl;

    // Regression: mergePachinkoPersisted guards against unhydrated defaults while honoring hydrated edits.
    const rich = types.normalizePachinkoPersisted({
      ruleMode: 'focus',
      playMode: 'manual',
      boardId: 'crown_vault',
      themeId: 'sakura',
      highScore: 3400,
      bestCombo: 12,
      totalScore: 5200,
      boardsCleared: 3,
      focusMarbles: 12,
      chargedGoldMarbles: 3,
      starOrbitTier: 3,
      wearStarOrbit: true,
      mcpTrigger: false,
      discoveredRelics: ['chain_bolt', 'prism_echo'],
    });
    const unhydrated = types.normalizePachinkoPersisted(null);
    const mergedDefault = types.mergePachinkoPersisted(rich, unhydrated);
    assert.equal(mergedDefault.totalScore, 5200);
    assert.equal(mergedDefault.starOrbitTier, 3);
    assert.equal(mergedDefault.wearStarOrbit, true);
    assert.equal(mergedDefault.ruleMode, 'focus');
    assert.equal(mergedDefault.playMode, 'manual');
    assert.equal(mergedDefault.focusMarbles, 12);
    assert.equal(mergedDefault.mcpTrigger, false);

    const hydratedUpdate = types.normalizePachinkoPersisted({
      ...rich,
      ruleMode: 'casual',
      wearStarOrbit: false,
      mcpTrigger: true,
      focusMarbles: 10,
      totalScore: 5500,
      discoveredRelics: ['midas_touch'],
    });
    const mergedHydrated = types.mergePachinkoPersisted(rich, hydratedUpdate);
    assert.equal(mergedHydrated.totalScore, 5500);
    assert.equal(mergedHydrated.ruleMode, 'casual');
    assert.equal(mergedHydrated.wearStarOrbit, false);
    assert.equal(mergedHydrated.mcpTrigger, true);
    assert.equal(mergedHydrated.focusMarbles, 10);
    assert.equal(mergedHydrated.discoveredRelics.length, 3);

    // Regression: pending Prism Echo on the final manual marble must settle BEFORE round_over commits stats.
    let echoSnap = types.normalizePachinkoPersisted({ playMode: 'manual', ruleMode: 'casual' });
    const echoCtrl = new overlayMod.PachinkoOverlayController(makeEl(), makeEl(), makeEl(), echoSnap, {
      onSnapshotChange(snap) {
        echoSnap = types.normalizePachinkoPersisted(snap);
      },
      onExitRequested() {},
      onTriggerPetReaction() {},
      getCharacterTheme: () => ({
        id: 'black', name: 'Black', isPlaza: false, is3d: false,
        primary: '#7dd3fc', secondary: '#c4b5fd', glow: '#38bdf8', headwearTier: 'none',
      }),
      isSoundMuted: () => true,
      getSoundVolume: () => 0,
    });
    echoCtrl.start();
    echoCtrl.sim.activeRelics.set('prism_echo', 2);
    echoCtrl.sim.marblesLeft = 1;
    assert.equal(echoCtrl.sim.launchMarble(false), true);
    const echoPeg = echoCtrl.sim.pegs.find((p) => p.kind === 'normal');
    assert.ok(echoPeg, 'expected normal peg for Prism Echo test');
    echoPeg.hit = true;
    echoPeg.echoTimer = 0.2;
    echoPeg.echoOwnerId = echoCtrl.sim.marbles[0].id;
    // Drain the final marble immediately while echoTimer is still pending.
    echoCtrl.sim.marbles[0].y = echoCtrl.sim.height + 50;
    const preEchoEvents = echoCtrl.sim.step(0.05);
    assert.equal(echoCtrl.sim.marbles.length, 0);
    assert.equal(echoCtrl.sim.phase, 'playing', 'must stay playing until pending Prism Echo resolves');
    assert.equal(echoCtrl.sim.isVisuallyIdle(), false, 'pending Prism Echo must block 0-FPS idle sleep');
    assert.ok(!preEchoEvents.some((e) => e.type === 'round_over'), 'must not emit round_over before Prism Echo settles');
    let settledEvents = [];
    for (let i = 0; i < 6 && echoCtrl.sim.phase !== 'round_over'; i++) {
      const evs = echoCtrl.sim.step(0.05);
      settledEvents = settledEvents.concat(evs);
      if (evs.length > 0) echoCtrl.handleEvents(evs);
    }
    assert.equal(echoCtrl.sim.phase, 'round_over');
    assert.ok(settledEvents.some((e) => e.type === 'round_over'));
    const finalScore = echoCtrl.sim.score;
    assert.ok(finalScore >= 50, `Prism Echo points should be awarded before round_over, got ${finalScore}`);
    assert.equal(echoSnap.totalScore, finalScore, 'committed totalScore must include pending Prism Echo points');
    assert.equal(echoSnap.highScore, finalScore, 'committed highScore must include pending Prism Echo points');
    // Stepping after round_over must never mutate score further.
    echoCtrl.sim.step(0.05);
    assert.equal(echoCtrl.sim.score, finalScore);
    echoCtrl.dispose();

    // Regression: abrupt stop() settles pending Prism Echo before flushing Companion progress.
    let stopSnap = types.normalizePachinkoPersisted({ playMode: 'companion', ruleMode: 'casual' });
    const stopCtrl = new overlayMod.PachinkoOverlayController(makeEl(), makeEl(), makeEl(), stopSnap, {
      onSnapshotChange(snap) {
        stopSnap = types.normalizePachinkoPersisted(snap);
      },
      onExitRequested() {},
      onTriggerPetReaction() {},
      getCharacterTheme: () => ({
        id: 'black', name: 'Black', isPlaza: false, is3d: false,
        primary: '#7dd3fc', secondary: '#c4b5fd', glow: '#38bdf8', headwearTier: 'none',
      }),
      isSoundMuted: () => true,
      getSoundVolume: () => 0,
    });
    stopCtrl.start();
    stopCtrl.sim.activeRelics.set('prism_echo', 1);
    const stopPeg = stopCtrl.sim.pegs.find((p) => p.kind === 'normal');
    stopPeg.hit = true;
    stopPeg.echoTimer = 0.22;
    stopCtrl.stop();
    assert.ok(stopSnap.totalScore >= 25, `stop() must settle pending Prism Echo before flushing, got ${stopSnap.totalScore}`);
    stopCtrl.dispose();

    // Regression: returning to a previously used older WebView profile preserves newer canonical balances.
    const profileAStale = types.normalizePachinkoPersisted({
      ruleMode: 'casual',
      playMode: 'companion',
      typingTotalKeys: 150,
      focusMarbles: 6,
      chargedGoldMarbles: 2,
      stateRevision: 2,
    });
    const canonicalProfileB = types.normalizePachinkoPersisted({
      ruleMode: 'focus',
      playMode: 'manual',
      typingTotalKeys: 300,
      focusMarbles: 7,
      chargedGoldMarbles: 3,
      stateRevision: 4,
    });
    const hydratedBackToA = types.mergePachinkoPersisted(profileAStale, canonicalProfileB);
    assert.equal(hydratedBackToA.typingTotalKeys, 300);
    assert.equal(hydratedBackToA.focusMarbles, 7);
    assert.equal(hydratedBackToA.chargedGoldMarbles, 3);
    assert.equal(hydratedBackToA.ruleMode, 'focus');
    assert.equal(hydratedBackToA.stateRevision, 4);
    const reverseBlocked = types.mergePachinkoPersisted(canonicalProfileB, profileAStale);
    assert.equal(reverseBlocked.focusMarbles, 7, 'older revision must not overwrite newer balances');
    assert.equal(reverseBlocked.chargedGoldMarbles, 3);
    // Also verify unversioned strictly-ahead protection (stateRevision = 0 on both).
    const unversionedMerged = types.mergePachinkoPersisted(
      types.normalizePachinkoPersisted({ typingTotalKeys: 300, focusMarbles: 7, chargedGoldMarbles: 3 }),
      types.normalizePachinkoPersisted({ typingTotalKeys: 150, focusMarbles: 6, chargedGoldMarbles: 2 }),
    );
    assert.equal(unversionedMerged.focusMarbles, 7);
    assert.equal(unversionedMerged.chargedGoldMarbles, 3);

    // Regression: mid-flight resize rescales all pegs (including gold targets) inside the new walls.
    const resizeSim = new phys.PachinkoSimulation(() => 0.42);
    resizeSim.setPlayMode('manual');
    resizeSim.resize(420, 440, 'none', false);
    resizeSim.startNewRun('archway', 5, false);
    assert.equal(resizeSim.launchMarble(false), true);
    const hitPegBefore = resizeSim.pegs.find((p) => p.kind === 'normal');
    hitPegBefore.hit = true;
    resizeSim.resize(260, 280, 'none', false);
    assert.equal(hitPegBefore.hit, true, 'mid-flight resize must preserve hit state');
    for (const peg of resizeSim.pegs) {
      assert.ok(
        peg.x - peg.r >= 10 && peg.x + peg.r <= 250,
        `peg (${peg.kind}) x=${peg.x} r=${peg.r} must stay inside shrunk 260px walls`,
      );
      assert.ok(
        peg.y - peg.r >= 24 && peg.y <= 280 - 46,
        `peg (${peg.kind}) y=${peg.y} r=${peg.r} must stay inside shrunk 280px height`,
      );
    }

    // Regression: Companion mode Prism Echo retains originating marble flightScore after marble drains.
    let compEchoSnap = types.normalizePachinkoPersisted({ playMode: 'companion', ruleMode: 'casual' });
    const compEchoCtrl = new overlayMod.PachinkoOverlayController(makeEl(), makeEl(), makeEl(), compEchoSnap, {
      onSnapshotChange(snap) {
        compEchoSnap = types.normalizePachinkoPersisted(snap);
      },
      onExitRequested() {},
      onTriggerPetReaction() {},
      getCharacterTheme: () => ({
        id: 'black', name: 'Black', isPlaza: false, is3d: false,
        primary: '#7dd3fc', secondary: '#c4b5fd', glow: '#38bdf8', headwearTier: 'none',
      }),
      isSoundMuted: () => true,
      getSoundVolume: () => 0,
    });
    compEchoCtrl.start();
    compEchoCtrl.sim.activeRelics.set('prism_echo', 1);
    assert.equal(compEchoCtrl.sim.launchFromKeycap(0.5, false, false), true);
    const flightMarble = compEchoCtrl.sim.marbles[0];
    // Simulate marble scoring 140 pts and arming a 25-pt Prism Echo right before draining.
    compEchoCtrl.sim.addRunScore(140, flightMarble);
    const compEchoPeg = compEchoCtrl.sim.pegs.find((p) => p.kind === 'normal');
    compEchoPeg.hit = true;
    compEchoPeg.echoTimer = 0.2;
    compEchoPeg.echoOwnerId = flightMarble.id;
    flightMarble.y = compEchoCtrl.sim.height + 50;
    compEchoCtrl.sim.step(0.05);
    assert.equal(compEchoCtrl.sim.marbles.length, 0);
    for (let i = 0; i < 6 && compEchoCtrl.sim.hasPendingPrismEcho(); i++) {
      compEchoCtrl.sim.step(0.05);
    }
    compEchoCtrl.sim.step(0.05);
    assert.equal(compEchoCtrl.sim.score, 165, 'Companion Prism Echo must award 25 pts to run score');
    assert.equal(compEchoCtrl.sim.bestRunBallScore, 165, 'Companion Prism Echo must credit drained marble bestRunBallScore');
    compEchoCtrl.stop();
    assert.equal(compEchoSnap.bestSingleBall, 165, 'persisted bestSingleBall must include post-drain Prism Echo');
    compEchoCtrl.dispose();

    // Regression: switching boards after the last marble drains while Prism Echo is pending defers rebuild until echo settles.
    let boardSwitchSnap = types.normalizePachinkoPersisted({ playMode: 'companion', ruleMode: 'casual', boardId: 'archway' });
    const boardSwitchCtrl = new overlayMod.PachinkoOverlayController(makeEl(), makeEl(), makeEl(), boardSwitchSnap, {
      onSnapshotChange(snap) {
        boardSwitchSnap = types.normalizePachinkoPersisted(snap);
      },
      onExitRequested() {},
      onTriggerPetReaction() {},
      getCharacterTheme: () => ({
        id: 'black', name: 'Black', isPlaza: false, is3d: false,
        primary: '#7dd3fc', secondary: '#c4b5fd', glow: '#38bdf8', headwearTier: 'none',
      }),
      isSoundMuted: () => true,
      getSoundVolume: () => 0,
    });
    boardSwitchCtrl.start();
    boardSwitchCtrl.sim.activeRelics.set('prism_echo', 1);
    assert.equal(boardSwitchCtrl.sim.launchFromKeycap(0.5, false, false), true);
    const bsMarble = boardSwitchCtrl.sim.marbles[0];
    boardSwitchCtrl.sim.addRunScore(185, bsMarble);
    const bsPeg = boardSwitchCtrl.sim.pegs.find((p) => p.kind === 'normal');
    bsPeg.hit = true;
    bsPeg.echoTimer = 0.2;
    bsPeg.echoOwnerId = bsMarble.id;
    bsMarble.y = boardSwitchCtrl.sim.height + 50;
    boardSwitchCtrl.sim.step(0.05);
    assert.equal(boardSwitchCtrl.sim.marbles.length, 0);
    assert.equal(boardSwitchCtrl.sim.hasPendingPrismEcho(), true);
    boardSwitchCtrl.setBoard('cascade');
    assert.equal(boardSwitchCtrl.sim.boardId, 'archway', 'board switch must wait for pending Prism Echo');
    assert.equal(boardSwitchCtrl.sim.pendingBoardId, 'cascade');
    for (let i = 0; i < 6 && boardSwitchCtrl.sim.hasPendingPrismEcho(); i++) {
      boardSwitchCtrl.sim.step(0.05);
    }
    boardSwitchCtrl.sim.step(0.05);
    assert.equal(boardSwitchCtrl.sim.boardId, 'cascade', 'deferred board switch must apply once Prism Echo settles');
    assert.equal(boardSwitchCtrl.sim.score, 210, 'board switch during pending echo must preserve 185 + 25 = 210 pts');
    assert.equal(boardSwitchCtrl.sim.bestRunBallScore, 210, 'board switch during pending echo must preserve best-ball 210');
    boardSwitchCtrl.stop();
    assert.equal(boardSwitchSnap.totalScore, 210);
    assert.equal(boardSwitchSnap.bestSingleBall, 210);
    boardSwitchCtrl.dispose();

    ctrl.dispose();
  } finally {
    globalThis.window = prevWindow;
    globalThis.document = prevDocument;
    globalThis.requestAnimationFrame = prevRaf;
    globalThis.cancelAnimationFrame = prevCaf;
    globalThis.performance = prevPerf;
  }
});

test('Codex sync guards: centralized fever trigger, Lv.1-3 portal_loop, companion drain pause & mode-switch finalize', async () => {
  const phys = await loadTsModule('src/pachinkoPhysics.ts');

  // 1. Non-peg hit (head bonk) crossing combo threshold 7 activates Fever immediately instead of skipping === check
  const feverSim = new phys.PachinkoSimulation(() => 0.42);
  feverSim.startNewRun('archway', 5, false);
  feverSim.phase = 'playing';
  feverSim.combo = 6;
  feverSim.marbles = [{
    id: 10,
    x: feverSim.headBumperX,
    y: feverSim.headBumperY - feverSim.headBumperR - 2,
    vx: 20,
    vy: 180,
    r: 7,
    isGold: false,
    gateBoosted: false,
    tailCrit: false,
    fromTyping: false,
    isSplit: false,
    portalUses: 0,
    hitCount: 6,
    stallTime: 0,
    flightScore: 0,
    trail: [],
  }];
  const bonkEvs = feverSim.step(1 / 60);
  assert.equal(feverSim.combo, 7, 'Head bonk should advance combo from 6 to 7');
  assert.ok(feverSim.feverTimer > 0, 'Crossing combo threshold via head bonk must trigger Fever');
  assert.ok(bonkEvs.some((e) => e.type === 'fever_start'), 'Must emit fever_start event');

  // 2. portal_loop scales returns across Lv.1-Lv.3 (Lv.2 permits exactly 2 returns, 3rd drain exits)
  const portalSim = new phys.PachinkoSimulation(() => 0.5);
  portalSim.startNewRun('archway', 5, false);
  portalSim.activeRelics.set('portal_loop', 2);
  portalSim.phase = 'playing';
  portalSim.marbles = [{
    id: 20,
    x: portalSim.width * 0.5,
    y: portalSim.height + 24,
    vx: 0,
    vy: 200,
    r: 7,
    isGold: false,
    gateBoosted: false,
    tailCrit: false,
    fromTyping: false,
    isSplit: false,
    portalUses: 0,
    hitCount: 1,
    stallTime: 0,
    flightScore: 0,
    trail: [],
  }];
  const p1 = portalSim.step(1 / 60);
  assert.ok(p1.some((e) => e.type === 'portal' && e.points > 0), 'Lv.2 portal_loop 1st drain should warp with bonus');
  assert.equal(portalSim.marbles.length, 1);
  assert.equal(portalSim.marbles[0].portalUses, 1);
  portalSim.marbles[0].y = portalSim.height + 24;
  const p2 = portalSim.step(1 / 60);
  assert.ok(p2.some((e) => e.type === 'portal' && e.points > 0), 'Lv.2 portal_loop 2nd drain should also warp');
  assert.equal(portalSim.marbles.length, 1);
  assert.equal(portalSim.marbles[0].portalUses, 2);
  portalSim.marbles[0].y = portalSim.height + 24;
  portalSim.step(1 / 60);
  assert.equal(portalSim.marbles.length, 0, 'Lv.2 portal_loop 3rd drain must exit marble');

  // 3. Companion pauses replacement launches & portal returns while pendingBoardClear drains
  const drainSim = new phys.PachinkoSimulation(() => 0.42);
  drainSim.setPlayMode('companion');
  drainSim.startNewRun('archway', 5, false);
  drainSim.activeRelics.set('portal_loop', 3);
  assert.equal(drainSim.launchFromKeycap(0.5, false, false), true);
  drainSim.pendingBoardClear = true;
  assert.equal(drainSim.launchFromKeycap(0.4, false, false), false, 'Must pause replacement launches while cleared board drains');
  drainSim.marbles[0].y = drainSim.height + 24;
  drainSim.step(1 / 60);
  assert.equal(drainSim.marbles.length, 0, 'Portal must not warp draining marble back onto an already-cleared board');
  assert.equal(drainSim.pendingBoardClear, false, 'Drained board must finish clearing and rebuild');
  assert.equal(drainSim.launchFromKeycap(0.5, false, false), true, 'Launches must resume cleanly after board rebuild');

  // 4. Switching from Manual draft (with pendingBoardClear=true) to Companion finalizes clear & remains launchable
  const switchSim = new phys.PachinkoSimulation(() => 0.42);
  switchSim.startNewRun('archway', 5, false);
  switchSim.pendingBoardClear = true;
  switchSim.phase = 'draft';
  switchSim.draftOptions = [];
  switchSim.setPlayMode('companion');
  assert.equal(switchSim.pendingBoardClear, false, 'Switching from draft to Companion must finalize pendingBoardClear');
  assert.equal(switchSim.phase, 'aiming');
  assert.equal(switchSim.launchFromKeycap(0.5, false, false), true, 'Companion must immediately accept launches after mode switch');
});
