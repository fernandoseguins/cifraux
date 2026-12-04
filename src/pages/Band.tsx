import { useEffect, useState } from 'react';
import { go } from '../lib';
import { shareOrCopy } from '../state/share';
import { activeLeader, bandLink, createBand, joinBand, leaveBand, normalizeCode, setFollowing, setMyName, syncAvailable, useSync } from '../state/sync';
import { useStore } from '../state/store';
import { toast } from '../components/Toast';

const STATUS: Record<string, string> = {
  off: 'Desconectado',
  connecting: 'Conectando…',
  online: '● Sincronizado',
  offline: '○ Sem internet — as mudanças vão quando voltar',
  error: '⚠ Erro',
};

export function BandPage({ invite = '' }: { invite?: string }) {
  const sync = useSync();
  const { setlists } = useStore();
  const [name, setName] = useState('');
  const [code, setCode] = useState(normalizeCode(invite));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const leader = activeLeader(sync);

  useEffect(() => {
    if (invite && sync.band?.code === normalizeCode(invite)) history.replaceState(null, '', '#/banda');
  }, [invite, sync.band]);

  const run = async (f: () => Promise<unknown>, ok: string) => {
    if (!sync.me.trim()) return setErr('Digite seu nome primeiro.');
    setBusy(true);
    setErr('');
    try {
      await f();
      toast(ok);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (!syncAvailable) {
    return (
      <div className="page">
        <div className="page-head">
          <h1>Banda</h1>
        </div>
        <div className="empty-card">
          <strong>Em configuração</strong>
          <p className="muted">A conexão entre celulares está sendo ativada. Volte em breve.</p>
        </div>
      </div>
    );
  }

  const nameField = (
    <label>
      Seu nome
      <input value={sync.me} onChange={(e) => setMyName(e.target.value)} placeholder="Ex.: Ana (teclado)" autoComplete="name" />
    </label>
  );

  if (!sync.band) {
    return (
      <div className="page">
        <div className="page-head">
          <h1>Banda</h1>
        </div>
        <p className="muted">
          Conecte os celulares da equipe: as cifras e os repertórios ficam iguais em todos, e no culto quem conduz leva todo mundo junto — troca de
          música e rolagem acontecem na tela de cada um.
        </p>
        <div className="form-grid">{nameField}</div>

        <div className="band-cards">
          <section className="band-card">
            <h2>Entrar em uma banda</h2>
            <label>
              Código
              <input
                className="code-input"
                value={code}
                onChange={(e) => setCode(normalizeCode(e.target.value))}
                placeholder="ABC123"
                inputMode="text"
                autoCapitalize="characters"
                maxLength={6}
              />
            </label>
            <button type="button" className="primary" disabled={busy || code.length !== 6} onClick={() => run(() => joinBand(code), 'Você entrou na banda!')}>
              Entrar
            </button>
          </section>
          <section className="band-card">
            <h2>Criar uma banda</h2>
            <label>
              Nome da banda / ministério
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Louvor Domingo" />
            </label>
            <button type="button" disabled={busy} onClick={() => run(() => createBand(name), 'Banda criada! Envie o código para a equipe.')}>
              Criar e gerar código
            </button>
          </section>
        </div>
        {err && <p className="warn-text">{err}</p>}
      </div>
    );
  }

  const link = bandLink(sync.band.code);
  return (
    <div className="page">
      <div className="page-head">
        <h1>{sync.band.name}</h1>
        <span className={'sync-status small ' + sync.status}>{STATUS[sync.status]}</span>
      </div>
      {sync.status === 'error' && sync.error && <p className="warn-text small">{sync.error}</p>}

      <section className="band-card band-code">
        <div className="muted small">Código da banda</div>
        <div className="big-code">{sync.band.code}</div>
        <button type="button" className="primary" onClick={() => shareOrCopy(sync.band!.name, `Entre na banda “${sync.band!.name}” no CifraUX (código ${sync.band!.code}):`, link)}>
          Convidar a equipe
        </button>
        <p className="muted small">Quem entrar recebe todas as cifras e repertórios, e o que qualquer um mudar aparece para todos.</p>
      </section>

      <div className="form-grid">{nameField}</div>

      <section className="band-card">
        <h2>No culto</h2>
        {leader ? (
          <>
            <p>
              <strong>{leader.name}</strong> está conduzindo agora.
            </p>
            <button
              type="button"
              className="primary"
              disabled={!setlists.some((l) => l.id === leader.setlistId)}
              onClick={() => {
                setFollowing(true);
                go(`culto/${leader.setlistId}/${leader.index}`);
              }}
            >
              Acompanhar {leader.name}
            </button>
          </>
        ) : (
          <p className="muted small">
            Quem conduz abre o repertório no <strong>Modo culto</strong> e toca em <strong>📡 → Conduzir a banda</strong>. Nos outros celulares aparece
            “Acompanhar” — e a tela segue sozinha a música e a rolagem do líder.
          </p>
        )}
      </section>

      <button
        type="button"
        className="danger"
        onClick={() => {
          if (confirm('Sair da banda? As cifras continuam salvas neste aparelho, mas param de sincronizar.')) leaveBand();
        }}
      >
        Sair da banda
      </button>
    </div>
  );
}

/** Aviso que aparece em qualquer tela quando alguém começa a conduzir o culto. */
export function LiveBanner() {
  const sync = useSync();
  const { setlists } = useStore();
  const leader = activeLeader(sync);
  const [dismissed, setDismissed] = useState('');
  if (!leader || dismissed === leader.by + leader.setlistId || !setlists.some((l) => l.id === leader.setlistId)) return null;
  return (
    <div className="live-banner no-print" role="status">
      <span>
        📡 <strong>{leader.name}</strong> está conduzindo o culto
      </span>
      <button
        type="button"
        className="primary"
        onClick={() => {
          setFollowing(true);
          go(`culto/${leader.setlistId}/${leader.index}`);
        }}
      >
        Acompanhar
      </button>
      <button type="button" className="ghost" aria-label="Fechar" onClick={() => setDismissed(leader.by + leader.setlistId)}>
        ✕
      </button>
    </div>
  );
}
