// Núcleo de teoria musical: notas, tons e acordes.

export const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const FLAT_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const LETTER_PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

export const mod12 = (n: number) => ((n % 12) + 12) % 12;

export function noteToPc(name: string): number | null {
  const m = /^([A-G])([#b]*)$/.exec(name.trim());
  if (!m) return null;
  let pc = LETTER_PC[m[1]];
  for (const acc of m[2]) pc += acc === '#' ? 1 : -1;
  return mod12(pc);
}

export function pcName(pc: number, preferFlats: boolean): string {
  return (preferFlats ? FLAT_NAMES : SHARP_NAMES)[mod12(pc)];
}

// ---------------------------------------------------------------- Tons

export interface Key {
  tonic: number;
  minor: boolean;
}

export const MAJOR_SCALE = [0, 2, 4, 5, 7, 9, 11];
export const MINOR_SCALE = [0, 2, 3, 5, 7, 8, 10];

const MAJOR_FLAT_TONICS = new Set([5, 10, 3, 8, 1]); // F Bb Eb Ab Db
const MINOR_FLAT_TONICS = new Set([2, 7, 0, 5, 10, 3]); // Dm Gm Cm Fm Bbm Ebm

export function keyPrefersFlats(key: Key): boolean {
  return key.minor ? MINOR_FLAT_TONICS.has(key.tonic) : MAJOR_FLAT_TONICS.has(key.tonic);
}

export function keyName(key: Key): string {
  return pcName(key.tonic, keyPrefersFlats(key)) + (key.minor ? 'm' : '');
}

export function parseKey(name: string | undefined | null): Key | null {
  if (!name) return null;
  const m = /^([A-G][#b]?)(m|min)?$/.exec(name.trim());
  if (!m) return null;
  const pc = noteToPc(m[1]);
  if (pc === null) return null;
  return { tonic: pc, minor: !!m[2] };
}

export function transposeKey(key: Key, semis: number): Key {
  return { tonic: mod12(key.tonic + semis), minor: key.minor };
}

export function sameKey(a: Key, b: Key) {
  return a.tonic === b.tonic && a.minor === b.minor;
}

/** Todos os 24 tons, maiores primeiro, para seletores. */
export const ALL_KEYS: Key[] = [
  ...Array.from({ length: 12 }, (_, i) => ({ tonic: i, minor: false })),
  ...Array.from({ length: 12 }, (_, i) => ({ tonic: i, minor: true })),
];

export function scaleOf(key: Key): number[] {
  return (key.minor ? MINOR_SCALE : MAJOR_SCALE).map((i) => mod12(key.tonic + i));
}

// ---------------------------------------------------------------- Acordes

export type Quality = 'maj' | 'min' | 'dim' | 'aug' | 'sus' | 'power';

export interface Chord {
  root: number;
  rootName: string;
  suffix: string;
  bass?: number;
  bassName?: string;
}

const CHORD_RE = /^([A-G])([#b]?)(.*?)(?:\/([A-G])([#b]?))?$/;
const SUFFIX_QUALITY = /^(m(?!aj)|min|-|dim|º|°|ø|aug|\+)?/;
const SUFFIX_TOKEN = /^(maj|sus|add|no|omit|M|Δ|\+|-|[#b]?\d{1,2}|\(|\)|,|\/(?=\d))/;

function validSuffix(s: string): boolean {
  let rest = s.replace(SUFFIX_QUALITY, '');
  while (rest.length) {
    const m = SUFFIX_TOKEN.exec(rest);
    if (!m) return false;
    rest = rest.slice(m[0].length);
  }
  return true;
}

export function parseChord(text: string): Chord | null {
  const m = CHORD_RE.exec(text);
  if (!m) return null;
  const [, letter, acc, suffix, bassLetter, bassAcc] = m;
  if (!validSuffix(suffix)) return null;
  // "-" isolado ou sufixos absurdamente longos não são acordes
  if (suffix.length > 12) return null;
  const rootName = letter + acc;
  const chord: Chord = { root: noteToPc(rootName)!, rootName, suffix };
  if (bassLetter) {
    chord.bassName = bassLetter + bassAcc;
    chord.bass = noteToPc(chord.bassName)!;
  }
  return chord;
}

export function chordQuality(c: Chord | string): Quality {
  const s = typeof c === 'string' ? c : c.suffix;
  if (/^(dim|º|°|ø)/.test(s) || /^m(in)?7?\(?b5/.test(s)) return 'dim';
  if (/^(aug|\+)/.test(s) || /^\(?#5/.test(s)) return 'aug';
  if (/^(m(?!aj)|min|-)/.test(s)) return 'min';
  if (s === '5') return 'power';
  if (/sus/.test(s) || /^(7|9)?\(?4\)?$/.test(s) || /^7?\(4\)/.test(s)) return 'sus';
  return 'maj';
}

/** Acorde com sétima menor sobre tríade maior (função dominante). */
export function isDominant7(c: Chord): boolean {
  if (chordQuality(c) !== 'maj' && chordQuality(c) !== 'sus') return false;
  return /^(7|9|11|13)(?!M)/.test(c.suffix) || /^\(?7\)?$/.test(c.suffix) || /^7\(/.test(c.suffix);
}

export function chordToString(c: Chord): string {
  return c.rootName + c.suffix + (c.bassName ? '/' + c.bassName : '');
}

/** Grafia: um Key (grafia pelo grau no tom) ou boolean (true = bemóis). */
export type Spelling = Key | boolean;

export function spell(pc: number, sp: Spelling): string {
  return typeof sp === 'boolean' ? pcName(pc, sp) : spellInKey(pc, sp);
}

// letra (0..6 a partir da tônica) para cada intervalo cromático
const INTERVAL_LETTER = [0, 1, 1, 2, 2, 3, 3, 4, 5, 5, 6, 6];
const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];

/** Escreve a nota de acordo com seu grau no tom (ex.: em G, o bIII é Bb e não A#). */
export function spellInKey(pc: number, key: Key): string {
  const tonicName = keyName({ tonic: key.tonic, minor: key.minor }).replace(/m$/, '');
  const tonicLetter = LETTERS.indexOf(tonicName[0]);
  const interval = mod12(pc - key.tonic);
  const letter = LETTERS[(tonicLetter + INTERVAL_LETTER[interval]) % 7];
  let diff = mod12(pc - LETTER_PC[letter]);
  if (diff > 6) diff -= 12;
  if (diff === 0) return letter;
  if (diff === 1) return letter + '#';
  if (diff === -1) return letter + 'b';
  return pcName(pc, keyPrefersFlats(key));
}

export function transposeChord(c: Chord, semis: number, sp: Spelling): Chord {
  const root = mod12(c.root + semis);
  const out: Chord = { root, rootName: spell(root, sp), suffix: c.suffix };
  if (c.bass !== undefined) {
    out.bass = mod12(c.bass + semis);
    out.bassName = spell(out.bass, sp);
  }
  return out;
}

/** Mantém só a tríade (e o baixo). Ex.: "Am7(9)" -> "Am", "G4" -> "G", "Bm7(b5)" -> "Bº". */
export function simplifyChord(c: Chord): Chord {
  const q = chordQuality(c);
  const suffix = q === 'min' ? 'm' : q === 'dim' ? 'º' : q === 'aug' ? '+' : '';
  return { ...c, suffix };
}

/** Constrói um acorde a partir de uma fundamental e sufixo. */
export function makeChord(root: number, suffix: string, sp: Spelling, bass?: number): Chord {
  const c: Chord = { root: mod12(root), rootName: spell(mod12(root), sp), suffix };
  if (bass !== undefined && mod12(bass) !== mod12(root)) {
    c.bass = mod12(bass);
    c.bassName = spell(mod12(bass), sp);
  }
  return c;
}

export function triadSuffix(q: Quality): string {
  return q === 'min' ? 'm' : q === 'dim' ? 'º' : q === 'aug' ? '+' : '';
}

/** Intervalos (em semitons a partir da fundamental) das notas do acorde. */
export function chordIntervals(c: Chord): number[] {
  const s = c.suffix;
  const q = chordQuality(c);
  const set = new Set<number>([0]);
  if (q === 'power') {
    set.add(7);
  } else if (q === 'sus') {
    set.add(/sus2|^2$/.test(s) ? 2 : 5);
    set.add(7);
  } else {
    set.add(q === 'min' || q === 'dim' ? 3 : 4);
    set.add(q === 'dim' ? 6 : q === 'aug' ? 8 : 7);
  }
  if (/sus2/.test(s) && q !== 'sus') set.add(2);
  if (/(maj7|7M|maj9|Δ)/.test(s)) set.add(11);
  else if (/^(º|°|dim)7/.test(s)) set.add(9);
  else if (/7|ø/.test(s) || /^m?(9|11|13)/.test(s)) set.add(10);
  if (/6/.test(s) && !/b6/.test(s)) set.add(9);
  if (/b9/.test(s)) set.add(1);
  else if (/#9/.test(s)) set.add(3);
  else if (/9/.test(s) || /add2/.test(s) || (/2/.test(s) && q !== 'sus')) set.add(2);
  if (/#11/.test(s)) set.add(6);
  else if (/11/.test(s)) set.add(5);
  if (/b13/.test(s)) set.add(8);
  else if (/13/.test(s)) set.add(9);
  return [...set].sort((a, b) => a - b);
}

export function chordNotes(c: Chord, sp: Spelling): string[] {
  const notes = chordIntervals(c).map((i) => spell(mod12(c.root + i), sp));
  if (c.bass !== undefined && c.bassName && !notes.includes(c.bassName)) notes.unshift(c.bassName);
  return notes;
}

/** Acordes de "forma aberta" fáceis no violão, para sugerir capotraste. */
export const EASY_GUITAR_KEYS = new Set(['C', 'G', 'D', 'A', 'E', 'Am', 'Em', 'Dm']);
