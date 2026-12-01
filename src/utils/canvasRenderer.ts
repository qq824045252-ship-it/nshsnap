import type { AnnotationItem, ExportOptions, GalleryItem, Point } from '../types';

export function getEffectiveDimensions(item: Pick<GalleryItem, 'width' | 'height' | 'rotation'>) {
  if (item.rotation === 90 || item.rotation === 270) {
    return { width: item.height, height: item.width };
  }
  return { width: item.width, height: item.height };
}

export function drawRotatedSourceImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  rotation: 0 | 90 | 180 | 270
) {
  const outW = rotation === 90 || rotation === 270 ? img.naturalHeight : img.naturalWidth;
  const outH = rotation === 90 || rotation === 270 ? img.naturalWidth : img.naturalHeight;
  ctx.save();
  ctx.translate(outW / 2, outH / 2);
  ctx.rotate((rotation * Math.PI) / 180);
  ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
  ctx.restore();
}

function normalizeRect(x: number, y: number, w: number, h: number) {
  const rx = w < 0 ? x + w : x;
  const ry = h < 0 ? y + h : y;
  return { x: rx, y: ry, width: Math.abs(w), height: Math.abs(h) };
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawArrow(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  strokeWidth: number,
  color: string
) {
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const headLength = Math.max(14, strokeWidth * 4.2);
  const shaftEndX = x2 - Math.cos(angle) * (headLength * 0.65);
  const shaftEndY = y2 - Math.sin(angle) * (headLength * 0.65);

  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = strokeWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(shaftEndX, shaftEndY);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(
    x2 - headLength * Math.cos(angle - Math.PI / 6.5),
    y2 - headLength * Math.sin(angle - Math.PI / 6.5)
  );
  ctx.lineTo(
    x2 - headLength * Math.cos(angle + Math.PI / 6.5),
    y2 - headLength * Math.sin(angle + Math.PI / 6.5)
  );
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawSmoothPath(ctx: CanvasRenderingContext2D, points: Point[]) {
  if (points.length === 0) return;
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  if (points.length === 1) {
    ctx.lineTo(points[0].x + 0.5, points[0].y + 0.5);
    ctx.stroke();
    return;
  }
  for (let i = 1; i < points.length - 1; i++) {
    const midX = (points[i].x + points[i + 1].x) / 2;
    const midY = (points[i].y + points[i + 1].y) / 2;
    ctx.quadraticCurveTo(points[i].x, points[i].y, midX, midY);
  }
  const last = points[points.length - 1];
  ctx.lineTo(last.x, last.y);
  ctx.stroke();
}

/**
 * Renders all annotations onto ctx (which already has the rotated base image drawn).
 * Uses baseCanvas for real pixel-level Mosaic and Gaussian Blur sampling.
 */
export function renderAnnotationsOnCanvas(
  ctx: CanvasRenderingContext2D,
  baseCanvas: HTMLCanvasElement,
  annotations: AnnotationItem[],
  selectedId?: string | null
) {
  const width = baseCanvas.width;
  const height = baseCanvas.height;

  // Pass 1: Privacy redaction (Mosaic & Gaussian Blur) directly sampling base pixels
  for (const item of annotations) {
    if (item.type === 'mosaic') {
      const rect = normalizeRect(item.x, item.y, item.width, item.height);
      const sx = Math.max(0, Math.floor(rect.x));
      const sy = Math.max(0, Math.floor(rect.y));
      const sw = Math.min(width - sx, Math.ceil(rect.width));
      const sh = Math.min(height - sy, Math.ceil(rect.height));
      if (sw < 2 || sh < 2) continue;

      const block = Math.max(6, Math.round(item.blockSize));
      const smallW = Math.max(1, Math.ceil(sw / block));
      const smallH = Math.max(1, Math.ceil(sh / block));

      const tmp = document.createElement('canvas');
      tmp.width = smallW;
      tmp.height = smallH;
      const tCtx = tmp.getContext('2d');
      if (tCtx) {
        tCtx.imageSmoothingEnabled = false;
        tCtx.drawImage(baseCanvas, sx, sy, sw, sh, 0, 0, smallW, smallH);
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(tmp, 0, 0, smallW, smallH, sx, sy, sw, sh);
        ctx.restore();
      }
    } else if (item.type === 'blur') {
      const rect = normalizeRect(item.x, item.y, item.width, item.height);
      if (rect.width < 2 || rect.height < 2) continue;
      ctx.save();
      drawRoundedRectPath(ctx, rect.x, rect.y, rect.width, rect.height, 4);
      ctx.clip();
      ctx.filter = `blur(${Math.max(4, item.blurRadius)}px)`;
      // Draw slightly expanded region so blur edges stay crisp inside clip
      ctx.drawImage(baseCanvas, 0, 0);
      ctx.filter = 'none';
      ctx.restore();
    }
  }

  // Pass 2: Spotlight cutouts (dims everything outside spotlight rectangles)
  const spotlights = annotations.filter((a) => a.type === 'spotlight');
  if (spotlights.length > 0) {
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.56)';
    ctx.beginPath();
    ctx.rect(0, 0, width, height);
    for (const sp of spotlights) {
      const r = normalizeRect(sp.x, sp.y, sp.width, sp.height);
      if (r.width < 2 || r.height < 2) continue;
      // Counter-clockwise cutout via evenodd fill rule
      ctx.rect(r.x, r.y, r.width, r.height);
    }
    ctx.fill('evenodd');

    // Subtle crisp frame around each spotlight window
    ctx.strokeStyle = 'rgba(168, 199, 250, 0.85)';
    ctx.lineWidth = 2;
    for (const sp of spotlights) {
      const r = normalizeRect(sp.x, sp.y, sp.width, sp.height);
      if (r.width < 2 || r.height < 2) continue;
      ctx.strokeRect(r.x, r.y, r.width, r.height);
    }
    ctx.restore();
  }

  // Pass 3: Highlighters (translucent wide marker)
  for (const item of annotations) {
    if (item.type !== 'highlighter') continue;
    ctx.save();
    ctx.globalAlpha = 0.36;
    ctx.strokeStyle = item.color;
    ctx.lineWidth = Math.max(14, item.strokeWidth * 4.5);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    drawSmoothPath(ctx, item.points);
    ctx.restore();
  }

  // Pass 4: Vector shapes, arrows, pen, text, and numbered step badges
  for (const item of annotations) {
    switch (item.type) {
      case 'rect': {
        const r = normalizeRect(item.x, item.y, item.width, item.height);
        ctx.save();
        ctx.strokeStyle = item.color;
        ctx.lineWidth = item.strokeWidth;
        ctx.lineJoin = 'round';
        if (item.filled) {
          ctx.fillStyle = item.color;
          ctx.globalAlpha = 0.18;
          ctx.fillRect(r.x, r.y, r.width, r.height);
          ctx.globalAlpha = 1;
        }
        ctx.strokeRect(r.x, r.y, r.width, r.height);
        ctx.restore();
        break;
      }
      case 'ellipse': {
        const r = normalizeRect(item.x, item.y, item.width, item.height);
        ctx.save();
        ctx.strokeStyle = item.color;
        ctx.lineWidth = item.strokeWidth;
        ctx.beginPath();
        ctx.ellipse(
          r.x + r.width / 2,
          r.y + r.height / 2,
          Math.max(1, r.width / 2),
          Math.max(1, r.height / 2),
          0,
          0,
          Math.PI * 2
        );
        ctx.stroke();
        ctx.restore();
        break;
      }
      case 'arrow': {
        drawArrow(ctx, item.x1, item.y1, item.x2, item.y2, item.strokeWidth, item.color);
        break;
      }
      case 'pen': {
        ctx.save();
        ctx.strokeStyle = item.color;
        ctx.lineWidth = item.strokeWidth;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        drawSmoothPath(ctx, item.points);
        ctx.restore();
        break;
      }
      case 'text': {
        if (!item.text.trim()) break;
        ctx.save();
        ctx.font = `600 ${item.fontSize}px "Plus Jakarta Sans", "PingFang SC", "Noto Sans SC", sans-serif`;
        ctx.textBaseline = 'top';
        const lines = item.text.split('\n');
        const lineHeight = item.fontSize * 1.3;
        ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
        ctx.shadowBlur = 4;
        ctx.shadowOffsetY = 1;
        ctx.fillStyle = item.color;
        lines.forEach((line, idx) => {
          ctx.fillText(line, item.x, item.y + idx * lineHeight);
        });
        ctx.restore();
        break;
      }
      case 'step': {
        ctx.save();
        ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
        ctx.shadowBlur = 6;
        ctx.shadowOffsetY = 2;
        ctx.fillStyle = item.color;
        ctx.beginPath();
        ctx.arc(item.x, item.y, item.radius, 0, Math.PI * 2);
        ctx.fill();

        ctx.shadowColor = 'transparent';
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#FFFFFF';
        ctx.stroke();

        ctx.fillStyle = '#FFFFFF';
        ctx.font = `700 ${Math.round(item.radius * 1.1)}px "JetBrains Mono", monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(item.number), item.x, item.y + 0.5);
        ctx.restore();
        break;
      }
      default:
        break;
    }

    // Selection bounding indicator
    if (selectedId && item.id === selectedId) {
      const bounds = getAnnotationBounds(item);
      if (bounds) {
        ctx.save();
        ctx.strokeStyle = '#A8C7FA';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([5, 4]);
        ctx.strokeRect(bounds.x - 5, bounds.y - 5, bounds.width + 10, bounds.height + 10);
        ctx.restore();
      }
    }
  }
}

export function getAnnotationBounds(
  item: AnnotationItem
): { x: number; y: number; width: number; height: number } | null {
  switch (item.type) {
    case 'rect':
    case 'ellipse':
    case 'mosaic':
    case 'blur':
    case 'spotlight':
      return normalizeRect(item.x, item.y, item.width, item.height);
    case 'arrow': {
      const minX = Math.min(item.x1, item.x2);
      const minY = Math.min(item.y1, item.y2);
      return {
        x: minX,
        y: minY,
        width: Math.max(12, Math.abs(item.x2 - item.x1)),
        height: Math.max(12, Math.abs(item.y2 - item.y1)),
      };
    }
    case 'pen':
    case 'highlighter': {
      if (item.points.length === 0) return null;
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const p of item.points) {
        if (p.x < minX) minX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.x > maxX) maxX = p.x;
        if (p.y > maxY) maxY = p.y;
      }
      return {
        x: minX,
        y: minY,
        width: Math.max(12, maxX - minX),
        height: Math.max(12, maxY - minY),
      };
    }
    case 'text': {
      const lines = item.text.split('\n');
      const maxChars = Math.max(1, ...lines.map((l) => l.length));
      return {
        x: item.x,
        y: item.y,
        width: Math.max(40, maxChars * item.fontSize * 0.68),
        height: Math.max(item.fontSize * 1.3, lines.length * item.fontSize * 1.3),
      };
    }
    case 'step':
      return {
        x: item.x - item.radius,
        y: item.y - item.radius,
        width: item.radius * 2,
        height: item.radius * 2,
      };
  }
}

export function hitTestAnnotation(annotations: AnnotationItem[], point: Point): AnnotationItem | null {
  for (let i = annotations.length - 1; i >= 0; i--) {
    const item = annotations[i];
    const b = getAnnotationBounds(item);
    if (!b) continue;
    const pad = 8;
    if (
      point.x >= b.x - pad &&
      point.x <= b.x + b.width + pad &&
      point.y >= b.y - pad &&
      point.y <= b.y + b.height + pad
    ) {
      return item;
    }
  }
  return null;
}

export function translateAnnotation(item: AnnotationItem, dx: number, dy: number): AnnotationItem {
  switch (item.type) {
    case 'rect':
    case 'ellipse':
    case 'mosaic':
    case 'blur':
    case 'spotlight':
    case 'text':
    case 'step':
      return { ...item, x: item.x + dx, y: item.y + dy };
    case 'arrow':
      return { ...item, x1: item.x1 + dx, y1: item.y1 + dy, x2: item.x2 + dx, y2: item.y2 + dy };
    case 'pen':
    case 'highlighter':
      return {
        ...item,
        points: item.points.map((p) => ({ x: p.x + dx, y: p.y + dy })),
      };
  }
}

function loadImageAsync(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('无法加载导出图像'));
    img.src = src;
  });
}

/**
 * Composites final high-resolution image (rotated base + all annotations + optional sleek backdrop).
 */
export async function renderExportCanvas(
  item: GalleryItem,
  options: ExportOptions
): Promise<HTMLCanvasElement> {
  const img = await loadImageAsync(item.dataUrl);
  const rotW = item.rotation === 90 || item.rotation === 270 ? img.naturalHeight : img.naturalWidth;
  const rotH = item.rotation === 90 || item.rotation === 270 ? img.naturalWidth : img.naturalHeight;

  const baseCanvas = document.createElement('canvas');
  baseCanvas.width = rotW;
  baseCanvas.height = rotH;
  const baseCtx = baseCanvas.getContext('2d');
  if (!baseCtx) throw new Error('无法创建离屏画布');
  drawRotatedSourceImage(baseCtx, img, item.rotation);

  const composedCanvas = document.createElement('canvas');
  composedCanvas.width = rotW;
  composedCanvas.height = rotH;
  const compCtx = composedCanvas.getContext('2d');
  if (!compCtx) throw new Error('无法合成标注画布');
  compCtx.drawImage(baseCanvas, 0, 0);
  renderAnnotationsOnCanvas(compCtx, baseCanvas, item.annotations, null);

  const scale = options.scale;

  if (!options.backdrop) {
    if (scale === 1) return composedCanvas;
    const scaled = document.createElement('canvas');
    scaled.width = rotW * scale;
    scaled.height = rotH * scale;
    const sCtx = scaled.getContext('2d');
    if (!sCtx) return composedCanvas;
    sCtx.imageSmoothingEnabled = true;
    sCtx.imageSmoothingQuality = 'high';
    sCtx.drawImage(composedCanvas, 0, 0, scaled.width, scaled.height);
    return scaled;
  }

  // Clean Google dark studio subtle backdrop with soft shadow & rounded corners
  const pad = Math.round(Math.max(40, Math.min(rotW, rotH) * 0.06));
  const outW = (rotW + pad * 2) * scale;
  const outH = (rotH + pad * 2) * scale;
  const finalCanvas = document.createElement('canvas');
  finalCanvas.width = outW;
  finalCanvas.height = outH;
  const fCtx = finalCanvas.getContext('2d');
  if (!fCtx) return composedCanvas;

  fCtx.scale(scale, scale);
  const grad = fCtx.createLinearGradient(0, 0, rotW + pad * 2, rotH + pad * 2);
  grad.addColorStop(0, '#1B1D21');
  grad.addColorStop(1, '#101216');
  fCtx.fillStyle = grad;
  fCtx.fillRect(0, 0, rotW + pad * 2, rotH + pad * 2);

  fCtx.save();
  fCtx.shadowColor = 'rgba(0, 0, 0, 0.52)';
  fCtx.shadowBlur = 32;
  fCtx.shadowOffsetY = 14;
  drawRoundedRectPath(fCtx, pad, pad, rotW, rotH, 16);
  fCtx.fillStyle = '#000000';
  fCtx.fill();
  fCtx.restore();

  fCtx.save();
  drawRoundedRectPath(fCtx, pad, pad, rotW, rotH, 16);
  fCtx.clip();
  fCtx.drawImage(composedCanvas, pad, pad);
  fCtx.restore();

  fCtx.save();
  drawRoundedRectPath(fCtx, pad, pad, rotW, rotH, 16);
  fCtx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  fCtx.lineWidth = 1;
  fCtx.stroke();
  fCtx.restore();

  return finalCanvas;
}

export async function exportItemToBlob(
  item: GalleryItem,
  options: ExportOptions
): Promise<Blob> {
  const canvas = await renderExportCanvas(item, options);
  const mime =
    options.format === 'png'
      ? 'image/png'
      : options.format === 'jpeg'
        ? 'image/jpeg'
        : 'image/webp';

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('导出图像编码失败'));
      },
      mime,
      options.format === 'png' ? undefined : options.quality
    );
  });
}
