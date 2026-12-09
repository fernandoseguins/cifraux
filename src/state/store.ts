// Armazenamento local (funciona offline). Tudo fica no navegador do aparelho.

import { useSyncExternalStore } from 'react';
import { DEMO_SONGS } from './demo';

export interface Song {
  id: string;
  title: string;
  artist: string;
  key: string; // tom original da cifra (ex.: "G", "Em"). Vazio = detectar
  bpm?: number;
  timeSig?: string; // "4/4", "3/4", "6/8"
  tags?: string[]; // categorias: Adoração, Celebração, Ceia…
  singerKeys?: Record<string, string>; // tom de cada ministro/cantor: { "Ana": "A" }
  lastPlayed?: number; // última vez usada no modo culto
  demo?: boolean; // música de exemplo (não é enviada para a banda)
  content: string;
  notes?: string;
  source?: string; // link do site de onde a cifra foi importada
  updatedAt: number;
}

export interface SetItem {
  id: string;
  songId: string;
  key?: string; // tom em que será tocada no culto
  capo?: number;
  notes?: string; // ex.: "repetir refrão 2x", "só voz e violão"
}

export interface Setlist {
  id: string;
  name: string;
  date: string; // AAAA-MM-DD
  leader?: string; // ministro(a) do louvor — usa os tons dele(a)
  items: SetItem[];
  notes?: string;
  updatedAt: number;
}

export interface Settings {
  fontSize: number;
  notation: 'cifra' | 'graus' | 'nashville';
  theme: 'auto' | 'claro' | 'escuro';
  view: 'completo' | 'acordes' | 'letra';
  columns: boolean; // 2 colunas no modo culto (tablet/paisagem)
}

export type ViewMode = Settings['view'];

export interface State {
  songs: Song[];
  setlists: Setlist[];
  settings: Settings;
}

const STORAGE_KEY = 'cifraux:v1';
const DEFAULT_SETTINGS: Settings = { fontSize: 17, notation: 'cifra', theme: 'auto', view: 'completo', columns: false };

export const TAG_SUGGESTIONS = ['Adoração', 'Celebração', 'Ceia', 'Ofertório', 'Abertura', 'Hino', 'Batismo', 'Natal', 'Páscoa', 'Infantil'];

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

function load(): State {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const s = JSON.parse(raw) as Partial<State>;
      return {
        songs: s.songs ?? [],
        setlists: s.setlists ?? [],
        settings: { ...DEFAULT_SETTINGS, ...(s.settings ?? {}) },
      };
    }
  } catch {
    /* sem armazenamento disponível */
  }
  return { songs: DEMO_SONGS.map((s) => ({ ...s, demo: true, id: uid(), updatedAt: Date.now() })), setlists: [], settings: DEFAULT_SETTINGS };
}

let state: State = load();
const listeners = new Set<() => void>();

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* armazenamento cheio ou bloqueado */
  }
}

function set(next: State) {
  state = next;
  save();
  listeners.forEach((l) => l());
}

/** Observa qualquer mudança no estado (usado pela sincronização). */
export function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useStore(): State {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );
}

export const actions = {
  saveSong(song: Song) {
    const exists = state.songs.some((s) => s.id === song.id);
    const updated = { ...song, demo: undefined, updatedAt: Date.now() };
    set({ ...state, songs: exists ? state.songs.map((s) => (s.id === song.id ? updated : s)) : [...state.songs, updated] });
  },
  markPlayed(id: string) {
    set({ ...state, songs: state.songs.map((s) => (s.id === id ? { ...s, lastPlayed: Date.now() } : s)) });
  },
  /** Restaura um estado anterior (usado pelo "Desfazer"). */
  restore(prev: State) {
    // o que voltou ganha data nova, para a banda também receber o "desfazer"
    const now = Date.now();
    const bump = <T extends { id: string; updatedAt: number }>(old: T[], cur: T[]) => {
      const c = new Map(cur.map((x) => [x.id, x]));
      return old.map((x) => (c.get(x.id) === x ? x : { ...x, updatedAt: now }));
    };
    set({ ...prev, songs: bump(prev.songs, state.songs), setlists: bump(prev.setlists, state.setlists) });
  },
  snapshot(): State {
    return state;
  },
  deleteSong(id: string) {
    set({
      ...state,
      songs: state.songs.filter((s) => s.id !== id),
      setlists: state.setlists.map((l) => ({ ...l, items: l.items.filter((i) => i.songId !== id) })),
    });
  },
  saveSetlist(list: Setlist) {
    const exists = state.setlists.some((s) => s.id === list.id);
    const updated = { ...list, updatedAt: Date.now() };
    set({
      ...state,
      setlists: exists ? state.setlists.map((s) => (s.id === list.id ? updated : s)) : [...state.setlists, updated],
    });
  },
  deleteSetlist(id: string) {
    set({ ...state, setlists: state.setlists.filter((s) => s.id !== id) });
  },
  /** Aplica mudanças vindas da banda (sincronização) sem alterar as datas. */
  applyRemote(r: { songs?: Song[]; deleteSongs?: string[]; setlists?: Setlist[]; deleteSetlists?: string[] }) {
    let songs = state.songs;
    let setlists = state.setlists;
    if (r.songs?.length || r.deleteSongs?.length) {
      const map = new Map(songs.map((s) => [s.id, s]));
      for (const s of r.songs ?? []) map.set(s.id, { ...s, lastPlayed: map.get(s.id)?.lastPlayed ?? s.lastPlayed });
      for (const id of r.deleteSongs ?? []) map.delete(id);
      songs = [...map.values()];
    }
    if (r.setlists?.length || r.deleteSetlists?.length) {
      const map = new Map(setlists.map((s) => [s.id, s]));
      for (const l of r.setlists ?? []) map.set(l.id, l);
      for (const id of r.deleteSetlists ?? []) map.delete(id);
      setlists = [...map.values()];
    }
    if (songs !== state.songs || setlists !== state.setlists) set({ ...state, songs, setlists });
  },
  updateSettings(patch: Partial<Settings>) {
    set({ ...state, settings: { ...state.settings, ...patch } });
  },
  exportBackup(): string {
    return JSON.stringify({ app: 'cifraux', version: 1, exportedAt: new Date().toISOString(), ...state }, null, 2);
  },
  /** Recebe músicas/repertório compartilhados por link. Músicas com o mesmo id são atualizadas. */
  importShared(songs: Song[], setlist?: Setlist) {
    const map = new Map(state.songs.map((s) => [s.id, s]));
    for (const s of songs) map.set(s.id, { ...s, updatedAt: Date.now() });
    const lists = setlist
      ? [...state.setlists.filter((l) => l.id !== setlist.id), { ...setlist, updatedAt: Date.now() }]
      : state.setlists;
    set({ ...state, songs: [...map.values()], setlists: lists });
  },
  importBackup(json: string): { songs: number; setlists: number } {
    const data = JSON.parse(json) as Partial<State>;
    if (!Array.isArray(data.songs)) throw new Error('Arquivo inválido: não contém músicas.');
    const songs = new Map(state.songs.map((s) => [s.id, s]));
    for (const s of data.songs) if (s && s.id && typeof s.content === 'string') songs.set(s.id, s);
    const lists = new Map(state.setlists.map((s) => [s.id, s]));
    for (const l of data.setlists ?? []) if (l && l.id) lists.set(l.id, l);
    set({ ...state, songs: [...songs.values()], setlists: [...lists.values()] });
    return { songs: data.songs.length, setlists: data.setlists?.length ?? 0 };
  },
};
