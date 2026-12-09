import { autoSearchAvailable } from '../state/cifraApi';
import { useMemo, useRef, useState } from 'react';
import { actions, useStore } from '../state/store';
import { buildSongModel, download, friendlyDate, go, keyName, upcomingSetlist } from '../lib';

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function Library() {
  const { songs, setlists } = useStore();
  const [sort, setSort] = useState<'az' | 'recentes' | 'tocadas'>('az');
  const next = upcomingSetlist(setlists);
  const [q, setQ] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState('');
  const [tag, setTag] = useState('');
  const allTags = useMemo(() => [...new Set(songs.flatMap((s) => s.tags ?? []))].sort((a, b) => a.localeCompare(b, 'pt-BR')), [songs]);

  const list = useMemo(() => {
    const nq = norm(q.trim());
    return [...songs]
      .filter((s) => !tag || s.tags?.includes(tag))
      .filter((s) => !nq || norm(s.title + ' ' + s.artist).includes(nq) || norm(s.content).includes(nq))
      .sort((a, b) =>
        sort === 'recentes'
          ? b.updatedAt - a.updatedAt
          : sort === 'tocadas'
            ? (b.lastPlayed ?? 0) - (a.lastPlayed ?? 0) || a.title.localeCompare(b.title, 'pt-BR')
            : a.title.localeCompare(b.title, 'pt-BR'),
      );
  }, [songs, q, tag, sort]);

  const importFile = async (f: File) => {
    try {
      const r = actions.importBackup(await f.text());
      setMsg(`Importado: ${r.songs} músicas, ${r.setlists} repertórios.`);
    } catch (e) {
      setMsg('Não foi possível importar: ' + (e as Error).message);
    }
  };

  return (
    <div className="page">
      <div className="page-head">
        <h1>Músicas</h1>
        <button type="button" className="primary" onClick={() => go('editar/nova')}>
          + Nova cifra
        </button>
      </div>
      {next && (
        <div className="next-card">
          <div>
            <div className="muted small">Próximo culto · {friendlyDate(next.date)}</div>
            <strong>{next.name}</strong>
            <div className="muted small">
              {next.items.length} músicas{next.leader ? ` · ${next.leader}` : ''}
            </div>
          </div>
          <div className="row">
            <a className="btn" href={`#/repertorio/${next.id}`}>
              Ver
            </a>
            <button type="button" className="primary" onClick={() => go(`culto/${next.id}/0`)}>
              ▶ Culto
            </button>
          </div>
        </div>
      )}
      <div className="search-row">
        <input className="search" type="search" placeholder="Buscar por título, artista ou trecho da letra…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} aria-label="Ordenar">
          <option value="az">A–Z</option>
          <option value="recentes">Editadas</option>
          <option value="tocadas">Tocadas</option>
        </select>
      </div>

      {allTags.length > 0 && (
        <div className="chips tag-filter">
          <button type="button" className={'chip' + (!tag ? ' on' : '')} onClick={() => setTag('')}>
            Todas
          </button>
          {allTags.map((t) => (
            <button key={t} type="button" className={'chip' + (tag === t ? ' on' : '')} onClick={() => setTag(tag === t ? '' : t)}>
              {t}
            </button>
          ))}
        </div>
      )}
      {list.length === 0 && (
        <div className="empty-card">
          {songs.length && q.trim() ? (
            <>
              <strong>“{q.trim()}” não está na sua biblioteca</strong>
              <p className="muted">{autoSearchAvailable ? 'O app procura nos sites de cifra e traz para você conferir.' : 'Procure a cifra na internet e cole no app.'}</p>
              <button type="button" className="primary" onClick={() => go(`editar/nova?titulo=${encodeURIComponent(q.trim())}`)}>
                Buscar “{q.trim()}” na internet
              </button>
            </>
          ) : songs.length ? (
            <p className="muted">Nada encontrado.</p>
          ) : (
            <>
              <strong>Nenhuma música ainda</strong>
              <button type="button" className="primary" onClick={() => go('editar/nova')}>
                + Adicionar a primeira
              </button>
            </>
          )}
        </div>
      )}
      <ul className="song-list">
        {list.map((s) => {
          const key = s.key || (() => {
            const m = buildSongModel(s);
            return m.detectedKey ? keyName(m.detectedKey) : '?';
          })();
          return (
            <li key={s.id}>
              <a href={`#/musica/${s.id}`} className="song-row">
                <span className="key-badge">{key}</span>
                <span className="song-meta">
                  <strong>{s.title || 'Sem título'}</strong>
                  <span className="muted small">
                    {s.artist}
                    {s.bpm ? ` · ${s.bpm} BPM` : ''}
                    {s.tags?.length ? ` · ${s.tags.join(', ')}` : ''}
                  </span>
                </span>
              </a>
            </li>
          );
        })}
      </ul>

      <section className="backup">
        <h2>Backup</h2>
        <p className="muted small">Tudo fica salvo neste aparelho. Exporte para passar para outro celular/tablet ou guardar uma cópia.</p>
        <div className="row">
          <button type="button" onClick={() => download(`cifraux-backup-${new Date().toISOString().slice(0, 10)}.json`, actions.exportBackup())}>
            Exportar backup
          </button>
          <button type="button" onClick={() => fileRef.current?.click()}>
            Importar backup
          </button>
          <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => e.target.files?.[0] && importFile(e.target.files[0])} />
        </div>
        {msg && <p className="small">{msg}</p>}
      </section>
    </div>
  );
}
