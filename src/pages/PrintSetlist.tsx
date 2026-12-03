import { useEffect, useMemo } from 'react';
import { useStore } from '../state/store';
import { buildSongModel, formatDate, keyName, semisBetween, targetKeyFor } from '../lib';
import { transposeKey } from '../music/theory';
import { Sheet } from '../components/Sheet';

/** Versão para impressão / PDF de todo o repertório, já nos tons do culto. */
export function PrintSetlist({ id }: { id: string }) {
  const { setlists, songs, settings } = useStore();
  const list = setlists.find((l) => l.id === id);
  const rows = useMemo(
    () =>
      (list?.items ?? []).flatMap((item) => {
        const song = songs.find((s) => s.id === item.songId);
        if (!song) return [];
        const model = buildSongModel(song);
        return [{ item, song, model, key: targetKeyFor(model, item.key) }];
      }),
    [list, songs],
  );

  useEffect(() => {
    const t = setTimeout(() => window.print(), 600);
    return () => clearTimeout(t);
  }, []);

  if (!list) return <div className="page">Repertório não encontrado.</div>;

  return (
    <div className="page print-page">
      <div className="no-print row">
        <button type="button" className="primary" onClick={() => window.print()}>
          Imprimir / salvar PDF
        </button>
        <a href={`#/repertorio/${id}`}>Voltar</a>
      </div>
      <header className="print-cover">
        <h1>{list.name}</h1>
        <div>{formatDate(list.date)}</div>
        <ol>
          {rows.map((r) => (
            <li key={r.item.id}>
              {r.song.title} — <strong>{keyName(r.key)}</strong>
              {r.item.capo ? ` (capo ${r.item.capo})` : ''}
              {r.item.notes ? ` · ${r.item.notes}` : ''}
            </li>
          ))}
        </ol>
        {list.notes && <p>{list.notes}</p>}
      </header>
      {rows.map((r, i) => {
        const capo = r.item.capo ?? 0;
        return (
          <section key={r.item.id} className="print-song">
            <h2>
              {i + 1}. {r.song.title} <span className="key-badge">{keyName(r.key)}</span>
              {capo > 0 && <span className="muted small"> capo {capo}</span>}
              {r.song.bpm ? <span className="muted small"> · {r.song.bpm} BPM</span> : null}
            </h2>
            {(r.item.notes || r.song.notes) && <div className="notes">{[r.item.notes, r.song.notes].filter(Boolean).join(' · ')}</div>}
            <Sheet
              lines={r.model.lines}
              semis={semisBetween(r.model.key, r.key) - capo}
              shapeKey={transposeKey(r.key, -capo)}
              soundingKey={r.key}
              simplify={false}
              notation={settings.notation}
              fontSize={13}
            />
          </section>
        );
      })}
    </div>
  );
}
