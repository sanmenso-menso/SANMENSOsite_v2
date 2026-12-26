import { lazy } from 'react';

const STORAGE_PREFIX = 'sanmenso:reloaded:';
let isReloading = false;

/** 公開のたびに名前が変わる入口のファイルを、今開いている版の目印にする。 */
const getRelease = () => document.querySelector('script[type="module"][src]')?.src;

/**
 * 同じ版では、タブを閉じるまで1度しか読み直さない。版ごとに記録するので、
 * 公開直後に新旧の版が交互に届いても、読み直しを繰り返さない。
 */
const reloadOnce = () => {
  // 同時に失敗したほかの部品も、読み直しを一緒に待つ。
  if (isReloading) return true;
  const release = getRelease();
  // つながっていないときに読み直すと、今見えているサイトまで消えてしまう。
  if (!release || !navigator.onLine) return false;
  try {
    if (sessionStorage.getItem(STORAGE_PREFIX + release)) return false;
    sessionStorage.setItem(STORAGE_PREFIX + release, '1');
  } catch {
    // 記録できない環境では、1度で止められる保証がないので読み直さない。
    return false;
  }
  isReloading = true;
  window.location.reload();
  return true;
};

/**
 * 公開すると前の版のファイルは消えるので、開いたままのページから移動すると読み込みに失敗する。
 * そのときは1度だけ自動で読み直し、それでも失敗すればエラー画面(AppErrorBoundary)に任せる。
 */
export const lazyWithReload = (load) =>
  lazy(() =>
    load().catch((error) => {
      // 読み直すまでは、読み込み中の表示のまま待つ。
      if (reloadOnce()) return new Promise(() => {});
      throw error;
    }),
  );
