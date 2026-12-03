import { useMemo, useRef, useState } from 'react';
import { actions, type SetItem, type Setlist, type Song, uid, useStore } from '../state/store';
import { buildSongModel, formatDate, friendlyDate, go, keyName, targetKeyFor, upcomingSetlist } from '../lib';
import { parseKey } from '../music/theory';
import { KeySelect } from '../components/Controls';
import { TransitionView } from '../components/TransitionView';
import { Popover } from '../components/Menu';
import { useSingers } from '../components/SingerKeys';
import { toast, withUndo } from '../components/Toast';
import { transitionDifficulty } from '../music/transitions';
import { shareLink, shareOrCopy } from '../state/share';
import { nextSunday } from './SongPage';

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function SetlistsPage() {
  const { setlists } = useStore();
  const sorted = [...setlists].sort((a, b) => b.date.localeCompare(a.date));
  const next = upcomingSetlist(setlists);
  const create = () => {
    const l: Setlist = { id: uid(), name: 'Culto', date: nextSunday(), items: [], updatedAt: Date.now() };
    actions.saveSetlist(l);
    go(`repertorio/${l.id}`);
  };
  return (
    <div className="page">
      <div className="page-head">
        <h1>Repertórios</h1>
        <button type="button" className="primary" onClick={create}>
          + Novo
        </button>
      </div>
      {sorted.length === 0 && (
        <div className="empty-card">
          <strong>Monte o repertório do culto</strong>
          <p className="muted">Escolha as músicas, o tom de cada uma (ou o tom do ministro) e veja como fazer as transições entre elas.</p>
          <button type="button" className="primary" onClick={create}>
            Criar primeiro repertório
          </button>
        </div>
      )}
      <ul className="song-list">
        {sorted.map((l) => (
          <li key={l.id}>
            <a className={'song-row' + (next?.id === l.id ? ' highlight' : '')} href={`#/repertorio/${l.id}`}>
              <span className="key-badge date">{formatDate(l.date).slice(0, 5)}</span>
              <span className="song-meta">
                <strong>{l.name}</strong>
                <span className="muted small">
                  {[friendlyDate(l.date), `${l.items.length} músicas`, l.leader].filter(Boolean).join(' · ')}
                </span>
              </span>
              {next?.id === l.id && <span className="pill">próximo</span>}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function SetlistPage({ id }: { id: string }) {
  const { setlists, songs } = useStore();
  const list = setlists.find((l) => l.id === id);
  const singers = useSingers();
  const models = useMemo(() => new Map(songs.map((s) => [s.id, buildSongModel(s)])), [songs]);
  const [drag, setDrag] = useState<{ from: number; over: number } | null>(null);
  const itemRefs = useRef<(HTMLLIElement | null)[]>([]);

  if (!list) return <div className="page">Repertório não encontrado. <a href="#/repertorios">Voltar</a></div>;

  const save = (patch: Partial<Setlist>) => actions.saveSetlist({ ...list, ...patch });
  const updItem = (itemId: string, patch: Partial<SetItem>) => save({ items: list.items.map((i) => (i.id === itemId ? { ...i, ...patch } : i)) });
  const moveTo = (from: number, to: number) => {
    if (from === to) return;
    const items = [...list.items];
    const [it] = items.splice(from, 1);
    items.splice(to, 0, it);
    save({ items });
  };

  const rows = list.items.map((item) => {
    const song = songs.find((s) => s.id === item.songId);
    const model = song ? models.get(song.id) : undefined;
    const key = model ? targetKeyFor(model, item.key) : null;
    const leaderKey = list.leader && song?.singerKeys?.[list.leader];
    return { item, song, model, key, leaderKey };
  });

  const keyForNew = (s: Song) => {
    const lk = list.leader && s.singerKeys?.[list.leader];
    if (lk) return lk;
    return parseKey(s.key) ? s.key : keyName(models.get(s.id)!.key);
  };

  const applyLeaderKeys = () => {
    const changes = rows.filter((r) => r.leaderKey && r.key && r.leaderKey !== keyName(r.key));
    if (!changes.length) return toast(`Nenhuma música com tom diferente salvo para ${list.leader}.`);
    withUndo(
      () => save({ items: list.items.map((it) => ({ ...it, key: rows.find((r) => r.item.id === it.id)?.leaderKey || it.key })) }),
      `${changes.length} música(s) no tom de ${list.leader}`,
    );
  };

  const shareText = () => {
    const lines = [`*${list.name}* — ${formatDate(list.date)}${list.leader ? ` · ${list.leader}` : ''}`, ''];
    rows.forEach((r, i) => {
      if (!r.song || !r.key) return;
      lines.push(`${i + 1}. ${r.song.title} — *${keyName(r.key)}*${r.item.capo ? ` (capo ${r.item.capo})` : ''}${r.item.notes ? ` · ${r.item.notes}` : ''}`);
    });
    if (list.notes) lines.push('', list.notes);
    return lines.join('\n');
  };

  const hard = rows.filter((r, i) => r.key && rows[i + 1]?.key && transitionDifficulty(r.key, rows[i + 1].key!) === 'difícil').length;

  // arrastar para reordenar (funciona com dedo e mouse)
  const onDragMove = (e: React.PointerEvent) => {
    if (!drag) return;
    const y = e.clientY;
    let over = drag.over;
    itemRefs.current.forEach((el, idx) => {
      if (!el) return;
      const r = el.getBoundingClientRect();
      if (y >= r.top && y <= r.bottom) over = idx;
    });
    if (over !== drag.over) setDrag({ ...drag, over });
  };

  return (
    <div className="page">
      <div className="setlist-head">
        <input className="title-input" value={list.name} onChange={(e) => save({ name: e.target.value })} aria-label="Nome do repertório" />
        <div className="row">
          <input type="date" value={list.date} onChange={(e) => save({ date: e.target.value })} aria-label="Data" />
          <span className="muted small">{friendlyDate(list.date)}</span>
        </div>
        <div className="row leader-row">
          <label className="inline">
            Ministro(a)
            <input list="leaders" className="leader-input" value={list.leader ?? ''} placeholder="Quem vai ministrar" onChange={(e) => save({ leader: e.target.value || undefined })} />
          </label>
          <datalist id="leaders">
            {singers.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
          {list.leader && rows.some((r) => r.leaderKey && r.key && r.leaderKey !== keyName(r.key)) && (
            <button type="button" className="small" onClick={applyLeaderKeys}>
              Usar os tons de {list.leader}
            </button>
          )}
        </div>
      </div>

      <div className="row action-bar">
        <button type="button" className="primary big-btn" disabled={!rows.length} onClick={() => go(`culto/${list.id}/0`)}>
          ▶ Modo culto
        </button>
        <button
          type="button"
          disabled={!rows.length}
          onClick={async () => {
            // envia as cifras originais + o repertório (com o tom de cada música)
            const shared = rows.flatMap((r) => (r.song ? [r.song] : []));
            const r = await shareOrCopy(list.name, shareText(), await shareLink({ v: 1, songs: shared, setlist: list }));
            if (r === 'copied') toast('Link copiado! Quem abrir recebe o repertório com as cifras.');
          }}
        >
          Enviar à banda
        </button>
        <Popover label="⋯" title="Mais ações">
          {(close) => (
            <div className="menu-list">
              <button
                type="button"
                onClick={async () => {
                  close();
                  try {
                    await navigator.clipboard.writeText(shareText());
                    toast('Lista copiada (só os nomes e tons).');
                  } catch {
                    prompt('Copie o texto:', shareText());
                  }
                }}
              >
                Copiar lista (texto)
              </button>
              <button type="button" onClick={() => (close(), go(`imprimir/${list.id}`))}>
                Imprimir / PDF
              </button>
              <button
                type="button"
                onClick={() => {
                  close();
                  const copy: Setlist = { ...list, id: uid(), name: list.name + ' (cópia)', date: nextSunday(), items: list.items.map((i) => ({ ...i, id: uid() })), updatedAt: Date.now() };
                  actions.saveSetlist(copy);
                  go(`repertorio/${copy.id}`);
                  toast('Repertório duplicado para o próximo domingo.');
                }}
              >
                Duplicar repertório
              </button>
              <button
                type="button"
                className="danger"
                onClick={() => {
                  close();
                  go('repertorios');
                  withUndo(() => actions.deleteSetlist(list.id), `“${list.name}” excluído`);
                }}
              >
                Excluir repertório
              </button>
            </div>
          )}
        </Popover>
      </div>

      {rows.length > 1 && (
        <p className="muted small summary">
          {rows.length} músicas{hard ? ` · ${hard} transição(ões) difícil(eis) — veja as sugestões entre as músicas` : ' · transições tranquilas'}
        </p>
      )}

      <ol className={'setlist' + (drag ? ' dragging' : '')} onPointerMove={onDragMove}>
        {rows.map(({ item, song, model, key, leaderKey }, idx) => {
          const next = rows[idx + 1];
          const cls = drag && drag.from === idx ? ' is-drag' : drag && drag.over === idx ? (drag.over < drag.from ? ' drop-before' : ' drop-after') : '';
          return (
            <li key={item.id} ref={(el) => void (itemRefs.current[idx] = el)} className={cls}>
              <div className="set-item">
                <button
                  type="button"
                  className="drag-handle"
                  aria-label="Arrastar para reordenar"
                  title="Arraste para mudar a ordem"
                  onPointerDown={(e) => {
                    (e.target as HTMLElement).setPointerCapture(e.pointerId);
                    setDrag({ from: idx, over: idx });
                  }}
                  onPointerMove={onDragMove}
                  onPointerUp={() => {
                    if (drag) moveTo(drag.from, drag.over);
                    setDrag(null);
                  }}
                  onPointerCancel={() => setDrag(null)}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowUp' && idx > 0) moveTo(idx, idx - 1);
                    if (e.key === 'ArrowDown' && idx < rows.length - 1) moveTo(idx, idx + 1);
                  }}
                >
                  <span className="set-num">{idx + 1}</span>
                  <span aria-hidden className="grip">
                    ⋮⋮
                  </span>
                </button>
                <div className="set-main">
                  <div className="set-title">
                    {song ? (
                      <a href={`#/musica/${song.id}`}>
                        <strong>{song.title}</strong>
                      </a>
                    ) : (
                      <em>(música removida)</em>
                    )}
                    {song?.bpm ? <span className="muted small"> · {song.bpm} BPM</span> : null}
                  </div>
                  <div className="row small">
                    <label className="inline">
                      Tom
                      {model && <KeySelect className="key-select" value={key ? keyName(key) : ''} minor={model.key.minor} onChange={(v) => updItem(item.id, { key: v })} />}
                    </label>
                    <label className="inline">
                      Capo
                      <select value={item.capo ?? 0} onChange={(e) => updItem(item.id, { capo: Number(e.target.value) || undefined })}>
                        {Array.from({ length: 8 }, (_, n) => (
                          <option key={n} value={n}>
                            {n || '—'}
                          </option>
                        ))}
                      </select>
                    </label>
                    {leaderKey && key && leaderKey !== keyName(key) && (
                      <button type="button" className="chip small-chip" onClick={() => updItem(item.id, { key: leaderKey })} title={`Tom salvo para ${list.leader}`}>
                        {list.leader}: {leaderKey}
                      </button>
                    )}
                    {model && key && keyName(key) !== keyName(model.key) && <span className="muted">orig. {keyName(model.key)}</span>}
                  </div>
                  <input className="note-input" placeholder="Observação (ex.: refrão 2x, entra só teclado)" value={item.notes ?? ''} onChange={(e) => updItem(item.id, { notes: e.target.value })} />
                </div>
                <div className="set-actions">
                  <button type="button" className="icon-btn" onClick={() => go(`culto/${list.id}/${idx}`)} aria-label="Começar o modo culto nesta música" title="Começar daqui">
                    ▶
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => withUndo(() => save({ items: list.items.filter((i) => i.id !== item.id) }), `${song?.title ?? 'Música'} removida`)}
                    aria-label="Remover"
                  >
                    ×
                  </button>
                </div>
              </div>
              {next && key && next.key && !drag && <TransitionView from={key} to={next.key} bpmFrom={song?.bpm} bpmTo={next.song?.bpm} />}
            </li>
          );
        })}
      </ol>

      <SongPicker
        songs={songs}
        exclude={new Set(list.items.map((i) => i.songId))}
        keyLabel={keyForNew}
        onAdd={(s) => {
          save({ items: [...list.items, { id: uid(), songId: s.id, key: keyForNew(s) }] });
          toast(`${s.title} adicionada (${keyForNew(s)})`);
        }}
      />

      <label className="block">
        Observações do culto
        <textarea rows={3} value={list.notes ?? ''} onChange={(e) => save({ notes: e.target.value })} placeholder="Ex.: ministração após a 3ª música; ceia no final" />
      </label>
    </div>
  );
}

/** Busca de músicas para adicionar ao repertório. */
function SongPicker({ songs, exclude, keyLabel, onAdd }: { songs: Song[]; exclude: Set<string>; keyLabel: (s: Song) => string; onAdd: (s: Song) => void }) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const nq = norm(q.trim());
  const found = songs
    .filter((s) => !nq || norm(`${s.title} ${s.artist} ${(s.tags ?? []).join(' ')}`).includes(nq))
    .sort((a, b) => Number(exclude.has(a.id)) - Number(exclude.has(b.id)) || (b.lastPlayed ?? 0) - (a.lastPlayed ?? 0) || a.title.localeCompare(b.title, 'pt-BR'))
    .slice(0, 8);
  return (
    <div className="song-picker">
      <input
        type="search"
        placeholder="+ Adicionar música (buscar por nome, artista ou categoria)"
        value={q}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        aria-label="Adicionar música"
      />
      {open && (
        <ul className="picker-list">
          {found.map((s) => (
            <li key={s.id}>
              <button
                type="button"
                onClick={() => {
                  onAdd(s);
                  setQ('');
                }}
              >
                <span className="key-badge">{keyLabel(s)}</span>
                <span className="song-meta">
                  <strong>{s.title}</strong>
                  <span className="muted small">{[s.artist, exclude.has(s.id) && 'já está no repertório'].filter(Boolean).join(' · ')}</span>
                </span>
                <span className="add-plus">+</span>
              </button>
            </li>
          ))}
          {found.length === 0 && <li className="muted small picker-empty">Nenhuma música encontrada. <a href="#/editar/nova">Cadastrar nova</a></li>}
          <li>
            <button type="button" className="ghost small picker-close" onClick={() => setOpen(false)}>
              Fechar
            </button>
          </li>
        </ul>
      )}
    </div>
  );
}
