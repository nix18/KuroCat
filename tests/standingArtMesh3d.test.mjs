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
let volumeMod;
let bioMod;
let contactMod;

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
      path.join(projectRoot, 'src/standingVolumeField.ts'),
      path.join(projectRoot, 'src/standingBioVitality.ts'),
      path.join(projectRoot, 'src/standingContactShadow.ts'),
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
  volumeMod = await import(pathToFileURL(path.join(tmpDir, 'standingVolumeField.mjs')).href);
  bioMod = await import(pathToFileURL(path.join(tmpDir, 'standingBioVitality.mjs')).href);
  contactMod = await import(pathToFileURL(path.join(tmpDir, 'standingContactShadow.mjs')).href);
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

describe('src/standingVolumeField.ts', () => {
  it('computeSquaredEDT2D 在非对称形状与贴画布边缘图形上与暴力欧氏距离逐像素精确匹配（验证四周 1px 虚拟透明边界倒角）', () => {
    const { computeSquaredEDT2D } = volumeMod;

    const bruteForceSquaredEDT2D = (inside, w, h) => {
      const out = new Float32Array(w * h);
      const outsidePts = [];
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          if (inside[y * w + x] === 0) outsidePts.push([x, y]);
        }
      }
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = y * w + x;
          if (inside[i] === 0) {
            out[i] = 0;
            continue;
          }
          // 四周 1px 虚拟透明边界：(-1, y), (w, y), (x, -1), (x, h)
          let best = Math.min(
            (x + 1) * (x + 1),
            (w - x) * (w - x),
            (y + 1) * (y + 1),
            (h - y) * (h - y),
          );
          for (let k = 0; k < outsidePts.length; k++) {
            const dx = x - outsidePts[k][0];
            const dy = y - outsidePts[k][1];
            const d2 = dx * dx + dy * dy;
            if (d2 < best) best = d2;
          }
          out[i] = best;
        }
      }
      return out;
    };

    // 1. 非对称非方形掩膜：含贴顶/贴左/贴右 L 形主体、内部镂空孔洞、斜角凸耳与孤立像素
    const w1 = 23;
    const h1 = 19;
    const asymMask = new Uint8Array(w1 * h1);
    for (let y = 0; y < h1; y++) {
      for (let x = 0; x < w1; x++) {
        const inVertBar = x <= 8 && y <= 14;
        const inHorizBar = y >= 7 && y <= 13 && x <= 22;
        const inDiagonalEar = x >= 11 && x <= 17 && y >= 2 && y <= 7 && x - y <= 11;
        const inHole = x >= 3 && x <= 5 && y >= 9 && y <= 11;
        if ((inVertBar || inHorizBar || inDiagonalEar) && !inHole) {
          asymMask[y * w1 + x] = 1;
        }
      }
    }
    asymMask[16 * w1 + 19] = 1; // 孤立不透明像素

    const gotAsym = computeSquaredEDT2D(asymMask, w1, h1);
    const expAsym = bruteForceSquaredEDT2D(asymMask, w1, h1);
    assert.equal(gotAsym.length, expAsym.length);
    for (let i = 0; i < expAsym.length; i++) {
      assert.equal(
        gotAsym[i],
        expAsym[i],
        `非对称掩膜像素 ${i} (x=${i % w1}, y=${Math.floor(i / w1)}) EDT² 不匹配: got=${gotAsym[i]}, exp=${expAsym[i]}`,
      );
    }

    // 2. 贴满四周画布边缘的全不透明矩形：验证四周 1px 虚拟透明边界产生精确倒角距离
    const w2 = 15;
    const h2 = 11;
    const fullMask = new Uint8Array(w2 * h2).fill(1);
    const gotFull = computeSquaredEDT2D(fullMask, w2, h2);
    const expFull = bruteForceSquaredEDT2D(fullMask, w2, h2);
    for (let y = 0; y < h2; y++) {
      for (let x = 0; x < w2; x++) {
        const i = y * w2 + x;
        assert.equal(gotFull[i], expFull[i], `贴边图形 (${x},${y}) EDT² 应精确匹配`);
        if (x === 0 || x === w2 - 1 || y === 0 || y === h2 - 1) {
          assert.equal(gotFull[i], 1, `贴画布边缘像素 (${x},${y}) 距虚拟透明边界距离平方应为 1`);
        }
      }
    }
    // 中心点 (7, 5) 距上下边界距离为 6 -> d² = 36
    assert.equal(gotFull[5 * w2 + 7], 36);

    // 3. 退化零尺寸返回空数组
    assert.equal(computeSquaredEDT2D(new Uint8Array(0), 0, 10).length, 0);
    assert.equal(computeSquaredEDT2D(new Uint8Array(0), 10, 0).length, 0);
  });

  it('bakeVolumeFieldRGBA 法线方向对称性、AO 落于 [0.48, 1.0]、2px Voronoi 外扩、excludeRects 屏蔽与中性纹理单例', () => {
    const { bakeVolumeFieldRGBA, getNeutralVolumeTexture } = volumeMod;

    const readPx = (buf, w, x, y) => {
      const o = (y * w + x) * 4;
      const r = buf[o];
      const g = buf[o + 1];
      const b = buf[o + 2];
      const a = buf[o + 3];
      return {
        r,
        g,
        b,
        a,
        nx: (r / 255) * 2 - 1,
        ny: (g / 255) * 2 - 1,
        h: b / 255,
        ao: a / 255,
      };
    };

    // 1. 对称圆盘：验证 OpenGL 切空间法线方向对称性（左 nx<0、右 nx>0、上 ny>0、下 ny<0、中心近似 (0,0,1)）与 AO 范围
    const size = 65;
    const cx = 32;
    const cy = 32;
    const radius = 24;
    const discRgba = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (Math.hypot(x - cx, y - cy) <= radius) {
          const o = (y * size + x) * 4;
          discRgba[o] = 210;
          discRgba[o + 1] = 190;
          discRgba[o + 2] = 175;
          discRgba[o + 3] = 255;
        }
      }
    }

    const vol = bakeVolumeFieldRGBA(discRgba, size, size, {
      macroRadius: 20,
      limbRadius: 7,
      detailStrength: 0,
    });
    const left = readPx(vol, size, cx - 20, cy);
    const right = readPx(vol, size, cx + 20, cy);
    const top = readPx(vol, size, cx, cy - 20);
    const bottom = readPx(vol, size, cx, cy + 20);
    const center = readPx(vol, size, cx, cy);

    assert.ok(left.nx < -0.15, `左侧法线 nx 应 < -0.15，实际 ${left.nx}`);
    assert.ok(right.nx > 0.15, `右侧法线 nx 应 > 0.15，实际 ${right.nx}`);
    assert.ok(Math.abs(left.nx + right.nx) <= 2 / 255, `左右法线 nx 应反号对称: left=${left.nx}, right=${right.nx}`);
    assert.ok(Math.abs(left.ny) < 0.03 && Math.abs(right.ny) < 0.03, '水平轴上 ny 应接近 0');

    assert.ok(top.ny > 0.15, `上方法线 ny 应 > 0.15 (OpenGL +Y 向上)，实际 ${top.ny}`);
    assert.ok(bottom.ny < -0.15, `下方法线 ny 应 < -0.15，实际 ${bottom.ny}`);
    assert.ok(Math.abs(top.ny + bottom.ny) <= 2 / 255, `上下法线 ny 应反号对称: top=${top.ny}, bottom=${bottom.ny}`);
    assert.ok(Math.abs(top.nx) < 0.03 && Math.abs(bottom.nx) < 0.03, '垂直轴上 nx 应接近 0');

    const centerNz = Math.sqrt(Math.max(0, 1 - center.nx * center.nx - center.ny * center.ny));
    assert.ok(Math.abs(center.nx) <= 1 / 255 && Math.abs(center.ny) <= 1 / 255, `中心法线应近似 (0,0,1)，实际 (${center.nx}, ${center.ny})`);
    assert.ok(centerNz > 0.999, `中心法线 nz 应接近 1，实际 ${centerNz}`);
    assert.ok(center.h > left.h, `圆盘中心高度 (${center.h}) 应高于斜坡 (${left.h})`);

    // AO 范围检查（含极端 aoStrength=3.0 压测下限 0.48 钳制；uint8 量化容差 0.5/255）
    const volStrongAo = bakeVolumeFieldRGBA(discRgba, size, size, {
      macroRadius: 20,
      limbRadius: 7,
      detailStrength: 0,
      aoStrength: 3.0,
    });
    const minAoByteFloor = Math.round(0.48 * 255); // 122
    let minAoSeen = 1;
    for (const buf of [vol, volStrongAo]) {
      for (let i = 0; i < size * size; i++) {
        const aByte = buf[i * 4 + 3];
        assert.ok(
          aByte >= minAoByteFloor && aByte <= 255,
          `AO 通道应落在 [0.48, 1.0] (uint8 [${minAoByteFloor}, 255])，像素 ${i} 实际 ${aByte}`,
        );
        const aoVal = aByte / 255;
        if (aoVal < minAoSeen) minAoSeen = aoVal;
      }
    }
    assert.ok(minAoSeen < 0.96, `边界/凹谷处 AO 应产生有效压暗，实际最小值 ${minAoSeen}`);

    // 2. 2px Voronoi 轮廓外扩填充透明邻接像素，3px 以外保持中性透明底值
    const rw = 32;
    const rh = 32;
    const rectRgba = new Uint8Array(rw * rh * 4);
    for (let y = 10; y <= 21; y++) {
      for (let x = 10; x <= 21; x++) {
        const o = (y * rw + x) * 4;
        rectRgba[o] = 200;
        rectRgba[o + 1] = 200;
        rectRgba[o + 2] = 200;
        rectRgba[o + 3] = 255;
      }
    }
    const rectVol = bakeVolumeFieldRGBA(rectRgba, rw, rh, { detailStrength: 0 });
    const slice4 = (buf, w, x, y) => {
      const o = (y * w + x) * 4;
      return [buf[o], buf[o + 1], buf[o + 2], buf[o + 3]];
    };
    const rightEdgePx = slice4(rectVol, rw, 21, 15);
    const cornerEdgePx = slice4(rectVol, rw, 21, 21);
    assert.ok(rightEdgePx[0] > 128 && rightEdgePx[2] > 0, `右轮廓像素应具有非中性法线与正高度，实际 [${rightEdgePx}]`);
    assert.deepEqual(slice4(rectVol, rw, 22, 15), rightEdgePx, '轮廓外 1px 透明像素应复制最近实心像素');
    assert.deepEqual(slice4(rectVol, rw, 23, 15), rightEdgePx, '轮廓外 2px 透明像素应由 Voronoi 精确外扩填充');
    assert.deepEqual(slice4(rectVol, rw, 23, 23), cornerEdgePx, '轮廓外 (2,2) 对角 2px 透明像素应由最近角点填充');
    assert.deepEqual(slice4(rectVol, rw, 24, 15), [128, 128, 0, 255], '轮廓外 3px 透明像素不得被外扩覆盖');
    assert.deepEqual(slice4(rectVol, rw, 5, 5), [128, 128, 0, 255], '远处背景像素应保持中性 [128, 128, 0, 255]');

    // 3. excludeRects 正确屏蔽动态脸部区域微细节，区域外微细节正常生效
    const pw = 48;
    const ph = 48;
    const patRgba = new Uint8Array(pw * ph * 4);
    for (let y = 4; y <= 43; y++) {
      for (let x = 4; x <= 43; x++) {
        const o = (y * pw + x) * 4;
        const lum = ((x >> 1) & 1) === 0 ? 245 : 120; // 均高于线稿保护阈值 0.38
        patRgba[o] = lum;
        patRgba[o + 1] = lum;
        patRgba[o + 2] = lum;
        patRgba[o + 3] = 255;
      }
    }
    const noDetail = bakeVolumeFieldRGBA(patRgba, pw, ph, { macroRadius: 8, detailStrength: 0 });
    const withDetail = bakeVolumeFieldRGBA(patRgba, pw, ph, { macroRadius: 8, detailStrength: 0.45 });
    const excluded = bakeVolumeFieldRGBA(patRgba, pw, ph, {
      macroRadius: 8,
      detailStrength: 0.45,
      excludeRects: [[0.35, 0.35, 0.65, 0.65]],
    });

    // 屏蔽框核心 [20..27, 20..27] 距框边界 >= 3px：与 detailStrength=0 完全一致，且与未屏蔽版本有显著差异
    let insideDiffFromWithDetail = 0;
    for (let y = 20; y <= 27; y++) {
      for (let x = 20; x <= 27; x++) {
        const o = (y * pw + x) * 4;
        for (let c = 0; c < 4; c++) {
          assert.equal(
            excluded[o + c],
            noDetail[o + c],
            `excludeRects 内部 (${x},${y}) 通道 ${c} 应严格屏蔽高通微细节`,
          );
          insideDiffFromWithDetail += Math.abs(withDetail[o + c] - noDetail[o + c]);
        }
      }
    }
    assert.ok(insideDiffFromWithDetail > 200, `对照验证：未启用 excludeRects 时该区域应注入明显微细节，实际差值 ${insideDiffFromWithDetail}`);

    // 屏蔽框外侧 [10..13, 20..27] 距框边界 >= 4px：与未屏蔽版本一致，且与无细节基线存在明显差异
    let outsideDiffFromNoDetail = 0;
    for (let y = 20; y <= 27; y++) {
      for (let x = 10; x <= 13; x++) {
        const o = (y * pw + x) * 4;
        for (let c = 0; c < 4; c++) {
          assert.equal(
            excluded[o + c],
            withDetail[o + c],
            `excludeRects 外部 (${x},${y}) 通道 ${c} 微细节不应被屏蔽`,
          );
          outsideDiffFromNoDetail += Math.abs(excluded[o + c] - noDetail[o + c]);
        }
      }
    }
    assert.ok(outsideDiffFromNoDetail > 100, `excludeRects 外部区域应保留明显微细节，实际差值 ${outsideDiffFromNoDetail}`);

    // 4. getNeutralVolumeTexture() 返回单例 [128, 128, 128, 255]
    const neutralA = getNeutralVolumeTexture();
    const neutralB = getNeutralVolumeTexture();
    assert.equal(neutralA, neutralB, 'getNeutralVolumeTexture 必须返回单例实例');
    assert.ok(neutralA instanceof THREE.DataTexture);
    assert.equal(neutralA.image.width, 1);
    assert.equal(neutralA.image.height, 1);
    assert.deepEqual(Array.from(neutralA.image.data), [128, 128, 128, 255]);
    assert.equal(neutralA.colorSpace, THREE.NoColorSpace);
  });
});

describe('src/standingBioVitality.ts', () => {
  const makeBioInput = (overrides = {}) => ({
    dt: 1 / 60,
    now: 0,
    targetGazeX: 0,
    targetGazeY: 0,
    headYaw: 0,
    headPitch: 0,
    actionWeight: 0,
    working: 0,
    arousal: 0,
    sleep: 0,
    hovered: false,
    ...overrides,
  });

  it('sampleAsymmetricBreath 峰值落在 [0.36, 0.44]（40% 吸气 / 60% 吐气）且值域 [-1, 1] 无 NaN', () => {
    const { sampleAsymmetricBreath } = bioMod;
    const steps = 1000;
    let maxVal = -Infinity;
    let minVal = Infinity;
    let peakPhase = -1;

    for (let i = 0; i < steps; i++) {
      const p = i / steps;
      const val = sampleAsymmetricBreath(p);
      assert.ok(Number.isFinite(val), `phase=${p} 呼吸值应为有限数，实际 ${val}`);
      assert.ok(val >= -1 - 1e-12 && val <= 1 + 1e-12, `phase=${p} 值域应落在 [-1, 1]，实际 ${val}`);
      if (val > maxVal) {
        maxVal = val;
        peakPhase = p;
      }
      if (val < minVal) minVal = val;
    }

    assert.ok(peakPhase >= 0.36 && peakPhase <= 0.44, `吸气峰值相位应落在 [0.36, 0.44]，实际 ${peakPhase}`);
    assert.ok(maxVal >= 0.999, `吸气峰值应达到 +1，实际 ${maxVal}`);
    assert.ok(minVal <= -0.999, `吐气谷值应达到 -1，实际 ${minVal}`);
    assert.equal(sampleAsymmetricBreath(0), -1);
    assert.ok(Math.abs(sampleAsymmetricBreath(0.4) - 1) < 1e-12, `phase=0.4 应近似 +1，实际 ${sampleAsymmetricBreath(0.4)}`);
    assert.equal(sampleAsymmetricBreath(0.95), -1);

    // 吸气段 [0, 0.4] 单调递增、吐气段 [0.4, 0.92] 单调递减
    for (let i = 1; i <= 40; i++) {
      assert.ok(
        sampleAsymmetricBreath(i / 100) >= sampleAsymmetricBreath((i - 1) / 100) - 1e-12,
        `吸气段 phase=${i / 100} 应单调递增`,
      );
    }
    for (let i = 41; i <= 92; i++) {
      assert.ok(
        sampleAsymmetricBreath(i / 100) <= sampleAsymmetricBreath((i - 1) / 100) + 1e-12,
        `吐气段 phase=${i / 100} 应单调递减`,
      );
    }

    // 周期回绕与非有限边界输入无 NaN
    assert.ok(Math.abs(sampleAsymmetricBreath(-0.6) - sampleAsymmetricBreath(0.4)) < 1e-9);
    assert.ok(Math.abs(sampleAsymmetricBreath(2.4) - sampleAsymmetricBreath(0.4)) < 1e-9);
    assert.equal(sampleAsymmetricBreath(Number.NaN), -1);
    assert.equal(sampleAsymmetricBreath(Number.POSITIVE_INFINITY), -1);
    assert.equal(sampleAsymmetricBreath(Number.NEGATIVE_INFINITY), -1);
  });

  it('StandingBioVitality 固定 seed 下 reset() 逐帧确定性复现，且输出 4 级呼吸滞后链 (chest -> shoulder -> head -> trail)', () => {
    const { StandingBioVitality } = bioMod;

    // 1. 固定 seed 下 reset() 前后与新实例逐帧完全一致
    const runSequence = (engine) => {
      const trace = [];
      for (let f = 0; f < 180; f++) {
        if (f === 45) engine.triggerBlink(false);
        const t = f / 60;
        const out = engine.step(makeBioInput({
          dt: 1 / 60,
          now: f * (1000 / 60),
          targetGazeX: Math.sin(t * 1.3) * 1.8,
          targetGazeY: Math.cos(t * 0.9) * 1.1,
          headYaw: Math.sin(t * 0.7) * 0.18,
          headPitch: Math.cos(t * 0.5) * 0.09,
          actionWeight: f > 120 ? 0.6 : 0,
          working: f > 80 ? 0.5 : 0,
          arousal: 0.25,
          hovered: f >= 90 && f <= 115,
        }));
        for (const [k, v] of Object.entries(out)) {
          assert.ok(Number.isFinite(v), `帧 ${f} 字段 ${k} 非有限数: ${v}`);
        }
        trace.push(out);
      }
      return trace;
    };

    const bio = new StandingBioVitality('rosewatch', 135791);
    const firstRun = runSequence(bio);
    bio.reset();
    const afterResetRun = runSequence(bio);
    const freshCloneRun = runSequence(new StandingBioVitality('rosewatch', 135791));
    assert.deepEqual(afterResetRun, firstRun, '固定 seed 下 reset() 后逐帧输出必须完全确定性复现');
    assert.deepEqual(freshCloneRun, firstRun, '相同 seed 的独立实例逐帧输出必须完全一致');

    // 2. 4 级呼吸滞后链：chest (0ms) -> shoulder (140ms) -> head (280ms) -> trail (420ms)
    const lagBio = new StandingBioVitality('rosewatch', 104729);
    const dt = 1 / 120;
    let peakChest = -Infinity;
    let peakShoulder = -Infinity;
    let peakHead = -Infinity;
    let peakTrail = -Infinity;
    let tPeakChest = 0;
    let tPeakShoulder = 0;
    let tPeakHead = 0;
    let tPeakTrail = 0;
    let midInhaleSample = null;

    for (let stepIdx = 1; stepIdx <= 360; stepIdx++) {
      const t = stepIdx * dt;
      const out = lagBio.step(makeBioInput({ dt, now: t * 1000 }));
      if (stepIdx === 108) midInhaleSample = out; // t = 0.90s（吸气上升中段）
      if (out.breathChest > peakChest) { peakChest = out.breathChest; tPeakChest = t; }
      if (out.breathShoulder > peakShoulder) { peakShoulder = out.breathShoulder; tPeakShoulder = t; }
      if (out.breathHead > peakHead) { peakHead = out.breathHead; tPeakHead = t; }
      if (out.breathTrail > peakTrail) { peakTrail = out.breathTrail; tPeakTrail = t; }
    }

    assert.ok(midInhaleSample !== null);
    assert.ok(
      midInhaleSample.breathChest > midInhaleSample.breathShoulder &&
      midInhaleSample.breathShoulder > midInhaleSample.breathHead &&
      midInhaleSample.breathHead > midInhaleSample.breathTrail,
      `吸气上升期应严格满足 chest > shoulder > head > trail，实际 ${JSON.stringify({
        chest: midInhaleSample.breathChest,
        shoulder: midInhaleSample.breathShoulder,
        head: midInhaleSample.breathHead,
        trail: midInhaleSample.breathTrail,
      })}`,
    );
    assert.ok(
      tPeakChest < tPeakShoulder && tPeakShoulder < tPeakHead && tPeakHead < tPeakTrail,
      `呼吸达峰时刻应严格逐级滞后: chest=${tPeakChest}, shoulder=${tPeakShoulder}, head=${tPeakHead}, trail=${tPeakTrail}`,
    );
    for (const [label, delta] of [
      ['shoulder - chest', tPeakShoulder - tPeakChest],
      ['head - shoulder', tPeakHead - tPeakShoulder],
      ['trail - head', tPeakTrail - tPeakHead],
    ]) {
      assert.ok(delta >= 0.09 && delta <= 0.19, `滞后间隔 ${label} 应接近 0.14s，实际 ${delta.toFixed(4)}s`);
    }
  });

  it('快闭慢睁、左右眼微异步、triggerBlink(true) 双连眨与 hovered 首次悬停触发眨眼', () => {
    const { StandingBioVitality } = bioMod;

    // 1. triggerBlink(true) 验证快闭慢睁、左右眼微异步与双连眨
    const bio = new StandingBioVitality('rosewatch', 202601);
    bio.triggerBlink(true);
    const dt = 0.005;
    const samples = [];
    let maxLrDiff = 0;

    for (let i = 1; i <= 140; i++) {
      const t = i * dt;
      const out = bio.step(makeBioInput({ dt, now: t * 1000 }));
      samples.push({ t, L: out.eyeClosureL, R: out.eyeClosureR });
      const diff = Math.abs(out.eyeClosureL - out.eyeClosureR);
      if (diff > maxLrDiff) maxLrDiff = diff;
    }

    assert.ok(maxLrDiff > 0.08, `左右眼应具微异步错峰 (|L-R| > 0.08)，实际最大差 ${maxLrDiff}`);

    // 提取左眼连续闭合片段，验证出现 2 次完整眨眼（双连眨）
    const segments = [];
    let curSeg = null;
    for (const sp of samples) {
      if (sp.L > 0) {
        if (!curSeg) curSeg = [];
        curSeg.push(sp);
      } else if (curSeg) {
        segments.push(curSeg);
        curSeg = null;
      }
    }
    if (curSeg) segments.push(curSeg);

    assert.equal(segments.length, 2, `triggerBlink(true) 应产生 2 段独立眨眼，实际 ${segments.length}`);
    const firstSeg = segments[0];
    const secondSeg = segments[1];
    const gapSec = secondSeg[0].t - firstSeg[firstSeg.length - 1].t;
    assert.ok(gapSec >= 0.04 && gapSec <= 0.12, `双连眨间隔应落在 [0.04, 0.12]s，实际 ${gapSec.toFixed(4)}s`);

    // 第一段眨眼验证快闭慢睁（闭合 ~50ms，睁眼 ~125ms）
    const tStart = firstSeg[0].t - dt;
    const peakSamples = firstSeg.filter((sp) => sp.L >= 0.99);
    assert.ok(peakSamples.length >= 1, '首段眨眼应达到完全闭合峰值 (L >= 0.99)');
    const closeDur = peakSamples[0].t - tStart;
    const openDur = firstSeg[firstSeg.length - 1].t + dt - peakSamples[peakSamples.length - 1].t;
    assert.ok(closeDur > 0.02 && closeDur < 0.075, `快速闭眼时长应约 50ms，实际 ${closeDur.toFixed(4)}s`);
    assert.ok(
      openDur > closeDur * 1.8,
      `慢睁时长 (${openDur.toFixed(4)}s) 应显著长于快闭时长 (${closeDur.toFixed(4)}s)`,
    );

    // 2. hovered 首次悬停触发眨眼
    const hoverBio = new StandingBioVitality('nailong', 98765);
    for (let i = 0; i < 3; i++) {
      const idleOut = hoverBio.step(makeBioInput({ dt: 0.016, now: i * 16, hovered: false }));
      assert.equal(idleOut.eyeClosureL, 0);
      assert.equal(idleOut.eyeClosureR, 0);
    }
    const hoveredOut = hoverBio.step(makeBioInput({ dt: 0.02, now: 68, hovered: true }));
    assert.ok(
      Math.max(hoveredOut.eyeClosureL, hoveredOut.eyeClosureR) > 0.2,
      `hovered 首次从 false 变为 true 应立即触发招呼眨眼，实际 L=${hoveredOut.eyeClosureL}, R=${hoveredOut.eyeClosureR}`,
    );
  });

  it('VOR 前庭眼反射与头部角速度反向、upperLidOffset 随下看视线增加、pupilScale 落于 [0.94, 1.10]、actionWeight=1 微漂移衰减让位', () => {
    const { StandingBioVitality } = bioMod;

    // 1. VOR 前庭眼反射方向与头部角速度严格反向
    const measureVor = (dYaw, dPitch) => {
      const eng = new StandingBioVitality('rosewatch', 55555);
      eng.step(makeBioInput({ dt: 0.016, now: 0, headYaw: 0, headPitch: 0 }));
      return eng.step(makeBioInput({ dt: 0.05, now: 50, headYaw: dYaw, headPitch: dPitch }));
    };
    const vorYawPos = measureVor(0.15, 0);
    const vorYawNeg = measureVor(-0.15, 0);
    assert.ok(vorYawPos.saccadeX < -0.5, `头向右转 (+yawVel) 时 VOR 眼动应向左 (< -0.5)，实际 ${vorYawPos.saccadeX}`);
    assert.ok(vorYawNeg.saccadeX > 0.5, `头向左转 (-yawVel) 时 VOR 眼动应向右 (> 0.5)，实际 ${vorYawNeg.saccadeX}`);

    const vorPitchPos = measureVor(0, 0.15);
    const vorPitchNeg = measureVor(0, -0.15);
    assert.ok(vorPitchPos.saccadeY < -0.25, `头向下点 (+pitchVel) 时 VOR 眼动应向上 (< -0.25)，实际 ${vorPitchPos.saccadeY}`);
    assert.ok(vorPitchNeg.saccadeY > 0.25, `头向上抬 (-pitchVel) 时 VOR 眼动应向下 (> 0.25)，实际 ${vorPitchNeg.saccadeY}`);

    // 2. upperLidOffset 随下看视线 (targetGazeY 增大) 单调增加
    const sampleLid = (gazeY) => {
      const eng = new StandingBioVitality('rosewatch', 77777);
      let out = null;
      for (let i = 0; i < 45; i++) {
        out = eng.step(makeBioInput({ dt: 1 / 60, now: i * (1000 / 60), targetGazeY: gazeY }));
      }
      return out.upperLidOffset;
    };
    const lidLookUp = sampleLid(-2.0);
    const lidLookCenter = sampleLid(0);
    const lidLookDown = sampleLid(2.5);
    assert.ok(
      lidLookDown > lidLookCenter && lidLookCenter > lidLookUp,
      `upperLidOffset 应随下看视线递增: up=${lidLookUp}, center=${lidLookCenter}, down=${lidLookDown}`,
    );
    assert.ok(lidLookDown - lidLookUp > 0.15, '下看与上看上眼睑位移差应显著 (> 0.15)');

    // 3. pupilScale 在全部预设及极端唤醒/睡眠状态下均严格落在 [0.94, 1.10]
    for (const preset of ['rosewatch', 'nailong', 'nailong_classic']) {
      const highEng = new StandingBioVitality(preset, 11111);
      const lowEng = new StandingBioVitality(preset, 11111);
      let lastHigh = 1;
      let lastLow = 1;
      for (let i = 0; i < 180; i++) {
        const hi = highEng.step(makeBioInput({ dt: 1 / 30, now: i * 33, arousal: 1, hovered: true, sleep: 0 }));
        const lo = lowEng.step(makeBioInput({ dt: 1 / 30, now: i * 33, arousal: 0, hovered: false, sleep: 1 }));
        assert.ok(
          Number.isFinite(hi.pupilScale) && hi.pupilScale >= 0.94 - 1e-9 && hi.pupilScale <= 1.10 + 1e-9,
          `${preset} 高唤醒 pupilScale 越界: ${hi.pupilScale}`,
        );
        assert.ok(
          Number.isFinite(lo.pupilScale) && lo.pupilScale >= 0.94 - 1e-9 && lo.pupilScale <= 1.10 + 1e-9,
          `${preset} 睡眠 pupilScale 越界: ${lo.pupilScale}`,
        );
        lastHigh = hi.pupilScale;
        lastLow = lo.pupilScale;
      }
      assert.ok(lastHigh > lastLow + 0.04, `${preset} 高唤醒悬停瞳孔 (${lastHigh}) 应大于睡眠瞳孔 (${lastLow})`);
    }

    // 4. actionWeight=1 时有机微漂移显著衰减让位
    const idleEng = new StandingBioVitality('nailong_classic', 33333);
    const actEng = new StandingBioVitality('nailong_classic', 33333);
    let idleEnergy = 0;
    let actEnergy = 0;
    for (let f = 0; f < 180; f++) {
      const idleOut = idleEng.step(makeBioInput({ dt: 1 / 60, now: f * (1000 / 60), actionWeight: 0 }));
      const actOut = actEng.step(makeBioInput({ dt: 1 / 60, now: f * (1000 / 60), actionWeight: 1 }));
      if (f >= 60) {
        idleEnergy += Math.abs(idleOut.driftYaw) + Math.abs(idleOut.driftPitch) + Math.abs(idleOut.driftRoll) + Math.abs(idleOut.driftSwayX);
        actEnergy += Math.abs(actOut.driftYaw) + Math.abs(actOut.driftPitch) + Math.abs(actOut.driftRoll) + Math.abs(actOut.driftSwayX);
      }
    }
    assert.ok(idleEnergy > 1, `待机微漂移能量应非平凡 (> 1)，实际 ${idleEnergy}`);
    assert.ok(
      actEnergy < idleEnergy * 0.15,
      `actionWeight=1 时微漂移应大幅衰减让位 (<15%)，实际比值 ${(actEnergy / idleEnergy).toFixed(4)}`,
    );
  });
});

describe('src/standingContactShadow.ts & 立体着色器新契约', () => {
  it('evalContourWarpU 在任意 vx ∈ [-2, 2], asym ∈ [-1, 1] 下端点 u=±1 精确不动且全局单调递增（零翻折）', () => {
    const { evalContourWarpU, VIRTUAL_PERSP } = flatMod;
    const vxValues = [-2, -1.5, -1, -0.5, -0.1, 0, 0.1, 0.5, 1, 1.5, 2];
    const asymValues = [-1, -0.75, -0.35, 0, 0.35, 0.75, 1];

    for (const vx of vxValues) {
      for (const asym of asymValues) {
        assert.equal(evalContourWarpU(-1, vx, asym), -1, `左端点 u=-1 应精确不动 (vx=${vx}, asym=${asym})`);
        assert.equal(evalContourWarpU(1, vx, asym), 1, `右端点 u=+1 应精确不动 (vx=${vx}, asym=${asym})`);

        let prev = -Infinity;
        for (let i = 0; i <= 200; i++) {
          const u = -1 + i * 0.01;
          const warped = evalContourWarpU(u, vx, asym);
          assert.ok(Number.isFinite(warped), `warped 应为有限数 (u=${u}, vx=${vx}, asym=${asym})`);
          assert.ok(warped >= -1 - 1e-12 && warped <= 1 + 1e-12, `warped 应保持在 [-1, 1]，实际 ${warped}`);
          if (i > 0) {
            assert.ok(warped > prev, `必须全局严格单调递增零翻折: prev=${prev}, cur=${warped} (vx=${vx}, asym=${asym})`);
          }
          prev = warped;
        }
      }
    }

    assert.equal(evalContourWarpU(0, 2, 1), VIRTUAL_PERSP.contourAsymMax);
    assert.equal(evalContourWarpU(0, -2, 1), -VIRTUAL_PERSP.contourAsymMax);
  });

  it('SCULPT_PRESETS 8 组材质预设与 packSculptParams 原地更新无 NaN、无越界', () => {
    const { SCULPT_PRESETS, packSculptParams } = contactMod;
    const expectedKeys = [
      'neutral',
      'rosewatch_skin',
      'rosewatch_silk',
      'rosewatch_chiffon',
      'rosewatch_hair',
      'rosewatch_brass',
      'nailong_hatter',
      'nailong_classic',
    ];
    const keys = Object.keys(SCULPT_PRESETS);
    assert.equal(keys.length, 8, `SCULPT_PRESETS 应包含 8 组材质预设，实际 ${keys.length}`);
    assert.deepEqual([...keys].sort(), [...expectedKeys].sort());

    const assertPackedMatches = (packed, profile, label) => {
      for (const vec of [packed.uSculptA, packed.uSculptB, packed.uSculptC]) {
        for (const v of vec.toArray()) {
          assert.ok(Number.isFinite(v), `${label} 打包 Vector4 分量不得为 NaN/Infinity`);
        }
      }
      assert.deepEqual(packed.uSculptA.toArray(), [profile.wrap, profile.baseLightAmp, profile.sssStrength, profile.rimBase]);
      assert.deepEqual(packed.uSculptB.toArray(), [profile.rimDynamic, profile.specStrength, profile.specPower, profile.velvetSheen]);
      assert.deepEqual(packed.uSculptC.toArray(), [profile.parallaxScale, profile.normalStrength, profile.anisoHair, 0]);

      const expColor = new THREE.Color(profile.sssColor);
      for (const ch of ['r', 'g', 'b']) {
        assert.ok(
          Number.isFinite(packed.uSssColor[ch]) && packed.uSssColor[ch] >= 0 && packed.uSssColor[ch] <= 1,
          `${label} uSssColor.${ch} 越界: ${packed.uSssColor[ch]}`,
        );
        assert.ok(Math.abs(packed.uSssColor[ch] - expColor[ch]) < 1e-6, `${label} uSssColor.${ch} 不匹配`);
      }
    };

    const target = packSculptParams('neutral');
    const refA = target.uSculptA;
    const refB = target.uSculptB;
    const refC = target.uSculptC;
    const refColor = target.uSssColor;

    for (const key of expectedKeys) {
      const p = SCULPT_PRESETS[key];
      assert.ok(p.wrap >= 0 && p.wrap <= 1, `${key}.wrap 越界`);
      assert.ok(p.baseLightAmp >= 0 && p.baseLightAmp <= 1, `${key}.baseLightAmp 越界`);
      assert.ok(p.sssStrength >= 0 && p.sssStrength <= 1, `${key}.sssStrength 越界`);
      assert.ok(p.rimBase >= 0 && p.rimBase <= 1, `${key}.rimBase 越界`);
      assert.ok(p.rimDynamic >= 0 && p.rimDynamic <= 1, `${key}.rimDynamic 越界`);
      assert.ok(p.specStrength >= 0 && p.specStrength <= 1, `${key}.specStrength 越界`);
      assert.ok(p.specPower >= 2 && p.specPower <= 128, `${key}.specPower 越界`);
      assert.ok(p.velvetSheen >= 0 && p.velvetSheen <= 1, `${key}.velvetSheen 越界`);
      assert.ok(p.parallaxScale >= 0 && p.parallaxScale <= 0.05, `${key}.parallaxScale 越界`);
      assert.ok(p.normalStrength >= 0 && p.normalStrength <= 1, `${key}.normalStrength 越界`);
      assert.ok(p.anisoHair >= 0 && p.anisoHair <= 1, `${key}.anisoHair 越界`);

      const fresh = packSculptParams(key);
      assertPackedMatches(fresh, p, `fresh(${key})`);

      const updated = packSculptParams(key, target);
      assert.equal(updated, target, '原地更新应返回同一 target 引用');
      assert.equal(updated.uSculptA, refA, '原地更新应复写原 uSculptA 实例');
      assert.equal(updated.uSculptB, refB, '原地更新应复写原 uSculptB 实例');
      assert.equal(updated.uSculptC, refC, '原地更新应复写原 uSculptC 实例');
      assert.equal(updated.uSssColor, refColor, '原地更新应复写原 uSssColor 实例');
      assertPackedMatches(updated, p, `inPlace(${key})`);
    }

    const customProfile = {
      sssColor: '#ffd2a8',
      wrap: 0.52,
      baseLightAmp: 0.27,
      sssStrength: 0.19,
      rimBase: 0.21,
      rimDynamic: 0.44,
      specStrength: 0.15,
      specPower: 30,
      velvetSheen: 0.13,
      parallaxScale: 0.005,
      normalStrength: 0.66,
      anisoHair: 0.18,
    };
    const customUpdated = packSculptParams(customProfile, target);
    assert.equal(customUpdated, target);
    assertPackedMatches(customUpdated, customProfile, 'customProfile');
  });

  it('createStandingReliefController 与 SkinnedArtMesh3D 新增方法更新 uniform 且着色器包含新契约符号', () => {
    const { createStandingReliefController, RELIEF_KIND } = reliefMod;
    const { SkinnedArtMesh3D } = skinnedMod;
    const { SCULPT_PRESETS } = contactMod;
    const { getNeutralVolumeTexture } = volumeMod;

    const baseTex = new THREE.Texture();
    const customVolTex = new THREE.DataTexture(new Uint8Array([140, 112, 220, 200]), 1, 1, THREE.RGBAFormat);

    // 1. createStandingReliefController 新增方法与 RELIEF_FRAGMENT_SHADER 契约
    const ctrl = createStandingReliefController({
      map: baseTex,
      reliefKind: RELIEF_KIND.ELLIPSOID,
      reliefDepth: 32,
      halfSize: [80, 100],
    });
    const ru = ctrl.material.uniforms;
    assert.ok(
      ctrl.material.fragmentShader.includes('applySculptLighting'),
      'RELIEF_FRAGMENT_SHADER 必须包含 applySculptLighting',
    );
    assert.ok(
      ctrl.material.fragmentShader.includes('evalAnalyticOccluders'),
      'RELIEF_FRAGMENT_SHADER 必须包含 evalAnalyticOccluders',
    );
    assert.equal(ru.uVolumeMap.value, getNeutralVolumeTexture(), '默认体积图应为中性单例纹理');

    ctrl.setVolumeMap(customVolTex);
    assert.equal(ru.uVolumeMap.value, customVolTex);

    const hairPreset = SCULPT_PRESETS.rosewatch_hair;
    const prevSculptARef = ru.uSculptA.value;
    ctrl.setSculptProfile('rosewatch_hair');
    assert.equal(ru.uSculptA.value, prevSculptARef, 'setSculptProfile 应原地更新 uniform 向量');
    assert.deepEqual(ru.uSculptA.value.toArray(), [hairPreset.wrap, hairPreset.baseLightAmp, hairPreset.sssStrength, hairPreset.rimBase]);
    assert.deepEqual(ru.uSculptB.value.toArray(), [hairPreset.rimDynamic, hairPreset.specStrength, hairPreset.specPower, hairPreset.velvetSheen]);
    assert.deepEqual(ru.uSculptC.value.toArray(), [hairPreset.parallaxScale, hairPreset.normalStrength, hairPreset.anisoHair, 0]);
    const expHairColor = new THREE.Color(hairPreset.sssColor);
    assert.ok(Math.abs(ru.uSssColor.value.r - expHairColor.r) < 1e-6);
    assert.ok(Math.abs(ru.uSssColor.value.g - expHairColor.g) < 1e-6);
    assert.ok(Math.abs(ru.uSssColor.value.b - expHairColor.b) < 1e-6);

    ctrl.setPerspWarp(0.45, -0.2, 0.8, 0.12);
    assert.deepEqual(ru.uPerspWarp.value.toArray(), [0.45, -0.2, 0.8, 0.12]);
    ctrl.setPerspWarp(-0.3, 0.1, 0.5);
    assert.deepEqual(ru.uPerspWarp.value.toArray(), [-0.3, 0.1, 0.5, 0]);

    ctrl.setOccluders(
      [[0.2, 0.3, 0.15, 0.1], [0.7, 0.6, 0.2, 0.25]],
      [0.65, 0.4, 0.9, 0.8],
    );
    assert.deepEqual(ru.uOccRect.value[0].toArray(), [0.2, 0.3, 0.15, 0.1]);
    assert.deepEqual(ru.uOccRect.value[1].toArray(), [0.7, 0.6, 0.2, 0.25]);
    assert.deepEqual(ru.uOccRect.value[2].toArray(), [0, 0, 0, 0]);
    assert.deepEqual(ru.uOccRect.value[3].toArray(), [0, 0, 0, 0]);
    assert.deepEqual(ru.uOccStrength.value.toArray(), [0.65, 0.4, 0, 0]);

    ctrl.setLightingFX(0.75, 0.08, -0.05, 0.42);
    assert.equal(ru.uBreathInflate.value, 0.75);
    assert.deepEqual(ru.uLightShift.value.toArray(), [0.08, -0.05]);
    assert.equal(ru.uDeskBounceAmt.value, 0.42);
    ctrl.dispose();

    // 2. SkinnedArtMesh3D 新增方法与 SKIN_VERT / SKIN_FRAG 契约（同步更新 bodyMat 与 fgMat）
    const rig = new SkinnedArtMesh3D({
      map: baseTex,
      artRect: [0, 0, 400, 460],
      segX: 6,
      segY: 6,
      bones: [{ name: 'root', parent: -1, pivotX: 200, pivotY: 230 }],
      sampleWeights: () => [1],
    });

    for (const mat of [rig.mesh.material, rig.fgMesh.material]) {
      assert.ok(mat.vertexShader.includes('vSkinRot'), 'SKIN_VERT 必须包含 vSkinRot');
      assert.ok(mat.fragmentShader.includes('applySculptLighting'), 'SKIN_FRAG 必须包含 applySculptLighting');
      assert.ok(mat.fragmentShader.includes('evalAnalyticOccluders'), 'SKIN_FRAG 必须包含 evalAnalyticOccluders');
      assert.equal(mat.uniforms.uVolumeMap.value, getNeutralVolumeTexture());
    }

    rig.setVolumeMap(customVolTex);
    rig.setSculptProfile('nailong_classic');
    rig.setOccluders(
      [[180, 210, 45, 32], [240, 290, 60, 40]],
      [0.55, 0.35, 0.9, 0.7],
    );
    rig.setLightingFX(0.6, -0.06, 0.04, 0.38, 0.12, -0.09);

    const classicPreset = SCULPT_PRESETS.nailong_classic;
    const expClassicColor = new THREE.Color(classicPreset.sssColor);
    for (const mat of [rig.mesh.material, rig.fgMesh.material]) {
      const u = mat.uniforms;
      assert.equal(u.uVolumeMap.value, customVolTex);
      assert.deepEqual(u.uSculptA.value.toArray(), [classicPreset.wrap, classicPreset.baseLightAmp, classicPreset.sssStrength, classicPreset.rimBase]);
      assert.deepEqual(u.uSculptB.value.toArray(), [classicPreset.rimDynamic, classicPreset.specStrength, classicPreset.specPower, classicPreset.velvetSheen]);
      assert.deepEqual(u.uSculptC.value.toArray(), [classicPreset.parallaxScale, classicPreset.normalStrength, classicPreset.anisoHair, 0]);
      assert.ok(Math.abs(u.uSssColor.value.r - expClassicColor.r) < 1e-6);
      assert.ok(Math.abs(u.uSssColor.value.g - expClassicColor.g) < 1e-6);
      assert.ok(Math.abs(u.uSssColor.value.b - expClassicColor.b) < 1e-6);
      assert.deepEqual(u.uOccRect.value[0].toArray(), [180, 210, 45, 32]);
      assert.deepEqual(u.uOccRect.value[1].toArray(), [240, 290, 60, 40]);
      assert.deepEqual(u.uOccRect.value[2].toArray(), [0, 0, 1, 1]);
      assert.deepEqual(u.uOccRect.value[3].toArray(), [0, 0, 1, 1]);
      assert.deepEqual(u.uOccStrength.value.toArray(), [0.55, 0.35, 0, 0]);
      assert.equal(u.uBreathInflate.value, 0.6);
      assert.deepEqual(u.uLightShift.value.toArray(), [-0.06, 0.04]);
      assert.equal(u.uDeskBounceAmt.value, 0.38);
      assert.deepEqual(u.uVirtualTilt.value.toArray(), [0.12, -0.09]);
    }

    rig.dispose();
    customVolTex.dispose();
    baseTex.dispose();
  });
});
