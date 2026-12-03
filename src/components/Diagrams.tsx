import { type Chord, type Key, chordToString, pcName, spell } from '../music/theory';
import { guitarShape, pianoVoicing } from '../music/diagrams';

export function GuitarDiagram({ chord, size = 1 }: { chord: Chord; size?: number }) {
  const shape = guitarShape(chord);
  if (!shape) return <div className="diagram-empty muted small">sem desenho</div>;
  const played = shape.frets.filter((f): f is number => f !== null && f > 0);
  const maxF = played.length ? Math.max(...played) : 0;
  const minF = played.length ? Math.min(...played) : 0;
  const base = maxF <= 4 ? 1 : minF; // casa inicial exibida
  const FRETS = 5;
  const W = 96;
  const H = 116;
  const x0 = 14;
  const y0 = 22;
  const sx = (W - 2 * x0 + 4) / 5;
  const sy = (H - y0 - 8) / FRETS;
  const strX = (i: number) => x0 + i * sx;
  const fretY = (f: number) => y0 + (f - base + 0.5) * sy;
  const barre = shape.barre;
  const barreStrings = barre !== undefined ? shape.frets.map((f, i) => (f === barre ? i : -1)).filter((i) => i >= 0) : [];

  return (
    <svg className="diagram" viewBox={`0 0 ${W} ${H}`} width={W * size} height={H * size} role="img" aria-label={`Violão: ${chordToString(chord)}`}>
      {base > 1 && (
        <text x={2} y={fretY(base) + 4} className="dg-fretnum">
          {base}
        </text>
      )}
      {/* pestana do braço (nut) */}
      <line x1={strX(0)} x2={strX(5)} y1={y0} y2={y0} className={base === 1 ? 'dg-nut' : 'dg-line'} />
      {Array.from({ length: FRETS }, (_, i) => (
        <line key={'f' + i} x1={strX(0)} x2={strX(5)} y1={y0 + (i + 1) * sy} y2={y0 + (i + 1) * sy} className="dg-line" />
      ))}
      {Array.from({ length: 6 }, (_, i) => (
        <line key={'s' + i} x1={strX(i)} x2={strX(i)} y1={y0} y2={y0 + FRETS * sy} className="dg-line" />
      ))}
      {barreStrings.length >= 2 && (
        <rect
          x={strX(barreStrings[0]) - 5}
          y={fretY(barre!) - 5}
          width={strX(barreStrings[barreStrings.length - 1]) - strX(barreStrings[0]) + 10}
          height={10}
          rx={5}
          className="dg-dot"
        />
      )}
      {shape.frets.map((f, i) =>
        f === null ? (
          <text key={i} x={strX(i)} y={y0 - 6} textAnchor="middle" className="dg-mark">
            ×
          </text>
        ) : f === 0 ? (
          <circle key={i} cx={strX(i)} cy={y0 - 9} r={3.5} className="dg-open" />
        ) : (
          <circle key={i} cx={strX(i)} cy={fretY(f)} r={5} className="dg-dot" />
        ),
      )}
    </svg>
  );
}

const WHITE = [0, 2, 4, 5, 7, 9, 11];
const BLACK_POS: Record<number, number> = { 1: 1, 3: 2, 6: 4, 8: 5, 10: 6 }; // índice da tecla branca à direita

export function PianoDiagram({ chord, spelling, size = 1 }: { chord: Chord; spelling: Key | boolean; size?: number }) {
  const { notes, bass } = pianoVoicing(chord);
  // com baixo: 1 oitava para o baixo + 2 para o acorde
  const offset = bass !== undefined ? 12 : 0;
  const octaves = bass !== undefined ? 3 : 2;
  const on = new Set(notes.map((x) => x + offset));
  const ww = 12;
  const W = octaves * 7 * ww;
  const H = 56;
  const whites: { abs: number; x: number }[] = [];
  const blacks: { abs: number; x: number }[] = [];
  for (let o = 0; o < octaves; o++) {
    WHITE.forEach((pc, i) => whites.push({ abs: o * 12 + pc, x: (o * 7 + i) * ww }));
    for (const [pc, pos] of Object.entries(BLACK_POS)) blacks.push({ abs: o * 12 + Number(pc), x: (o * 7 + pos) * ww - 4 });
  }
  const cls = (abs: number, black: boolean) =>
    bass !== undefined && abs === bass ? 'pk-bass' : on.has(abs) ? 'pk-on' : black ? 'pk-black' : 'pk-white';
  return (
    <div className="piano-wrap">
      <svg className="diagram piano" viewBox={`0 0 ${W} ${H}`} width={W * size} height={H * size} role="img" aria-label={`Teclado: ${chordToString(chord)}`}>
        {whites.map((k) => (
          <rect key={k.abs} x={k.x} y={0} width={ww} height={H} className={cls(k.abs, false)} />
        ))}
        {blacks.map((k) => (
          <rect key={k.abs} x={k.x} y={0} width={8} height={H * 0.6} className={cls(k.abs, true)} />
        ))}
      </svg>
      <div className="muted small">
        {bass !== undefined && (
          <>
            baixo <strong>{spell(bass, spelling)}</strong> ·{' '}
          </>
        )}
        {notes.map((x) => spell(x % 12, spelling) || pcName(x, false)).join(' ')}
      </div>
    </div>
  );
}
