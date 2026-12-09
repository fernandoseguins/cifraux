import { afterEach, describe, expect, it, vi } from 'vitest';
import worker from './cifra-worker.js';

const { extractSheet, parseDuck, parseSuggest, siteOf } = worker._internals;

// Estrutura parecida com a página de uma cifra no Cifra Club.
const CIFRA_HTML = `<!doctype html><html><head>
<title>Bondade de Deus - Isaias Saad - Cifra Club</title>
<meta property="og:title" content="Bondade de Deus - Isaias Saad - Cifra Club">
</head><body>
<h1 class="t1">Bondade de Deus</h1>
<h2 class="t3"><a href="/isaias-saad/">Isaias Saad</a></h2>
<span id="cifra_tom">tom: <a class="js-modal-trigger" title="alterar o tom">G</a></span>
<span id="cifra_capo">Capotraste na 2&ordf; casa</span>
<pre>[Intro] <b>G</b>  <b>D/F#</b>  <b>Em</b>  <b>C</b>

<span class="tablatura"><span class="cnt">E|-----3-----2-----|
B|---3---3-------|</span></span>
[Primeira Parte]

<b>G</b>                <b>D/F#</b>
  Te amo, Deus, Tua gra&ccedil;a nunca falha
<b>Em</b>          <b>C</b>
  Todos os dias eu estou em Tuas m&atilde;os
</pre>
<pre>outro bloco</pre>
</body></html>`;

describe('extractSheet', () => {
  it('lê título, artista, tom, capo e a cifra sem tablatura', () => {
    const s = extractSheet(CIFRA_HTML, 'https://www.cifraclub.com.br/isaias-saad/bondade-de-deus/');
    expect(s.title).toBe('Bondade de Deus');
    expect(s.artist).toBe('Isaias Saad');
    expect(s.key).toBe('G');
    expect(s.capo).toBe(2);
    expect(s.site).toBe('Cifra Club');
    expect(s.content).toContain('[Intro] G  D/F#  Em  C');
    expect(s.content).toContain('  Te amo, Deus, Tua graça nunca falha');
    expect(s.content).toContain('Tuas mãos');
    expect(s.content).not.toContain('E|---');
    // alinhamento dos acordes preservado
    expect(s.content).toContain('G                D/F#');
  });

  it('usa o og:title quando não há h1 e acha o tom no texto', () => {
    const html = `<meta property="og:title" content="Santo Pra Sempre - Gabriel Guedes - Cifras"><pre>Tom: C#m
<b>C#m</b>       <b>A</b>
Santo, santo, santo pra sempre</pre>`;
    const s = extractSheet(html, 'https://www.cifras.com.br/cifra/gabriel-guedes/santo-pra-sempre');
    expect(s.title).toBe('Santo Pra Sempre');
    expect(s.artist).toBe('Gabriel Guedes');
    expect(s.key).toBe('C#m');
    expect(s.capo).toBe(0);
  });

  it('retorna null quando a página não tem cifra', () => {
    expect(extractSheet('<html><p>nada</p></html>', 'https://www.cifraclub.com.br/x/y/')).toBeNull();
  });
});

describe('busca', () => {
  it('lê as sugestões do Cifra Club (só músicas)', () => {
    const t = 'suggest_callback({"response":{"docs":[{"t":"1","a":"Isaias Saad","d":"isaias-saad"},{"t":"2","m":"Bondade de Deus","a":"Isaias Saad","d":"isaias-saad","u":"bondade-de-deus"}]}})';
    expect(parseSuggest(t)).toEqual([{ title: 'Bondade de Deus', artist: 'Isaias Saad', url: 'https://www.cifraclub.com.br/isaias-saad/bondade-de-deus/' }]);
    expect(parseSuggest('lixo')).toEqual([]);
  });

  it('lê os resultados do DuckDuckGo', () => {
    const html = `<a rel="nofollow" class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fwww.cifraclub.com.br%2Fisaias-saad%2Fbondade-de-deus%2F&amp;rut=abc">Bondade de Deus - Isaias Saad - Cifra Club</a>`;
    expect(parseDuck(html)).toEqual([{ title: 'Bondade de Deus', artist: 'Isaias Saad', url: 'https://www.cifraclub.com.br/isaias-saad/bondade-de-deus/' }]);
  });

  it('só aceita links dos sites suportados', () => {
    expect(siteOf('https://m.cifraclub.com.br/a/b/')?.site).toBe('Cifra Club');
    expect(siteOf('http://www.cifras.com.br/cifra/a/b')?.url).toBe('https://www.cifras.com.br/cifra/a/b');
    expect(siteOf('https://cifraclub.com.br.evil.com/a/b/')).toBeNull();
    expect(siteOf('https://example.com/')).toBeNull();
    expect(siteOf('javascript:alert(1)')).toBeNull();
  });
});

describe('servidor', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('/cifra devolve a cifra com CORS', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(CIFRA_HTML, { status: 200 })));
    const r = await worker.fetch(new Request('https://w.dev/cifra?url=' + encodeURIComponent('https://www.cifraclub.com.br/isaias-saad/bondade-de-deus/')));
    expect(r.status).toBe(200);
    expect(r.headers.get('Access-Control-Allow-Origin')).toBe('*');
    const body = await r.json();
    expect(body.title).toBe('Bondade de Deus');
  });

  it('/cifra recusa outros sites sem buscar nada', async () => {
    const f = vi.fn();
    vi.stubGlobal('fetch', f);
    const r = await worker.fetch(new Request('https://w.dev/cifra?url=' + encodeURIComponent('https://example.com/')));
    expect(r.status).toBe(400);
    expect(f).not.toHaveBeenCalled();
  });

  it('/buscar junta Cifra Club e DuckDuckGo sem repetir', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url) => {
        if (String(url).includes('solr.sscdn.co'))
          return new Response('cb({"response":{"docs":[{"t":"2","m":"Bondade de Deus","a":"Isaias Saad","d":"isaias-saad","u":"bondade-de-deus"}]}})');
        return new Response(
          `<a class="result__a" href="https://www.cifraclub.com.br/isaias-saad/bondade-de-deus/">Bondade de Deus - Isaias Saad</a>
           <a class="result__a" href="https://www.cifras.com.br/cifra/isaias-saad/bondade-de-deus">Bondade de Deus - Isaias Saad - Cifras</a>
           <a class="result__a" href="https://www.cifraclub.com.br/isaias-saad/">Isaias Saad</a>`,
        );
      }),
    );
    const r = await worker.fetch(new Request('https://w.dev/buscar?q=bondade%20de%20deus'));
    const { results } = await r.json();
    expect(results.map((x) => x.site)).toEqual(['Cifra Club', 'Cifras']);
  });

  it('avisa quando o site não responde', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 503 })));
    const r = await worker.fetch(new Request('https://w.dev/cifra?url=' + encodeURIComponent('https://www.cifraclub.com.br/a/b/')));
    expect(r.status).toBe(502);
  });
});
