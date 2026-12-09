import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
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
    plugins: [
      {
        name: 'webp-path-stub',
        setup(build) {
          build.onResolve({ filter: /^\.\/audio$/ }, () => ({
            path: 'audio-stub',
            namespace: 'audio-stub',
          }));
          build.onLoad({ filter: /.*/, namespace: 'audio-stub' }, () => ({
            contents: 'export const catAudio = { playAgentNotice() {} };',
            loader: 'js',
          }));
          build.onResolve({ filter: /\.(webp|mp3)(\?.*)?$/ }, (args) => ({
            path: path.resolve(args.resolveDir, args.path.replace(/\?.*$/, '')),
            namespace: 'webp-stub',
          }));
          build.onLoad({ filter: /.*/, namespace: 'webp-stub' }, (args) => ({
            contents: `export default ${JSON.stringify(args.path)};`,
            loader: 'js',
          }));
        },
      },
    ],
  });
  const code = res.outputFiles[0].text;
  const dataUrl = `data:text/javascript;base64,${Buffer.from(code, 'utf8').toString('base64')}`;
  return import(dataUrl);
}

function makeMockCtx() {
  const calls = [];
  const grad = { addColorStop() {} };
  const ctx = {
    globalAlpha: 1,
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    font: '12px sans-serif',
    save() { calls.push('save'); },
    restore() { calls.push('restore'); },
    translate() {},
    rotate() {},
    scale() {},
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    quadraticCurveTo() {},
    bezierCurveTo() {},
    arc() {},
    ellipse() {},
    rect() {},
    clip() {},
    fill() { calls.push('fill'); },
    stroke() { calls.push('stroke'); },
    fillRect() {},
    fillText() { calls.push('fillText'); },
    drawImage() { calls.push('drawImage'); },
    createLinearGradient() { return grad; },
    createRadialGradient() { return grad; },
  };
  return { ctx, calls };
}

function makeLayout(overrides = {}) {
  return {
    logicalW: 420,
    logicalH: 440,
    kbCenterX: 234,
    kbCenterY: 353,
    kbWidth: 266,
    kbHeight: 74,
    kbTiltRad: 0.06,
    mouseBtnX: 72,
    mouseBtnY: 322,
    cursor: { x: 260, y: 240 },
    mouseNX: 0.5,
    mouseLeft: false,
    mouseRight: false,
    mouseActiveAt: -10000,
    mouseClickAt: -10000,
    petEnergy: 0,
    privacyMode: false,
    privacyTypingAt: -10000,
    is108: false,
    keyboardLayout: '65',
    peekAmount: 0,
    ...overrides,
  };
}

test('CHIBI_SKINS defines all 13 HD chibi companions with valid anchors and existing 52 WebP files', async () => {
  const { CHIBI_SKINS, resolveChibiCompanionId } = await loadTsModule('src/dafeiyuSkins.ts');
  const ids = [
    'dafeiyu', 'rosewatch', 'nailong', 'nailong_classic',
    'doubao', 'gpt', 'gemini', 'gugugaga', 'grok', 'qwen', 'kimi', 'glm', 'minimax',
  ];
  assert.deepEqual(Object.keys(CHIBI_SKINS).sort(), [...ids].sort());

  for (const id of ids) {
    assert.equal(resolveChibiCompanionId(id), id);
  }
  assert.equal(resolveChibiCompanionId('unknown'), 'dafeiyu');

  assert.equal(CHIBI_SKINS.dafeiyu.tailKind, 'whale');
  assert.equal(CHIBI_SKINS.rosewatch.tailKind, 'lace_ribbon');
  assert.equal(CHIBI_SKINS.nailong.tailKind, 'dino_plush');
  assert.equal(CHIBI_SKINS.nailong_classic.tailKind, 'dino_plush');
  assert.equal(CHIBI_SKINS.doubao.tailKind, 'knit_scarf');
  assert.equal(CHIBI_SKINS.gpt.tailKind, 'white_dragon');
  assert.equal(CHIBI_SKINS.gemini.tailKind, 'star_cat');
  assert.equal(CHIBI_SKINS.gugugaga.tailKind, 'penguin_plush');
  assert.equal(CHIBI_SKINS.grok.tailKind, 'demon_arrow');
  assert.equal(CHIBI_SKINS.qwen.tailKind, 'silk_tassel');
  assert.equal(CHIBI_SKINS.kimi.tailKind, 'moon_ribbon');
  assert.equal(CHIBI_SKINS.glm.tailKind, 'fox_flame');
  assert.equal(CHIBI_SKINS.minimax.tailKind, 'conch_ribbon');

  // Verify Gemini heterochromia (pink left / gold right)
  assert.ok(CHIBI_SKINS.gemini.eyes.rightPalette, 'Gemini must define heterochromia rightPalette');
  assert.notEqual(
    CHIBI_SKINS.gemini.eyes.palette.irisStops[2],
    CHIBI_SKINS.gemini.eyes.rightPalette.irisStops[2],
  );

  assert.equal(CHIBI_SKINS.nailong_classic.arm.mode, 'plush_bare');
  assert.equal(CHIBI_SKINS.gugugaga.arm.mode, 'plush_bare');
  assert.equal(CHIBI_SKINS.nailong.arm.mode, 'sleeved');
  assert.ok(CHIBI_SKINS.dafeiyu.bangs !== null);
  assert.ok(CHIBI_SKINS.rosewatch.bangs !== null);
  assert.equal(CHIBI_SKINS.nailong.bangs, null);
  assert.equal(CHIBI_SKINS.nailong_classic.bangs, null);

  const seenAssets = new Set();
  for (const id of ids) {
    const skin = CHIBI_SKINS[id];
    assert.ok(skin.accentColor.startsWith('#'), `${id} missing accentColor`);
    assert.ok(skin.accentSideColor.startsWith('#'), `${id} missing accentSideColor`);
    for (const expr of ['idle', 'blink', 'shy', 'happy']) {
      const filePath = skin.sprites[expr];
      assert.ok(fs.existsSync(filePath), `Missing sprite file for ${id}.${expr}: ${filePath}`);
      const stat = fs.statSync(filePath);
      assert.ok(stat.size > 15_000, `Expected HD WebP >15KB for ${id}.${expr}, got ${stat.size}`);
      assert.ok(!seenAssets.has(filePath), `Duplicate sprite path: ${filePath}`);
      seenAssets.add(filePath);
    }

    const a = skin.anchors;
    assert.ok(a.shL[0] < a.shR[0], `${id} left shoulder must be left of right shoulder`);
    assert.ok(a.cheekL[0] < a.cheekR[0], `${id} left cheek must be left of right cheek`);
    assert.ok(a.privacyEyeL[0] < a.privacyEyeR[0], `${id} left eye must be left of right eye`);
    assert.ok(skin.eyes.left.ix < skin.eyes.right.ix, `${id} left eye socket must be left of right`);
    assert.ok(skin.eyes.left.pts.length >= 8 && skin.eyes.right.pts.length >= 8);
  }
  assert.equal(seenAssets.size, 52);
});

test('catSkins & agentCompanion unify all 13 illustrated chibi breeds cleanly', async () => {
  const catSkins = await loadTsModule('src/catSkins.ts');
  const companion = await loadTsModule('src/agentCompanion.ts');

  const all13 = [
    'dafeiyu', 'rosewatch', 'nailong', 'nailong_classic',
    'doubao', 'gpt', 'gemini', 'gugugaga', 'grok', 'qwen', 'kimi', 'glm', 'minimax',
  ];
  for (const id of all13) {
    assert.equal(catSkins.isIllustratedBreed(id), true, `Expected isIllustratedBreed(${id})=true`);
    assert.equal(catSkins.isNonCatBreedId(id), true, `Expected isNonCatBreedId(${id})=true`);
    assert.equal(catSkins.supportsAnyPlazaAccessories(id), false, `${id} should disable cat/plaza accessories`);
    assert.equal(catSkins.isPlazaAccessorySlotSupportedForBreed(id, 'headTop'), false);
  }
  assert.equal(catSkins.DEFAULT_BUILTIN_CATS.length, 16);
  assert.equal(catSkins.isNonCatBreedId('naiwa'), true);
  assert.equal(catSkins.isPlazaAccessorySlotSupportedForBreed('naiwa', 'headTop'), true);
  assert.equal(catSkins.isIllustratedBreed('black'), false);
  assert.equal(catSkins.isIllustratedBreed('ragdoll'), false);
  assert.equal(catSkins.isNailongFamily('nailong'), true);
  assert.equal(catSkins.isNailongFamily('nailong_classic'), true);
  assert.equal(catSkins.isNailongFamily('rosewatch'), false);

  const dfAnchor = companion.computeAgentBubbleAnchor({
    stageHeight: 440,
    peekEdge: 'none',
    is3D: false,
    keyboardLayout: '65',
    headphonesOn: false,
    catBreed: 'dafeiyu',
  });
  const rwAnchor = companion.computeAgentBubbleAnchor({
    stageHeight: 440,
    peekEdge: 'none',
    is3D: false,
    keyboardLayout: '65',
    headphonesOn: false,
    catBreed: 'rosewatch',
  });
  const gptAnchor = companion.computeAgentBubbleAnchor({
    stageHeight: 440,
    peekEdge: 'none',
    is3D: false,
    keyboardLayout: '65',
    headphonesOn: false,
    catBreed: 'gpt',
  });
  const hatterAnchor = companion.computeAgentBubbleAnchor({
    stageHeight: 440,
    peekEdge: 'none',
    is3D: false,
    keyboardLayout: '65',
    headphonesOn: false,
    catBreed: 'nailong',
  });
  assert.equal(rwAnchor.desiredBottomPx, dfAnchor.desiredBottomPx);
  assert.ok(gptAnchor.desiredBottomPx > dfAnchor.desiredBottomPx, 'Tall-crown chibis should clear horns/ears');
  assert.ok(
    hatterAnchor.desiredBottomPx > gptAnchor.desiredBottomPx,
    'Mad Hatter top hat should reserve the tallest bubble headroom',
  );
});

test('DaFeiYuRenderer renders body, third-hand tail slap, privacy, and edge-peek cleanly for all 13 variants', async () => {
  class StubImage {
    constructor() {
      this.decoding = 'async';
      this.complete = true;
      this.naturalWidth = 896;
      this.naturalHeight = 1112;
      this._src = '';
    }
    set src(v) { this._src = v; }
    get src() { return this._src; }
  }
  globalThis.Image = StubImage;
  const { DaFeiYuRenderer } = await loadTsModule('src/dafeiyuRenderer.ts');

  const renderer = new DaFeiYuRenderer();
  const now = performance.now();

  const all13 = [
    'dafeiyu', 'rosewatch', 'nailong', 'nailong_classic',
    'doubao', 'gpt', 'gemini', 'gugugaga', 'grok', 'qwen', 'kimi', 'glm', 'minimax',
  ];
  for (const id of all13) {
    renderer.setVariant(id);
    assert.equal(renderer.getVariant(), id);
    const layout = makeLayout();

    // Regular two-handed keystroke + third-hand tail slap
    renderer.onKeyDown(0x41, { x: 165, y: 350 }, layout, false, false);
    renderer.onKeyDown(0x0d, { x: 345, y: 350 }, layout, false, true);
    assert.equal(renderer.getHandBusyState(now).leftHeld, 1);

    renderer.update(0.016, now + 40, layout);
    renderer.update(0.016, now + 80, layout);

    const { ctx, calls } = makeMockCtx();
    renderer.renderBody(ctx, now + 80, layout, 0);
    renderer.renderForeground(ctx, 0.016, now + 80, layout);
    renderer.renderEdgePeekHands(ctx, 0, 220, true, 0.95, now + 80);

    assert.ok(calls.includes('drawImage'), `${id} should draw character sprite`);
    assert.ok(calls.includes('fill'), `${id} should draw procedural tail & hands`);
    assert.ok(calls.includes('fillText'), `${id} should draw themed particles on tail slap`);

    // Celebration & privacy cover states
    renderer.triggerCelebration(1500);
    renderer.update(0.016, now + 100, layout);
    renderer.renderBody(ctx, now + 100, layout, 0);

    const privLayout = makeLayout({ privacyMode: true });
    renderer.onPrivacyModeChanged(true);
    renderer.update(0.016, now + 120, privLayout);
    renderer.renderBody(ctx, now + 120, privLayout, 0);
    renderer.renderForeground(ctx, 0.016, now + 120, privLayout);

    // 2D Fishing mode: step, computeFishingMetrics, renderFishingBody, drawFishingArm & crown anchor
    const deskCrown = renderer.getDesktopCrownAnchor(now + 130, layout);
    assert.ok(Number.isFinite(deskCrown.x) && Number.isFinite(deskCrown.y));

    const fishPose = { headTilt: 0.08, eyeLookX: 0.45, eyeLookY: 0.35, happy: false, curious: 0.6, tailBoost: 0.5 };
    renderer.stepFishing(0.016, now + 140, fishPose);
    const fishMetrics = renderer.computeFishingMetrics(now + 140, layout, fishPose, 210, 352);
    assert.ok(fishMetrics.leftShoulder.x < fishMetrics.rightShoulder.x, `${id} fishing shoulders ordered`);
    assert.ok(fishMetrics.crownY < fishMetrics.headY, `${id} fishing crown must sit above eyes`);
    const fishCtx = makeMockCtx();
    renderer.renderFishingBody(fishCtx.ctx, now + 140, layout, fishPose, 210, 352);
    renderer.drawFishingArm(fishCtx.ctx, 'left', fishMetrics.leftShoulder.x, fishMetrics.leftShoulder.y, 240, 290, 0.2);
    renderer.drawFishingArm(fishCtx.ctx, 'right', fishMetrics.rightShoulder.x, fishMetrics.rightShoulder.y, 255, 296, 0.2);
    assert.ok(fishCtx.calls.includes('drawImage'), `${id} fishing should draw chibi sprite`);
    assert.ok(fishCtx.calls.includes('fill'), `${id} fishing should draw signature tail & sleeves`);

    // Happy catch + privacy mode during fishing
    renderer.renderFishingBody(fishCtx.ctx, now + 160, layout, { happy: true }, 210, 352);
    renderer.renderFishingBody(fishCtx.ctx, now + 180, privLayout, null, 210, 352);

    renderer.onKeyUp(0x41);
    renderer.onKeyUp(0x0d);
    assert.equal(renderer.getHandBusyState(now + 120).leftHeld, 0);
  }
});
