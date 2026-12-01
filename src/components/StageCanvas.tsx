import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  FolderOpen,
  Grid,
  Loader2,
  ScanText,
  X,
} from 'lucide-react';
import type {
  AnnotationItem,
  AnnotationTool,
  AppView,
  CropRect,
  GalleryItem,
  Point,
} from '../types';
import {
  drawRotatedSourceImage,
  getEffectiveDimensions,
  hitTestAnnotation,
  renderAnnotationsOnCanvas,
  translateAnnotation,
} from '../utils/canvasRenderer';

interface StageCanvasProps {
  item: GalleryItem | null;
  view: AppView;
  zoom: number;
  pan: Point;
  onChangeZoom: (z: number) => void;
  onChangePan: (p: Point) => void;
  regionOcrActive: boolean;
  ocrOverlayVisible: boolean;
  ocrSelectMode: boolean;
  tool: AnnotationTool;
  color: string;
  strokeWidth: number;
  stepCounter: number;
  selectedAnnotationId: string | null;
  canPrev: boolean;
  canNext: boolean;
  onPrev: () => void;
  onNext: () => void;
  onSelectAnnotation: (id: string | null) => void;
  onCommitAnnotations: (next: AnnotationItem[], incrementStep?: boolean) => void;
  onRunRegionOcr: (roi: CropRect) => void;
  onClearOcr: () => void;
  onNotify: (text: string, tone?: 'info' | 'success' | 'error') => void;
  onImportFiles: (files: FileList) => void;
}

export function StageCanvas({
  item,
  view,
  zoom,
  pan,
  onChangeZoom,
  onChangePan,
  regionOcrActive,
  ocrOverlayVisible,
  ocrSelectMode,
  tool,
  color,
  strokeWidth,
  stepCounter,
  selectedAnnotationId,
  canPrev,
  canNext,
  onPrev,
  onNext,
  onSelectAnnotation,
  onCommitAnnotations,
  onRunRegionOcr,
  onClearOcr,
  onNotify,
  onImportFiles,
}: StageCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const displayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const baseCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileDropInputRef = useRef<HTMLInputElement | null>(null);

  const [imageReadyTick, setImageReadyTick] = useState(0);
  const [checkerboard, setCheckerboard] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);

  // Live drawing / interaction draft state
  const [draftAnnotation, setDraftAnnotation] = useState<AnnotationItem | null>(null);
  const [movingPreview, setMovingPreview] = useState<AnnotationItem | null>(null);
  const [roiDraft, setRoiDraft] = useState<CropRect | null>(null);
  const [textEditor, setTextEditor] = useState<{
    x: number;
    y: number;
    value: string;
  } | null>(null);
  const [floatingCopy, setFloatingCopy] = useState<{
    text: string;
    x: number;
    y: number;
  } | null>(null);
  const [ocrPanelOpen, setOcrPanelOpen] = useState(true);
  const [copiedAll, setCopiedAll] = useState(false);

  const pointerStateRef = useRef<{
    mode: 'none' | 'pan' | 'roi' | 'draw' | 'move-ann';
    startClientX: number;
    startClientY: number;
    startPan: Point;
    startImgPt: Point;
    lastImgPt: Point;
    movingItem: AnnotationItem | null;
    moved: boolean;
  }>({
    mode: 'none',
    startClientX: 0,
    startClientY: 0,
    startPan: { x: 0, y: 0 },
    startImgPt: { x: 0, y: 0 },
    lastImgPt: { x: 0, y: 0 },
    movingItem: null,
    moved: false,
  });

  const dims = item ? getEffectiveDimensions(item) : { width: 0, height: 0 };

  // Build offscreen rotated base canvas whenever active image or rotation changes
  useEffect(() => {
    if (!item) {
      baseCanvasRef.current = null;
      return;
    }
    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (cancelled) return;
      const rotW =
        item.rotation === 90 || item.rotation === 270 ? img.naturalHeight : img.naturalWidth;
      const rotH =
        item.rotation === 90 || item.rotation === 270 ? img.naturalWidth : img.naturalHeight;
      const offscreen = document.createElement('canvas');
      offscreen.width = rotW;
      offscreen.height = rotH;
      const ctx = offscreen.getContext('2d');
      if (ctx) {
        drawRotatedSourceImage(ctx, img, item.rotation);
        baseCanvasRef.current = offscreen;
        setImageReadyTick((t) => t + 1);
      }
    };
    img.src = item.dataUrl;
    return () => {
      cancelled = true;
    };
  }, [item?.id, item?.dataUrl, item?.rotation]);

  // Render composite canvas (base image + committed annotations + active draft)
  useEffect(() => {
    const canvas = displayCanvasRef.current;
    const base = baseCanvasRef.current;
    if (!canvas || !base || !item) return;

    canvas.width = base.width;
    canvas.height = base.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(base, 0, 0);

    const baseList = movingPreview
      ? item.annotations.map((a) => (a.id === movingPreview.id ? movingPreview : a))
      : item.annotations;
    const list = draftAnnotation ? [...baseList, draftAnnotation] : baseList;
    renderAnnotationsOnCanvas(
      ctx,
      base,
      list,
      view === 'annotate' && !ocrSelectMode ? selectedAnnotationId : null
    );
  }, [
    item,
    item?.annotations,
    draftAnnotation,
    movingPreview,
    selectedAnnotationId,
    view,
    ocrSelectMode,
    imageReadyTick,
  ]);

  // Open OCR side preview card automatically when OCR finishes
  useEffect(() => {
    if (item?.ocr.status === 'ready' && item.ocr.fullText) {
      setOcrPanelOpen(true);
    }
  }, [item?.ocr.status, item?.ocr.fullText]);

  // Listen to native mouse text selection over the transparent OCR overlay
  useEffect(() => {
    const handleSelectionChange = () => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed) {
        setFloatingCopy(null);
        return;
      }
      const text = sel.toString().trim();
      if (!text) {
        setFloatingCopy(null);
        return;
      }
      const anchorNode = sel.anchorNode;
      const container = containerRef.current;
      if (!container || !anchorNode || !container.contains(anchorNode)) {
        return;
      }
      try {
        const range = sel.getRangeAt(0);
        const rect = range.getBoundingClientRect();
        const stageRect = container.getBoundingClientRect();
        if (rect.width > 0 || rect.height > 0) {
          setFloatingCopy({
            text,
            x: rect.left - stageRect.left + rect.width / 2,
            y: Math.max(64, rect.top - stageRect.top - 12),
          });
        }
      } catch {
        // ignore invalid range
      }
    };

    document.addEventListener('selectionchange', handleSelectionChange);
    return () => document.removeEventListener('selectionchange', handleSelectionChange);
  }, []);

  const clientToImagePoint = useCallback(
    (clientX: number, clientY: number): Point => {
      const canvas = displayCanvasRef.current;
      if (!canvas || !dims.width || !dims.height) return { x: 0, y: 0 };
      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return { x: 0, y: 0 };
      return {
        x: ((clientX - rect.left) / rect.width) * dims.width,
        y: ((clientY - rect.top) / rect.height) * dims.height,
      };
    },
    [dims.width, dims.height]
  );

  // Wheel zoom
  const handleWheel = (e: React.WheelEvent) => {
    if (!item) return;
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
    const nextZoom = Math.max(0.12, Math.min(5, zoom * factor));
    onChangeZoom(nextZoom);
  };

  const commitInlineText = () => {
    if (!textEditor || !item) {
      setTextEditor(null);
      return;
    }
    const trimmed = textEditor.value.trim();
    if (trimmed) {
      const nextItem: AnnotationItem = {
        id: `ann-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type: 'text',
        x: textEditor.x,
        y: textEditor.y,
        text: trimmed,
        fontSize: Math.max(16, strokeWidth * 5 + 10),
        color,
        strokeWidth,
      };
      onCommitAnnotations([...item.annotations, nextItem]);
      onSelectAnnotation(nextItem.id);
    }
    setTextEditor(null);
  };

  const handleStagePointerDown = (e: React.PointerEvent) => {
    if (!item || e.button !== 0) return;

    // If user clicks directly on selectable OCR text overlay, allow native text selection
    if ((e.target as HTMLElement).dataset.ocrText === 'true') {
      return;
    }

    if (textEditor) {
      commitInlineText();
      return;
    }

    const pt = clientToImagePoint(e.clientX, e.clientY);

    // Mode 1: In-viewer Region OCR drag
    if (view === 'viewer' && regionOcrActive) {
      const clampedX = Math.max(0, Math.min(dims.width, pt.x));
      const clampedY = Math.max(0, Math.min(dims.height, pt.y));
      pointerStateRef.current = {
        mode: 'roi',
        startClientX: e.clientX,
        startClientY: e.clientY,
        startPan: pan,
        startImgPt: { x: clampedX, y: clampedY },
        lastImgPt: { x: clampedX, y: clampedY },
        movingItem: null,
        moved: false,
      };
      setRoiDraft({ x: clampedX, y: clampedY, width: 0, height: 0 });
      return;
    }

    // Mode 2: Annotate drawing / selecting
    if (view === 'annotate' && !ocrSelectMode) {
      if (tool === 'select') {
        const hit = hitTestAnnotation(item.annotations, pt);
        onSelectAnnotation(hit ? hit.id : null);
        if (hit) {
          pointerStateRef.current = {
            mode: 'move-ann',
            startClientX: e.clientX,
            startClientY: e.clientY,
            startPan: pan,
            startImgPt: pt,
            lastImgPt: pt,
            movingItem: hit,
            moved: false,
          };
          return;
        }
        // Fallback to pan if clicking empty canvas in select mode
        pointerStateRef.current = {
          mode: 'pan',
          startClientX: e.clientX,
          startClientY: e.clientY,
          startPan: pan,
          startImgPt: pt,
          lastImgPt: pt,
          movingItem: null,
          moved: false,
        };
        return;
      }

      if (tool === 'text') {
        setTextEditor({ x: pt.x, y: pt.y, value: '' });
        return;
      }

      if (tool === 'step') {
        const stepItem: AnnotationItem = {
          id: `ann-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          type: 'step',
          x: pt.x,
          y: pt.y,
          number: stepCounter,
          radius: Math.max(15, strokeWidth * 2.5 + 10),
          color,
          strokeWidth,
        };
        onCommitAnnotations([...item.annotations, stepItem], true);
        onSelectAnnotation(stepItem.id);
        return;
      }

      // Drawable drag tools
      const id = `ann-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      let newDraft: AnnotationItem | null = null;
      if (tool === 'rect') {
        newDraft = { id, type: 'rect', x: pt.x, y: pt.y, width: 0, height: 0, color, strokeWidth };
      } else if (tool === 'ellipse') {
        newDraft = { id, type: 'ellipse', x: pt.x, y: pt.y, width: 0, height: 0, color, strokeWidth };
      } else if (tool === 'arrow') {
        newDraft = { id, type: 'arrow', x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y, color, strokeWidth };
      } else if (tool === 'pen') {
        newDraft = { id, type: 'pen', points: [pt], color, strokeWidth };
      } else if (tool === 'highlighter') {
        newDraft = { id, type: 'highlighter', points: [pt], color, strokeWidth };
      } else if (tool === 'mosaic') {
        newDraft = {
          id,
          type: 'mosaic',
          x: pt.x,
          y: pt.y,
          width: 0,
          height: 0,
          blockSize: Math.max(8, strokeWidth * 3),
          color,
          strokeWidth,
        };
      } else if (tool === 'blur') {
        newDraft = {
          id,
          type: 'blur',
          x: pt.x,
          y: pt.y,
          width: 0,
          height: 0,
          blurRadius: Math.max(6, strokeWidth * 2.5),
          color,
          strokeWidth,
        };
      } else if (tool === 'spotlight') {
        newDraft = {
          id,
          type: 'spotlight',
          x: pt.x,
          y: pt.y,
          width: 0,
          height: 0,
          color,
          strokeWidth,
        };
      }

      if (newDraft) {
        onSelectAnnotation(null);
        setDraftAnnotation(newDraft);
        pointerStateRef.current = {
          mode: 'draw',
          startClientX: e.clientX,
          startClientY: e.clientY,
          startPan: pan,
          startImgPt: pt,
          lastImgPt: pt,
          movingItem: null,
          moved: false,
        };
      }
      return;
    }

    // Mode 3: Default viewer drag pan
    pointerStateRef.current = {
      mode: 'pan',
      startClientX: e.clientX,
      startClientY: e.clientY,
      startPan: pan,
      startImgPt: pt,
      lastImgPt: pt,
      movingItem: null,
      moved: false,
    };
  };

  const handleStagePointerMove = (e: React.PointerEvent) => {
    const ps = pointerStateRef.current;
    if (ps.mode === 'none' || !item) return;

    if (ps.mode === 'pan') {
      onChangePan({
        x: ps.startPan.x + (e.clientX - ps.startClientX),
        y: ps.startPan.y + (e.clientY - ps.startClientY),
      });
      return;
    }

    const pt = clientToImagePoint(e.clientX, e.clientY);

    if (ps.mode === 'roi') {
      const cx = Math.max(0, Math.min(dims.width, pt.x));
      const cy = Math.max(0, Math.min(dims.height, pt.y));
      setRoiDraft({
        x: Math.min(ps.startImgPt.x, cx),
        y: Math.min(ps.startImgPt.y, cy),
        width: Math.abs(cx - ps.startImgPt.x),
        height: Math.abs(cy - ps.startImgPt.y),
      });
      return;
    }

    if (ps.mode === 'move-ann' && ps.movingItem) {
      const dx = pt.x - ps.lastImgPt.x;
      const dy = pt.y - ps.lastImgPt.y;
      if (Math.abs(dx) > 0.2 || Math.abs(dy) > 0.2) {
        ps.lastImgPt = pt;
        const moved = translateAnnotation(ps.movingItem, dx, dy);
        ps.movingItem = moved;
        ps.moved = true;
        setMovingPreview(moved);
      }
      return;
    }

    if (ps.mode === 'draw' && draftAnnotation) {
      const start = ps.startImgPt;
      if (
        draftAnnotation.type === 'rect' ||
        draftAnnotation.type === 'ellipse' ||
        draftAnnotation.type === 'mosaic' ||
        draftAnnotation.type === 'blur' ||
        draftAnnotation.type === 'spotlight'
      ) {
        setDraftAnnotation({
          ...draftAnnotation,
          width: pt.x - start.x,
          height: pt.y - start.y,
        });
      } else if (draftAnnotation.type === 'arrow') {
        setDraftAnnotation({
          ...draftAnnotation,
          x2: pt.x,
          y2: pt.y,
        });
      } else if (draftAnnotation.type === 'pen' || draftAnnotation.type === 'highlighter') {
        setDraftAnnotation({
          ...draftAnnotation,
          points: [...draftAnnotation.points, pt],
        });
      }
    }
  };

  const handleStagePointerUp = () => {
    const ps = pointerStateRef.current;
    if (ps.mode === 'roi' && roiDraft) {
      const finalRoi = roiDraft;
      setRoiDraft(null);
      pointerStateRef.current.mode = 'none';
      if (finalRoi.width >= 16 && finalRoi.height >= 16) {
        onRunRegionOcr(finalRoi);
      }
      return;
    }

    if (ps.mode === 'move-ann' && ps.movingItem && ps.moved && item) {
      const finalMoved = ps.movingItem;
      const updated = item.annotations.map((a) => (a.id === finalMoved.id ? finalMoved : a));
      onCommitAnnotations(updated);
      setMovingPreview(null);
    } else if (movingPreview) {
      setMovingPreview(null);
    }

    if (ps.mode === 'draw' && draftAnnotation && item) {
      let valid = true;
      if (
        draftAnnotation.type === 'rect' ||
        draftAnnotation.type === 'ellipse' ||
        draftAnnotation.type === 'mosaic' ||
        draftAnnotation.type === 'blur' ||
        draftAnnotation.type === 'spotlight'
      ) {
        valid = Math.abs(draftAnnotation.width) > 4 || Math.abs(draftAnnotation.height) > 4;
      } else if (draftAnnotation.type === 'arrow') {
        valid =
          Math.hypot(
            draftAnnotation.x2 - draftAnnotation.x1,
            draftAnnotation.y2 - draftAnnotation.y1
          ) > 6;
      }
      if (valid) {
        onCommitAnnotations([...item.annotations, draftAnnotation]);
        onSelectAnnotation(draftAnnotation.id);
      }
      setDraftAnnotation(null);
    }

    pointerStateRef.current.mode = 'none';
    pointerStateRef.current.movingItem = null;
    pointerStateRef.current.moved = false;
  };

  const handleCopyText = async (text: string, isAll = false) => {
    try {
      await navigator.clipboard.writeText(text);
      if (isAll) {
        setCopiedAll(true);
        setTimeout(() => setCopiedAll(false), 1500);
      }
      onNotify(isAll ? '已复制全部识别文字' : '已复制选中文字', 'success');
      if (!isAll) {
        setFloatingCopy(null);
      }
    } catch {
      onNotify('复制失败，请按 Ctrl+C 复制', 'error');
    }
  };

  // Drag-and-drop local image files onto stage
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onImportFiles(e.dataTransfer.files);
    }
  };

  const showOcrOverlay =
    Boolean(item) &&
    item!.ocr.status === 'ready' &&
    item!.ocr.lines.length > 0 &&
    ((view === 'viewer' && ocrOverlayVisible && !regionOcrActive) ||
      (view === 'annotate' && ocrSelectMode));

  const stageCursor =
    view === 'viewer' && regionOcrActive
      ? 'cursor-crosshair'
      : view === 'annotate' && !ocrSelectMode
        ? tool === 'select'
          ? 'cursor-default'
          : tool === 'text'
            ? 'cursor-text'
            : 'cursor-crosshair'
        : showOcrOverlay
          ? 'cursor-default'
          : 'cursor-grab active:cursor-grabbing';

  if (!item) {
    return (
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragOver(true);
        }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={handleDrop}
        className={`relative flex flex-1 flex-col items-center justify-center bg-[#131314] p-8 transition-colors ${
          isDragOver ? 'bg-[#1A202C]' : ''
        }`}
      >
        <div className="max-w-md text-center">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#E3E3E3]">
            打开本地图片或直接截图
          </h1>
          <p className="mt-2.5 text-sm leading-relaxed text-[#8E918F]">
            拖拽图片到此处、按 Ctrl+V 粘贴剪贴板图片，或点击右上角「截图」捕获屏幕区域。
          </p>
          <button
            type="button"
            onClick={() => fileDropInputRef.current?.click()}
            className="mt-6 inline-flex items-center gap-2 rounded-full bg-[#A8C7FA] px-5 py-2.5 text-sm font-medium text-[#062E6F] transition-colors hover:bg-[#C2D9FF]"
          >
            <FolderOpen className="h-4 w-4" />
            <span>选择本地图片</span>
          </button>
          <input
            ref={fileDropInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                onImportFiles(e.target.files);
                e.target.value = '';
              }
            }}
          />
        </div>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      onWheel={handleWheel}
      onPointerDown={handleStagePointerDown}
      onPointerMove={handleStagePointerMove}
      onPointerUp={handleStagePointerUp}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragOver(true);
      }}
      onDragLeave={() => setIsDragOver(false)}
      onDrop={handleDrop}
      className={`relative flex flex-1 items-center justify-center overflow-hidden bg-[#131314] ${stageCursor}`}
    >
      {/* Top-left quiet unboxed metadata in viewer mode */}
      {view === 'viewer' && (
        <div className="pointer-events-auto absolute top-4 left-5 z-20 flex items-center gap-2 text-xs text-[#8E918F]">
          <span className="max-w-[240px] truncate font-medium text-[#E3E3E3]">{item.name}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">
            {dims.width}×{dims.height}
          </span>
          {item.rotation !== 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{item.rotation}°</span>
            </>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setCheckerboard((c) => !c);
            }}
            title="切换透明棋盘格底纹"
            aria-label="切换透明棋盘格底纹"
            className={`ml-1 flex h-6 w-6 items-center justify-center rounded-full transition-colors ${
              checkerboard
                ? 'bg-[#A8C7FA]/20 text-[#A8C7FA]'
                : 'text-[#8E918F] hover:bg-[#282A2C] hover:text-[#E3E3E3]'
            }`}
          >
            <Grid className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Region OCR active hint banner */}
      {view === 'viewer' && regionOcrActive && (
        <div className="pointer-events-none absolute top-4 left-1/2 z-30 -translate-x-1/2 rounded-full border border-[#A8C7FA]/35 bg-[#1E1F20]/95 px-4 py-1.5 text-xs font-medium text-[#A8C7FA] shadow-xl">
          在图片上按住左键框选文字区域，松手即开始纯本地识别 · Esc 取消
        </div>
      )}

      {/* Local OCR progress banner */}
      {(item.ocr.status === 'loading' || item.ocr.status === 'recognizing') && (
        <div className="pointer-events-none absolute top-4 left-1/2 z-30 flex -translate-x-1/2 items-center gap-3 rounded-full border border-white/[0.12] bg-[#1E1F20]/96 px-4 py-2 text-xs text-[#E3E3E3] shadow-2xl">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-[#A8C7FA]" />
          <span>{item.ocr.statusText || '正在本地识别...'}</span>
          <span className="font-mono tabular-nums text-[#A8C7FA]">
            {Math.round(item.ocr.progress * 100)}%
          </span>
        </div>
      )}

      {/* Local OCR error toast banner */}
      {item.ocr.status === 'error' && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="absolute top-4 left-1/2 z-30 flex -translate-x-1/2 items-center gap-3 rounded-full border border-[#F28B82]/30 bg-[#1E1F20]/96 px-4 py-2 text-xs text-[#F28B82] shadow-2xl"
        >
          <span>{item.ocr.error || '本地 OCR 识别失败'}</span>
          <button
            type="button"
            onClick={onClearOcr}
            className="text-[#C4C7C5] hover:text-[#E3E3E3]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Prev / Next quick navigation arrows in viewer mode */}
      {view === 'viewer' && canPrev && (
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={onPrev}
          title="上一张 (←)"
          aria-label="上一张图片"
          className="absolute left-4 top-1/2 z-20 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-white/[0.08] bg-[#1E1F20]/85 text-[#C4C7C5] backdrop-blur-sm transition-colors hover:bg-[#282A2C] hover:text-[#E3E3E3]"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
      )}
      {view === 'viewer' && canNext && (
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={onNext}
          title="下一张 (→)"
          aria-label="下一张图片"
          className="absolute right-4 top-1/2 z-20 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-white/[0.08] bg-[#1E1F20]/85 text-[#C4C7C5] backdrop-blur-sm transition-colors hover:bg-[#282A2C] hover:text-[#E3E3E3]"
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      )}

      {/* Transformed Image + Annotation Canvas + Transparent Selectable OCR Layer */}
      <div
        style={{
          width: dims.width * zoom,
          height: dims.height * zoom,
          transform: `translate3d(${pan.x}px, ${pan.y}px, 0)`,
        }}
        className={`relative shrink-0 rounded-lg shadow-[0_24px_64px_rgba(0,0,0,0.62)] ring-1 ring-white/[0.08] ${
          checkerboard ? 'canvas-checkerboard' : 'bg-[#18191B]'
        }`}
      >
        <canvas
          ref={displayCanvasRef}
          className="block h-full w-full rounded-lg"
        />

        {/* In-viewer Region OCR drag selection rectangle */}
        {roiDraft && (
          <div
            style={{
              left: roiDraft.x * zoom,
              top: roiDraft.y * zoom,
              width: roiDraft.width * zoom,
              height: roiDraft.height * zoom,
            }}
            className="pointer-events-none absolute border-[1.5px] border-dashed border-[#A8C7FA] bg-[#A8C7FA]/14"
          >
            <div className="absolute -top-6 left-0 whitespace-nowrap rounded-md bg-[#1E1F20] px-2 py-0.5 font-mono text-[10px] tabular-nums text-[#A8C7FA] ring-1 ring-white/15">
              {Math.round(roiDraft.width)} × {Math.round(roiDraft.height)}
            </div>
          </div>
        )}

        {/* Active OCR recognized ROI subtle boundary */}
        {showOcrOverlay && item.ocr.roi && (
          <div
            style={{
              left: item.ocr.roi.x * zoom,
              top: item.ocr.roi.y * zoom,
              width: item.ocr.roi.width * zoom,
              height: item.ocr.roi.height * zoom,
            }}
            className="pointer-events-none absolute rounded-sm border border-[#A8C7FA]/45"
          />
        )}

        {/* Transparent mouse-selectable OCR text overlay mapped 1:1 to image coordinates */}
        {showOcrOverlay && (
          <div className="absolute inset-0 overflow-hidden rounded-lg">
            {item.ocr.lines.map((line) => {
              const fontSize = Math.max(10, line.height * zoom * 0.84);
              return (
                <div
                  key={line.id}
                  data-ocr-text="true"
                  title="鼠标可直接拖选并 Ctrl+C 复制"
                  style={{
                    left: line.x * zoom,
                    top: line.y * zoom,
                    minWidth: line.width * zoom,
                    height: Math.max(14, line.height * zoom),
                    fontSize: `${fontSize}px`,
                  }}
                  className="ocr-selectable-span absolute flex items-center rounded-[3px] bg-[#A8C7FA]/[0.07]"
                >
                  {line.text}
                </div>
              );
            })}
          </div>
        )}

        {/* Inline text annotation input */}
        {textEditor && (
          <div
            onPointerDown={(e) => e.stopPropagation()}
            style={{
              left: textEditor.x * zoom,
              top: textEditor.y * zoom,
            }}
            className="absolute z-30"
          >
            <input
              autoFocus
              type="text"
              value={textEditor.value}
              placeholder="输入标注文字，回车确认"
              onChange={(e) => setTextEditor({ ...textEditor, value: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  commitInlineText();
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  setTextEditor(null);
                }
              }}
              onBlur={commitInlineText}
              style={{
                color,
                fontSize: `${Math.max(14, (strokeWidth * 5 + 10) * zoom)}px`,
              }}
              className="min-w-[180px] rounded-lg border border-[#A8C7FA] bg-[#131314]/88 px-2.5 py-1 font-display font-semibold outline-none backdrop-blur-sm placeholder:text-xs placeholder:font-normal placeholder:text-[#8E918F]"
            />
          </div>
        )}
      </div>

      {/* Floating Copy-Selection Pill when user highlights text directly on image */}
      {floatingCopy && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          style={{ left: floatingCopy.x, top: floatingCopy.y }}
          className="absolute z-40 -translate-x-1/2 -translate-y-full"
        >
          <button
            type="button"
            onClick={() => handleCopyText(floatingCopy.text, false)}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-[#A8C7FA] px-3.5 py-1.5 text-xs font-medium text-[#062E6F] shadow-xl transition-transform hover:scale-[1.03]"
          >
            <Copy className="h-3.5 w-3.5" />
            <span>复制所选</span>
          </button>
        </div>
      )}

      {/* Compact Floating OCR Plain-Text Drawer (bottom-right) for instant full copy or line click */}
      {item.ocr.status === 'ready' && item.ocr.fullText && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="absolute right-5 bottom-20 z-30 w-80 max-w-[calc(100vw-2rem)]"
        >
          {ocrPanelOpen ? (
            <div className="rounded-3xl border border-white/[0.1] bg-[#1E1F20]/96 p-4 shadow-2xl backdrop-blur-md">
              <div className="flex items-center justify-between gap-2 pb-2.5">
                <div className="flex items-center gap-1.5 text-xs font-medium text-[#E3E3E3]">
                  <ScanText className="h-3.5 w-3.5 text-[#A8C7FA]" />
                  <span>本地区域 OCR</span>
                  <span aria-hidden="true" className="text-white/20">·</span>
                  <span className="font-mono text-[11px] tabular-nums text-[#8E918F]">
                    {item.ocr.lines.length} 行
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleCopyText(item.ocr.fullText, true)}
                    className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-[#A8C7FA]/16 px-2.5 py-1 text-[11px] font-medium text-[#A8C7FA] transition-colors hover:bg-[#A8C7FA]/26"
                  >
                    {copiedAll ? (
                      <Check className="h-3 w-3" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                    <span>{copiedAll ? '已复制' : '复制全部'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setOcrPanelOpen(false)}
                    aria-label="收起识别结果"
                    className="flex h-6 w-6 items-center justify-center rounded-full text-[#8E918F] hover:bg-[#282A2C] hover:text-[#E3E3E3]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <p className="mb-2 text-[11px] text-[#8E918F]">
                可直接在图片上用鼠标拖选复制，或在下方选中文本：
              </p>
              <div className="max-h-40 select-text overflow-y-auto rounded-2xl bg-[#131314] p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap text-[#E3E3E3]">
                {item.ocr.fullText}
              </div>
            </div>
          ) : (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setOcrPanelOpen(true)}
                className="inline-flex items-center gap-2 rounded-full border border-white/[0.1] bg-[#1E1F20]/95 px-3.5 py-2 text-xs font-medium text-[#E3E3E3] shadow-xl hover:bg-[#282A2C]"
              >
                <ScanText className="h-3.5 w-3.5 text-[#A8C7FA]" />
                <span>查看 OCR 纯文本</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Drag-over highlight scrim */}
      {isDragOver && (
        <div className="pointer-events-none absolute inset-4 z-40 flex items-center justify-center rounded-3xl border-2 border-dashed border-[#A8C7FA] bg-[#131314]/85 backdrop-blur-sm">
          <div className="font-display text-lg font-semibold text-[#A8C7FA]">
            松开鼠标即可打开本地图片
          </div>
        </div>
      )}
    </div>
  );
}
