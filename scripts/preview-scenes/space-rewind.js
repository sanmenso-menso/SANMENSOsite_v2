/** 裏ページの宇宙から穴を抜けて引き、振り向いてHOMEへ駆け寄るまで。 --path secret で使う。 */
export default async ({ run, wait, click, start, hold }) => {
  await wait(2500);
  await run(
    `[...document.querySelectorAll('button')].find((b) => b.textContent.includes('ROOT_DIR')).dataset.previewBack = ''`,
  );
  start();
  await wait(hold);
  await click('[data-preview-back]');
  await wait(3900);
};
