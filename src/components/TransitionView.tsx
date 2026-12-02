import { useState } from 'react';
import { type Key, chordToString, keyName } from '../music/theory';
import { describeInterval, suggestTransitions, transitionDifficulty } from '../music/transitions';

export function TransitionView({ from, to, bpmFrom, bpmTo, defaultOpen, big }: { from: Key; to: Key; bpmFrom?: number; bpmTo?: number; defaultOpen?: boolean; big?: boolean }) {
  const [open, setOpen] = useState(!!defaultOpen);
  const list = suggestTransitions(from, to);
  const diff = transitionDifficulty(from, to);
  const best = list[0];
  const bpmGap = bpmFrom && bpmTo ? bpmTo - bpmFrom : 0;
  return (
    <div className={'transition' + (big ? ' big' : '')}>
      <button type="button" className="transition-head" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span className={'diff ' + diff}>{diff}</span>
        <span>
          {keyName(from)} → {keyName(to)} <span className="muted">({describeInterval(from, to)})</span>
        </span>
        <span className="prog-to">{best.chords.map(chordToString).join(' → ')}</span>
        <span className="muted">{open ? '▲' : '▼'}</span>
      </button>
      {Math.abs(bpmGap) >= 15 && (
        <div className="bpm-note">
          Andamento muda {bpmFrom} → {bpmTo} BPM: {bpmGap > 0 ? 'combine a virada/contagem do baterista' : 'use um pad/ambiência para desacelerar'}.
        </div>
      )}
      {open && (
        <div className="transition-list">
          {list.map((t, i) => (
            <div key={i} className="card">
              <div className="card-title">
                {t.name} <span className={'lvl ' + t.level}>{t.level}</span>
              </div>
              <div className="prog">
                <span className="prog-to">{t.chords.map(chordToString).join('  →  ')}</span>
              </div>
              <div className="card-detail">{t.detail}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
