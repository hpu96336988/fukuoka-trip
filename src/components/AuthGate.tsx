import { LogOut, ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { isFirebaseConfigured } from '../lib/firebase';

export function AuthGate({ children }: { children: React.ReactNode }) {
  const {
    user,
    loading,
    verifyingAccess,
    accessDenied,
    authError,
    signInWithGoogle,
    signInWithGoogleRedirect,
    signOutUser,
  } = useAuth();
  const [signingIn, setSigningIn] = useState(false);

  const handleSignIn = async () => {
    setSigningIn(true);
    try {
      await signInWithGoogle();
    } finally {
      setSigningIn(false);
    }
  };

  if (loading || verifyingAccess) {
    return (
      <div className="min-h-[100dvh] bg-canvas flex flex-col items-center justify-center px-6">
        <img
          src="./favicon.svg"
          alt="CoTrip"
          className="w-16 h-16 rounded-2xl shadow-float mb-4 animate-pulse"
        />
        <p className="text-sm text-sand-ink tracking-wide">
          {verifyingAccess ? '正在確認旅伴存取權限...' : '正在載入 CoTrip 共編行程...'}
        </p>
      </div>
    );
  }

  if (!isFirebaseConfigured) {
    return (
      <div className="min-h-[100dvh] bg-canvas flex items-center justify-center px-6">
        <div className="w-full max-w-sm bg-white rounded-3xl p-7 shadow-card border border-sea-foam/60 text-center">
          <div className="w-12 h-12 rounded-2xl bg-terracotta/15 text-terracotta-ink flex items-center justify-center mx-auto mb-4">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h1 className="text-lg font-semibold text-rock-dark mb-2">尚未設定 Firebase 金鑰</h1>
          <p className="text-sm text-sand-ink leading-relaxed">
            請確認本機{' '}
            <code className="px-1.5 py-0.5 rounded bg-sea-foam/60 text-net-blue text-xs">.env</code>{' '}
            或 GitHub Repository Secrets 已填入完整的{' '}
            <code className="text-xs">VITE_FIREBASE_*</code> 環境變數。
          </p>
        </div>
      </div>
    );
  }

  if (user && accessDenied) {
    return (
      <div className="min-h-[100dvh] bg-canvas flex items-center justify-center px-6">
        <div className="w-full max-w-sm bg-white rounded-3xl p-7 shadow-card border border-sea-foam/60 text-center">
          <div className="w-14 h-14 rounded-2xl bg-terracotta/15 text-terracotta-ink flex items-center justify-center mx-auto mb-4">
            <ShieldAlert className="w-7 h-7" />
          </div>
          <h1 className="text-xl font-semibold text-rock-dark mb-2">無權限存取此行程</h1>
          <p className="text-sm text-sand-ink leading-relaxed mb-4">
            目前登入帳號不在 CoTrip 的白名單內，請確認是否使用正確的 Google 帳號。
          </p>
          <div className="bg-canvas rounded-xl px-3.5 py-2.5 text-xs text-rock-dark mb-6 break-all">
            {user.email}
          </div>
          <button
            type="button"
            onClick={() => void signOutUser()}
            className="w-full py-3 px-4 rounded-2xl bg-net-blue text-white text-sm font-medium flex items-center justify-center gap-2 hover:opacity-95 active:scale-[0.99] transition"
          >
            <LogOut className="w-4 h-4" />
            切換其他 Google 帳號
          </button>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-[100dvh] bg-canvas relative overflow-hidden flex flex-col items-center justify-center px-6 py-10">
        {/* Soft Beachcombing decorative backdrop */}
        <div className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full bg-sea-foam/60 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-24 w-72 h-72 rounded-full bg-shell-purple/30 blur-3xl" />

        <div className="relative w-full max-w-sm bg-white/95 backdrop-blur rounded-[28px] p-8 shadow-card border border-sea-foam/60 text-center animate-pop-in">
          {/* Brand Beachcombing Shell & Wave Emblem */}
          <img
            src="./favicon.svg"
            alt="CoTrip 標誌"
            className="w-16 h-16 mx-auto mb-5 rounded-2xl shadow-float"
          />

          <p className="text-[11px] uppercase tracking-[0.26em] text-sea-ink font-semibold mb-1.5">
            BEACHCOMBING · TRAVEL
          </p>
          <h1 className="text-2xl font-bold text-rock-dark tracking-tight mb-2">CoTrip</h1>
          <p className="text-sm text-sand-ink leading-relaxed mb-7">
            海邊拾貝系・雙人自由行即時共編手冊
            <br />
            地圖行程、行前清單、分帳記帳與離線記事
          </p>

          {authError && (
            <div className="mb-4 px-3.5 py-2.5 rounded-xl bg-terracotta/12 text-terracotta-ink text-xs text-left leading-relaxed">
              {authError}
            </div>
          )}

          <button
            type="button"
            disabled={signingIn}
            onClick={() => void handleSignIn()}
            className="w-full py-3.5 px-5 rounded-2xl bg-net-blue text-white text-sm font-medium flex items-center justify-center gap-3 shadow-float hover:bg-net-blue/95 active:scale-[0.99] transition disabled:opacity-60"
          >
            <span className="w-5 h-5 rounded-full bg-white flex items-center justify-center shrink-0">
              <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.44 1.14-4.06 1.14-3.12 0-5.77-2.11-6.71-4.95H1.29v3.09A12 12 0 0 0 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.29 14.28A7.2 7.2 0 0 1 4.91 12c0-.79.14-1.56.38-2.28V6.63H1.29A12 12 0 0 0 0 12c0 1.94.46 3.77 1.29 5.37l4-3.09Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.77c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.29 6.63l4 3.09c.94-2.84 3.59-4.95 6.71-4.95Z"
                />
              </svg>
            </span>
            {signingIn ? '登入中...' : '使用 Google 帳號登入'}
          </button>

          <button
            type="button"
            disabled={signingIn}
            onClick={() => void signInWithGoogleRedirect()}
            className="mt-3 text-xs text-sea-ink hover:text-net-blue underline underline-offset-4 transition disabled:opacity-50"
          >
            彈窗異常？改用重新導向方式登入
          </button>

          <p className="mt-4 text-[11px] text-sand-ink">
            僅授權白名單旅伴存取・支援離線快取瀏覽
          </p>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
