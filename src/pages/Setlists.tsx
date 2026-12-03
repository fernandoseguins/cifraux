import { useMemo, useState } from 'react';
import { actions, type SetItem, type Setlist, uid, useStore } from '../state/store';
import { buildSongModel, formatDate, go, keyName, targetKeyFor } from '../lib';
import { parseKey } from '../music/theory';
import { KeySelect } from '../components/Controls';
import { TransitionView } from '../components/TransitionView';
import { shareLink, shareOrCopy } from '../state/share';

function nextSunday(): string {
  const d = new Date();
  d.setDate(d.getDate() + ((7 - d.getDay()) % 7));
  return d.toISOString().slice(0, 10);
}

export function SetlistsPage() {
  const { setlists } = useStore();
  const sorted = [...setlists].sort((a, b) => b.date.localeCompare(a.date));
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
          + Novo repertório
        </button>
      </div>
      {sorted.length === 0 && <p className="empty-note">Monte a ordem das músicas do culto, defina o tom de cada uma e veja como fazer as transições.</p>}
      <ul className="song-list">
        {sorted.map((l) => (
          <li key={l.id}>
            <a className="song-row" href={`#/repertorio/${l.id}`}>
              <span className="key-badge date">{formatDate(l.date).slice(0, 5)}</span>
              <span className="song-meta">
                <strong>{l.name}</strong>
                <span className="muted small">{l.items.length} músicas</span>
              </span>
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
  const [pick, setPick] = useState('');
  const [copied, setCopied] = useState(false);
  const [linkMsg, setLinkMsg] = useState('');
  const models = useMemo(() => new Map(songs.map((s) => [s.id, buildSongModel(s)])), [songs]);

  if (!list) return <div className="page">Repertório não encontrado. <a href="#/repertorios">Voltar</a></div>;

  const save = (patch: Partial<Setlist>) => actions.saveSetlist({ ...list, ...patch });
  const updItem = (itemId: string, patch: Partial<SetItem>) => save({ items: list.items.map((i) => (i.id === itemId ? { ...i, ...patch } : i)) });
  const move = (idx: number, dir: -1 | 1) => {
    const items = [...list.items];
    const j = idx + dir;
    if (j < 0 || j >= items.length) return;
    [items[idx], items[j]] = [items[j], items[idx]];
    save({ items });
  };

  const rows = list.items.map((item) => {
    const song = songs.find((s) => s.id === item.songId);
    const model = song ? models.get(song.id) : undefined;
    const key = model ? targetKeyFor(model, item.key) : null;
    return { item, song, model, key };
  });

  const shareText = () => {
    const lines = [`${list.name} — ${formatDate(list.date)}`, ''];
    rows.forEach((r, i) => {
      if (!r.song || !r.key) return;
      lines.push(`${i + 1}. ${r.song.title} — ${keyName(r.key)}${r.item.capo ? ` (capo ${r.item.capo})` : ''}${r.item.notes ? ` · ${r.item.notes}` : ''}`);
    });
    if (list.notes) lines.push('', list.notes);
    return lines.join('\n');
  };

  const available = [...songs].sort((a, b) => a.title.localeCompare(b.title, 'pt-BR'));

  return (
    <div className="page">
      <div className="page-head">
        <input className="title-input" value={list.name} onChange={(e) => save({ name: e.target.value })} aria-label="Nome do repertório" />
        <input type="date" value={list.date} onChange={(e) => save({ date: e.target.value })} aria-label="Data" />
      </div>

      <div className="row">
        <button type="button" className="primary big-btn" disabled={!rows.length} onClick={() => go(`culto/${list.id}/0`)}>
          ▶ Modo culto
        </button>
        <button
          type="button"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(shareText());
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            } catch {
              prompt('Copie o texto:', shareText());
            }
          }}
          disabled={!rows.length}
        >
          {copied ? 'Copiado ✔' : 'Copiar lista'}
        </button>
        <button
          type="button"
          disabled={!rows.length}
          onClick={async () => {
            // envia as cifras originais + o repertório (com o tom de cada música)
            const shared = rows.flatMap((r) => (r.song && r.model ? [r.song] : []));
            const r = await shareOrCopy(list.name, shareText(), await shareLink({ v: 1, songs: shared, setlist: list }));
            if (r === 'copied') {
              setLinkMsg('Link copiado! Cole no grupo da banda: quem abrir recebe o repertório com as cifras.');
              setTimeout(() => setLinkMsg(''), 4000);
            }
          }}
        >
          Enviar repertório (link)
        </button>
        <button type="button" disabled={!rows.length} onClick={() => go(`imprimir/${list.id}`)}>
          Imprimir / PDF
        </button>
      </div>

      {linkMsg && <div className="toast">{linkMsg}</div>}
      <ol className="setlist">
        {rows.map(({ item, song, model, key }, idx) => {
          const next = rows[idx + 1];
          return (
            <li key={item.id}>
              <div className="set-item">
                <span className="set-num">{idx + 1}</span>
                <div className="set-main">
                  {song ? (
                    <a href={`#/musica/${song.id}`}>
                      <strong>{song.title}</strong>
                    </a>
                  ) : (
                    <em>(música removida)</em>
                  )}
                  <div className="row small">
                    <label className="inline">
                      Tom
                      {model && (
                        <KeySelect value={key ? keyName(key) : ''} minor={model.key.minor} onChange={(v) => updItem(item.id, { key: v })} />
                      )}
                    </label>
                    {model && key && keyName(key) !== keyName(model.key) && <span className="muted">(original {keyName(model.key)})</span>}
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
                  </div>
                  <input className="note-input" placeholder="Observação (ex.: refrão 2x, entra só teclado)" value={item.notes ?? ''} onChange={(e) => updItem(item.id, { notes: e.target.value })} />
                </div>
                <div className="set-actions">
                  <button type="button" className="icon-btn" onClick={() => move(idx, -1)} disabled={idx === 0} aria-label="Subir">
                    ↑
                  </button>
                  <button type="button" className="icon-btn" onClick={() => move(idx, 1)} disabled={idx === rows.length - 1} aria-label="Descer">
                    ↓
                  </button>
                  <button type="button" className="icon-btn" onClick={() => save({ items: list.items.filter((i) => i.id !== item.id) })} aria-label="Remover">
                    ×
                  </button>
                </div>
              </div>
              {next && key && next.key && <TransitionView from={key} to={next.key} bpmFrom={song?.bpm} bpmTo={next.song?.bpm} />}
            </li>
          );
        })}
      </ol>

      <div className="add-row">
        <select value={pick} onChange={(e) => setPick(e.target.value)} aria-label="Escolher música">
          <option value="">Adicionar música…</option>
          {available.map((s) => (
            <option key={s.id} value={s.id}>
              {s.title} ({s.key || (models.get(s.id)?.detectedKey ? keyName(models.get(s.id)!.detectedKey!) : '?')})
            </option>
          ))}
        </select>
        <button
          type="button"
          disabled={!pick}
          onClick={() => {
            const s = songs.find((x) => x.id === pick);
            const m = models.get(pick);
            if (!s || !m) return;
            save({ items: [...list.items, { id: uid(), songId: s.id, key: parseKey(s.key) ? s.key : keyName(m.key) }] });
            setPick('');
          }}
        >
          Adicionar
        </button>
      </div>

      <label className="block">
        Observações do culto
        <textarea rows={3} value={list.notes ?? ''} onChange={(e) => save({ notes: e.target.value })} placeholder="Ex.: ministração após a 3ª música; ceia no final" />
      </label>

      <div className="row">
        <button
          type="button"
          className="danger"
          onClick={() => {
            if (confirm('Excluir este repertório?')) {
              actions.deleteSetlist(list.id);
              go('repertorios');
            }
          }}
        >
          Excluir repertório
        </button>
      </div>
    </div>
  );
}
