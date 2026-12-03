// Compartilhar músicas e repertórios por link (sem servidor): os dados vão
// compactados dentro do próprio link, depois do "#".

import type { Setlist, Song } from './store';

export interface SharePayload {
  v: 1;
  songs: Song[];
  setlist?: Setlist;
}

function toBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(s: string): Uint8Array {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const res = new Response(new Blob([bytes as BlobPart]).stream().pipeThrough(stream));
  return new Uint8Array(await res.arrayBuffer());
}

export async function encodeShare(p: SharePayload): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify(p));
  return toBase64Url(await pipe(json, new CompressionStream('deflate-raw')));
}

export async function decodeShare(data: string): Promise<SharePayload> {
  const bytes = await pipe(fromBase64Url(data), new DecompressionStream('deflate-raw'));
  const p = JSON.parse(new TextDecoder().decode(bytes)) as SharePayload;
  if (p.v !== 1 || !Array.isArray(p.songs)) throw new Error('Link inválido.');
  for (const s of p.songs) if (typeof s.id !== 'string' || typeof s.content !== 'string') throw new Error('Link inválido.');
  return p;
}

export async function shareLink(p: SharePayload): Promise<string> {
  return `${location.origin}${location.pathname}#/receber?d=${await encodeShare(p)}`;
}

/** Usa o compartilhamento nativo do celular (WhatsApp etc.) ou copia o link. */
export async function shareOrCopy(title: string, text: string, url: string): Promise<'shared' | 'copied' | 'failed'> {
  const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void> };
  if (nav.share) {
    try {
      await nav.share({ title, text, url });
      return 'shared';
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'failed';
    }
  }
  try {
    await navigator.clipboard.writeText(`${text}\n${url}`);
    return 'copied';
  } catch {
    prompt('Copie o link:', url);
    return 'copied';
  }
}
