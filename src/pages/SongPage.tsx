import { useMemo, useState } from 'react';
import { actions, type Setlist, uid, useStore } from '../state/store';
import { analyze, friendlyDate, go, keyName, semisBetween, useSongModel } from '../lib';
import { type Key, transposeKey } from '../music/theory';
import { replaceChordInText, transposeText } from '../music/sheet';
import { Sheet } from '../components/Sheet';
import { CapoSelect, DisplayButton, KeyStepper } from '../components/Controls';
import { AnalysisPanel } from '../components/AnalysisPanel';
import { Metronome } from '../components/Metronome';
import { SectionNav } from '../components/SectionNav';
import { SingerKeys } from '../components/SingerKeys';
import { BottomSheet, Popover, useMediaQuery } from '../components/Menu';
import { toast, withUndo } from '../components/Toast';
import { shareLink, shareOrCopy } from '../state/share';

export function SongPage({ id }: { id: string }) {
  const { songs, settings, setlists } = useStore();
  const song = songs.find((s) => s.id === id);
  const model = useSongModel(song);
  const [target, setTarget] = useState<Key | null>(null);
  const [capo, setCapo] = useState(0);
  const [simplify, setSimplify] = useState(false);
  const [showPanel, setShowPanel] = useState(true);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [showMetro, setShowMetro] = useState(false);
  const wide = useMediaQuery('(min-width: 900px)');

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
  const warnCount = analysis.issues.filter((i) => i.severity !== 'info').length;

  const applyFix = (from: string, to: string) =>
    withUndo(() => actions.saveSong({ ...song, content: replaceChordInText(song.content, from, to) }), `${from} trocado por ${to}`);

  const fixKey = () =>
    withUndo(() => {
      actions.saveSong({ ...song, content: transposeText(song.content, semis, model.key), key: keyName(targetKey) });
      setTarget(null);
    }, `Cifra reescrita em ${keyName(targetKey)}`);

  const share = async () => {
    // envia a música no tom em que está sendo exibida
    const shared = semis === 0 ? song : { ...song, content: transposeText(song.content, semis, model.key), key: keyName(targetKey) };
    const r = await shareOrCopy(song.title, `Cifra: ${song.title} (${keyName(targetKey)})`, await shareLink({ v: 1, songs: [shared] }));
    if (r === 'copied') toast('Link copiado! Cole no WhatsApp da banda.');
  };

  const addTo = (l: Setlist) =>
    withUndo(
      () =>
        actions.saveSetlist({
          ...l,
          items: [...l.items, { id: uid(), songId: song.id, key: keyName(targetKey), capo: capo || undefined }],
        }),
      `Adicionada em “${l.name}” (${keyName(targetKey)})`,
    );

  const newSetWith = () => {
    const l: Setlist = { id: uid(), name: 'Culto', date: nextSunday(), items: [{ id: uid(), songId: song.id, key: keyName(targetKey), capo: capo || undefined }], updatedAt: Date.now() };
    actions.saveSetlist(l);
    go(`repertorio/${l.id}`);
  };

  const sortedSets = [...setlists].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);

  const panel = <AnalysisPanel model={model} analysis={analysis} semis={semis} target={targetKey} onApplyFix={applyFix} onCapo={setCapo} capo={capo} />;

  return (
    <div className="page song-page">
      <header className="song-head">
        <div className="song-title">
          <h1>{song.title}</h1>
          <div className="muted small">
            {[song.artist, song.bpm && `${song.bpm} BPM`, song.timeSig, song.tags?.join(', ')].filter(Boolean).join(' · ')}
          </div>
        </div>
        <div className="head-actions no-print">
          <button type="button" className={'icon-btn' + (showMetro ? ' on' : '')} onClick={() => setShowMetro(!showMetro)} aria-pressed={showMetro} title="Metrônomo" aria-label="Metrônomo">
            ♩
          </button>
          <button type="button" onClick={() => go(`editar/${song.id}`)}>
            Editar
          </button>
          <Popover label="⋯" title="Mais ações">
            {(close) => (
              <div className="menu-list">
                <button type="button" onClick={() => (close(), share())}>
                  Compartilhar (link)
                </button>
                <button type="button" onClick={() => (close(), window.print())}>
                  Imprimir / PDF
                </button>
                {wide && (
                  <button type="button" onClick={() => (close(), setShowPanel(!showPanel))}>
                    {showPanel ? 'Ocultar análise' : 'Mostrar análise'}
                  </button>
                )}
                <div className="menu-sep">Adicionar ao repertório ({keyName(targetKey)})</div>
                {sortedSets.map((l) => (
                  <button key={l.id} type="button" onClick={() => (close(), addTo(l))}>
                    {l.name} <span className="muted small">{friendlyDate(l.date)}</span>
                  </button>
                ))}
                <button type="button" onClick={() => (close(), newSetWith())}>
                  + Novo repertório
                </button>
              </div>
            )}
          </Popover>
        </div>
      </header>

      <div className="toolbar no-print">
        <KeyStepper value={targetKey} onChange={setTarget} original={model.key} />
        <CapoSelect target={targetKey} capo={capo} onCapo={setCapo} />
        <DisplayButton settings={settings} simplify={simplify} onSimplify={setSimplify} />
      </div>
      {(capo > 0 || semis !== 0) && (
        <div className="toolbar-note no-print">
          {capo > 0 && (
            <span>
              Capo na {capo}ª casa: formas de <strong>{keyName(shapeKey)}</strong>, soa em <strong>{keyName(targetKey)}</strong>.{' '}
            </span>
          )}
          {semis !== 0 && (
            <button type="button" className="linkish" onClick={fixKey}>
              Salvar a cifra em {keyName(targetKey)}
            </button>
          )}
        </div>
      )}

      {showMetro && <Metronome bpm={song.bpm} timeSig={song.timeSig} onSaveBpm={(bpm) => withUndo(() => actions.saveSong({ ...song, bpm }), `${bpm} BPM salvo`)} />}
      <div className="no-print">
        <SingerKeys song={song} current={targetKey} onPick={setTarget} />
      </div>
      <div className="print-only">
        Tom: <strong>{keyName(targetKey)}</strong>
        {capo > 0 && ` · capo ${capo} (formas de ${keyName(shapeKey)})`}
      </div>
      {song.notes && <div className="notes">{song.notes}</div>}
      <SectionNav lines={model.lines} />

      <div className={'song-layout' + (wide && showPanel ? ' with-panel' : '')}>
        <Sheet
          lines={model.lines}
          semis={semis - capo}
          shapeKey={shapeKey}
          soundingKey={targetKey}
          simplify={simplify}
          notation={settings.notation}
          fontSize={settings.fontSize}
          flagged={analysis.flagged}
          view={settings.view}
        />
        {wide && showPanel && panel}
      </div>

      {!wide && (
        <>
          <button type="button" className="analysis-fab no-print" onClick={() => setSheetOpen(true)}>
            Análise{warnCount > 0 && <span className="badge warn">{warnCount}</span>}
          </button>
          <BottomSheet open={sheetOpen} onClose={() => setSheetOpen(false)} title="Análise da música">
            {panel}
          </BottomSheet>
        </>
      )}
    </div>
  );
}

export function nextSunday(): string {
  const d = new Date();
  d.setDate(d.getDate() + ((7 - d.getDay()) % 7));
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}
