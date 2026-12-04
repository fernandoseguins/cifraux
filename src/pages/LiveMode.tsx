import { useEffect, useMemo, useRef, useState } from 'react';
import { actions, useStore } from '../state/store';
import { buildSongModel, go, keyName, semisBetween, targetKeyFor } from '../lib';
import { transposeKey } from '../music/theory';
import { Sheet } from '../components/Sheet';
import { TransitionView } from '../components/TransitionView';
import { CapoSelect, DisplayOptions, KeyStepper } from '../components/Controls';
import { Metronome } from '../components/Metronome';
import { SectionNav } from '../components/SectionNav';
import { BottomSheet, Popover } from '../components/Menu';
import { toast } from '../components/Toast';
import { activeLeader, publishLive, setFollowing, setMyName, startLeading, stopLeading, useSync } from '../state/sync';

const GAP = 32; // espaço entre colunas no modo páginas (igual ao CSS)

export function LiveMode({ id, index }: { id: string; index: number }) {
  const { setlists, songs, settings } = useStore();
  const list = setlists.find((l) => l.id === id);
  const [scrolling, setScrolling] = useState(false);
  const [speed, setSpeed] = useState(3);
  const [simplify, setSimplify] = useState(false);
  const [metro, setMetro] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const [clock, setClock] = useState(() => new Date());
  const pagesRef = useRef<HTMLDivElement>(null);
  const paged = settings.columns;
  const sync = useSync();
  const leader = activeLeader(sync);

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
  const goTo = (n: number, auto = false) => {
    if (n < 0 || n >= rows.length) return;
    setScrolling(false);
    if (!auto && sync.following && leader) {
      setFollowing(false);
      toast(`Você parou de acompanhar ${leader.name}.`);
    }
    go(`culto/${id}/${n}`);
  };

  // volta ao início ao trocar de música e registra como tocada
  const curId = cur?.song.id;
  useEffect(() => {
    window.scrollTo(0, 0);
    pagesRef.current?.scrollTo(0, 0);
    if (curId) actions.markPlayed(curId);
  }, [curId, i]);

  // ---------------------------------------------------------------- banda: conduzir / acompanhar
  /** Linha da cifra que está no topo da tela (ou na coluna visível, no modo páginas). */
  const topLine = (): number => {
    const box = pagesRef.current;
    if (!box) return 0;
    const bar = document.querySelector('.live-bar')?.getBoundingClientRect().bottom ?? 0;
    const left = box.getBoundingClientRect().left;
    for (const el of box.querySelectorAll<HTMLElement>('[data-li]')) {
      const r = el.getBoundingClientRect();
      if (paged ? r.left >= left - 4 : r.bottom > bar + 4) return Number(el.dataset.li);
    }
    return 0;
  };
  const scrollToLine = (line: number) => {
    const box = pagesRef.current;
    const el = box?.querySelector<HTMLElement>(`[data-li="${line}"]`);
    if (!box) return;
    if (!el || line === 0) {
      if (paged) box.scrollTo({ left: 0, behavior: 'smooth' });
      else window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (paged) {
      const x = el.getBoundingClientRect().left - box.getBoundingClientRect().left + box.scrollLeft;
      const step = box.clientWidth + GAP;
      box.scrollTo({ left: Math.floor(x / step) * step, behavior: 'smooth' });
    } else {
      const bar = document.querySelector('.live-bar')?.getBoundingClientRect().height ?? 0;
      window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - bar - 28, behavior: 'smooth' });
    }
  };

  // líder: publica a música atual e a rolagem
  useEffect(() => {
    if (!sync.leading) return;
    publishLive({ setlistId: id, index: i, line: 0 });
    const box = pagesRef.current;
    const on = () => publishLive({ setlistId: id, index: i, line: topLine() });
    window.addEventListener('scroll', on, { passive: true });
    box?.addEventListener('scroll', on, { passive: true });
    return () => {
      window.removeEventListener('scroll', on);
      box?.removeEventListener('scroll', on);
    };
  }, [sync.leading, id, i, paged]);

  // seguidor: vai para a mesma música e acompanha a rolagem
  useEffect(() => {
    if (!sync.following || !leader) return;
    if (leader.setlistId !== id || leader.index !== i) {
      if (setlists.some((l) => l.id === leader.setlistId)) go(`culto/${leader.setlistId}/${leader.index}`);
      return;
    }
    const t = setTimeout(() => scrollToLine(leader.line), 60);
    return () => clearTimeout(t);
  }, [sync.following, leader?.at, leader?.setlistId, leader?.index, leader?.line, id, i]);

  // relógio
  useEffect(() => {
    const t = setInterval(() => setClock(new Date()), 15000);
    return () => clearInterval(t);
  }, []);

  /** Avança/volta uma "página". No fim da música, avançar vai para a próxima. */
  const page = (dir: 1 | -1) => {
    const el = pagesRef.current;
    if (paged && el) {
      const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 4;
      if (dir === 1 && atEnd) return goTo(i + 1);
      el.scrollBy({ left: dir * (el.clientWidth + GAP), behavior: 'smooth' });
    } else {
      const atEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
      if (dir === 1 && atEnd) return goTo(i + 1);
      window.scrollBy({ top: dir * window.innerHeight * 0.75, behavior: 'smooth' });
    }
  };

  // teclado e pedal Bluetooth: ←/→ trocam de música; ↓/PageDown/espaço viram a página
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input,select,textarea')) return;
      if (e.key === 'ArrowRight') goTo(i + 1);
      else if (e.key === 'ArrowLeft') goTo(i - 1);
      else if (e.key === 'PageDown' || e.key === 'ArrowDown' || e.key === ' ') {
        e.preventDefault();
        page(1);
      } else if (e.key === 'PageUp' || e.key === 'ArrowUp') {
        e.preventDefault();
        page(-1);
      } else if (e.key === 'Escape') go(`repertorio/${id}`);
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

  // rolagem automática (modo contínuo)
  const acc = useRef(0);
  useEffect(() => {
    if (!scrolling || paged) return;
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
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) setScrolling(false);
      else raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [scrolling, speed, paged]);

  // gestos: deslizar troca de música (modo contínuo); toque na parte de baixo/cima vira a página
  const touch = useRef<{ x: number; y: number; t: number } | null>(null);
  const onContentClick = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('button,a,input,select,label,.transition,.metronome')) return;
    if (paged) {
      const x = e.clientX / window.innerWidth;
      if (x > 0.6) page(1);
      else if (x < 0.4) page(-1);
    } else {
      const y = e.clientY / window.innerHeight;
      if (y > 0.6) page(1);
      else if (y < 0.3) page(-1);
    }
  };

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
  const saveItem = (patch: { key?: string; capo?: number }) =>
    actions.saveSetlist({ ...list, items: list.items.map((it) => (it.id === cur.item.id ? { ...it, ...patch } : it)) });

  const nextCard = next ? (
    <section className="live-next">
      <div className="muted small">A seguir</div>
      <div className="live-next-title">
        <strong>{next.song.title}</strong> <span className="key-badge">{keyName(next.key)}</span>
        {(next.item.capo ?? 0) > 0 && <span className="muted small">capo {next.item.capo}</span>}
      </div>
      <TransitionView from={cur.key} to={next.key} bpmFrom={cur.song.bpm} bpmTo={next.song.bpm} defaultOpen={!paged} big />
      <button type="button" className="primary big-btn" onClick={() => goTo(i + 1)}>
        Próxima: {next.song.title} ▶
      </button>
    </section>
  ) : (
    <section className="live-next">
      <div className="muted">Fim do repertório 🙏</div>
      <button type="button" onClick={() => go(`repertorio/${id}`)}>
        Sair do modo culto
      </button>
    </section>
  );

  return (
    <div
      className={'live' + (paged ? ' paged' : '')}
      onTouchStart={(e) => (touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() })}
      onTouchEnd={(e) => {
        const s = touch.current;
        touch.current = null;
        if (!s || paged) return;
        const dx = e.changedTouches[0].clientX - s.x;
        const dy = e.changedTouches[0].clientY - s.y;
        if (Math.abs(dx) > 90 && Math.abs(dx) > Math.abs(dy) * 2 && Date.now() - s.t < 600) goTo(i + (dx < 0 ? 1 : -1));
      }}
    >
      <header className="live-bar">
        <button type="button" className="icon-btn" onClick={() => go(`repertorio/${id}`)} aria-label="Sair do modo culto">
          ✕
        </button>
        <button type="button" className="icon-btn" onClick={() => goTo(i - 1)} disabled={i === 0} aria-label="Música anterior">
          ◀
        </button>
        <button type="button" className="live-title" onClick={() => setListOpen(true)} aria-label="Lista de músicas">
          <span className="muted small">
            {i + 1}/{rows.length}
          </span>{' '}
          <strong>{cur.song.title}</strong> <span className="muted small">▾</span>
        </button>
        <span className="key-badge">{keyName(cur.key)}</span>
        {capo > 0 && <span className="muted small nowrap">capo {capo}</span>}
        <span className="live-clock muted small" aria-label="Hora">
          {clock.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
        </span>
        {sync.band && (
          <Popover label="📡" title="Banda" className={'sync-pop' + (sync.leading || (sync.following && leader) ? ' active' : '')}>
            {(close) => (
              <div className="live-sync">
                <strong>{sync.band!.name}</strong>
                {sync.leading ? (
                  <>
                    <p className="small">Você está conduzindo: os celulares que acompanham seguem sua música e sua rolagem.</p>
                    <button type="button" onClick={() => (stopLeading(), close())}>
                      Parar de conduzir
                    </button>
                  </>
                ) : (
                  <>
                    {leader && (
                      <label className="opt-row check">
                        <input type="checkbox" checked={sync.following} onChange={(e) => setFollowing(e.target.checked)} />
                        <span>
                          Acompanhar <strong>{leader.name}</strong>
                        </span>
                      </label>
                    )}
                    <button
                      type="button"
                      className={leader ? '' : 'primary'}
                      onClick={() => {
                        if (!sync.me) {
                          const n = prompt('Seu nome (aparece para a banda):');
                          if (!n?.trim()) return;
                          setMyName(n);
                        }
                        startLeading({ setlistId: id, index: i, line: topLine() });
                        close();
                        toast('Você está conduzindo a banda.');
                      }}
                    >
                      Conduzir a banda
                    </button>
                    {sync.status !== 'online' && <p className="muted small">{sync.status === 'offline' ? 'Sem internet no momento.' : 'Conectando…'}</p>}
                  </>
                )}
              </div>
            )}
          </Popover>
        )}
        <Popover label="Aa" title="Ajustes" className="display-btn">
          {() => (
            <DisplayOptions
              settings={settings}
              simplify={simplify}
              onSimplify={setSimplify}
              extra={
                <>
                  <div className="opt-row">
                    <span className="opt-label">Tom</span>
                    <KeyStepper value={cur.key} onChange={(k) => saveItem({ key: keyName(k) })} original={cur.model.key} />
                  </div>
                  <div className="opt-row">
                    <CapoSelect target={cur.key} capo={capo} onCapo={(n) => saveItem({ capo: n || undefined })} />
                  </div>
                  <label className="opt-row check">
                    <input type="checkbox" checked={settings.columns} onChange={(e) => actions.updateSettings({ columns: e.target.checked })} />
                    <span>
                      Modo páginas <span className="muted small">(colunas lado a lado, vira para o lado)</span>
                    </span>
                  </label>
                  <label className="opt-row check">
                    <input type="checkbox" checked={metro} onChange={(e) => setMetro(e.target.checked)} />
                    <span>Metrônomo</span>
                  </label>
                  {!paged && (
                    <div className="opt-row">
                      <span className="opt-label">Rolagem</span>
                      <input type="range" min={1} max={10} value={speed} onChange={(e) => setSpeed(Number(e.target.value))} aria-label="Velocidade da rolagem" />
                    </div>
                  )}
                  <p className="muted small hint">
                    Toque na parte de baixo da tela para avançar e em cima para voltar{paged ? ' (no modo páginas: lado direito/esquerdo)' : ''}. Pedal: ↓/PageDown vira a página, →/← troca de música.
                  </p>
                </>
              }
            />
          )}
        </Popover>
        <button type="button" className="icon-btn" onClick={() => goTo(i + 1)} disabled={!next} aria-label="Próxima música">
          ▶
        </button>
      </header>

      {metro && <Metronome key={cur.song.id} bpm={cur.song.bpm} timeSig={cur.song.timeSig} compact />}
      <SectionNav lines={cur.model.lines} scope=".live-content" />

      <div className="live-content" ref={pagesRef} onClick={onContentClick}>
        {(cur.item.notes || cur.song.notes) && <div className="notes live-notes">{[cur.item.notes, cur.song.notes].filter(Boolean).join(' · ')}</div>}
        <Sheet
          lines={cur.model.lines}
          semis={semis - capo}
          shapeKey={shapeKey}
          soundingKey={cur.key}
          simplify={simplify}
          notation={settings.notation}
          fontSize={settings.fontSize}
          view={settings.view}
          interactive={false}
        />
        {nextCard}
      </div>

      {!paged && (
        <button type="button" className={'fab' + (scrolling ? ' on' : '')} onClick={() => setScrolling(!scrolling)} aria-label={scrolling ? 'Parar rolagem' : 'Rolar automaticamente'}>
          {scrolling ? '❚❚' : '⇣'}
        </button>
      )}

      {sync.following && (
        <div className="follow-chip no-print" role="status">
          {leader ? (
            <span>
              📡 Acompanhando <strong>{leader.name}</strong>
            </span>
          ) : (
            <span className="muted">O líder encerrou</span>
          )}
          <button type="button" onClick={() => setFollowing(false)}>
            {leader ? 'Soltar' : 'OK'}
          </button>
        </div>
      )}

      <BottomSheet open={listOpen} onClose={() => setListOpen(false)} title={list.name}>
        <ol className="live-list">
          {rows.map((r, n) => (
            <li key={r.item.id}>
              <button
                type="button"
                className={n === i ? 'on' : ''}
                onClick={() => {
                  setListOpen(false);
                  goTo(n);
                }}
              >
                <span className="ll-num">{n + 1}</span>
                <span className="ll-title">{r.song.title}</span>
                <span className="key-badge">{keyName(r.key)}</span>
              </button>
            </li>
          ))}
        </ol>
      </BottomSheet>
    </div>
  );
}
