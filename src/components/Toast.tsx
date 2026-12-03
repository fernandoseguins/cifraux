import { useSyncExternalStore } from 'react';
import { actions } from '../state/store';

interface ToastMsg {
  id: number;
  text: string;
  undo?: () => void;
}

let current: ToastMsg | null = null;
let timer = 0;
const subs = new Set<() => void>();
const emit = () => subs.forEach((s) => s());

/** Mostra um aviso rápido (com "Desfazer" opcional). */
export function toast(text: string, opts: { undo?: () => void; ms?: number } = {}) {
  const undo = opts.undo;
  current = { id: Date.now(), text, undo };
  clearTimeout(timer);
  timer = window.setTimeout(() => {
    current = null;
    emit();
  }, opts.ms ?? (undo ? 6000 : 3000));
  emit();
}

/** Executa a alteração e mostra um aviso com "Desfazer" que volta ao estado anterior. */
export function withUndo(change: () => void, text: string) {
  const before = actions.snapshot();
  change();
  toast(text, { undo: () => actions.restore(before) });
}

export function ToastHost() {
  const t = useSyncExternalStore(
    (l) => {
      subs.add(l);
      return () => subs.delete(l);
    },
    () => current,
  );
  if (!t) return null;
  return (
    <div className="toast-host" role="status" aria-live="polite">
      <div className="toast-pop" key={t.id}>
        <span>{t.text}</span>
        {t.undo && (
          <button
            type="button"
            className="toast-undo"
            onClick={() => {
              t.undo!();
              current = null;
              emit();
            }}
          >
            Desfazer
          </button>
        )}
      </div>
    </div>
  );
}
