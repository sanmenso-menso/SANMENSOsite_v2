import { isKnownPath, normalizePathname } from './utils/routes';

/** App.jsx の lazyWithReload と preloadPage が同じ import を共有する。 */
export const pageLoaders = {
    home: () => import('./components/MagicCube'),
    works: () => import('./pages/WorksPage'),
    contents: () => import('./pages/ContentsPage'),
    blog: () => import('./pages/BlogPage'),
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

/** App.jsx の到着を待たずに取得を始める。失敗は lazyWithReload 側の import が扱う。 */
export const preloadPage = (pathname) => {
    pageLoaders[getPageKey(pathname)]?.().catch(() => {});
};
