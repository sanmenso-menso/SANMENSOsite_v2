import React, { Suspense, useEffect } from 'react';
import { BrowserRouter, useLocation } from 'react-router-dom';
import { Helmet, HelmetProvider } from 'react-helmet-async';
import { SITE_META } from './config/site';
import AppErrorBoundary from './components/AppErrorBoundary';
import LoadingFallback from './components/LoadingFallback';
import { preloadPage } from './pageLoaders';
import { lazyWithReload } from './utils/lazyWithReload';
import { reportClientError } from './utils/reportClientError';
import { PORTFOLIO_PAGES, resolvePortfolioPath } from './utils/routes';

// 従来サイトと独立ポートフォリオは、互いのコードを読み込まない。
const App = lazyWithReload(() => {
    preloadPage(window.location.pathname);
    return import('./App');
});
const PortfolioPage = lazyWithReload(() => import('./pages/PortfolioPage'));

const GlobalErrorReporter = () => {
    useEffect(() => {
        const handleError = (event) => {
            reportClientError(event.error || new Error(event.message || 'Unknown window error'), {
                source: 'window.error',
            });
        };
        const handleRejection = (event) => {
            const error = event.reason instanceof Error
                ? event.reason
                : new Error(String(event.reason || 'Unhandled promise rejection'));
            reportClientError(error, { source: 'unhandledrejection' });
        };

        window.addEventListener('error', handleError);
        window.addEventListener('unhandledrejection', handleRejection);
        return () => {
            window.removeEventListener('error', handleError);
            window.removeEventListener('unhandledrejection', handleRejection);
        };
    }, []);

    return null;
};

function RoutedApp() {
    const { pathname } = useLocation();
    return (
        <Suspense fallback={<LoadingFallback />}>
            {PORTFOLIO_PAGES[resolvePortfolioPath(pathname)] ? <PortfolioPage /> : <App />}
        </Suspense>
    );
}

function AppShell() {
    return (
        <HelmetProvider>
            <AppErrorBoundary>
                <BrowserRouter>
                    <Helmet>
                        <meta name="description" content={SITE_META.description} />
                        <link rel="icon" href={SITE_META.favicon} />
                        <meta property="og:url" content={SITE_META.url} />
                        <meta property="og:type" content={SITE_META.type} />
                        <meta property="og:description" content={SITE_META.description} />
                        <meta property="og:image" content={SITE_META.image} />
                        <meta name="twitter:card" content="summary_large_image" />
                        <meta name="twitter:site" content={SITE_META.twitterUsername} />
                        <meta name="twitter:description" content={SITE_META.description} />
                    </Helmet>
                    <GlobalErrorReporter />
                    <RoutedApp />
                </BrowserRouter>
            </AppErrorBoundary>
        </HelmetProvider>
    );
}

export default AppShell;
