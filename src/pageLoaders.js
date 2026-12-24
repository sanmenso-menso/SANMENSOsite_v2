import { isKnownPath, normalizePathname } from './utils/routes';

/** App.jsx の lazy と preloadPage が同じ import を共有する。 */
export const pageLoaders = {
    home: () => import('./components/MagicCube'),
    works: () => import('./pages/WorksPage'),
    contents: () => import('./pages/ContentsPage'),
    links: () => import('./pages/LinksPage'),
    contact: () => import('./pages/ContactPage'),
    secret: () => import('./pages/SecretPage'),
    notFound: () => import('./pages/NotfoundPage'),
};

export const getPageKey = (pathname) => {
    const path = normalizePathname(pathname);
    if (!isKnownPath(path)) return 'notFound';
    return path.split('/')[1] || 'home';
};

/** App.jsx の到着を待たずに取得を始める。失敗は lazy 側の import が報告する。 */
export const preloadPage = (pathname) => {
    pageLoaders[getPageKey(pathname)]?.().catch(() => {});
};
