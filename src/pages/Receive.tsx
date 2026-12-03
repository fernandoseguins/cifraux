import { useEffect, useState } from 'react';
import { actions, useStore } from '../state/store';
import { decodeShare, type SharePayload } from '../state/share';
import { formatDate, go } from '../lib';

export function Receive({ data }: { data: string }) {
  const { songs, setlists } = useStore();
  const [payload, setPayload] = useState<SharePayload | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!data) {
      setError('Link sem dados.');
      return;
    }
    decodeShare(data).then(setPayload, () => setError('Não foi possível ler este link. Ele pode ter sido cortado ao copiar.'));
  }, [data]);

  if (error) {
    return (
      <div className="page">
        <h1>Receber</h1>
        <p className="warn-text">{error}</p>
        <a href="#/">Ir para as músicas</a>
      </div>
    );
  }
  if (!payload) return <div className="page">Abrindo…</div>;

  const status = (id: string, content: string) => {
    const s = songs.find((x) => x.id === id);
    return !s ? 'nova' : s.content === content ? 'igual' : 'atualizada';
  };
  const listExists = payload.setlist && setlists.some((l) => l.id === payload.setlist!.id);

  const doImport = () => {
    actions.importShared(payload.songs, payload.setlist);
    go(payload.setlist ? `repertorio/${payload.setlist.id}` : `musica/${payload.songs[0].id}`);
  };

  return (
    <div className="page">
      <h1>Receber {payload.setlist ? 'repertório' : payload.songs.length > 1 ? 'músicas' : 'música'}</h1>
      {payload.setlist && (
        <p>
          <strong>{payload.setlist.name}</strong> — {formatDate(payload.setlist.date)}
          {listExists && <span className="muted"> (substitui o repertório que você já tem)</span>}
        </p>
      )}
      <ul className="song-list">
        {payload.songs.map((s) => {
          const st = status(s.id, s.content);
          return (
            <li key={s.id} className="song-row">
              <span className="key-badge">{s.key || '?'}</span>
              <span className="song-meta">
                <strong>{s.title}</strong>
                <span className="muted small">{s.artist}</span>
              </span>
              <span className={'recv-status ' + st}>{st}</span>
            </li>
          );
        })}
      </ul>
      <p className="muted small">As músicas que você já tem e foram alteradas por quem enviou serão atualizadas.</p>
      <div className="row">
        <button type="button" className="primary big-btn" onClick={doImport}>
          Importar
        </button>
        <button type="button" onClick={() => go('')}>
          Cancelar
        </button>
      </div>
    </div>
  );
}
