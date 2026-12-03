import { type Key, ALL_KEYS, keyName, transposeKey } from '../music/theory';
import { capoOptions } from '../music/analysis';
import { actions, type Settings } from '../state/store';
import { Popover } from './Menu';

export function KeySelect({
  value,
  onChange,
  minor,
  allowEmpty,
  emptyLabel = 'Detectar',
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  minor?: boolean; // limita ao modo
  allowEmpty?: boolean;
  emptyLabel?: string;
  className?: string;
}) {
  const keys = ALL_KEYS.filter((k) => minor === undefined || k.minor === minor);
  return (
    <select className={className} value={value} onChange={(e) => onChange(e.target.value)} aria-label="Tom">
      {allowEmpty && <option value="">{emptyLabel}</option>}
      {keys.map((k) => (
        <option key={keyName(k)} value={keyName(k)}>
          {keyName(k)}
        </option>
      ))}
    </select>
  );
}

/** − Tom + */
export function KeyStepper({ value, onChange, original }: { value: Key; onChange: (k: Key) => void; original?: Key }) {
  return (
    <div className="key-stepper" role="group" aria-label="Tom">
      <button type="button" onClick={() => onChange(transposeKey(value, -1))} aria-label="Meio tom abaixo">
        −
      </button>
      <KeySelect className="key-select" value={keyName(value)} minor={value.minor} onChange={(v) => onChange({ ...value, tonic: ALL_KEYS.find((k) => keyName(k) === v)!.tonic })} />
      <button type="button" onClick={() => onChange(transposeKey(value, 1))} aria-label="Meio tom acima">
        +
      </button>
      {original && keyName(original) !== keyName(value) && (
        <button type="button" className="ghost small reset-key" onClick={() => onChange(original)} title="Voltar ao tom original">
          ↺ {keyName(original)}
        </button>
      )}
    </div>
  );
}

export function CapoSelect({ target, capo, onCapo }: { target: Key; capo: number; onCapo: (n: number) => void }) {
  return (
    <label className="capo-select">
      <span className="ctl-label">Capo</span>
      <select value={capo} onChange={(e) => onCapo(Number(e.target.value))}>
        {capoOptions(target).map((c) => (
          <option key={c.capo} value={c.capo}>
            {c.capo === 0 ? '—' : `${c.capo} · ${keyName(c.shapeKey)}${c.easy ? ' ★' : ''}`}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Opções de exibição: o que mostrar, notação, tamanho da letra, simplificar. */
export function DisplayOptions({
  settings,
  simplify,
  onSimplify,
  extra,
}: {
  settings: Settings;
  simplify: boolean;
  onSimplify: (b: boolean) => void;
  extra?: React.ReactNode;
}) {
  return (
    <div className="display-options">
      <div className="opt-row">
        <span className="opt-label">Mostrar</span>
        <div className="seg">
          {(
            [
              ['completo', 'Tudo'],
              ['acordes', 'Só acordes'],
              ['letra', 'Só letra'],
            ] as const
          ).map(([v, l]) => (
            <button key={v} type="button" className={settings.view === v ? 'on' : ''} aria-pressed={settings.view === v} onClick={() => actions.updateSettings({ view: v })}>
              {l}
            </button>
          ))}
        </div>
      </div>
      <div className="opt-row">
        <span className="opt-label">Acordes como</span>
        <div className="seg">
          {(
            [
              ['cifra', 'Cifra'],
              ['graus', 'Graus'],
              ['nashville', 'Números'],
            ] as const
          ).map(([v, l]) => (
            <button key={v} type="button" className={settings.notation === v ? 'on' : ''} aria-pressed={settings.notation === v} onClick={() => actions.updateSettings({ notation: v })}>
              {l}
            </button>
          ))}
        </div>
      </div>
      <div className="opt-row">
        <span className="opt-label">Tamanho</span>
        <div className="seg">
          <button type="button" onClick={() => actions.updateSettings({ fontSize: Math.max(11, settings.fontSize - 1) })} aria-label="Diminuir letra">
            A−
          </button>
          <button type="button" disabled className="seg-value">
            {settings.fontSize}
          </button>
          <button type="button" onClick={() => actions.updateSettings({ fontSize: Math.min(44, settings.fontSize + 1) })} aria-label="Aumentar letra">
            A+
          </button>
        </div>
      </div>
      <label className="opt-row check">
        <input type="checkbox" checked={simplify} onChange={(e) => onSimplify(e.target.checked)} />
        <span>
          Simplificar acordes <span className="muted small">(Am7(9) → Am)</span>
        </span>
      </label>
      {extra}
    </div>
  );
}

export function DisplayButton(props: Parameters<typeof DisplayOptions>[0]) {
  return (
    <Popover label="Aa" title="Exibição" className="display-btn">
      {() => <DisplayOptions {...props} />}
    </Popover>
  );
}
