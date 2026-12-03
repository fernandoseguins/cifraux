// Leitura de cifras em texto (formato "acordes sobre a letra", como no Cifra Club,
// e também ChordPro com acordes entre colchetes: "[G]Santo, [D]santo").

import {
  type Chord,
  type Key,
  chordToString,
  parseChord,
  simplifyChord,
  transposeChord,
  transposeKey,
} from './theory';

export interface ChordToken {
  col: number;
  raw: string;
  pre: string;
  core: string;
  post: string;
  chord: Chord | null; // null = parece acorde mas não foi reconhecido
  neutral: boolean; // separadores como "|", "-", "x2"
}

export type SheetLine =
  | { kind: 'empty' }
  | { kind: 'section'; text: string }
  | { kind: 'lyrics'; text: string }
  | { kind: 'tab'; text: string }
  | { kind: 'chords'; prefix: string; prefixCol: number; tokens: ChordToken[]; lineIndex: number };

const SECTION_WORDS =
  /^(intro(dução)?|refr[ãa]o|pr[ée][- ]?refr[ãa]o|verso|estrofe|ponte|final|solo|interl[úu]dio|coro|parte|tag|outro|ministra[çc][ãa]o|primeira parte|segunda parte|bridge|chorus|verse|pre-?chorus|instrumental|vamp|espont[âa]neo)\b/i;

const NEUTRAL = /^(\||\|\||-+|–|—|\/|\\|%|\.\.\.?|x?\d+x?|\(\d*x\d*\)|\(?x\d+\)?|\(?\d+x\)?|→|->|\*|:|\(|\))$/i;

function tokenize(line: string): { col: number; raw: string }[] {
  const out: { col: number; raw: string }[] = [];
  const re = /\S+/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(line))) out.push({ col: m.index, raw: m[0] });
  return out;
}

function toChordToken(t: { col: number; raw: string }): ChordToken {
  const m = /^([(\[|]*)(.*?)([)\]|.,:]*)$/.exec(t.raw)!;
  const [, pre, core, post] = m;
  const neutral = NEUTRAL.test(t.raw) || core === '';
  return {
    col: t.col,
    raw: t.raw,
    pre,
    core,
    post,
    chord: neutral ? null : parseChord(core),
    neutral,
  };
}

/** Tenta interpretar a linha como linha de acordes. */
function classifyChordLine(line: string, lineIndex: number): SheetLine | null {
  let toks = tokenize(line);
  if (!toks.length) return null;
  let prefix = '';
  let prefixCol = 0;
  // "[Intro] G D Em" ou "Intro: G D"
  const first = toks[0].raw;
  if (/^\[[^\]]+\]$/.test(first) && !parseChord(first.slice(1, -1))) {
    prefix = first;
    prefixCol = toks[0].col;
    toks = toks.slice(1);
  } else if (/:$/.test(first) && !parseChord(first.slice(0, -1))) {
    prefix = first;
    prefixCol = toks[0].col;
    toks = toks.slice(1);
  }
  if (!toks.length) return null;
  const tokens = toks.map(toChordToken);
  const chords = tokens.filter((t) => t.chord).length;
  const other = tokens.filter((t) => !t.chord && !t.neutral).length;
  if (chords === 0) return null;
  // tokens desconhecidos só são aceitos se "parecem" acorde (provável erro de digitação)
  const looksLikeChord = (t: ChordToken) => /^[A-G][#b]?[a-z0-9()#+º°/-]{0,7}$/.test(t.core);
  const others = tokens.filter((t) => !t.chord && !t.neutral);
  const wideGaps = /\S {2,}\S/.test(line.trim());
  const ok =
    other === 0 ||
    (chords >= 2 && others.every(looksLikeChord) && other <= 2 && (chords / (chords + other) >= 0.75 || wideGaps));
  if (!ok) return null;
  return { kind: 'chords', prefix, prefixCol, tokens, lineIndex };
}

/** Converte linhas ChordPro ("[G]Santo [D]é") em duas linhas: acordes + letra. */
function expandChordPro(line: string): string[] {
  if (!/\[[A-G][^\]]*\]/.test(line)) return [line];
  const parts = line.split(/(\[[^\]]+\])/);
  let chordLine = '';
  let lyric = '';
  let any = false;
  for (const p of parts) {
    const m = /^\[([^\]]+)\]$/.exec(p);
    if (m && parseChord(m[1])) {
      any = true;
      if (chordLine.length > lyric.length) lyric = lyric.padEnd(chordLine.length, ' ');
      chordLine = chordLine.padEnd(lyric.length, ' ');
      if (chordLine.length && !chordLine.endsWith(' ')) chordLine += ' ';
      chordLine += m[1];
    } else {
      lyric += p;
    }
  }
  if (!any) return [line];
  if (!lyric.trim()) return [chordLine];
  return [chordLine, lyric];
}

export function parseSheet(text: string): SheetLine[] {
  const rawLines = text.replace(/\r\n?/g, '\n').replace(/\t/g, '    ').split('\n');
  const lines: string[] = [];
  for (const l of rawLines) {
    if (/^\s*\{.*\}\s*$/.test(l)) {
      // diretivas ChordPro: {title: ...}, {comment: Refrão}
      const m = /^\s*\{\s*(c|comment|soc|start_of_chorus|eoc|end_of_chorus|t|title|st|subtitle|key|k)\s*:?\s*(.*?)\s*\}\s*$/i.exec(l);
      if (m && /^(c|comment)$/i.test(m[1])) lines.push(`[${m[2]}]`);
      else if (m && /^(soc|start_of_chorus)$/i.test(m[1])) lines.push('[Refrão]');
      continue;
    }
    lines.push(...expandChordPro(l));
  }

  return lines.map((line, i): SheetLine => {
    const t = line.trim();
    if (!t) return { kind: 'empty' };
    if (/^[eBGDAE]\s*\|[-\d|hpbr/\\~x()\s]+/.test(t) || /^[|-]{6,}/.test(t)) return { kind: 'tab', text: line };
    const asChords = classifyChordLine(line, i);
    if (asChords) return asChords;
    if (/^\[[^\]]+\]$/.test(t)) return { kind: 'section', text: t.slice(1, -1) };
    if (t.length <= 32 && SECTION_WORDS.test(t) && (/:$/.test(t) || t.split(/\s+/).length <= 3))
      return { kind: 'section', text: t.replace(/:$/, '') };
    return { kind: 'lyrics', text: line };
  });
}

/** Lista todos os acordes reconhecidos, na ordem em que aparecem. */
export function chordSequence(lines: SheetLine[]): Chord[] {
  const out: Chord[] = [];
  for (const l of lines) if (l.kind === 'chords') for (const t of l.tokens) if (t.chord) out.push(t.chord);
  return out;
}

/** Tokens que estão em linhas de acordes mas não foram reconhecidos. */
export function unknownTokens(lines: SheetLine[]): string[] {
  const out = new Set<string>();
  for (const l of lines) if (l.kind === 'chords') for (const t of l.tokens) if (!t.chord && !t.neutral) out.add(t.core);
  return [...out];
}

// ---------------------------------------------------------------- Renderização

export interface RenderOptions {
  semis: number; // transposição total (já descontado o capo)
  targetKey: Key | null; // tom de destino (para grafia sustenido/bemol)
  simplify: boolean;
  label?: (c: Chord) => string; // ex.: graus/Nashville no lugar do nome
}

export interface Segment {
  text: string;
  chord?: Chord; // acorde já transposto
  original?: string; // texto original do acorde (antes da transposição)
  invalid?: boolean;
  prefix?: boolean;
}

/** Monta a linha de acordes transposta mantendo o alinhamento com a letra. */
export function renderChordLine(line: Extract<SheetLine, { kind: 'chords' }>, opts: RenderOptions): Segment[] {
  const sp = opts.targetKey ?? false;
  const segs: Segment[] = [];
  let len = 0;
  const push = (s: Segment) => {
    segs.push(s);
    len += s.text.length;
  };
  const padTo = (col: number) => {
    if (len < col) push({ text: ' '.repeat(col - len) });
    else if (len > 0) push({ text: ' ' });
  };
  if (line.prefix) {
    padTo(line.prefixCol);
    push({ text: line.prefix, prefix: true });
  }
  for (const t of line.tokens) {
    padTo(t.col);
    if (t.pre) push({ text: t.pre });
    if (t.chord) {
      let c = transposeChord(t.chord, opts.semis, sp);
      if (opts.simplify) c = simplifyChord(c);
      push({ text: opts.label ? opts.label(c) : chordToString(c), chord: c, original: t.core });
    } else {
      push({ text: t.core, invalid: !t.neutral });
    }
    if (t.post) push({ text: t.post });
  }
  return segs;
}

/** Substitui um acorde (pelo texto original) em todo o texto da música. */
export function replaceChordInText(text: string, from: string, to: string): string {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const parsed = parseSheet(text);
  // parseSheet pode expandir linhas ChordPro; para essas, substitui dentro dos colchetes
  if (parsed.length !== lines.length) {
    const esc = from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return text.replace(new RegExp(`\\[${esc}\\]`, 'g'), `[${to}]`);
  }
  return lines
    .map((line, i) => {
      const p = parsed[i];
      if (p.kind !== 'chords') return line;
      let out = line;
      // da direita para a esquerda para não deslocar colunas
      for (const t of [...p.tokens].reverse()) {
        if (t.core !== from) continue;
        const start = t.col + t.pre.length;
        const end = start + t.core.length;
        let after = out.slice(end);
        const diff = to.length - from.length;
        // tenta absorver/ceder espaços para manter o alinhamento do resto da linha
        if (diff > 0) {
          const spaces = /^ */.exec(after)![0].length;
          const remove = Math.min(diff, Math.max(0, spaces - 1));
          if (after.trim()) after = after.slice(remove);
        } else if (diff < 0 && after.trim()) {
          after = ' '.repeat(-diff) + after;
        }
        out = out.slice(0, start) + to + after;
      }
      return out;
    })
    .join('\n');
}

/** Converte o texto inteiro para outro tom (para salvar a cifra já transposta). */
export function transposeText(text: string, semis: number, fromKey: Key | null): string {
  const target = fromKey ? transposeKey(fromKey, semis) : null;
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const parsed = parseSheet(text);
  if (parsed.length !== lines.length) {
    return text.replace(/\[([^\]]+)\]/g, (m, inner) => {
      const c = parseChord(inner);
      return c ? `[${chordToString(transposeChord(c, semis, target ?? false))}]` : m;
    });
  }
  return parsed
    .map((p, i) => {
      if (p.kind !== 'chords') return lines[i];
      return renderChordLine(p, { semis, targetKey: target, simplify: false })
        .map((s) => s.text)
        .join('');
    })
    .join('\n');
}

/** Partes da música (Intro, Refrão…) para navegação rápida. */
export function sectionsOf(lines: SheetLine[]): { line: number; label: string }[] {
  const out: { line: number; label: string }[] = [];
  lines.forEach((l, i) => {
    if (l.kind === 'section') out.push({ line: i, label: l.text });
    else if (l.kind === 'chords' && l.prefix) out.push({ line: i, label: l.prefix.replace(/^\[|\]$|:$/g, '') });
  });
  return out;
}

/**
 * Limpa texto colado de sites de cifra: tira linhas de interface ("Composição de…",
 * "Exibir cifra…") e extrai o tom e o capotraste informados.
 */
export function cleanPasted(text: string): { content: string; key?: string; capo?: number } {
  let key: string | undefined;
  let capo: number | undefined;
  const JUNK =
    /^\s*(composi[çc][ãa]o( de)?|colabora[çc][ãa]o|cifra club|exibir cifra|simplificar cifra|auto ?rolagem|afina[çc][ãa]o|tutorial|ver mais|imprimir|\d+[.,]?\d*\s*(mil\s*)?(exibi[çc][õo]es|visualiza[çc][õo]es))\b/i;
  const out: string[] = [];
  for (const raw of text.replace(/\r\n?/g, '\n').replace(/\t/g, '    ').split('\n')) {
    const line = raw.replace(/\s+$/, '');
    const k = /^\s*tom:\s*([A-G][#b]?m?)\b/i.exec(line);
    if (k) {
      key = k[1][0].toUpperCase() + k[1].slice(1);
      continue;
    }
    const c = /capotraste\s+na\s+(\d+)/i.exec(line);
    if (c) {
      capo = Number(c[1]);
      continue;
    }
    if (JUNK.test(line)) continue;
    out.push(line);
  }
  const content = out.join('\n').replace(/\n{3,}/g, '\n\n').replace(/^\n+|\n+$/g, '');
  return { content, key, capo };
}
