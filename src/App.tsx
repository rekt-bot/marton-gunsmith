import React from 'react';
import type { CardData, PvpShieldsReference, WeaponIndexEntry } from './types';
import { loadIconsManifest, resolveIcon, withBase } from './lib/icons';
import { Combobox, type ComboboxOption } from './components/Combobox';
import { WelcomeDialog } from './components/WelcomeDialog';
import { WeaponsPage } from './pages/WeaponsPage';
import { ItemsPage } from './pages/ItemsPage';
import { ChangelogPage } from './pages/ChangelogPage';
import { CardsGalleryPage } from './pages/CardsGalleryPage';

const LAST_VISITED_KEY = 'last-visited';

function stripBasePath(fullPathname: string): string {
  const base = import.meta.env.BASE_URL || '/';
  const baseNoTrailing = base.endsWith('/') && base.length > 1 ? base.slice(0, -1) : base;
  let rel = fullPathname;
  if (baseNoTrailing !== '/' && rel.startsWith(baseNoTrailing)) {
    rel = rel.slice(baseNoTrailing.length) || '/';
  }
  if (rel.length > 1 && rel.endsWith('/')) {
    rel = rel.slice(0, -1);
  }
  return rel === '/' || rel === '' ? '/weapons' : rel;
}

function toBrowserUrl(appPathAndSearch: string): string {
  const clean = appPathAndSearch.startsWith('/') ? appPathAndSearch : `/${appPathAndSearch}`;
  return withBase(clean) ?? clean;
}

export function App() {
  const [ready, setReady] = React.useState(false);
  const [shieldsRef, setShieldsRef] = React.useState<PvpShieldsReference | null>(null);
  const [weaponsList, setWeaponsList] = React.useState<WeaponIndexEntry[]>([]);
  const [cardsPayload, setCardsPayload] = React.useState<{
    weapons: Record<string, CardData>;
    chips: Record<string, CardData>;
  } | null>(null);
  const [locationState, setLocationState] = React.useState(() => ({
    pathname: stripBasePath(window.location.pathname),
    search: window.location.search,
  }));

  const navMenuRef = React.useRef<HTMLUListElement>(null);

  React.useEffect(() => {
    const curAppPath = stripBasePath(window.location.pathname);
    const expectedBrowserPath = toBrowserUrl(curAppPath);
    if (window.location.pathname === '/' || window.location.pathname === (import.meta.env.BASE_URL || '/')) {
      window.history.replaceState(null, '', `${expectedBrowserPath}${window.location.search}`);
    }
    Promise.all([
      loadIconsManifest(),
      fetch(withBase('/api/pvp-shields.json')!).then((r) => r.json()),
      fetch(withBase('/api/weapons/index.json')!).then((r) => r.json()),
      fetch(withBase('/api/weapons/cards.json')!).then((r) => r.json()),
    ]).then(([, shields, idx, cards]) => {
      setShieldsRef(shields);
      setWeaponsList(idx);
      setCardsPayload(cards);
      setReady(true);
    });
  }, []);

  React.useEffect(() => {
    const onPopState = () => {
      setLocationState({
        pathname: stripBasePath(window.location.pathname),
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

  const navigate = React.useCallback((appUrl: string, replace = false) => {
    const parsed = new URL(appUrl, window.location.origin);
    const appPath = stripBasePath(parsed.pathname);
    const browserUrl = `${toBrowserUrl(appPath)}${parsed.search}`;
    if (replace) {
      window.history.replaceState(null, '', browserUrl);
    } else {
      window.history.pushState(null, '', browserUrl);
    }
    setLocationState({
      pathname: appPath,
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

  const weaponOptions: ComboboxOption[] = React.useMemo(
    () =>
      weaponsList.map((w) => ({
        value: w.slug,
        label: w.name,
        group: w.group,
        prefix: w.variant ? '└' : undefined,
        rarities: [w.rarity],
        icons: w.ammo
          ? [
              {
                src: resolveIcon(`ammo_${w.ammo}`),
                alt: `${w.ammo} ammo`,
                filter: 'invert(1) brightness(0.5)',
              },
            ]
          : [],
        card: cardsPayload?.weapons?.[w.hash],
      })),
    [weaponsList, cardsPayload],
  );

  const handleWeaponChange = React.useCallback(
    (newSlug: string) => {
      const next = new URLSearchParams();
      if (newSlug !== 'overrun-ar') next.set('id', newSlug);
      updateSearch(next, false);
    },
    [updateSearch],
  );

  const isWeaponsRoute =
    locationState.pathname !== '/items' &&
    locationState.pathname !== '/changelog' &&
    locationState.pathname !== '/cards';
  const requestedWeaponSlug = searchParams.get('id') ?? 'overrun-ar';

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

  const getSavedAppRoute = (path: string) => {
    try {
      const stored = JSON.parse(sessionStorage.getItem(LAST_VISITED_KEY) ?? '{}');
      return `${path}${stored[path] ?? ''}`;
    } catch {
      return path;
    }
  };

  return (
    <main className="mx-auto flex max-w-6xl flex-col gap-6 p-4 text-fg">
      <nav className="rhea-nav flex flex-wrap items-center gap-x-6 border-b border-divider sm:flex-nowrap" aria-label="Sections">
        <a
          href={toBrowserUrl(getSavedAppRoute('/weapons'))}
          onClick={(e) => {
            e.preventDefault();
            navigate(getSavedAppRoute('/weapons'));
          }}
          className="no-underline"
        >
          <img
            src={withBase('/_app/immutable/assets/logo.D1wJ4VnK.svg')}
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
            const appRoute = getSavedAppRoute(item.path);
            const browserHref = toBrowserUrl(appRoute);
            return (
              <li key={item.path} className="flex">
                <a
                  href={browserHref}
                  aria-current={isCurrent ? 'page' : undefined}
                  onClick={(e) => {
                    e.preventDefault();
                    if (navMenuRef.current?.matches(':popover-open')) {
                      navMenuRef.current.hidePopover();
                    }
                    navigate(appRoute);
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
        {isWeaponsRoute && weaponOptions.length > 0 && (
          <div className="order-last w-full pb-3 sm:order-none sm:ml-auto sm:w-64 sm:pb-0 md:w-80 lg:w-90">
            <span id="weapon-label" className="sr-only">
              Weapon
            </span>
            <Combobox
              labelledBy="weapon-label"
              value={requestedWeaponSlug}
              options={weaponOptions}
              onChange={handleWeaponChange}
            />
          </div>
        )}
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
          cardsPayload={cardsPayload}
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
          src={withBase('/_app/immutable/assets/footer.DG-GvcfW.webp')}
          srcSet={`${withBase('/_app/immutable/assets/footer-480.RLdokh55.webp')} 480w, ${withBase('/_app/immutable/assets/footer.DG-GvcfW.webp')} 824w`}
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
