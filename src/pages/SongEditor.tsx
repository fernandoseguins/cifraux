import { useEffect, useMemo, useState } from 'react';
import { actions, type Song, TAG_SUGGESTIONS, uid, useStore } from '../state/store';
import { buildSongModel, clearShared, go, keyName } from '../lib';
import { KeySelect } from '../components/Controls';
import { Sheet } from '../components/Sheet';
import { toast, withUndo } from '../components/Toast';
import { cleanPasted } from '../music/sheet';
import { FindOnline } from '../components/FindOnline';
import type { ImportedSheet } from '../state/cifraApi';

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
  const [imported, setImported] = useState<{ site: string; url: string; title: string; artist: string; before: Song } | null>(null);
  const [findOpen, setFindOpen] = useState(() => !song.content.trim());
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

  /** Cifra trazida pelo servidor de busca: preenche o editor e mostra a prévia para conferir. */
  const applyImported = (sheet: ImportedSheet) => {
    const r = cleanPasted(sheet.content);
    const capo = sheet.capo || r.capo || 0;
    const key = capo ? '' : sheet.key || r.key || '';
    const capoNote = capo ? `Cifra original com capotraste na ${capo}ª casa.` : '';
    const before = imported?.before ?? song;
    const baseNotes = (before.notes ?? '').replace(/\s*Cifra original com capotraste na \d+ª casa\.\s*/g, ' ').trim();
    // título e artista digitados por você ficam; os que vieram de outra versão são trocados
    const title = song.title.trim() && song.title !== imported?.title ? song.title : before.title.trim() || sheet.title;
    const artist = song.artist.trim() && song.artist !== imported?.artist ? song.artist : before.artist.trim() || sheet.artist;
    setSong((s) => ({
      ...s,
      title,
      artist,
      key,
      content: r.content,
      source: sheet.url,
      notes: [baseNotes, capoNote].filter(Boolean).join(' ') || undefined,
    }));
    setImported({ site: sheet.site, url: sheet.url, title, artist, before });
    setPreview(true);
    const info = [key && `tom ${key}`, capo && `capo ${capo}`].filter(Boolean).join(', ');
    toast(`Cifra trazida do ${sheet.site || 'site'}${info ? ` (${info})` : ''}. Confira e salve.`);
    requestAnimationFrame(() => document.querySelector('.import-review')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };

  const undoImport = () => {
    if (!imported) return;
    setSong(imported.before);
    setImported(null);
    setPreview(false);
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

      <details className="find-collapsed" open={findOpen} onToggle={(e) => setFindOpen(e.currentTarget.open)}>
        <summary>{song.content.trim() ? 'Procurar outra versão na internet' : 'Procurar a cifra na internet'}</summary>
        <FindOnline
          title={song.title}
          artist={song.artist}
          onPaste={pasteFromClipboard}
          onImport={applyImported}
          autoStart={!existing && !initialText && !!initialTitle.trim()}
          currentUrl={song.source}
        />
      </details>

      {imported && (
        <div className="import-review">
          <span>
            <strong>Confira a cifra</strong> trazida do{' '}
            <a href={imported.url} target="_blank" rel="noopener noreferrer">
              {imported.site || 'site'} ↗
            </a>
            . Se estiver certa, toque em <strong>Salvar</strong>.
          </span>
          <span className="row">
            <button type="button" className="primary" onClick={save}>
              ✓ Salvar
            </button>
            <button type="button" onClick={undoImport}>
              Desfazer
            </button>
          </span>
        </div>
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
