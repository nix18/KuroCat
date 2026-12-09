export type ChibiTailKind = 'whale' | 'fluffy_plush' | 'dino_plush';

interface TailSpinePoint {
  x: number;
  y: number;
  nx: number;
  ny: number;
  t: number;
  r: number;
}

function sampleTailSpine(
  rootX: number,
  rootY: number,
  tipX: number,
  tipY: number,
  slapPhase: number,
  logicalW: number,
  steps: number,
  radiusFn: (t: number) => number,
  endT = 0.90,
): { pts: TailSpinePoint[]; ctrlX: number; ctrlY: number } {
  const idleCtrlX = rootX + 52;
  const idleCtrlY = rootY - 6;
  const crossLeft = Math.max(0, Math.min(1, (rootX + 24 - tipX) / 145));
  const nearSlapCtrlX = Math.min(logicalW - 18, Math.max(rootX + 94, tipX + 42));
  const nearSlapCtrlY = Math.min(rootY - 42, (rootY + tipY) * 0.5 - 64);
  const farSlapCtrlX = Math.min(logicalW - 16, rootX + 104);
  const farSlapCtrlY = Math.max(rootY + 28, tipY - 14);
  const slapCtrlX = nearSlapCtrlX + (farSlapCtrlX - nearSlapCtrlX) * crossLeft;
  const slapCtrlY = nearSlapCtrlY + (farSlapCtrlY - nearSlapCtrlY) * crossLeft;

  const ctrlX = idleCtrlX + (slapCtrlX - idleCtrlX) * slapPhase;
  const ctrlY = idleCtrlY + (slapCtrlY - idleCtrlY) * slapPhase;

  const pts: TailSpinePoint[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * endT;
    const omt = 1 - t;
    const x = omt * omt * rootX + 2 * omt * t * ctrlX + t * t * tipX;
    const y = omt * omt * rootY + 2 * omt * t * ctrlY + t * t * tipY;
    const tx = 2 * omt * (ctrlX - rootX) + 2 * t * (tipX - ctrlX);
    const ty = 2 * omt * (ctrlY - rootY) + 2 * t * (tipY - ctrlY);
    const len = Math.max(0.001, Math.hypot(tx, ty));
    pts.push({ x, y, nx: -ty / len, ny: tx / len, t, r: radiusFn(t) });
  }
  return { pts, ctrlX, ctrlY };
}

function strokeTailEdges(
  ctx: CanvasRenderingContext2D,
  pts: TailSpinePoint[],
  startIdx: number,
  color: string,
  lineWidth: number,
): void {
  const edgeStart = Math.max(1, startIdx);
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  for (const sgn of [1, -1] as const) {
    ctx.beginPath();
    for (let i = edgeStart; i < pts.length; i++) {
      const px = pts[i].x + pts[i].nx * pts[i].r * sgn;
      const py = pts[i].y + pts[i].ny * pts[i].r * sgn;
      if (i === edgeStart) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }
}

function fillTailRibbon(
  ctx: CanvasRenderingContext2D,
  pts: TailSpinePoint[],
  startIdx: number,
  fill: string | CanvasGradient,
): void {
  ctx.beginPath();
  ctx.moveTo(
    pts[startIdx].x + pts[startIdx].nx * pts[startIdx].r,
    pts[startIdx].y + pts[startIdx].ny * pts[startIdx].r,
  );
  for (let i = startIdx + 1; i < pts.length; i++) {
    ctx.lineTo(pts[i].x + pts[i].nx * pts[i].r, pts[i].y + pts[i].ny * pts[i].r);
  }
  for (let i = pts.length - 1; i >= startIdx; i--) {
    ctx.lineTo(pts[i].x - pts[i].nx * pts[i].r, pts[i].y - pts[i].ny * pts[i].r);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

export function drawChibiTail(
  ctx: CanvasRenderingContext2D,
  kind: ChibiTailKind,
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

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (kind === 'whale') {
    const { pts, ctrlX, ctrlY } = sampleTailSpine(
      rootX, rootY, tipX, tipY, slapPhase, logicalW, steps,
      (t) => (t < 0.14 ? 7.2 + (t / 0.14) * 2.8 : 10.0 * (1 - ((t - 0.14) / 0.86) * 0.56)),
    );
    if (layer === 'front' && slapPhase > 0.25) {
      ctx.fillStyle = 'rgba(20, 40, 88, 0.22)';
      ctx.beginPath();
      ctx.ellipse(tipX, tipY + 6, 22, 13, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    const grad = ctx.createLinearGradient(rootX, rootY, tipX, tipY);
    grad.addColorStop(0, 'rgba(24, 34, 68, 0.92)');
    grad.addColorStop(0.18, '#1d3269');
    grad.addColorStop(0.55, '#2957a4');
    grad.addColorStop(1, '#52b2eb');
    fillTailRibbon(ctx, pts, startIdx, grad);
    strokeTailEdges(ctx, pts, startIdx, '#16203d', 2.4);

    const hlStart = Math.max(2, startIdx);
    ctx.strokeStyle = 'rgba(170, 232, 255, 0.48)';
    ctx.lineWidth = 3.0;
    ctx.beginPath();
    for (let i = hlStart; i < pts.length; i++) {
      const hx = pts[i].x + pts[i].nx * (pts[i].r * 0.35);
      const hy = pts[i].y + pts[i].ny * (pts[i].r * 0.35);
      if (i === hlStart) ctx.moveTo(hx, hy);
      else ctx.lineTo(hx, hy);
    }
    ctx.stroke();

    if (drawTip) {
      const tipAng = Math.atan2(tipY - ctrlY, tipX - ctrlX) + wagAngle;
      ctx.save();
      ctx.translate(tipX, tipY);
      ctx.rotate(tipAng);
      const sm = 1.05 + slapPhase * 0.10;
      ctx.scale(sm * (1 + squash * 0.16), sm * (1 - squash * 0.10));
      const fg = ctx.createRadialGradient(-6, 0, 2, 4, 0, 28);
      fg.addColorStop(0, '#96ecff');
      fg.addColorStop(0.38, '#4ba8e6');
      fg.addColorStop(0.78, '#26539e');
      fg.addColorStop(1, '#182f68');
      ctx.fillStyle = fg;
      ctx.strokeStyle = '#151f3b';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-13, -4);
      ctx.bezierCurveTo(-8, -19, 8, -30, 19, -23);
      ctx.bezierCurveTo(22, -14, 14, -4, 3, 0);
      ctx.bezierCurveTo(14, 4, 22, 14, 19, 23);
      ctx.bezierCurveTo(8, 30, -8, 19, -13, 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = 'rgba(215, 248, 255, 0.65)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-8, -2); ctx.quadraticCurveTo(2, -11, 13, -17);
      ctx.moveTo(-8, 2); ctx.quadraticCurveTo(2, 11, 13, 17);
      ctx.moveTo(-6, -1); ctx.quadraticCurveTo(1, -6, 8, -9);
      ctx.moveTo(-6, 1); ctx.quadraticCurveTo(1, 6, 8, 9);
      ctx.stroke();

      ctx.fillStyle = 'rgba(230, 252, 255, 0.55)';
      ctx.beginPath();
      ctx.ellipse(-4, -7, 4.2, 2.2, -0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
    return;
  }

  if (kind === 'fluffy_plush') {
    const { pts, ctrlX, ctrlY } = sampleTailSpine(
      rootX, rootY, tipX, tipY, slapPhase, logicalW, steps,
      (t) => 7.5 + Math.sin(Math.min(1, t / 0.98) * Math.PI * 0.86) * 8.6,
      0.98,
    );
    if (layer === 'front' && slapPhase > 0.25) {
      ctx.fillStyle = 'rgba(84, 52, 34, 0.20)';
      ctx.beginPath();
      ctx.ellipse(tipX, tipY + 6, 20, 12, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    const grad = ctx.createLinearGradient(rootX, rootY, tipX, tipY);
    grad.addColorStop(0, '#6c422c');
    grad.addColorStop(0.36, '#9e6844');
    grad.addColorStop(0.72, '#d4a171');
    grad.addColorStop(1, '#faf0dc');
    fillTailRibbon(ctx, pts, startIdx, grad);
    strokeTailEdges(ctx, pts, startIdx, '#4a2c20', 2.4);

    // Warm fur highlight ribbon along upper curve (-normal = upper side when sweeping right)
    const hlStart = Math.max(2, startIdx);
    ctx.strokeStyle = 'rgba(255, 240, 212, 0.52)';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    for (let i = hlStart; i < pts.length; i++) {
      const hx = pts[i].x - pts[i].nx * (pts[i].r * 0.36);
      const hy = pts[i].y - pts[i].ny * (pts[i].r * 0.36);
      if (i === hlStart) ctx.moveTo(hx, hy);
      else ctx.lineTo(hx, hy);
    }
    ctx.stroke();

    if (layer === 'back' && pts.length > 3) {
      const bPt = pts[2];
      ctx.save();
      ctx.translate(bPt.x, bPt.y);
      ctx.fillStyle = '#254a8d';
      ctx.strokeStyle = '#3b241d';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(-6, -5, 6.2, 3.6, -0.5, 0, Math.PI * 2);
      ctx.ellipse(6, -4, 6.2, 3.6, 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f0ca78';
      ctx.beginPath();
      ctx.arc(0, -4.5, 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    if (drawTip) {
      const tipAng = Math.atan2(tipY - ctrlY, tipX - ctrlX) + wagAngle;
      ctx.save();
      ctx.translate(tipX, tipY);
      ctx.rotate(tipAng);
      const sm = 1.05 + slapPhase * 0.10;
      ctx.scale(sm * (1 + squash * 0.16), sm * (1 - squash * 0.10));

      const tipGrad = ctx.createLinearGradient(-16, 0, 22, 0);
      tipGrad.addColorStop(0, '#d4a171');
      tipGrad.addColorStop(0.28, '#f5e1c0');
      tipGrad.addColorStop(0.68, '#fff7e6');
      tipGrad.addColorStop(1, '#fffdf5');
      ctx.fillStyle = tipGrad;
      ctx.beginPath();
      ctx.moveTo(-16, -10.5);
      ctx.bezierCurveTo(-4, -15.5, 12, -13, 22, -2);
      ctx.quadraticCurveTo(18, 2, 23, 5);
      ctx.bezierCurveTo(12, 15, -4, 15.5, -16, 10.5);
      ctx.closePath();
      ctx.fill();

      // Soft cream fur tuft zig-zag blending seamlessly over the caramel tail body (NO hard dark back seam!)
      ctx.fillStyle = '#fff5e0';
      ctx.beginPath();
      ctx.moveTo(-11, -10);
      ctx.lineTo(-4, -5);
      ctx.lineTo(-10, -1);
      ctx.lineTo(-3, 3);
      ctx.lineTo(-11, 9.5);
      ctx.lineTo(2, 10);
      ctx.lineTo(2, -10);
      ctx.closePath();
      ctx.fill();

      // Stroke ONLY the outer perimeter of the fluffy tip (open on the -X root side so it merges invisibly!)
      ctx.strokeStyle = '#4a2c20';
      ctx.lineWidth = 2.3;
      ctx.beginPath();
      ctx.moveTo(-13, -11);
      ctx.bezierCurveTo(-3, -15.5, 12, -13, 22, -2);
      ctx.quadraticCurveTo(18, 2, 23, 5);
      ctx.bezierCurveTo(12, 15, -3, 15.5, -13, 11);
      ctx.stroke();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
      ctx.beginPath();
      ctx.ellipse(4, -5, 5.4, 2.3, -0.18, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
    return;
  }

  const { pts, ctrlX, ctrlY } = sampleTailSpine(
    rootX, rootY, tipX, tipY, slapPhase, logicalW, steps,
    (t) => 14.0 * (1 - t * 0.52) + Math.sin(t * Math.PI) * 1.8,
    0.98,
  );
  if (layer === 'front' && slapPhase > 0.25) {
    ctx.fillStyle = 'rgba(130, 82, 18, 0.22)';
    ctx.beginPath();
    ctx.ellipse(tipX, tipY + 6, 18, 11, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Note: for a curve sweeping right-and-up, (nx, ny) = (-ty, tx) points DOWNWARD (belly side),
  // so -normal points UPWARD along the visible top dorsal spine!
  for (const idx of [3, 6, 9, 12]) {
    if (idx < startIdx || idx >= pts.length - 1) continue;
    const p = pts[idx];
    const next = pts[idx + 1];
    const ang = Math.atan2(next.y - p.y, next.x - p.x);
    const bumpR = Math.max(3.8, p.r * 0.44);
    const bx = p.x - p.nx * (p.r * 0.88);
    const by = p.y - p.ny * (p.r * 0.88);
    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(ang);
    ctx.fillStyle = '#e89226';
    ctx.strokeStyle = '#5a361a';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.ellipse(0, 0, bumpR * 1.25, bumpR * 0.90, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  const dinoGrad = ctx.createLinearGradient(rootX, rootY, tipX, tipY);
  dinoGrad.addColorStop(0, '#ebb022');
  dinoGrad.addColorStop(0.5, '#f6c844');
  dinoGrad.addColorStop(1, '#fae06c');
  fillTailRibbon(ctx, pts, startIdx, dinoGrad);

  // Cream-ivory plush underbelly stripe hugging the LOWER (+normal) curve
  const bellyStart = Math.max(1, startIdx);
  ctx.strokeStyle = '#fff3cf';
  ctx.lineWidth = 4.6;
  ctx.beginPath();
  for (let i = bellyStart; i < pts.length; i++) {
    const bx = pts[i].x + pts[i].nx * (pts[i].r * 0.56);
    const by = pts[i].y + pts[i].ny * (pts[i].r * 0.56);
    if (i === bellyStart) ctx.moveTo(bx, by);
    else ctx.lineTo(bx, by);
  }
  ctx.stroke();

  strokeTailEdges(ctx, pts, startIdx, '#5a361a', 2.4);

  // Soft sunny top highlight along UPPER (-normal) curve
  const hlStart = Math.max(2, startIdx);
  ctx.strokeStyle = 'rgba(255, 250, 210, 0.58)';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  for (let i = hlStart; i < pts.length; i++) {
    const hx = pts[i].x - pts[i].nx * (pts[i].r * 0.36);
    const hy = pts[i].y - pts[i].ny * (pts[i].r * 0.36);
    if (i === hlStart) ctx.moveTo(hx, hy);
    else ctx.lineTo(hx, hy);
  }
  ctx.stroke();

  if (drawTip) {
    const tipAng = Math.atan2(tipY - ctrlY, tipX - ctrlX) + wagAngle;
    ctx.save();
    ctx.translate(tipX, tipY);
    ctx.rotate(tipAng);
    const sm = 1.05 + slapPhase * 0.12;
    ctx.scale(sm * (1 + squash * 0.18), sm * (1 - squash * 0.12));

    const tipGrad = ctx.createRadialGradient(-2, -2, 1, 2, 0, 15);
    tipGrad.addColorStop(0, '#fff3a8');
    tipGrad.addColorStop(0.55, '#f8cc48');
    tipGrad.addColorStop(1, '#e8a820');
    ctx.fillStyle = tipGrad;
    ctx.beginPath();
    ctx.moveTo(-10, -7.2);
    ctx.bezierCurveTo(2, -9.2, 14, -5.8, 15, 0);
    ctx.bezierCurveTo(14, 5.8, 2, 9.2, -10, 7.2);
    ctx.closePath();
    ctx.fill();

    // Open-back outer stroke so the dino tip blends seamlessly with ZERO cross-line!
    ctx.strokeStyle = '#5a361a';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-6, -7.4);
    ctx.bezierCurveTo(2, -9.2, 14, -5.8, 15, 0);
    ctx.bezierCurveTo(14, 5.8, 2, 9.2, -6, 7.4);
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 252, 232, 0.72)';
    ctx.beginPath();
    ctx.ellipse(2, -2.5, 4.2, 2.0, -0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();
}
