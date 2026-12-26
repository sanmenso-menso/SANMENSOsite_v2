/** HOMEとWORKSの往復。メニューから、Cubeを回してから、Cubeの面からの3通り。 */
export default async ({ run, wait, go, mouse, click, start, width, hold }) => {
  const [x, y] = await run(
    `const r = document.querySelector('[data-shared-cube="home"]').getBoundingClientRect();
    return [r.x + r.width / 2, r.y + r.height / 2]`,
  );
  const backToHome = async () => {
    await go('HOME');
    await wait(hold);
  };
  // 「ドラッグして CUBE を回せ。」が出そろうまで待つ。
  await wait(3000);
  start();
  await wait(hold);
  await go('WORKS');
  await backToHome();

  await mouse('mousePressed', x, y, 1);
  for (let step = 1; step <= 20; step++) {
    await mouse('mouseMoved', x + (width / 7) * (step / 20), y - 3 * step, 1);
    await wait(17);
  }
  await wait(200);
  await mouse('mouseReleased', x + width / 7, y - 60);
  await wait(500);
  await go('WORKS');
  await backToHome();

  await click('[data-shared-cube="home"] [aria-label="Music作品を見る"]');
  await wait(1100 + hold);
  await backToHome();
};
