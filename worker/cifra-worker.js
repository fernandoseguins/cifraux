// CifraUX — busca de cifras (Cloudflare Worker).
//
// O navegador não deixa o app ler páginas de outros sites, então este pequeno servidor
// faz isso por ele, uma música por vez e só quando alguém pede no app:
//
//   GET /buscar?q=nome da música     → { results: [{ title, artist, url, site }] }
//   GET /cifra?url=https://...       → { title, artist, key, capo, content, url, site }
//
// Só lê páginas dos sites da lista SITES (não serve como proxy para outros endereços).
// Arquivo único, sem dependências: pode ser colado direto no painel da Cloudflare.

const SITES = {
  'cifraclub.com.br': 'Cifra Club',
  'cifras.com.br': 'Cifras',
};

const UA = 'CifraUX/1.0 (app de cifras para ministério de louvor)';
const DAY = 86400;

export default {
  async fetch(request, env, ctx) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors() });
    if (request.method !== 'GET') return json({ error: 'Método não suportado.' }, 405);

    const url = new URL(request.url);
    const cache = typeof caches !== 'undefined' ? caches.default : null;
    if (cache) {
      const hit = await cache.match(request);
      if (hit) return hit;
    }

    let res;
    try {
      if (url.pathname.endsWith('/buscar')) {
        const q = (url.searchParams.get('q') || '').trim().slice(0, 120);
        if (!q) return json({ error: 'Informe o nome da música.' }, 400);
        res = json({ results: await search(q) }, 200, 6 * 3600);
      } else if (url.pathname.endsWith('/cifra')) {
        const target = siteOf(url.searchParams.get('url') || '');
        if (!target) return json({ error: 'Link não suportado. Use um link do Cifra Club ou do Cifras.' }, 400);
        const sheet = await importSheet(target.url);
        if (!sheet) return json({ error: 'Não encontrei a cifra nessa página.' }, 404);
        res = json(sheet, 200, DAY);
      } else {
        return json({ ok: true, service: 'CifraUX busca de cifras' });
      }
    } catch (e) {
      return json({ error: 'O site não respondeu. Tente de novo em instantes.', detail: String(e && e.message || e) }, 502);
    }
    if (cache && ctx && res.ok) ctx.waitUntil(cache.put(request, res.clone()));
    return res;
  },

  // exposto para os testes
  _internals: { extractSheet: (html, url) => extractSheet(html, url), parseDuck: (html) => parseDuck(html), parseSuggest: (t) => parseSuggest(t), siteOf: (u) => siteOf(u) },
};

// ------------------------------------------------------------------ respostas

function cors() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Max-Age': '86400',
  };
}

function json(body, status = 200, maxAge = 0) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': maxAge ? `public, max-age=${maxAge}` : 'no-store',
      ...cors(),
    },
  });
}

async function get(url, accept = 'text/html') {
  const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: accept, 'Accept-Language': 'pt-BR,pt;q=0.9' }, redirect: 'follow' });
  if (!r.ok) throw new Error(`HTTP ${r.status} em ${new URL(url).hostname}`);
  return r.text();
}

/** Aceita só links http(s) dos sites suportados (inclui subdomínios como m.cifraclub.com.br). */
function siteOf(raw) {
  let u;
  try {
    u = new URL(String(raw).trim());
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  const host = u.hostname.toLowerCase();
  for (const domain of Object.keys(SITES)) {
    if (host === domain || host.endsWith('.' + domain)) {
      u.protocol = 'https:';
      u.hash = '';
      return { url: u.toString(), domain, site: SITES[domain] };
    }
  }
  return null;
}

// ------------------------------------------------------------------ busca

async function search(q) {
  const seen = new Set();
  const out = [];
  const add = (list) => {
    for (const r of list) {
      const s = siteOf(r.url);
      if (!s || !isSongPath(s.url)) continue;
      const key = s.url.replace(/\/+$/, '').replace(/^https:\/\/(m\.|www\.)?/, '');
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ ...r, url: s.url, site: s.site });
    }
  };
  // 1) sugestões do próprio Cifra Club (rápido e preciso)
  try {
    add(parseSuggest(await get(`https://solr.sscdn.co/cc/c7/?q=${encodeURIComponent(q)}`, '*/*')));
  } catch {
    /* segue para a busca geral */
  }
  // 2) busca geral restrita aos sites suportados
  if (out.length < 3) {
    try {
      const sites = Object.keys(SITES).map((d) => `site:${d}`).join(' OR ');
      add(parseDuck(await get(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(`${q} cifra (${sites})`)}`)));
    } catch {
      /* sem resultados */
    }
  }
  return out.slice(0, 10);
}

/** Página de música = /artista/musica/ (descarta páginas de artista, listas, vídeos…). */
function isSongPath(url) {
  const parts = new URL(url).pathname.split('/').filter(Boolean);
  return parts.length >= 2 && !/^(busca|top|estilos|generos|academy|blog|video|videos|letras|contribuicoes)$/i.test(parts[0]);
}

/** Resposta JSONP do autocompletar do Cifra Club. */
function parseSuggest(text) {
  const body = String(text).trim().replace(/^[\w$.]*\(/, '').replace(/\)\s*;?\s*$/, '');
  let data;
  try {
    data = JSON.parse(body);
  } catch {
    return [];
  }
  const docs = (data && data.response && data.response.docs) || [];
  return docs
    .filter((d) => d && String(d.t) === '2' && d.d && d.u)
    .map((d) => ({ title: String(d.m || ''), artist: String(d.a || ''), url: `https://www.cifraclub.com.br/${d.d}/${d.u}/` }));
}

/** Página de resultados HTML do DuckDuckGo. */
function parseDuck(html) {
  const out = [];
  const re = /<a[^>]*class="[^"]*result__a[^"]*"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g;
  let m;
  while ((m = re.exec(html))) {
    let href = decodeEntities(m[1]);
    const redir = /[?&]uddg=([^&]+)/.exec(href);
    if (redir) href = decodeURIComponent(redir[1]);
    if (href.startsWith('//')) href = 'https:' + href;
    const { title, artist } = splitTitle(oneLine(text(m[2])));
    out.push({ title, artist, url: href });
  }
  return out;
}

/** "Bondade de Deus - Isaias Saad - Cifra Club" → título e artista. */
function splitTitle(t) {
  const parts = t
    .replace(/\s*[|·-]\s*(cifra club|cifras(\.com\.br)?|letras\.mus\.br)\s*$/i, '')
    .replace(/^cifra( de)?\s*:?\s*/i, '')
    .replace(/\s*\((cifra|cifrada|simplificada)[^)]*\)\s*$/i, '')
    .split(/\s+[-–|]\s+/);
  return { title: (parts[0] || '').trim(), artist: (parts[1] || '').trim() };
}

// ------------------------------------------------------------------ importar a cifra

async function importSheet(url) {
  const html = await get(url);
  return extractSheet(html, url);
}

function extractSheet(html, url) {
  const pres = [...html.matchAll(/<pre\b[^>]*>([\s\S]*?)<\/pre>/gi)].map((m) => m[1]);
  if (!pres.length) return null;
  // a cifra é o maior bloco <pre> com acordes marcados ou com várias linhas
  const best = pres.map((p) => ({ p, score: (p.match(/<b>/gi) || []).length * 50 + p.length })).sort((a, b) => b.score - a.score)[0].p;
  const content = clean(text(removeTabs(best)));
  if (content.replace(/\s/g, '').length < 20) return null;

  const og = attr(html, /<meta[^>]+property="og:title"[^>]*>/i, 'content');
  const h1 = firstText(html, /<h1[^>]*>([\s\S]*?)<\/h1>/i);
  const h2 = firstText(html, /<h2[^>]*>([\s\S]*?)<\/h2>/i);
  const fromOg = splitTitle(og || firstText(html, /<title[^>]*>([\s\S]*?)<\/title>/i));
  const title = h1 || fromOg.title;
  const artist = (h2 && h2.length < 80 ? h2 : '') || fromOg.artist;

  const tomText = firstText(html, /id="cifra_tom"[^>]*>([\s\S]*?)<\/span>/i) || (/\btom:\s*[A-G][#b]?m?(?=\s|$)/im.exec(text(best)) || [''])[0];
  const keyMatch = /\b([A-G][#b]?m?)\s*$/.exec(tomText.replace(/^tom:\s*/i, '').trim());
  const capoMatch = /capotraste\s+na\s+(\d+)/i.exec(firstText(html, /<[^>]+id="cifra_capo"[^>]*>([\s\S]*?)<\/[^>]+>/i) || '');

  const s = siteOf(url);
  return {
    title,
    artist,
    key: keyMatch ? keyMatch[1][0].toUpperCase() + keyMatch[1].slice(1) : '',
    capo: capoMatch ? Number(capoMatch[1]) : 0,
    content,
    url,
    site: s ? s.site : '',
  };
}

/** Remove os trechos de tablatura (<span class="tablatura">…</span>, com spans dentro). */
function removeTabs(html) {
  let out = html;
  for (;;) {
    const start = out.search(/<span[^>]*class="[^"]*tablatura[^"]*"[^>]*>/i);
    if (start < 0) return out;
    const re = /<span\b[^>]*>|<\/span>/gi;
    re.lastIndex = start;
    let depth = 0;
    let end = out.length;
    let m;
    while ((m = re.exec(out))) {
      depth += m[0][1] === '/' ? -1 : 1;
      if (depth === 0) {
        end = re.lastIndex;
        break;
      }
    }
    out = out.slice(0, start) + out.slice(end);
  }
}

function firstHtml(html, re) {
  const m = re.exec(html);
  return m ? m.slice(1).find((x) => x != null) || '' : '';
}
function firstText(html, re) {
  return oneLine(text(firstHtml(html, re)));
}
function attr(html, tagRe, name) {
  const tag = (tagRe.exec(html) || [])[0] || '';
  const m = new RegExp(`${name}="([^"]*)"`, 'i').exec(tag);
  return m ? oneLine(decodeEntities(m[1])) : '';
}

function text(html) {
  return decodeEntities(
    String(html)
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, '')
      .replace(/<[^>]+>/g, ''),
  );
}
/** Normaliza o texto sem mexer nos espaços do começo das linhas (alinhamento dos acordes). */
function clean(s) {
  return String(s).replace(/\u00a0/g, ' ').replace(/\r\n?/g, '\n').replace(/[ \t]+$/gm, '').replace(/^\n+|\n+$/g, '');
}
function oneLine(s) {
  return clean(s).replace(/\s+/g, ' ').trim();
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', hellip: '…', ordm: 'º', ordf: 'ª', deg: '°' };
function decodeEntities(s) {
  return String(s).replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, e) => {
    if (e[0] === '#') {
      const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : all;
    }
    const k = e.toLowerCase();
    if (k in ENTITIES) return ENTITIES[k];
    const acc = /^([a-z])(acute|grave|circ|tilde|uml|cedil)$/i.exec(e);
    if (acc) return (acc[1] + { acute: '́', grave: '̀', circ: '̂', tilde: '̃', uml: '̈', cedil: '̧' }[acc[2].toLowerCase()]).normalize('NFC');
    return all;
  });
}
