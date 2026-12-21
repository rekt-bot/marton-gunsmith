import React from 'react';
import { withBase } from '../lib/icons';

const INTRO_STORAGE_KEY = 'intro-seen';

export function WelcomeDialog() {
  const dialogRef = React.useRef<HTMLDialogElement>(null);
  const [shouldRender, setShouldRender] = React.useState(false);

  React.useEffect(() => {
    try {
      if (localStorage.getItem(INTRO_STORAGE_KEY) === null) {
        setShouldRender(true);
      }
    } catch {
      // ignore storage restrictions
    }
  }, []);

  React.useEffect(() => {
    const dialog = dialogRef.current;
    if (!shouldRender || !dialog) return;
    if (!dialog.open) {
      dialog.showModal();
    }

    // Modern Web Guidance mandatory fallback when closedBy is unsupported
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      const outside = (e: PointerEvent) => {
        const r = dialog.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      let pressedOutside = false;
      const onDown = (e: PointerEvent) => {
        pressedOutside = outside(e);
      };
      const onUp = (e: PointerEvent) => {
        if (pressedOutside && outside(e)) dialog.close();
      };
      dialog.addEventListener('pointerdown', onDown);
      dialog.addEventListener('pointerup', onUp);
      return () => {
        dialog.removeEventListener('pointerdown', onDown);
        dialog.removeEventListener('pointerup', onUp);
      };
    }
  }, [shouldRender]);

  const handleClose = () => {
    try {
      localStorage.setItem(INTRO_STORAGE_KEY, '1');
    } catch {
      // ignore
    }
    if (dialogRef.current) {
      dialogRef.current.returnValue = '';
    }
  };

  if (!shouldRender) return null;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="intro-title"
      {...({ closedby: 'any' } as React.DialogHTMLAttributes<HTMLDialogElement>)}
      onClose={handleClose}
      className={[
        '[--lime:#c1ff03] @container m-auto max-h-[calc(100dvh-2rem)] w-[min(28rem,100%-2rem,(100dvh-2rem)*836/1370)] max-w-none',
        'lg:w-[min(56rem,100%-2rem,(100dvh-2rem)*1370/836)]',
        'overflow-auto border-0 bg-transparent p-0 text-fg focus:outline-none',
        'backdrop:bg-surface-dark/85',
      ].join(' ')}
    >
      <div className="relative aspect-836/1370 overflow-clip lg:aspect-auto">
        <img
          src={withBase('/_app/immutable/assets/intro.CIKENPr9.webp')}
          width={1370}
          height={836}
          alt=""
          draggable={false}
          className="absolute top-1/2 left-1/2 block w-[calc(100%*1370/836)] max-w-none -translate-1/2 -rotate-90 select-none lg:static lg:w-full lg:translate-none lg:rotate-none"
        />
        <div
          className={[
            'absolute top-[calc(573/1370*100%)] left-[calc(132/836*100%)] h-[calc(760/1370*100%)] w-[calc(571/836*100%)]',
            'flex flex-col gap-[2.5cqi] overflow-hidden p-[5cqi] pt-[4cqi] pb-[14cqi] text-bg',
            'lg:top-[calc(132/836*100%)] lg:left-[calc(37/1370*100%)] lg:h-[calc(571/836*100%)] lg:w-[calc(760/1370*100%)]',
            'lg:gap-[2.5cqi] lg:p-[4cqi]',
          ].join(' ')}
        >
          <h1 id="intro-title" className="font-serif text-[8.5cqi] leading-none font-normal uppercase lg:text-6xl">
            Welcome to Rhea
          </h1>
          <p className="text-[3.4cqi]/[1.45] lg:text-base">
            <mark className="bg-bg px-[0.3em] text-(--lime) box-decoration-clone">Rhea</mark> is a Marathon
            database crafted to look and feel like the game — enhanced locally with live{' '}
            <mark className="bg-bg px-[0.3em] text-(--lime) box-decoration-clone">PvP TTK</mark> shield
            analytics.
          </p>
          <p className="text-[3.4cqi]/[1.45] text-bg/70 lg:text-base">
            Some data may be{' '}
            <mark className="bg-bg px-[0.3em] text-(--lime) box-decoration-clone">
              incomplete or inaccurate
            </mark>{' '}
            while the game evolves. Good hunting,{' '}
            <mark className="bg-bg px-[0.3em] text-(--lime) box-decoration-clone">Runner</mark>!
          </p>
        </div>
        <form
          method="dialog"
          className={[
            'absolute bottom-[calc(37/1370*100%+3cqi)] left-[calc(132/836*100%+5cqi)]',
            'lg:top-[calc(703/836*100%)] lg:bottom-auto lg:left-[calc(190/1370*100%)] lg:flex lg:h-[calc(133/836*100%)] lg:items-center lg:pt-[26px]',
          ].join(' ')}
        >
          <button
            type="submit"
            autoFocus
            className="cursor-pointer bg-fg px-[2em] py-[0.75em] font-display text-[4cqi] leading-none tracking-[0.04em] text-bg uppercase transition-colors hover:bg-(--lime) focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-(--lime) lg:text-[1.6cqi]"
          >
            Close
          </button>
        </form>
      </div>
    </dialog>
  );
}
