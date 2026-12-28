/** ペットの紹介。HOMEで歩き、さわると鳴き、移動中は走り、文字のあるページでは潜る。 */
export default async ({ run, wait, until, go, click, start }) => {
  await until(`document.querySelector('.pet')?.style.visibility === 'visible'`, 'ペットの登場');
  await wait(3000);
  start();
  await wait(5000);
  await click('.pet__touch');
  await wait(2500);
  await go('CONTENTS');
  await wait(3000);
  await go('CONTACT');
  await wait(3500);
  await go('WORKS');
  await wait(1500);
  for (let step = 0; step < 40; step++) {
    await run('window.scrollBy(0, 8)');
    await wait(17);
  }
  await wait(1500);
  for (let step = 0; step < 40; step++) {
    await run('window.scrollBy(0, -8)');
    await wait(17);
  }
  await wait(2500);
  await click('.pet__touch');
  await wait(1500);
  await click('.pet__rest');
  await wait(2500);
};
