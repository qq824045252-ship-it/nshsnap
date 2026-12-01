import {
  ArrowUpRight,
  Circle,
  Copy,
  Crop,
  Download,
  Eye,
  EyeOff,
  Focus,
  Grid2x2,
  Highlighter,
  ListOrdered,
  Maximize2,
  Minus,
  MousePointer2,
  Pencil,
  PenTool,
  Plus,
  Redo2,
  RotateCcw,
  RotateCw,
  ScanText,
  Sparkles,
  Square,
  Trash2,
  Type,
  Undo2,
  Droplets,
} from 'lucide-react';
import type { AnnotationTool, ExportOptions, OcrLang } from '../types';
import { ExportPopover } from './ExportPopover';

const PALETTE = [
  '#F28B82', // Google Coral Red
  '#FDD663', // Google Amber Yellow
  '#81C995', // Google Mint Green
  '#A8C7FA', // Google Tonal Blue
  '#D7AEFB', // Google Lavender
  '#FFFFFF', // Crisp White
  '#202124', // Deep Charcoal
];

const ANNOTATION_TOOLS: Array<{
  id: AnnotationTool;
  label: string;
  icon: typeof MousePointer2;
}> = [
  { id: 'select', label: '选择', icon: MousePointer2 },
  { id: 'rect', label: '矩形', icon: Square },
  { id: 'ellipse', label: '椭圆', icon: Circle },
  { id: 'arrow', label: '箭头', icon: ArrowUpRight },
  { id: 'pen', label: '画笔', icon: PenTool },
  { id: 'text', label: '文字', icon: Type },
  { id: 'step', label: '序号', icon: ListOrdered },
  { id: 'mosaic', label: '马赛克', icon: Grid2x2 },
  { id: 'blur', label: '模糊', icon: Droplets },
  { id: 'highlighter', label: '荧光笔', icon: Highlighter },
  { id: 'spotlight', label: '聚光灯', icon: Focus },
];

interface ViewerDockProps {
  zoom: number;
  regionOcrActive: boolean;
  ocrRunning: boolean;
  ocrLang: OcrLang;
  hasOcrLines: boolean;
  ocrOverlayVisible: boolean;
  exportOpen: boolean;
  exportOptions: ExportOptions;
  exporting: boolean;
  hasOcrText: boolean;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onFit: () => void;
  onActualSize: () => void;
  onRotate: () => void;
  onCropCurrent: () => void;
  onToggleRegionOcr: () => void;
  onRunFullOcr: () => void;
  onChangeOcrLang: (lang: OcrLang) => void;
  onToggleOcrOverlay: () => void;
  onEnterAnnotate: () => void;
  onCopyImage: () => void;
  onToggleExport: () => void;
  onChangeExportOptions: (next: ExportOptions) => void;
  onDownloadImage: () => void;
  onDownloadOcrText: () => void;
  onCloseExport: () => void;
}

export function ViewerDock({
  zoom,
  regionOcrActive,
  ocrRunning,
  ocrLang,
  hasOcrLines,
  ocrOverlayVisible,
  exportOpen,
  exportOptions,
  exporting,
  hasOcrText,
  onZoomIn,
  onZoomOut,
  onFit,
  onActualSize,
  onRotate,
  onCropCurrent,
  onToggleRegionOcr,
  onRunFullOcr,
  onChangeOcrLang,
  onToggleOcrOverlay,
  onEnterAnnotate,
  onCopyImage,
  onToggleExport,
  onChangeExportOptions,
  onDownloadImage,
  onDownloadOcrText,
  onCloseExport,
}: ViewerDockProps) {
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-5 z-30 flex justify-center px-4">
      <div className="pointer-events-auto relative flex max-w-full items-center gap-1 overflow-visible rounded-full border border-white/[0.1] bg-[#1E1F20]/95 px-2.5 py-1.5 shadow-2xl backdrop-blur-md">
        {/* Zoom cluster */}
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={onZoomOut}
            title="缩小"
            aria-label="缩小"
            className="flex h-8 w-8 items-center justify-center rounded-full text-[#C4C7C5] transition-colors hover:bg-[#282A2C] hover:text-[#E3E3E3]"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onActualSize}
            title="切换 1:1 实际像素 (快捷键 1)"
            className="min-w-[52px] whitespace-nowrap rounded-full px-2 py-1 text-center font-mono text-xs tabular-nums text-[#E3E3E3] transition-colors hover:bg-[#282A2C]"
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            type="button"
            onClick={onZoomIn}
            title="放大"
            aria-label="放大"
            className="flex h-8 w-8 items-center justify-center rounded-full text-[#C4C7C5] transition-colors hover:bg-[#282A2C] hover:text-[#E3E3E3]"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onFit}
            title="适应窗口 (快捷键 0)"
            aria-label="适应窗口"
            className="flex h-8 w-8 items-center justify-center rounded-full text-[#C4C7C5] transition-colors hover:bg-[#282A2C] hover:text-[#E3E3E3]"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onRotate}
            title="顺时针旋转 90° (快捷键 R)"
            aria-label="旋转 90 度"
            className="flex h-8 w-8 items-center justify-center rounded-full text-[#C4C7C5] transition-colors hover:bg-[#282A2C] hover:text-[#E3E3E3]"
          >
            <RotateCw className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onCropCurrent}
            title="从当前图片框选裁剪"
            aria-label="从当前图片框选裁剪"
            className="flex h-8 w-8 items-center justify-center rounded-full text-[#C4C7C5] transition-colors hover:bg-[#282A2C] hover:text-[#E3E3E3]"
          >
            <Crop className="h-3.5 w-3.5" />
          </button>
        </div>

        <span aria-hidden="true" className="mx-1 h-5 w-px bg-white/[0.1]" />

        {/* Local OCR cluster */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={ocrRunning}
            onClick={onToggleRegionOcr}
            className={`inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-xs font-medium transition-colors disabled:opacity-50 ${
              regionOcrActive
                ? 'bg-[#A8C7FA] text-[#062E6F]'
                : 'bg-[#A8C7FA]/14 text-[#A8C7FA] hover:bg-[#A8C7FA]/24'
            }`}
          >
            <ScanText className="h-3.5 w-3.5" />
            <span>{regionOcrActive ? '拖拽框选文字...' : '框选 OCR'}</span>
          </button>

          <button
            type="button"
            disabled={ocrRunning}
            onClick={onRunFullOcr}
            title="对当前整图运行本地 OCR"
            className="inline-flex h-8 items-center whitespace-nowrap rounded-full px-2.5 text-xs font-medium text-[#C4C7C5] transition-colors hover:bg-[#282A2C] hover:text-[#E3E3E3] disabled:opacity-50"
          >
            整图 OCR
          </button>

          <button
            type="button"
            onClick={() => onChangeOcrLang(ocrLang === 'eng' ? 'chi_sim+eng' : 'eng')}
            title="切换本地 OCR 语言包（EN 速度最快，中英支持中文）"
            className="inline-flex h-8 items-center whitespace-nowrap rounded-full bg-[#282A2C] px-2.5 font-mono text-[11px] font-medium text-[#C4C7C5] transition-colors hover:bg-[#333537] hover:text-[#E3E3E3]"
          >
            {ocrLang === 'eng' ? 'EN' : '中英'}
          </button>

          {hasOcrLines && (
            <button
              type="button"
              onClick={onToggleOcrOverlay}
              title={ocrOverlayVisible ? '隐藏可选文字层' : '显示可选文字层'}
              aria-label={ocrOverlayVisible ? '隐藏可选文字层' : '显示可选文字层'}
              className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors ${
                ocrOverlayVisible
                  ? 'bg-[#A8C7FA]/18 text-[#A8C7FA]'
                  : 'text-[#8E918F] hover:bg-[#282A2C] hover:text-[#E3E3E3]'
              }`}
            >
              {ocrOverlayVisible ? (
                <Eye className="h-3.5 w-3.5" />
              ) : (
                <EyeOff className="h-3.5 w-3.5" />
              )}
            </button>
          )}
        </div>

        <span aria-hidden="true" className="mx-1 h-5 w-px bg-white/[0.1]" />

        {/* Annotate + Quick Export */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onEnterAnnotate}
            className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-xs font-medium text-[#E3E3E3] transition-colors hover:bg-[#282A2C]"
          >
            <Pencil className="h-3.5 w-3.5 text-[#A8C7FA]" />
            <span>标注</span>
          </button>

          <button
            type="button"
            onClick={onCopyImage}
            title="复制图像到剪贴板"
            aria-label="复制图像到剪贴板"
            className="flex h-8 w-8 items-center justify-center rounded-full text-[#C4C7C5] transition-colors hover:bg-[#282A2C] hover:text-[#E3E3E3]"
          >
            <Copy className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleExport();
            }}
            className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#282A2C] px-3 text-xs font-medium text-[#E3E3E3] transition-colors hover:bg-[#333537]"
          >
            <Download className="h-3.5 w-3.5 text-[#A8C7FA]" />
            <span>导出</span>
          </button>
        </div>

        {/* Export Popover */}
        {exportOpen && (
          <div className="absolute right-0 bottom-14 z-40">
            <ExportPopover
              options={exportOptions}
              hasOcrText={hasOcrText}
              exporting={exporting}
              onChange={onChangeExportOptions}
              onCopyImage={onCopyImage}
              onDownloadImage={onDownloadImage}
              onDownloadOcrText={onDownloadOcrText}
              onClose={onCloseExport}
            />
          </div>
        )}
      </div>
    </div>
  );
}

interface AnnotateDockProps {
  tool: AnnotationTool;
  color: string;
  strokeWidth: number;
  stepCounter: number;
  canUndo: boolean;
  canRedo: boolean;
  hasSelection: boolean;
  ocrSelectMode: boolean;
  ocrRunning: boolean;
  ocrLang: OcrLang;
  hasOcrLines: boolean;
  exportOpen: boolean;
  exportOptions: ExportOptions;
  exporting: boolean;
  hasOcrText: boolean;
  onSelectTool: (tool: AnnotationTool) => void;
  onChangeColor: (color: string) => void;
  onChangeStrokeWidth: (w: number) => void;
  onResetStepCounter: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onDeleteSelected: () => void;
  onToggleOcrSelectMode: () => void;
  onRunOcr: () => void;
  onChangeOcrLang: (lang: OcrLang) => void;
  onCopyImage: () => void;
  onToggleExport: () => void;
  onChangeExportOptions: (next: ExportOptions) => void;
  onDownloadImage: () => void;
  onDownloadOcrText: () => void;
  onCloseExport: () => void;
  onDoneAnnotate: () => void;
}

export function AnnotateDock({
  tool,
  color,
  strokeWidth,
  stepCounter,
  canUndo,
  canRedo,
  hasSelection,
  ocrSelectMode,
  ocrRunning,
  ocrLang,
  hasOcrLines,
  exportOpen,
  exportOptions,
  exporting,
  hasOcrText,
  onSelectTool,
  onChangeColor,
  onChangeStrokeWidth,
  onResetStepCounter,
  onUndo,
  onRedo,
  onDeleteSelected,
  onToggleOcrSelectMode,
  onRunOcr,
  onChangeOcrLang,
  onCopyImage,
  onToggleExport,
  onChangeExportOptions,
  onDownloadImage,
  onDownloadOcrText,
  onCloseExport,
  onDoneAnnotate,
}: AnnotateDockProps) {
  return (
    <div className="pointer-events-none absolute inset-x-0 top-4 z-30 flex flex-col items-center gap-2 px-4">
      {/* Primary floating 11-tool pill bar */}
      <div className="pointer-events-auto relative flex max-w-full flex-wrap items-center justify-center gap-0.5 rounded-full border border-white/[0.1] bg-[#1E1F20]/96 px-2.5 py-1.5 shadow-2xl backdrop-blur-md">
        {ANNOTATION_TOOLS.map((t) => {
          const Icon = t.icon;
          const active = !ocrSelectMode && tool === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => onSelectTool(t.id)}
              title={t.label}
              className={`inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-xs font-medium transition-colors ${
                active
                  ? 'bg-[#A8C7FA]/20 text-[#A8C7FA]'
                  : 'text-[#C4C7C5] hover:bg-[#282A2C] hover:text-[#E3E3E3]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span className="hidden xl:inline">{t.label}</span>
            </button>
          );
        })}

        <span aria-hidden="true" className="mx-1 h-5 w-px bg-white/[0.1]" />

        {/* In-place OCR select text toggle right inside editor */}
        <button
          type="button"
          disabled={ocrRunning}
          onClick={hasOcrLines ? onToggleOcrSelectMode : onRunOcr}
          title={hasOcrLines ? '切换鼠标直接拖选 OCR 文字' : '识别截图文字'}
          className={`inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-xs font-medium transition-colors disabled:opacity-50 ${
            ocrSelectMode
              ? 'bg-[#A8C7FA] text-[#062E6F]'
              : 'bg-[#A8C7FA]/14 text-[#A8C7FA] hover:bg-[#A8C7FA]/24'
          }`}
        >
          <ScanText className="h-3.5 w-3.5" />
          <span>{ocrSelectMode ? '选词中' : hasOcrLines ? 'OCR 选词' : '本地 OCR'}</span>
        </button>

        <span aria-hidden="true" className="mx-1 h-5 w-px bg-white/[0.1]" />

        {/* Quick copy & export */}
        <button
          type="button"
          onClick={onCopyImage}
          title="复制到剪贴板"
          className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-xs font-medium text-[#E3E3E3] transition-colors hover:bg-[#282A2C]"
        >
          <Copy className="h-3.5 w-3.5 text-[#A8C7FA]" />
          <span className="hidden lg:inline">复制</span>
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleExport();
          }}
          className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#A8C7FA] px-3.5 text-xs font-medium text-[#062E6F] transition-colors hover:bg-[#C2D9FF]"
        >
          <Download className="h-3.5 w-3.5" />
          <span>导出</span>
        </button>

        <button
          type="button"
          onClick={onDoneAnnotate}
          className="ml-0.5 inline-flex h-8 items-center whitespace-nowrap rounded-full px-2.5 text-xs font-medium text-[#8E918F] transition-colors hover:bg-[#282A2C] hover:text-[#E3E3E3]"
        >
          返回看图
        </button>

        {exportOpen && (
          <div className="absolute top-12 right-0 z-40">
            <ExportPopover
              options={exportOptions}
              hasOcrText={hasOcrText}
              exporting={exporting}
              onChange={onChangeExportOptions}
              onCopyImage={onCopyImage}
              onDownloadImage={onDownloadImage}
              onDownloadOcrText={onDownloadOcrText}
              onClose={onCloseExport}
            />
          </div>
        )}
      </div>

      {/* Contextual compact property strip */}
      <div className="pointer-events-auto flex items-center gap-3 rounded-full border border-white/[0.08] bg-[#1E1F20]/92 px-4 py-1.5 text-xs shadow-xl backdrop-blur-md">
        {/* Color swatches */}
        <div className="flex items-center gap-1.5">
          {PALETTE.map((swatch) => (
            <button
              key={swatch}
              type="button"
              aria-label={`颜色 ${swatch}`}
              onClick={() => onChangeColor(swatch)}
              style={{ backgroundColor: swatch }}
              className={`h-4 w-4 rounded-full transition-transform ${
                color === swatch
                  ? 'scale-115 ring-2 ring-[#A8C7FA] ring-offset-2 ring-offset-[#1E1F20]'
                  : 'ring-1 ring-white/20 hover:scale-110'
              }`}
            />
          ))}
        </div>

        <span aria-hidden="true" className="h-4 w-px bg-white/[0.1]" />

        {/* Stroke / size / redaction intensity */}
        <label className="flex items-center gap-2 text-[#C4C7C5]">
          <span className="whitespace-nowrap">
            {tool === 'mosaic' ? '块度' : tool === 'blur' ? '模糊' : tool === 'text' ? '字号' : '粗细'}
          </span>
          <input
            type="range"
            min={2}
            max={12}
            step={1}
            value={strokeWidth}
            onChange={(e) => onChangeStrokeWidth(Number(e.target.value))}
            className="h-1 w-20 cursor-pointer accent-[#A8C7FA]"
          />
          <span className="w-5 font-mono text-[11px] tabular-nums text-[#E3E3E3]">
            {strokeWidth}
          </span>
        </label>

        {tool === 'step' && (
          <>
            <span aria-hidden="true" className="h-4 w-px bg-white/[0.1]" />
            <button
              type="button"
              onClick={onResetStepCounter}
              className="inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] text-[#C4C7C5] hover:bg-[#282A2C] hover:text-[#E3E3E3]"
            >
              <RotateCcw className="h-3 w-3" />
              <span className="font-mono tabular-nums">下一序号 #{stepCounter}</span>
            </button>
          </>
        )}

        <span aria-hidden="true" className="h-4 w-px bg-white/[0.1]" />

        {/* OCR language quick switch */}
        <button
          type="button"
          onClick={() => onChangeOcrLang(ocrLang === 'eng' ? 'chi_sim+eng' : 'eng')}
          title="切换本地 OCR 语言包"
          className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-[#282A2C] px-2.5 py-0.5 font-mono text-[11px] text-[#C4C7C5] hover:bg-[#333537] hover:text-[#E3E3E3]"
        >
          <Sparkles className="h-3 w-3 text-[#A8C7FA]" />
          <span>{ocrLang === 'eng' ? 'OCR: EN' : 'OCR: 中英'}</span>
        </button>

        <span aria-hidden="true" className="h-4 w-px bg-white/[0.1]" />

        {/* Undo / Redo / Delete */}
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            disabled={!canUndo}
            onClick={onUndo}
            title="撤销 (Ctrl+Z)"
            aria-label="撤销"
            className="flex h-7 w-7 items-center justify-center rounded-full text-[#C4C7C5] transition-colors hover:bg-[#282A2C] hover:text-[#E3E3E3] disabled:opacity-30"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={!canRedo}
            onClick={onRedo}
            title="重做 (Ctrl+Shift+Z)"
            aria-label="重做"
            className="flex h-7 w-7 items-center justify-center rounded-full text-[#C4C7C5] transition-colors hover:bg-[#282A2C] hover:text-[#E3E3E3] disabled:opacity-30"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>
          {hasSelection && (
            <button
              type="button"
              onClick={onDeleteSelected}
              title="删除选中标注 (Delete)"
              aria-label="删除选中标注"
              className="flex h-7 w-7 items-center justify-center rounded-full text-[#F28B82] transition-colors hover:bg-[#F28B82]/15"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
