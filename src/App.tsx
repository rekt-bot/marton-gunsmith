import React from 'react';
import type { PvpShieldsReference } from './types';
import { loadIconsManifest, resolveIcon } from './lib/icons';
import { WelcomeDialog } from './components/WelcomeDialog';
import { WeaponsPage } from './pages/WeaponsPage';
import { ItemsPage } from './pages/ItemsPage';
import { ChangelogPage } from './pages/ChangelogPage';
import { CardsGalleryPage } from './pages/CardsGalleryPage';

const LAST_VISITED_KEY = 'last-visited';

export function App() {
  const [ready, setReady] = React.useState(false);
  const [shieldsRef, setShieldsRef] = React.useState<PvpShieldsReference | null>(null);
  const [locationState, setLocationState] = React.useState(() => ({
    pathname: window.location.pathname === '/' ? '/weapons' : window.location.pathname,
    search: window.location.search,
  }));

  const navMenuRef = React.useRef<HTMLUListElement>(null);

  React.useEffect(() => {
    if (window.location.pathname === '/') {
      window.history.replaceState(null, '', `/weapons${window.location.search}`);
    }
    Promise.all([
      loadIconsManifest(),
      fetch('/api/pvp-shields.json').then((r) => r.json()),
    ]).then(([, shields]) => {
      setShieldsRef(shields);
      setReady(true);
    });
  }, []);

  React.useEffect(() => {
    const onPopState = () => {
      setLocationState({
        pathname: window.location.pathname === '/' ? '/weapons' : window.location.pathname,
        search: window.location.search,
      });
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Remember last query string per main section in sessionStorage (same UX as rhea.sarl)
  React.useEffect(() => {
    try {
      const stored = JSON.parse(sessionStorage.getItem(LAST_VISITED_KEY) ?? '{}');
      if (['/weapons', '/items', '/changelog'].includes(locationState.pathname)) {
        if (locationState.search.startsWith('?')) {
          stored[locationState.pathname] = locationState.search;
        } else {
          delete stored[locationState.pathname];
        }
        sessionStorage.setItem(LAST_VISITED_KEY, JSON.stringify(stored));
      }
    } catch {
      // ignore
    }
  }, [locationState]);

  // Close mobile nav popover when resizing >= 40rem
  React.useEffect(() => {
    const mq = window.matchMedia('(width >= 40rem)');
    const onChange = () => {
      if (navMenuRef.current?.matches(':popover-open')) {
        navMenuRef.current.hidePopover();
      }
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const navigate = React.useCallback((url: string, replace = false) => {
    if (replace) {
      window.history.replaceState(null, '', url);
    } else {
      window.history.pushState(null, '', url);
    }
    const parsed = new URL(url, window.location.origin);
    setLocationState({
      pathname: parsed.pathname === '/' ? '/weapons' : parsed.pathname,
      search: parsed.search,
    });
  }, []);

  const updateSearch = React.useCallback(
    (nextParams: URLSearchParams, replace = true) => {
      const qs = nextParams.toString();
      const target = `${locationState.pathname}${qs ? `?${qs}` : ''}`;
      navigate(target, replace);
    },
    [locationState.pathname, navigate],
  );

  const searchParams = React.useMemo(
    () => new URLSearchParams(locationState.search),
    [locationState.search],
  );

  if (!ready || !shieldsRef) {
    return (
      <main className="mx-auto flex max-w-6xl flex-col gap-6 p-4 text-fg">
        <p className="py-12 text-lg text-fg-subtle">Initializing Rhea database...</p>
      </main>
    );
  }

  if (locationState.pathname === '/cards') {
    return <CardsGalleryPage />;
  }

  const navItems = [
    { label: 'Weapons', path: '/weapons' },
    { label: 'Items', path: '/items' },
    { label: 'Changelog', path: '/changelog' },
  ];

  const getSavedHref = (path: string) => {
    try {
      const stored = JSON.parse(sessionStorage.getItem(LAST_VISITED_KEY) ?? '{}');
      return `${path}${stored[path] ?? ''}`;
    } catch {
      return path;
    }
  };

  return (
    <main className="mx-auto flex max-w-6xl flex-col gap-6 p-4 text-fg">
      <nav className="rhea-nav flex items-center gap-6 border-b border-divider" aria-label="Sections">
        <a
          href="/weapons"
          onClick={(e) => {
            e.preventDefault();
            navigate(getSavedHref('/weapons'));
          }}
          className="no-underline"
        >
          <img
            src="/_app/immutable/assets/logo.D1wJ4VnK.svg"
            alt="Rhea Home"
            width={733}
            height={309}
            className="my-4 mr-2 w-24"
          />
        </a>
        <button
          type="button"
          popoverTarget="nav-menu"
          aria-label="Menu"
          className="-mr-2.5 ml-auto cursor-pointer self-end p-2.5 transition-[filter] active:duration-0 sm:hidden"
        >
          <img width={40} height={40} alt="" src={resolveIcon('menuin')} className="icon-closed w-6" />
          <img width={40} height={40} alt="" src={resolveIcon('menuout')} className="icon-open w-6" />
        </button>
        <ul ref={navMenuRef} id="nav-menu" popover="auto" className="rhea-menu">
          {navItems.map((item) => {
            const isCurrent = locationState.pathname === item.path;
            const href = getSavedHref(item.path);
            return (
              <li key={item.path} className="flex">
                <a
                  href={href}
                  aria-current={isCurrent ? 'page' : undefined}
                  onClick={(e) => {
                    e.preventDefault();
                    if (navMenuRef.current?.matches(':popover-open')) {
                      navMenuRef.current.hidePopover();
                    }
                    navigate(href);
                  }}
                  className={[
                    'flex-1 border-l-2 py-3 pl-4 text-lg no-underline transition-colors',
                    'sm:-mb-px sm:border-b-2 sm:border-l-0 sm:pt-0 sm:pb-2 sm:pl-0',
                    isCurrent
                      ? 'border-fg text-fg'
                      : 'border-transparent text-fg-subtle hover:text-fg-muted',
                  ].join(' ')}
                >
                  {item.label}
                </a>
              </li>
            );
          })}
        </ul>
      </nav>

      {locationState.pathname === '/items' ? (
        <ItemsPage
          searchParams={searchParams}
          onUpdateSearch={updateSearch}
          onNavigate={(url) => navigate(url)}
        />
      ) : locationState.pathname === '/changelog' ? (
        <ChangelogPage />
      ) : (
        <WeaponsPage
          searchParams={searchParams}
          onUpdateSearch={updateSearch}
          shieldsRef={shieldsRef}
        />
      )}

      <WelcomeDialog />

      <footer className="mt-12 flex flex-col gap-8 border-t border-divider pt-12 sm:mt-24 sm:flex-row sm:justify-between">
        <div className="text-fg-subtle">
          <p>
            inspired by <a href="https://rhea.sarl">rhea.sarl</a> (<a href="https://github.com/dvrp0">dvrp0_</a>) ·
            local curated edition w/ PvP TTK
          </p>
          <p>
            not affiliated with <a href="https://www.bungie.net/7">Bungie</a> and{' '}
            <a href="https://marathonthegame.com/">Marathon</a>
          </p>
          <p>all related assets and content © Bungie, Inc.</p>
        </div>
        <img
          src="/_app/immutable/assets/footer.DG-GvcfW.webp"
          srcSet="/_app/immutable/assets/footer-480.RLdokh55.webp 480w, /_app/immutable/assets/footer.DG-GvcfW.webp 824w"
          sizes="(min-width: 640px) 384px, calc(100vw - 2rem)"
          alt=""
          width={824}
          height={380}
          loading="lazy"
          decoding="async"
          className="w-full sm:w-auto sm:max-w-96"
        />
      </footer>
    </main>
  );
}
