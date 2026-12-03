import { useState } from 'react';
import { type Chord, type Key, chordToString, keyName } from '../music/theory';
import { capoOptions, diatonicChords } from '../music/analysis';
import type { Analysis, SongModel } from '../lib';
import { transposeChord, transposeKey } from '../music/theory';
import { GuitarDiagram, PianoDiagram } from './Diagrams';

interface Props {
  model: SongModel;
  analysis: Analysis;
  semis: number;
  target: Key;
  onApplyFix?: (from: string, to: string) => void;
  onCapo?: (capo: number) => void;
  capo?: number;
}

type Tab = 'correcoes' | 'sugestoes' | 'acordes' | 'campo';

export function AnalysisPanel({ model, analysis, semis, target, onApplyFix, onCapo, capo = 0 }: Props) {
  const [tab, setTab] = useState<Tab>('correcoes');
  const { issues, suggestions } = analysis;
  const showList = (cs: Chord[]) => cs.map(chordToString).join('  →  ');
  const warnCount = issues.filter((i) => i.severity !== 'info').length;

  return (
    <aside className="panel">
      <div className="panel-head">
        <div>
          <div className="muted small">Tom {model.declaredKey ? 'da música' : 'detectado'}</div>
          <strong className="big-key">{keyName(target)}</strong>
          {semis !== 0 && <span className="muted small"> · original {keyName(model.key)}</span>}
        </div>
      </div>
      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'correcoes'} className={tab === 'correcoes' ? 'on' : ''} onClick={() => setTab('correcoes')}>
          Correções {warnCount > 0 && <span className="badge warn">{warnCount}</span>}
        </button>
        <button role="tab" aria-selected={tab === 'sugestoes'} className={tab === 'sugestoes' ? 'on' : ''} onClick={() => setTab('sugestoes')}>
          Harmonia {suggestions.length > 0 && <span className="badge">{suggestions.length}</span>}
        </button>
        <button role="tab" aria-selected={tab === 'acordes'} className={tab === 'acordes' ? 'on' : ''} onClick={() => setTab('acordes')}>
          Acordes
        </button>
        <button role="tab" aria-selected={tab === 'campo'} className={tab === 'campo' ? 'on' : ''} onClick={() => setTab('campo')}>
          Campo
        </button>
      </div>

      {tab === 'correcoes' && (
        <div className="list">
          {issues.length === 0 && <p className="empty-note">Nenhum problema encontrado: todos os acordes fazem sentido no tom. ✔</p>}
          {issues.map((it, i) => {
            const fixShown = it.fix ? chordToString(it.fix) : it.fixText;
            const fixOriginal = it.fix ? analysis.fixToOriginal(it.fix) : it.fixText;
            return (
              <div key={i} className={'card issue ' + it.severity}>
                <div className="issue-tag">{it.severity === 'erro' ? 'Erro' : it.severity === 'atencao' ? 'Atenção' : 'Info'}</div>
                <div className="card-title">{it.title}</div>
                <div className="card-detail">{it.detail}</div>
                {fixShown && fixOriginal && onApplyFix && it.chordText && (
                  <button type="button" className="small" onClick={() => onApplyFix(analysis.toOriginal(it.chordText), fixOriginal)}>
                    Trocar {it.chordText} por {fixShown} na cifra
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {tab === 'sugestoes' && (
        <div className="list">
          {suggestions.length === 0 && <p className="empty-note">Sem sugestões para esta progressão.</p>}
          {suggestions.map((s, i) => (
            <div key={i} className="card">
              <div className="card-title">{s.title}</div>
              <div className="prog">
                <span className="prog-from">{showList(s.from)}</span>
                <span className="arrow">⇒</span>
                <span className="prog-to">{showList(s.to)}</span>
              </div>
              <div className="card-detail">{s.detail}</div>
            </div>
          ))}
          {suggestions.length > 0 && <p className="muted small">São ideias para o ensaio: teste com a banda antes de levar para o culto.</p>}
        </div>
      )}

      {tab === 'acordes' && <ChordsTab model={model} semis={semis - capo} shapeKey={transposeKey(target, -capo)} capo={capo} />}
      {tab === 'campo' && <FieldTab target={target} onCapo={onCapo} />}
    </aside>
  );
}

function FieldTab({ target, onCapo }: { target: Key; onCapo?: (n: number) => void }) {
  const field = diatonicChords(target);
  const capos = capoOptions(target).filter((c) => c.easy);
  return (
    <div className="list">
      <div className="card">
        <div className="card-title">Campo harmônico de {keyName(target)}</div>
        <table className="field">
          <thead>
            <tr>
              <th>Grau</th>
              <th>Acorde</th>
              <th>Com 7ª</th>
              <th>Nº</th>
              <th>Função</th>
            </tr>
          </thead>
          <tbody>
            {field.map((d) => (
              <tr key={d.degree}>
                <td>{d.roman}</td>
                <td className="chord-cell">{chordToString(d.triad)}</td>
                <td className="chord-cell">{chordToString(d.seventh)}</td>
                <td>{d.nashville}</td>
                <td className="muted small">{d.func}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="card">
        <div className="card-title">Capotraste para violão</div>
        {capos.length === 0 && <div className="card-detail">Nenhuma posição com formas abertas fáceis até a 7ª casa.</div>}
        <div className="chips">
          {capos.map((c) => (
            <button key={c.capo} type="button" className="chip" onClick={() => onCapo?.(c.capo)} disabled={!onCapo}>
              {c.capo === 0 ? 'Sem capo' : `Capo ${c.capo}`} · forma {keyName(c.shapeKey)}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function ChordsTab({ model, semis, shapeKey, capo }: { model: SongModel; semis: number; shapeKey: Key; capo: number }) {
  const [inst, setInst] = useState<'violao' | 'teclado'>('violao');
  const seen = new Map<string, Chord>();
  for (const c of model.seq) {
    const t = transposeChord(c, semis, shapeKey);
    seen.set(chordToString(t), t);
  }
  const chords = [...seen.values()];
  return (
    <div className="list">
      <div className="ctl-group seg">
        <button type="button" className={inst === 'violao' ? 'on' : ''} onClick={() => setInst('violao')}>
          Violão
        </button>
        <button type="button" className={inst === 'teclado' ? 'on' : ''} onClick={() => setInst('teclado')}>
          Teclado
        </button>
      </div>
      {capo > 0 && inst === 'violao' && <div className="muted small">Formas com capotraste na {capo}ª casa.</div>}
      <div className={'chord-grid ' + inst}>
        {chords.map((c) => (
          <figure key={chordToString(c)} className="chord-fig">
            <figcaption>{chordToString(c)}</figcaption>
            {inst === 'violao' ? <GuitarDiagram chord={c} /> : <PianoDiagram chord={c} spelling={shapeKey} size={0.8} />}
          </figure>
        ))}
      </div>
      <p className="muted small">Acordes com 9ª, 11ª etc. aparecem na forma básica no violão; no teclado mostram todas as notas.</p>
    </div>
  );
}
