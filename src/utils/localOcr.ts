import { createWorker, type Worker } from 'tesseract.js';
import type { CropRect, OcrLang, OcrLine } from '../types';

let cachedWorker: Worker | null = null;
let cachedLang: OcrLang | null = null;
let activeProgressCb: ((status: string, progress: number) => void) | null = null;

async function getOcrWorker(
  lang: OcrLang,
  onProgress: (status: string, progress: number) => void
): Promise<Worker> {
  activeProgressCb = onProgress;

  if (cachedWorker && cachedLang === lang) {
    return cachedWorker;
  }

  if (cachedWorker) {
    try {
      await cachedWorker.terminate();
    } catch {
      // ignore termination failure on previous worker
    }
    cachedWorker = null;
    cachedLang = null;
  }

  onProgress(
    lang === 'chi_sim+eng' ? '首次加载中英轻量模型...' : '首次加载英文轻量模型...',
    0.08
  );

  const worker = await createWorker(lang, 1, {
    logger: (m) => {
      if (!activeProgressCb) return;
      const pct = typeof m.progress === 'number' ? m.progress : 0;
      if (m.status === 'loading tesseract core' || m.status === 'initializing tesseract') {
        activeProgressCb('初始化本地 OCR 引擎...', Math.max(0.1, pct * 0.4));
      } else if (m.status === 'loading language traineddata') {
        activeProgressCb(
          lang === 'chi_sim+eng' ? '缓存中英语言包（仅首次）...' : '缓存英文语言包（仅首次）...',
          0.25 + pct * 0.45
        );
      } else if (m.status === 'recognizing text') {
        activeProgressCb('正在本地识别选区文字...', 0.7 + pct * 0.28);
      }
    },
  });

  cachedWorker = worker;
  cachedLang = lang;
  return worker;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('无法解码图像进行 OCR'));
    img.src = src;
  });
}

/**
 * Prepares the cropped ROI canvas for optimal local Tesseract OCR:
 * - Applies current image rotation so coordinates match displayed orientation
 * - Upscales small regions (up to 2x) for sharper character edges
 * - Detects dark-mode screenshots and auto-inverts to dark-text-on-light for much higher accuracy
 */
async function prepareRoiCanvas(
  imageDataUrl: string,
  rotation: 0 | 90 | 180 | 270,
  roi: CropRect | null
): Promise<{
  canvas: HTMLCanvasElement;
  originX: number;
  originY: number;
  scale: number;
  effectiveRoi: CropRect;
}> {
  const img = await loadImage(imageDataUrl);
  const rotatedW = rotation === 90 || rotation === 270 ? img.naturalHeight : img.naturalWidth;
  const rotatedH = rotation === 90 || rotation === 270 ? img.naturalWidth : img.naturalHeight;

  const baseCanvas = document.createElement('canvas');
  baseCanvas.width = rotatedW;
  baseCanvas.height = rotatedH;
  const baseCtx = baseCanvas.getContext('2d');
  if (!baseCtx) throw new Error('无法初始化离屏画布');

  baseCtx.save();
  baseCtx.translate(rotatedW / 2, rotatedH / 2);
  baseCtx.rotate((rotation * Math.PI) / 180);
  baseCtx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
  baseCtx.restore();

  const effectiveRoi: CropRect = roi
    ? {
        x: Math.max(0, Math.round(roi.x)),
        y: Math.max(0, Math.round(roi.y)),
        width: Math.max(12, Math.min(rotatedW - Math.max(0, Math.round(roi.x)), Math.round(roi.width))),
        height: Math.max(12, Math.min(rotatedH - Math.max(0, Math.round(roi.y)), Math.round(roi.height))),
      }
    : { x: 0, y: 0, width: rotatedW, height: rotatedH };

  // Upscale smaller ROIs for significantly sharper OCR
  const maxDim = Math.max(effectiveRoi.width, effectiveRoi.height);
  const scale = maxDim < 900 ? 2 : maxDim < 1400 ? 1.5 : 1;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = Math.round(effectiveRoi.width * scale);
  outCanvas.height = Math.round(effectiveRoi.height * scale);
  const outCtx = outCanvas.getContext('2d', { willReadFrequently: true });
  if (!outCtx) throw new Error('无法初始化 OCR 裁剪画布');

  outCtx.imageSmoothingEnabled = true;
  outCtx.imageSmoothingQuality = 'high';
  outCtx.drawImage(
    baseCanvas,
    effectiveRoi.x,
    effectiveRoi.y,
    effectiveRoi.width,
    effectiveRoi.height,
    0,
    0,
    outCanvas.width,
    outCanvas.height
  );

  // Check average luminance — invert dark-mode screenshots to dark-on-light for Tesseract
  const imgData = outCtx.getImageData(0, 0, outCanvas.width, outCanvas.height);
  const data = imgData.data;
  let lumSum = 0;
  let sampleCount = 0;
  const step = 16;
  for (let i = 0; i < data.length; i += 4 * step) {
    lumSum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    sampleCount++;
  }
  const avgLum = sampleCount > 0 ? lumSum / sampleCount : 200;

  if (avgLum < 118) {
    for (let i = 0; i < data.length; i += 4) {
      data[i] = 255 - data[i];
      data[i + 1] = 255 - data[i + 1];
      data[i + 2] = 255 - data[i + 2];
    }
    outCtx.putImageData(imgData, 0, 0);
  }

  return {
    canvas: outCanvas,
    originX: effectiveRoi.x,
    originY: effectiveRoi.y,
    scale,
    effectiveRoi,
  };
}

interface TesseractBBox {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

interface TesseractLineLike {
  text?: string;
  confidence?: number;
  bbox?: TesseractBBox;
}

interface TesseractBlockLike {
  paragraphs?: Array<{
    lines?: TesseractLineLike[];
  }>;
}

/**
 * Runs 100% client-side local lightweight OCR via tesseract.js WASM (zero server, zero API).
 */
export async function runLocalRegionOcr(params: {
  imageDataUrl: string;
  rotation: 0 | 90 | 180 | 270;
  roi: CropRect | null;
  lang: OcrLang;
  onProgress: (statusText: string, progress: number) => void;
}): Promise<{ lines: OcrLine[]; fullText: string; effectiveRoi: CropRect }> {
  const { imageDataUrl, rotation, roi, lang, onProgress } = params;

  const { canvas, originX, originY, scale, effectiveRoi } = await prepareRoiCanvas(
    imageDataUrl,
    rotation,
    roi
  );

  const worker = await getOcrWorker(lang, onProgress);
  onProgress('正在本地识别选区文字...', 0.72);

  // Request structured blocks output (tesseract.js v6 enables text by default; blocks gives line bboxes)
  const result = await worker.recognize(canvas, {}, { text: true, blocks: true });

  const extractedLines: OcrLine[] = [];
  const rawBlocks = (result.data as unknown as { blocks?: TesseractBlockLike[] | null }).blocks;

  if (Array.isArray(rawBlocks)) {
    let idx = 0;
    for (const block of rawBlocks) {
      for (const para of block.paragraphs ?? []) {
        for (const line of para.lines ?? []) {
          const clean = (line.text ?? '').replace(/\r?\n/g, ' ').trim();
          if (!clean || !line.bbox) continue;
          const x = originX + line.bbox.x0 / scale;
          const y = originY + line.bbox.y0 / scale;
          const width = Math.max(8, (line.bbox.x1 - line.bbox.x0) / scale);
          const height = Math.max(10, (line.bbox.y1 - line.bbox.y0) / scale);
          extractedLines.push({
            id: `ocr-line-${idx++}`,
            text: clean,
            x,
            y,
            width,
            height,
            confidence: line.confidence ?? 0,
          });
        }
      }
    }
  }

  // Fallback if blocks were empty but raw text was extracted
  const fallbackText = (result.data.text ?? '').trim();
  if (extractedLines.length === 0 && fallbackText) {
    const splitLines = fallbackText
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
    const lineH = Math.max(18, effectiveRoi.height / Math.max(splitLines.length, 1));
    splitLines.forEach((text, i) => {
      extractedLines.push({
        id: `ocr-fallback-${i}`,
        text,
        x: effectiveRoi.x + 8,
        y: effectiveRoi.y + i * lineH,
        width: Math.max(40, effectiveRoi.width - 16),
        height: Math.min(lineH * 0.85, 36),
        confidence: 70,
      });
    });
  }

  const fullText =
    extractedLines.length > 0
      ? extractedLines.map((l) => l.text).join('\n')
      : fallbackText;

  onProgress('识别完成', 1);
  return { lines: extractedLines, fullText, effectiveRoi };
}
