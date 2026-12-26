/** LINKSの壁を削りきり、穴から宇宙(/secret)へ出て、HOMEへ戻るまで。 --path links で使う。 */
export default async ({ run, wait, click, mouse, start, stop, hold }) => {
  await run(`document.querySelector('canvas').scrollIntoView({ block: 'center' })`);
  await wait(2500);
  const [left, top, width, height] = await run(
    `const r = document.querySelector('canvas').getBoundingClientRect(); return [r.x, r.y, r.width, r.height]`,
  );
  const isBroken = () => run(`return Boolean(document.querySelector('.wall-hole'))`);
  start();
  await wait(hold);
  await mouse('mousePressed', left + 4, top + 4, 1);
  const isCracked = () =>
    run(`return Boolean(document.querySelector('[class*="animate-wall-shock"]'))`);
  let row = 0;
  for (let y = 4; y < height && !(await isBroken()); y += 13, row++) {
    // 削る様子は最初の数往復と、ひびが入ってからだけ見せる。
    const isShown = row < 6 || (await isCracked());
    if (isShown) start();
    else stop();
    const [from, to] = row % 2 ? [width - 4, 4] : [4, width - 4];
    for (let step = 0; step <= 8; step++) {
      await mouse('mouseMoved', left + from + ((to - from) * step) / 8, top + y, 1);
      if (isShown) await wait(17);
    }
    await wait(17);
  }
  start();
  await mouse('mouseReleased', left + 4, top + 4);
  await wait(3400);
  await click('.wall-hole');
  await wait(11000);
  await run(
    `[...document.querySelectorAll('button')].find((b) => b.textContent.includes('ROOT_DIR')).dataset.previewBack = ''`,
  );
  await click('[data-preview-back]');
  await wait(4500);
};
