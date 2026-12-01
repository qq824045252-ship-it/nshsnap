import { useState } from 'react';
import { Check, Copy, Download, FileCode2, Terminal } from 'lucide-react';
import {
  downloadNshProjectZip,
  NSH_PROJECT_FILES,
} from '../utils/nshProjectGenerator';

interface NshSourceStudioProps {
  onNotify: (text: string, tone?: 'info' | 'success' | 'error') => void;
}

export function NshSourceStudio({ onNotify }: NshSourceStudioProps) {
  const [selectedPath, setSelectedPath] = useState<string>(NSH_PROJECT_FILES[0].path);
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const activeFile =
    NSH_PROJECT_FILES.find((f) => f.path === selectedPath) ?? NSH_PROJECT_FILES[0];

  const handleCopyFile = async () => {
    try {
      await navigator.clipboard.writeText(activeFile.content);
      setCopied(true);
      onNotify(`已复制 ${activeFile.path}`, 'success');
      setTimeout(() => setCopied(false), 1600);
    } catch {
      onNotify('复制失败，请手动选中复制', 'error');
    }
  };

  const handleDownloadZip = async () => {
    setDownloading(true);
    try {
      await downloadNshProjectZip();
      onNotify('已导出 nshsnap-rust-nsh.zip', 'success');
    } catch {
      onNotify('压缩包生成失败', 'error');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="flex flex-1 overflow-hidden bg-[#131314]">
      {/* File explorer rail */}
      <aside className="flex w-72 shrink-0 flex-col border-r border-white/[0.08] bg-[#1E1F20]">
        <div className="px-5 pt-5 pb-4">
          <h2 className="font-display text-base font-semibold text-[#E3E3E3]">
            Rust + nsh 原生工程
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-[#8E918F]">
            基于 nsh.dev 构建 · 即开即用无常驻后台 · 内置 ocrs 纯本地离线 OCR 与 xcap 区域捕获。
          </p>
          <button
            type="button"
            disabled={downloading}
            onClick={handleDownloadZip}
            className="mt-4 inline-flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-full bg-[#A8C7FA] px-4 py-2.5 text-sm font-medium text-[#062E6F] transition-colors hover:bg-[#C2D9FF] disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            <span>{downloading ? '正在打包...' : '下载完整源码 (.zip)'}</span>
          </button>
        </div>

        <div className="flex-1 space-y-1 overflow-y-auto px-3 pb-4">
          {NSH_PROJECT_FILES.map((file) => {
            const active = file.path === activeFile.path;
            return (
              <button
                key={file.path}
                type="button"
                onClick={() => setSelectedPath(file.path)}
                className={`flex w-full items-center gap-2.5 rounded-2xl px-3.5 py-2.5 text-left transition-colors ${
                  active
                    ? 'bg-[#A8C7FA]/16 text-[#A8C7FA]'
                    : 'text-[#C4C7C5] hover:bg-[#282A2C] hover:text-[#E3E3E3]'
                }`}
              >
                <FileCode2 className="h-4 w-4 shrink-0 opacity-80" />
                <span className="truncate font-mono text-xs">{file.path}</span>
              </button>
            );
          })}
        </div>

        <div className="border-t border-white/[0.08] px-5 py-4">
          <div className="flex items-center gap-2 text-xs font-medium text-[#C4C7C5]">
            <Terminal className="h-3.5 w-3.5 text-[#A8C7FA]" />
            <span>本地运行命令</span>
          </div>
          <div className="mt-2 space-y-1 font-mono text-[11px] text-[#8E918F]">
            <div>nsh run</div>
            <div>nshsnap ./image.png</div>
            <div>nshsnap capture --format png</div>
          </div>
        </div>
      </aside>

      {/* Main code viewport */}
      <div className="flex flex-1 flex-col overflow-hidden">
        <div className="flex items-center justify-between gap-4 border-b border-white/[0.08] px-6 py-3.5">
          <div className="min-w-0">
            <div className="font-mono text-sm font-medium text-[#E3E3E3]">
              {activeFile.path}
            </div>
            <div className="mt-0.5 truncate text-xs text-[#8E918F]">
              {activeFile.description}
            </div>
          </div>
          <button
            type="button"
            onClick={handleCopyFile}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#282A2C] px-4 py-1.5 text-xs font-medium text-[#E3E3E3] transition-colors hover:bg-[#333537]"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-[#81C995]" />
            ) : (
              <Copy className="h-3.5 w-3.5 text-[#A8C7FA]" />
            )}
            <span>{copied ? '已复制' : '复制文件'}</span>
          </button>
        </div>

        <div className="flex-1 overflow-auto p-6">
          <pre className="rounded-2xl border border-white/[0.07] bg-[#1E1F20] p-5 font-mono text-[13px] leading-relaxed text-[#E3E3E3]">
            <code>{activeFile.content}</code>
          </pre>
        </div>
      </div>
    </div>
  );
}
