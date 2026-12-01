import { useRef, useState } from 'react';
import { FolderOpen, PanelLeftClose, PanelLeftOpen, Trash2 } from 'lucide-react';
import type { GalleryItem, ImageSource } from '../types';

interface GalleryDrawerProps {
  items: GalleryItem[];
  activeId: string | null;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onSelect: (id: string) => void;
  onDelete: (id: string) => void;
  onImportFiles: (files: FileList) => void;
}

const SOURCE_LABEL: Record<ImageSource, string> = {
  local: '本地',
  capture: '截图',
  sample: '示例',
};

export function GalleryDrawer({
  items,
  activeId,
  collapsed,
  onToggleCollapse,
  onSelect,
  onDelete,
  onImportFiles,
}: GalleryDrawerProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [filter, setFilter] = useState<'all' | 'local' | 'capture'>('all');

  const filtered = items.filter((item) => {
    if (filter === 'all') return true;
    if (filter === 'local') return item.source === 'local' || item.source === 'sample';
    return item.source === 'capture';
  });

  if (collapsed) {
    return (
      <div className="flex shrink-0 flex-col items-center border-r border-white/[0.08] bg-[#1E1F20] py-3 px-2">
        <button
          type="button"
          onClick={onToggleCollapse}
          title="展开图库"
          aria-label="展开图库"
          className="flex h-10 w-10 items-center justify-center rounded-full text-[#C4C7C5] transition-colors hover:bg-[#282A2C] hover:text-[#E3E3E3]"
        >
          <PanelLeftOpen className="h-[18px] w-[18px]" />
        </button>
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          title="打开本地图片"
          aria-label="打开本地图片"
          className="mt-2 flex h-10 w-10 items-center justify-center rounded-full text-[#C4C7C5] transition-colors hover:bg-[#282A2C] hover:text-[#E3E3E3]"
        >
          <FolderOpen className="h-[18px] w-[18px]" />
        </button>
        <input
          ref={fileInputRef}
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
    );
  }

  return (
    <aside className="flex w-64 shrink-0 flex-col border-r border-white/[0.08] bg-[#1E1F20]">
      <div className="flex items-center justify-between gap-2 px-4 pt-4 pb-3">
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-[#282A2C] px-4 py-2 text-sm font-medium text-[#E3E3E3] transition-colors hover:bg-[#333537]"
        >
          <FolderOpen className="h-4 w-4 text-[#A8C7FA]" />
          <span>打开图片</span>
        </button>
        <button
          type="button"
          onClick={onToggleCollapse}
          title="收起图库"
          aria-label="收起图库"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#8E918F] transition-colors hover:bg-[#282A2C] hover:text-[#E3E3E3]"
        >
          <PanelLeftClose className="h-[18px] w-[18px]" />
        </button>
        <input
          ref={fileInputRef}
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

      {/* Interactive segmented filter */}
      <div className="px-4 pb-3">
        <div className="grid grid-cols-3 rounded-full bg-[#131314] p-1">
          {(
            [
              { id: 'all', label: '全部' },
              { id: 'local', label: '本地' },
              { id: 'capture', label: '截图' },
            ] as const
          ).map((tab) => {
            const isActive = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`whitespace-nowrap rounded-full py-1.5 text-xs font-medium transition-colors ${
                  isActive
                    ? 'bg-[#282A2C] text-[#E3E3E3]'
                    : 'text-[#8E918F] hover:text-[#C4C7C5]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Image list */}
      <div className="flex-1 space-y-1.5 overflow-y-auto px-3 pb-4">
        {filtered.length === 0 ? (
          <div className="px-3 py-10 text-center text-xs leading-relaxed text-[#8E918F]">
            暂无图片，拖入本地图片、按 Ctrl+V 粘贴或点击右上角截图。
          </div>
        ) : (
          filtered.map((item) => {
            const active = item.id === activeId;
            return (
              <div
                key={item.id}
                role="button"
                tabIndex={0}
                onClick={() => onSelect(item.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelect(item.id);
                  }
                }}
                className={`group flex cursor-pointer items-center gap-3 rounded-2xl p-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A8C7FA]/60 ${
                  active
                    ? 'bg-[#A8C7FA]/14 text-[#E3E3E3]'
                    : 'text-[#C4C7C5] hover:bg-[#282A2C]/80'
                }`}
              >
                <div className="h-11 w-16 shrink-0 overflow-hidden rounded-xl bg-[#131314] ring-1 ring-white/[0.06]">
                  <img
                    src={item.dataUrl}
                    alt={item.name}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[13px] font-medium text-[#E3E3E3]">
                    {item.name}
                  </div>
                  <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[11px] tabular-nums text-[#8E918F]">
                    <span>
                      {item.width}×{item.height}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-sans">{SOURCE_LABEL[item.source]}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDelete(item.id);
                  }}
                  title="移除"
                  aria-label={`移除 ${item.name}`}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[#8E918F] opacity-0 transition-all hover:bg-white/[0.08] hover:text-[#F28B82] group-hover:opacity-100 focus-visible:opacity-100"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}
