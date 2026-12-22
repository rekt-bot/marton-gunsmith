import React from 'react';
import type { CardData, Rarity } from '../types';
import { rarityCssVar } from '../lib/icons';
import { MartonCard } from './Card';

export interface ComboboxOption {
  value: string;
  label: string;
  group?: string;
  prefix?: string;
  rarities?: Rarity[];
  icons?: { src?: string; alt: string; filter?: string }[];
  card?: CardData;
}

export function Combobox({
  value,
  options,
  labelledBy,
  disabled = false,
  className = '',
  onChange,
  onPress,
  children,
}: {
  value: string;
  options: ComboboxOption[];
  labelledBy?: string;
  disabled?: boolean;
  className?: string;
  onChange: (newValue: string) => void;
  onPress?: () => boolean | void;
  children?: React.ReactNode;
}) {
  const id = React.useId();
  const rootRef = React.useRef<HTMLDivElement>(null);
  const listRef = React.useRef<HTMLDivElement>(null);
  const previewRef = React.useRef<HTMLDivElement>(null);

  const [open, setOpen] = React.useState(false);
  const [activeIndex, setActiveIndex] = React.useState(-1);
  const [hoverPreview, setHoverPreview] = React.useState<{
    card: CardData;
    anchor: HTMLElement;
  } | null>(null);

  const hoverTimerRef = React.useRef<number | undefined>(undefined);
  const typeaheadRef = React.useRef({ buf: '', timer: undefined as number | undefined });

  const selectedOption = React.useMemo(
    () => options.find((o) => o.value === (value ?? '')),
    [options, value],
  );

  const groupedOptions = React.useMemo(() => {
    const groups: { group?: string; items: { option: ComboboxOption; i: number }[] }[] = [];
    options.forEach((option, i) => {
      const last = groups.at(-1);
      if (last && last.group === option.group) {
        last.items.push({ option, i });
      } else {
        groups.push({ group: option.group, items: [{ option, i }] });
      }
    });
    return groups;
  }, [options]);

  const clearPreview = React.useCallback(() => {
    window.clearTimeout(hoverTimerRef.current);
    setHoverPreview(null);
  }, []);

  React.useEffect(() => {
    if (!open) clearPreview();
  }, [open, clearPreview]);

  React.useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      if (open && rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  React.useEffect(() => {
    if (!open || activeIndex < 0) return;
    const el = document.getElementById(`${id}-opt-${activeIndex}`);
    el?.scrollIntoView({ block: 'nearest' });
  }, [open, activeIndex, id]);

  React.useEffect(() => {
    if (!hoverPreview || !previewRef.current) return;
    const tooltip = previewRef.current;
    const updatePos = () => {
      const { clientWidth, clientHeight } = document.documentElement;
      const box = (listRef.current ?? rootRef.current)?.getBoundingClientRect();
      if (!box) return;
      const { width, height } = tooltip.getBoundingClientRect();
      const left = box.right + 8 + width <= clientWidth ? box.right + 8 : box.left - 8 - width;
      const top = Math.min(hoverPreview.anchor.getBoundingClientRect().top, clientHeight - height - 8);
      tooltip.style.left = `${left}px`;
      tooltip.style.top = `${Math.max(8, top)}px`;
      tooltip.style.visibility = left < 0 ? 'hidden' : '';
    };
    updatePos();
    const ro = new ResizeObserver(updatePos);
    ro.observe(tooltip);
    return () => ro.disconnect();
  }, [hoverPreview]);

  const openList = () => {
    setOpen(true);
    const idx = selectedOption ? options.indexOf(selectedOption) : 0;
    setActiveIndex(Math.max(0, idx));
  };

  const toggleList = () => {
    if (open) {
      setOpen(false);
    } else if (onPress?.() !== false) {
      openList();
    }
  };

  const chooseOption = (opt: ComboboxOption) => {
    setOpen(false);
    if (opt.value !== (value ?? '')) {
      onChange(opt.value);
    }
  };

  const handleTypeahead = (ch: string) => {
    window.clearTimeout(typeaheadRef.current.timer);
    typeaheadRef.current.timer = window.setTimeout(() => {
      typeaheadRef.current.buf = '';
    }, 500);
    typeaheadRef.current.buf += ch.toLowerCase();
    const buf = typeaheadRef.current.buf;
    const allSame = [...buf].every((c) => c === buf[0]);
    const needle = allSame ? buf[0] : buf;
    const start = Math.max(0, activeIndex) + (allSame || buf.length === 1 ? 1 : 0);
    for (let offset = 0; offset < options.length; offset++) {
      const idx = (start + offset) % options.length;
      if (options[idx].label.toLowerCase().startsWith(needle)) {
        setActiveIndex(idx);
        return;
      }
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    clearPreview();
    if (
      e.key.length === 1 &&
      !e.ctrlKey &&
      !e.metaKey &&
      !e.altKey &&
      (e.key !== ' ' || typeaheadRef.current.buf !== '')
    ) {
      e.preventDefault();
      if (!open) openList();
      handleTypeahead(e.key);
      return;
    }

    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        openList();
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        toggleList();
      }
      return;
    }

    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setActiveIndex((prev) => Math.min(prev + 1, options.length - 1));
        break;
      case 'ArrowUp':
        e.preventDefault();
        setActiveIndex((prev) => Math.max(prev - 1, 0));
        break;
      case 'Home':
        e.preventDefault();
        setActiveIndex(0);
        break;
      case 'End':
        e.preventDefault();
        setActiveIndex(options.length - 1);
        break;
      case 'Enter':
      case ' ':
        e.preventDefault();
        if (options[activeIndex]) chooseOption(options[activeIndex]);
        break;
      case 'Escape':
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
        break;
      case 'Tab':
        setOpen(false);
        break;
    }
  };

  const handleOptionPointerEnter = (e: React.PointerEvent<HTMLDivElement>, opt: ComboboxOption) => {
    if (e.pointerType === 'touch') return;
    window.clearTimeout(hoverTimerRef.current);
    const anchor = e.currentTarget;
    const next = opt.card ? { card: opt.card, anchor } : null;
    if (hoverPreview || !next) {
      setHoverPreview(next);
    } else {
      hoverTimerRef.current = window.setTimeout(() => setHoverPreview(next), 300);
    }
  };

  const renderOptionContent = (opt: ComboboxOption | undefined, showPrefix: boolean) => (
    <>
      {showPrefix && opt?.prefix && (
        <span className="-mr-1 shrink-0 text-fg-subtle" aria-hidden="true">
          {opt.prefix}
        </span>
      )}
      <span className="truncate">{opt?.label ?? ''}</span>
      {opt?.icons?.map((ic, idx) =>
        ic.src ? (
          <img
            key={idx}
            width={40}
            height={40}
            src={ic.src}
            alt={ic.alt}
            title={ic.alt}
            className="w-4 shrink-0"
            style={ic.filter ? { filter: ic.filter } : undefined}
          />
        ) : null,
      )}
      {opt?.rarities && opt.rarities.length > 0 && (
        <span className="flex shrink-0 gap-0.5" aria-label={opt.rarities.join(', ')}>
          {opt.rarities.map((r, idx) => (
            <span
              key={`${r}-${idx}`}
              title={r}
              className="size-2 bg-(--rarity)"
              style={{ '--rarity': rarityCssVar(r) } as React.CSSProperties}
            />
          ))}
        </span>
      )}
    </>
  );

  return (
    <div ref={rootRef} className={[!children ? 'relative' : '', className].filter(Boolean).join(' ')}>
      <button
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-labelledby={labelledBy}
        aria-activedescendant={open && activeIndex >= 0 ? `${id}-opt-${activeIndex}` : undefined}
        disabled={disabled}
        onClick={toggleList}
        onKeyDown={handleKeyDown}
        className={
          children
            ? 'block w-full cursor-pointer [transition:filter_150ms_ease,scale_160ms_var(--ease-out)] enabled:hover:brightness-125 motion-safe:enabled:active:scale-97'
            : 'flex w-full cursor-pointer items-center gap-2 border border-divider bg-surface px-2 py-1.5 text-left disabled:text-fg-subtle'
        }
      >
        {children ? (
          children
        ) : (
          <>
            {renderOptionContent(selectedOption, false)}
            <svg
              viewBox="0 0 10 6"
              aria-hidden="true"
              className={['ml-auto w-2.5 shrink-0 fill-current', open ? 'rotate-180' : '']
                .filter(Boolean)
                .join(' ')}
            >
              <path d="M0 0h10L5 6z" />
            </svg>
          </>
        )}
      </button>

      {open && (
        <div
          ref={listRef}
          id={`${id}-list`}
          role="listbox"
          aria-labelledby={labelledBy}
          onPointerLeave={clearPreview}
          className={[
            'absolute inset-x-0 top-full z-20 max-h-72 overflow-y-auto border border-divider bg-surface',
            children ? 'mt-1' : 'border-t-0',
          ].join(' ')}
        >
          {groupedOptions.map((grp, gIdx) => {
            const renderItems = grp.items.map(({ option, i }) => (
              <div
                key={option.value || '__empty__'}
                id={`${id}-opt-${i}`}
                role="option"
                aria-selected={option === selectedOption}
                onPointerMove={() => setActiveIndex(i)}
                onPointerEnter={(e) => handleOptionPointerEnter(e, option)}
                onClick={() => chooseOption(option)}
                className={[
                  'flex cursor-pointer items-center gap-2 px-2 py-1.5',
                  option.group ? 'scroll-mt-8' : '',
                  i === activeIndex ? 'bg-divider' : '',
                  option === selectedOption ? 'text-fg-muted' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
              >
                {renderOptionContent(option, true)}
              </div>
            ));

            if (!grp.group) {
              return <React.Fragment key={`grp-${gIdx}`}>{renderItems}</React.Fragment>;
            }

            return (
              <div key={grp.group} role="group" aria-labelledby={`${id}-grp-${gIdx}`}>
                <div
                  id={`${id}-grp-${gIdx}`}
                  onPointerEnter={clearPreview}
                  className="sticky top-0 z-10 bg-surface px-2 pt-2 pb-1 text-sm text-fg-subtle"
                >
                  {grp.group}
                </div>
                {renderItems}
              </div>
            );
          })}
        </div>
      )}

      {hoverPreview && (
        <div
          ref={previewRef}
          aria-hidden="true"
          className="pointer-events-none fixed z-30 max-h-[calc(100dvh-1rem)] overflow-hidden shadow-2xl"
        >
          <MartonCard card={hoverPreview.card} className="w-90" />
        </div>
      )}
    </div>
  );
}
