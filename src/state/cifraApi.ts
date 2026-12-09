// Busca automática de cifras, feita pelo servidor em worker/cifra-worker.js (Cloudflare Workers).
// Enquanto o endereço não está configurado, o app mostra só os links de busca manual.

/** Endereço do servidor publicado, ex.: https://cifraux-busca.SEU-USUARIO.workers.dev */
const DEPLOYED = '';

export const CIFRA_API: string = (import.meta.env.VITE_CIFRA_API ?? DEPLOYED).replace(/\/+$/, '');
export const autoSearchAvailable = !!CIFRA_API;

export interface FoundSong {
  title: string;
  artist: string;
  url: string;
  site: string;
}

export interface ImportedSheet {
  title: string;
  artist: string;
  key: string;
  capo: number;
  content: string;
  url: string;
  site: string;
}

async function call<T>(path: string, params: Record<string, string>, signal?: AbortSignal): Promise<T> {
  const r = await fetch(`${CIFRA_API}/${path}?${new URLSearchParams(params)}`, { signal });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(body.error || 'Não foi possível buscar agora.');
  return body as T;
}

export async function searchSongs(query: string, signal?: AbortSignal): Promise<FoundSong[]> {
  return (await call<{ results: FoundSong[] }>('buscar', { q: query }, signal)).results ?? [];
}

export function importSheet(url: string, signal?: AbortSignal): Promise<ImportedSheet> {
  return call<ImportedSheet>('cifra', { url }, signal);
}

/** Um link colado é de um site que o servidor sabe ler? */
export function isSupportedLink(text: string): boolean {
  return /^https?:\/\/([\w-]+\.)*(cifraclub\.com\.br|cifras\.com\.br)\/\S+/i.test(text.trim());
}
