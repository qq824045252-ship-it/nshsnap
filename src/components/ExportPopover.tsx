import { Copy, Download, FileText, X } from 'lucide-react';
import type { ExportFormat, ExportOptions } from '../types';

interface ExportPopoverProps {
  options: ExportOptions;
  hasOcrText: boolean;
  exporting: boolean;
  onChange: (next: ExportOptions) => void;
  onCopyImage: () => void;
  onDownloadImage: () => void;
  onDownloadOcrText: () => void;
  onClose: () => void;
}

export function ExportPopover({
  options,
  hasOcrText,
  exporting,
  onChange,
  onCopyImage,
  onDownloadImage,
  onDownloadOcrText,
  onClose,
}: ExportPopoverProps) {
  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="w-80 rounded-3xl border border-white/[0.1] bg-[#1E1F20] p-5 text-[#E3E3E3] shadow-2xl"
    >
      <div className="flex items-center justify-between pb-4">
        <h3 className="font-display text-sm font-semibold text-[#E3E3E3]">快捷导出</h3>
        <button
          type="button"
          onClick={onClose}
          aria-label="关闭导出面板"
          className="flex h-7 w-7 items-center justify-center rounded-full text-[#8E918F] hover:bg-[#282A2C] hover:text-[#E3E3E3]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Format selection */}
      <div className="space-y-4">
        <div>
          <div className="mb-2 text-xs text-[#C4C7C5]">图像格式</div>
          <div className="grid grid-cols-3 gap-1 rounded-full bg-[#131314] p-1">
            {(['png', 'jpeg', 'webp'] as ExportFormat[]).map((fmt) => (
              <button
                key={fmt}
                type="button"
                onClick={() => onChange({ ...options, format: fmt })}
                className={`whitespace-nowrap rounded-full py-1.5 font-mono text-xs font-medium uppercase transition-colors ${
                  options.format === fmt
                    ? 'bg-[#A8C7FA]/20 text-[#A8C7FA]'
                    : 'text-[#8E918F] hover:text-[#E3E3E3]'
                }`}
              >
                {fmt}
              </button>
            ))}
          </div>
        </div>

        {/* Quality slider for lossy formats */}
        {options.format !== 'png' && (
          <div>
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <span className="text-[#C4C7C5]">压缩质量</span>
              <span className="font-mono tabular-nums text-[#A8C7FA]">
                {Math.round(options.quality * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0.6}
              max={1}
              step={0.02}
              value={options.quality}
              onChange={(e) => onChange({ ...options, quality: Number(e.target.value) })}
              className="h-1.5 w-full cursor-pointer accent-[#A8C7FA]"
            />
          </div>
        )}

        {/* Resolution scale */}
        <div className="flex items-center justify-between">
          <span className="text-xs text-[#C4C7C5]">输出倍率</span>
          <div className="flex rounded-full bg-[#131314] p-0.5">
            {([1, 2] as const).map((sc) => (
              <button
                key={sc}
                type="button"
                onClick={() => onChange({ ...options, scale: sc })}
                className={`rounded-full px-3 py-1 font-mono text-xs tabular-nums transition-colors ${
                  options.scale === sc
                    ? 'bg-[#282A2C] text-[#E3E3E3]'
                    : 'text-[#8E918F] hover:text-[#C4C7C5]'
                }`}
              >
                {sc}x
              </button>
            ))}
          </div>
        </div>

        {/* Optional sleek backdrop frame */}
        <label className="flex cursor-pointer items-center justify-between">
          <span className="text-xs text-[#C4C7C5]">圆角暗色衬底与阴影</span>
          <input
            type="checkbox"
            checked={options.backdrop}
            onChange={(e) => onChange({ ...options, backdrop: e.target.checked })}
            className="h-4 w-4 cursor-pointer rounded accent-[#A8C7FA]"
          />
        </label>
      </div>

      {/* Action buttons */}
      <div className="mt-5 space-y-2 border-t border-white/[0.08] pt-4">
        <button
          type="button"
          disabled={exporting}
          onClick={onDownloadImage}
          className="inline-flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-full bg-[#A8C7FA] px-4 py-2.5 text-sm font-medium text-[#062E6F] transition-colors hover:bg-[#C2D9FF] disabled:opacity-50"
        >
          <Download className="h-4 w-4" />
          <span>{exporting ? '正在导出...' : `保存为 ${options.format.toUpperCase()}`}</span>
        </button>

        <button
          type="button"
          disabled={exporting}
          onClick={onCopyImage}
          className="inline-flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-full bg-[#282A2C] px-4 py-2 text-sm font-medium text-[#E3E3E3] transition-colors hover:bg-[#333537] disabled:opacity-50"
        >
          <Copy className="h-4 w-4 text-[#A8C7FA]" />
          <span>复制图像到剪贴板</span>
        </button>

        {hasOcrText && (
          <button
            type="button"
            onClick={onDownloadOcrText}
            className="inline-flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-full px-4 py-2 text-xs font-medium text-[#C4C7C5] transition-colors hover:bg-[#282A2C] hover:text-[#E3E3E3]"
          >
            <FileText className="h-3.5 w-3.5" />
            <span>导出 OCR 纯文本 (.txt)</span>
          </button>
        )}
      </div>
    </div>
  );
}
