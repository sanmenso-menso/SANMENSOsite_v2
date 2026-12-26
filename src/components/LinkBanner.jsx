import React from 'react';
import ImageWithFallback from './ImageWithFallback';

const Caption = ({ children }) => (
  <div className="flex h-full w-full items-center justify-center bg-gray-100 p-2 text-center text-xs text-gray-600">
    {children}
  </div>
);

/**
 * 相互リンクのバナー。LINKSの壁ではリンクになる。
 * decorativeを付けると、壁が壊れて飛んでいった先の宇宙に浮かぶ、押せない飾りになる。
 */
const LinkBanner = ({ link, decorative = false, className = '', ...props }) => {
  const Box = decorative ? 'div' : 'a';
  const kind = decorative
    ? { 'aria-hidden': true }
    : { href: link.url, target: '_blank', rel: 'noopener noreferrer' };
  return (
    <Box
      {...kind}
      className={`absolute block h-8 w-32 overflow-hidden sm:h-12 sm:w-48 md:h-16 md:w-64 ${decorative ? 'pointer-events-none select-none' : ''} ${className}`}
      {...props}
    >
      {link.image?.startsWith('/images/') ? (
        <ImageWithFallback
          src={link.image}
          alt={link.alt}
          draggable={false}
          className="h-full w-full object-contain"
          fallback={<Caption>{link.alt}</Caption>}
        />
      ) : (
        <Caption>{link.alt}</Caption>
      )}
    </Box>
  );
};

export default LinkBanner;
