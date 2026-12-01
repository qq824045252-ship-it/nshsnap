import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CaptureOverlay } from './components/CaptureOverlay';
import { AnnotateDock, ViewerDock } from './components/FloatingToolbars';
import { GalleryDrawer } from './components/GalleryDrawer';
import { NshSourceStudio } from './components/NshSourceStudio';
import { StageCanvas } from './components/StageCanvas';
import { TopBar } from './components/TopBar';
import type {
  AnnotationItem,
  AnnotationTool,
  AppView,
  CropRect,
  ExportOptions,
  GalleryItem,
  OcrLang,
  Point,
  ToastMessage,
} from './types';
import { exportItemToBlob, getEffectiveDimensions } from './utils/canvasRenderer';
import { runLocalRegionOcr } from './utils/localOcr';
import { createIdleOcr, createInitialSamples } from './utils/sampleImages';

interface HistoryStack {
  past: AnnotationItem[][];
  future: AnnotationItem[][];
}

export default function App() {
  const [items, setItems] = useState<GalleryItem[]>(() => createInitialSamples());
  const [activeId, setActiveId] = useState<string | null>(() => 'sample-code');
  const [view, setView] = useState<AppView>('viewer');
  const [drawerCollapsed, setDrawerCollapsed] = useState(false);

  // Viewport transform
  const [zoom, setZoom] = useState(0.82);
  const [pan, setPan] = useState<Point>({ x: 0, y: 0 });
  const stageWrapperRef = useRef<HTMLDivElement | null>(null);

  // Local OCR state & controls
  const [ocrLang, setOcrLang] = useState<OcrLang>('eng');
  const [regionOcrActive, setRegionOcrActive] = useState(false);
  const [ocrOverlayVisible, setOcrOverlayVisible] = useState(true);
  const [ocrSelectMode, setOcrSelectMode] = useState(false);

  // Annotation state
  const [tool, setTool] = useState<AnnotationTool>('arrow');
  const [color, setColor] = useState('#F28B82');
  const [strokeWidth, setStrokeWidth] = useState(4);
  const [stepCounter, setStepCounter] = useState(1);
  const [selectedAnnotationId, setSelectedAnnotationId] = useState<string | null>(null);
  const [historyMap, setHistoryMap] = useState<Record<string, HistoryStack>>({});

  // Capture overlay state
  const [captureSource, setCaptureSource] = useState<{
    dataUrl: string;
    width: number;
    height: number;
    label: string;
    fromScreen: boolean;
  } | null>(null);

  // Export popover state
  const [exportOpen, setExportOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportOptions, setExportOptions] = useState<ExportOptions>({
    format: 'png',
    quality: 0.92,
    scale: 1,
    backdrop: false,
  });

  // Quiet Google snackbar notifications
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const notify = useCallback((text: string, tone: 'info' | 'success' | 'error' = 'info') => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToast({ id: String(Date.now()), text, tone });
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  const activeItem = useMemo(
    () => items.find((i) => i.id === activeId) ?? null,
    [items, activeId]
  );

  const activeIndex = useMemo(
    () => (activeId ? items.findIndex((i) => i.id === activeId) : -1),
    [items, activeId]
  );

  // Fit active image comfortably into stage viewport
  const fitImageToStage = useCallback(
    (target: GalleryItem | null) => {
      if (!target || !stageWrapperRef.current) return;
      const dims = getEffectiveDimensions(target);
      const padX = 96;
      const padY = view === 'annotate' ? 168 : 136;
      const availW = Math.max(240, stageWrapperRef.current.clientWidth - padX);
      const availH = Math.max(200, stageWrapperRef.current.clientHeight - padY);
      const nextZoom = Math.min(availW / dims.width, availH / dims.height, 1);
      setZoom(Math.max(0.15, Number(nextZoom.toFixed(3))));
      setPan({ x: 0, y: 0 });
    },
    [view]
  );

  useEffect(() => {
    if (activeItem && view !== 'source') {
      const id = window.requestAnimationFrame(() => fitImageToStage(activeItem));
      return () => window.cancelAnimationFrame(id);
    }
  }, [activeItem?.id, activeItem?.rotation, view === 'source']);

  // Import local image files
  const handleImportFiles = useCallback(
    (fileList: FileList | File[]) => {
      const files = Array.from(fileList).filter((f) => f.type.startsWith('image/'));
      if (files.length === 0) {
        notify('未检测到有效的图片文件', 'error');
        return;
      }

      files.forEach((file, idx) => {
        const reader = new FileReader();
        reader.onload = () => {
          const dataUrl = String(reader.result || '');
          const img = new Image();
          img.onload = () => {
            const newItem: GalleryItem = {
              id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              name: file.name || `image_${Date.now()}.png`,
              source: 'local',
              dataUrl,
              width: img.naturalWidth,
              height: img.naturalHeight,
              rotation: 0,
              createdAt: Date.now(),
              annotations: [],
              ocr: createIdleOcr(ocrLang),
            };
            setItems((prev) => [newItem, ...prev]);
            if (idx === 0) {
              setActiveId(newItem.id);
              setView('viewer');
              setRegionOcrActive(false);
              setOcrSelectMode(false);
            }
          };
          img.src = dataUrl;
        };
        reader.readAsDataURL(file);
      });

      notify(`已打开 ${files.length} 张本地图片`, 'success');
    },
    [notify, ocrLang]
  );

  // Global Ctrl+V clipboard image paste
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      const clipItems = e.clipboardData?.items;
      if (!clipItems) return;
      const imageFiles: File[] = [];
      for (const ci of Array.from(clipItems)) {
        if (ci.type.startsWith('image/')) {
          const file = ci.getAsFile();
          if (file) imageFiles.push(file);
        }
      }
      if (imageFiles.length > 0) {
        e.preventDefault();
        handleImportFiles(imageFiles);
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [handleImportFiles]);

  // Run pure client-side local lightweight OCR on a specific image & optional ROI
  const executeLocalOcr = useCallback(
    async (targetItem: GalleryItem, roi: CropRect | null, langOverride?: OcrLang) => {
      const useLang = langOverride ?? ocrLang;
      const targetId = targetItem.id;

      setRegionOcrActive(false);
      setOcrOverlayVisible(true);

      setItems((prev) =>
        prev.map((it) =>
          it.id === targetId
            ? {
                ...it,
                ocr: {
                  ...it.ocr,
                  status: 'loading',
                  progress: 0.05,
                  statusText: '准备本地轻量 OCR...',
                  lang: useLang,
                  roi,
                  error: undefined,
                },
              }
            : it
        )
      );

      try {
        const result = await runLocalRegionOcr({
          imageDataUrl: targetItem.dataUrl,
          rotation: targetItem.rotation,
          roi,
          lang: useLang,
          onProgress: (statusText, progress) => {
            setItems((prev) =>
              prev.map((it) =>
                it.id === targetId
                  ? {
                      ...it,
                      ocr: {
                        ...it.ocr,
                        status: progress >= 0.7 ? 'recognizing' : 'loading',
                        progress,
                        statusText,
                      },
                    }
                  : it
              )
            );
          },
        });

        setItems((prev) =>
          prev.map((it) =>
            it.id === targetId
              ? {
                  ...it,
                  ocr: {
                    status: 'ready',
                    progress: 1,
                    statusText: '完成',
                    lang: useLang,
                    roi: result.effectiveRoi,
                    fullText: result.fullText,
                    lines: result.lines,
                  },
                }
              : it
          )
        );

        if (result.lines.length > 0) {
          notify(`识别完成（${result.lines.length} 行），鼠标可直接拖选复制`, 'success');
        } else {
          notify('选区内未检测到明显文字，可尝试切换中英语言包', 'info');
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : '本地 OCR 引擎初始化失败';
        setItems((prev) =>
          prev.map((it) =>
            it.id === targetId
              ? {
                  ...it,
                  ocr: {
                    ...it.ocr,
                    status: 'error',
                    error: message,
                  },
                }
              : it
          )
        );
        notify(message, 'error');
      }
    },
    [ocrLang, notify]
  );

  // Trigger real browser screen capture (with seamless fallback to active image crop)
  const triggerScreenCapture = useCallback(async () => {
    setExportOpen(false);
    setRegionOcrActive(false);

    if (navigator.mediaDevices && typeof navigator.mediaDevices.getDisplayMedia === 'function') {
      try {
        const stream = await navigator.mediaDevices.getDisplayMedia({
          video: { cursor: 'never' } as MediaTrackConstraints,
          audio: false,
        });
        const video = document.createElement('video');
        video.srcObject = stream;
        video.muted = true;
        await video.play();

        // Wait one frame for video dimensions to settle
        await new Promise((r) => window.requestAnimationFrame(r));

        const w = video.videoWidth || 1440;
        const h = video.videoHeight || 900;
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(video, 0, 0, w, h);

        // Immediately stop all tracks so zero background recording persists
        stream.getTracks().forEach((t) => t.stop());

        setCaptureSource({
          dataUrl: canvas.toDataURL('image/png'),
          width: w,
          height: h,
          label: '屏幕捕获画面',
          fromScreen: true,
        });
        return;
      } catch {
        // User cancelled or sandbox iframe blocked getDisplayMedia — smoothly offer active image region crop
        if (activeItem) {
          setCaptureSource({
            dataUrl: activeItem.dataUrl,
            width: activeItem.width,
            height: activeItem.height,
            label: `当前图片 (${activeItem.name})`,
            fromScreen: false,
          });
          notify('未启用系统录屏权限，已切换为当前画面区域框选', 'info');
          return;
        }
        notify('已取消屏幕捕获', 'info');
        return;
      }
    }

    if (activeItem) {
      setCaptureSource({
        dataUrl: activeItem.dataUrl,
        width: activeItem.width,
        height: activeItem.height,
        label: `当前图片 (${activeItem.name})`,
        fromScreen: false,
      });
    } else {
      notify('当前环境不支持屏幕捕获，请先打开一张本地图片', 'error');
    }
  }, [activeItem, notify]);

  // Crop current viewer image directly
  const handleCropCurrentImage = useCallback(() => {
    if (!activeItem) return;
    setExportOpen(false);
    setRegionOcrActive(false);
    setCaptureSource({
      dataUrl: activeItem.dataUrl,
      width: activeItem.width,
      height: activeItem.height,
      label: `区域裁剪 (${activeItem.name})`,
      fromScreen: false,
    });
  }, [activeItem]);

  // Confirm captured region -> add to gallery, auto-popup annotate editor, and auto-run local OCR!
  const handleConfirmCapture = useCallback(
    (croppedDataUrl: string, width: number, height: number) => {
      setCaptureSource(null);
      const stamp = new Date();
      const timeTag = [
        String(stamp.getHours()).padStart(2, '0'),
        String(stamp.getMinutes()).padStart(2, '0'),
        String(stamp.getSeconds()).padStart(2, '0'),
      ].join('');

      const newCapture: GalleryItem = {
        id: `cap-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: `shot_${timeTag}.png`,
        source: 'capture',
        dataUrl: croppedDataUrl,
        width,
        height,
        rotation: 0,
        createdAt: Date.now(),
        annotations: [],
        ocr: createIdleOcr(ocrLang),
      };

      setItems((prev) => [newCapture, ...prev]);
      setActiveId(newCapture.id);
      setView('annotate'); // Auto-popup edit panel right after capture!
      setOcrSelectMode(false);
      setSelectedAnnotationId(null);
      setStepCounter(1);

      // Automatically trigger lightweight local OCR on the captured region
      void executeLocalOcr(newCapture, null, ocrLang);
    },
    [ocrLang, executeLocalOcr]
  );

  // Annotation mutations with per-item undo/redo history
  const handleCommitAnnotations = useCallback(
    (nextAnnotations: AnnotationItem[], incrementStep = false) => {
      if (!activeId) return;
      setItems((prev) => {
        const current = prev.find((it) => it.id === activeId);
        if (!current) return prev;
        setHistoryMap((hPrev) => {
          const stack = hPrev[activeId] ?? { past: [], future: [] };
          return {
            ...hPrev,
            [activeId]: {
              past: [...stack.past.slice(-39), current.annotations],
              future: [],
            },
          };
        });
        return prev.map((it) =>
          it.id === activeId ? { ...it, annotations: nextAnnotations } : it
        );
      });
      if (incrementStep) {
        setStepCounter((c) => c + 1);
      }
    },
    [activeId]
  );

  const handleUndo = useCallback(() => {
    if (!activeId) return;
    const stack = historyMap[activeId];
    if (!stack || stack.past.length === 0) return;

    const previous = stack.past[stack.past.length - 1];
    setItems((prev) => {
      const current = prev.find((it) => it.id === activeId);
      if (!current) return prev;
      setHistoryMap((hPrev) => ({
        ...hPrev,
        [activeId]: {
          past: stack.past.slice(0, -1),
          future: [current.annotations, ...stack.future],
        },
      }));
      return prev.map((it) => (it.id === activeId ? { ...it, annotations: previous } : it));
    });
    setSelectedAnnotationId(null);
  }, [activeId, historyMap]);

  const handleRedo = useCallback(() => {
    if (!activeId) return;
    const stack = historyMap[activeId];
    if (!stack || stack.future.length === 0) return;

    const next = stack.future[0];
    setItems((prev) => {
      const current = prev.find((it) => it.id === activeId);
      if (!current) return prev;
      setHistoryMap((hPrev) => ({
        ...hPrev,
        [activeId]: {
          past: [...stack.past, current.annotations],
          future: stack.future.slice(1),
        },
      }));
      return prev.map((it) => (it.id === activeId ? { ...it, annotations: next } : it));
    });
    setSelectedAnnotationId(null);
  }, [activeId, historyMap]);

  const handleDeleteSelectedAnnotation = useCallback(() => {
    if (!activeItem || !selectedAnnotationId) return;
    const next = activeItem.annotations.filter((a) => a.id !== selectedAnnotationId);
    handleCommitAnnotations(next);
    setSelectedAnnotationId(null);
  }, [activeItem, selectedAnnotationId, handleCommitAnnotations]);

  // Rotate active image 90 degrees clockwise
  const handleRotate = useCallback(() => {
    if (!activeId) return;
    setItems((prev) =>
      prev.map((it) =>
        it.id === activeId
          ? {
              ...it,
              rotation: (((it.rotation + 90) % 360) as 0 | 90 | 180 | 270),
              ocr: createIdleOcr(it.ocr.lang),
            }
          : it
      )
    );
  }, [activeId]);

  const handleDeleteItem = useCallback(
    (id: string) => {
      setItems((prev) => {
        const next = prev.filter((it) => it.id !== id);
        if (activeId === id) {
          setActiveId(next[0]?.id ?? null);
        }
        return next;
      });
    },
    [activeId]
  );

  // Copy composited PNG to system clipboard
  const handleCopyImage = useCallback(async () => {
    if (!activeItem) return;
    setExporting(true);
    try {
      const blob = await exportItemToBlob(activeItem, {
        ...exportOptions,
        format: 'png',
      });
      if (navigator.clipboard && typeof ClipboardItem !== 'undefined') {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        notify('已复制高清图像到剪贴板', 'success');
      } else {
        notify('当前浏览器不支持图像剪贴板，请使用保存导出', 'error');
      }
    } catch {
      notify('复制到剪贴板失败，请点击保存文件导出', 'error');
    } finally {
      setExporting(false);
    }
  }, [activeItem, exportOptions, notify]);

  // Save composited image file
  const handleDownloadImage = useCallback(async () => {
    if (!activeItem) return;
    setExporting(true);
    try {
      const blob = await exportItemToBlob(activeItem, exportOptions);
      const url = URL.createObjectURL(blob);
      const baseName = activeItem.name.replace(/\.[^.]+$/, '');
      const ext = exportOptions.format === 'jpeg' ? 'jpg' : exportOptions.format;
      const a = document.createElement('a');
      a.href = url;
      a.download = `${baseName}_nshsnap.${ext}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setExportOpen(false);
      notify(`已保存 ${baseName}_nshsnap.${ext}`, 'success');
    } catch {
      notify('导出图像失败', 'error');
    } finally {
      setExporting(false);
    }
  }, [activeItem, exportOptions, notify]);

  const handleDownloadOcrText = useCallback(() => {
    if (!activeItem || !activeItem.ocr.fullText) return;
    const blob = new Blob([activeItem.ocr.fullText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const baseName = activeItem.name.replace(/\.[^.]+$/, '');
    const a = document.createElement('a');
    a.href = url;
    a.download = `${baseName}_ocr.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setExportOpen(false);
    notify('已导出 OCR 纯文本', 'success');
  }, [activeItem, notify]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (captureSource) return;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        if (view === 'annotate') {
          e.preventDefault();
          if (e.shiftKey) handleRedo();
          else handleUndo();
        }
        return;
      }

      if (e.key === 'Escape') {
        setRegionOcrActive(false);
        setExportOpen(false);
        setSelectedAnnotationId(null);
        return;
      }

      if (view === 'annotate' && (e.key === 'Delete' || e.key === 'Backspace')) {
        if (selectedAnnotationId) {
          e.preventDefault();
          handleDeleteSelectedAnnotation();
        }
        return;
      }

      if (view === 'viewer') {
        if (e.key === 'ArrowLeft' && activeIndex > 0) {
          e.preventDefault();
          setActiveId(items[activeIndex - 1].id);
        } else if (e.key === 'ArrowRight' && activeIndex >= 0 && activeIndex < items.length - 1) {
          e.preventDefault();
          setActiveId(items[activeIndex + 1].id);
        } else if (e.key.toLowerCase() === 'o') {
          e.preventDefault();
          setRegionOcrActive((v) => !v);
        } else if (e.key.toLowerCase() === 'r') {
          e.preventDefault();
          handleRotate();
        } else if (e.key === '0') {
          e.preventDefault();
          fitImageToStage(activeItem);
        } else if (e.key === '1') {
          e.preventDefault();
          setZoom(1);
          setPan({ x: 0, y: 0 });
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    captureSource,
    view,
    handleUndo,
    handleRedo,
    selectedAnnotationId,
    handleDeleteSelectedAnnotation,
    activeIndex,
    items,
    handleRotate,
    fitImageToStage,
    activeItem,
  ]);

  const activeHistory = activeId ? historyMap[activeId] : undefined;
  const ocrRunning =
    activeItem?.ocr.status === 'loading' || activeItem?.ocr.status === 'recognizing';

  return (
    <div
      onClick={() => {
        if (exportOpen) setExportOpen(false);
      }}
      className="flex h-screen w-screen flex-col overflow-hidden bg-[#131314] text-[#E3E3E3]"
    >
      <TopBar
        view={view}
        onChangeView={(next) => {
          setView(next);
          setExportOpen(false);
          setRegionOcrActive(false);
          if (next === 'annotate') setOcrSelectMode(false);
        }}
        onStartCapture={triggerScreenCapture}
      />

      {view === 'source' ? (
        <NshSourceStudio onNotify={notify} />
      ) : (
        <div className="flex flex-1 overflow-hidden">
          <GalleryDrawer
            items={items}
            activeId={activeId}
            collapsed={drawerCollapsed}
            onToggleCollapse={() => setDrawerCollapsed((c) => !c)}
            onSelect={(id) => {
              setActiveId(id);
              setSelectedAnnotationId(null);
              setRegionOcrActive(false);
            }}
            onDelete={handleDeleteItem}
            onImportFiles={handleImportFiles}
          />

          <main ref={stageWrapperRef} className="relative flex flex-1 flex-col overflow-hidden">
            {view === 'annotate' && activeItem && (
              <AnnotateDock
                tool={tool}
                color={color}
                strokeWidth={strokeWidth}
                stepCounter={stepCounter}
                canUndo={Boolean(activeHistory && activeHistory.past.length > 0)}
                canRedo={Boolean(activeHistory && activeHistory.future.length > 0)}
                hasSelection={Boolean(selectedAnnotationId)}
                ocrSelectMode={ocrSelectMode}
                ocrRunning={Boolean(ocrRunning)}
                ocrLang={ocrLang}
                hasOcrLines={activeItem.ocr.lines.length > 0}
                exportOpen={exportOpen}
                exportOptions={exportOptions}
                exporting={exporting}
                hasOcrText={Boolean(activeItem.ocr.fullText)}
                onSelectTool={(nextTool) => {
                  setOcrSelectMode(false);
                  setTool(nextTool);
                }}
                onChangeColor={setColor}
                onChangeStrokeWidth={setStrokeWidth}
                onResetStepCounter={() => setStepCounter(1)}
                onUndo={handleUndo}
                onRedo={handleRedo}
                onDeleteSelected={handleDeleteSelectedAnnotation}
                onToggleOcrSelectMode={() => setOcrSelectMode((v) => !v)}
                onRunOcr={() => {
                  setOcrSelectMode(true);
                  void executeLocalOcr(activeItem, null, ocrLang);
                }}
                onChangeOcrLang={(lang) => {
                  setOcrLang(lang);
                  notify(
                    lang === 'chi_sim+eng' ? 'OCR 已切换为中英混合' : 'OCR 已切换为英文极速',
                    'info'
                  );
                }}
                onCopyImage={handleCopyImage}
                onToggleExport={() => setExportOpen((o) => !o)}
                onChangeExportOptions={setExportOptions}
                onDownloadImage={handleDownloadImage}
                onDownloadOcrText={handleDownloadOcrText}
                onCloseExport={() => setExportOpen(false)}
                onDoneAnnotate={() => {
                  setView('viewer');
                  setOcrSelectMode(false);
                  setSelectedAnnotationId(null);
                }}
              />
            )}

            <StageCanvas
              item={activeItem}
              view={view}
              zoom={zoom}
              pan={pan}
              onChangeZoom={setZoom}
              onChangePan={setPan}
              regionOcrActive={regionOcrActive}
              ocrOverlayVisible={ocrOverlayVisible}
              ocrSelectMode={ocrSelectMode}
              tool={tool}
              color={color}
              strokeWidth={strokeWidth}
              stepCounter={stepCounter}
              selectedAnnotationId={selectedAnnotationId}
              canPrev={activeIndex > 0}
              canNext={activeIndex >= 0 && activeIndex < items.length - 1}
              onPrev={() => {
                if (activeIndex > 0) setActiveId(items[activeIndex - 1].id);
              }}
              onNext={() => {
                if (activeIndex >= 0 && activeIndex < items.length - 1) {
                  setActiveId(items[activeIndex + 1].id);
                }
              }}
              onSelectAnnotation={setSelectedAnnotationId}
              onCommitAnnotations={handleCommitAnnotations}
              onRunRegionOcr={(roi) => {
                if (activeItem) void executeLocalOcr(activeItem, roi, ocrLang);
              }}
              onClearOcr={() => {
                if (!activeId) return;
                setItems((prev) =>
                  prev.map((it) =>
                    it.id === activeId ? { ...it, ocr: createIdleOcr(ocrLang) } : it
                  )
                );
              }}
              onNotify={notify}
              onImportFiles={handleImportFiles}
            />

            {view === 'viewer' && activeItem && (
              <ViewerDock
                zoom={zoom}
                regionOcrActive={regionOcrActive}
                ocrRunning={Boolean(ocrRunning)}
                ocrLang={ocrLang}
                hasOcrLines={activeItem.ocr.lines.length > 0}
                ocrOverlayVisible={ocrOverlayVisible}
                exportOpen={exportOpen}
                exportOptions={exportOptions}
                exporting={exporting}
                hasOcrText={Boolean(activeItem.ocr.fullText)}
                onZoomIn={() => setZoom((z) => Math.min(5, Number((z * 1.2).toFixed(3))))}
                onZoomOut={() => setZoom((z) => Math.max(0.12, Number((z / 1.2).toFixed(3))))}
                onFit={() => fitImageToStage(activeItem)}
                onActualSize={() => {
                  setZoom(1);
                  setPan({ x: 0, y: 0 });
                }}
                onRotate={handleRotate}
                onCropCurrent={handleCropCurrentImage}
                onToggleRegionOcr={() => setRegionOcrActive((v) => !v)}
                onRunFullOcr={() => void executeLocalOcr(activeItem, null, ocrLang)}
                onChangeOcrLang={(lang) => {
                  setOcrLang(lang);
                  notify(
                    lang === 'chi_sim+eng' ? 'OCR 已切换为中英混合' : 'OCR 已切换为英文极速',
                    'info'
                  );
                }}
                onToggleOcrOverlay={() => setOcrOverlayVisible((v) => !v)}
                onEnterAnnotate={() => {
                  setRegionOcrActive(false);
                  setView('annotate');
                }}
                onCopyImage={handleCopyImage}
                onToggleExport={() => setExportOpen((o) => !o)}
                onChangeExportOptions={setExportOptions}
                onDownloadImage={handleDownloadImage}
                onDownloadOcrText={handleDownloadOcrText}
                onCloseExport={() => setExportOpen(false)}
              />
            )}
          </main>
        </div>
      )}

      {/* Fullscreen Region Capture Overlay */}
      {captureSource && (
        <CaptureOverlay
          sourceDataUrl={captureSource.dataUrl}
          sourceWidth={captureSource.width}
          sourceHeight={captureSource.height}
          sourceLabel={captureSource.label}
          onConfirm={handleConfirmCapture}
          onCancel={() => setCaptureSource(null)}
          onSwitchToScreen={!captureSource.fromScreen ? triggerScreenCapture : undefined}
        />
      )}

      {/* Quiet Google Material 3 Snackbar */}
      {toast && (
        <div className="pointer-events-none fixed bottom-5 left-5 z-50">
          <div
            className={`rounded-2xl border px-4 py-2.5 text-xs font-medium shadow-2xl backdrop-blur-md ${
              toast.tone === 'error'
                ? 'border-[#F28B82]/30 bg-[#2C1E1E] text-[#F28B82]'
                : toast.tone === 'success'
                  ? 'border-[#81C995]/25 bg-[#1E2620] text-[#C4EED0]'
                  : 'border-white/[0.1] bg-[#282A2C] text-[#E3E3E3]'
            }`}
          >
            {toast.text}
          </div>
        </div>
      )}
    </div>
  );
}
