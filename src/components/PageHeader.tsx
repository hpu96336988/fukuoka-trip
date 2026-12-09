import { Settings } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useUi } from '../contexts/UiContext';

interface PageHeaderProps {
  title: string;
  subtitle: string;
}

export function PageHeader({ title, subtitle }: PageHeaderProps) {
  const { user, members } = useAuth();
  const { openSettings } = useUi();

  const currentMember = members.find((m) => m.uid === user?.uid);
  const displayName =
    currentMember?.displayName?.trim() ||
    user?.displayName?.trim() ||
    user?.email?.split('@')[0] ||
    '旅伴';

  return (
    <header className="sticky top-0 z-30 bg-canvas/92 backdrop-blur-md border-b border-sea-foam/50 pt-safe">
      <div className="max-w-2xl mx-auto px-4 py-3 pr-16 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-lg font-bold text-rock-dark tracking-tight truncate">{title}</h1>
          <p className="text-xs text-sand-ink truncate">{subtitle}</p>
        </div>

        <button
          type="button"
          onClick={() => openSettings()}
          aria-label="開啟設定與帳號管理"
          title="設定"
          className="shrink-0 flex items-center gap-1.5 pl-1.5 pr-2.5 py-1.5 rounded-full bg-white border border-sea-foam/70 text-xs font-medium text-rock-dark hover:border-net-blue/40 shadow-sm transition"
        >
          {user?.photoURL ? (
            <img
              src={user.photoURL}
              alt={displayName}
              className="w-5 h-5 rounded-full object-cover"
            />
          ) : (
            <span className="w-5 h-5 rounded-full bg-sea-foam text-net-blue font-bold text-[10px] flex items-center justify-center">
              {displayName.slice(0, 1)}
            </span>
          )}
          <Settings className="w-3.5 h-3.5 text-net-blue" />
        </button>
      </div>
    </header>
  );
}
