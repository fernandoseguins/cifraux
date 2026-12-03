import { describe, expect, it } from 'vitest';
import {
  chordNotes,
  chordQuality,
  chordToString,
  keyName,
  parseChord,
  parseKey,
  spellInKey,
  transposeChord,
} from './theory';
import { chordSequence, parseSheet, renderChordLine, replaceChordInText, transposeText, unknownTokens } from './sheet';
import { analyzeIssues, detectKey, nashvilleFor, romanFor, suggestHarmony } from './analysis';
import { suggestTransitions, transitionDifficulty } from './transitions';

const K = (s: string) => parseKey(s)!;
const C = (s: string) => parseChord(s)!;

describe('acordes', () => {
  it('reconhece notação brasileira e internacional', () => {
    for (const s of ['C', 'Am', 'G7', 'F7M', 'Bm7(b5)', 'D4', 'E7(9)', 'C/E', 'Gsus4', 'Cadd9', 'Bº', 'A#m7', 'Eb6/9', 'F#m7/C#', 'C(9)'])
      expect(parseChord(s), s).not.toBeNull();
    for (const s of ['Santo', 'Em Ti', 'Deus', 'x2', 'Hm', 'Cx']) expect(parseChord(s), s).toBeNull();
  });

  it('identifica a qualidade', () => {
    expect(chordQuality(C('Am7'))).toBe('min');
    expect(chordQuality(C('C7M'))).toBe('maj');
    expect(chordQuality(C('Cmaj7'))).toBe('maj');
    expect(chordQuality(C('Bm7(b5)'))).toBe('dim');
    expect(chordQuality(C('D4'))).toBe('sus');
    expect(chordQuality(C('G7(4)'))).toBe('sus');
  });

  it('transpõe com grafia correta pelo tom', () => {
    expect(chordToString(transposeChord(C('G/B'), 2, K('A')))).toBe('A/C#');
    expect(chordToString(transposeChord(C('A#'), 0, K('F')))).toBe('Bb');
    expect(spellInKey(10, K('G'))).toBe('Bb'); // bIII
    expect(spellInKey(10, K('B'))).toBe('A#'); // VII
  });

  it('lista notas do acorde', () => {
    expect(chordNotes(C('G7'), K('C'))).toEqual(['G', 'B', 'D', 'F']);
    expect(chordNotes(C('Am7(9)'), K('C'))).toEqual(['A', 'B', 'C', 'E', 'G']);
  });
});

const SONG = `[Intro] G  D  Em  C

[Primeira Parte]
G              D
Tu és santo, Senhor
Em            C
Digno de louvor
G         D/F#      Em   C
Nada se compara a Ti

[Refrão]
C        D       G
Te adoramos aqui
`;

describe('cifra', () => {
  const lines = parseSheet(SONG);
  it('classifica linhas', () => {
    expect(lines[0].kind).toBe('chords');
    expect(lines[2]).toEqual({ kind: 'section', text: 'Primeira Parte' });
    expect(lines[3].kind).toBe('chords');
    expect(lines[4].kind).toBe('lyrics');
  });

  it('extrai a sequência e detecta o tom', () => {
    const seq = chordSequence(lines);
    expect(seq.map(chordToString).slice(0, 4)).toEqual(['G', 'D', 'Em', 'C']);
    expect(keyName(detectKey(seq)!)).toBe('G');
  });

  it('não confunde letra com acordes', () => {
    const l = parseSheet('E a graça de Deus\nEm Ti eu confio\nA Ele a glória');
    expect(l.every((x) => x.kind === 'lyrics')).toBe(true);
  });

  it('mantém alinhamento ao transpor', () => {
    const line = lines[3];
    if (line.kind !== 'chords') throw new Error();
    const text = renderChordLine(line, { semis: 2, targetKey: K('A'), simplify: false }).map((s) => s.text).join('');
    expect(text).toBe('A              E');
  });

  it('transpõe o texto inteiro', () => {
    const t = transposeText(SONG, 2, K('G'));
    expect(t).toContain('A         E/G#      F#m  D');
  });

  it('converte ChordPro', () => {
    const l = parseSheet('[G]Santo, [D]santo');
    expect(l[0].kind).toBe('chords');
    expect(l[1]).toEqual({ kind: 'lyrics', text: 'Santo, santo' });
  });

  it('aponta acorde não reconhecido numa linha de acordes', () => {
    expect(unknownTokens(parseSheet('G   D   Emm7  C'))).toEqual(['Emm7']);
    expect(unknownTokens(parseSheet('Emm      A       D'))).toEqual(['Emm']);
    expect(parseSheet('E A Deus')[0].kind).toBe('lyrics');
  });

  it('substitui acorde no texto', () => {
    expect(replaceChordInText('G   D   E   C\nletra', 'E', 'Em')).toBe('G   D   Em  C\nletra');
  });
});

describe('análise', () => {
  it('graus e Nashville', () => {
    expect(romanFor(C('Em'), K('G'))).toBe('vi');
    expect(nashvilleFor(C('D/F#'), K('G'))).toBe('5/7');
    expect(nashvilleFor(C('Am7'), K('G'))).toBe('2m7');
  });

  it('classifica cromatismos', () => {
    const seq = ['G', 'E7', 'Am', 'D', 'G', 'F', 'C', 'Cm', 'G', 'G#m'].map(C);
    const issues = analyzeIssues(seq, K('G'));
    const t = issues.map((i) => i.title).join('\n');
    expect(t).toMatch(/E7: dominante secundária/);
    expect(t).toMatch(/F: bVII/);
    expect(t).toMatch(/Cm: iv menor/);
    const g = issues.find((i) => i.chordText === 'G#m')!;
    expect(g.severity).toBe('atencao');
    expect(chordToString(g.fix!)).toBe('Am');
  });

  it('sugere correção de qualidade', () => {
    const issues = analyzeIssues(['G', 'C', 'B', 'D'].map(C), K('G'));
    const b = issues.find((i) => i.chordText === 'B')!;
    expect(chordToString(b.fix!)).toBe('Bm');
  });

  it('gera sugestões de rearmonização', () => {
    const s = suggestHarmony(['G', 'Em', 'C', 'D', 'G'].map(C), K('G'));
    const kinds = s.map((x) => x.kind);
    expect(kinds).toContain('ii-V-I');
    expect(kinds).toContain('dominante-secundaria');
    expect(kinds).toContain('baixo');
    expect(kinds).toContain('final');
  });
});

describe('transições', () => {
  it('G → A sugere subida com E7', () => {
    const t = suggestTransitions(K('G'), K('A'));
    expect(t.some((x) => x.chords.map(chordToString).includes('E7'))).toBe(true);
    expect(t[0].level).toBe('fácil');
  });
  it('G → C: tônica vira dominante', () => {
    expect(suggestTransitions(K('G'), K('C')).some((x) => x.name === 'Tônica vira dominante')).toBe(true);
    expect(transitionDifficulty(K('G'), K('C'))).toBe('fácil');
  });
  it('acorde pivô', () => {
    const p = suggestTransitions(K('D'), K('G')).find((x) => x.name.startsWith('Acorde pivô'))!;
    expect(p).toBeTruthy();
  });
});

import { guitarShape, pianoVoicing } from './diagrams';

describe('desenhos de acordes', () => {
  it('formas abertas e com pestana', () => {
    expect(guitarShape(C('G'))!.frets).toEqual([3, 2, 0, 0, 0, 3]);
    expect(guitarShape(C('D/F#'))!.frets).toEqual([2, null, 0, 2, 3, 2]);
    const f = guitarShape(C('F'))!;
    expect(f.frets).toEqual([1, 3, 3, 2, 1, 1]);
    expect(f.barre).toBe(1);
    const bm = guitarShape(C('Bm'))!;
    expect(bm.frets).toEqual([null, 2, 4, 4, 3, 2]);
    expect(guitarShape(C('C#m7'))!.frets).toEqual([null, 4, 6, 4, 5, 4]);
    expect(guitarShape(C('Am7(9)'))!.simplified).toBe(true);
    expect(guitarShape(C('Bm7(b5)'))!.frets).toEqual([null, 2, 3, 2, 3, null]);
  });
  it('teclado em posição fechada', () => {
    expect(pianoVoicing(C('Cadd9')).notes).toEqual([0, 2, 4, 7]);
    expect(pianoVoicing(C('G/B'))).toEqual({ notes: [7, 11, 14], bass: 11 });
  });
});

import { decodeShare, encodeShare } from '../state/share';

describe('compartilhar por link', () => {
  it('codifica e decodifica', async () => {
    const song = { id: 'a1', title: 'Teste ç', artist: '', key: 'G', content: SONG, updatedAt: 1 };
    const enc = await encodeShare({ v: 1, songs: [song] });
    expect(enc).toMatch(/^[A-Za-z0-9_-]+$/);
    const big = await encodeShare({ v: 1, songs: [{ ...song, content: SONG.repeat(6) }] });
    expect(big.length).toBeLessThan(SONG.length * 2); // compacta bem cifras reais
    expect((await decodeShare(enc)).songs[0]).toEqual(song);
  });
});

import { cleanPasted } from './sheet';

describe('colar de site', () => {
  it('extrai tom e capo e remove lixo', () => {
    const r = cleanPasted('Tom: Em (forma dos acordes no tom de Dm)\nCapotraste na 2ª casa\n\n\n\n[Intro] Em  C\nComposição de Fulano\n');
    expect(r.key).toBe('Em');
    expect(r.capo).toBe(2);
    expect(r.content).toBe('[Intro] Em  C');
  });
});
