import { initializeApp } from 'firebase/app';
import {
  getDatabase,
  ref,
  push,
  onValue,
  off,
  remove,
  query,
  limitToLast,
  Database,
} from 'firebase/database';
import { nanoid } from 'nanoid';

import type { CuePayload, StageCue, StageTransport } from '@/src/types/cues';

const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  databaseURL: process.env.EXPO_PUBLIC_FIREBASE_DATABASE_URL,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
};

const isFirebaseConfigured = Object.values(firebaseConfig).every((value) => Boolean(value));

type Listener = (cues: StageCue[]) => void;

const createFirebaseTransport = (): StageTransport => {
  const app = initializeApp(firebaseConfig);
  const database = getDatabase(app);

  return {
    subscribe: (showCode, listener) => subscribeToFirebase(database, showCode, listener),
    publish: (showCode, payload) => sendToFirebase(database, showCode, payload),
    clear: (showCode) => remove(ref(database, `shows/${showCode}`)),
  };
};

const subscribeToFirebase = (database: Database, showCode: string, listener: Listener) => {
  const cuesRef = query(ref(database, `shows/${showCode}/cues`), limitToLast(20));
  const handler = (snapshot: any) => {
    const raw = snapshot?.val() ?? {};
    const cues: StageCue[] = Object.entries(raw)
      .map(([key, value]) => ({
        id: key,
        ...(value as CuePayload),
      }))
      .sort((a, b) => a.createdAt - b.createdAt);
    listener(cues);
  };
  onValue(cuesRef, handler);
  return () => off(cuesRef, 'value', handler);
};

const sendToFirebase = async (database: Database, showCode: string, payload: CuePayload) => {
  const cueRef = ref(database, `shows/${showCode}/cues`);
  await push(cueRef, payload);
};

const createInMemoryTransport = (): StageTransport => {
  const cueStore = new Map<string, StageCue[]>();
  const listeners = new Map<string, Set<Listener>>();

  const emit = (showCode: string) => {
    const currentCues = cueStore.get(showCode) ?? [];
    listeners.get(showCode)?.forEach((listener) => listener([...currentCues]));
  };

  const subscribe = (showCode: string, listener: Listener) => {
    const normalized = showCode;
    if (!listeners.has(normalized)) {
      listeners.set(normalized, new Set());
    }
    listeners.get(normalized)!.add(listener);
    emit(normalized);
    return () => {
      const bucket = listeners.get(normalized);
      bucket?.delete(listener);
    };
  };

  const publish = async (showCode: string, payload: CuePayload) => {
    const normalized = showCode;
    const existing = cueStore.get(normalized) ?? [];
    cueStore.set(normalized, [...existing, { ...payload, id: nanoid(8) }]);
    emit(normalized);
  };

  const clear = async (showCode: string) => {
    cueStore.delete(showCode);
    emit(showCode);
  };

  return { subscribe, publish, clear };
};

export const stageTransport: StageTransport = isFirebaseConfigured
  ? createFirebaseTransport()
  : createInMemoryTransport();

export const isRealtimeSyncEnabled = isFirebaseConfigured;

