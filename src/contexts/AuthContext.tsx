import {
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  setDoc,
  updateDoc,
  writeBatch,
  type FirestoreError,
} from 'firebase/firestore';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { auth, db, googleProvider, isFirebaseConfigured } from '../lib/firebase';
import type { ExpenseItem, MemberLocation, TripMember } from '../types';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  verifyingAccess: boolean;
  accessDenied: boolean;
  authError: string | null;
  members: TripMember[];
  signInWithGoogle: () => Promise<void>;
  signInWithGoogleRedirect: () => Promise<void>;
  signOutUser: () => Promise<void>;
  markAccessDenied: () => void;
  addCompanionPlaceholder: (name: string) => Promise<void>;
  renameMember: (uid: string, displayName: string) => Promise<void>;
  removePlaceholderMember: (uid: string) => Promise<void>;
  mergePlaceholderMember: (fromUid: string, toUid: string, toName: string) => Promise<number>;
  updateMyLocation: (location: MemberLocation) => Promise<void>;
  clearMyLocation: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [verifyingAccess, setVerifyingAccess] = useState(false);
  const [accessDenied, setAccessDenied] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [members, setMembers] = useState<TripMember[]>([]);

  const markAccessDenied = useCallback(() => {
    setAccessDenied(true);
  }, []);

  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      setLoading(false);
      return;
    }

    getRedirectResult(auth).catch((error: unknown) => {
      const code = (error as { code?: string })?.code ?? 'unknown';
      const msg = (error as { message?: string })?.message ?? '';
      console.error('[Firebase Redirect Auth Error]', code, msg);
      setAuthError(`重新導向登入失敗（${code}）：請改用無痕視窗或暫時關閉防追蹤／廣告攔截擴充功能。`);
    });

    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      if (firebaseUser) {
        setVerifyingAccess(true);
        setAccessDenied(false);
        setAuthError(null);
      } else {
        setVerifyingAccess(false);
        setAccessDenied(false);
      }
      setLoading(false);
    });

    return unsubscribe;
  }, []);

  // Verify whitelist access FIRST via getDoc & preserve any custom displayName
  useEffect(() => {
    if (!user || !db) {
      setMembers([]);
      setVerifyingAccess(false);
      return;
    }

    let active = true;
    const memberRef = doc(db, 'members', user.uid);
    const fallbackName =
      user.displayName?.trim() || user.email?.split('@')[0] || '旅伴';

    (async () => {
      try {
        const snap = await getDoc(memberRef);
        const existingData = snap.exists() ? (snap.data() as Partial<TripMember>) : null;
        const keptName = existingData?.displayName?.trim() || fallbackName;

        // Read succeeded (from server or offline persistentLocalCache): unblock UI immediately
        if (active) {
          setAccessDenied(false);
          setVerifyingAccess(false);
        }

        // Sync member profile in background so offline startup never deadlocks waiting for server ack
        void setDoc(
          memberRef,
          {
            uid: user.uid,
            displayName: keptName,
            email: user.email ?? '',
            photoURL: user.photoURL ?? '',
            isPlaceholder: false,
            updatedAt: Date.now(),
          },
          { merge: true }
        ).catch((writeErr: unknown) => {
          const fsWriteErr = writeErr as FirestoreError;
          if (active && fsWriteErr.code === 'permission-denied') {
            setAccessDenied(true);
          }
        });
      } catch (err: unknown) {
        const fsErr = err as FirestoreError;
        if (active) {
          if (fsErr.code === 'permission-denied') {
            setAccessDenied(true);
          }
          setVerifyingAccess(false);
        }
      }
    })();

    const unsub = onSnapshot(
      collection(db, 'members'),
      (snap) => {
        const list: TripMember[] = snap.docs.map((d) => {
          const data = d.data() as Partial<TripMember>;
          return {
            uid: data.uid ?? d.id,
            displayName: data.displayName || data.email?.split('@')[0] || '旅伴',
            email: data.email,
            photoURL: data.photoURL,
            isPlaceholder: Boolean(data.isPlaceholder),
            location: data.location,
            updatedAt: data.updatedAt ?? 0,
          };
        });
        list.sort((a, b) => {
          if (a.uid === user.uid) return -1;
          if (b.uid === user.uid) return 1;
          return a.displayName.localeCompare(b.displayName, 'zh-Hant');
        });
        setMembers(list);
      },
      (err: FirestoreError) => {
        if (err.code === 'permission-denied') {
          setAccessDenied(true);
          setVerifyingAccess(false);
        }
      }
    );

    return () => {
      active = false;
      unsub();
    };
  }, [user]);

  const signInWithGoogle = useCallback(async () => {
    if (!auth) {
      setAuthError('尚未設定 Firebase 環境變數，請檢查 .env 檔案。');
      return;
    }
    setAuthError(null);
    setAccessDenied(false);
    try {
      // Rely on onAuthStateChanged to set user + verifyingAccess atomically so MainShell never flashes before whitelist check
      await signInWithPopup(auth, googleProvider);
    } catch (error: unknown) {
      const code = (error as { code?: string })?.code ?? 'unknown';
      const msg = (error as { message?: string })?.message ?? '';
      console.error('[Firebase Popup Auth Error]', code, msg);

      if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
        setAuthError('瀏覽器阻擋了登入彈窗，正在切換為重新導向登入...');
        await signInWithRedirect(auth, googleProvider);
        return;
      }
      if (code === 'auth/popup-closed-by-user') {
        setAuthError(
          `登入視窗已關閉但未收到授權結果（${code}）。若您已選完帳號卻跳回這裡，通常是瀏覽器防追蹤或廣告攔截擴充功能阻擋了跨網域驗證，請點網址列左側鎖頭關閉此網站的「追蹤預防」，或使用無痕視窗測試。`
        );
        return;
      }
      if (code === 'auth/cancelled-popup-request') {
        return;
      }
      setAuthError(`登入失敗（${code}）：${msg || '請稍後再試或確認網域授權設定。'}`);
    }
  }, []);

  const signInWithGoogleRedirect = useCallback(async () => {
    if (!auth) return;
    setAuthError(null);
    setAccessDenied(false);
    try {
      await signInWithRedirect(auth, googleProvider);
    } catch (error: unknown) {
      const code = (error as { code?: string })?.code ?? 'unknown';
      setAuthError(`無法啟動重新導向登入（${code}）。`);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    if (!auth) return;
    await signOut(auth);
    setAccessDenied(false);
    setVerifyingAccess(false);
    setAuthError(null);
  }, []);

  const addCompanionPlaceholder = useCallback(async (name: string) => {
    if (!db || !name.trim()) return;
    const id = `companion-${Date.now()}`;
    await setDoc(doc(db, 'members', id), {
      uid: id,
      displayName: name.trim(),
      isPlaceholder: true,
      updatedAt: Date.now(),
    });
  }, []);

  const renameMember = useCallback(async (uid: string, displayName: string) => {
    if (!db || !displayName.trim()) return;
    await setDoc(
      doc(db, 'members', uid),
      { displayName: displayName.trim(), updatedAt: Date.now() },
      { merge: true }
    );
  }, []);

  const removePlaceholderMember = useCallback(async (uid: string) => {
    if (!db) return;
    await deleteDoc(doc(db, 'members', uid));
  }, []);

  // Migrate all expenses referencing placeholder `fromUid` to real member `toUid`, then delete placeholder
  const mergePlaceholderMember = useCallback(
    async (fromUid: string, toUid: string, toName: string): Promise<number> => {
      if (!db || fromUid === toUid) return 0;
      const snap = await getDocs(collection(db, 'expenses'));

      const updates: {
        ref: (typeof snap.docs)[number]['ref'];
        payload: Record<string, unknown>;
      }[] = [];

      snap.docs.forEach((docSnap) => {
        const exp = docSnap.data() as Omit<ExpenseItem, 'id'>;
        const touchesPayer = exp.paidByUid === fromUid;
        const touchesSplit = Boolean(exp.splits && fromUid in exp.splits);
        if (!touchesPayer && !touchesSplit) return;

        const targetAlreadyInSplit = Boolean(exp.splits && toUid in exp.splits);
        const nextSplits: Record<string, number> = { ...(exp.splits ?? {}) };
        if (touchesSplit) {
          const amt = nextSplits[fromUid] ?? 0;
          delete nextSplits[fromUid];
          nextSplits[toUid] = Number(((nextSplits[toUid] ?? 0) + amt).toFixed(2));
        }

        const payload: Record<string, unknown> = {
          paidByUid: touchesPayer ? toUid : exp.paidByUid,
          paidByName: touchesPayer ? toName : exp.paidByName,
          splits: nextSplits,
        };

        // If merging combined two split entries into one person, shares are no longer equal -> switch to custom
        if (touchesSplit && targetAlreadyInSplit && exp.splitType !== 'custom') {
          payload.splitType = 'custom';
        }

        updates.push({ ref: docSnap.ref, payload });
      });

      // Commit in <=400-op chunks to stay safely below Firestore's 500-op batch limit
      const CHUNK_SIZE = 400;
      if (updates.length === 0) {
        const batch = writeBatch(db);
        batch.delete(doc(db, 'members', fromUid));
        await batch.commit();
        return 0;
      }

      for (let i = 0; i < updates.length; i += CHUNK_SIZE) {
        const slice = updates.slice(i, i + CHUNK_SIZE);
        const isLast = i + CHUNK_SIZE >= updates.length;
        const batch = writeBatch(db);
        slice.forEach(({ ref, payload }) => batch.update(ref, payload));
        if (isLast) {
          batch.delete(doc(db, 'members', fromUid));
        }
        await batch.commit();
      }

      return updates.length;
    },
    []
  );

  const updateMyLocation = useCallback(
    async (location: MemberLocation) => {
      if (!db || !user) return;
      const cleanLocation: Record<string, unknown> = {
        lat: location.lat,
        lng: location.lng,
        isLive: location.isLive,
        updatedAt: location.updatedAt,
      };
      if (typeof location.accuracy === 'number') cleanLocation.accuracy = location.accuracy;
      if (location.statusText?.trim()) cleanLocation.statusText = location.statusText.trim();
      // Replace the `location` map atomically (not deep-merge) so cleared statusText/accuracy are deleted
      await setDoc(
        doc(db, 'members', user.uid),
        {
          location: cleanLocation,
          updatedAt: Date.now(),
        },
        { mergeFields: ['location', 'updatedAt'] }
      );
    },
    [user]
  );

  const clearMyLocation = useCallback(async () => {
    if (!db || !user) return;
    await updateDoc(doc(db, 'members', user.uid), {
      location: deleteField(),
      updatedAt: Date.now(),
    });
  }, [user]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      verifyingAccess,
      accessDenied,
      authError,
      members,
      signInWithGoogle,
      signInWithGoogleRedirect,
      signOutUser,
      markAccessDenied,
      addCompanionPlaceholder,
      renameMember,
      removePlaceholderMember,
      mergePlaceholderMember,
      updateMyLocation,
      clearMyLocation,
    }),
    [
      user,
      loading,
      verifyingAccess,
      accessDenied,
      authError,
      members,
      signInWithGoogle,
      signInWithGoogleRedirect,
      signOutUser,
      markAccessDenied,
      addCompanionPlaceholder,
      renameMember,
      removePlaceholderMember,
      mergePlaceholderMember,
      updateMyLocation,
      clearMyLocation,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
