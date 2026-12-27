/** スクロールバーを除いた、画面の大きさ。 */
export const getViewport = () => ({
  width: document.documentElement.clientWidth,
  height: window.innerHeight,
});
