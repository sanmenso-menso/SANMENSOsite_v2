/** LINKSの壁の穴から/secretへ飛び込み、HOMEへ戻って着地するまで。 --path links で使う。 */
export default async ({ run, wait, click, mouse, start }) => {
  await run(`document.querySelector('[data-moss]').scrollIntoView({ block: 'center' })`);
  await wait(2500);
  const [left, top, width, height] = await run(
    `const r = document.querySelector('[data-moss]').getBoundingClientRect(); return [r.x, r.y, r.width, r.height]`,
  );
  const isBroken = () => run(`return Boolean(document.querySelector('.wall-hole'))`);
  await mouse('mousePressed', left + 4, top + 4, 1);
  for (let y = 4, row = 0; y < height && !(await isBroken()); y += 13, row++) {
    const [from, to] = row % 2 ? [width - 4, 4] : [4, width - 4];
    for (let step = 0; step <= 8; step++)
      await mouse('mouseMoved', left + from + ((to - from) * step) / 8, top + y, 1);
    await wait(17);
  }
  await mouse('mouseReleased', left + 4, top + 4);
  await wait(2500);
  start();
  await wait(1200);
  await click('.wall-hole');
  await wait(1500);
  await run(
    `[...document.querySelectorAll('button')].find((b) => b.textContent.includes('ROOT_DIR')).dataset.previewBack = ''`,
  );
  await click('[data-preview-back]');
  await wait(3300);
};
