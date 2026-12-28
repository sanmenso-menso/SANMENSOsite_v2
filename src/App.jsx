import React, { Suspense, lazy, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Route, Routes, useLocation, useNavigate, useNavigationType, useParams } from 'react-router-dom';
import { AnimatePresence, MotionConfig, motion, useMotionValue, useReducedMotion } from 'framer-motion';
import { Helmet } from 'react-helmet-async';
import { FONTS, SITE_META, THEME } from './config/site';
import { NUMUNUMU_TEXT, NumunumuContext } from './NumunumuContext';
import { RouteDepthContext, useIsMoving } from './RouteDepthContext';
import BoxStage from './components/BoxStage';
import Header from './components/Header';
import HomeArtistBackdrop from './components/HomeArtistBackdrop';
import HomeUpdateNotice from './components/HomeUpdateNotice';
import LoadingFallback from './components/LoadingFallback';
import NavigationDock from './components/NavigationDock';
import RouteSheet from './components/RouteSheet';
import { pageLoaders } from './pageLoaders';
import { lazyWithReload } from './utils/lazyWithReload';
import { activatesNumunumuMode, advanceNumunumuInput } from './utils/numunumu';
import {
    ROUTE_TRANSITION_LOCK_MS,
    canStartRouteTransition,
    isHomeEntryReady,
} from './utils/routeTransition';
import { getMoveSeconds } from './utils/boxMoves';
import { DEFAULT_DEPTH_SETTINGS, getRouteMove, hasCubeFlight } from './utils/routeDepth';
import { DEFAULT_SPACE_SETTINGS } from './utils/spaceView';
import { CONTENT_TITLES, getPageTitle, isKnownPath, normalizePathname } from './utils/routes';

const MagicCube = lazyWithReload(pageLoaders.home);
const WorksPage = lazyWithReload(pageLoaders.works);
const LinksPage = lazyWithReload(pageLoaders.links);
const ContactPage = lazyWithReload(pageLoaders.contact);
const ContentsPage = lazyWithReload(pageLoaders.contents);
const BlogPage = lazyWithReload(pageLoaders.blog);
const SecretPage = lazyWithReload(pageLoaders.secret);
const NotFoundPage = lazyWithReload(pageLoaders.notFound);
const DepthTuner = import.meta.env.DEV ? lazy(() => import('./components/DepthTuner')) : null;

const PageWrapper = ({ children }) => (
    <main className="w-full min-h-screen pt-20 pb-28 sm:pt-24 sm:pb-32">{children}</main>
);

const getSheetBackground = (pathname) => {
    if (pathname === '/secret') return undefined;
    return pathname === '/' || pathname === '/works' ? THEME.white : THEME.bgBase;
};

const RouteMetadata = ({ pathname, isNotFound, isNumunumuMode }) => {
    const pageTitle = getPageTitle(pathname, isNotFound);
    const fullTitle = isNumunumuMode
        ? NUMUNUMU_TEXT
        : pageTitle
          ? `${pageTitle} | ${SITE_META.title}`
          : SITE_META.title;

    return (
        <Helmet>
            <title>{fullTitle}</title>
            <meta property="og:title" content={fullTitle} />
            <meta name="twitter:title" content={fullTitle} />
            <meta name="robots" content={isNotFound ? 'noindex' : 'index, follow'} />
            {!isNotFound && <link rel="canonical" href={`https://sanmenso.com${normalizePathname(pathname)}`} />}
        </Helmet>
    );
};

const ContentRoute = () => {
    const { id } = useParams();

    if (!CONTENT_TITLES[id]) {
        return <NotFoundPage />;
    }

    return (
        <PageWrapper>
            <ContentsPage />
        </PageWrapper>
    );
};

const BlogPostRoute = ({ onNavigate }) => {
    const { slug } = useParams();

    if (!isKnownPath(`/blog/${slug}`)) return <NotFoundPage />;
    return <PageWrapper><BlogPage onNavigate={onNavigate} /></PageWrapper>;
};

function AppContent() {
    const location = useLocation();
    const navigate = useNavigate();
    const navigationType = useNavigationType();
    const shouldReduceMotion = useReducedMotion();
    const pathname = normalizePathname(location.pathname);
    const isNotFound = !isKnownPath(pathname);
    const firstSegment = pathname.split('/').filter(Boolean)[0];
    const activePage = pathname === '/' ? 'home' : firstSegment;

    const [worksFilter, setWorksFilter] = useState('all');
    const [isOpening, setIsOpening] = useState(true);
    const [completedHomeEntryKey, setCompletedHomeEntryKey] = useState(null);
    const [isRouteTransitioning, setIsRouteTransitioning] = useState(false);
    const [isNumunumuMode, setIsNumunumuMode] = useState(false);
    const [, setInput] = useState('');
    const [depthSettings, setDepthSettings] = useState({ ...DEFAULT_DEPTH_SETTINGS, space: DEFAULT_SPACE_SETTINGS });
    const routeTransitionLockRef = useRef(false);
    const routeTransitionTimerRef = useRef(null);
    const isCurrentHomeReady = isHomeEntryReady({
        pathname,
        currentEntryKey: location.key,
        completedEntryKey: completedHomeEntryKey,
    });

    const finishRouteTransition = useCallback(() => {
        window.clearTimeout(routeTransitionTimerRef.current);
        routeTransitionTimerRef.current = null;
        routeTransitionLockRef.current = false;
        setIsRouteTransitioning(false);
    }, []);

    const beginRouteTransition = useCallback((targetPath) => {
        const canNavigate = canStartRouteTransition({
            currentPath: pathname,
            targetPath,
            isTransitioning: routeTransitionLockRef.current,
            isCurrentHomeReady,
        });
        if (!canNavigate) return false;

        routeTransitionLockRef.current = true;
        setIsRouteTransitioning(true);
        window.clearTimeout(routeTransitionTimerRef.current);
        navigate(targetPath, { state: { exitScrollY: window.scrollY } });
        routeTransitionTimerRef.current = window.setTimeout(
            finishRouteTransition,
            Math.max(
                ROUTE_TRANSITION_LOCK_MS,
                getMoveSeconds({ ...depthSettings, ...getRouteMove(pathname, targetPath) }) * 1000,
            ),
        );
        return true;
    }, [depthSettings, finishRouteTransition, isCurrentHomeReady, navigate, pathname]);

    useEffect(() => () => window.clearTimeout(routeTransitionTimerRef.current), []);

    useEffect(() => {
        const handler = (event) => {
            const targetElement = event.target;
            if (
                event.key.length !== 1
                || targetElement instanceof HTMLInputElement
                || targetElement instanceof HTMLTextAreaElement
                || targetElement?.isContentEditable
            ) {
                return;
            }

            setInput((previousInput) => {
                const nextInput = advanceNumunumuInput(previousInput, event.key);
                if (activatesNumunumuMode(nextInput)) setIsNumunumuMode(true);
                return nextInput;
            });
        };
        window.addEventListener('keydown', handler);
        return () => window.removeEventListener('keydown', handler);
    }, []);

    useEffect(() => {
        if (shouldReduceMotion) {
            setIsOpening(false);
            return undefined;
        }

        const timer = window.setTimeout(() => setIsOpening(false), 1800);
        return () => window.clearTimeout(timer);
    }, [shouldReduceMotion]);

    const handleCubeSelect = (key) => {
        if (!['music', 'live', 'visual'].includes(key)) return;
        if (!beginRouteTransition('/works')) return;
        setWorksFilter(key);
    };

    const handleNavSelect = (page) => {
        const targetPath = page === 'home' ? '/' : `/${page}`;
        if (!beginRouteTransition(targetPath)) return;
        if (page === 'works') setWorksFilter('all');
    };

    const handleCubeIntroComplete = useCallback((entryKey) => {
        setCompletedHomeEntryKey(entryKey);
    }, []);

    // 掲示板と記事は同じ1枚の仕切り。掲示板は残したまま、紙だけを入れ替える。
    const isBlogPost = pathname.startsWith('/blog/') && !isNotFound;
    const routeKey = pathname.startsWith('/contents/') ? 'contents' : isBlogPost ? '/blog' : pathname;
    const scrollKey = isBlogPost ? pathname : routeKey;
    const contextValue = useMemo(() => ({ isNumunumuMode }), [isNumunumuMode]);

    const [trail, setTrail] = useState({ current: routeKey, previous: null, moveId: 0 });
    if (trail.current !== routeKey) {
        setTrail({ current: routeKey, previous: trail.current, moveId: trail.moveId + 1 });
    }
    const progress = useMotionValue(1);
    const isMoving = useIsMoving(progress, trail.moveId);
    const isPush = navigationType === 'PUSH';
    const exitScrollY = (isPush && location.state?.exitScrollY) || 0;
    const hole = isPush ? location.state?.hole : undefined;
    const depthValue = useMemo(() => ({
        ...depthSettings,
        ...getRouteMove(shouldReduceMotion ? null : trail.previous, trail.current),
        moveId: trail.moveId,
        isMoving,
        progress,
        exitScrollY,
        hole,
    }), [depthSettings, shouldReduceMotion, trail, isMoving, progress, exitScrollY, hole]);

    // WORKSから戻るときは、案内も含めて元のHOMEがそのまま滑り込んでくる。
    const isHomeReturning = hasCubeFlight(depthValue) && depthValue.to === 0;

    // 去るページは元のスクロール位置のまま残し、来るページだけを先頭から見せる。
    useLayoutEffect(() => {
        if (isPush) window.scrollTo(0, 0);
    }, [isPush, scrollKey]);

    useEffect(() => {
        if (isNumunumuMode) {
            document.documentElement.dataset.numunumuMode = 'true';
        } else {
            delete document.documentElement.dataset.numunumuMode;
        }

        return () => delete document.documentElement.dataset.numunumuMode;
    }, [isNumunumuMode]);

    return (
        <NumunumuContext.Provider value={contextValue}>
            <RouteMetadata
                pathname={pathname}
                isNotFound={isNotFound}
                isNumunumuMode={isNumunumuMode}
            />
            <div
                className="min-h-screen w-full relative overflow-x-hidden selection:bg-black selection:text-[#FFD700]"
                data-numunumu-mode={isNumunumuMode ? 'true' : 'false'}
                data-route-transitioning={isRouteTransitioning ? 'true' : 'false'}
            >
                <style>{`
                    body {
                        font-family: ${FONTS.sans};
                        background-color: ${THEME.bgBase};
                    }
                    .font-serif { font-family: ${FONTS.serif}; }
                    .font-sans { font-family: ${FONTS.sans}; }
                    .bg-brandGreen { background-color: ${THEME.brandGreen}; }
                    .bg-accentGold { background-color: ${THEME.accentGold}; }
                `}</style>

                <AnimatePresence initial={false}>
                {pathname !== '/secret' && !isNotFound && (
                    <motion.div
                        key="chrome"
                        className="relative z-50"
                        initial={{ opacity: 0 }}
                        // 宇宙から戻るときは、ページが目の前に来てから出す。
                        animate={{ opacity: 1, transition: { duration: 0.3, delay: depthValue.move === 'return' ? getMoveSeconds(depthValue) * 0.88 : 0 } }}
                        exit={{ opacity: 0, transition: { duration: 0.3 } }}
                    >
                        <Header onNavigate={handleNavSelect} isOpening={isOpening} />
                        <NavigationDock
                            activePage={activePage}
                            onNavigate={handleNavSelect}
                            isOpening={isOpening}
                            disabled={isRouteTransitioning || (pathname === '/' && !isCurrentHomeReady)}
                        />
                    </motion.div>
                )}
                </AnimatePresence>

                <Suspense fallback={<LoadingFallback isNumunumuMode={isNumunumuMode} />}>
                    <RouteDepthContext.Provider value={depthValue}>
                        <div className="relative grid min-h-screen w-full">
                            <BoxStage />
                            <AnimatePresence mode="sync">
                                <RouteSheet key={routeKey} background={getSheetBackground(pathname)}>
                                <Routes location={location}>
                            <Route path="/" element={(
                                <main
                                    className="relative z-10 w-full h-screen flex flex-col items-center justify-center overflow-hidden p-4"
                                >
                                    <HomeArtistBackdrop />
                                    {(isCurrentHomeReady || isHomeReturning) && (
                                        <HomeUpdateNotice onOpenWorks={() => handleNavSelect('works')} reduceMotion={shouldReduceMotion} isInPlace={isHomeReturning} />
                                    )}
                                    <div className="relative z-20 mb-16 sm:mb-20">
                                        <MagicCube
                                            onSelect={handleCubeSelect}
                                            onIntroComplete={handleCubeIntroComplete}
                                            entryKey={location.key}
                                            isOpening={isOpening}
                                        />
                                    </div>
                                    <motion.div
                                        initial={{ opacity: isHomeReturning ? 1 : 0 }}
                                        animate={{ opacity: isOpening ? 0 : 1 }}
                                        transition={{ delay: shouldReduceMotion ? 0 : 2.5 }}
                                        className="absolute bottom-28 sm:bottom-32 pointer-events-none z-50"
                                    >
                                        <p className="font-serif text-xs sm:text-sm md:text-lg bg-black text-[#FFD700] px-3 py-1 sm:px-4 md:px-6 md:py-2 transform -rotate-2 border-2 border-white shadow-[4px_4px_0px_rgba(0,0,0,0.3)] whitespace-nowrap">
                                            {isNumunumuMode ? NUMUNUMU_TEXT : 'ドラッグして CUBE を回せ。'}
                                        </p>
                                    </motion.div>
                                </main>
                            )} />
                            <Route path="/works" element={(
                                <PageWrapper>
                                    <WorksPage
                                        filter={worksFilter}
                                        onFilterChange={setWorksFilter}
                                    />
                                </PageWrapper>
                            )} />
                            <Route path="/contents" element={<PageWrapper><ContentsPage /></PageWrapper>} />
                            <Route path="/contents/:id" element={<ContentRoute />} />
                            <Route path="/blog" element={<PageWrapper><BlogPage onNavigate={beginRouteTransition} /></PageWrapper>} />
                            <Route path="/blog/:slug" element={<BlogPostRoute onNavigate={beginRouteTransition} />} />
                            <Route path="/links" element={<PageWrapper><LinksPage /></PageWrapper>} />
                            <Route path="/contact" element={<PageWrapper><ContactPage /></PageWrapper>} />
                            <Route path="/secret" element={<SecretPage />} />
                            <Route path="*" element={<NotFoundPage />} />
                                </Routes>
                                </RouteSheet>
                            </AnimatePresence>
                        </div>
                    </RouteDepthContext.Provider>
                </Suspense>

                {DepthTuner && (
                    <Suspense fallback={null}>
                        <DepthTuner settings={depthSettings} onChange={setDepthSettings} />
                    </Suspense>
                )}

                <div className="absolute bottom-2 right-4 text-[13px] text-gray-500 font-sans pointer-events-none z-0">
                    Copyright © 2026 {isNumunumuMode ? NUMUNUMU_TEXT : 'SANMENso'}
                </div>
            </div>
        </NumunumuContext.Provider>
    );
}

function App() {
    return (
        <MotionConfig reducedMotion="user">
            <AppContent />
        </MotionConfig>
    );
}

export default App;
