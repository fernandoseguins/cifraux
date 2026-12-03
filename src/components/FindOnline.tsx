// Busca a cifra em sites conhecidos (abre em nova aba). O app não copia conteúdo
// de outros sites sozinho: você abre a página, copia a cifra e cola aqui.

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

export function FindOnline({ title, artist, onPaste }: { title: string; artist?: string; onPaste?: () => void }) {
  const q = title.trim();
  return (
    <div className="find-online">
      <div className="fo-head">
        <strong>Procurar a cifra na internet</strong>
        {!q && <span className="muted small"> — digite o nome da música acima</span>}
      </div>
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
        <button type="button" className="primary" onClick={onPaste}>
          📋 Colar cifra
        </button>
      )}
    </div>
  );
}
