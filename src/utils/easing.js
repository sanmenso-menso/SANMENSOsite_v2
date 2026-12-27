const clamp = (value) => Math.min(1, Math.max(0, value));

export const lerp = (from, to, amount) => from + (to - from) * amount;
/** 進み具合のうち、startからendまでの区間だけを0から1にする。 */
export const span = (value, start, end) => clamp((value - start) / (end - start));

export const ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);
export const smooth = (t) => t * t * t * (t * (6 * t - 15) + 10);
export const stage = (progress, start, end) => ease(span(progress, start, end));
