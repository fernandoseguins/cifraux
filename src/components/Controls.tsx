import { type Key, ALL_KEYS, keyName, transposeKey } from '../music/theory';
import { capoOptions } from '../music/analysis';
import { actions, type Settings } from '../state/store';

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

interface ControlsProps {
  originalKey: Key;
  targetKey: Key;
  onTargetKey: (k: Key) => void;
  capo: number;
  onCapo: (n: number) => void;
  simplify: boolean;
  onSimplify: (b: boolean) => void;
  settings: Settings;
  compact?: boolean;
}

export function Controls({ originalKey, targetKey, onTargetKey, capo, onCapo, simplify, onSimplify, settings, compact }: ControlsProps) {
  const capos = capoOptions(targetKey);
  const shape = transposeKey(targetKey, -capo);
  const diff = ((targetKey.tonic - originalKey.tonic + 18) % 12) - 6;
  return (
    <div className={'controls' + (compact ? ' compact' : '')}>
      <div className="ctl-group" aria-label="Transpor">
        <button type="button" onClick={() => onTargetKey(transposeKey(targetKey, -1))} aria-label="Meio tom abaixo">
          −½
        </button>
        <KeySelect className="key-select" value={keyName(targetKey)} minor={originalKey.minor} onChange={(v) => onTargetKey({ ...targetKey, tonic: ALL_KEYS.find((k) => keyName(k) === v)!.tonic })} />
        <button type="button" onClick={() => onTargetKey(transposeKey(targetKey, 1))} aria-label="Meio tom acima">
          +½
        </button>
        {diff !== 0 && (
          <button type="button" className="ghost small" onClick={() => onTargetKey(originalKey)} title="Voltar ao tom original">
            orig. {keyName(originalKey)}
          </button>
        )}
      </div>

      <label className="ctl-group">
        <span className="ctl-label">Capo</span>
        <select value={capo} onChange={(e) => onCapo(Number(e.target.value))}>
          {capos.map((c) => (
            <option key={c.capo} value={c.capo}>
              {c.capo === 0 ? 'sem' : `${c.capo}ª casa`} — forma {keyName(c.shapeKey)}
              {c.easy && c.capo > 0 ? ' ★' : ''}
            </option>
          ))}
        </select>
      </label>

      <div className="ctl-group">
        <button type="button" onClick={() => actions.updateSettings({ fontSize: Math.max(11, settings.fontSize - 1) })} aria-label="Diminuir fonte">
          A−
        </button>
        <button type="button" onClick={() => actions.updateSettings({ fontSize: Math.min(40, settings.fontSize + 1) })} aria-label="Aumentar fonte">
          A+
        </button>
      </div>

      <div className="ctl-group seg" role="radiogroup" aria-label="Notação">
        {(['cifra', 'graus', 'nashville'] as const).map((n) => (
          <button key={n} type="button" role="radio" aria-checked={settings.notation === n} className={settings.notation === n ? 'on' : ''} onClick={() => actions.updateSettings({ notation: n })}>
            {n === 'cifra' ? 'Cifra' : n === 'graus' ? 'Graus' : 'Nº'}
          </button>
        ))}
      </div>

      <label className="ctl-check">
        <input type="checkbox" checked={simplify} onChange={(e) => onSimplify(e.target.checked)} /> Simplificar
      </label>

      {capo > 0 && (
        <div className="capo-note">
          Capo na {capo}ª casa: toque as formas de <strong>{keyName(shape)}</strong>, soa em <strong>{keyName(targetKey)}</strong>.
        </div>
      )}
    </div>
  );
}
