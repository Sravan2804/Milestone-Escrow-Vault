import { useEffect, useId, useRef, useState } from 'react';
import { Info } from 'lucide-react';

export function TooltipInfo({
  title,
  text,
}: {
  title?: string;
  text: string;
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLSpanElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onClickOutside);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onClickOutside);
    };
  }, [open]);

  return (
    <span ref={containerRef} className="relative inline-flex items-center">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-label={title ? `Learn more about ${title}` : 'More info'}
        className="inline-flex h-4 w-4 items-center justify-center rounded-full transition-colors hover:bg-[var(--bg-subtle)]"
        style={{ color: 'var(--text-muted)' }}
      >
        <Info className="h-3.5 w-3.5" />
      </button>
      {open ? (
        <span
          id={id}
          role="tooltip"
          className="absolute bottom-full left-1/2 z-40 mb-2 w-64 -translate-x-1/2 rounded-lg border p-3 text-xs leading-relaxed"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-strong)',
            color: 'var(--text-secondary)',
            boxShadow: 'var(--shadow-md)',
          }}
        >
          {title ? (
            <strong
              className="mb-1 block font-semibold"
              style={{ color: 'var(--text-primary)' }}
            >
              {title}
            </strong>
          ) : null}
          {text}
        </span>
      ) : null}
    </span>
  );
}
