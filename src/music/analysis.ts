// Análise harmônica: tom provável, graus, correções e sugestões de rearmonização.

import {
  type Chord,
  type Key,
  type Quality,
  ALL_KEYS,
  EASY_GUITAR_KEYS,
  chordQuality,
  chordToString,
  isDominant7,
  keyName,
  makeChord,
  mod12,
  parseChord,
  scaleOf,
  spellInKey,
  transposeKey,
} from './theory';

export interface DiatonicChord {
  degree: number; // 0..6
  interval: number; // semitons a partir da tônica
  quality: Quality;
  triad: Chord;
  seventh: Chord;
  roman: string;
  nashville: string;
  func: string;
}

const MAJOR_DEGREES: [number, Quality, string, string, string][] = [
  [0, 'maj', '7M', 'I', 'Tônica'],
  [2, 'min', 'm7', 'ii', 'Subdominante'],
  [4, 'min', 'm7', 'iii', 'Tônica (anti-relativa)'],
  [5, 'maj', '7M', 'IV', 'Subdominante'],
  [7, 'maj', '7', 'V', 'Dominante'],
  [9, 'min', 'm7', 'vi', 'Tônica relativa'],
  [11, 'dim', 'm7(b5)', 'viiº', 'Dominante (sem fundamental)'],
];

// Menor natural, com V maior (menor harmônica), que é o usual no louvor
const MINOR_DEGREES: [number, Quality, string, string, string][] = [
  [0, 'min', 'm7', 'i', 'Tônica'],
  [2, 'dim', 'm7(b5)', 'iiº', 'Subdominante'],
  [3, 'maj', '7M', 'III', 'Tônica relativa'],
  [5, 'min', 'm7', 'iv', 'Subdominante'],
  [7, 'maj', '7', 'V', 'Dominante'],
  [8, 'maj', '7M', 'VI', 'Subdominante'],
  [10, 'maj', '7', 'VII', 'Subtônica'],
];

const triadSuffixOf = (q: Quality) => (q === 'min' ? 'm' : q === 'dim' ? 'º' : q === 'aug' ? '+' : '');

export function diatonicChords(key: Key): DiatonicChord[] {
  const table = key.minor ? MINOR_DEGREES : MAJOR_DEGREES;
  return table.map(([interval, quality, sev, roman, func], degree) => {
    const root = mod12(key.tonic + interval);
    return {
      degree,
      interval,
      quality,
      triad: makeChord(root, triadSuffixOf(quality), key),
      seventh: makeChord(root, sev, key),
      roman,
      nashville: nashvilleNumber(interval, quality, key),
      func,
    };
  });
}

const ROMAN = ['I', 'bII', 'II', 'bIII', 'III', 'IV', '#IV', 'V', 'bVI', 'VI', 'bVII', 'VII'];
const NASH = ['1', 'b2', '2', 'b3', '3', '4', '#4', '5', 'b6', '6', 'b7', '7'];

function nashvilleNumber(interval: number, q: Quality, _key: Key): string {
  return NASH[interval] + (q === 'min' ? 'm' : q === 'dim' ? 'º' : q === 'aug' ? '+' : '');
}

/** Grau em algarismos romanos (maiúsculo = maior, minúsculo = menor). */
export function romanFor(c: Chord, key: Key): string {
  const interval = mod12(c.root - key.tonic);
  const q = chordQuality(c);
  let r = ROMAN[interval];
  if (q === 'min' || q === 'dim') r = r.toLowerCase();
  if (q === 'dim') r += 'º';
  if (q === 'aug') r += '+';
  const ext = extensionOf(c);
  return r + ext + (c.bass !== undefined ? '/' + NASH[mod12(c.bass - key.tonic)] : '');
}

/** Número do sistema Nashville (ex.: 1, 4, 6m, 5/7). */
export function nashvilleFor(c: Chord, key: Key): string {
  const interval = mod12(c.root - key.tonic);
  const base = nashvilleNumber(interval, chordQuality(c), key);
  return base + extensionOf(c) + (c.bass !== undefined ? '/' + NASH[mod12(c.bass - key.tonic)] : '');
}

function extensionOf(c: Chord): string {
  // o que sobra do sufixo depois da qualidade da tríade
  return c.suffix.replace(/^(m(?!aj)|min|-|dim|º|°|aug|\+)/, '');
}

// ---------------------------------------------------------------- Tom

export function isDiatonic(c: Chord, key: Key): boolean {
  const interval = mod12(c.root - key.tonic);
  const q = chordQuality(c);
  const table = key.minor ? MINOR_DEGREES : MAJOR_DEGREES;
  const d = table.find(([i]) => i === interval);
  if (!d) return false;
  if (q === 'sus' || q === 'power') return true;
  if (key.minor && interval === 7 && q === 'min') return true; // v menor (eólio)
  return d[1] === q;
}

/** Estima o tom pelos acordes (frequência, primeiro e último acorde). */
export function detectKey(chords: Chord[]): Key | null {
  if (!chords.length) return null;
  let best: Key | null = null;
  let bestScore = -Infinity;
  const first = chords[0];
  const last = chords[chords.length - 1];
  for (const key of ALL_KEYS) {
    const scale = scaleOf(key);
    let score = 0;
    for (const c of chords) {
      if (isDiatonic(c, key)) score += 2;
      else if (scale.includes(c.root)) score += 0.3;
      else score -= 1.5;
      const isTonic = c.root === key.tonic && (chordQuality(c) === (key.minor ? 'min' : 'maj') || chordQuality(c) === 'sus');
      if (isTonic) score += 0.6;
    }
    const tonicMatch = (c: Chord) => c.root === key.tonic && chordQuality(c) === (key.minor ? 'min' : 'maj');
    if (tonicMatch(first)) score += 3;
    if (tonicMatch(last)) score += 2;
    if (!key.minor) score += 0.5; // louvor: maioria em tom maior
    if (score > bestScore) {
      bestScore = score;
      best = key;
    }
  }
  return best;
}

// ---------------------------------------------------------------- Correções

export type Severity = 'erro' | 'atencao' | 'info';

export interface Issue {
  severity: Severity;
  chordText: string; // texto original na cifra
  chord?: Chord; // acorde original (no tom original)
  title: string;
  detail: string;
  fix?: Chord; // substituição sugerida (no tom original)
  fixText?: string; // para tokens não reconhecidos
}

const MAJOR_BORROWED: Record<string, string> = {
  '3:maj': 'bIII (empréstimo do menor paralelo)',
  '8:maj': 'bVI (empréstimo do menor paralelo)',
  '10:maj': 'bVII (empréstimo do mixolídio/menor paralelo)',
  '5:min': 'iv menor (empréstimo do menor paralelo)',
  '2:dim': 'iiº (empréstimo do menor paralelo)',
};
const MINOR_BORROWED: Record<string, string> = {
  '5:maj': 'IV maior (dórico)',
  '0:maj': 'I maior (terça de picardia)',
  '1:maj': 'bII (napolitano)',
  '2:min': 'ii menor (dórico)',
};

function guessUnknown(tok: string): string | undefined {
  const fixes = [
    tok.charAt(0).toUpperCase() + tok.slice(1),
    tok.replace(/^([A-Ga-g])(is)/i, (_, l) => l.toUpperCase() + '#'),
    tok.replace(/M7$/, '7M').replace(/maj$/, '7M'),
    tok.replace(/[^A-Za-z0-9#b()/º°+-]/g, ''),
    tok.replace(/^H/, 'B'),
    tok.replace(/(.)\1+/g, '$1'),
    tok.replace(/sus$/, 'sus4'),
  ];
  for (const f of fixes) if (f !== tok && parseChord(f)) return f;
  return undefined;
}

export function analyzeIssues(
  seq: Chord[],
  key: Key,
  unknown: string[] = [],
  detectedKey?: Key | null,
): Issue[] {
  const issues: Issue[] = [];
  for (const u of unknown) {
    issues.push({
      severity: 'erro',
      chordText: u,
      title: `“${u}” não é um acorde reconhecido`,
      detail: 'Pode ser erro de digitação. Confira a cifra original.',
      fixText: guessUnknown(u),
    });
  }

  // tom cadastrado (key) x tom que os acordes indicam (detectedKey)
  if (detectedKey && (detectedKey.tonic !== key.tonic || detectedKey.minor !== key.minor)) {
    const relative =
      detectedKey.minor !== key.minor && mod12(detectedKey.tonic - key.tonic) === (key.minor ? 3 : 9);
    issues.push({
      severity: relative ? 'info' : 'atencao',
      chordText: '',
      title: `Tom cadastrado: ${keyName(key)} · os acordes indicam ${keyName(detectedKey)}`,
      detail: relative
        ? 'São tons relativos (mesmos acordes). Verifique em qual acorde a música repousa.'
        : 'Confira se o tom cadastrado está correto ou se a cifra foi transposta sem atualizar o tom (edite a música).',
    });
  }

  const seen = new Set<string>();
  const borrowed = key.minor ? MINOR_BORROWED : MAJOR_BORROWED;
  const diat = diatonicChords(key);
  const diatonicRoots = new Map(diat.map((d) => [d.triad.root, d]));

  for (let i = 0; i < seq.length; i++) {
    const c = seq[i];
    const text = chordToString(c);
    const next = seq.slice(i + 1).find((n) => n.root !== c.root || n.suffix !== c.suffix);
    const q = chordQuality(c);
    const interval = mod12(c.root - key.tonic);

    // grafia (A# x Bb)
    const correctRoot = spellInKey(c.root, key);
    const correctBass = c.bass !== undefined ? spellInKey(c.bass, key) : undefined;
    const spellable = (pc: number) =>
      scaleOf(key).includes(pc) || (!key.minor && [3, 8, 10].includes(mod12(pc - key.tonic)));
    const badRoot = correctRoot !== c.rootName && spellable(c.root);
    const badBass = c.bass !== undefined && correctBass !== c.bassName && spellable(c.bass);
    if ((badRoot || badBass) && !seen.has('sp:' + text)) {
      seen.add('sp:' + text);
      const fix = { ...c, rootName: badRoot ? correctRoot : c.rootName, bassName: badBass ? correctBass : c.bassName };
      issues.push({
        severity: 'info',
        chordText: text,
        chord: c,
        title: `Grafia: ${text} → ${chordToString(fix)}`,
        detail: `No tom de ${keyName(key)} essa nota é escrita como ${correctRoot}${correctBass && correctBass !== c.bassName ? ` (baixo ${correctBass})` : ''}. Mesmo som, leitura mais clara.`,
        fix,
      });
    }

    if (isDiatonic(c, key)) continue;
    const id = text + '>' + (next ? chordToString(next) : '');
    if (seen.has(id) || seen.has('any:' + text)) continue;
    seen.add(id);

    const nextInterval = next ? mod12(next.root - key.tonic) : -1;
    const target = next && isDiatonic(next, key) ? diatonicRoots.get(next.root) : undefined;

    // dominante secundária resolvendo
    if ((q === 'maj' || isDominant7(c)) && next && mod12(c.root - next.root) === 7 && target && target.quality !== 'dim' && nextInterval !== 0) {
      issues.push({
        severity: 'info',
        chordText: text,
        chord: c,
        title: `${text}: dominante secundária (V/${target.roman})`,
        detail: `Prepara o ${chordToString(next!)}. Fica ainda melhor com sétima: ${chordToString({ ...c, suffix: c.suffix || '7' })}.`,
      });
      continue;
    }
    // diminuto de passagem
    if (q === 'dim' && next && mod12(next.root - c.root) === 1) {
      issues.push({
        severity: 'info',
        chordText: text,
        chord: c,
        title: `${text}: diminuto de passagem`,
        detail: `Liga cromaticamente ao ${chordToString(next)} (baixo sobe meio tom).`,
      });
      continue;
    }
    if (q === 'aug') {
      issues.push({
        severity: 'info',
        chordText: text,
        chord: c,
        title: `${text}: acorde aumentado`,
        detail: 'Normalmente usado de passagem (ex.: I → I+ → vi ou IV). Confirme se é intencional.',
      });
      continue;
    }
    const b = borrowed[`${interval}:${q === 'sus' || q === 'power' ? 'maj' : q}`];
    if (b) {
      seen.add('any:' + text);
      issues.push({
        severity: 'info',
        chordText: text,
        chord: c,
        title: `${text}: ${b}`,
        detail: 'Acorde fora do tom, mas muito usado para dar cor/emoção. Provavelmente intencional.',
      });
      continue;
    }
    // fundamental do tom com qualidade trocada
    const sameRoot = diatonicRoots.get(c.root);
    if (sameRoot) {
      seen.add('any:' + text);
      const fix = makeChord(c.root, sameRoot.triad.suffix + extensionKeep(c, sameRoot.quality), key, c.bass);
      const asDom = q === 'maj' && sameRoot.interval !== 0 && sameRoot.interval !== 5 && sameRoot.interval !== 7;
      issues.push({
        severity: 'atencao',
        chordText: text,
        chord: c,
        title: `${text} está fora do campo harmônico`,
        detail:
          `No tom de ${keyName(key)} o acorde natural é ${chordToString(sameRoot.triad)} (${sameRoot.roman}).` +
          (asDom
            ? ` Se for intencional, ele funciona como dominante secundária — resolva em ${chordToString(makeChord(c.root + 5, '', key))}.`
            : ' Se não foi intencional, troque.'),
        fix,
      });
      continue;
    }
    // fundamental cromática: provável erro de digitação/transposição
    seen.add('any:' + text);
    const near = diat
      .filter((d) => d.quality !== 'dim')
      .map((d) => ({ d, dist: Math.min(mod12(d.triad.root - c.root), mod12(c.root - d.triad.root)) }))
      .sort((a, b) => a.dist - b.dist || Number(b.d.quality === q) - Number(a.d.quality === q))[0];
    issues.push({
      severity: 'atencao',
      chordText: text,
      chord: c,
      title: `${text} não pertence ao tom de ${keyName(key)}`,
      detail: `Pode ser modulação, cromatismo intencional ou erro de digitação/transposição. O acorde do tom mais próximo é ${chordToString(near.d.triad)} (${near.d.roman}).`,
      fix: near.dist === 1 ? makeChord(near.d.triad.root, near.d.triad.suffix, key, c.bass !== undefined ? c.bass + (near.d.triad.root - c.root) : undefined) : undefined,
    });
  }
  return issues;
}

function extensionKeep(c: Chord, newQ: Quality): string {
  // preserva extensões simples (7, 9) ao corrigir a qualidade
  const ext = extensionOf(c);
  if (newQ === 'dim') return '';
  if (/^7M|^maj7/.test(ext) && newQ === 'min') return '7';
  return ext;
}

// ---------------------------------------------------------------- Sugestões

export interface Suggestion {
  kind: string;
  title: string;
  detail: string;
  from: Chord[];
  to: Chord[];
}

export function suggestHarmony(seq: Chord[], key: Key): Suggestion[] {
  const out: Suggestion[] = [];
  const seen = new Set<string>();
  const add = (s: Suggestion) => {
    const id = s.kind + ':' + s.from.map(chordToString).join(' ') + '>' + s.to.map(chordToString).join(' ');
    if (seen.has(id)) return;
    seen.add(id);
    out.push(s);
  };
  const diat = diatonicChords(key);
  const byInterval = new Map(diat.map((d) => [d.interval, d]));
  const deg = (c: Chord) => (isDiatonic(c, key) ? byInterval.get(mod12(c.root - key.tonic)) : undefined);
  const mk = (interval: number, suffix: string, bassInterval?: number) =>
    makeChord(key.tonic + interval, suffix, key, bassInterval === undefined ? undefined : key.tonic + bassInterval);
  const I = byInterval.get(0)!;

  // pares consecutivos distintos
  const pairs: [Chord, Chord, Chord | undefined][] = [];
  for (let i = 0; i < seq.length - 1; i++) {
    if (seq[i].root === seq[i + 1].root && seq[i].suffix === seq[i + 1].suffix) continue;
    pairs.push([seq[i], seq[i + 1], seq[i - 1]]);
  }

  const counts = new Map<string, number>();
  for (const [a, b] of pairs) {
    const k = chordToString(a) + '>' + chordToString(b);
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  // pares mais frequentes primeiro: são os que mais fazem diferença
  const uniquePairs = [...new Map(pairs.map((p) => [chordToString(p[0]) + '>' + chordToString(p[1]), p])).entries()]
    .sort((a, b) => (counts.get(b[0]) ?? 0) - (counts.get(a[0]) ?? 0))
    .map(([, p]) => p);

  for (const [a, b, prev] of uniquePairs) {
    const da = deg(a);
    const db = deg(b);
    if (!da || !db) continue;

    // V → I: ii–V–I e suspensão
    if (db.interval === 0 && da.interval === 7) {
      if (!(prev && deg(prev)?.interval === 2)) {
        add({
          kind: 'ii-V-I',
          title: 'Cadência ii–V–I',
          detail: 'Antes do V, toque o ii com sétima: a chegada na tônica fica mais “resolvida”.',
          from: [a, b],
          to: [mk(2, key.minor ? 'm7(b5)' : 'm7'), mk(7, '7'), b],
        });
      }
      add({
        kind: 'sus',
        title: 'Suspensão no V (4 → 3)',
        detail: 'Segure a 4ª antes da 3ª no acorde de dominante. Clássico em finais de refrão.',
        from: [a, b],
        to: [mk(7, '4'), mk(7, ''), b],
      });
      add({
        kind: 'inversao',
        title: 'Baixo conduzido: V com 3ª no baixo',
        detail: 'O baixo sobe meio tom até a tônica (sensível → tônica).',
        from: [a, b],
        to: [mk(7, '', 11), b],
      });
    }

    // dominante secundária antes de ii, iii, IV, V, vi
    if (db.interval !== 0 && db.quality !== 'dim' && mod12(a.root - b.root) !== 7) {
      const sec = makeChord(b.root + 7, '7', key);
      add({
        kind: 'dominante-secundaria',
        title: `Dominante secundária antes do ${chordToString(b)}`,
        detail: `Insira ${chordToString(sec)} (V/${db.roman}) para criar expectativa antes do ${chordToString(b)}.`,
        from: [a, b],
        to: [a, sec, b],
      });
    }

    // baixo caminhando em terças descendentes (I→vi, IV→ii, vi→IV...)
    const down = mod12(a.root - b.root);
    if (down === 3 || down === 4) {
      const scale = scaleOf(key);
      const passing = scale.find((n) => {
        const d1 = mod12(a.root - n);
        return d1 > 0 && d1 < down;
      });
      if (passing !== undefined) {
        add({
          kind: 'baixo',
          title: 'Baixo caminhando',
          detail: `Ligue ${chordToString(a)} e ${chordToString(b)} com o baixo descendo por grau conjunto.`,
          from: [a, b],
          to: [a, makeChord(a.root, '', key, passing), b],
        });
      }
    }

    // I → IV passando por I/3
    if (da.interval === 0 && db.interval === 5 && !key.minor) {
      add({
        kind: 'baixo',
        title: 'Baixo subindo até o IV',
        detail: 'Use a tônica com a 3ª no baixo para chegar ao IV.',
        from: [a, b],
        to: [a, mk(0, '', 4), b],
      });
    }

    // IV → I: IV menor (plagal com empréstimo)
    if (!key.minor && da.interval === 5 && db.interval === 0) {
      add({
        kind: 'iv-menor',
        title: 'IV menor antes da tônica',
        detail: 'Empréstimo modal muito usado em momentos de adoração/finais: dá um “aperto” emocional.',
        from: [a, b],
        to: [a, mk(5, 'm'), b],
      });
    }

    // IV → V: troque por ii7
    if (!key.minor && da.interval === 5 && db.interval === 7) {
      add({
        kind: 'substituicao',
        title: 'Substituição: ii7 no lugar do IV',
        detail: 'O ii tem a mesma função do IV (subdominante) e soa mais “aberto” antes do V.',
        from: [a, b],
        to: [mk(2, 'm7'), b],
      });
    }

  }

  // cores (tensões) nos acordes principais
  const present = new Set(seq.map((c) => mod12(c.root - key.tonic)));
  const colorTargets: [number, string][] = key.minor
    ? [[0, 'm7'], [5, 'm7'], [8, '7M'], [3, '7M']]
    : [[0, 'add9'], [5, '7M'], [9, 'm7'], [2, 'm7'], [7, '4']];
  const fromColors: Chord[] = [];
  const toColors: Chord[] = [];
  for (const [interval, suffix] of colorTargets) {
    const d = byInterval.get(interval);
    if (!d || !present.has(interval)) continue;
    const plain = seq.some((c) => c.root === d.triad.root && (c.suffix === '' || c.suffix === 'm'));
    if (!plain) continue;
    fromColors.push(d.triad);
    toColors.push(mk(interval, suffix));
  }
  if (fromColors.length) {
    add({
      kind: 'cores',
      title: 'Cores (tensões) para teclado e violão',
      detail: 'Mesma função harmônica, som mais moderno. Bom para partes calmas e ministração.',
      from: fromColors,
      to: toColors,
    });
  }

  // final épico
  const last = seq[seq.length - 1];
  if (last && last.root === key.tonic && !key.minor) {
    add({
      kind: 'final',
      title: 'Final “épico”: bVI – bVII – I',
      detail: 'Empréstimo do menor paralelo para encerrar a música ou a última repetição do refrão.',
      from: [last],
      to: [mk(8, ''), mk(10, ''), I.triad],
    });
  }

  return out;
}

// ---------------------------------------------------------------- Capotraste

export interface CapoOption {
  capo: number;
  shapeKey: Key;
  easy: boolean;
}

export function capoOptions(target: Key, max = 7): CapoOption[] {
  const out: CapoOption[] = [];
  for (let capo = 0; capo <= max; capo++) {
    const shapeKey = transposeKey(target, -capo);
    out.push({ capo, shapeKey, easy: EASY_GUITAR_KEYS.has(keyName(shapeKey)) });
  }
  return out;
}
