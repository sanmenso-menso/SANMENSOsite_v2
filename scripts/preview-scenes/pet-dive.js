/** ペットが画面の奥へ潜り込んで戻るまでを、HOME、CONTENTS、CONTACTで見せる。スマホはHOMEだけ。 */
export default async ({ run, wait, until, go, start, stop, width }) => {
  // 寄り道はときどきしか起きないので、必ず起きる値にそろえる。
  await run('Math.random = () => 0.2');
  const dive = async () => {
    await until(`document.querySelector('.pet')?.dataset.petMode === 'dive'`, '奥への寄り道');
    start();
    await wait(12000);
  };
  await wait(3000);
  await dive();
  // スマホの幅では、奥で見える場所がないページでは潜り込まない。
  if (width < 768) return;
  for (const label of ['CONTENTS', 'CONTACT']) {
    await go(label);
    stop();
    await dive();
  }
};
