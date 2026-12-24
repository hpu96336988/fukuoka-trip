import {
  addDoc,
  collection,
  deleteDoc,
  deleteField,
  doc,
  onSnapshot,
  updateDoc,
  writeBatch,
  type DocumentData,
  type FirestoreError,
} from 'firebase/firestore';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { db } from '../lib/firebase';

export type CollectionName =
  | 'places'
  | 'itinerary'
  | 'itineraryPlans'
  | 'checklists'
  | 'expenses'
  | 'shopping'
  | 'notes';

function prepareCreatePayload<T extends Record<string, unknown>>(obj: T): DocumentData {
  const cleaned: DocumentData = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value !== undefined) {
      cleaned[key] = value;
    }
  }
  return cleaned;
}

function prepareUpdatePayload<T extends Record<string, unknown>>(obj: T): DocumentData {
  const payload: DocumentData = {};
  for (const [key, value] of Object.entries(obj)) {
    payload[key] = value === undefined ? deleteField() : value;
  }
  return payload;
}

export function useFirestoreCollection<T extends { id: string }>(
  collectionName: CollectionName,
  sortFn?: (a: T, b: T) => number
) {
  const { user, accessDenied, verifyingAccess, markAccessDenied } = useAuth();
  const [items, setItems] = useState<T[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const sortFnRef = useRef(sortFn);
  useEffect(() => {
    sortFnRef.current = sortFn;
  }, [sortFn]);

  const userUid = user?.uid;

  useEffect(() => {
    if (!userUid || !db || accessDenied || verifyingAccess) {
      setItems([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const colRef = collection(db, collectionName);

    const unsubscribe = onSnapshot(
      colRef,
      (snapshot) => {
        const nextItems = snapshot.docs.map((docSnap) => ({
          ...(docSnap.data() as Omit<T, 'id'>),
          id: docSnap.id,
        })) as T[];

        if (sortFnRef.current) {
          nextItems.sort(sortFnRef.current);
        }
        setItems(nextItems);
        setError(null);
        setLoading(false);
      },
      (err: FirestoreError) => {
        if (err.code === 'permission-denied') {
          markAccessDenied();
        } else {
          setError(err.message);
        }
        setLoading(false);
      }
    );

    return unsubscribe;
  }, [userUid, accessDenied, verifyingAccess, collectionName, markAccessDenied]);

  const addItem = useCallback(
    async (data: Omit<T, 'id'>): Promise<string | null> => {
      if (!db) return null;
      const docRef = await addDoc(
        collection(db, collectionName),
        prepareCreatePayload(data as Record<string, unknown>)
      );
      return docRef.id;
    },
    [collectionName]
  );

  const batchAddItems = useCallback(
    async (entries: Omit<T, 'id'>[]): Promise<number> => {
      if (!db || entries.length === 0) return 0;
      const colRef = collection(db, collectionName);
      // Firestore writeBatch limit is 500 operations per batch
      const CHUNK = 400;
      let count = 0;
      for (let i = 0; i < entries.length; i += CHUNK) {
        const slice = entries.slice(i, i + CHUNK);
        const batch = writeBatch(db);
        for (const item of slice) {
          const ref = doc(colRef);
          batch.set(ref, prepareCreatePayload(item as Record<string, unknown>));
        }
        await batch.commit();
        count += slice.length;
      }
      return count;
    },
    [collectionName]
  );

  const batchUpdateItems = useCallback(
    async (
      updates: { id: string; data: Partial<Omit<T, 'id'>> }[]
    ): Promise<number> => {
      if (!db || updates.length === 0) return 0;
      const CHUNK = 400;
      let count = 0;
      for (let i = 0; i < updates.length; i += CHUNK) {
        const slice = updates.slice(i, i + CHUNK);
        const batch = writeBatch(db);
        for (const entry of slice) {
          batch.update(
            doc(db, collectionName, entry.id),
            prepareUpdatePayload(entry.data as Record<string, unknown>)
          );
        }
        await batch.commit();
        count += slice.length;
      }
      return count;
    },
    [collectionName]
  );

  const updateItem = useCallback(
    async (id: string, data: Partial<Omit<T, 'id'>>) => {
      if (!db) return;
      await updateDoc(
        doc(db, collectionName, id),
        prepareUpdatePayload(data as Record<string, unknown>)
      );
    },
    [collectionName]
  );

  const deleteItem = useCallback(
    async (id: string) => {
      if (!db) return;
      await deleteDoc(doc(db, collectionName, id));
    },
    [collectionName]
  );

  return {
    items,
    loading,
    error,
    addItem,
    batchAddItems,
    batchUpdateItems,
    updateItem,
    deleteItem,
  };
}
