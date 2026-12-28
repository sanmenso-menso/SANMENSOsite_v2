import BLOG_TITLES from 'virtual:blog-titles';

export const CONTENT_TITLES = {
    'pop-vector-player': 'デモトラック＠ドリンクバー',
    'kinetic-visualizer': 'デモトラック＠ポップスコーンマシーン',
};

export const PORTFOLIO_PAGES = {
    '/portfolio': 'About',
    '/portfolio/works': 'Works',
    '/portfolio/contact': 'Contact',
};

export const PAGE_TITLES = {
    '/': 'ホーム',
    '/works': '作品',
    '/portfolio': 'ポートフォリオ',
    '/portfolio/about': '三面相について',
    '/portfolio/works': '制作・参加実績',
    '/portfolio/contact': 'ポートフォリオのお問い合わせ',
    '/contents': 'インタラクティブコンテンツ',
    '/blog': 'ブログ',
    '/links': 'リンク',
    '/contact': 'お問い合わせ',
    '/secret': 'SECRET',
};

export const normalizePathname = (pathname) => {
    if (pathname === '/') return '/';
    return pathname.replace(/\/+$/, '') || '/';
};

export const resolvePortfolioPath = (pathname) => {
    const path = normalizePathname(pathname);
    return path === '/portfolio/about' ? '/portfolio' : path;
};

const getBlogTitle = (pathname) => {
    const slug = pathname.match(/^\/blog\/([^/]+)$/)?.[1];
    return Object.hasOwn(BLOG_TITLES, slug) ? BLOG_TITLES[slug] : undefined;
};

export const isKnownPath = (pathname) => {
    if (PAGE_TITLES[pathname] || getBlogTitle(pathname)) return true;
    const contentMatch = pathname.match(/^\/contents\/([^/]+)$/);
    return Boolean(contentMatch && CONTENT_TITLES[contentMatch[1]]);
};

export const getPageTitle = (pathname, isNotFound = !isKnownPath(pathname)) => {
    if (isNotFound) return 'ページが見つかりません';
    const contentMatch = pathname.match(/^\/contents\/([^/]+)$/);
    return contentMatch ? CONTENT_TITLES[contentMatch[1]] : getBlogTitle(pathname) ?? PAGE_TITLES[pathname];
};
