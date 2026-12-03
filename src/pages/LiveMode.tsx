import { useEffect, useMemo, useRef, useState } from 'react';
import { actions, useStore } from '../state/store';
import { buildSongModel, go, keyName, semisBetween, targetKeyFor } from '../lib';
import { transposeKey } from '../music/theory';
import { Sheet } from '../components/Sheet';
import { TransitionView } from '../components/TransitionView';
import { KeySelect } from '../components/Controls';
import { Metronome } from '../components/Metronome';
import { SectionNav } from '../components/SectionNav';

export function LiveMode({ id, index }: { id: string; index: number }) {
  const { setlists, songs, settings } = useStore();
  const list = setlists.find((l) => l.id === id);
  const [scrolling, setScrolling] = useState(false);
  const [speed, setSpeed] = useState(3);
  const [simplify, setSimplify] = useState(false);
  const [menu, setMenu] = useState(false);
  const [metro, setMetro] = useState(false);

  const rows = useMemo(
    () =>
      (list?.items ?? []).flatMap((item) => {
        const song = songs.find((s) => s.id === item.songId);
        if (!song) return [];
        const model = buildSongModel(song);
        return [{ item, song, model, key: targetKeyFor(model, item.key) }];
      }),
    [list, songs],
  );

  const i = Math.min(Math.max(0, index), Math.max(0, rows.length - 1));
  const cur = rows[i];
  const next = rows[i + 1];
  const goTo = (n: number) => {
    if (n < 0 || n >= rows.length) return;
    setScrolling(false);
    go(`culto/${id}/${n}`);
  };

  // teclado e pedal (pedais bluetooth geralmente enviam setas / PageUp / PageDown)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input,select,textarea')) return;
      if (e.key === 'ArrowRight') goTo(i + 1);
      else if (e.key === 'ArrowLeft') goTo(i - 1);
      else if (e.key === 'Escape') go(`repertorio/${id}`);
      else if (e.key === 's' || e.key === 'S') setScrolling((v) => !v);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // tela sempre acesa durante o culto
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } };
    const req = () => nav.wakeLock?.request('screen').then((l) => (lock = l)).catch(() => {});
    req();
    const onVis = () => document.visibilityState === 'visible' && req();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      lock?.release().catch(() => {});
    };
  }, []);

  // rolagem automática
  const acc = useRef(0);
  useEffect(() => {
    if (!scrolling) return;
    let raf = 0;
    let last = performance.now();
    const step = (t: number) => {
      const dt = (t - last) / 1000;
      last = t;
      acc.current += dt * speed * 8;
      const px = Math.floor(acc.current);
      if (px >= 1) {
        acc.current -= px;
        window.scrollBy(0, px);
      }
      if (window.innerHeight + window.scrollY >= document.body.scrollHeight - 2) setScrolling(false);
      else raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [scrolling, speed]);

  // swipe horizontal para trocar de música
  const touch = useRef<{ x: number; y: number } | null>(null);

  if (!list || !cur) {
    return (
      <div className="live">
        <p>Repertório vazio.</p>
        <a href={`#/repertorio/${id}`}>Voltar</a>
      </div>
    );
  }

  const capo = cur.item.capo ?? 0;
  const semis = semisBetween(cur.model.key, cur.key);
  const shapeKey = transposeKey(cur.key, -capo);
  const setKey = (v: string) => {
    actions.saveSetlist({ ...list, items: list.items.map((it) => (it.id === cur.item.id ? { ...it, key: v } : it)) });
  };

  return (
    <div
      className="live"
      onTouchStart={(e) => (touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY })}
      onTouchEnd={(e) => {
        const s = touch.current;
        if (!s) return;
        const dx = e.changedTouches[0].clientX - s.x;
        const dy = e.changedTouches[0].clientY - s.y;
        if (Math.abs(dx) > 90 && Math.abs(dx) > Math.abs(dy) * 2) goTo(i + (dx < 0 ? 1 : -1));
        touch.current = null;
      }}
    >
      <header className="live-bar">
        <button type="button" className="icon-btn" onClick={() => go(`repertorio/${id}`)} aria-label="Sair do modo culto">
          ✕
        </button>
        <button type="button" className="icon-btn" onClick={() => goTo(i - 1)} disabled={i === 0} aria-label="Música anterior">
          ◀
        </button>
        <div className="live-title">
          <span className="muted small">
            {i + 1}/{rows.length}
          </span>{' '}
          <strong>{cur.song.title}</strong>
        </div>
        <span className="key-badge">{keyName(cur.key)}</span>
        {capo > 0 && <span className="muted small">capo {capo}</span>}
        <button type="button" className="icon-btn" onClick={() => goTo(i + 1)} disabled={!next} aria-label="Próxima música">
          ▶
        </button>
        <button type="button" className="icon-btn" onClick={() => setMenu(!menu)} aria-label="Ajustes" aria-expanded={menu}>
          ⚙
        </button>
      </header>

      {menu && (
        <div className="live-menu">
          <label className="inline">
            Tom <KeySelect value={keyName(cur.key)} minor={cur.model.key.minor} onChange={setKey} />
          </label>
          <div className="ctl-group">
            <button type="button" onClick={() => actions.updateSettings({ fontSize: Math.max(11, settings.fontSize - 2) })}>
              A−
            </button>
            <button type="button" onClick={() => actions.updateSettings({ fontSize: Math.min(44, settings.fontSize + 2) })}>
              A+
            </button>
          </div>
          <div className="ctl-group seg">
            {(['cifra', 'graus', 'nashville'] as const).map((n) => (
              <button key={n} type="button" className={settings.notation === n ? 'on' : ''} onClick={() => actions.updateSettings({ notation: n })}>
                {n === 'cifra' ? 'Cifra' : n === 'graus' ? 'Graus' : 'Nº'}
              </button>
            ))}
          </div>
          <label className="ctl-check">
            <input type="checkbox" checked={simplify} onChange={(e) => setSimplify(e.target.checked)} /> Simplificar
          </label>
          <button type="button" onClick={() => setMetro(!metro)} aria-pressed={metro}>
            ♩ Metrônomo
          </button>
          <label className="inline">
            Rolagem
            <input type="range" min={1} max={10} value={speed} onChange={(e) => setSpeed(Number(e.target.value))} />
          </label>
        </div>
      )}

      {metro && <Metronome key={cur.song.id} bpm={cur.song.bpm} timeSig={cur.song.timeSig} compact />}
      <SectionNav lines={cur.model.lines} />
      {(cur.item.notes || cur.song.notes) && <div className="notes live-notes">{[cur.item.notes, cur.song.notes].filter(Boolean).join(' · ')}</div>}

      <Sheet lines={cur.model.lines} semis={semis - capo} shapeKey={shapeKey} soundingKey={cur.key} simplify={simplify} notation={settings.notation} fontSize={settings.fontSize} />

      {next ? (
        <section className="live-next">
          <div className="muted small">A seguir</div>
          <div className="live-next-title">
            <strong>{next.song.title}</strong> <span className="key-badge">{keyName(next.key)}</span>
          </div>
          <TransitionView from={cur.key} to={next.key} bpmFrom={cur.song.bpm} bpmTo={next.song.bpm} defaultOpen big />
          <button type="button" className="primary big-btn" onClick={() => goTo(i + 1)}>
            Próxima: {next.song.title} ▶
          </button>
        </section>
      ) : (
        <section className="live-next">
          <div className="muted">Fim do repertório 🙏</div>
        </section>
      )}

      <button type="button" className={'fab' + (scrolling ? ' on' : '')} onClick={() => setScrolling(!scrolling)} aria-label={scrolling ? 'Parar rolagem' : 'Rolar automaticamente'}>
        {scrolling ? '❚❚' : '⇣'}
      </button>
    </div>
  );
}
