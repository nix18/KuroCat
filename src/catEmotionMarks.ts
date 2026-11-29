export type CatEmotionMark = 'anger' | 'bang' | 'heart' | 'sparkle' | 'z';

/** Original KuroCat marks, drawn at the caller's origin and animated by the caller. */
export function drawCatEmotionMark(ctx: CanvasRenderingContext2D, kind: CatEmotionMark, size: number): void {
  ctx.save();
  if (kind === 'anger') {
    ctx.lineCap = 'round';
    for (const [color, width] of [['#fbfaf3', 5.2], ['#e2483d', 2.6]] as const) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      for (const [x, y, start] of [[-6, -6, 0.05], [6, -6, 0.55], [6, 6, 1.05], [-6, 6, 1.55]]) {
        ctx.beginPath();
        ctx.arc(x, y, 5.2, start * Math.PI, (start + 0.4) * Math.PI);
        ctx.stroke();
      }
    }
  } else if (kind === 'z') {
    ctx.font = `800 ${size}px "Comic Sans MS", "Segoe UI", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 4.2;
    ctx.strokeStyle = '#1d1d1b';
    ctx.strokeText('Z', 0, 0);
    ctx.fillStyle = '#fbfaf3';
    ctx.fillText('Z', 0, 0);
  } else if (kind === 'heart') {
    const r = size * 0.55;
    ctx.beginPath();
    ctx.moveTo(0, r * 0.9);
    ctx.bezierCurveTo(-r * 1.45, -r * 0.1, -r * 1.1, -r * 1.35, 0, -r * 0.45);
    ctx.bezierCurveTo(r * 1.1, -r * 1.35, r * 1.45, -r * 0.1, 0, r * 0.9);
    ctx.closePath();
    ctx.fillStyle = '#ffcb52';
    ctx.strokeStyle = '#241f1c';
    ctx.lineWidth = 1.9;
    ctx.lineJoin = 'round';
    ctx.fill();
    ctx.stroke();
  } else {
    const impact = kind === 'bang';
    const points = impact ? 16 : 8;
    ctx.beginPath();
    for (let i = 0; i < points; i++) {
      const angle = i / points * Math.PI * 2;
      const radius = i % 2 === 0 ? size : size * (impact ? 0.46 : 0.28);
      const x = Math.cos(angle) * radius, y = Math.sin(angle) * radius;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = impact ? '#fbfaf3' : '#fff5b8';
    ctx.strokeStyle = impact ? '#1d1d1b' : '#332e22';
    ctx.lineWidth = impact ? 2 : 1.35;
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}
