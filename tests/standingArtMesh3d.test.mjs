import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import * as THREE from 'three';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

let tmpDir;
let reliefMod;
let rigMod;
let stageMod;
let motionMod;
let flatMod;
let skinnedMod;
let schedulerMod;

function assertFinitePoint3(pt, label) {
  assert.ok(Number.isFinite(pt.x), `${label}.x 应为有限数，实际为 ${pt.x}`);
  assert.ok(Number.isFinite(pt.y), `${label}.y 应为有限数，实际为 ${pt.y}`);
  assert.ok(Number.isFinite(pt.z), `${label}.z 应为有限数，实际为 ${pt.z}`);
}

function assertUnitOutwardNormal(surf, label) {
  assert.ok(Number.isFinite(surf.nx), `${label}.nx 应为有限数`);
  assert.ok(Number.isFinite(surf.ny), `${label}.ny 应为有限数`);
  assert.ok(Number.isFinite(surf.nz), `${label}.nz 应为有限数`);
  const len = Math.hypot(surf.nx, surf.ny, surf.nz);
  assert.ok(Math.abs(len - 1) < 1e-5, `${label} 法线应为单位向量，实际 |N| = ${len}`);
  assert.ok(surf.nz > 0, `${label} 法线应朝向观察者 (nz > 0)，实际 nz = ${surf.nz}`);
}

before(async () => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kurocat-standing3d-test-'));
  const threeEntryUrl = import.meta.resolve('three');

  await build({
    entryPoints: [
      path.join(projectRoot, 'src/standingReliefShader3d.ts'),
      path.join(projectRoot, 'src/rosewatchRig.ts'),
      path.join(projectRoot, 'src/standingArtMesh3d.ts'),
      path.join(projectRoot, 'src/rosewatchMotion.ts'),
      path.join(projectRoot, 'src/standingFlatSpace.ts'),
      path.join(projectRoot, 'src/standingSkinnedMesh3d.ts'),
      path.join(projectRoot, 'src/standingActivityScheduler.ts'),
    ],
    outdir: tmpDir,
    bundle: true,
    splitting: true,
    format: 'esm',
    platform: 'node',
    target: 'node22',
    outExtension: { '.js': '.mjs' },
    plugins: [
      {
        name: 'external-three-singleton',
        setup(buildApi) {
          buildApi.onResolve({ filter: /^three$/ }, () => ({
            path: threeEntryUrl,
            external: true,
          }));
        },
      },
    ],
  });

  reliefMod = await import(pathToFileURL(path.join(tmpDir, 'standingReliefShader3d.mjs')).href);
  rigMod = await import(pathToFileURL(path.join(tmpDir, 'rosewatchRig.mjs')).href);
  stageMod = await import(pathToFileURL(path.join(tmpDir, 'standingArtMesh3d.mjs')).href);
  motionMod = await import(pathToFileURL(path.join(tmpDir, 'rosewatchMotion.mjs')).href);
  flatMod = await import(pathToFileURL(path.join(tmpDir, 'standingFlatSpace.mjs')).href);
  skinnedMod = await import(pathToFileURL(path.join(tmpDir, 'standingSkinnedMesh3d.mjs')).href);
  schedulerMod = await import(pathToFileURL(path.join(tmpDir, 'standingActivityScheduler.mjs')).href);
});

after(() => {
  if (tmpDir && fs.existsSync(tmpDir)) {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

describe('src/standingReliefShader3d.ts', () => {
  it('正面静止 (yaw=0, pitch=0, restCompensate=true) 任意局部坐标投影零畸变', () => {
    const { projectCurvedPoint } = reliefMod;
    const focals = [680, 1200, 1880];
    const samples = [
      [0, 0, 0],
      [0, 0, 42],
      [-95.5, 64.25, 38],
      [112.75, -88.5, 26],
      [48, 120, -18],
      [-140, -135, 55],
    ];

    for (const focal of focals) {
      for (const [lx, ly, lz] of samples) {
        const res = projectCurvedPoint(lx, ly, lz, 0, 0, focal, true);
        assert.ok(Math.abs(res.x - lx) < 1e-6, `x 畸变超限: got=${res.x}, expected=${lx}`);
        assert.ok(Math.abs(res.y - ly) < 1e-6, `y 畸变超限: got=${res.y}, expected=${ly}`);
        assert.ok(Math.abs(res.z - lz) < 1e-6, `z 不匹配: got=${res.z}, expected=${lz}`);
        assert.ok(res.scale > 0 && Number.isFinite(res.scale));
      }
    }

    // 对比关闭静止深度补偿时，+Z 表面在正面会产生透视放大畸变
    const uncompensated = projectCurvedPoint(80, -40, 38, 0, 0, 680, false);
    assert.ok(uncompensated.x > 80 + 1, '关闭 restCompensate 后 +Z 点应出现透视外扩');
    assert.ok(uncompensated.y < -40 - 0.5, '关闭 restCompensate 后 +Z 点 y 应出现透视外扩');

    // 俯仰 pitch 透视：pitch > 0 使 +Z 凸点向屏幕下方 (+Y) 点头偏移，且正负反号对称
    const nodDown = projectCurvedPoint(0, 0, 38, 0, 0.3, 680, true);
    const nodUp = projectCurvedPoint(0, 0, 38, 0, -0.3, 680, true);
    assert.ok(nodDown.y > 10, `pitch=+0.3 时 +Z 点应向 +Y 偏移，实际 ${nodDown.y}`);
    assert.ok(Math.abs(nodDown.y + nodUp.y) < 1e-6, '正负对称 pitch 的中点 Y 偏移应互为相反数');
  });

  it('ELLIPSOID / BELL_SKIRT / CYLINDER_HAT 在 yaw=±0.35 下呈现非对称三维透视', () => {
    const { evalReliefSurface, projectCurvedPoint, RELIEF_KIND } = reliefMod;
    const halfW = 90;
    const halfH = 110;
    const focal = 680;
    const yaw = 0.35;

    const cases = [
      { name: 'ELLIPSOID (圆肚/胸衣)', params: { kind: RELIEF_KIND.ELLIPSOID, depth: 38 }, v: 0.5 },
      { name: 'BELL_SKIRT (钟形裙)', params: { kind: RELIEF_KIND.BELL_SKIRT, depth: 34 }, v: 0.65 },
      { name: 'CYLINDER_HAT (礼帽)', params: { kind: RELIEF_KIND.CYLINDER_HAT, depth: 28 }, v: 0.5 },
    ];

    const projectAtU = (u, v, params, yawAngle) => {
      const surf = evalReliefSurface(u, v, halfW, halfH, params);
      const localX = u * halfW + surf.dx;
      const localY = (v - 0.5) * 2 * halfH + surf.dy;
      return projectCurvedPoint(localX, localY, surf.z, yawAngle, 0, focal, true);
    };

    for (const c of cases) {
      const pLeft = projectAtU(-1, c.v, c.params, yaw);
      const pMidPos = projectAtU(0, c.v, c.params, yaw);
      const pRight = projectAtU(1, c.v, c.params, yaw);
      const pMidNeg = projectAtU(0, c.v, c.params, -yaw);

      // 1. 中轴点 u=0 沿转向偏移
      assert.ok(pMidPos.x > 0, `${c.name} 在 yaw=+0.35 时中轴投影 X 应严格 > 0，实际 ${pMidPos.x}`);
      assert.ok(pMidNeg.x < 0, `${c.name} 在 yaw=-0.35 时中轴投影 X 应严格 < 0，实际 ${pMidNeg.x}`);
      assert.ok(
        Math.abs(pMidPos.x + pMidNeg.x) < 1e-6,
        `${c.name} 正负对称 yaw 的中轴偏移应互为相反数`,
      );

      // 2. 近侧半宽 (u ∈ [-1, 0]) 严格大于远侧半宽 (u ∈ [0, 1])，打破 cos(yaw) 1:1 对称压扁
      const nearHalfWidth = pMidPos.x - pLeft.x;
      const farHalfWidth = pRight.x - pMidPos.x;
      const flatCosHalfWidth = halfW * Math.cos(yaw);

      assert.ok(
        nearHalfWidth > farHalfWidth,
        `${c.name} 近侧半宽 (${nearHalfWidth}) 应严格大于远侧半宽 (${farHalfWidth})`,
      );
      assert.ok(
        nearHalfWidth / farHalfWidth > 1.12,
        `${c.name} 近远半宽非对称比应显著大于 1，实际 ${(nearHalfWidth / farHalfWidth).toFixed(4)}`,
      );
      assert.ok(
        Math.abs(nearHalfWidth - flatCosHalfWidth) > 1 && Math.abs(farHalfWidth - flatCosHalfWidth) > 1,
        `${c.name} 应明显偏离平面 cos(yaw) 压扁半宽 (${flatCosHalfWidth})`,
      );

      // 3. 反向转向 yaw=-0.35 时近远侧镜像反转
      const pLeftNeg = projectAtU(-1, c.v, c.params, -yaw);
      const pRightNeg = projectAtU(1, c.v, c.params, -yaw);
      assert.ok(
        pRightNeg.x - pMidNeg.x > pMidNeg.x - pLeftNeg.x,
        `${c.name} 在 yaw=-0.35 时右侧成为近侧，宽度应严格大于左侧`,
      );
    }

    // 额外校验 CYLINDER_HAT 帽檐 (v > 0.76) 深度高于帽冠 (v < 0.76)
    const crown = evalReliefSurface(0, 0.4, halfW, halfH, { kind: RELIEF_KIND.CYLINDER_HAT, depth: 28 });
    const brim = evalReliefSurface(0, 0.95, halfW, halfH, { kind: RELIEF_KIND.CYLINDER_HAT, depth: 28 });
    assert.ok(brim.z > crown.z, `帽檐深度 (${brim.z}) 应大于帽冠深度 (${crown.z})`);
  });

  it('HEAD_SNOUT 高斯鼻吻包显著抬升中心高度且在 yaw=0.35 下横向位移大于眼窝侧方', () => {
    const { evalReliefSurface, projectCurvedPoint, RELIEF_KIND } = reliefMod;
    const halfW = 92;
    const halfH = 88;
    const focal = 680;
    const yaw = 0.35;

    const withSnout = {
      kind: RELIEF_KIND.HEAD_SNOUT,
      depth: 26,
      snoutDepth: 18,
      snoutCenterY: 0.56,
    };
    const withoutSnout = {
      kind: RELIEF_KIND.HEAD_SNOUT,
      depth: 26,
      snoutDepth: 0,
      snoutCenterY: 0.56,
    };

    const snoutCenter = evalReliefSurface(0, 0.56, halfW, halfH, withSnout);
    const bareCenter = evalReliefSurface(0, 0.56, halfW, halfH, withoutSnout);

    assert.ok(
      Math.abs(snoutCenter.z - bareCenter.z - 18) < 1e-6,
      `鼻吻中心应严格高出无鼻吻球面 snoutDepth=18，实际差值 ${snoutCenter.z - bareCenter.z}`,
    );

    const lateralShift = (u, v, params) => {
      const surf = evalReliefSurface(u, v, halfW, halfH, params);
      const lx = u * halfW;
      const ly = (v - 0.5) * 2 * halfH;
      const p0 = projectCurvedPoint(lx, ly, surf.z, 0, 0, focal, true);
      const pYaw = projectCurvedPoint(lx, ly, surf.z, yaw, 0, focal, true);
      return pYaw.x - p0.x;
    };

    const snoutDx = lateralShift(0, 0.56, withSnout);
    const bareCenterDx = lateralShift(0, 0.56, withoutSnout);
    const leftEyeDx = lateralShift(-0.55, 0.42, withSnout);
    const rightEyeDx = lateralShift(0.55, 0.42, withSnout);

    assert.ok(snoutDx > bareCenterDx * 1.5, `鼻吻中心位移 (${snoutDx}) 应显著大于无鼻吻中心 (${bareCenterDx})`);
    assert.ok(
      Math.abs(snoutDx) > Math.abs(leftEyeDx) + 2,
      `鼻吻中心横向位移 (${snoutDx}) 应显著大于左侧眼窝位移 (${leftEyeDx})`,
    );
    assert.ok(
      Math.abs(snoutDx) > Math.abs(rightEyeDx) + 5,
      `鼻吻中心横向位移 (${snoutDx}) 应显著大于右侧眼窝位移 (${rightEyeDx})`,
    );
  });

  it('BELL_SKIRT 与 RIBBON_LIMB 柔性变形有效，且全表面族法线保持单位长度与 nz > 0', () => {
    const { evalReliefSurface, RELIEF_KIND } = reliefMod;

    // BELL_SKIRT 褶皱、摆动与裙摆外扩
    const skirtParams = {
      kind: RELIEF_KIND.BELL_SKIRT,
      depth: 34,
      pleatAmp: 4.5,
      pleatFreq: 7,
      pleatPhase: 0.2,
      midShift: 12,
      waveAmp: 5,
      wavePhase: 0.9,
      flare: 0.18,
    };
    const skirtTop = evalReliefSurface(0.4, 0, 90, 120, skirtParams);
    const skirtBottomPos = evalReliefSurface(0.5, 1, 90, 120, skirtParams);
    const skirtBottomNeg = evalReliefSurface(-0.5, 1, 90, 120, skirtParams);
    assert.equal(skirtTop.dx, 0, '裙摆腰部锚点 v=0 处水平偏移应为 0');
    assert.ok(Math.abs(skirtBottomPos.dx) > 1, '裙摆底部 v=1 处应产生明显横向变形');
    assert.ok(
      skirtBottomPos.dx - skirtBottomNeg.dx > 10,
      'flare > 0 应使裙摆左右外扩张开',
    );
    // 校验褶皱沿 u 产生凹凸起伏
    const pleatCrest = evalReliefSurface(0, 1, 90, 120, {
      kind: RELIEF_KIND.BELL_SKIRT,
      depth: 34,
      pleatAmp: 5,
      pleatFreq: 6,
      pleatPhase: 0,
    });
    const pleatTrough = evalReliefSurface(1 / 6, 1, 90, 120, {
      kind: RELIEF_KIND.BELL_SKIRT,
      depth: 34,
      pleatAmp: 5,
      pleatFreq: 6,
      pleatPhase: 0,
    });
    assert.ok(pleatCrest.z - pleatTrough.z > 8, '褶皱波峰与波谷应呈现明显深度差');

    // RIBBON_LIMB 中段与末梢弯曲
    const ribbonParams = {
      kind: RELIEF_KIND.RIBBON_LIMB,
      depth: 18,
      midShift: 14,
      tipShift: -16,
      waveAmp: 3.5,
      wavePhase: 0.4,
      flare: 0.1,
    };
    const ribbonRoot = evalReliefSurface(0, 0, 40, 100, ribbonParams);
    const ribbonMid = evalReliefSurface(0, 0.5, 40, 100, ribbonParams);
    const ribbonTip = evalReliefSurface(0, 1, 40, 100, ribbonParams);
    assert.equal(ribbonRoot.dx, 0, '丝带/肢体根部 v=0 偏移应为 0');
    assert.notEqual(ribbonMid.dx, 0, '丝带中段应响应 midShift/wave');
    assert.ok(ribbonTip.z > ribbonRoot.z, '负 tipShift 在末梢应按 -0.22 * tip * v^2 抬升 z');

    // 全表面族网格法线单位长度检查
    const familyConfigs = [
      { kind: RELIEF_KIND.FLAT, depth: 0 },
      { kind: RELIEF_KIND.ELLIPSOID, depth: 38 },
      { kind: RELIEF_KIND.HEAD_SNOUT, depth: 26, snoutDepth: 18, snoutCenterY: 0.56 },
      skirtParams,
      { kind: RELIEF_KIND.CYLINDER_HAT, depth: 28 },
      ribbonParams,
    ];
    for (const params of familyConfigs) {
      for (const u of [-1, -0.5, 0, 0.5, 1]) {
        for (const v of [0, 0.25, 0.5, 0.75, 1]) {
          const surf = evalReliefSurface(u, v, 80, 100, params);
          assertUnitOutwardNormal(surf, `kind=${params.kind}(u=${u},v=${v})`);
        }
      }
    }

    // 对称球面法线方向性校验
    const nLeft = evalReliefSurface(-0.6, 0.5, 80, 100, { kind: RELIEF_KIND.ELLIPSOID, depth: 38 });
    const nMid = evalReliefSurface(0, 0.5, 80, 100, { kind: RELIEF_KIND.ELLIPSOID, depth: 38 });
    const nRight = evalReliefSurface(0.6, 0.5, 80, 100, { kind: RELIEF_KIND.ELLIPSOID, depth: 38 });
    assert.ok(nLeft.nx < 0, '左侧曲面法线 nx 应指向左 (< 0)');
    assert.ok(Math.abs(nMid.nx) < 1e-5, '中轴曲面法线 nx 应接近 0');
    assert.ok(nRight.nx > 0, '右侧曲面法线 nx 应指向右 (> 0)');
  });

  it('极值与退化边界 (halfW=0, focalLength=0, u=±1, v=0/1, 超界深度) 不产出 NaN/Infinity', () => {
    const { evalReliefSurface, projectCurvedPoint, RELIEF_KIND } = reliefMod;

    const kinds = Object.values(RELIEF_KIND);
    const edgeCoords = [
      [-1, 0],
      [-1, 1],
      [1, 0],
      [1, 1],
      [-2, -0.5],
      [2, 1.5],
    ];
    const edgeSizes = [
      [0, 0],
      [0, 100],
      [80, 0],
      [-40, -60],
    ];

    for (const kind of kinds) {
      for (const [hw, hh] of edgeSizes) {
        for (const [u, v] of edgeCoords) {
          const surf = evalReliefSurface(u, v, hw, hh, {
            kind,
            depth: 32,
            snoutDepth: 15,
            pleatAmp: 4,
            midShift: 10,
            tipShift: 10,
            waveAmp: 5,
            flare: 0.2,
          });
          assert.ok(Number.isFinite(surf.z), `kind=${kind} z 非有限值`);
          assert.ok(Number.isFinite(surf.dx), `kind=${kind} dx 非有限值`);
          assert.ok(Number.isFinite(surf.dy), `kind=${kind} dy 非有限值`);
          assertUnitOutwardNormal(surf, `edge kind=${kind} hw=${hw} hh=${hh} u=${u} v=${v}`);
        }
      }
    }

    // focalLength = 0 应安全回退至默认焦距 680，不出现除零 NaN/Infinity
    const zeroFocal = projectCurvedPoint(45, -30, 28, 0.35, -0.1, 0, true);
    const defaultFocal = projectCurvedPoint(45, -30, 28, 0.35, -0.1, 680, true);
    assertFinitePoint3(zeroFocal, 'zeroFocal');
    assert.ok(Number.isFinite(zeroFocal.scale));
    assert.ok(Math.abs(zeroFocal.x - defaultFocal.x) < 1e-9);
    assert.ok(Math.abs(zeroFocal.y - defaultFocal.y) < 1e-9);

    // 极端深度 z > focalLength 触发分母 Math.max(80, ...) 保护
    const extremeZ = projectCurvedPoint(50, 20, 9999, 0.35, 0.2, 680, true);
    assertFinitePoint3(extremeZ, 'extremeZ');
    assert.ok(Number.isFinite(extremeZ.scale) && extremeZ.scale > 0);
  });

  it('createStandingReliefController: flipY UV 映射、setDeform、setPoseHint、dispose 与着色器源码校验', () => {
    const { createStandingReliefController, RELIEF_KIND } = reliefMod;

    const texFlipTrue = new THREE.Texture();
    texFlipTrue.flipY = true;
    texFlipTrue.colorSpace = THREE.SRGBColorSpace;

    const texFlipFalse = new THREE.Texture();
    texFlipFalse.flipY = false;

    const ctrl = createStandingReliefController({
      map: texFlipTrue,
      reliefKind: RELIEF_KIND.ELLIPSOID,
      reliefDepth: 38,
      halfSize: [90, 110],
      focalLength: 1400,
    });

    assert.ok(ctrl.material instanceof THREE.ShaderMaterial);
    const { uniforms } = ctrl.material;

    // 1. 着色器源码契约：零偏置差值光影 + uMirrorU
    assert.ok(
      ctrl.material.fragmentShader.includes('dot(nWorld, keyDir) - dot(nRest, keyDir)'),
      '片元着色器必须包含零偏置差值光影公式 dot(nWorld, keyDir) - dot(nRest, keyDir)',
    );
    assert.ok(
      ctrl.material.vertexShader.includes('uMirrorU'),
      '顶点着色器必须包含 uMirrorU 水平镜像 uniform',
    );

    // 2. 全图与图集区域在 flipY = true / false 下的 UV 映射
    assert.deepEqual(uniforms.uUvRect.value.toArray(), [0, 0, 1, 1]);

    ctrl.setAtlasRegion(100, 50, 200, 100, 1000, 500);
    assert.ok(Math.abs(uniforms.uUvRect.value.x - 0.1) < 1e-9);
    assert.ok(Math.abs(uniforms.uUvRect.value.y - 0.7) < 1e-9, 'flipY=true 时 vOff = 1 - (50+100)/500 = 0.7');
    assert.ok(Math.abs(uniforms.uUvRect.value.z - 0.2) < 1e-9);
    assert.ok(Math.abs(uniforms.uUvRect.value.w - 0.2) < 1e-9);

    // 切换至 flipY = false 纹理时自动重算 atlas UV
    ctrl.setMap(texFlipFalse);
    assert.equal(uniforms.uMapIsLinear.value, 0);
    texFlipFalse.colorSpace = THREE.LinearSRGBColorSpace;
    ctrl.material.onBeforeRender(null, null, null, null, ctrl.material, null);
    assert.equal(uniforms.uMapIsLinear.value, 1, 'onBeforeRender 应动态同步纹理色彩空间变更');
    texFlipFalse.colorSpace = THREE.NoColorSpace;
    ctrl.material.onBeforeRender(null, null, null, null, ctrl.material, null);
    assert.equal(uniforms.uMapIsLinear.value, 0);
    assert.ok(Math.abs(uniforms.uUvRect.value.x - 0.1) < 1e-9);
    assert.ok(Math.abs(uniforms.uUvRect.value.y - 0.1) < 1e-9, 'flipY=false 时 vOff = 50/500 = 0.1');
    assert.ok(Math.abs(uniforms.uUvRect.value.z - 0.2) < 1e-9);
    assert.ok(Math.abs(uniforms.uUvRect.value.w - 0.2) < 1e-9);

    ctrl.setFullTexture();
    assert.deepEqual(uniforms.uUvRect.value.toArray(), [0, 1, 1, -1], 'flipY=false 全图 UV 应翻转 V');

    // texW=0 / texH=0 退化边界不产生 Infinity/NaN
    ctrl.setAtlasRegion(0, 0, 0, 0, 0, 0);
    for (const val of uniforms.uUvRect.value.toArray()) {
      assert.ok(Number.isFinite(val), `零纹理尺寸下 uUvRect 分量应为有限数，实际 ${val}`);
    }

    // 3. setDeform / setPoseHint / setRelief / setHalfSize
    ctrl.setDeform({
      mirrorU: true,
      depthShade: 0.4,
      midShift: 5.5,
      tipShift: -3.2,
      waveAmp: 2.1,
      wavePhase: 1.4,
      pleatAmp: 3.0,
      pleatFreq: 9,
      pleatPhase: 0.25,
      flare: 0.12,
      lengthScale: 0.92,
      opacity: 0.85,
    });
    assert.equal(uniforms.uMirrorU.value, 1);
    assert.equal(uniforms.uDepthShade.value, 0.4);
    assert.equal(uniforms.uMidShift.value, 5.5);
    assert.equal(uniforms.uTipShift.value, -3.2);
    assert.equal(uniforms.uWaveAmp.value, 2.1);
    assert.equal(uniforms.uWavePhase.value, 1.4);
    assert.equal(uniforms.uPleatAmp.value, 3.0);
    assert.equal(uniforms.uPleatFreq.value, 9);
    assert.equal(uniforms.uPleatPhase.value, 0.25);
    assert.equal(uniforms.uFlare.value, 0.12);
    assert.equal(uniforms.uLengthScale.value, 0.92);
    assert.equal(uniforms.uOpacity.value, 0.85);

    ctrl.setDeform({ mirrorU: false });
    assert.equal(uniforms.uMirrorU.value, 0);

    ctrl.setPoseHint(0.35, -0.15);
    assert.equal(uniforms.uYawHint.value, 0.35);
    assert.equal(uniforms.uPitchHint.value, -0.15);

    ctrl.setRelief(RELIEF_KIND.HEAD_SNOUT, 26, 18, 0.56);
    assert.equal(uniforms.uReliefKind.value, RELIEF_KIND.HEAD_SNOUT);
    assert.equal(uniforms.uReliefDepth.value, 26);
    assert.equal(uniforms.uSnoutDepth.value, 18);
    assert.equal(uniforms.uSnoutCenterY.value, 0.56);

    ctrl.setHalfSize(75, 85);
    assert.deepEqual(uniforms.uHalfSize.value.toArray(), [75, 85]);

    // 4. dispose() 正常释放
    let disposed = false;
    ctrl.material.addEventListener('dispose', () => {
      disposed = true;
    });
    assert.doesNotThrow(() => ctrl.dispose());
    assert.equal(disposed, true, 'ctrl.dispose() 应触发 material.dispose()');

    texFlipTrue.dispose();
    texFlipFalse.dispose();
  });
});

describe('src/rosewatchRig.ts', () => {
  it('perspectiveScale: z>0 放大、z<0 缩小、极端 z 钳制在 [0.86, 1.18]', () => {
    const { perspectiveScale } = rigMod;

    assert.equal(perspectiveScale(0), 1);
    assert.ok(perspectiveScale(40) > 1, 'z > 0 时应放大 (> 1)');
    assert.ok(perspectiveScale(-40) < 1, 'z < 0 时应缩小 (< 1)');
    assert.ok(perspectiveScale(80) > perspectiveScale(40), 'z 越大放大倍率越高');
    assert.ok(perspectiveScale(-80) < perspectiveScale(-40), 'z 越负缩小倍率越低');

    // 极端正负深度钳制，且不出现除零
    assert.equal(perspectiveScale(600), 1.18);
    assert.equal(perspectiveScale(920), 1.18);
    assert.equal(perspectiveScale(1e6), 1.18);
    assert.equal(perspectiveScale(-600), 0.86);
    assert.equal(perspectiveScale(-1e6), 0.86);
  });

  it('orbitJoint3D: yaw>0 左肩前探 +Z、右肩后退 -Z，且两肩水平距离按 cos(yaw) 收敛', () => {
    const { armRest, orbitJoint3D } = rigMod;
    const centerX = 278;
    const restLeft = armRest.left.shoulder; // x = 208 < 278
    const restRight = armRest.right.shoulder; // x = 348 > 278
    const restSpan = restRight.x - restLeft.x;

    // 零偏航原位不变
    const zeroLeft = orbitJoint3D(restLeft, centerX, 0);
    assert.deepEqual(zeroLeft, restLeft);

    // yaw > 0：面向右转，左肩前探 +Z，右肩后退 -Z
    const yaw = 0.35;
    const leftPos = orbitJoint3D(restLeft, centerX, yaw);
    const rightPos = orbitJoint3D(restRight, centerX, yaw);

    assert.ok(leftPos.z > restLeft.z, `yaw > 0 时左肩应前探 +Z，实际 ${leftPos.z}`);
    assert.ok(rightPos.z < restRight.z, `yaw > 0 时右肩应后退 -Z，实际 ${rightPos.z}`);
    assert.ok(leftPos.z > rightPos.z, `left.z (${leftPos.z}) 应严格大于 right.z (${rightPos.z})`);
    assert.equal(leftPos.y, restLeft.y);
    assert.equal(rightPos.y, restRight.y);

    const orbitedSpan = rightPos.x - leftPos.x;
    assert.ok(
      Math.abs(orbitedSpan - restSpan * Math.cos(yaw)) < 1e-9,
      `两肩水平距离 (${orbitedSpan}) 应按 cos(yaw) 收敛为 ${restSpan * Math.cos(yaw)}`,
    );

    // yaw < 0 镜像对称
    const leftNeg = orbitJoint3D(restLeft, centerX, -yaw);
    const rightNeg = orbitJoint3D(restRight, centerX, -yaw);
    assert.ok(rightNeg.z > leftNeg.z, 'yaw < 0 时右肩应前探，right.z > left.z');
    assert.ok(Math.abs(rightNeg.x - leftNeg.x - restSpan * Math.cos(yaw)) < 1e-9);
  });

  it('solveLegWithYaw: pelvisYaw=±0.35 返回合法有限坐标并保持大小腿骨骼长度约束', () => {
    const { legRest, solveLegWithYaw, magnitude, subtract, point } = rigMod;

    for (const side of ['left', 'right']) {
      const rest = legRest[side];
      const expectedUpper = magnitude(subtract(rest.knee, rest.hip));
      const expectedLower = magnitude(subtract(rest.ankle, rest.knee));

      const targets = [
        rest.ankle,
        point(rest.ankle.x + 18, rest.ankle.y - 45, 24),
        // 极端不可达目标与零距离退化目标
        point(rest.ankle.x + 800, rest.ankle.y + 900, 300),
        rest.hip,
      ];

      for (const pelvisYaw of [-0.35, 0, 0.35]) {
        for (const target of targets) {
          const chain = solveLegWithYaw(side, target, pelvisYaw);
          assertFinitePoint3(chain.root, `${side}.root(yaw=${pelvisYaw})`);
          assertFinitePoint3(chain.joint, `${side}.joint(yaw=${pelvisYaw})`);
          assertFinitePoint3(chain.end, `${side}.end(yaw=${pelvisYaw})`);

          const upperLen = magnitude(subtract(chain.joint, chain.root));
          const lowerLen = magnitude(subtract(chain.end, chain.joint));
          assert.ok(
            Math.abs(upperLen - expectedUpper) < 1e-5,
            `${side} 大腿骨长偏移: got=${upperLen}, expected=${expectedUpper}`,
          );
          assert.ok(
            Math.abs(lowerLen - expectedLower) < 1e-5,
            `${side} 小腿骨长偏移: got=${lowerLen}, expected=${expectedLower}`,
          );
        }
      }
    }

    // 校验 pelvisYaw = +0.35 时左髋前探、右髋后退
    const leftChain = solveLegWithYaw('left', legRest.left.ankle, 0.35);
    const rightChain = solveLegWithYaw('right', legRest.right.ankle, 0.35);
    assert.ok(leftChain.root.z > rightChain.root.z, 'pelvisYaw > 0 时左髋应较右髋前探');
  });
});

describe('src/standingArtMesh3d.ts', () => {
  it('StandingArtMeshStage.syncViewport 与 artToStage 确保 22° 透视相机 z=0 平面与 2D 艺术坐标系 1:1 对齐', () => {
    const { StandingArtMeshStage } = stageMod;

    // 1. 单位比例 (artTop=0, artScale=1) 下 artMidY 精确等于 logicalH / 2
    const unitStage = new StandingArtMeshStage(278, 0, 1);
    unitStage.syncViewport(420, 440, 10, -5);

    assert.ok(unitStage.focalLength > 1000, `focalLength 应 > 1000，实际 ${unitStage.focalLength}`);
    assert.equal(unitStage.artMidY, 440 / 2, 'artTop=0, artScale=1 时 artMidY 应精确等于 logicalH / 2');

    const centerStage = unitStage.artToStage(unitStage.artCenter, unitStage.artMidY, 0);
    assert.equal(centerStage.x, 0);
    assert.equal(centerStage.y, 0);
    assert.equal(centerStage.z, 0);
    assert.deepEqual(unitStage.bodyRoot.position.toArray(), [10, 5, 0]);
    assert.deepEqual(unitStage.fgRoot.position.toArray(), [10, 5, 0]);

    // 2. 实际缩放角色场景 (artCenter=278, artTop=18, artScale=0.58) 下验证 1:1 透视投影对齐
    const logicalW = 420;
    const logicalH = 440;
    const artCenter = 278;
    const artTop = 18;
    const artScale = 0.58;
    const scaledStage = new StandingArtMeshStage(artCenter, artTop, artScale);
    scaledStage.syncViewport(logicalW, logicalH, 10, -5);

    assert.ok(scaledStage.focalLength > 1000, `缩放后 focalLength 应 > 1000，实际 ${scaledStage.focalLength}`);
    assert.ok(
      Math.abs(artTop + scaledStage.artMidY * artScale - logicalH / 2) < 1e-9,
      'artMidY 经 artScale/artTop 变换后应精确对应 logicalH / 2',
    );

    const originVec = scaledStage.artToStage(artCenter, scaledStage.artMidY, 0);
    assert.deepEqual(originVec.toArray(), [0, 0, 0]);

    // 通过 22° 透视相机投影矩阵检验 z = 0 平面上多组艺术坐标点 1:1 落点
    const artTestPoints = [
      [artCenter, scaledStage.artMidY],
      [208, 214],
      [348, 214],
      [251, 344],
      [305, 680],
    ];
    for (const [ax, ay] of artTestPoints) {
      const stagePt = scaledStage.artToStage(ax, ay, 0);
      const ndc = stagePt.clone().project(scaledStage.camera);
      const screenX = (ndc.x * 0.5 + 0.5) * logicalW;
      const screenY = (0.5 - ndc.y * 0.5) * logicalH;
      const expectedScreenX = logicalW * 0.5 + (ax - artCenter) * artScale;
      const expectedScreenY = artTop + ay * artScale;

      assert.ok(
        Math.abs(screenX - expectedScreenX) < 1e-6,
        `z=0 点 (${ax},${ay}) 投影 X 偏差: got=${screenX}, expected=${expectedScreenX}`,
      );
      assert.ok(
        Math.abs(screenY - expectedScreenY) < 1e-6,
        `z=0 点 (${ax},${ay}) 投影 Y 偏差: got=${screenY}, expected=${expectedScreenY}`,
      );
    }
  });

  it('StandingArtMeshStage.renderPass 在零尺寸/异常画布下安全返回 false，正常路径正确 blit', () => {
    const { StandingArtMeshStage } = stageMod;
    const stage = new StandingArtMeshStage(278, 0, 1);
    stage.syncViewport(420, 440, 0, 0);

    const createMockRenderer = ({ zeroCanvasAfterResize = false } = {}) => {
      let dpr = 1;
      let width = 0;
      let height = 0;
      const domElement = { width: 0, height: 0 };
      const calls = { render: [], setPixelRatio: [], setSize: [] };

      const renderer = {
        domElement,
        autoClear: false,
        getPixelRatio: () => dpr,
        setPixelRatio: (r) => {
          dpr = r;
          calls.setPixelRatio.push(r);
        },
        getSize: (target) => target.set(width, height),
        setSize: (w, h) => {
          width = w;
          height = h;
          calls.setSize.push([w, h]);
          if (zeroCanvasAfterResize) {
            domElement.width = 0;
            domElement.height = 0;
          } else {
            domElement.width = Math.floor(w * dpr);
            domElement.height = Math.floor(h * dpr);
          }
        },
        getRenderTarget: () => null,
        setRenderTarget: () => {},
        setViewport: () => {},
        setScissorTest: () => {},
        setClearColor: () => {},
        render: (scene, camera) => {
          calls.render.push({ scene, camera });
        },
      };
      return { renderer, calls };
    };

    const drawCalls = [];
    const mockCtx = {
      drawImage: (...args) => drawCalls.push(args),
    };

    // 1. logicalW <= 0 或 logicalH <= 0 直接返回 false，不抛异常、不渲染、不绘制
    const { renderer: r0, calls: c0 } = createMockRenderer();
    assert.equal(stage.renderPass(r0, mockCtx, false, 0, 440), false);
    assert.equal(stage.renderPass(r0, mockCtx, false, 420, 0), false);
    assert.equal(stage.renderPass(r0, mockCtx, true, -20, -10), false);
    assert.equal(c0.render.length, 0);
    assert.equal(drawCalls.length, 0);

    // 2. 模拟浏览器环境下的零尺寸异常画布 (canvas.width === 0) 与正常路径
    const prevWindowDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'window');
    Object.defineProperty(globalThis, 'window', {
      value: { devicePixelRatio: 2 },
      configurable: true,
      writable: true,
    });
    try {
      const { renderer: brokenRenderer, calls: brokenCalls } = createMockRenderer({
        zeroCanvasAfterResize: true,
      });
      assert.equal(
        stage.renderPass(brokenRenderer, mockCtx, false, 420, 440),
        false,
        '零尺寸离屏画布下应安全返回 false',
      );
      assert.equal(brokenCalls.render.length, 1);
      assert.equal(drawCalls.length, 0, '零尺寸离屏画布不得调用 ctx.drawImage');

      // 正常路径：bodyPass 与 fgPass
      const { renderer: okRenderer, calls: okCalls } = createMockRenderer();
      assert.equal(stage.renderPass(okRenderer, mockCtx, false, 420, 440), true);
      assert.equal(stage.renderPass(okRenderer, mockCtx, true, 420, 440), true);

      assert.equal(okCalls.setPixelRatio[0], 1.6, 'DPR 应被钳制在上限 1.6');
      assert.equal(okCalls.render.length, 2);
      assert.equal(okCalls.render[0].scene, stage.bodyScene);
      assert.equal(okCalls.render[1].scene, stage.fgScene);
      assert.equal(drawCalls.length, 2);
      assert.deepEqual(drawCalls[0].slice(1), [0, 0, 420, 440]);
    } finally {
      if (prevWindowDescriptor) {
        Object.defineProperty(globalThis, 'window', prevWindowDescriptor);
      } else {
        delete globalThis.window;
      }
    }
  });

  it('ArtSpritePart3D 与 PlushArmTube3D 坐标转换、姿态设置与几何更新无异常', () => {
    const { ArtSpritePart3D, PlushArmTube3D, createSpriteTexture, RELIEF_KIND } = stageMod;

    const spriteTex = createSpriteTexture({ width: 128, height: 128 });
    assert.equal(spriteTex.colorSpace, THREE.SRGBColorSpace);
    assert.equal(spriteTex.minFilter, THREE.LinearFilter);
    assert.equal(spriteTex.magFilter, THREE.LinearFilter);
    assert.equal(spriteTex.generateMipmaps, false);
    spriteTex.dispose();

    const tex = new THREE.Texture();
    const part = new ArtSpritePart3D({
      map: tex,
      reliefKind: RELIEF_KIND.ELLIPSOID,
      reliefDepth: 38,
      halfSize: [50, 60],
    });
    part.setArtRect(200, 100, 120, 160, 278, 220, 12);
    // 中心 (260, 180) 相对 (278, 220): x = -18, y = +(220 - 180) = +40, z = 12
    assert.deepEqual(part.mesh.position.toArray(), [-18, 40, 12]);
    part.setPose(0.25, -0.1, 0.08, 15, { mirrorU: true, depthShade: 0.3 });
    assert.equal(part.mesh.rotation.order, 'YXZ');
    assert.equal(part.mesh.rotation.y, 0.25);
    assert.equal(part.mesh.rotation.x, -0.1);
    assert.equal(part.mesh.rotation.z, -0.08);
    assert.equal(part.mesh.renderOrder, 15);
    assert.doesNotThrow(() => part.dispose());
    tex.dispose();

    const arm = new PlushArmTube3D();
    arm.updateCurve(
      new THREE.Vector3(-40, 20, 0),
      new THREE.Vector3(-60, -10, 35),
      new THREE.Vector3(-30, -55, 65),
      18,
      12,
      58,
      0.1,
      new THREE.Vector3(-52, 12, 8),
    );
    assert.equal(arm.group.children.length, 7, '应包含近端袖管 + 远端小臂 + 根球 + 掌球 + 3 趾球');
    assert.equal(arm.group.children[0].renderOrder, 57, '近端袖内根段应位于袖口盖片 (58) 之下');
    assert.equal(arm.group.children[1].renderOrder, 60, '远端小臂应位于袖口盖片 (58) 之上');
    const posAttr = arm.group.children[0].geometry.getAttribute('position');
    const normAttr = arm.group.children[0].geometry.getAttribute('normal');
    for (let i = 0; i < posAttr.array.length; i++) {
      assert.ok(Number.isFinite(posAttr.array[i]), `臂管顶点索引 ${i} 应为有限数`);
    }
    for (let v = 0; v < normAttr.count; v++) {
      const len = Math.hypot(normAttr.getX(v), normAttr.getY(v), normAttr.getZ(v));
      assert.ok(Math.abs(len - 1) < 1e-4, `臂管顶点 ${v} 法线应为单位向量，实际 ${len}`);
    }

    // 校验跨越 |tang.z| = 0.92 阈值时平行输运标架连续无扭转（无缩腰断层）
    arm.updateCurve(
      new THREE.Vector3(-102, 55, 20),
      new THREE.Vector3(-90, 48, 54),
      new THREE.Vector3(-36, 18, 50),
      12,
      11.5,
      58,
      0,
      new THREE.Vector3(-115, 47, 26),
    );
    const radialSegs = 12;
    const rings = normAttr.count / radialSegs - 1;
    for (let r = 0; r < rings; r++) {
      const i0 = r * radialSegs;
      const i1 = (r + 1) * radialSegs;
      const dot =
        normAttr.getX(i0) * normAttr.getX(i1) +
        normAttr.getY(i0) * normAttr.getY(i1) +
        normAttr.getZ(i0) * normAttr.getZ(i1);
      assert.ok(dot > 0.85, `相邻截面环 ${r}->${r + 1} 法线不得发生突变翻转，实际 dot=${dot}`);
    }

    // 校验正对镜头延伸 (|tang.z| > 0.92) 与末端重合退化 (end === ctrl) 分支不产生 NaN
    arm.updateCurve(
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0, 60),
      new THREE.Vector3(0, 0, 60),
      16,
      10,
      22,
      0.1,
    );
    for (let i = 0; i < posAttr.array.length; i++) {
      assert.ok(Number.isFinite(posAttr.array[i]), `退化/正对镜头臂管顶点索引 ${i} 应为有限数`);
    }
    for (const child of arm.group.children) {
      assertFinitePoint3(child.position, 'PlushArmTube3D.child.position');
    }
    assert.doesNotThrow(() => arm.dispose());
  });
});

describe('src/rosewatchMotion.ts', () => {
  it('rosewatchActionDuration 与 isRosewatchAction 精确匹配全部 12 种动作时长契约', () => {
    const { rosewatchActions, isRosewatchAction, rosewatchActionDuration } = motionMod;

    const expectedDurations = {
      dance: 5200,
      finger_dance: 4200,
      twist: 3600,
      walk: 3100,
      stand: 3000,
      wave: 2200,
      delight: 2200,
      shy: 2100,
      pout: 2000,
      crouch: 1600,
      kick: 1400,
      jump: 1200,
    };

    assert.equal(rosewatchActions.length, 12);
    for (const action of rosewatchActions) {
      assert.equal(isRosewatchAction(action), true, `${action} 应被识别为合法动作`);
      assert.equal(
        rosewatchActionDuration(action),
        expectedDurations[action],
        `${action} 时长应为 ${expectedDurations[action]}ms`,
      );
    }
    assert.equal(rosewatchActionDuration(null), 3000, 'null 动作应回退至默认待机时长 3000ms');
    assert.equal(isRosewatchAction('sleep'), false);
    assert.equal(isRosewatchAction(''), false);
  });

  it('stand 与 null 待机保持柔和呼吸微律动（收敛横向摆动、无机械钟摆感）且反向微倾', () => {
    const { getRosewatchMotion } = motionMod;

    // 1. 真实 performance.now() 下 phase > 0 且姿态分量不全为零
    const livePose = getRosewatchMotion('stand', 0);
    assert.ok(Number.isFinite(livePose.phase) && livePose.phase > 0);
    assert.ok(
      Math.abs(livePose.x) + Math.abs(livePose.down) + Math.abs(livePose.yaw) + Math.abs(livePose.lean) > 0,
      '真实时钟下 stand 待机微律动不应全为零',
    );

    // 2. 受控时钟采样验证柔和呼吸幅度与反向平衡关系
    const origNow = performance.now;
    try {
      performance.now = () => 600; // g = 0.6 * 1.9 = 1.14 rad
      const standPose = getRosewatchMotion('stand', 0);
      const nullPose = getRosewatchMotion(null, 0);

      assert.ok(Math.abs(standPose.x) > 1.2 && Math.abs(standPose.x) <= 1.85, `stand.x 幅度异常: ${standPose.x}`);
      assert.ok(standPose.down > 0.3 && standPose.down <= 2.25, `stand.down 幅度异常: ${standPose.down}`);
      assert.ok(Math.abs(standPose.yaw) > 0.025 && Math.abs(standPose.yaw) <= 0.042, `stand.yaw 幅度异常: ${standPose.yaw}`);
      assert.ok(Math.abs(standPose.lean) > 0.01 && Math.abs(standPose.lean) <= 0.016, `stand.lean 幅度异常: ${standPose.lean}`);
      assert.equal(Math.sign(standPose.yaw), -Math.sign(standPose.lean), 'stand 待机应保持 yaw 与 lean 反号平衡');
      assert.equal(standPose.arms, 0, 'stand 待机不强制接管手部权重');
      assert.deepEqual(nullPose, standPose, 'action=null 应与 stand 产出一致待机律动');
    } finally {
      performance.now = origNow;
    }
  });

  it('twist (3.6s) 与 finger_dance (4.2s) 呈现流行舞卡点切步、不对称对角剪影与三段手势舞切换', () => {
    const { getRosewatchMotion, bodyMotionArm } = motionMod;
    const { project } = rigMod;

    // 1. twist 在正反切拍点覆盖双向定格（Hit-Hold-Switch）且双臂高低错落，尾声切为单脚俏皮轻踢
    const twA = getRosewatchMotion('twist', 600, 'right');
    const twB = getRosewatchMotion('twist', 1520, 'right');
    assert.equal(Math.sign(twA.yaw), -Math.sign(twB.yaw), 'twist 应在不同 2 拍乐句间干脆切换定格方向');
    assert.ok(Math.abs(twA.yaw) > 0.08 && Math.abs(twB.yaw) > 0.08, 'twist 定格段应有清晰微偏航角度');

    const twEnd = getRosewatchMotion('twist', 3000, 'right');
    const endLiftDiff = Math.abs(project(twEnd.left).y - project(twEnd.right).y);
    assert.ok(endLiftDiff > 24, `twist 尾声应呈现单脚轻踢 Ending Pose，实际抬腿差 ${endLiftDiff}`);

    // 2. finger_dance 三段手势（APT. 叠手 -> 托脸歪头 -> 头顶比心）空间形态显著不同
    const fd1 = getRosewatchMotion('finger_dance', 650, 'right');
    const fd2 = getRosewatchMotion('finger_dance', 2000, 'right');
    const fd3 = getRosewatchMotion('finger_dance', 3250, 'right');
    assert.ok(Math.abs(fd1.x) < 1.5, 'finger_dance P1 APT. 叠手段躯干应保持居中稳态');
    assert.ok(Math.abs(fd2.x) > 5, 'finger_dance P2 托脸切拍段应有俏皮微偏重心');

    const fdArmP1 = bodyMotionArm('finger_dance', 'right', fd1, 0.65, 'right');
    const fdArmP2 = bodyMotionArm('finger_dance', 'right', fd2, 2.0, 'right');
    const fdArmP3 = bodyMotionArm('finger_dance', 'right', fd3, 3.25, 'right');
    assert.equal(fdArmP2.palm, 'chin', 'finger_dance P2 领舞侧应为托脸 chin 手势');
    assert.equal(fdArmP3.palm, 'wave', 'finger_dance P3 头顶比心应切换为挥扬 wave 手势');
    assert.ok(project(fdArmP3.wrist).y < project(fdArmP1.wrist).y - 90, 'P3 头顶比心手腕应显著高于 P1 胸前叠手');
  });

  it('三段式流行主打舞 dance (5.2s) 在 0.65s / 2.35s / 4.55s 呈现显著不同的身体律动与手部编舞姿态', () => {
    const { getRosewatchMotion, bodyMotionArm } = motionMod;
    const { solveArm, project } = rigMod;

    // 乐句 1 (0.65s): APT. 居中交替叠手拍点
    const m1 = getRosewatchMotion('dance', 650, 'right');
    const l1 = bodyMotionArm('dance', 'left', m1, 0.65, 'right');
    const r1 = bodyMotionArm('dance', 'right', m1, 0.65, 'right');

    // 乐句 2 (2.35s): Super Shy 切步定格 + 不对称高举斜挥与胸前收手
    const m2 = getRosewatchMotion('dance', 2350, 'right');
    const l2 = bodyMotionArm('dance', 'left', m2, 2.35, 'right');
    const r2 = bodyMotionArm('dance', 'right', m2, 2.35, 'right');

    // 乐句 3 (4.55s): 《爱你》单脚轻踢 Ending Pose + 高举绽放/托脸定格
    const m3 = getRosewatchMotion('dance', 4550, 'right');
    const l3 = bodyMotionArm('dance', 'left', m3, 4.55, 'right');
    const r3 = bodyMotionArm('dance', 'right', m3, 4.55, 'right');

    // 1. 身体姿态三段差异：P1 居中、P2 阶梯定格侧移、P3 Ending 支撑重心与单脚轻踢
    assert.ok(Math.abs(m1.x) < 1.5, `0.65s APT. 段应居中立稳，实际 x=${m1.x}`);
    assert.ok(Math.abs(m2.x) > 15, `2.35s Super Shy 切步段应有清晰定格侧移，实际 x=${m2.x}`);
    assert.ok(Math.abs(m3.x - m2.x) > 10, `4.55s Ending 重心 (${m3.x}) 应与 2.35s (${m2.x}) 区分`);
    assert.ok(Math.abs(project(m3.left).y - project(m3.right).y) > 25, '4.55s Ending Pose 应有单脚俏皮轻踢');

    // 2. 手部编舞三段差异：
    // P2 不对称：一侧高举斜挥 ('wave')，另一侧胸前轻收 ('chin')
    assert.notEqual(l2.palm, r2.palm, '2.35s Super Shy 左右手应处于高举斜挥与胸前轻收的不对称剪影');
    assert.ok(
      [l2.palm, r2.palm].includes('wave') && [l2.palm, r2.palm].includes('chin'),
      '2.35s 应同时包含高举 wave 与轻收 chin 手势',
    );
    // P3 Ending Pose：领舞侧斜上绽放 ('wave')，另一侧托脸定格 ('chin')
    assert.equal(r3.palm, 'wave');
    assert.equal(l3.palm, 'chin');

    // 经 IK 求解后三段双手末端 3D 空间位置两两显著不同
    const solvedR1 = solveArm('right', r1).end;
    const solvedR2 = solveArm('right', r2).end;
    const solvedR3 = solveArm('right', r3).end;
    const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
    assert.ok(dist(solvedR1, solvedR2) > 40, '0.65s 与 2.35s 右手 IK 末端空间距离应 > 40');
    assert.ok(dist(solvedR2, solvedR3) > 25, '2.35s 与 4.55s 右手 IK 末端空间距离应 > 25');
    assert.ok(dist(solvedR1, solvedR3) > 40, '0.65s 与 4.55s 右手 IK 末端空间距离应 > 40');
  });

  it('全动作矩阵 getRosewatchMotion / bodyMotionArm / dragMotionArm 有限性及骨骼长度守恒', () => {
    const {
      rosewatchActions,
      getRosewatchMotion,
      bodyMotionArm,
      getRosewatchDragMotion,
      dragMotionArm,
      torsoOffset,
    } = motionMod;
    const { armRest, solveArm, magnitude, subtract } = rigMod;

    const expectedArmLengths = {
      left: {
        upper: magnitude(subtract(armRest.left.elbow, armRest.left.shoulder)),
        lower: magnitude(subtract(armRest.left.wrist, armRest.left.elbow)),
      },
      right: {
        upper: magnitude(subtract(armRest.right.elbow, armRest.right.shoulder)),
        lower: magnitude(subtract(armRest.right.wrist, armRest.right.elbow)),
      },
    };

    const sampleAges = [0, 250, 800, 1500, 2500, 4200, 5500];
    for (const action of rosewatchActions) {
      for (const leads of ['left', 'right']) {
        for (const age of sampleAges) {
          const motion = getRosewatchMotion(action, age, leads);
          for (const key of ['x', 'down', 'yaw', 'lean', 'arms', 'phase', 'fingers']) {
            assert.ok(Number.isFinite(motion[key]), `${action}(age=${age},leads=${leads}).${key} 非有限数`);
          }
          assertFinitePoint3(motion.left, `${action}.left`);
          assertFinitePoint3(motion.right, `${action}.right`);

          const off = torsoOffset(208, 214, motion);
          assert.ok(Number.isFinite(off.x) && Number.isFinite(off.y), `${action} torsoOffset 非有限数`);

          for (const side of ['left', 'right']) {
            const intent = bodyMotionArm(action, side, motion, age / 1000, leads);
            assertFinitePoint3(intent.wrist, `${action}.${side}.wrist`);
            assertFinitePoint3(intent.elbowGuide, `${action}.${side}.elbowGuide`);
            assertFinitePoint3(intent.fingertipDirection, `${action}.${side}.fingertipDirection`);
            assert.ok(Number.isFinite(intent.palmRoll ?? 0), `${action}.${side}.palmRoll 非有限数`);

            const solved = solveArm(side, intent);
            assertFinitePoint3(solved.root, `${action}.${side}.solved.root`);
            assertFinitePoint3(solved.joint, `${action}.${side}.solved.joint`);
            assertFinitePoint3(solved.end, `${action}.${side}.solved.end`);
            assertFinitePoint3(solved.fingers, `${action}.${side}.solved.fingers`);

            const upperLen = magnitude(subtract(solved.joint, solved.root));
            const lowerLen = magnitude(subtract(solved.end, solved.joint));
            assert.ok(
              Math.abs(upperLen - expectedArmLengths[side].upper) < 1e-5,
              `${action}.${side} 上臂骨长不守恒: got=${upperLen}`,
            );
            assert.ok(
              Math.abs(lowerLen - expectedArmLengths[side].lower) < 1e-5,
              `${action}.${side} 前臂骨长不守恒: got=${lowerLen}`,
            );
          }
        }
      }
    }

    // 校验拖拽悬空与落地缓冲动作链有限性
    const dragPose = getRosewatchDragMotion(1, 0.45, 180, 0.35);
    assert.ok(dragPose.down < -20, `拖拽提起 lift=1 时身体应上提 (down < -20)，实际 ${dragPose.down}`);
    assertFinitePoint3(dragPose.left, 'dragPose.left');
    assertFinitePoint3(dragPose.right, 'dragPose.right');
    for (const side of ['left', 'right']) {
      const dragArm = dragMotionArm(side, 1, 0.45, 0.35, 180);
      const solvedDrag = solveArm(side, dragArm);
      assertFinitePoint3(solvedDrag.end, `dragArm.${side}.end`);
    }
  });
});

describe('src/standingFlatSpace.ts', () => {
  it('flatYaw 在小角度近似线性、在大角度饱和于 ±max 且单调奇对称；flatPitch 硬限幅', () => {
    const { FLAT, flatYaw, flatPitch } = flatMod;
    assert.ok(Math.abs(flatYaw(0.02, FLAT.bodyYaw) - 0.02) < 1e-3, '小角度应近似线性');
    for (const raw of [0.3, 0.8, 3, 100]) {
      assert.ok(Math.abs(flatYaw(raw, FLAT.bodyYaw)) <= FLAT.bodyYaw + 1e-9, `body yaw(${raw}) 不得超过 ${FLAT.bodyYaw}`);
      assert.ok(Math.abs(flatYaw(raw, FLAT.headYaw)) <= FLAT.headYaw + 1e-9, `head yaw(${raw}) 不得超过 ${FLAT.headYaw}`);
      assert.equal(flatYaw(-raw, FLAT.bodyYaw), -flatYaw(raw, FLAT.bodyYaw), '应关于零点奇对称');
    }
    assert.ok(flatYaw(0.2, FLAT.bodyYaw) < flatYaw(0.4, FLAT.bodyYaw), '应单调递增');
    assert.equal(flatPitch(5), FLAT.pitch);
    assert.equal(flatPitch(-5), -FLAT.pitch);
    assert.equal(flatPitch(0.03), 0.03);
    assert.ok(FLAT.relief < 1 && FLAT.z < 1, '浮雕与 Z 位移应被压缩');
  });

  it('sleeveRotation 使衣袖静止轴线旋转后严格指向手臂方向（袖管与小臂同轴，不穿模）', () => {
    const { sleeveRotation } = flatMod;
    const pivot = { x: 160, y: 268 };
    const restMouth = { x: 139, y: 289 };
    const rest = { x: restMouth.x - pivot.x, y: restMouth.y - pivot.y };
    const dirs = [[-1, -1], [-1, 0.2], [0, 1], [1, 0.4], [1, -1], [0.1, -1], [-0.3, 1]];
    for (const [dx, dyUp] of dirs) {
      const delta = sleeveRotation(pivot, restMouth, dx, dyUp);
      assert.ok(delta >= -Math.PI && delta <= Math.PI, `delta 应落在 [-π, π]，实际 ${delta}`);
      // 屏幕坐标系 (Y 向下) 顺时针旋转 delta
      const rx = rest.x * Math.cos(delta) - rest.y * Math.sin(delta);
      const ry = rest.x * Math.sin(delta) + rest.y * Math.cos(delta);
      const len = Math.hypot(rx, ry), want = Math.hypot(dx, dyUp);
      assert.ok(Math.abs(rx / len - dx / want) < 1e-9 && Math.abs(ry / len - -dyUp / want) < 1e-9, `旋转后轴线应指向 (${dx}, ${dyUp})`);
    }
    // 目标方向恰为静止轴线时无需旋转
    assert.ok(Math.abs(sleeveRotation(pivot, restMouth, rest.x, -rest.y)) < 1e-9);
  });

  it('torsoOffset 对偏航封顶 ±0.16，使头/肩偏移与扁平躯干保持连接', () => {
    const { torsoOffset, getRosewatchMotion } = motionMod;
    const base = getRosewatchMotion('stand', 0);
    const small = torsoOffset(278, 172, { ...base, yaw: 0.16, lean: 0 });
    const huge = torsoOffset(278, 172, { ...base, yaw: 0.9, lean: 0 });
    assert.deepEqual(huge, small, '超过上限的偏航不应继续增加肩颈偏移');
    assert.ok(Math.abs(huge.x) < 4.5, `颈部偏移应被压缩在数像素内，实际 ${huge.x}`);
  });
});

describe('src/standingSkinnedMesh3d.ts', () => {
  it('SkinnedArtMesh3D 顶点骨骼权重严格归一化为 1.0，零姿态恒等映射，父子 2D DQ 骨骼层级旋转精确叠加', () => {
    const { SkinnedArtMesh3D } = skinnedMod;
    const bones = [
      { name: 'torso', parent: -1, pivotX: 250, pivotY: 340 },
      { name: 'head', parent: 0, pivotX: 250, pivotY: 224 },
      { name: 'leftArm', parent: 0, pivotX: 164, pivotY: 268 },
    ];
    const rig = new SkinnedArtMesh3D({
      map: new THREE.Texture(),
      artRect: [40, 0, 420, 460],
      segX: 12,
      segY: 16,
      bones,
      sampleWeights: (x, y) => [1, y < 224 ? 3 : 0.1, x < 164 ? 4 : 0],
      sampleFgMask: (x) => (x < 120 ? 1 : 0),
    });

    const wgts = rig.mesh.geometry.attributes.aBoneWgt;
    for (let i = 0; i < wgts.count; i++) {
      const sum = wgts.getX(i) + wgts.getY(i) + wgts.getZ(i) + wgts.getW(i);
      assert.ok(Math.abs(sum - 1) < 1e-5, `顶点 ${i} 骨骼权重和应为 1.0，实际 ${sum}`);
    }

    const identity = bones.map(() => ({ rot: 0, tx: 0, ty: 0, scale: 1, z: 0 }));
    rig.syncBones(identity, 250, 230, 1400, 0, 0, false, false);
    const idPt = rig.transformPointByBone(2, 100, 326);
    assert.ok(Math.abs(idPt.x - 100) < 1e-5 && Math.abs(idPt.y - 326) < 1e-5, '零姿态应恒等映射');

    // 父骨骼平移 (+10, -5) 且子骨骼顺时针旋转 90° (π/2)
    const posed = [
      { rot: 0, tx: 10, ty: -5, scale: 1, z: 0 },
      { rot: 0, tx: 0, ty: 0, scale: 1, z: 0 },
      { rot: Math.PI / 2, tx: 0, ty: 0, scale: 1, z: 0 },
    ];
    rig.syncBones(posed, 250, 230, 1400, 0.1, 0.05, true, false);
    // 左臂尖端相对枢轴 (-64, 0) 顺时针旋转 90° -> (0, -64)，叠加父平移 (+10, -5) -> (174, 199)
    const tip = rig.transformPointByBone(2, 100, 268);
    assert.ok(Math.abs(tip.x - 174) < 1e-4 && Math.abs(tip.y - 199) < 1e-4, `期望 (174, 199)，实际 (${tip.x}, ${tip.y})`);
    assert.equal(rig.fgMesh.material.uniforms.uFgActive.value.x, 1);
    assert.equal(rig.fgMesh.material.uniforms.uFgActive.value.y, 0);
    rig.dispose();
  });

  it('2D 双四元数保体积蒙皮在 90° 关节半权重处保持 100% 半径零塌陷（无 LBS cos(45°) 缩瘪）', () => {
    const { SkinnedArtMesh3D, evalDQSkinPoint } = skinnedMod;
    const pivot = { x: 164, y: 268 };
    const bones = [
      { name: 'torso', parent: -1, pivotX: 250, pivotY: 340 },
      { name: 'arm', parent: 0, pivotX: pivot.x, pivotY: pivot.y },
    ];
    const rig = new SkinnedArtMesh3D({
      map: new THREE.Texture(),
      artRect: [40, 0, 420, 460],
      segX: 4,
      segY: 4,
      bones,
      sampleWeights: () => [0.5, 0.5],
    });
    rig.syncBones([
      { rot: 0, tx: 0, ty: 0, scale: 1, z: 0 },
      { rot: Math.PI / 2, tx: 0, ty: 0, scale: 1, z: 0 },
    ], 250, 230, 1400, 0, 0, false, false);

    // 关节边缘测试点距离枢轴 20px：50%/50% 混合后必须仍距离枢轴精确 20px 且旋转 45°
    const testX = pivot.x - 20, testY = pivot.y;
    const out = evalDQSkinPoint(testX, testY, rig.dq0, rig.dq1, [0, 1], [0.5, 0.5]);
    const radius = Math.hypot(out.x - pivot.x, out.y - pivot.y);
    assert.ok(Math.abs(radius - 20) < 1e-4, `DQ 蒙皮半径必须严格保持 20px 零瘪陷，实际 ${radius}`);
    const ang = Math.atan2(out.y - pivot.y, out.x - pivot.x);
    assert.ok(Math.abs(ang - (-Math.PI * 0.75)) < 1e-4, `期望旋转至 -135° (-2.356)，实际 ${ang}`);
    rig.dispose();
  });

  it('bakeGeodesicWeights 严格沿不透明像素传播权重，透明空隙完全阻断跨区域穿透', () => {
    const { bakeGeodesicWeights } = skinnedMod;
    const gw = 40, gh = 40;
    const alpha = new Uint8Array(gw * gh);
    // 构造两块被透明空隙隔开的实体：左岛 x∈[4..12] (手臂) 与右岛 x∈[22..35] (肚皮)
    for (let y = 10; y < 30; y++) {
      for (let x = 4; x <= 12; x++) alpha[y * gw + x] = 255;
      for (let x = 22; x <= 35; x++) alpha[y * gw + x] = 255;
    }
    const sampler = bakeGeodesicWeights(alpha, gw, gh, [0, 0, 40, 40], 2, [
      { boneIdx: 0, ax: 28, ay: 15, bx: 28, by: 25, radius: 2, falloff: 8 },
      { boneIdx: 1, ax: 8, ay: 15, bx: 8, by: 25, radius: 2, falloff: 8 },
    ]);
    // 肚皮区域内：手臂骨 (1) 权重必须严格为 0，躯干骨 (0) 权重大于 0
    const bellyW = sampler(24, 20);
    assert.ok(bellyW[0] > 0.5 && bellyW[1] === 0, `肚皮不应受到隔离手臂骨影响，实际 [${bellyW}]`);
    // 手臂区域内：躯干骨 (0) 权重必须严格为 0，手臂骨 (1) 权重大于 0
    const armW = sampler(8, 20);
    assert.ok(armW[1] > 0.5 && armW[0] === 0, `隔离手臂不应受到肚皮骨影响，实际 [${armW}]`);

    // 传入 alphaMask 时应剪除全透明背景四边形，阻断跨空隙三角面拉伸
    const { SkinnedArtMesh3D } = skinnedMod;
    const fullRig = new SkinnedArtMesh3D({
      map: new THREE.Texture(), artRect: [0, 0, 40, 40], segX: 20, segY: 20,
      bones: [{ name: 'b0', parent: -1, pivotX: 28, pivotY: 20 }, { name: 'b1', parent: 0, pivotX: 8, pivotY: 20 }],
      sampleWeights: sampler,
    });
    const prunedRig = new SkinnedArtMesh3D({
      map: new THREE.Texture(), artRect: [0, 0, 40, 40], segX: 20, segY: 20,
      bones: [{ name: 'b0', parent: -1, pivotX: 28, pivotY: 20 }, { name: 'b1', parent: 0, pivotX: 8, pivotY: 20 }],
      sampleWeights: sampler,
      alphaMask: { data: alpha, width: gw, height: gh },
    });
    assert.ok(
      prunedRig.mesh.geometry.index.count < fullRig.mesh.geometry.index.count * 0.5,
      '透明空隙四边形应被大量剪除，防止跨腋下/腕尾三角面拉伸',
    );
    fullRig.dispose();
    prunedRig.dispose();
  });

  it('solveRigidArm2D 严格保持人体刚性大臂 L1 与小臂 L2 恒定骨长（scale=1 零泵动）并遵守屈肘极限', () => {
    const { solveRigidArm2D, ROSEWATCH_ARM_REST } = skinnedMod;
    for (const side of ['left', 'right']) {
      const { shoulder, elbow, wrist } = ROSEWATCH_ARM_REST[side];
      const L1 = Math.hypot(elbow.x - shoulder.x, elbow.y - shoulder.y);
      const L2 = Math.hypot(wrist.x - elbow.x, wrist.y - elbow.y);
      const sideSign = side === 'left' ? -1 : 1;

      const targets = [
        { x: shoulder.x - 40, y: shoulder.y + 130 }, // 自然下垂
        { x: shoulder.x + 25, y: shoulder.y + 135 }, // 打字内收
        { x: shoulder.x - 85, y: shoulder.y - 75 },  // 宅舞高举
        { x: shoulder.x + 260, y: shoulder.y + 20 }, // 超限伸展
        { x: shoulder.x + 10, y: shoulder.y - 25 },  // 极近脸部透视缩短
      ];
      let prevSign = 0;
      for (const tgt of targets) {
        const res = solveRigidArm2D(shoulder, tgt, elbow, L1, L2, sideSign, prevSign);
        prevSign = res.bendSign;
        const d1 = Math.hypot(res.elbow.x - shoulder.x, res.elbow.y - shoulder.y);
        const d2 = Math.hypot(res.wrist.x - res.elbow.x, res.wrist.y - res.elbow.y);
        assert.ok(Math.abs(d1 - L1) < 1e-4, `${side} 大臂骨长必须严格等于 ${L1}，实际 ${d1}`);
        assert.ok(Math.abs(d2 - L2) < 1e-4, `${side} 小臂骨长必须严格等于 ${L2}，实际 ${d2}`);
        assert.ok(res.foreSlide <= 0 && res.foreSlide >= -20, `foreSlide 应落在 [-20, 0]，实际 ${res.foreSlide}`);
      }
      // 屈肘状态下即使 guideElbow 突然跨线反向，滞回锁也必须保持同侧不跳变抽搐
      const bentTarget = { x: shoulder.x + sideSign * 80, y: shoulder.y + 80 };
      const first = solveRigidArm2D(shoulder, bentTarget, { x: shoulder.x + sideSign * 90, y: shoulder.y + 40 }, L1, L2, sideSign, 0);
      const flipped = solveRigidArm2D(shoulder, bentTarget, { x: shoulder.x - sideSign * 90, y: shoulder.y + 40 }, L1, L2, sideSign, first.bendSign);
      assert.equal(flipped.bendSign, first.bendSign, `${side} 屈肘大角度时不得发生肘侧跳变抽搐`);
      // 极近目标时应触发纵向微滑而非拉伸/压扁宽度
      const near = solveRigidArm2D(shoulder, { x: shoulder.x + 12, y: shoulder.y - 20 }, elbow, L1, L2, sideSign, first.bendSign);
      assert.ok(near.foreSlide < -5, `极近目标应启用纵向微滑 foreSlide < -5，实际 ${near.foreSlide}`);
    }
  });

  it('stepContinuousRigidArm 在全段 60Hz 流行舞与大幅摆臂下零抽搐跳变，且手腕航向严格锁在 ±0.35 rad 内', () => {
    const { stepContinuousRigidArm, ROSEWATCH_ARM_REST } = skinnedMod;
    const { bodyMotionArm, getRosewatchMotion, rosewatchActionDuration } = motionMod;
    const { project, solveArm } = rigMod;
    const wrap = (a) => { let d = a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };

    for (const side of ['left', 'right']) {
      const rest = ROSEWATCH_ARM_REST[side];
      const state = { upperRot: 0, lowerRot: 0, upperSlide: 0, foreSlide: 0, ready: false };
      let prevU = 0, prevL = 0;
      for (const action of ['dance', 'finger_dance', 'twist', 'wave', 'delight']) {
        const totalFrames = Math.ceil((rosewatchActionDuration(action) / 1000) * 60);
        for (const leads of ['left', 'right']) {
          state.ready = false;
          for (let frame = 0; frame <= totalFrames; frame++) {
            const ageMs = (frame / 60) * 1000;
            const motion = getRosewatchMotion(action, ageMs, leads);
            const intent = bodyMotionArm(action, side, motion, frame / 60, leads);
            const solved = solveArm(side, intent);
            const root2d = project(solved.root);
            const el2d = project(solved.joint);
            const wr2d = project(solved.end);
            const rawHeading = Math.atan2(wr2d.y - el2d.y, wr2d.x - el2d.x) + 1.1; // 模拟大偏离手腕输入
            const out = stepContinuousRigidArm(rest, root2d, el2d, wr2d, rawHeading, state);
            assert.ok(Math.abs(out.lowerRot) <= 2.0001, `${action} 肘弯角超出解剖极限: ${out.lowerRot}`);
            if (frame > 0) {
              assert.ok(Math.abs(out.upperRot - prevU) < 0.45, `${action}@f${frame} ${side} 大臂出现抽搐跳变: ${out.upperRot - prevU}`);
              assert.ok(Math.abs(out.lowerRot - prevL) < 0.45, `${action}@f${frame} ${side} 小臂出现抽搐跳变: ${out.lowerRot - prevL}`);
            }
            const foreAng = Math.atan2(wr2d.y - el2d.y, wr2d.x - el2d.x);
            const safe = out.safeHeadingFromFore(foreAng);
            assert.ok(Math.abs(wrap(safe - foreAng)) <= 0.35, `手腕航向相对小臂不得异常偏折: ${wrap(safe - foreAng)}`);
            prevU = out.upperRot;
            prevL = out.lowerRot;
          }
        }
      }
    }
  });

  it('新流行舞编舞满足居中卡点、不对称高低剪影与单脚轻踢 Ending Pose 契约', () => {
    const { bodyMotionArm, getRosewatchMotion } = motionMod;
    const { project } = rigMod;

    // 1. finger_dance 前段（APT. 叠手律动）躯干居中无左右摆锤，双掌呈明显上下高低错落
    const aptMotion = getRosewatchMotion('finger_dance', 650, 'right');
    assert.ok(Math.abs(aptMotion.x) < 1.5, `APT. 律动段躯干应保持居中不左右摇摆，实际 x=${aptMotion.x}`);
    const aptL = project(bodyMotionArm('finger_dance', 'left', aptMotion, 0.65, 'right').wrist);
    const aptR = project(bodyMotionArm('finger_dance', 'right', aptMotion, 0.65, 'right').wrist);
    assert.ok(Math.abs(aptL.y - aptR.y) > 18, `APT. 叠手双掌应具明显上下高度差，实际 |Δy|=${Math.abs(aptL.y - aptR.y)}`);

    // 2. twist 与 dance 中段（Super Shy 切步斜挥）呈现明显不对称高低臂剪影
    const twistMotion = getRosewatchMotion('twist', 1100, 'right');
    const twL = project(bodyMotionArm('twist', 'left', twistMotion, 1.1, 'right').wrist);
    const twR = project(bodyMotionArm('twist', 'right', twistMotion, 1.1, 'right').wrist);
    assert.ok(Math.abs(twL.y - twR.y) > 65, `Super Shy 不对称斜挥双臂应具清晰高低落差，实际 |Δy|=${Math.abs(twL.y - twR.y)}`);

    // 3. dance 尾声（《爱你》Ending Pose）呈现单脚俏皮轻踢（单脚明显抬离地面）
    const endMotion = getRosewatchMotion('dance', 4550, 'right');
    const liftDiff = Math.abs(project(endMotion.left).y - project(endMotion.right).y);
    assert.ok(liftDiff > 25, `dance Ending Pose 应有单脚轻踢抬腿高度差，实际 ${liftDiff}`);

    // 4. stand 待机收敛横向摆动，避免机械钟摆感
    const standMotion = getRosewatchMotion('stand', 0, 'right');
    assert.ok(Math.abs(standMotion.x) <= 2.0, `待机横向微移应 <= 2.0px，实际 ${standMotion.x}`);
  });
});

describe('src/standingActivityScheduler.ts', () => {
  it('初次开启约 1.2s 后仅触发 1 次开场随机动作，后续无人操作绝不自动轮播', () => {
    const { StandingActivityScheduler } = schedulerMod;
    const sched = new StandingActivityScheduler();

    // 首次更新在 t=1000 武装开场倒计时 -> 到 t=2199 不触发，t=2200 触发开场
    assert.equal(sched.shouldTrigger(1000, false, false), false);
    assert.equal(sched.shouldTrigger(2199, false, false), false);
    assert.equal(sched.shouldTrigger(2200, false, false), true, '初次开启 1.2s 后应触发 1 次开场随机动作');
    sched.recordActionStarted(2200 + 4000, 0.5);

    // 后续无人活动长达 5 分钟内永不再自动触发
    for (let t = 6300; t <= 310000; t += 1000) {
      assert.equal(sched.shouldTrigger(t, false, false), false, `无人状态下 t=${t}ms 不得自动触发动作`);
    }

    // 切品种/重置后重新武装 1 次开场随机动作
    sched.reset();
    assert.equal(sched.shouldTrigger(400000, false, false), false);
    assert.equal(sched.shouldTrigger(401200, false, false), true, 'reset 后应重新触发 1 次开场随机动作');
  });

  it('键鼠活跃需达阈值（含节流防抖）并停手 1.8s 才触发，且严格受 18–28s 冷却与近期窗口约束', () => {
    const { StandingActivityScheduler } = schedulerMod;
    const sched = new StandingActivityScheduler();

    // 消费开场动作（在 t=5000 结束，rand=0.5 -> 冷却至 5000 + 18000 + 5000 = 28000）
    sched.recordActionStarted(5000, 0.5);

    // 1. 冷却期内打字并停手：不触发，且超过 8s 窗口后不产生延迟幽灵触发
    for (let i = 0; i < 10; i++) sched.recordKey(10000 + i * 120, false);
    assert.equal(sched.shouldTrigger(13500, false, false), false, '冷却期内不得触发');
    assert.equal(sched.shouldTrigger(29000, false, false), false, '冷却前早已停手的陈旧活跃不得延迟触发');

    // 2. 高频 repeat 键与 <260ms 鼠标抖动被节流过滤，未满 8 点不触发
    for (let i = 0; i < 12; i++) sched.recordKey(30000 + i * 30, i > 0); // 仅第 1 次有效，其余 <180ms repeat 被忽略
    for (let i = 0; i < 10; i++) sched.recordMouse(30500 + i * 50); // 每 260ms 才计 1 点（~2点）
    assert.equal(sched.shouldTrigger(33500, false, false), false, '未达有效活跃阈值不应触发');

    // 3. 冷却已过且有效敲击达标（8 次非重复按键），停手 1.8s 后精准触发，随后再次进入冷却
    for (let i = 0; i < 8; i++) sched.recordKey(35000 + i * 150, false); // lastActivityAt = 36050
    assert.equal(sched.shouldTrigger(37500, false, false), false, '停手不足 1.8s 不应打断用户');
    assert.equal(sched.shouldTrigger(37900, false, false), true, '停手 >= 1.8s 且过冷却应触发随机动作');
    sched.recordActionStarted(37900 + 3600, 0);
    assert.equal(sched.shouldTrigger(45000, false, false), false, '刚播完进入新冷却后不得立刻再次触发');
  });

  it('拖拽放下、主动抚摸与直接点击反应协调触发，开场前点击不重复播开场动作', () => {
    const { StandingActivityScheduler } = schedulerMod;
    const sched = new StandingActivityScheduler();

    // 开场前直接点击角色 -> 消费开场，后续安静待机不再补播开场
    assert.equal(sched.shouldTrigger(1000, false, false), false);
    sched.recordTapReaction(1500 + 2000); // reaction ends 3500, cooldown = 3500 + 13500 = 17000
    assert.equal(sched.shouldTrigger(4000, false, false), false, '直接点击后不应再补播开场动作');

    // 拖拽放下落地 750ms 后在满足 dragDropCooldownMs (8s) 时自然响应
    sched.recordDragRelease(12000);
    assert.equal(sched.shouldTrigger(12500, false, false), false, '落地未满 750ms 暂不触发');
    assert.equal(sched.shouldTrigger(12800, false, false), true, '落地满 750ms 且距上次动作结束 >= 8s 应响应');
    sched.recordActionStarted(12800 + 2200, 0); // ends 15000, cooldown until 33000

    // 主动抚摸 4 次（每次 +2 点，间隔 >= 450ms）停手 1.8s 后触发
    for (let i = 0; i < 4; i++) sched.recordPet(34000 + i * 500); // last = 35500
    assert.equal(sched.shouldTrigger(37400, false, false), true, '累计 4 次抚摸停手 1.8s 且过冷却应触发');
  });
});
