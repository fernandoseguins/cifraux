// Banda conectada: sincroniza músicas e repertórios entre os celulares e permite
// que um "líder" conduza o culto (os outros seguem a mesma música e a mesma rolagem).
//
// Firestore:
//   rooms/{código}                 { name, createdAt }
//   rooms/{código}/songs/{id}      Song (ou { deleted: true, updatedAt })
//   rooms/{código}/setlists/{id}   Setlist (ou { deleted: true, updatedAt })
//   rooms/{código}/live/now        LiveState
//
// O SDK do Firebase só é carregado quando a banda é usada.

import { useSyncExternalStore } from 'react';
import type { Firestore, Unsubscribe } from 'firebase/firestore';
import { EMULATOR, FIREBASE_CONFIG } from './firebaseConfig';
import { actions, type Setlist, type Song, subscribe } from './store';

export interface Band {
  code: string;
  name: string;
}

export interface LiveState {
  by: string; // aparelho do líder
  name: string; // nome do líder
  setlistId: string;
  index: number;
  line: number; // linha da cifra no topo da tela do líder
  at: number;
  ended?: boolean;
}

export interface SyncState {
  band: Band | null;
  status: 'off' | 'connecting' | 'online' | 'offline' | 'error';
  error?: string;
  live: LiveState | null;
  leading: boolean;
  following: boolean;
  me: string; // nome desta pessoa
}

export const syncAvailable = !!FIREBASE_CONFIG;

const BAND_KEY = 'cifraux:band';
const DEVICE_KEY = 'cifraux:device';
const NAME_KEY = 'cifraux:me';

function read(key: string): string {
  try {
    return localStorage.getItem(key) ?? '';
  } catch {
    return '';
  }
}
function write(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    /* ignore */
  }
}

export const deviceId = (() => {
  let id = read(DEVICE_KEY);
  if (!id) {
    id = Math.random().toString(36).slice(2, 12);
    write(DEVICE_KEY, id);
  }
  return id;
})();

function loadBand(): Band | null {
  try {
    const b = JSON.parse(read(BAND_KEY) || 'null') as Band | null;
    return b?.code ? b : null;
  } catch {
    return null;
  }
}

let st: SyncState = { band: loadBand(), status: 'off', live: null, leading: false, following: false, me: read(NAME_KEY) };
const listeners = new Set<() => void>();
function setSt(patch: Partial<SyncState>) {
  st = { ...st, ...patch };
  listeners.forEach((l) => l());
}

export function useSync(): SyncState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => st,
  );
}

export function getSync() {
  return st;
}

// ---------------------------------------------------------------- Firebase (carregado sob demanda)

type FS = typeof import('firebase/firestore');
let fsp: Promise<{ F: FS; db: Firestore }> | null = null;

function firebase() {
  if (!FIREBASE_CONFIG) return Promise.reject(new Error('Sincronização ainda não configurada.'));
  fsp ??= (async () => {
    const [{ initializeApp }, F] = await Promise.all([import('firebase/app'), import('firebase/firestore')]);
    const app = initializeApp(FIREBASE_CONFIG!);
    let db: Firestore;
    try {
      db = F.initializeFirestore(app, {
        ignoreUndefinedProperties: true,
        localCache: EMULATOR ? F.memoryLocalCache() : F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }),
      });
    } catch {
      db = F.initializeFirestore(app, { ignoreUndefinedProperties: true });
    }
    if (EMULATOR) {
      const [host, port] = EMULATOR.split(':');
      F.connectFirestoreEmulator(db, host, Number(port));
    }
    return { F, db };
  })();
  return fsp;
}

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function newCode(): string {
  const r = crypto.getRandomValues(new Uint8Array(6));
  return [...r].map((n) => ALPHABET[n % ALPHABET.length]).join('');
}

export function normalizeCode(s: string): string {
  return s.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}

export function bandLink(code: string): string {
  return `${location.origin}${location.pathname}#/banda?entrar=${code}`;
}

export function setMyName(name: string) {
  write(NAME_KEY, name.trim());
  setSt({ me: name.trim() });
}

// ---------------------------------------------------------------- criar / entrar / sair

export async function createBand(name: string): Promise<Band> {
  const { F, db } = await firebase();
  const band = { code: newCode(), name: name.trim() || 'Minha banda' };
  await F.setDoc(F.doc(db, 'rooms', band.code), { name: band.name, createdAt: Date.now() });
  connect(band);
  return band;
}

export async function joinBand(code: string): Promise<Band> {
  const { F, db } = await firebase();
  const c = normalizeCode(code);
  if (c.length !== 6) throw new Error('O código tem 6 letras/números.');
  const snap = await F.getDoc(F.doc(db, 'rooms', c));
  if (!snap.exists()) throw new Error('Banda não encontrada. Confira o código.');
  const band = { code: c, name: String(snap.data().name ?? 'Banda') };
  connect(band);
  return band;
}

export function leaveBand() {
  if (st.leading) stopLeading();
  disconnect();
  write(BAND_KEY, null);
  setSt({ band: null, status: 'off', live: null, leading: false, following: false });
}

// ---------------------------------------------------------------- sincronização de músicas e repertórios

interface Known {
  u: number; // updatedAt no servidor
  d: boolean; // apagado no servidor
}

let unsubs: (Unsubscribe | (() => void))[] = [];

function disconnect() {
  unsubs.forEach((u) => u());
  unsubs = [];
}

function clean<T extends object>(o: T, drop: string[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(o)) if (v !== undefined && !drop.includes(k)) out[k] = v;
  return out;
}

function connect(band: Band) {
  disconnect();
  write(BAND_KEY, JSON.stringify(band));
  setSt({ band, status: 'connecting', error: undefined });
  let cancelled = false;
  unsubs.push(() => (cancelled = true));

  firebase()
    .then(({ F, db }) => {
      if (cancelled) return;
      const room = F.doc(db, 'rooms', band.code);
      const known = { songs: new Map<string, Known>(), setlists: new Map<string, Known>() };
      const ready = { songs: false, setlists: false };

      const onError = (e: Error) => setSt({ status: 'error', error: e.message });

      // servidor → aparelho
      const listen = (col: 'songs' | 'setlists') =>
        F.onSnapshot(
          F.collection(room, col),
          { includeMetadataChanges: true },
          (snap) => {
            const local = new Map<string, { updatedAt: number }>(
              (col === 'songs' ? actions.snapshot().songs : actions.snapshot().setlists).map((x) => [x.id, x]),
            );
            const ups: (Song | Setlist)[] = [];
            const dels: string[] = [];
            for (const ch of snap.docChanges()) {
              if (ch.type === 'removed') continue;
              const data = ch.doc.data() as (Song | Setlist) & { deleted?: boolean };
              const id = ch.doc.id;
              const u = Number(data.updatedAt) || 0;
              known[col].set(id, { u, d: !!data.deleted });
              const mine = local.get(id);
              if (data.deleted) {
                if (mine && mine.updatedAt <= u) dels.push(id);
              } else if (!mine || mine.updatedAt < u) {
                ups.push({ ...data, id } as Song | Setlist);
              }
            }
            if (col === 'songs') actions.applyRemote({ songs: ups as Song[], deleteSongs: dels });
            else actions.applyRemote({ setlists: ups as Setlist[], deleteSetlists: dels });
            ready[col] = true;
            setSt({ status: snap.metadata.fromCache ? 'offline' : 'online', error: undefined });
            if (ready.songs && ready.setlists) schedulePush();
          },
          onError,
        );

      // aparelho → servidor (compara com o que o servidor já tem)
      const pushNow = () => {
        if (!ready.songs || !ready.setlists) return;
        const s = actions.snapshot();
        const now = Date.now();
        const batch = F.writeBatch(db);
        let n = 0;
        const sync = (col: 'songs' | 'setlists', items: (Song | Setlist)[]) => {
          const ids = new Set<string>();
          for (const it of items) {
            if ((it as Song).demo) continue;
            ids.add(it.id);
            const k = known[col].get(it.id);
            if (k && !k.d && it.updatedAt <= k.u) continue;
            // (k.d = apagado no servidor mas existe aqui: foi restaurado com "Desfazer")
            const updatedAt = k?.d ? Math.max(now, k.u + 1) : it.updatedAt;
            batch.set(F.doc(room, col, it.id), clean({ ...it, updatedAt }, ['lastPlayed', 'demo']));
            known[col].set(it.id, { u: updatedAt, d: false });
            n++;
          }
          for (const [id, k] of known[col]) {
            if (k.d || ids.has(id)) continue;
            batch.set(F.doc(room, col, id), { deleted: true, updatedAt: now });
            known[col].set(id, { u: now, d: true });
            n++;
          }
        };
        sync('songs', s.songs);
        sync('setlists', s.setlists);
        if (n) batch.commit().catch(onError);
      };
      let t: ReturnType<typeof setTimeout> | undefined;
      const schedulePush = () => {
        clearTimeout(t);
        t = setTimeout(pushNow, 600);
      };

      unsubs.push(listen('songs'), listen('setlists'), subscribe(schedulePush), () => clearTimeout(t));

      // culto ao vivo
      unsubs.push(
        F.onSnapshot(
          F.doc(room, 'live', 'now'),
          (snap) => setSt({ live: snap.exists() ? (snap.data() as LiveState) : null }),
          onError,
        ),
      );
    })
    .catch((e: Error) => setSt({ status: 'error', error: e.message }));
}

// conecta automaticamente se o aparelho já estava em uma banda
if (st.band && syncAvailable) connect(st.band);

// ---------------------------------------------------------------- culto ao vivo: líder e seguidores

let lastSent = 0;
let pending: Omit<LiveState, 'by' | 'name' | 'at'> | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;

function sendLive(data: Partial<LiveState>) {
  const band = st.band;
  if (!band) return;
  firebase()
    .then(({ F, db }) => F.setDoc(F.doc(db, 'rooms', band.code, 'live', 'now'), { by: deviceId, name: st.me || 'Líder', at: Date.now(), ...data }))
    .catch((e: Error) => setSt({ error: e.message }));
}

/** O líder publica onde está (música e linha). Limitado a ~3 envios por segundo. */
export function publishLive(pos: { setlistId: string; index: number; line: number }) {
  if (!st.leading || !st.band) return;
  pending = pos;
  const wait = Math.max(0, 350 - (Date.now() - lastSent));
  clearTimeout(timer);
  timer = setTimeout(() => {
    if (!pending) return;
    lastSent = Date.now();
    sendLive({ ...pending, ended: false });
    pending = null;
  }, wait);
}

export function startLeading(pos: { setlistId: string; index: number; line: number }) {
  setSt({ leading: true, following: false });
  lastSent = 0;
  publishLive(pos);
}

export function stopLeading() {
  if (!st.leading) return;
  clearTimeout(timer);
  pending = null;
  setSt({ leading: false });
  const l = st.live;
  sendLive({ setlistId: l?.setlistId ?? '', index: l?.index ?? 0, line: 0, ended: true });
}

export function setFollowing(on: boolean) {
  if (on && st.leading) stopLeading();
  setSt({ following: on });
}

/** Há alguém conduzindo agora (e não sou eu)? */
export function activeLeader(s: SyncState): LiveState | null {
  const l = s.live;
  if (!l || l.ended || l.by === deviceId) return null;
  if (Date.now() - l.at > 3 * 3600_000) return null;
  return l;
}
