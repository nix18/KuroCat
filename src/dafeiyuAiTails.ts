import {
  fillTailRibbon,
  sampleTailSpine,
  strokeTailEdges,
  type TailSpinePoint,
} from './dafeiyuTails';
import {
  drawAiRibbonTail,
  drawFourPointStar,
  type AiRibbonTailKind,
} from './dafeiyuAiRibbonTails';

export type AiChibiTailKind =
  | 'knit_scarf'
  | 'white_dragon'
  | 'star_cat'
  | 'penguin_plush'
  | 'demon_arrow'
  | AiRibbonTailKind;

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

export function drawAiChibiTail(
  ctx: CanvasRenderingContext2D,
  kind: AiChibiTailKind,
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
  if (kind === 'silk_tassel' || kind === 'moon_ribbon' || kind === 'fox_flame' || kind === 'conch_ribbon') {
    drawAiRibbonTail(ctx, kind, rootX, rootY, tipX, tipY, slapPhase, wagAngle, squash, logicalW, layer);
    return;
  }

  const steps = 14;
  const startIdx = layer === 'front' ? Math.floor(steps * 0.42) : 0;
  const drawTip = layer === 'front' ? true : slapPhase <= 0.12;
  const sm = 1.04 + slapPhase * 0.10;
  const sx = sm * (1 + squash * 0.15);
  const sy = sm * (1 - squash * 0.10);

  if (kind === 'knit_scarf') {
    const { pts, ctrlX, ctrlY } = sampleTailSpine(
      rootX, rootY, tipX, tipY, slapPhase, logicalW, steps,
      (t) => 9.2 + Math.sin(t * Math.PI * 0.9) * 1.4,
      0.97,
    );
    drawSlapShadow(ctx, layer, slapPhase, tipX, tipY, 'rgba(110, 20, 24, 0.22)', 19, 11);
    const grad = ctx.createLinearGradient(rootX, rootY, tipX, tipY);
    grad.addColorStop(0, '#a61c22');
    grad.addColorStop(0.5, '#d9282f');
    grad.addColorStop(1, '#f04248');
    fillTailRibbon(ctx, pts, startIdx, grad);
    strokeSpineHighlight(ctx, pts, startIdx, -0.40, 'rgba(255, 185, 185, 0.46)', 2.4);
    ctx.strokeStyle = 'rgba(115, 16, 22, 0.42)';
    ctx.lineWidth = 1.5;
    for (let i = Math.max(2, startIdx); i < pts.length - 1; i += 2) {
      const p = pts[i];
      ctx.beginPath();
      ctx.moveTo(p.x - p.nx * (p.r * 0.72), p.y - p.ny * (p.r * 0.72));
      ctx.lineTo(p.x + p.nx * (p.r * 0.72), p.y + p.ny * (p.r * 0.72));
      ctx.stroke();
    }
    strokeTailEdges(ctx, pts, startIdx, '#5e1216', 2.3);

    if (drawTip) {
      const tipAng = Math.atan2(tipY - ctrlY, tipX - ctrlX) + wagAngle;
      ctx.save();
      ctx.translate(tipX, tipY);
      ctx.rotate(tipAng);
      ctx.scale(sx, sy);
      ctx.fillStyle = '#e53339';
      ctx.beginPath();
      ctx.moveTo(-12, -9.2);
      ctx.lineTo(6, -9.6);
      ctx.quadraticCurveTo(9, 0, 6, 9.6);
      ctx.lineTo(-12, 9.2);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#5e1216';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-8, -9.3);
      ctx.lineTo(6, -9.6);
      ctx.quadraticCurveTo(9, 0, 6, 9.6);
      ctx.lineTo(-8, 9.3);
      ctx.stroke();
      for (const fy of [-7.2, -3.6, 0, 3.6, 7.2]) {
        ctx.strokeStyle = '#5e1216';
        ctx.lineWidth = 4.2;
        ctx.beginPath();
        ctx.moveTo(7.5, fy);
        ctx.quadraticCurveTo(14, fy * 1.12, 20.5, fy * 1.32);
        ctx.stroke();
        ctx.strokeStyle = '#f24b50';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(7.5, fy);
        ctx.quadraticCurveTo(14, fy * 1.12, 20.5, fy * 1.32);
        ctx.stroke();
      }
      ctx.restore();
    }
    return;
  }

  if (kind === 'white_dragon') {
    const { pts, ctrlX, ctrlY } = sampleTailSpine(
      rootX, rootY, tipX, tipY, slapPhase, logicalW, steps,
      (t) => 12.6 * (1 - t * 0.56) + Math.sin(t * Math.PI) * 1.4,
      0.97,
    );
    drawSlapShadow(ctx, layer, slapPhase, tipX, tipY, 'rgba(92, 96, 138, 0.20)', 18, 11);
    for (const idx of [3, 6, 9, 12]) {
      if (idx < startIdx || idx >= pts.length - 1) continue;
      const p = pts[idx];
      const next = pts[idx + 1];
      const ang = Math.atan2(next.y - p.y, next.x - p.x);
      const sp = Math.max(3.6, p.r * 0.45);
      ctx.save();
      ctx.translate(p.x - p.nx * (p.r * 0.88), p.y - p.ny * (p.r * 0.88));
      ctx.rotate(ang);
      ctx.fillStyle = '#e7eaf8';
      ctx.strokeStyle = '#5d5a7e';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-sp * 1.2, sp * 0.35);
      ctx.quadraticCurveTo(-sp * 0.2, -sp * 1.1, sp * 1.1, -sp * 0.1);
      ctx.lineTo(sp * 0.6, sp * 0.55);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    const grad = ctx.createLinearGradient(rootX, rootY, tipX, tipY);
    grad.addColorStop(0, '#d9dcf0');
    grad.addColorStop(0.45, '#f2f3fc');
    grad.addColorStop(1, '#ffffff');
    fillTailRibbon(ctx, pts, startIdx, grad);
    strokeSpineHighlight(ctx, pts, startIdx, 0.52, '#d5d8f0', 4.0);
    ctx.strokeStyle = 'rgba(130, 132, 172, 0.44)';
    ctx.lineWidth = 1.3;
    for (let i = Math.max(2, startIdx); i < pts.length - 1; i += 2) {
      const p = pts[i];
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * 0.58, -0.9, 0.9);
      ctx.stroke();
    }
    strokeTailEdges(ctx, pts, startIdx, '#555276', 2.2);

    if (drawTip) {
      const tipAng = Math.atan2(tipY - ctrlY, tipX - ctrlX) + wagAngle;
      ctx.save();
      ctx.translate(tipX, tipY);
      ctx.rotate(tipAng);
      ctx.scale(sx, sy);
      const tg = ctx.createLinearGradient(-8, 0, 20, 0);
      tg.addColorStop(0, '#eceef9');
      tg.addColorStop(0.55, '#ffffff');
      tg.addColorStop(1, '#d8e8ff');
      ctx.fillStyle = tg;
      ctx.beginPath();
      ctx.moveTo(-10, -5.8);
      ctx.bezierCurveTo(2, -11.5, 13, -7.5, 21, 0);
      ctx.bezierCurveTo(13, 7.5, 2, 11.5, -10, 5.8);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#555276';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-6, -6.2);
      ctx.bezierCurveTo(2, -11.5, 13, -7.5, 21, 0);
      ctx.bezierCurveTo(13, 7.5, 2, 11.5, -6, 6.2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(154, 208, 255, 0.72)';
      ctx.beginPath();
      ctx.ellipse(5, 0, 5.4, 2.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    return;
  }

  if (kind === 'star_cat') {
    const { pts, ctrlX, ctrlY } = sampleTailSpine(
      rootX, rootY, tipX, tipY, slapPhase, logicalW, steps,
      (t) => 7.2 + Math.sin(Math.min(1, t / 0.98) * Math.PI * 0.86) * 8.2,
      0.98,
    );
    drawSlapShadow(ctx, layer, slapPhase, tipX, tipY, 'rgba(92, 60, 152, 0.22)', 20, 12);
    const grad = ctx.createLinearGradient(rootX, rootY, tipX, tipY);
    grad.addColorStop(0, '#4f62d4');
    grad.addColorStop(0.45, '#8c6ef2');
    grad.addColorStop(0.78, '#d482f6');
    grad.addColorStop(1, '#ff9cd6');
    fillTailRibbon(ctx, pts, startIdx, grad);
    strokeTailEdges(ctx, pts, startIdx, '#3a2a68', 2.3);
    strokeSpineHighlight(ctx, pts, startIdx, -0.38, 'rgba(255, 232, 255, 0.56)', 3.0);

    if (drawTip) {
      const tipAng = Math.atan2(tipY - ctrlY, tipX - ctrlX) + wagAngle;
      ctx.save();
      ctx.translate(tipX, tipY);
      ctx.rotate(tipAng);
      ctx.scale(sx, sy);
      const tg = ctx.createLinearGradient(-15, 0, 22, 0);
      tg.addColorStop(0, '#c87cf5');
      tg.addColorStop(0.5, '#f49ae0');
      tg.addColorStop(1, '#ffd0ef');
      ctx.fillStyle = tg;
      ctx.beginPath();
      ctx.moveTo(-14, -10.0);
      ctx.bezierCurveTo(-2, -14.8, 12, -12.5, 21, -2);
      ctx.quadraticCurveTo(17, 2, 22, 5);
      ctx.bezierCurveTo(12, 14.5, -2, 14.8, -14, 10.0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#3a2a68';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-11, -10.4);
      ctx.bezierCurveTo(-2, -14.8, 12, -12.5, 21, -2);
      ctx.quadraticCurveTo(17, 2, 22, 5);
      ctx.bezierCurveTo(12, 14.5, -2, 14.8, -11, 10.4);
      ctx.stroke();
      drawFourPointStar(ctx, 2, -2, 7.6, 2.8, '#ffe478', '#463274');
      drawFourPointStar(ctx, -9, 4, 4.2, 1.5, '#9ee6ff');
      ctx.restore();
    }
    return;
  }

  if (kind === 'penguin_plush') {
    const { pts, ctrlX, ctrlY } = sampleTailSpine(
      rootX, rootY, tipX, tipY, slapPhase, logicalW, steps,
      (t) => 13.0 * (1 - t * 0.56) + Math.sin(t * Math.PI) * 2.4,
      0.97,
    );
    drawSlapShadow(ctx, layer, slapPhase, tipX, tipY, 'rgba(34, 38, 52, 0.24)', 18, 11);
    const grad = ctx.createLinearGradient(rootX, rootY, tipX, tipY);
    grad.addColorStop(0, '#323746');
    grad.addColorStop(0.55, '#474f62');
    grad.addColorStop(1, '#5e677d');
    fillTailRibbon(ctx, pts, startIdx, grad);
    strokeSpineHighlight(ctx, pts, startIdx, 0.56, '#f4f6fa', 4.4);
    strokeTailEdges(ctx, pts, startIdx, '#1f232e', 2.4);
    strokeSpineHighlight(ctx, pts, startIdx, -0.38, 'rgba(210, 220, 240, 0.44)', 2.8);

    if (drawTip) {
      const tipAng = Math.atan2(tipY - ctrlY, tipX - ctrlX) + wagAngle;
      ctx.save();
      ctx.translate(tipX, tipY);
      ctx.rotate(tipAng);
      ctx.scale(sx, sy);
      const tg = ctx.createRadialGradient(-2, -2, 1, 2, 0, 15);
      tg.addColorStop(0, '#6e7891');
      tg.addColorStop(0.6, '#4c5468');
      tg.addColorStop(1, '#363c4c');
      ctx.fillStyle = tg;
      ctx.beginPath();
      ctx.moveTo(-10, -7.2);
      ctx.bezierCurveTo(2, -9.4, 15, -5.6, 17, 0);
      ctx.bezierCurveTo(15, 5.6, 2, 9.4, -10, 7.2);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#1f232e';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-6, -7.4);
      ctx.bezierCurveTo(2, -9.4, 15, -5.6, 17, 0);
      ctx.bezierCurveTo(15, 5.6, 2, 9.4, -6, 7.4);
      ctx.stroke();
      ctx.fillStyle = 'rgba(240, 246, 255, 0.62)';
      ctx.beginPath();
      ctx.ellipse(2, -2.6, 4.4, 2.0, -0.18, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    return;
  }

  // 'demon_arrow': Grok gothic obsidian-gold-crimson demon arrow tail
  const { pts, ctrlX, ctrlY } = sampleTailSpine(
    rootX, rootY, tipX, tipY, slapPhase, logicalW, steps,
    (t) => 6.4 * (1 - t * 0.44),
    0.95,
  );
  drawSlapShadow(ctx, layer, slapPhase, tipX, tipY, 'rgba(30, 12, 18, 0.26)', 19, 11);
  const grad = ctx.createLinearGradient(rootX, rootY, tipX, tipY);
  grad.addColorStop(0, '#18141c');
  grad.addColorStop(0.55, '#2b2230');
  grad.addColorStop(1, '#442632');
  fillTailRibbon(ctx, pts, startIdx, grad);
  strokeSpineHighlight(ctx, pts, startIdx, -0.24, '#e5bc68', 1.8);
  strokeTailEdges(ctx, pts, startIdx, '#120e16', 2.2);

  if (layer === 'back' && pts.length > 3) {
    const bp = pts[2];
    ctx.save();
    ctx.translate(bp.x, bp.y);
    ctx.fillStyle = '#241c28';
    ctx.strokeStyle = '#e5bc68';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(-6, -4, 6.2, 3.6, -0.45, 0, Math.PI * 2);
    ctx.ellipse(6, -4, 6.2, 3.6, 0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#d4263c';
    ctx.beginPath();
    ctx.arc(0, -4, 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  if (drawTip) {
    const tipAng = Math.atan2(tipY - ctrlY, tipX - ctrlX) + wagAngle;
    ctx.save();
    ctx.translate(tipX, tipY);
    ctx.rotate(tipAng);
    ctx.scale(sx, sy);
    const ag = ctx.createLinearGradient(-10, 0, 22, 0);
    ag.addColorStop(0, '#2a1822');
    ag.addColorStop(0.42, '#9e192e');
    ag.addColorStop(1, '#df2d46');
    ctx.fillStyle = ag;
    ctx.strokeStyle = '#140f18';
    ctx.lineWidth = 2.3;
    ctx.beginPath();
    ctx.moveTo(-8, 0);
    ctx.bezierCurveTo(-12, -13, 2, -17, 21, 0);
    ctx.bezierCurveTo(2, 17, -12, 13, -8, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#f0cb78';
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(-4, -5);
    ctx.lineTo(14, 0);
    ctx.lineTo(-4, 5);
    ctx.stroke();
    ctx.fillStyle = '#f6da8e';
    ctx.beginPath();
    ctx.arc(0, 0, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}
