/** ページの移動中に、ペットが踏み切ってから着地するまで。奥へ進む移動と、手前へ戻る移動。 */
export default async ({ wait, go, start }) => {
  await wait(3500);
  start();
  await wait(700);
  for (const label of ['WORKS', 'CONTENTS', 'CONTACT', 'LINKS', 'HOME']) await go(label);
  await wait(800);
};
