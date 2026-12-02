// Sugestões de transição entre duas músicas (do tom A para o tom B).

import { type Chord, type Key, chordToString, keyName, makeChord, mod12 } from './theory';
import { diatonicChords, isDiatonic } from './analysis';

export interface Transition {
  name: string;
  level: 'fácil' | 'média' | 'avançada';
  chords: Chord[]; // a partir do último acorde da música A até o I da música B
  detail: string;
}

const tonicChord = (k: Key) => makeChord(k.tonic, k.minor ? 'm' : '', k);

export function describeInterval(from: Key, to: Key): string {
  const d = mod12(to.tonic - from.tonic);
  const names = [
    'mesmo tom',
    '½ tom acima',
    '1 tom acima',
    '1½ tom acima',
    '2 tons acima',
    '4ª acima (2½ tons)',
    'trítono (3 tons)',
    '5ª acima / 4ª abaixo',
    '2 tons abaixo',
    '1½ tom abaixo',
    '1 tom abaixo',
    '½ tom abaixo',
  ];
  let s = names[d];
  if (from.minor !== to.minor) {
    const relative = mod12(to.tonic - from.tonic) === (from.minor ? 3 : 9);
    s = relative ? 'tom relativo' : s + (to.minor ? ' (para menor)' : ' (para maior)');
  }
  return s;
}

export function suggestTransitions(from: Key, to: Key): Transition[] {
  const out: Transition[] = [];
  const A = tonicChord(from);
  const B = tonicChord(to);
  const V7 = makeChord(to.tonic + 7, '7', to);
  const V4 = makeChord(to.tonic + 7, '4', to);
  const V = makeChord(to.tonic + 7, '', to);
  const d = mod12(to.tonic - from.tonic);
  const relative = from.minor !== to.minor && d === (from.minor ? 3 : 9);

  if (d === 0 && from.minor === to.minor) {
    out.push({
      name: 'Emenda direta',
      level: 'fácil',
      chords: [A, makeChord(from.tonic + 5, from.minor ? 'm' : '', from), A],
      detail: 'Mesmo tom: mantenha um pad/acorde da tônica (pode alternar com o IV) enquanto o ministro fala, e entre na próxima música.',
    });
    return out;
  }

  if (relative) {
    out.push({
      name: 'Tom relativo',
      level: 'fácil',
      chords: [A, V, B],
      detail: `${keyName(from)} e ${keyName(to)} usam os mesmos acordes. Basta passar pelo V do novo tom e repousar em ${chordToString(B)}.`,
    });
  }

  // a tônica de A já é o V de B (ex.: G → C)
  if (d === 5 && !to.minor) {
    out.push({
      name: 'Tônica vira dominante',
      level: 'fácil',
      chords: [makeChord(from.tonic, '7', from), B],
      detail: `Acrescente a 7ª no ${chordToString(A)} (${chordToString(makeChord(from.tonic, '7', from))}): ele vira o V do novo tom e resolve naturalmente.`,
    });
  }

  // subida de ½ ou 1 tom (o famoso "sobe o tom")
  if (d === 1 || d === 2) {
    out.push({
      name: d === 1 ? 'Subida de ½ tom' : 'Subida de 1 tom',
      level: 'fácil',
      chords: [A, V7, B],
      detail: 'Efeito de “subida” para dar energia. Toque o V7 do novo tom por 1 compasso (ou só no último tempo) e ataque a próxima música.',
    });
  }

  out.push({
    name: 'Dominante do novo tom',
    level: 'fácil',
    chords: [A, V4, V7, B],
    detail: `Funciona de qualquer tom: do ${chordToString(A)} vá para ${chordToString(V4)} → ${chordToString(V7)} e resolva em ${chordToString(B)}.`,
  });

  // acorde pivô comum aos dois tons
  const diatA = diatonicChords(from);
  const diatB = diatonicChords(to);
  const pivots = diatB
    .filter((dB) => dB.interval !== 0 && dB.quality !== 'dim')
    .filter((dB) => diatA.some((dA) => dA.triad.root === dB.triad.root && dA.quality === dB.quality))
    // preferir funções de subdominante no novo tom (ii, IV)
    .sort((x, y) => score(y.interval) - score(x.interval));
  if (pivots.length) {
    const p = pivots[0];
    const inA = diatA.find((dA) => dA.triad.root === p.triad.root)!;
    out.push({
      name: 'Acorde pivô (comum aos dois tons)',
      level: 'média',
      chords: [A, p.triad, V7, B],
      detail: `${chordToString(p.triad)} existe nos dois tons (${inA.roman} em ${keyName(from)} e ${p.roman} em ${keyName(to)}). Ninguém percebe a troca: pivô → V7 → novo tom.`,
    });
  }

  out.push({
    name: 'ii – V – I',
    level: 'média',
    chords: [A, makeChord(to.tonic + 2, to.minor ? 'm7(b5)' : 'm7', to), V7, B],
    detail: 'Cadência completa preparando o novo tom. Soa natural para quase qualquer distância.',
  });

  if (!to.minor) {
    out.push({
      name: 'bVI – bVII – I',
      level: 'média',
      chords: [A, makeChord(to.tonic + 8, '', to), makeChord(to.tonic + 10, '', to), B],
      detail: 'Modulação “épica”, sem precisar de dominante. Ótima para tons distantes e para subir a energia.',
    });
  }

  // notas em comum entre as tônicas → pad/nota pedal
  const triad = (k: Key) => [0, k.minor ? 3 : 4, 7].map((i) => mod12(k.tonic + i));
  const common = triad(from).filter((n) => triad(to).includes(n));
  if (common.length && d !== 0) {
    const note = makeChord(common[0], '', to).rootName;
    out.push({
      name: 'Nota comum (pad)',
      level: 'fácil',
      chords: [A, makeChord(common[0], '5', to), B],
      detail: `A nota ${note} está nas duas tônicas. Deixe só o pad/teclado segurando ${note} e entre direto em ${chordToString(B)}.`,
    });
  }

  if (d === 6 || d === 1 || d === 11) {
    out.push({
      name: 'Corte seco',
      level: 'avançada',
      chords: [A, B],
      detail: 'Tons muito distantes: às vezes o melhor é terminar a música, deixar um silêncio/oração e começar a próxima com a contagem do baterista.',
    });
  }

  return out.sort((x, y) => levelRank(x.level) - levelRank(y.level));
}

function score(interval: number) {
  return { 2: 3, 5: 3, 9: 2, 4: 1, 7: 0, 3: 2, 8: 2, 10: 1 }[interval] ?? 0;
}
function levelRank(l: Transition['level']) {
  return l === 'fácil' ? 0 : l === 'média' ? 1 : 2;
}

/** Indica se dá para "emendar" sem nada (mesmo tom ou tom vizinho no ciclo de quintas). */
export function transitionDifficulty(from: Key, to: Key): 'fácil' | 'média' | 'difícil' {
  const d = mod12(to.tonic - from.tonic);
  const relative = from.minor !== to.minor && d === (from.minor ? 3 : 9);
  if ((d === 0 && from.minor === to.minor) || relative) return 'fácil';
  const B = tonicChord(to);
  if (isDiatonic(B, from) || [5, 7].includes(d)) return 'fácil';
  if ([2, 10, 1, 3, 9].includes(d)) return 'média';
  return 'difícil';
}
