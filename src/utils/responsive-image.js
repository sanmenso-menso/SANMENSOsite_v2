import images from '../generated/portfolio-images.json';

/** Unknown/new data stays compatible with the original URL until the next build. */
export function responsiveImage(source, sizes, { includeOriginal = false } = {}) {
  const image = images[source];
  if (!image) return { src: source };

  // Variants stop at 960px, so large displays can still pick the sharper original.
  const srcSet =
    includeOriginal && !image.srcSet.includes(` ${image.width}w`)
      ? `${image.srcSet}, ${encodeURI(source)} ${image.width}w`
      : image.srcSet;
  return { ...image, srcSet, sizes };
}

// FLOWの縮小カードも同じ指定にし、カテゴリー切替で同じ画像を取り直さない。
const FLOW_CARD_SIZES = '(max-width: 580px) 228px, 212px';
const INDEX_CARD_SIZES = '(max-width: 800px) calc(100vw - 68px), 692px';

export function workCardImage(source, isFlowItem) {
  return isFlowItem
    ? responsiveImage(source, FLOW_CARD_SIZES)
    : responsiveImage(source, INDEX_CARD_SIZES, { includeOriginal: true });
}
