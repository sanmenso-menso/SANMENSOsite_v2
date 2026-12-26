import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useReducedMotion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { EXCAVATION_LINKS, SOCIAL_LINKS } from '../data/links';
import { useNumunumu } from '../NumunumuContext';
import LinkBanner from '../components/LinkBanner';
import ConcreteWall from '../components/ConcreteWall';
import { createScratchCoverage, createScratchDots, getScratchPath, getWallState } from '../utils/scratchWall';
import { ExternalLink } from 'lucide-react';

const MAX_PIXEL_RATIO = 2;
const getPixelRatio = () => Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);

const LinksPage = () => {
    const shouldReduceMotion = useReducedMotion();
    const navigate = useNavigate();
    const { isNumunumuMode } = useNumunumu();
    const numuText = 'ぬむぬむとんかつ';

    // 壁の色定義
    const MOSS_COLOR = '#1e5e3a';
    const MOSS_NOISE_1 = '#143d26';
    const MOSS_NOISE_2 = '#2E8B57';

    const canvasRef = useRef(null);
    const inputLayerRef = useRef(null);
    const containerRef = useRef(null);
    const wallRef = useRef(null);
    const linksRef = useRef(null);
    const lastScratchRef = useRef([0, 0]);
    const getOrigin = useCallback(() => lastScratchRef.current, []);
    const touchStartPos = useRef({ x: 0, y: 0 });
    const isScrolling = useRef(null);
    const [isBroken, setIsBroken] = useState(false);
    const [shakeLevel, setShakeLevel] = useState(0);
    const [randomPositions, setRandomPositions] = useState([]);

    const leaveBox = (hole) => navigate('/secret', { state: { exitScrollY: window.scrollY, hole } });

    const finalLinks = useMemo(() => {
        if (isNumunumuMode) {
            return EXCAVATION_LINKS.map(link => (link.type === 'banner' 
                ? {...link, alt: numuText, image: '/images/numunumu_icon.webp'} 
                : {...link, title: numuText, desc: numuText}
            ));
        }
        return EXCAVATION_LINKS;
    }, [isNumunumuMode]);

    const numuSocialLinks = SOCIAL_LINKS.map(link => ({ ...link, name: numuText }));
    const finalSocialLinks = isNumunumuMode ? numuSocialLinks : SOCIAL_LINKS;

    useEffect(() => {
        const positions = finalLinks.map(() => ({
            top: Math.random() * 60 + 10 + '%', 
            left: Math.random() * 60 + 10 + '%', 
            rotate: Math.random() * 30 - 15 + 'deg'
        }));
        setRandomPositions(positions);
    }, [finalLinks]);

    useEffect(() => {
        const canvas = canvasRef.current;
        const inputLayer = inputLayerRef.current;
        const container = containerRef.current;
        if (!canvas || !inputLayer || !container) return;

        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        
        const coverage = createScratchCoverage();
        let lastPoint = null;
        let width = 0;
        let height = 0;
        let pixelRatio = 1;

        const drawRock = () => {
            // 描き直しても、削った跡は新しい大きさに合わせて引き継ぐ。
            let scratched = null;
            if (width > 0 && height > 0) {
                scratched = document.createElement('canvas');
                scratched.width = canvas.width;
                scratched.height = canvas.height;
                scratched.getContext('2d').drawImage(canvas, 0, 0);
            }

            width = container.clientWidth;
            height = container.clientHeight;
            pixelRatio = getPixelRatio();
            canvas.width = Math.round(width * pixelRatio);
            canvas.height = Math.round(height * pixelRatio);
            ctx.scale(pixelRatio, pixelRatio);
            ctx.fillStyle = MOSS_COLOR; 
            ctx.fillRect(0, 0, width, height);
            const noiseCount = (width * height) / 30;
            for (let i = 0; i < noiseCount; i++) {
                ctx.fillStyle = Math.random() > 0.5 ? MOSS_NOISE_1 : MOSS_NOISE_2;
                const x = Math.random() * width;
                const y = Math.random() * height;
                ctx.fillRect(x, y, 2, 2);
            }
            if (scratched) {
                ctx.globalCompositeOperation = 'destination-in';
                ctx.drawImage(scratched, 0, 0, width, height);
            }
        };

        const handleResize = () => {
            if (container.clientWidth === width && container.clientHeight === height && getPixelRatio() === pixelRatio) return;
            lastPoint = null;
            drawRock();
        };

        const getWallPoint = ({ clientX, clientY }) => {
            const rect = inputLayer.getBoundingClientRect();
            return { x: clientX - rect.left, y: clientY - rect.top };
        };

        const endStroke = () => { lastPoint = null; };

        drawRock();
        window.addEventListener('resize', handleResize);

        const handleTouchStart = (e) => {
            // 最初のタッチ位置を記録し、スクロール判定をリセット
            if (e.touches.length === 1) {
                touchStartPos.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
                lastPoint = getWallPoint(e.touches[0]);
            }
            isScrolling.current = null;
        };

        const handleClick = (e) => {
            const { x, y } = getWallPoint(e);
            const pixel = ctx.getImageData(Math.floor(x * pixelRatio), Math.floor(y * pixelRatio), 1, 1).data;
            if (pixel[3] < 10) {
                inputLayer.style.display = 'none';
                const el = document.elementFromPoint(e.clientX, e.clientY);
                const link = el?.closest('a');
                if (link) window.open(link.href, '_blank', 'noopener,noreferrer');
                inputLayer.style.display = 'block';
            }
        };

        const scratch = (e) => {
            if (isBroken) return;

            // タッチ操作の場合、スクロールか削る操作かを判定
            if (e.touches) {
                if (isScrolling.current === null) {
                    const dx = Math.abs(e.touches[0].clientX - touchStartPos.current.x);
                    const dy = Math.abs(e.touches[0].clientY - touchStartPos.current.y);
                    // 縦方向の移動が優位な場合はスクロールとみなす
                    if (dy > dx && dy > 5) {
                        isScrolling.current = true;
                    } else {
                        isScrolling.current = false;
                    }
                }
                // スクロールと判定された場合は、何もしないでブラウザのスクロールに任せる
                if (isScrolling.current === true) return;
            }

            e.preventDefault(); // 削る操作なので、ページのスクロールを止める
            const point = getWallPoint(e.touches ? e.touches[0] : e);

            ctx.globalCompositeOperation = 'destination-out';
            for (const center of getScratchPath(lastPoint, point)) {
                for (const dot of createScratchDots(center)) {
                    ctx.beginPath();
                    ctx.arc(dot.x, dot.y, dot.radius, 0, Math.PI * 2);
                    ctx.fill();
                    coverage.clearDot(dot, width, height);
                }
            }
            lastPoint = point;
            lastScratchRef.current = [point.x, point.y];
            wallRef.current?.shed(point);

            const wall = getWallState(coverage.getRatio());
            setShakeLevel(wall.shakeLevel);
            if (wall.isBroken) setIsBroken(true);
        };

        inputLayer.addEventListener('touchstart', handleTouchStart, { passive: true });
        inputLayer.addEventListener('mousemove', scratch);
        inputLayer.addEventListener('mouseleave', endStroke);
        inputLayer.addEventListener('touchmove', scratch, { passive: false });
        inputLayer.addEventListener('touchend', endStroke);
        inputLayer.addEventListener('touchcancel', endStroke);
        inputLayer.addEventListener('click', handleClick);

        return () => {
            window.removeEventListener('resize', handleResize);
            if(inputLayer) {
                inputLayer.removeEventListener('touchstart', handleTouchStart);
                inputLayer.removeEventListener('mousemove', scratch);
                inputLayer.removeEventListener('mouseleave', endStroke);
                inputLayer.removeEventListener('touchmove', scratch);
                inputLayer.removeEventListener('touchend', endStroke);
                inputLayer.removeEventListener('touchcancel', endStroke);
                inputLayer.removeEventListener('click', handleClick);
            }
        };
    }, [isBroken]);

    // 段階が変わった瞬間に1度だけ、壁を打たれたように揺らす。
    const getShockClass = () => {
        if (isNumunumuMode || shouldReduceMotion) return '';
        if (isBroken) return 'animate-wall-break';
        return shakeLevel ? `animate-wall-shock-${shakeLevel}` : '';
    };

    const restoreWall = () => {
        setIsBroken(false);
        setShakeLevel(0);
    };

    return (
            <>
            <div className="flex flex-col items-center pt-24 pb-12 px-4 w-full">
                <div className="w-full max-w-2xl">
                    <div className="bg-white border-4 border-black p-6 md:p-8 shadow-[8px_8px_0px_rgba(0,0,0,0.3)]">
                        <h2 className="text-2xl md:text-4xl font-black font-sans mb-6 text-center">{isNumunumuMode ? numuText : '三面相のリンクたち'}</h2>

                        <div className="flex flex-wrap justify-center gap-2 md:gap-4">
                            {finalSocialLinks.map((link, i) => (
                                <a key={i} href={link.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 bg-black text-white px-4 py-2 md:px-6 md:py-3 text-sm md:text-base font-bold hover:bg-[#FFD700] hover:text-black hover:-translate-y-1 transition-all border-2 border-black shadow-[4px_4px_0px_rgba(0,0,0,0.3)]">
                                    <ExternalLink size={18} /> {link.name}
                                </a>
                            ))}
                        </div>
                    </div>
                </div>
            </div>
            <div className="flex flex-col items-center justify-start pb-20 px-4 w-full relative">
            <style>{`
                @keyframes wall-shock { 12% { transform: translate(var(--jolt), calc(var(--jolt) * -0.7)) rotate(var(--turn)); } 30% { transform: translate(calc(var(--jolt) * -0.6), calc(var(--jolt) * 0.5)); } 50% { transform: translate(calc(var(--jolt) * 0.35), calc(var(--jolt) * 0.2)); } 72% { transform: translate(calc(var(--jolt) * -0.15), 0); } }
                .animate-wall-shock-1 { --jolt: 3px; --turn: 0deg; animation: wall-shock 0.3s ease-out; }
                .animate-wall-shock-2 { --jolt: 6px; --turn: 0.2deg; animation: wall-shock 0.36s ease-out; }
                .animate-wall-shock-3 { --jolt: 10px; --turn: 0.4deg; animation: wall-shock 0.42s ease-out; }
                .animate-wall-break { --jolt: 18px; --turn: 0.7deg; animation: wall-shock 0.6s ease-out; }
            `}</style>

            <div className="text-center mb-6 md:mb-8 bg-white border-4 border-black p-4 shadow-[8px_8px_0px_rgba(0,0,0,0.3)] relative z-20 pointer-events-none">
                <h1 className="text-3xl md:text-4xl font-black font-sans mb-2 text-black">{isNumunumuMode ? numuText : '相互リンク'}</h1>
                <span className="font-serif text-sm bg-black text-[#FFD700] px-2 py-1 inline-block transform -rotate-1">{isNumunumuMode ? numuText : 'ページを削って相互リンクを掘り起こせ'}</span>
            </div>

            <div ref={containerRef} className={`relative w-full max-w-4xl h-[60vh] sm:h-[70vh] bg-black border-4 border-black shadow-[8px_8px_0px_rgba(0,0,0,0.3)] overflow-hidden select-none z-10 ${getShockClass()}`}>
                <ConcreteWall
                    ref={wallRef}
                    level={isNumunumuMode ? 0 : shakeLevel}
                    isBroken={isBroken}
                    isOpen={isNumunumuMode}
                    getOrigin={getOrigin}
                    mossRef={canvasRef}
                    linksRef={linksRef}
                    isStill={shouldReduceMotion}
                    onEnter={leaveBox}
                />

                <div ref={linksRef} className="absolute inset-0 pointer-events-none z-10">
                    {randomPositions.length > 0 && finalLinks.map((link, i) => (
                        link.type === 'banner' ? (
                            <LinkBanner
                                key={i}
                                link={link}
                                className="cursor-pointer pointer-events-auto transition-transform hover:z-50 hover:scale-110"
                                style={{
                                    top: randomPositions[i]?.top || '50%',
                                    left: randomPositions[i]?.left || '50%',
                                    transform: `rotate(${randomPositions[i]?.rotate || '0deg'})`,
                                }}
                            />
                        ) : (
                            <a 
                                key={i} 
                                href={link.url} 
                                target="_blank" 
                                rel="noopener noreferrer"
                                className="absolute bg-white border-2 border-black p-1 sm:p-2 md:p-4 flex flex-col items-center justify-center text-center shadow-[4px_4px_0px_rgba(0,0,0,0.3)] hover:scale-110 hover:z-50 transition-transform cursor-pointer pointer-events-auto w-28 h-20 sm:w-40 sm:h-24 md:w-48"
                                style={{ 
                                    top: randomPositions[i]?.top || '50%', 
                                    left: randomPositions[i]?.left || '50%', 
                                    transform: `rotate(${randomPositions[i]?.rotate || '0deg'})`, 
                                    backgroundColor: isNumunumuMode ? '#f0f0f0' : 'white',
                                }}
                            >
                                <span className="font-black font-sans text-xs sm:text-base md:text-lg leading-none flex items-center justify-center gap-2">{link.title}</span>
                                <span className="font-serif text-[8px] sm:text-[10px] md:text-xs opacity-70 mt-1">{link.desc}</span>
                            </a>
                        )
                    ))}
                </div>
                <canvas ref={canvasRef} data-moss className={`absolute inset-0 w-full h-full z-20 cursor-crosshair pointer-events-none ${isBroken || isNumunumuMode ? 'opacity-0' : 'opacity-100 transition-opacity duration-500 delay-[1200ms]'}`} />
                <div ref={inputLayerRef} data-wall-input className={`absolute inset-0 w-full h-full z-30 ${isBroken || isNumunumuMode ? 'hidden' : 'block'} cursor-crosshair`}></div>
                {(isBroken || isNumunumuMode) && (
                    <button onClick={restoreWall} className="absolute bottom-4 right-4 z-50 text-white font-mono text-xs opacity-50 hover:opacity-100 pointer-events-auto">{isNumunumuMode ? numuText : '[ RESTORE REALITY ]'}</button>
                )}
            </div>
            </div>

            <div className="flex flex-col items-center pb-24 px-4 w-full">
                <p className="font-bold font-sans mb-4 text-lg">{isNumunumuMode ? numuText : '三面相の相互リンクはこちら！'}</p>
                <div className="border-4 border-black p-2 bg-white shadow-[4px_4px_0px_rgba(0,0,0,0.3)]">
                    <img
                        src={isNumunumuMode ? '/images/numunumu_icon.webp' : "/images/banner/sanmenso_banner.webp"}
                        alt={isNumunumuMode ? numuText : "三面相のバナー"}
                        className={isNumunumuMode ? "w-48 h-auto" : "max-w-full h-auto"}
                    />
                </div>
            </div>
        </>
    );
};

export default LinksPage;
