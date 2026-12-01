import { Camera } from 'lucide-react';
import type { AppView } from '../types';

interface TopBarProps {
  view: AppView;
  onChangeView: (view: AppView) => void;
  onStartCapture: () => void;
}

const NAV_ITEMS: Array<{ id: AppView; label: string }> = [
  { id: 'viewer', label: '看图' },
  { id: 'annotate', label: '标注' },
  { id: 'source', label: 'Rust / nsh 源码' },
];

export function TopBar({ view, onChangeView, onStartCapture }: TopBarProps) {
  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-8 border-b border-white/[0.08] bg-[#131314] px-6">
      {/* Zone 1: Single-element Brand Wordmark */}
      <button
        type="button"
        onClick={() => onChangeView('viewer')}
        className="font-display shrink-0 whitespace-nowrap text-[18px] font-semibold tracking-tight text-[#E3E3E3] transition-opacity hover:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A8C7FA]/60 rounded"
      >
        nshsnap
      </button>

      {/* Zone 2: Clean single-line navigation links */}
      <nav aria-label="主导航" className="flex items-center gap-7">
        {NAV_ITEMS.map((item) => {
          const active = view === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChangeView(item.id)}
              className={`relative shrink-0 whitespace-nowrap py-4 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A8C7FA]/50 ${
                active
                  ? 'text-[#A8C7FA]'
                  : 'text-[#C4C7C5] hover:text-[#E3E3E3]'
              }`}
            >
              {item.label}
              {active && (
                <span className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-[#A8C7FA]" />
              )}
            </button>
          );
        })}
      </nav>

      {/* Zone 3: Single Primary Action */}
      <div className="flex shrink-0 items-center">
        <button
          type="button"
          onClick={onStartCapture}
          className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full bg-[#A8C7FA] px-4 py-2 text-sm font-medium text-[#062E6F] transition-colors hover:bg-[#C2D9FF] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A8C7FA] focus-visible:ring-offset-2 focus-visible:ring-offset-[#131314]"
        >
          <Camera className="h-4 w-4" />
          <span>截图</span>
        </button>
      </div>
    </header>
  );
}
