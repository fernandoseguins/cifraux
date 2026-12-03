import { type SheetLine, sectionsOf } from '../music/sheet';

/** Botões para pular direto para Intro, Refrão, Ponte… */
export function SectionNav({ lines, scope }: { lines: SheetLine[]; scope?: string }) {
  const sections = sectionsOf(lines);
  if (sections.length < 2) return null;
  const jump = (line: number) => {
    const root = scope ? document.querySelector(scope) : document;
    const el = root?.querySelector(`[data-line="${line}"]`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  return (
    <nav className="section-nav" aria-label="Partes da música">
      {sections.map((s) => (
        <button key={s.line} type="button" className="chip" onClick={() => jump(s.line)}>
          {s.label}
        </button>
      ))}
    </nav>
  );
}
