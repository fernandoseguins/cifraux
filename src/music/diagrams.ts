// Desenhos de acordes: posições no violão e notas no teclado.

import { type Chord, chordIntervals, chordQuality, mod12 } from './theory';

/** Casas por corda, da 6ª (Mi grave) para a 1ª (Mi agudo). null = não tocar, 0 = solta. */
export interface GuitarShape {
  frets: (number | null)[];
  barre?: number; // casa da pestana
  simplified: boolean; // true se o desenho ignora extensões (ex.: 9, 11)
}

type ShapeType = 'maj' | 'min' | '7' | 'm7' | '7M' | 'sus4' | 'sus2' | '6' | 'm6' | 'm7b5' | 'dim7' | 'aug' | '5';

const n = null;

// Formas abertas mais comuns, por "pc:tipo" (e "pc:tipo/baixo" para inversões).
const OPEN: Record<string, (number | null)[]> = {
  '0:maj': [n, 3, 2, 0, 1, 0],
  '0:7': [n, 3, 2, 3, 1, 0],
  '0:7M': [n, 3, 2, 0, 0, 0],
  '0:maj/4': [0, 3, 2, 0, 1, 0],
  '0:maj/7': [3, 3, 2, 0, 1, 0],
  '2:maj': [n, n, 0, 2, 3, 2],
  '2:min': [n, n, 0, 2, 3, 1],
  '2:7': [n, n, 0, 2, 1, 2],
  '2:m7': [n, n, 0, 2, 1, 1],
  '2:7M': [n, n, 0, 2, 2, 2],
  '2:sus4': [n, n, 0, 2, 3, 3],
  '2:sus2': [n, n, 0, 2, 3, 0],
  '2:maj/6': [2, n, 0, 2, 3, 2],
  '4:maj': [0, 2, 2, 1, 0, 0],
  '4:min': [0, 2, 2, 0, 0, 0],
  '4:7': [0, 2, 0, 1, 0, 0],
  '4:m7': [0, 2, 0, 0, 0, 0],
  '4:sus4': [0, 2, 2, 2, 0, 0],
  '7:maj': [3, 2, 0, 0, 0, 3],
  '7:7': [3, 2, 0, 0, 0, 1],
  '7:7M': [3, 2, 0, 0, 0, 2],
  '7:maj/11': [n, 2, 0, 0, 0, 3],
  '9:maj': [n, 0, 2, 2, 2, 0],
  '9:min': [n, 0, 2, 2, 1, 0],
  '9:7': [n, 0, 2, 0, 2, 0],
  '9:m7': [n, 0, 2, 0, 1, 0],
  '9:7M': [n, 0, 2, 1, 2, 0],
  '9:sus4': [n, 0, 2, 2, 3, 0],
  '9:sus2': [n, 0, 2, 2, 0, 0],
  '9:maj/1': [n, 4, 2, 2, 2, 0],
  '9:min/7': [3, 0, 2, 2, 1, 0],
  '11:7': [n, 2, 1, 2, 0, 2],
};

// Formas móveis relativas à casa da fundamental.
const E_SHAPE: Partial<Record<ShapeType, (number | null)[]>> = {
  maj: [0, 2, 2, 1, 0, 0],
  min: [0, 2, 2, 0, 0, 0],
  '7': [0, 2, 0, 1, 0, 0],
  m7: [0, 2, 0, 0, 0, 0],
  '7M': [0, n, 1, 1, 0, n],
  sus4: [0, 2, 2, 2, 0, 0],
  '5': [0, 2, 2, n, n, n],
  m6: [0, n, -1, 0, 0, n],
};
const A_SHAPE: Partial<Record<ShapeType, (number | null)[]>> = {
  maj: [n, 0, 2, 2, 2, 0],
  min: [n, 0, 2, 2, 1, 0],
  '7': [n, 0, 2, 0, 2, 0],
  m7: [n, 0, 2, 0, 1, 0],
  '7M': [n, 0, 2, 1, 2, 0],
  sus4: [n, 0, 2, 2, 3, 0],
  sus2: [n, 0, 2, 2, 0, 0],
  '6': [n, 0, 2, 2, 2, 2],
  m6: [n, 0, 2, 2, 1, 2],
  m7b5: [n, 0, 1, 0, 1, n],
  dim7: [n, 0, 1, 2, 1, n],
  aug: [n, 0, 3, 2, 2, 1],
  '5': [n, 0, 2, 2, n, n],
};

function shapeType(c: Chord): { type: ShapeType; simplified: boolean } {
  const s = c.suffix;
  const q = chordQuality(c);
  const has7M = /(7M|maj7|maj9|Δ)/.test(s);
  const has7 = !has7M && (/7/.test(s) || /^m?(9|11|13)/.test(s));
  let type: ShapeType;
  if (q === 'power') type = '5';
  else if (q === 'aug') type = 'aug';
  else if (q === 'dim') type = /ø|m7?\(?b5|7\(?b5/.test(s) ? 'm7b5' : 'dim7';
  else if (q === 'sus') type = /sus2|^2$/.test(s) ? 'sus2' : 'sus4';
  else if (q === 'min') type = has7 ? 'm7' : /6/.test(s) ? 'm6' : 'min';
  else type = has7M ? '7M' : has7 ? '7' : /6/.test(s) ? '6' : 'maj';
  const covered = s.replace(/^(m(?!aj)|min|-)/, '').replace(/7M|maj7|7|sus4|sus2|sus|4|6|º|°|ø|dim|aug|\+|\(b5\)|b5|5|[()]/g, '');
  return { type, simplified: covered.length > 0 };
}

export function guitarShape(c: Chord): GuitarShape | null {
  const { type, simplified } = shapeType(c);
  const key = `${c.root}:${type}`;
  if (c.bass !== undefined) {
    const inv = OPEN[`${key}/${c.bass}`];
    if (inv) return { frets: inv, simplified };
  }
  if (OPEN[key]) return { frets: OPEN[key], simplified };

  const options: GuitarShape[] = [];
  const tryShape = (tpl: (number | null)[] | undefined, openPc: number) => {
    if (!tpl) return;
    let r = mod12(c.root - openPc);
    const min = Math.min(...tpl.filter((x): x is number => x !== null));
    if (r + min < 0 || (r === 0 && min < 0)) r += 12;
    const frets = tpl.map((x) => (x === null ? null : x + r));
    const barre = r > 0 && tpl.filter((x) => x === 0).length >= 2 ? r : undefined;
    options.push({ frets, barre, simplified });
  };
  tryShape(E_SHAPE[type], 4);
  tryShape(A_SHAPE[type], 9);
  if (!options.length) return null;
  // menor posição no braço
  options.sort((a, b) => Math.max(...a.frets.map((x) => x ?? 0)) - Math.max(...b.frets.map((x) => x ?? 0)));
  return options[0];
}

/**
 * Notas para o teclado em posição fechada: fundamental na 1ª oitava (0..11) e as
 * demais notas empilhadas logo acima. O baixo (acorde invertido) vem à parte.
 */
export function pianoVoicing(c: Chord): { notes: number[]; bass?: number } {
  const pcs = [...new Set(chordIntervals(c).map((i) => mod12(i)))].sort((a, b) => a - b);
  return { notes: pcs.map((i) => c.root + i), bass: c.bass };
}
