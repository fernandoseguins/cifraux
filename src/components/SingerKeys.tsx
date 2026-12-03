import { useMemo, useState } from 'react';
import { type Key, keyName, parseKey } from '../music/theory';
import { actions, type Song, useStore } from '../state/store';
import { withUndo } from './Toast';

/** Todos os ministros/cantores já cadastrados (para sugestão). */
export function useSingers(): string[] {
  const { songs, setlists } = useStore();
  return useMemo(() => {
    const set = new Set<string>();
    songs.forEach((s) => Object.keys(s.singerKeys ?? {}).forEach((n) => set.add(n)));
    setlists.forEach((l) => l.leader && set.add(l.leader));
    return [...set].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [songs, setlists]);
}

/** Tons de cada ministro para a música: toque para usar, salve o tom atual para alguém. */
export function SingerKeys({ song, current, onPick }: { song: Song; current: Key; onPick: (k: Key) => void }) {
  const singers = useSingers();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const entries = Object.entries(song.singerKeys ?? {}).sort((a, b) => a[0].localeCompare(b[0], 'pt-BR'));

  const save = () => {
    const n = name.trim();
    if (!n) return;
    withUndo(() => actions.saveSong({ ...song, singerKeys: { ...(song.singerKeys ?? {}), [n]: keyName(current) } }), `Tom ${keyName(current)} salvo para ${n}`);
    setName('');
    setAdding(false);
  };

  return (
    <div className="singer-keys">
      <span className="ctl-label">Ministros</span>
      {entries.map(([n, k]) => {
        const key = parseKey(k);
        const active = key && keyName({ ...key, minor: current.minor }) === keyName(current);
        return (
          <span key={n} className={'singer-chip' + (active ? ' on' : '')}>
            <button type="button" onClick={() => key && onPick({ tonic: key.tonic, minor: current.minor })} title={`Usar o tom de ${n}`}>
              {n} <strong>{k}</strong>
            </button>
            <button
              type="button"
              className="sc-x"
              aria-label={`Remover tom de ${n}`}
              onClick={() => {
                const rest = { ...(song.singerKeys ?? {}) };
                delete rest[n];
                withUndo(() => actions.saveSong({ ...song, singerKeys: rest }), `Tom de ${n} removido`);
              }}
            >
              ×
            </button>
          </span>
        );
      })}
      {adding ? (
        <form
          className="singer-form"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <input autoFocus list="singers-list" placeholder="Nome" value={name} onChange={(e) => setName(e.target.value)} aria-label="Nome do ministro" />
          <datalist id="singers-list">
            {singers.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
          <button type="submit" className="small primary">
            Salvar {keyName(current)}
          </button>
          <button type="button" className="small ghost" onClick={() => setAdding(false)}>
            Cancelar
          </button>
        </form>
      ) : (
        <button type="button" className="chip add-chip" onClick={() => setAdding(true)} title="Guardar o tom atual para um ministro">
          + Salvar {keyName(current)} p/ ministro…
        </button>
      )}
    </div>
  );
}
