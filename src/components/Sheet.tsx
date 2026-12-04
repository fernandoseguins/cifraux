import { Fragment, useState } from 'react';
import { type Chord, type Key, chordNotes, chordToString } from '../music/theory';
import { type SheetLine, renderChordLine } from '../music/sheet';
import { diatonicChords, nashvilleFor, romanFor } from '../music/analysis';
import type { Settings, ViewMode } from '../state/store';
import { GuitarDiagram, PianoDiagram } from './Diagrams';

interface Props {
  lines: SheetLine[];
  semis: number; // transposição a aplicar (do tom original até as formas tocadas)
  shapeKey: Key; // tom das formas exibidas (tom alvo menos capo)
  soundingKey: Key; // tom real
  simplify: boolean;
  notation: Settings['notation'];
  fontSize: number;
  flagged?: Set<string>; // acordes originais com apontamentos
  view?: ViewMode;
  columns?: boolean;
  interactive?: boolean; // tocar no acorde abre detalhes
}

type Block = { kind: 'line'; i: number } | { kind: 'pair'; i: number }; // pair = acordes + letra (não separar)

/** Filtra as linhas pelo modo de visualização e agrupa acorde+letra. */
function layout(lines: SheetLine[], view: ViewMode): Block[] {
  const out: Block[] = [];
  let lastEmpty = true;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (l.kind === 'empty') {
      if (!lastEmpty) out.push({ kind: 'line', i });
      lastEmpty = true;
      continue;
    }
    if (view === 'letra' && (l.kind === 'chords' || l.kind === 'tab')) continue;
    if (view === 'acordes' && l.kind === 'lyrics') continue;
    lastEmpty = false;
    if (view === 'completo' && l.kind === 'chords' && lines[i + 1]?.kind === 'lyrics') {
      out.push({ kind: 'pair', i });
      i++;
    } else out.push({ kind: 'line', i });
  }
  return out;
}

export function Sheet({ lines, semis, shapeKey, soundingKey, simplify, notation, fontSize, flagged, view = 'completo', columns, interactive = true }: Props) {
  const [info, setInfo] = useState<{ chord: Chord; line: number } | null>(null);
  const label =
    notation === 'graus'
      ? (c: Chord) => romanFor(c, shapeKey)
      : notation === 'nashville'
        ? (c: Chord) => nashvilleFor(c, shapeKey)
        : undefined;

  const renderLine = (i: number) => {
    const l = lines[i];
    switch (l.kind) {
      case 'empty':
        return <div key={i} data-li={i} className="sl-empty" />;
      case 'section':
        return (
          <div key={i} data-li={i} className="sl-section" data-line={i}>
            {l.text}
          </div>
        );
      case 'lyrics':
        return (
          <div key={i} data-li={i} className="sl-lyrics">
            {view === 'letra' ? l.text.trim() : l.text}
          </div>
        );
      case 'tab':
        return (
          <div key={i} data-li={i} className="sl-tab">
            {l.text}
          </div>
        );
      case 'chords': {
        const segs = renderChordLine(l, { semis, targetKey: shapeKey, simplify, label });
        return (
          <div key={i} data-li={i} className="sl-chords" data-line={l.prefix ? i : undefined}>
            {segs.map((s, j) =>
              s.chord ? (
                interactive ? (
                  <button
                    key={j}
                    type="button"
                    className={'chord' + (flagged?.has(s.original!) ? ' flagged' : '')}
                    onClick={(e) => {
                      e.stopPropagation();
                      setInfo(info && info.line === i && chordToString(info.chord) === chordToString(s.chord!) ? null : { chord: s.chord!, line: i });
                    }}
                  >
                    {s.text}
                  </button>
                ) : (
                  <span key={j} className="chord">
                    {s.text}
                  </span>
                )
              ) : s.invalid ? (
                <span key={j} className="chord invalid" title="Acorde não reconhecido">
                  {s.text}
                </span>
              ) : s.prefix ? (
                <span key={j} className="sl-prefix">
                  {s.text}
                </span>
              ) : (
                <Fragment key={j}>{s.text}</Fragment>
              ),
            )}
          </div>
        );
      }
    }
  };

  const blocks = layout(lines, view);
  const popup = info && <ChordInfo chord={info.chord} shapeKey={shapeKey} semisCapo={soundingKey.tonic - shapeKey.tonic} onClose={() => setInfo(null)} />;

  return (
    <div className={`sheet view-${view}${columns ? ' cols' : ''}`} style={{ fontSize }}>
      {blocks.map((b) =>
        b.kind === 'pair' ? (
          <div key={b.i} data-li={b.i} className="sl-pair">
            {renderLine(b.i)}
            {renderLine(b.i + 1)}
            {info?.line === b.i && popup}
          </div>
        ) : (
          <Fragment key={b.i}>
            {renderLine(b.i)}
            {info?.line === b.i && popup}
          </Fragment>
        ),
      )}
      {blocks.length === 0 && <p className="muted">{view === 'letra' ? 'Sem letra nesta cifra.' : 'Cifra vazia.'}</p>}
    </div>
  );
}

function ChordInfo({ chord, shapeKey, semisCapo, onClose }: { chord: Chord; shapeKey: Key; semisCapo: number; onClose: () => void }) {
  const d = diatonicChords(shapeKey).find((x) => x.triad.root === chord.root);
  return (
    <div className="chord-info" role="dialog" onClick={(e) => e.stopPropagation()}>
      <div className="ci-head">
        <strong>{chordToString(chord)}</strong>
        <span className="muted">
          grau {romanFor(chord, shapeKey)} · Nashville {nashvilleFor(chord, shapeKey)}
        </span>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Fechar">
          ×
        </button>
      </div>
      <div>
        Notas: <strong>{chordNotes(chord, shapeKey).join(' – ')}</strong>
        {d && <span className="muted"> · {d.func}</span>}
      </div>
      {semisCapo !== 0 && <div className="muted small">Forma com capotraste (soa {((semisCapo % 12) + 12) % 12} semitons acima).</div>}
      <div className="ci-diagrams">
        <GuitarDiagram chord={chord} />
        <PianoDiagram chord={chord} spelling={shapeKey} />
      </div>
    </div>
  );
}
