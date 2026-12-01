import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Monitor, X } from 'lucide-react';
import type { CropRect } from '../types';

interface CaptureOverlayProps {
  sourceDataUrl: string;
  sourceWidth: number;
  sourceHeight: number;
  sourceLabel: string;
  onConfirm: (croppedDataUrl: string, width: number, height: number) => void;
  onCancel: () => void;
  onSwitchToScreen?: () => void;
}

type DragMode =
  | 'none'
  | 'create'
  | 'move'
  | 'nw'
  | 'n'
  | 'ne'
  | 'e'
  | 'se'
  | 's'
  | 'sw'
  | 'w';

export function CaptureOverlay({
  sourceDataUrl,
  sourceWidth,
  sourceHeight,
  sourceLabel,
  onConfirm,
  onCancel,
  onSwitchToScreen,
}: CaptureOverlayProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const loupeCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [displayBox, setDisplayBox] = useState({ left: 0, top: 0, width: 0, height: 0 });
  const [selection, setSelection] = useState<CropRect | null>(null);
  const [cursor, setCursor] = useState<{ x: number; y: number } | null>(null);
  const [dragMode, setDragMode] = useState<DragMode>('none');

  const dragOriginRef = useRef<{
    pointerX: number;
    pointerY: number;
    startRect: CropRect;
  } | null>(null);

  const computeDisplayBox = useCallback(() => {
    const stage = stageRef.current;
    if (!stage || !sourceWidth || !sourceHeight) return;
    const padX = 48;
    const padY = 88;
    const availW = Math.max(200, stage.clientWidth - padX * 2);
    const availH = Math.max(200, stage.clientHeight - padY * 2);
    const scale = Math.min(availW / sourceWidth, availH / sourceHeight, 1);
    const w = Math.round(sourceWidth * scale);
    const h = Math.round(sourceHeight * scale);
    const left = Math.round((stage.clientWidth - w) / 2);
    const top = Math.round((stage.clientHeight - h) / 2);
    setDisplayBox({ left, top, width: w, height: h });
  }, [sourceWidth, sourceHeight]);

  useEffect(() => {
    computeDisplayBox();
    window.addEventListener('resize', computeDisplayBox);
    return () => window.removeEventListener('resize', computeDisplayBox);
  }, [computeDisplayBox]);

  const toImageCoords = useCallback(
    (clientX: number, clientY: number) => {
      const stage = stageRef.current;
      if (!stage || displayBox.width <= 0 || displayBox.height <= 0) {
        return { x: 0, y: 0 };
      }
      const rect = stage.getBoundingClientRect();
      const localX = clientX - rect.left - displayBox.left;
      const localY = clientY - rect.top - displayBox.top;
      const scaleX = sourceWidth / displayBox.width;
      const scaleY = sourceHeight / displayBox.height;
      return {
        x: Math.max(0, Math.min(sourceWidth, Math.round(localX * scaleX))),
        y: Math.max(0, Math.min(sourceHeight, Math.round(localY * scaleY))),
      };
    },
    [displayBox, sourceWidth, sourceHeight]
  );

  // Render live 4x pixel magnifier loupe
  useEffect(() => {
    const canvas = loupeCanvasRef.current;
    const img = imgRef.current;
    if (!canvas || !img || !cursor || !img.complete) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = 108;
    const zoom = 4;
    const sampleSize = size / zoom;
    ctx.clearRect(0, 0, size, size);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(
      img,
      cursor.x - sampleSize / 2,
      cursor.y - sampleSize / 2,
      sampleSize,
      sampleSize,
      0,
      0,
      size,
      size
    );
    // Crosshair inside loupe
    ctx.strokeStyle = 'rgba(168, 199, 250, 0.9)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(size / 2, 0);
    ctx.lineTo(size / 2, size);
    ctx.moveTo(0, size / 2);
    ctx.lineTo(size, size / 2);
    ctx.stroke();
  }, [cursor]);

  const confirmCrop = useCallback(() => {
    const img = imgRef.current;
    if (!img || !selection || selection.width < 8 || selection.height < 8) return;
    const canvas = document.createElement('canvas');
    canvas.width = selection.width;
    canvas.height = selection.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(
      img,
      selection.x,
      selection.y,
      selection.width,
      selection.height,
      0,
      0,
      selection.width,
      selection.height
    );
    onConfirm(canvas.toDataURL('image/png'), selection.width, selection.height);
  }, [selection, onConfirm]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCancel();
      } else if (e.key === 'Enter' && selection && selection.width >= 8 && selection.height >= 8) {
        e.preventDefault();
        confirmCrop();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onCancel, confirmCrop, selection]);

  const handlePointerDown = (e: React.PointerEvent, mode: DragMode = 'create') => {
    e.stopPropagation();
    const pt = toImageCoords(e.clientX, e.clientY);
    setCursor(pt);

    if (mode === 'create') {
      const startRect: CropRect = { x: pt.x, y: pt.y, width: 0, height: 0 };
      setSelection(startRect);
      dragOriginRef.current = { pointerX: pt.x, pointerY: pt.y, startRect };
      setDragMode('create');
    } else if (selection) {
      dragOriginRef.current = { pointerX: pt.x, pointerY: pt.y, startRect: { ...selection } };
      setDragMode(mode);
    }
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    const pt = toImageCoords(e.clientX, e.clientY);
    setCursor(pt);
    if (dragMode === 'none' || !dragOriginRef.current) return;

    const { pointerX, pointerY, startRect } = dragOriginRef.current;
    const dx = pt.x - pointerX;
    const dy = pt.y - pointerY;

    if (dragMode === 'create') {
      const x = Math.min(pointerX, pt.x);
      const y = Math.min(pointerY, pt.y);
      setSelection({
        x,
        y,
        width: Math.abs(pt.x - pointerX),
        height: Math.abs(pt.y - pointerY),
      });
      return;
    }

    if (dragMode === 'move') {
      const nx = Math.max(0, Math.min(sourceWidth - startRect.width, startRect.x + dx));
      const ny = Math.max(0, Math.min(sourceHeight - startRect.height, startRect.y + dy));
      setSelection({ ...startRect, x: nx, y: ny });
      return;
    }

    let left = startRect.x;
    let top = startRect.y;
    let right = startRect.x + startRect.width;
    let bottom = startRect.y + startRect.height;

    if (dragMode.includes('w')) left = Math.max(0, Math.min(right - 12, startRect.x + dx));
    if (dragMode.includes('e')) right = Math.min(sourceWidth, Math.max(left + 12, right + dx));
    if (dragMode.includes('n')) top = Math.max(0, Math.min(bottom - 12, startRect.y + dy));
    if (dragMode.includes('s')) bottom = Math.min(sourceHeight, Math.max(top + 12, bottom + dy));

    setSelection({
      x: left,
      y: top,
      width: right - left,
      height: bottom - top,
    });
  };

  const handlePointerUp = () => {
    setDragMode('none');
    dragOriginRef.current = null;
  };

  const scaleX = displayBox.width > 0 ? displayBox.width / sourceWidth : 1;
  const scaleY = displayBox.height > 0 ? displayBox.height / sourceHeight : 1;

  const selScreen = selection
    ? {
        left: displayBox.left + selection.x * scaleX,
        top: displayBox.top + selection.y * scaleY,
        width: selection.width * scaleX,
        height: selection.height * scaleY,
      }
    : null;

  const hasValidSelection = Boolean(selection && selection.width >= 8 && selection.height >= 8);

  return (
    <div
      ref={stageRef}
      onPointerDown={(e) => handlePointerDown(e, 'create')}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      className="fixed inset-0 z-50 select-none overflow-hidden bg-[#0B0C0E]/95 cursor-crosshair"
    >
      {/* Top quiet instruction bar */}
      <div
        onPointerDown={(e) => e.stopPropagation()}
        className="pointer-events-auto absolute top-4 left-1/2 z-30 flex -translate-x-1/2 items-center gap-4 rounded-full border border-white/[0.1] bg-[#1E1F20]/95 px-5 py-2 text-xs text-[#C4C7C5] shadow-xl backdrop-blur-md"
      >
        <span className="font-medium text-[#E3E3E3]">拖拽框选区域</span>
        <span aria-hidden="true" className="text-white/20">·</span>
        <span>{sourceLabel}</span>
        {onSwitchToScreen && (
          <>
            <span aria-hidden="true" className="text-white/20">·</span>
            <button
              type="button"
              onClick={onSwitchToScreen}
              className="inline-flex items-center gap-1.5 whitespace-nowrap font-medium text-[#A8C7FA] hover:underline"
            >
              <Monitor className="h-3.5 w-3.5" />
              <span>切换屏幕捕获</span>
            </button>
          </>
        )}
        <span aria-hidden="true" className="text-white/20">·</span>
        <span className="font-mono text-[11px] text-[#8E918F]">Esc 退出</span>
      </div>

      {/* Source image */}
      <img
        ref={imgRef}
        src={sourceDataUrl}
        alt="待框选画面"
        referrerPolicy="no-referrer"
        draggable={false}
        style={{
          left: displayBox.left,
          top: displayBox.top,
          width: displayBox.width,
          height: displayBox.height,
        }}
        className="pointer-events-none absolute max-w-none rounded-sm shadow-2xl"
      />

      {/* Dimming scrim outside selected region */}
      {selScreen && hasValidSelection ? (
        <>
          <div
            className="pointer-events-none absolute bg-black/62"
            style={{ left: 0, top: 0, right: 0, height: Math.max(0, selScreen.top) }}
          />
          <div
            className="pointer-events-none absolute bg-black/62"
            style={{
              left: 0,
              top: selScreen.top + selScreen.height,
              right: 0,
              bottom: 0,
            }}
          />
          <div
            className="pointer-events-none absolute bg-black/62"
            style={{
              left: 0,
              top: selScreen.top,
              width: Math.max(0, selScreen.left),
              height: selScreen.height,
            }}
          />
          <div
            className="pointer-events-none absolute bg-black/62"
            style={{
              left: selScreen.left + selScreen.width,
              top: selScreen.top,
              right: 0,
              height: selScreen.height,
            }}
          />
        </>
      ) : (
        <div className="pointer-events-none absolute inset-0 bg-black/42" />
      )}

      {/* Interactive selection box with 8 handles */}
      {selScreen && selection && (
        <div
          onPointerDown={(e) => handlePointerDown(e, 'move')}
          style={{
            left: selScreen.left,
            top: selScreen.top,
            width: selScreen.width,
            height: selScreen.height,
          }}
          className="absolute border-[1.5px] border-[#A8C7FA] cursor-move"
        >
          {/* Live pixel dimension readout */}
          <div className="pointer-events-none absolute -top-8 left-0 whitespace-nowrap rounded-lg bg-[#1E1F20]/95 px-2.5 py-1 font-mono text-[11px] tabular-nums text-[#E3E3E3] ring-1 ring-white/[0.12]">
            {selection.width} × {selection.height}
          </div>

          {/* 8 resize handles */}
          {(
            [
              { id: 'nw', cls: '-top-1.5 -left-1.5 cursor-nwse-resize' },
              { id: 'n', cls: '-top-1.5 left-1/2 -translate-x-1/2 cursor-ns-resize' },
              { id: 'ne', cls: '-top-1.5 -right-1.5 cursor-nesw-resize' },
              { id: 'e', cls: 'top-1/2 -right-1.5 -translate-y-1/2 cursor-ew-resize' },
              { id: 'se', cls: '-bottom-1.5 -right-1.5 cursor-nwse-resize' },
              { id: 's', cls: '-bottom-1.5 left-1/2 -translate-x-1/2 cursor-ns-resize' },
              { id: 'sw', cls: '-bottom-1.5 -left-1.5 cursor-nesw-resize' },
              { id: 'w', cls: 'top-1/2 -left-1.5 -translate-y-1/2 cursor-ew-resize' },
            ] as const
          ).map((h) => (
            <div
              key={h.id}
              onPointerDown={(e) => handlePointerDown(e, h.id)}
              className={`absolute h-3 w-3 rounded-full border border-[#062E6F] bg-[#A8C7FA] ${h.cls}`}
            />
          ))}
        </div>
      )}

      {/* Live 4x Magnifier Loupe while dragging or positioning */}
      {cursor && dragMode !== 'move' && (
        <div
          className="pointer-events-none absolute right-6 bottom-20 z-30 overflow-hidden rounded-2xl border border-white/[0.14] bg-[#1E1F20]/95 p-2 shadow-2xl"
        >
          <canvas
            ref={loupeCanvasRef}
            width={108}
            height={108}
            className="block h-[108px] w-[108px] rounded-xl bg-[#131314]"
          />
          <div className="mt-1.5 text-center font-mono text-[10px] tabular-nums text-[#C4C7C5]">
            {cursor.x}, {cursor.y}
          </div>
        </div>
      )}

      {/* Bottom Google-style Floating Action Bar */}
      <div
        onPointerDown={(e) => e.stopPropagation()}
        className="pointer-events-auto absolute bottom-6 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-full border border-white/[0.1] bg-[#1E1F20]/95 p-1.5 shadow-2xl backdrop-blur-md"
      >
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium text-[#C4C7C5] transition-colors hover:bg-[#282A2C] hover:text-[#E3E3E3]"
        >
          <X className="h-4 w-4" />
          <span>取消</span>
        </button>
        <button
          type="button"
          disabled={!hasValidSelection}
          onClick={confirmCrop}
          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-[#A8C7FA] px-5 py-2 text-sm font-medium text-[#062E6F] transition-colors hover:bg-[#C2D9FF] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Check className="h-4 w-4" />
          <span>确认并 OCR</span>
        </button>
      </div>
    </div>
  );
}
