import {
  fillTailRibbon,
  sampleTailSpine,
  strokeTailEdges,
  type TailSpinePoint,
} from './dafeiyuTails';

export type AiRibbonTailKind = 'silk_tassel' | 'moon_ribbon' | 'fox_flame' | 'conch_ribbon';

function drawSlapShadow(
  ctx: CanvasRenderingContext2D,
  layer: 'back' | 'front',
  slapPhase: number,
  tipX: number,
  tipY: number,
  color: string,
  rx = 20,
  ry = 11,
): void {
  if (layer !== 'front' || slapPhase <= 0.25) return;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(tipX, tipY + 6, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

function strokeSpineHighlight(
  ctx: CanvasRenderingContext2D,
  pts: TailSpinePoint[],
  startIdx: number,
  offsetFrac: number,
  color: string,
  lineWidth: number,
): void {
  const s = Math.max(2, startIdx);
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  for (let i = s; i < pts.length; i++) {
    const hx = pts[i].x + pts[i].nx * (pts[i].r * offsetFrac);
    const hy = pts[i].y + pts[i].ny * (pts[i].r * offsetFrac);
    if (i === s) ctx.moveTo(hx, hy);
    else ctx.lineTo(hx, hy);
  }
  ctx.stroke();
}

export function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rOuter: number,
  rInner: number,
  fill: string,
  stroke?: string,
): void {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const ang = (i * Math.PI) / 4;
    const r = i % 2 === 0 ? rOuter : rInner;
    const x = cx + Math.cos(ang) * r;
    const y = cy + Math.sin(ang) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.3;
    ctx.stroke();
  }
}

export function drawAiRibbonTail(
  ctx: CanvasRenderingContext2D,
  kind: AiRibbonTailKind,
  rootX: number,
  rootY: number,
  tipX: number,
  tipY: number,
  slapPhase: number,
  wagAngle: number,
  squash: number,
  logicalW: number,
  layer: 'back' | 'front',
): void {
  const steps = 14;
  const startIdx = layer === 'front' ? Math.floor(steps * 0.42) : 0;
  const drawTip = layer === 'front' ? true : slapPhase <= 0.12;
  const sm = 1.04 + slapPhase * 0.10;
  const sx = sm * (1 + squash * 0.15);
  const sy = sm * (1 - squash * 0.10);

  if (kind === 'silk_tassel') {
    const { pts, ctrlX, ctrlY } = sampleTailSpine(
      rootX, rootY, tipX, tipY, slapPhase, logicalW, steps,
      (t) => 8.4 + Math.sin(t * Math.PI) * 2.2,
      0.97,
    );
    drawSlapShadow(ctx, layer, slapPhase, tipX, tipY, 'rgba(54, 68, 148, 0.22)', 20, 11);
    const grad = ctx.createLinearGradient(rootX, rootY, tipX, tipY);
    grad.addColorStop(0, '#3a4ba6');
    grad.addColorStop(0.45, '#6878dc');
    grad.addColorStop(0.85, '#adb8fb');
    grad.addColorStop(1, '#e6ebff');
    fillTailRibbon(ctx, pts, startIdx, grad);
    strokeSpineHighlight(ctx, pts, startIdx, -0.58, '#f0d484', 1.6);
    strokeSpineHighlight(ctx, pts, startIdx, 0.58, '#f0d484', 1.6);
    strokeTailEdges(ctx, pts, startIdx, '#2b346e', 2.2);

    if (drawTip) {
      const tipAng = Math.atan2(tipY - ctrlY, tipX - ctrlX) + wagAngle;
      ctx.save();
      ctx.translate(tipX, tipY);
      ctx.rotate(tipAng);
      ctx.scale(sx, sy);
      ctx.fillStyle = '#7988e8';
      ctx.beginPath();
      ctx.moveTo(-12, -8.8);
      ctx.lineTo(10, -11.5);
      ctx.lineTo(4, 0);
      ctx.lineTo(10, 11.5);
      ctx.lineTo(-12, 8.8);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#2b346e';
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      ctx.moveTo(-8, -9.0);
      ctx.lineTo(10, -11.5);
      ctx.lineTo(4, 0);
      ctx.lineTo(10, 11.5);
      ctx.lineTo(-8, 9.0);
      ctx.stroke();
      drawFourPointStar(ctx, 4, 0, 5.4, 3.0, '#f4d98a', '#2b346e');
      ctx.strokeStyle = '#384aa4';
      ctx.lineWidth = 2.0;
      for (const ty of [-3.2, 0, 3.2]) {
        ctx.beginPath();
        ctx.moveTo(9, 0);
        ctx.quadraticCurveTo(15, ty * 1.1, 21, ty * 1.6);
        ctx.stroke();
      }
      ctx.restore();
    }
    return;
  }

  if (kind === 'moon_ribbon') {
    const { pts, ctrlX, ctrlY } = sampleTailSpine(
      rootX, rootY, tipX, tipY, slapPhase, logicalW, steps,
      (t) => 8.2 + Math.sin(t * Math.PI) * 2.4,
      0.97,
    );
    drawSlapShadow(ctx, layer, slapPhase, tipX, tipY, 'rgba(42, 54, 112, 0.22)', 20, 11);
    const grad = ctx.createLinearGradient(rootX, rootY, tipX, tipY);
    grad.addColorStop(0, '#222c5c');
    grad.addColorStop(0.45, '#6879c8');
    grad.addColorStop(0.82, '#ced6fa');
    grad.addColorStop(1, '#f4f6ff');
    fillTailRibbon(ctx, pts, startIdx, grad);
    strokeSpineHighlight(ctx, pts, startIdx, -0.35, 'rgba(130, 232, 255, 0.72)', 2.0);
    strokeSpineHighlight(ctx, pts, startIdx, 0.15, 'rgba(255, 198, 240, 0.65)', 1.7);
    strokeTailEdges(ctx, pts, startIdx, '#313a6e', 2.1);

    if (drawTip) {
      const tipAng = Math.atan2(tipY - ctrlY, tipX - ctrlX) + wagAngle;
      ctx.save();
      ctx.translate(tipX, tipY);
      ctx.rotate(tipAng);
      ctx.scale(sx, sy);
      ctx.fillStyle = '#f8faff';
      ctx.strokeStyle = '#364076';
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      ctx.arc(4, 0, 12.2, 0.65, Math.PI * 2 - 0.65, false);
      ctx.arc(8.5, 0, 9.0, Math.PI * 2 - 0.92, 0.92, true);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      drawFourPointStar(ctx, 13, 0, 4.6, 1.7, '#ffe88c', '#45508a');
      ctx.restore();
    }
    return;
  }

  if (kind === 'fox_flame') {
    const { pts, ctrlX, ctrlY } = sampleTailSpine(
      rootX, rootY, tipX, tipY, slapPhase, logicalW, steps,
      (t) => 8.2 + Math.sin(Math.min(1, t / 0.98) * Math.PI * 0.86) * 9.8,
      0.98,
    );
    drawSlapShadow(ctx, layer, slapPhase, tipX, tipY, 'rgba(18, 22, 38, 0.26)', 21, 12);
    const grad = ctx.createLinearGradient(rootX, rootY, tipX, tipY);
    grad.addColorStop(0, '#141724');
    grad.addColorStop(0.55, '#22283d');
    grad.addColorStop(0.84, '#2d3a62');
    grad.addColorStop(1, '#dce6fa');
    fillTailRibbon(ctx, pts, startIdx, grad);
    strokeTailEdges(ctx, pts, startIdx, '#0f121c', 2.4);
    strokeSpineHighlight(ctx, pts, startIdx, -0.40, 'rgba(118, 160, 238, 0.45)', 3.0);

    if (layer === 'back' && pts.length > 3) {
      const bp = pts[2];
      ctx.save();
      ctx.translate(bp.x, bp.y);
      ctx.fillStyle = '#f8faff';
      ctx.strokeStyle = '#181c2b';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(-6, -4.5, 6.0, 3.6, -0.45, 0, Math.PI * 2);
      ctx.ellipse(6, -4.5, 6.0, 3.6, 0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      drawFourPointStar(ctx, 0, -4.5, 4.4, 2.4, '#3a78f2', '#181c2b');
      ctx.restore();
    }

    if (drawTip) {
      const tipAng = Math.atan2(tipY - ctrlY, tipX - ctrlX) + wagAngle;
      ctx.save();
      ctx.translate(tipX, tipY);
      ctx.rotate(tipAng);
      ctx.scale(sx, sy);
      const tg = ctx.createLinearGradient(-16, 0, 24, 0);
      tg.addColorStop(0, '#32426e');
      tg.addColorStop(0.28, '#e8eefc');
      tg.addColorStop(0.7, '#f8faff');
      tg.addColorStop(1, '#ffffff');
      ctx.fillStyle = tg;
      ctx.beginPath();
      ctx.moveTo(-16, -11.2);
      ctx.bezierCurveTo(-4, -16.2, 13, -13.5, 24, -2);
      ctx.quadraticCurveTo(19, 2, 24, 5.5);
      ctx.bezierCurveTo(13, 15.8, -4, 16.2, -16, 11.2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#f7f9ff';
      ctx.beginPath();
      ctx.moveTo(-11, -10.5);
      ctx.lineTo(-4, -5);
      ctx.lineTo(-10, -1);
      ctx.lineTo(-3, 3.5);
      ctx.lineTo(-11, 10.2);
      ctx.lineTo(3, 10.6);
      ctx.lineTo(3, -10.6);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#121520';
      ctx.lineWidth = 2.3;
      ctx.beginPath();
      ctx.moveTo(-13, -11.4);
      ctx.bezierCurveTo(-3, -16.2, 13, -13.5, 24, -2);
      ctx.quadraticCurveTo(19, 2, 24, 5.5);
      ctx.bezierCurveTo(13, 15.8, -3, 16.2, -13, 11.4);
      ctx.stroke();
      ctx.restore();
    }
    return;
  }

  // 'conch_ribbon': MiniMax coral-peach pearlescent satin ribbon + spiral conch charm
  const { pts, ctrlX, ctrlY } = sampleTailSpine(
    rootX, rootY, tipX, tipY, slapPhase, logicalW, steps,
    (t) => 8.4 + Math.sin(t * Math.PI) * 2.2,
    0.97,
  );
  drawSlapShadow(ctx, layer, slapPhase, tipX, tipY, 'rgba(176, 74, 58, 0.22)', 19, 11);
  const grad = ctx.createLinearGradient(rootX, rootY, tipX, tipY);
  grad.addColorStop(0, '#e3644e');
  grad.addColorStop(0.5, '#f68d70');
  grad.addColorStop(1, '#ffc4c8');
  fillTailRibbon(ctx, pts, startIdx, grad);
  strokeSpineHighlight(ctx, pts, startIdx, -0.58, '#fff4ea', 1.7);
  strokeSpineHighlight(ctx, pts, startIdx, 0.58, '#fff4ea', 1.7);
  strokeTailEdges(ctx, pts, startIdx, '#70322b', 2.2);

  if (drawTip) {
    const tipAng = Math.atan2(tipY - ctrlY, tipX - ctrlX) + wagAngle;
    ctx.save();
    ctx.translate(tipX, tipY);
    ctx.rotate(tipAng);
    ctx.scale(sx, sy);
    const cg = ctx.createRadialGradient(2, -2, 2, 4, 0, 16);
    cg.addColorStop(0, '#fff4ea');
    cg.addColorStop(0.45, '#ffaa8e');
    cg.addColorStop(1, '#e66452');
    ctx.fillStyle = cg;
    ctx.strokeStyle = '#70322b';
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.moveTo(-10, 0);
    ctx.bezierCurveTo(-6, -12, 8, -13, 19, 0);
    ctx.bezierCurveTo(8, 13, -6, 12, -10, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#8e3d34';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-2, -8); ctx.quadraticCurveTo(3, 0, -2, 8);
    ctx.moveTo(5, -7); ctx.quadraticCurveTo(9, 0, 5, 7);
    ctx.moveTo(11, -4.5); ctx.quadraticCurveTo(13.5, 0, 11, 4.5);
    ctx.stroke();
    ctx.restore();
  }
}
