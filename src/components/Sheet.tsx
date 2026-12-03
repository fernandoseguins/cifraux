import { Fragment, useState } from 'react';
import { type Chord, type Key, chordNotes, chordToString } from '../music/theory';
import { type SheetLine, renderChordLine } from '../music/sheet';
import { diatonicChords, nashvilleFor, romanFor } from '../music/analysis';
import { GuitarDiagram, PianoDiagram } from './Diagrams';
import type { Settings } from '../state/store';

interface Props {
  lines: SheetLine[];
  semis: number; // transposição a aplicar (do tom original até as formas tocadas)
  shapeKey: Key; // tom das formas exibidas (tom alvo menos capo)
  soundingKey: Key; // tom real (para graus)
  simplify: boolean;
  notation: Settings['notation'];
  fontSize: number;
  flagged?: Set<string>; // acordes originais com apontamentos
}

export function Sheet({ lines, semis, shapeKey, soundingKey, simplify, notation, fontSize, flagged }: Props) {
  const [info, setInfo] = useState<{ chord: Chord; line: number } | null>(null);
  const label =
    notation === 'graus'
      ? (c: Chord) => romanFor(c, shapeKey)
      : notation === 'nashville'
        ? (c: Chord) => nashvilleFor(c, shapeKey)
        : undefined;

  return (
    <div className="sheet" style={{ fontSize }}>
      {lines.map((l, i) => {
        let el: React.ReactNode;
        switch (l.kind) {
          case 'empty':
            el = <div className="sl-empty" />;
            break;
          case 'section':
            el = (
              <div className="sl-section" data-line={i}>
                {l.text}
              </div>
            );
            break;
          case 'lyrics':
            el = <div className="sl-lyrics">{l.text}</div>;
            break;
          case 'tab':
            el = <div className="sl-tab">{l.text}</div>;
            break;
          case 'chords': {
            const segs = renderChordLine(l, { semis, targetKey: shapeKey, simplify, label });
            el = (
              <div className="sl-chords" data-line={l.prefix ? i : undefined}>
                {segs.map((s, j) =>
                  s.chord ? (
                    <button
                      key={j}
                      type="button"
                      className={'chord' + (flagged?.has(s.original!) ? ' flagged' : '')}
                      onClick={() => setInfo(info && info.line === i && chordToString(info.chord) === chordToString(s.chord!) ? null : { chord: s.chord!, line: i })}
                    >
                      {s.text}
                    </button>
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
            break;
          }
        }
        return (
          <Fragment key={i}>
            {el}
            {info && info.line === i && <ChordInfo chord={info.chord} shapeKey={shapeKey} semisCapo={soundingKey.tonic - shapeKey.tonic} onClose={() => setInfo(null)} />}
          </Fragment>
        );
      })}
    </div>
  );
}

function ChordInfo({ chord, shapeKey, semisCapo, onClose }: { chord: Chord; shapeKey: Key; semisCapo: number; onClose: () => void }) {
  const d = diatonicChords(shapeKey).find((x) => x.triad.root === chord.root);
  return (
    <div className="chord-info" role="dialog">
      <div className="ci-head">
        <strong>{chordToString(chord)}</strong>
        <span className="muted">grau {romanFor(chord, shapeKey)} · Nashville {nashvilleFor(chord, shapeKey)}</span>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Fechar">
          ×
        </button>
      </div>
      <div>
        Notas: <strong>{chordNotes(chord, shapeKey).join(' – ')}</strong>
      </div>
      {d && <div className="muted">Função no tom: {d.func}</div>}
      {semisCapo !== 0 && <div className="muted">Com capotraste: forma exibida; o som real está {((semisCapo % 12) + 12) % 12} semitons acima.</div>}
      <div className="ci-diagrams">
        <GuitarDiagram chord={chord} />
        <PianoDiagram chord={chord} spelling={shapeKey} />
      </div>
    </div>
  );
}
