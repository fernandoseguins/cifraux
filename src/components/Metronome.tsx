import { useEffect, useRef, useState } from 'react';

interface Props {
  bpm?: number;
  timeSig?: string; // "4/4", "3/4", "6/8"
  onSaveBpm?: (bpm: number) => void; // grava o BPM na música
  compact?: boolean;
}

const beatsOf = (ts?: string) => (ts === '3/4' ? 3 : ts === '6/8' ? 6 : ts === '2/4' ? 2 : 4);

/** Metrônomo com clique (Web Audio), pulso visual e "tap tempo". */
export function Metronome({ bpm: initial, timeSig, onSaveBpm, compact }: Props) {
  const [bpm, setBpm] = useState(initial ?? 72);
  const [running, setRunning] = useState(false);
  const [beat, setBeat] = useState(-1);
  const [muted, setMuted] = useState(false);
  const taps = useRef<number[]>([]);
  const bpmRef = useRef(bpm);
  const mutedRef = useRef(muted);
  bpmRef.current = bpm;
  mutedRef.current = muted;
  const beats = beatsOf(timeSig);

  useEffect(() => {
    if (initial) setBpm(initial);
  }, [initial]);

  useEffect(() => {
    if (!running) {
      setBeat(-1);
      return;
    }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AC();
    let next = ctx.currentTime + 0.06;
    let count = 0;
    const timers: number[] = [];
    const schedule = () => {
      while (next < ctx.currentTime + 0.12) {
        const n = count % beats;
        const accent = n === 0 || (beats === 6 && n === 3);
        if (!mutedRef.current) {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.frequency.value = accent ? 1500 : 1000;
          gain.gain.setValueAtTime(accent ? 0.5 : 0.3, next);
          gain.gain.exponentialRampToValueAtTime(0.001, next + 0.05);
          osc.connect(gain).connect(ctx.destination);
          osc.start(next);
          osc.stop(next + 0.06);
        }
        const delay = Math.max(0, (next - ctx.currentTime) * 1000);
        timers.push(window.setTimeout(() => setBeat(n), delay));
        // em 6/8 o pulso é a colcheia: BPM refere-se à semínima pontuada
        next += 60 / bpmRef.current / (beats === 6 ? 3 : 1);
        count++;
      }
    };
    const id = window.setInterval(schedule, 25);
    schedule();
    return () => {
      clearInterval(id);
      timers.forEach(clearTimeout);
      ctx.close().catch(() => {});
    };
  }, [running, beats]);

  const tap = () => {
    const now = performance.now();
    const t = taps.current.filter((x) => now - x < 2500);
    t.push(now);
    taps.current = t.slice(-6);
    if (t.length >= 3) {
      const intervals = t.slice(1).map((x, i) => x - t[i]);
      const avg = intervals.reduce((a, b) => a + b, 0) / intervals.length;
      setBpm(Math.round(60000 / avg));
    }
  };

  const set = (v: number) => setBpm(Math.min(240, Math.max(30, Math.round(v))));

  return (
    <div className={'metronome' + (compact ? ' compact' : '')}>
      <button type="button" className={'metro-play' + (running ? ' on' : '')} onClick={() => setRunning(!running)} aria-label={running ? 'Parar metrônomo' : 'Iniciar metrônomo'}>
        {running ? '■' : '♩'}
      </button>
      <div className="metro-beats" aria-hidden>
        {Array.from({ length: beats }, (_, i) => (
          <span key={i} className={'metro-dot' + (beat === i ? ' on' : '') + (i === 0 || (beats === 6 && i === 3) ? ' accent' : '')} />
        ))}
      </div>
      <button type="button" className="small" onClick={() => set(bpm - 1)} aria-label="Diminuir BPM">
        −
      </button>
      <input className="metro-bpm" type="number" min={30} max={240} value={bpm} onChange={(e) => set(Number(e.target.value) || 30)} aria-label="BPM" />
      <button type="button" className="small" onClick={() => set(bpm + 1)} aria-label="Aumentar BPM">
        +
      </button>
      <span className="muted small">BPM</span>
      <button type="button" className="small" onClick={tap} title="Toque no ritmo da música (3 ou mais toques)">
        Tap
      </button>
      <button type="button" className="small ghost" onClick={() => setMuted(!muted)} aria-pressed={muted} title="Só pulso visual, sem som">
        {muted ? '🔇' : '🔊'}
      </button>
      {onSaveBpm && bpm !== initial && (
        <button type="button" className="small ghost" onClick={() => onSaveBpm(bpm)}>
          Salvar {bpm} BPM
        </button>
      )}
    </div>
  );
}
