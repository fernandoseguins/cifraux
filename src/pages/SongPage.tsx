import { useMemo, useState } from 'react';
import { actions, useStore } from '../state/store';
import { analyze, go, keyName, semisBetween, useSongModel } from '../lib';
import { type Key, transposeKey } from '../music/theory';
import { replaceChordInText, transposeText } from '../music/sheet';
import { Sheet } from '../components/Sheet';
import { Controls } from '../components/Controls';
import { AnalysisPanel } from '../components/AnalysisPanel';
import { Metronome } from '../components/Metronome';
import { SectionNav } from '../components/SectionNav';
import { shareLink, shareOrCopy } from '../state/share';

export function SongPage({ id }: { id: string }) {
  const { songs, settings } = useStore();
  const song = songs.find((s) => s.id === id);
  const model = useSongModel(song);
  const [target, setTarget] = useState<Key | null>(null);
  const [capo, setCapo] = useState(0);
  const [simplify, setSimplify] = useState(false);
  const [showPanel, setShowPanel] = useState(true);
  const [showMetro, setShowMetro] = useState(false);
  const [shareMsg, setShareMsg] = useState('');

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

  const share = async () => {
    // envia a música no tom em que está sendo exibida
    const shared = semis === 0 ? song : { ...song, content: transposeText(song.content, semis, model.key), key: keyName(targetKey) };
    const r = await shareOrCopy(song.title, `Cifra: ${song.title} (${keyName(targetKey)})`, await shareLink({ v: 1, songs: [shared] }));
    if (r === 'copied') {
      setShareMsg('Link copiado! Cole no WhatsApp da banda.');
      setTimeout(() => setShareMsg(''), 3000);
    }
  };

  return (
    <div className="page song-page">
      <div className="page-head">
        <div>
          <h1>{song.title}</h1>
          <div className="muted">
            {song.artist}
            {song.bpm ? ` · ${song.bpm} BPM` : ''}
            {song.timeSig ? ` · ${song.timeSig}` : ''}
            {song.tags?.length ? ` · ${song.tags.join(', ')}` : ''}
          </div>
        </div>
        <div className="row no-print">
          <button type="button" onClick={() => setShowMetro(!showMetro)} aria-pressed={showMetro}>
            ♩ Metrônomo
          </button>
          <button type="button" onClick={share}>
            Compartilhar
          </button>
          <button type="button" onClick={() => window.print()}>
            Imprimir
          </button>
          <button type="button" onClick={() => setShowPanel(!showPanel)} aria-pressed={showPanel}>
            {showPanel ? 'Ocultar análise' : 'Análise'}
          </button>
          <button type="button" onClick={() => go(`editar/${song.id}`)}>
            Editar
          </button>
        </div>
      </div>

      {shareMsg && <div className="toast">{shareMsg}</div>}
      {showMetro && <Metronome bpm={song.bpm} timeSig={song.timeSig} onSaveBpm={(bpm) => actions.saveSong({ ...song, bpm })} />}
      <div className="no-print">
      <Controls originalKey={model.key} targetKey={targetKey} onTargetKey={setTarget} capo={capo} onCapo={setCapo} simplify={simplify} onSimplify={setSimplify} settings={settings} />
      {semis !== 0 && (
        <div className="row small">
          <button type="button" className="ghost small" onClick={fixKey}>
            Salvar a cifra em {keyName(targetKey)}
          </button>
        </div>
      )}

      </div>
      <div className="print-only">
        Tom: <strong>{keyName(targetKey)}</strong>
        {capo > 0 && ` · capo ${capo} (formas de ${keyName(shapeKey)})`}
      </div>
      {song.notes && <div className="notes">{song.notes}</div>}
      <SectionNav lines={model.lines} />

      <div className={'song-layout' + (showPanel ? ' with-panel' : '')}>
        <Sheet lines={model.lines} semis={semis - capo} shapeKey={shapeKey} soundingKey={targetKey} simplify={simplify} notation={settings.notation} fontSize={settings.fontSize} flagged={analysis.flagged} />
        {showPanel && <AnalysisPanel model={model} analysis={analysis} semis={semis} target={targetKey} onApplyFix={applyFix} onCapo={setCapo} capo={capo} />}
      </div>
    </div>
  );
}
