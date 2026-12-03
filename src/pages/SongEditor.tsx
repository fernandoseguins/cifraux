import { useEffect, useMemo, useState } from 'react';
import { actions, type Song, TAG_SUGGESTIONS, uid, useStore } from '../state/store';
import { buildSongModel, clearShared, go, keyName } from '../lib';
import { KeySelect } from '../components/Controls';
import { Sheet } from '../components/Sheet';
import { toast, withUndo } from '../components/Toast';
import { cleanPasted } from '../music/sheet';
import { FindOnline } from '../components/FindOnline';

const EMPTY: Song = { id: '', title: '', artist: '', key: '', content: '', updatedAt: 0 };

export function SongEditor({ id, initialTitle = '', initialText = '' }: { id: string; initialTitle?: string; initialText?: string }) {
  const { songs } = useStore();
  const existing = songs.find((s) => s.id === id);
  const [song, setSong] = useState<Song>(() => {
    if (existing) return existing;
    const base = { ...EMPTY, id: uid(), title: initialTitle };
    if (!initialText) return base;
    // texto compartilhado de outro app (ex.: navegador → Compartilhar → CifraUX)
    const r = cleanPasted(initialText);
    return { ...base, content: r.content, key: r.capo ? '' : (r.key ?? ''), notes: r.capo ? `Cifra original com capotraste na ${r.capo}ª casa.` : undefined };
  });
  const model = useMemo(() => buildSongModel(song), [song.content, song.key]);
  const [preview, setPreview] = useState(false);
  useEffect(() => {
    if (initialText) {
      clearShared();
      toast('Texto recebido. Confira a cifra e salve.');
    }
  }, [initialText]);
  const up = (patch: Partial<Song>) => setSong((s) => ({ ...s, ...patch }));

  const applyPasted = (pasted: string) => {
    const r = cleanPasted(pasted);
    const patch: Partial<Song> = { content: r.content };
    const info: string[] = [];
    if (r.capo) {
      // com capotraste, os acordes do site são as "formas": deixa o app detectar o tom
      patch.notes = [song.notes, `Cifra original com capotraste na ${r.capo}ª casa.`].filter(Boolean).join(' ');
      info.push(`capo ${r.capo} anotado`);
    } else if (r.key && !song.key) {
      patch.key = r.key;
      info.push(`tom ${r.key}`);
    }
    up(patch);
    setPreview(false);
    toast(info.length ? `Cifra colada e limpa (${info.join(', ')}).` : 'Cifra colada.');
  };

  const pasteFromClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (!text.trim()) return toast('A área de transferência está vazia. Copie a cifra no site primeiro.');
      applyPasted(text);
    } catch {
      toast('Toque e segure no campo da cifra e escolha “Colar”.');
      document.querySelector<HTMLTextAreaElement>('.content-input')?.focus();
    }
  };

  const chordLines = model.lines.filter((l) => l.kind === 'chords').length;

  const save = () => {
    const toSave = { ...song, title: song.title.trim() || guessTitle(song.content) || 'Sem título' };
    actions.saveSong(toSave);
    go(`musica/${toSave.id}`);
    toast('Cifra salva.');
  };

  return (
    <div className="page">
      <div className="page-head">
        <h1>{existing ? 'Editar cifra' : 'Nova cifra'}</h1>
      </div>
      <div className="form-grid">
        <label>
          Título
          <input value={song.title} onChange={(e) => up({ title: e.target.value })} placeholder="Nome da música" />
        </label>
        <label>
          Artista / ministério
          <input value={song.artist} onChange={(e) => up({ artist: e.target.value })} />
        </label>
      </div>

      {!song.content.trim() ? (
        <FindOnline title={song.title} artist={song.artist} onPaste={pasteFromClipboard} />
      ) : (
        <details className="find-collapsed">
          <summary>Procurar outra versão na internet</summary>
          <FindOnline title={song.title} artist={song.artist} onPaste={pasteFromClipboard} />
        </details>
      )}


      <label className="block">
        Cifra
        <span className="muted small">
          {' '}
          Cole do site (acordes em cima da letra) ou use ChordPro: [G]Santo [D]santo. Seções: [Refrão], [Ponte]…
        </span>
        <div className="seg editor-tabs">
          <button type="button" className={!preview ? 'on' : ''} onClick={() => setPreview(false)}>
            Editar
          </button>
          <button type="button" className={preview ? 'on' : ''} onClick={() => setPreview(true)}>
            Prévia
          </button>
        </div>
        {preview ? (
          <div className="editor-preview">
            <Sheet lines={model.lines} semis={0} shapeKey={model.key} soundingKey={model.key} simplify={false} notation="cifra" fontSize={15} flagged={new Set(model.unknown)} />
          </div>
        ) : (
          <textarea
            className="content-input"
            spellCheck={false}
            value={song.content}
            onChange={(e) => up({ content: e.target.value })}
            onPaste={(e) => {
              const t = e.currentTarget;
              const replacingAll = !song.content.trim() || (t.selectionStart === 0 && t.selectionEnd === song.content.length);
              if (!replacingAll) return;
              const pasted = e.clipboardData.getData('text/plain');
              if (!pasted) return;
              e.preventDefault();
              applyPasted(pasted);
            }}
            rows={22}
            placeholder={'Cole aqui a cifra do site.\n\n[Intro] G  D  Em  C\n\nG              D\nTu és santo, Senhor'}
          />
        )}
      </label>

      <div className="parse-summary small">
        {model.seq.length > 0 ? (
          <>
            ✔ {chordLines} linhas de acordes, {model.seq.length} acordes reconhecidos · tom provável <strong>{model.detectedKey ? keyName(model.detectedKey) : '?'}</strong>
            {model.unknown.length > 0 && <span className="warn-text"> · não reconhecidos: {model.unknown.join(', ')}</span>}
          </>
        ) : (
          'Nenhum acorde reconhecido ainda.'
        )}
      </div>

      <h2 className="form-sub">Detalhes</h2>
      <div className="form-grid">
        <label>
          Tom da cifra
          <div className="row">
            <KeySelect allowEmpty emptyLabel={`Detectar (${model.detectedKey ? keyName(model.detectedKey) : '?'})`} value={song.key} onChange={(v) => up({ key: v })} />
          </div>
        </label>
        <label>
          BPM
          <input type="number" min={30} max={250} value={song.bpm ?? ''} onChange={(e) => up({ bpm: e.target.value ? Number(e.target.value) : undefined })} />
        </label>
        <label>
          Compasso
          <select value={song.timeSig ?? '4/4'} onChange={(e) => up({ timeSig: e.target.value === '4/4' ? undefined : e.target.value })}>
            {['4/4', '3/4', '6/8', '2/4'].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
      </div>

      <div className="block">
        Categorias
        <div className="chips tag-picker">
          {[...new Set([...TAG_SUGGESTIONS, ...(song.tags ?? [])])].map((t) => {
            const on = song.tags?.includes(t);
            return (
              <button
                key={t}
                type="button"
                className={'chip' + (on ? ' on' : '')}
                aria-pressed={on}
                onClick={() => up({ tags: on ? song.tags!.filter((x) => x !== t) : [...(song.tags ?? []), t] })}
              >
                {t}
              </button>
            );
          })}
          <input
            className="tag-input"
            placeholder="+ outra"
            onKeyDown={(e) => {
              const v = e.currentTarget.value.trim();
              if (e.key === 'Enter' && v) {
                e.preventDefault();
                if (!song.tags?.includes(v)) up({ tags: [...(song.tags ?? []), v] });
                e.currentTarget.value = '';
              }
            }}
          />
        </div>
      </div>

      <label className="block">
        Observações (aparecem para a banda)
        <textarea rows={3} value={song.notes ?? ''} onChange={(e) => up({ notes: e.target.value })} placeholder="Ex.: começa só voz e teclado; refrão final 2x mais forte" />
      </label>

      <div className="row actions-row save-bar">
        <button type="button" className="primary" onClick={save}>
          Salvar
        </button>
        <button type="button" onClick={() => (existing ? go(`musica/${existing.id}`) : go(''))}>
          Cancelar
        </button>
        {existing && (
          <button
            type="button"
            className="danger"
            onClick={() => {
              go('');
              withUndo(() => actions.deleteSong(existing.id), `“${existing.title}” excluída`);
            }}
          >
            Excluir
          </button>
        )}
      </div>
    </div>
  );
}

function guessTitle(content: string): string {
  const first = content.split('\n').map((l) => l.trim()).find(Boolean);
  return first && first.length < 60 && !/[\[\]]/.test(first) ? first : '';
}
