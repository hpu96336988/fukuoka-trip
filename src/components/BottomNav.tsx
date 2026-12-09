import { BookOpen, CheckSquare, MapPin, Wallet } from 'lucide-react';
import type { ActiveTab } from '../types';

interface BottomNavProps {
  activeTab: ActiveTab;
  onSelect: (tab: ActiveTab) => void;
}

const NAV_ITEMS: { id: ActiveTab; label: string; icon: typeof MapPin }[] = [
  { id: 'map', label: '地圖行程', icon: MapPin },
  { id: 'checklist', label: '行前準備', icon: CheckSquare },
  { id: 'expenses', label: '分帳記帳', icon: Wallet },
  { id: 'notes', label: '旅途記事', icon: BookOpen },
];

export function BottomNav({ activeTab, onSelect }: BottomNavProps) {
  return (
    <nav
      aria-label="主導覽列"
      className="fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-sea-foam/60 pb-safe"
    >
      <div className="max-w-2xl mx-auto grid grid-cols-4 h-16 px-2">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelect(id)}
              aria-current={isActive ? 'page' : undefined}
              className="flex flex-col items-center justify-center gap-1 relative transition"
            >
              <span
                className={`px-3.5 py-1 rounded-full transition-colors ${
                  isActive ? 'bg-sea-foam text-net-blue' : 'text-sand-ink'
                }`}
              >
                <Icon className="w-5 h-5" strokeWidth={isActive ? 2.2 : 1.8} />
              </span>
              <span
                className={`text-[11px] transition-colors ${
                  isActive ? 'text-net-blue font-semibold' : 'text-sand-ink font-medium'
                }`}
              >
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
