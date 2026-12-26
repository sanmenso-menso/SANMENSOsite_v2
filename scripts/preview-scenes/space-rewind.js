/** 裏ページの宇宙から、箱の中を手前へ遡ってHOMEへ着くまで。 --path secret で使う。 */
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
