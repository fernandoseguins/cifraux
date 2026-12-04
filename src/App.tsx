import { useEffect } from 'react';
import { go, upcomingSetlist, useRoute } from './lib';
import { actions, useStore } from './state/store';
import { Library } from './pages/Library';
import { SongEditor } from './pages/SongEditor';
import { SongPage } from './pages/SongPage';
import { SetlistPage, SetlistsPage } from './pages/Setlists';
import { LiveMode } from './pages/LiveMode';
import { Receive } from './pages/Receive';
import { PrintSetlist } from './pages/PrintSetlist';
import { ToastHost } from './components/Toast';
import { takeShared } from './lib';
import { BandPage, LiveBanner } from './pages/Band';
import { setFollowing, stopLeading, useSync } from './state/sync';

export function App() {
  const { path, query } = useRoute();
  const { settings, setlists } = useStore();
  const sync = useSync();
  const [section = '', a = '', b = ''] = path;
  const live = section === 'culto';

  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'auto' && !live) root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', live && settings.theme === 'auto' ? 'dark' : settings.theme === 'claro' ? 'light' : 'dark');
  }, [settings.theme, live]);

  // ao sair do modo culto, encerra a condução / o acompanhamento
  useEffect(() => {
    if (live) return;
    stopLeading();
    setFollowing(false);
  }, [live]);

  let page: React.ReactNode;
  if (section === 'musica') page = <SongPage key={a} id={a} />;
  else if (section === 'editar') page = <SongEditor key={a} id={a} initialTitle={query.get('titulo') ?? ''} initialText={a === 'nova' ? takeShared() : ''} />;
  else if (section === 'repertorios') page = <SetlistsPage />;
  else if (section === 'repertorio') page = <SetlistPage key={a} id={a} />;
  else if (section === 'receber') page = <Receive data={query.get('d') ?? ''} />;
  else if (section === 'imprimir') page = <PrintSetlist key={a} id={a} />;
  else if (section === 'banda') page = <BandPage invite={query.get('entrar') ?? ''} />;
  else if (live) page = <LiveMode id={a} index={Number(b) || 0} />;
  else page = <Library />;

  if (live)
    return (
      <>
        {page}
        <ToastHost />
      </>
    );

  const inSongs = section === '' || section === 'musica' || section === 'editar';
  const inSets = section.startsWith('repertorio') || section === 'imprimir';
  const next = upcomingSetlist(setlists);

  return (
    <>
      <nav className="topnav no-print">
        <a className="brand" href="#/">
          <span className="brand-mark">♪</span> CifraUX
        </a>
        <a href="#/" className={'tn-link' + (inSongs ? ' on' : '')}>
          Músicas
        </a>
        <a href="#/repertorios" className={'tn-link' + (inSets ? ' on' : '')}>
          Repertórios
        </a>
        <a href="#/banda" className={'tn-link' + (section === 'banda' ? ' on' : '')}>
          Banda{sync.band ? <span className={'dot ' + sync.status} /> : null}
        </a>
        <ThemeToggle />
      </nav>
      <LiveBanner />
      <main className={section === 'musica' ? 'wide' : ''}>{page}</main>
      <nav className="bottomnav no-print" aria-label="Navegação principal">
        <a href="#/" className={inSongs ? 'on' : ''}>
          <span aria-hidden>♫</span>Músicas
        </a>
        <button type="button" className="bn-live" onClick={() => go(next ? `culto/${next.id}/0` : 'repertorios')} aria-label="Modo culto">
          <span aria-hidden>▶</span>Culto
        </button>
        <a href="#/repertorios" className={inSets ? 'on' : ''}>
          <span aria-hidden>☰</span>Repertórios
        </a>
        <a href="#/banda" className={section === 'banda' ? 'on' : ''}>
          <span aria-hidden>📡</span>Banda
        </a>
      </nav>
      <ToastHost />
    </>
  );
}

function ThemeToggle() {
  const { settings } = useStore();
  const order = ['auto', 'claro', 'escuro'] as const;
  const nextTheme = order[(order.indexOf(settings.theme) + 1) % 3];
  return (
    <button type="button" className="ghost small theme-btn" onClick={() => actions.updateSettings({ theme: nextTheme })} title="Tema claro/escuro">
      {settings.theme === 'auto' ? '◐ auto' : settings.theme === 'claro' ? '☀ claro' : '☾ escuro'}
    </button>
  );
}
