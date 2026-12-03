import { useEffect, useMemo, useState } from 'react';
import { type Chord, type Key, chordToString, keyName, mod12, parseKey, transposeChord, transposeKey } from './music/theory';
import { type SheetLine, chordSequence, parseSheet, unknownTokens } from './music/sheet';
import { analyzeIssues, detectKey, suggestHarmony, type Issue, type Suggestion } from './music/analysis';
import type { Song } from './state/store';

// ---------------------------------------------------------------- roteador (hash)

export interface Route {
  path: string[];
  query: URLSearchParams;
}

function readRoute(): Route {
  const h = location.hash.replace(/^#\/?/, '');
  const [p, q = ''] = h.split('?');
  return { path: p.split('/').filter(Boolean).map(decodeURIComponent), query: new URLSearchParams(q) };
}

export function useRoute(): Route {
  const [r, setR] = useState(readRoute);
  useEffect(() => {
    const on = () => {
      setR(readRoute());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return r;
}

export const go = (path: string) => {
  location.hash = '#/' + path.replace(/^\//, '');
};

// ---------------------------------------------------------------- análise da música

export interface SongModel {
  lines: SheetLine[];
  seq: Chord[];
  unknown: string[];
  declaredKey: Key | null;
  detectedKey: Key | null;
  key: Key; // tom de referência (informado ou detectado)
}

export function buildSongModel(song: Pick<Song, 'content' | 'key'>): SongModel {
  const lines = parseSheet(song.content);
  const seq = chordSequence(lines);
  const declaredKey = parseKey(song.key);
  const detectedKey = detectKey(seq);
  return {
    lines,
    seq,
    unknown: unknownTokens(lines),
    declaredKey,
    detectedKey,
    key: declaredKey ?? detectedKey ?? { tonic: 0, minor: false },
  };
}

export function useSongModel(song: Pick<Song, 'content' | 'key'> | undefined): SongModel | null {
  return useMemo(() => (song ? buildSongModel(song) : null), [song?.content, song?.key]);
}

/** Semitons para ir do tom original ao tom alvo. */
export function semisBetween(from: Key, to: Key): number {
  return mod12(to.tonic - from.tonic);
}

/** Converte um acorde do tom original para exibição no tom alvo. */
export function displayChord(c: Chord, semis: number, target: Key): string {
  return chordToString(transposeChord(c, semis, target));
}

export function targetKeyFor(model: SongModel, wanted: string | undefined): Key {
  const k = parseKey(wanted);
  if (!k) return model.key;
  // mantém o modo (maior/menor) da música
  return { tonic: k.tonic, minor: model.key.minor };
}

export { keyName };

export function formatDate(iso: string): string {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

export function download(filename: string, content: string, type = 'application/json') {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ---------------------------------------------------------------- análise no tom exibido


export interface Analysis {
  issues: Issue[];
  suggestions: Suggestion[];
  /** texto do acorde exibido -> texto original na cifra */
  toOriginal: (shown: string) => string;
  /** acorde (no tom exibido) -> texto equivalente no tom original */
  fixToOriginal: (c: Chord) => string;
  flagged: Set<string>; // textos originais com apontamento (erro/atenção)
}

export function analyze(model: SongModel, semis: number, target: Key): Analysis {
  const map = new Map<string, string>();
  const seq = model.seq.map((c) => {
    const t = semis === 0 ? c : transposeChord(c, semis, target);
    map.set(chordToString(t), chordToString(c));
    return t;
  });
  const detected = model.declaredKey && model.detectedKey ? transposeKey(model.detectedKey, semis) : null;
  const issues = analyzeIssues(seq, target, model.unknown, detected);
  const toOriginal = (s: string) => map.get(s) ?? s;
  const flagged = new Set<string>();
  for (const i of issues) if (i.severity !== 'info' && i.chordText) flagged.add(toOriginal(i.chordText));
  return {
    issues,
    suggestions: suggestHarmony(seq, target),
    toOriginal,
    fixToOriginal: (c) => chordToString(semis === 0 ? c : transposeChord(c, -semis, model.key)),
    flagged,
  };
}

/** Repertório do próximo culto (hoje ou futuro mais próximo); senão o mais recente. */
export function upcomingSetlist<T extends { date: string; items: unknown[] }>(lists: T[]): T | undefined {
  const today = new Date();
  const iso = new Date(today.getTime() - today.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const withSongs = lists.filter((l) => l.items.length);
  const future = withSongs.filter((l) => l.date >= iso).sort((a, b) => a.date.localeCompare(b.date));
  return future[0] ?? [...withSongs].sort((a, b) => b.date.localeCompare(a.date))[0];
}

/** "hoje", "amanhã", "domingo, 07/12"… */
export function friendlyDate(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso + 'T12:00:00');
  const today = new Date();
  today.setHours(12, 0, 0, 0);
  const diff = Math.round((d.getTime() - today.getTime()) / 86400000);
  if (diff === 0) return 'hoje';
  if (diff === 1) return 'amanhã';
  if (diff === -1) return 'ontem';
  const wd = d.toLocaleDateString('pt-BR', { weekday: 'long' });
  return `${diff > 0 && diff < 7 ? wd + ', ' : ''}${formatDate(iso).slice(0, 5)}`;
}

// ---------------------------------------------------------------- compartilhar para o app (Android)

const SHARED_KEY = 'cifraux:shared';

/**
 * Quando o app instalado recebe um "Compartilhar" de outro app (manifest share_target),
 * ele abre com ?title=&text=&url= — guardamos o texto e abrimos o editor.
 */
export function captureShareTarget() {
  const p = new URLSearchParams(location.search);
  const text = [p.get('text'), p.get('url')].filter(Boolean).join('\n');
  if (!p.has('text') && !p.has('url') && !p.has('title')) return;
  try {
    sessionStorage.setItem(SHARED_KEY, text);
  } catch {
    /* ignore */
  }
  const title = p.get('title') ?? '';
  history.replaceState(null, '', location.pathname + `#/editar/nova${title ? `?titulo=${encodeURIComponent(title)}` : ''}`);
}

export function takeShared(): string {
  try {
    return sessionStorage.getItem(SHARED_KEY) ?? '';
  } catch {
    return '';
  }
}

export function clearShared() {
  try {
    sessionStorage.removeItem(SHARED_KEY);
  } catch {
    /* ignore */
  }
}
