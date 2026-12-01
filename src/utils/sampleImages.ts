import type { GalleryItem, OcrState } from '../types';

export const SAMPLE_PHOTO_URL =
  '/src/assets/images/sample_architecture_photo_1796107028454.jpg';

export function createIdleOcr(lang: 'chi_sim+eng' | 'eng' = 'eng'): OcrState {
  return {
    status: 'idle',
    progress: 0,
    statusText: '',
    lang,
    roi: null,
    fullText: '',
    lines: [],
  };
}

/**
 * Generates a crisp high-DPI Rust/NSH code screenshot sample so users can immediately
 * test region OCR, mouse text selection, and annotations with razor-sharp legibility.
 */
function renderCodeSampleDataUrl(): { dataUrl: string; width: number; height: number } {
  const width = 1280;
  const height = 780;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return { dataUrl: '', width, height };

  // Clean light-neutral card background for super-fast & accurate local OCR
  ctx.fillStyle = '#F8F9FA';
  ctx.fillRect(0, 0, width, height);

  // Subtle top bar
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, 68);
  ctx.fillStyle = '#E0E3E7';
  ctx.fillRect(0, 68, width, 1);

  // Window title
  ctx.fillStyle = '#1F2328';
  ctx.font = '600 22px "Plus Jakarta Sans", -apple-system, sans-serif';
  ctx.fillText('nshsnap  —  ext/capture_ocr/src/lib.rs', 48, 43);

  ctx.fillStyle = '#5F6368';
  ctx.font = '500 18px "JetBrains Mono", monospace';
  ctx.fillText('Rust 2024 · ocrs local OCR · zero daemon', 810, 43);

  // Main code surface
  ctx.fillStyle = '#FFFFFF';
  roundRect(ctx, 48, 100, 1184, 470, 18);
  ctx.fill();
  ctx.strokeStyle = '#DADCE0';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const codeLines = [
    'use ocrs::{ImageSource, OcrEngine, OcrEngineParams};',
    'use xcap::Monitor;',
    '',
    'pub fn capture_region_and_ocr(x: u32, y: u32, w: u32, h: u32) -> Result<String, Error> {',
    '    let monitor = Monitor::from_point(x as i32, y as i32)?;',
    '    let frame = monitor.capture_image()?;',
    '    let cropped = image::imageops::crop_imm(&frame, x, y, w, h).to_image();',
    '',
    '    let engine = OcrEngine::new(OcrEngineParams::default())?;',
    '    let source = ImageSource::from_bytes(cropped.as_raw(), cropped.dimensions())?;',
    '    let input = engine.prepare_input(source)?;',
    '    let text = engine.get_text(&input)?;',
    '    Ok(text)',
    '}',
  ];

  ctx.font = '500 21px "JetBrains Mono", Menlo, monospace';
  codeLines.forEach((line, i) => {
    const yPos = 152 + i * 30;
    ctx.fillStyle = '#9AA0A6';
    ctx.fillText(String(i + 1).padStart(2, ' '), 72, yPos);
    ctx.fillStyle = line.startsWith('use ')
      ? '#1A73E8'
      : line.startsWith('pub fn')
        ? '#0B57D0'
        : '#202124';
    ctx.fillText(line, 126, yPos);
  });

  // Lower info cards for Chinese + English OCR testing
  ctx.fillStyle = '#FFFFFF';
  roundRect(ctx, 48, 598, 576, 136, 16);
  ctx.fill();
  ctx.strokeStyle = '#DADCE0';
  ctx.stroke();

  ctx.fillStyle = '#1F2328';
  ctx.font = '600 22px "Plus Jakarta Sans", "PingFang SC", sans-serif';
  ctx.fillText('On-Demand CLI Usage', 76, 642);
  ctx.fillStyle = '#3C4043';
  ctx.font = '500 19px "JetBrains Mono", monospace';
  ctx.fillText('$ nshsnap ./photos/design.png', 76, 682);
  ctx.fillText('$ nshsnap capture --format png', 76, 712);

  ctx.fillStyle = '#FFFFFF';
  roundRect(ctx, 656, 598, 576, 136, 16);
  ctx.fill();
  ctx.strokeStyle = '#DADCE0';
  ctx.stroke();

  ctx.fillStyle = '#1F2328';
  ctx.font = '600 22px "Plus Jakarta Sans", "PingFang SC", sans-serif';
  ctx.fillText('Local Region OCR Notes', 684, 642);
  ctx.fillStyle = '#3C4043';
  ctx.font = '400 19px "DM Sans", "PingFang SC", sans-serif';
  ctx.fillText('Drag any region on this image to run local OCR.', 684, 680);
  ctx.fillText('Select text directly with your mouse and copy.', 684, 712);

  return { dataUrl: canvas.toDataURL('image/png'), width, height };
}

/**
 * Generates a clean bilingual release notes card for testing Chinese+English OCR & annotations.
 */
function renderBilingualDocDataUrl(): { dataUrl: string; width: number; height: number } {
  const width = 1200;
  const height = 760;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return { dataUrl: '', width, height };

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = '#1A73E8';
  ctx.font = '600 18px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('NSHSNAP DESIGN SPEC  ·  LOCAL VIEWER + CAPTURE', 72, 76);

  ctx.fillStyle = '#202124';
  ctx.font = '700 40px "Plus Jakarta Sans", "PingFang SC", sans-serif';
  ctx.fillText('本地高速看图与区域轻量 OCR 规范', 72, 134);

  ctx.fillStyle = '#5F6368';
  ctx.font = '400 22px "DM Sans", "PingFang SC", sans-serif';
  ctx.fillText('无常驻后台进程 · 纯本地离线推理 · 框选即识别可复制', 72, 178);

  ctx.fillStyle = '#E8EAED';
  ctx.fillRect(72, 210, 1056, 1.5);

  const items = [
    {
      title: '01. Instant Image Viewing',
      desc: 'Open local PNG, JPEG, or WebP files immediately with wheel zoom and 1:1 inspection.',
    },
    {
      title: '02. Region-Only Local OCR',
      desc: 'Select any text block while viewing or right after capture. Runs locally without API keys.',
    },
    {
      title: '03. Auto-Popup Annotation Bar',
      desc: 'Add arrows, numbered steps, mosaic redaction, Gaussian blur, highlighter, or spotlight.',
    },
    {
      title: '04. Quick Export & Clipboard',
      desc: 'Copy annotated PNG directly to system clipboard or export lossless image files in one click.',
    },
  ];

  items.forEach((item, index) => {
    const y = 266 + index * 110;
    ctx.fillStyle = '#202124';
    ctx.font = '600 24px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(item.title, 72, y);
    ctx.fillStyle = '#3C4043';
    ctx.font = '400 21px "DM Sans", sans-serif';
    ctx.fillText(item.desc, 72, y + 36);
  });

  ctx.fillStyle = '#F1F3F4';
  roundRect(ctx, 72, 668, 1056, 56, 12);
  ctx.fill();
  ctx.fillStyle = '#3C4043';
  ctx.font = '500 18px "JetBrains Mono", monospace';
  ctx.fillText('TIP: Click "框选 OCR" below and drag over any paragraph to test direct mouse copy.', 96, 703);

  return { dataUrl: canvas.toDataURL('image/png'), width, height };
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createInitialSamples(): GalleryItem[] {
  const codeSample = renderCodeSampleDataUrl();
  const docSample = renderBilingualDocDataUrl();
  const now = Date.now();

  return [
    {
      id: 'sample-code',
      name: 'capture_ocr_rs.png',
      source: 'sample',
      dataUrl: codeSample.dataUrl,
      width: codeSample.width,
      height: codeSample.height,
      rotation: 0,
      createdAt: now - 120_000,
      annotations: [],
      ocr: createIdleOcr('eng'),
    },
    {
      id: 'sample-spec',
      name: 'nshsnap_spec.png',
      source: 'sample',
      dataUrl: docSample.dataUrl,
      width: docSample.width,
      height: docSample.height,
      rotation: 0,
      createdAt: now - 240_000,
      annotations: [],
      ocr: createIdleOcr('chi_sim+eng'),
    },
    {
      id: 'sample-photo',
      name: 'pavilion_dusk.jpg',
      source: 'sample',
      dataUrl: SAMPLE_PHOTO_URL,
      width: 1408,
      height: 768,
      rotation: 0,
      createdAt: now - 360_000,
      annotations: [],
      ocr: createIdleOcr('eng'),
    },
  ];
}
