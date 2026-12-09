// Procurar a cifra na internet.
// Com o servidor de busca configurado (src/state/cifraApi.ts), o app procura nos sites de cifra,
// traz a cifra escolhida para o editor e você só confere e salva. Sem ele, abre a busca numa
// nova aba para copiar e colar.

import { useEffect, useRef, useState } from 'react';
import { autoSearchAvailable, type FoundSong, type ImportedSheet, importSheet, isSupportedLink, searchSongs } from '../state/cifraApi';

const enc = encodeURIComponent;

export function searchLinks(title: string, artist = '') {
  const q = [title, artist].filter(Boolean).join(' ').trim();
  return [
    { label: 'Google', hint: 'todos os sites', url: `https://www.google.com/search?q=${enc(q + ' cifra')}` },
    { label: 'Cifra Club', hint: 'cifraclub.com.br', url: `https://www.google.com/search?q=${enc(q + ' site:cifraclub.com.br')}` },
    { label: 'Cifras', hint: 'cifras.com.br', url: `https://www.google.com/search?q=${enc(q + ' site:cifras.com.br')}` },
    { label: 'Letras', hint: 'só a letra', url: `https://www.google.com/search?q=${enc(q + ' letra site:letras.mus.br')}` },
    { label: 'YouTube', hint: 'ouvir / tutorial', url: `https://www.youtube.com/results?search_query=${enc(q + ' cifra tutorial')}` },
  ];
}

interface Props {
  title: string;
  artist?: string;
  onPaste?: () => void;
  onImport?: (sheet: ImportedSheet) => void;
  /** procura assim que abre e já traz o primeiro resultado */
  autoStart?: boolean;
  /** link da versão que está no editor (marca na lista) */
  currentUrl?: string;
}

export function FindOnline({ title, artist, onPaste, onImport, autoStart, currentUrl }: Props) {
  const q = title.trim();
  const auto = autoSearchAvailable && !!onImport;
  const [results, setResults] = useState<FoundSong[] | null>(null);
  const [searchedTitle, setSearchedTitle] = useState('');
  const [busy, setBusy] = useState<'' | 'search' | string>(''); // 'search' ou o link sendo importado
  const [error, setError] = useState('');
  const [link, setLink] = useState('');
  const abort = useRef<AbortController | null>(null);

  const start = () => {
    abort.current?.abort();
    const c = new AbortController();
    abort.current = c;
    return c.signal;
  };
  useEffect(() => () => abort.current?.abort(), []);

  const bring = async (url: string, signal = start()) => {
    setBusy(url);
    setError('');
    try {
      const sheet = await importSheet(url, signal);
      onImport!(sheet);
    } catch (e) {
      if (!signal.aborted) setError((e as Error).message);
    } finally {
      if (!signal.aborted) setBusy('');
    }
  };

  const search = async (firstToo = false) => {
    const query = [q, artist?.trim()].filter(Boolean).join(' ');
    if (!query) return;
    const signal = start();
    setBusy('search');
    setError('');
    try {
      const found = await searchSongs(query, signal);
      if (signal.aborted) return;
      setResults(found);
      setSearchedTitle(q);
      setBusy('');
      if (!found.length) setError('Não achei essa música nos sites de cifra. Confira o nome ou procure pelos links abaixo.');
      else if (firstToo) await bring(found[0].url, signal);
    } catch (e) {
      if (!signal.aborted) {
        setError((e as Error).message);
        setBusy('');
      }
    }
  };

  useEffect(() => {
    if (auto && autoStart && q) search(true);
    // só ao abrir o editor
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const query = [q, artist?.trim()].filter(Boolean).join(' ');
  const fresh = results === null || searchedTitle !== q;

  return (
    <div className="find-online">
      <div className="fo-head">
        <strong>Procurar a cifra na internet</strong>
        {!q && <span className="muted small"> — digite o nome da música acima</span>}
      </div>

      {auto && (
        <>
          {q && (
            <button type="button" className={fresh && !currentUrl ? 'primary' : ''} disabled={busy === 'search'} onClick={() => search(!currentUrl)}>
              {busy === 'search' ? 'Procurando…' : fresh ? `🔎 Buscar “${query}”` : '🔎 Buscar de novo'}
            </button>
          )}
          {results && results.length > 0 && (
            <ul className="fo-results">
              {results.map((r) => (
                <li key={r.url}>
                  <button type="button" className={'fo-result' + (r.url === currentUrl ? ' on' : '')} disabled={!!busy} onClick={() => bring(r.url)}>
                    <span>
                      <strong>{r.title || 'Sem título'}</strong>
                      {r.artist && <span className="muted"> · {r.artist}</span>}
                    </span>
                    <span className="muted small">
                      {busy === r.url ? 'trazendo…' : r.url === currentUrl ? 'no editor ✓' : r.site}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <form
            className="fo-link-form"
            onSubmit={(e) => {
              e.preventDefault();
              if (!isSupportedLink(link)) return setError('Cole um link de cifraclub.com.br ou cifras.com.br.');
              bring(link.trim());
            }}
          >
            <input type="url" inputMode="url" placeholder="ou cole o link da cifra (Cifra Club, Cifras)" value={link} onChange={(e) => setLink(e.target.value)} />
            <button type="submit" disabled={!link.trim() || !!busy}>
              Trazer
            </button>
          </form>
          {error && <p className="warn-text small fo-error">{error}</p>}
        </>
      )}

      {auto ? (
        q && (
          <details className="fo-manual">
            <summary className="small">Procurar em outros sites</summary>
            <ManualSearch q={q} artist={artist} onPaste={onPaste} />
          </details>
        )
      ) : (
        <ManualSearch q={q} artist={artist} onPaste={onPaste} />
      )}
    </div>
  );
}

function ManualSearch({ q, artist, onPaste }: { q: string; artist?: string; onPaste?: () => void }) {
  return (
    <>
      {q && (
        <div className="chips">
          {searchLinks(q, artist).map((l) => (
            <a key={l.label} className="chip fo-link" href={l.url} target="_blank" rel="noopener noreferrer">
              {l.label} <span className="muted small">{l.hint}</span> ↗
            </a>
          ))}
        </div>
      )}
      <ol className="fo-steps small muted">
        <li>Abra um resultado e copie a cifra (selecione o texto ou use o botão de copiar do site).</li>
        <li>
          Volte aqui e toque em <strong>Colar cifra</strong>: o app limpa o texto, separa acordes e letra e detecta o tom.
        </li>
      </ol>
      {onPaste && (
        <button type="button" className={autoSearchAvailable ? '' : 'primary'} onClick={onPaste}>
          📋 Colar cifra
        </button>
      )}
    </>
  );
}
