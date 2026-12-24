import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/generated/portfolio-images.json', () => {
  const entry = (name, width, sizes) => ({
    src: `/images/responsive/${name}-640.webp`,
    srcSet: sizes.map((size) => `/images/responsive/${name}-${size}.webp ${size}w`).join(', '),
    width,
    height: 720,
  });
  return {
    default: {
      '/images/large　name.webp': entry('large', 1280, [320, 640, 960]),
      '/images/small.webp': entry('small', 848, [320, 640, 848]),
    },
  };
});

const { default: WorkCard } = await import('../src/components/WorkCard.jsx');

const render = (image, props = {}) =>
  renderToStaticMarkup(
    <WorkCard
      work={{ id: 1, title: 'Work', type: 'music', workKind: 'original', image }}
      onOpen={() => {}}
      {...props}
    />,
  );
const attribute = (markup, name) => markup.match(new RegExp(`${name}="([^"]*)"`, 'i'))?.[1];

describe('work card images', () => {
  it('uses the same reduced candidates for full and compact FLOW cards', () => {
    const full = render('/images/large　name.webp', { isFlowItem: true });
    const compact = render('/images/large　name.webp', { isFlowItem: true, isCompact: true });

    expect(attribute(full, 'src')).toBe('/images/responsive/large-640.webp');
    expect(attribute(full, 'srcset')).not.toContain('/images/large');
    expect(attribute(compact, 'srcset')).toBe(attribute(full, 'srcset'));
    expect(attribute(compact, 'sizes')).toBe(attribute(full, 'sizes'));
  });

  it('offers the original to large INDEX cards only when it exceeds the variants', () => {
    expect(attribute(render('/images/large　name.webp'), 'srcset')).toMatch(
      /960w, \/images\/large%E3%80%80name\.webp 1280w$/,
    );
    expect(attribute(render('/images/small.webp'), 'srcset')).toMatch(/small-848\.webp 848w$/);
  });

  it('falls back to the original URL when no variant has been generated', () => {
    const markup = render('/images/unknown.webp', { isFlowItem: true });
    expect(attribute(markup, 'src')).toBe('/images/unknown.webp');
    expect(markup).not.toMatch(/srcset/i);
  });
});
