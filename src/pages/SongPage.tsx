import { useMemo, useState } from 'react';
import { actions, useStore } from '../state/store';
import { analyze, go, keyName, semisBetween, useSongModel } from '../lib';
import { type Key, transposeKey } from '../music/theory';
import { replaceChordInText, transposeText } from '../music/sheet';
import { Sheet } from '../components/Sheet';
import { Controls } from '../components/Controls';
import { AnalysisPanel } from '../components/AnalysisPanel';

export function SongPage({ id }: { id: string }) {
  const { songs, settings } = useStore();
  const song = songs.find((s) => s.id === id);
  const model = useSongModel(song);
  const [target, setTarget] = useState<Key | null>(null);
  const [capo, setCapo] = useState(0);
  const [simplify, setSimplify] = useState(false);
  const [showPanel, setShowPanel] = useState(true);

  const targetKey = target ?? model?.key ?? { tonic: 0, minor: false };
  const semis = model ? semisBetween(model.key, targetKey) : 0;
  const analysis = useMemo(() => (model ? analyze(model, semis, targetKey) : null), [model, semis, targetKey.tonic]);

  if (!song || !model || !analysis) {
    return (
      <div className="page">
        <p>Música não encontrada.</p>
        <a href="#/">Voltar</a>
      </div>
    );
  }

  const shapeKey = transposeKey(targetKey, -capo);

  const applyFix = (from: string, to: string) => {
    actions.saveSong({ ...song, content: replaceChordInText(song.content, from, to) });
  };

  const fixKey = () => {
    if (!confirm(`Reescrever a cifra em ${keyName(targetKey)}? O tom original (${keyName(model.key)}) será substituído.`)) return;
    actions.saveSong({ ...song, content: transposeText(song.content, semis, model.key), key: keyName(targetKey) });
    setTarget(null);
  };

  return (
    <div className="page song-page">
      <div className="page-head">
        <div>
          <h1>{song.title}</h1>
          <div className="muted">
            {song.artist}
            {song.bpm ? ` · ${song.bpm} BPM` : ''}
          </div>
        </div>
        <div className="row">
          <button type="button" onClick={() => setShowPanel(!showPanel)} aria-pressed={showPanel}>
            {showPanel ? 'Ocultar análise' : 'Análise'}
          </button>
          <button type="button" onClick={() => go(`editar/${song.id}`)}>
            Editar
          </button>
        </div>
      </div>

      <Controls originalKey={model.key} targetKey={targetKey} onTargetKey={setTarget} capo={capo} onCapo={setCapo} simplify={simplify} onSimplify={setSimplify} settings={settings} />
      {semis !== 0 && (
        <div className="row small">
          <button type="button" className="ghost small" onClick={fixKey}>
            Salvar a cifra em {keyName(targetKey)}
          </button>
        </div>
      )}

      {song.notes && <div className="notes">{song.notes}</div>}

      <div className={'song-layout' + (showPanel ? ' with-panel' : '')}>
        <Sheet lines={model.lines} semis={semis - capo} shapeKey={shapeKey} soundingKey={targetKey} simplify={simplify} notation={settings.notation} fontSize={settings.fontSize} flagged={analysis.flagged} />
        {showPanel && <AnalysisPanel model={model} analysis={analysis} semis={semis} target={targetKey} onApplyFix={applyFix} onCapo={setCapo} />}
      </div>
    </div>
  );
}
