/** 裏ページで、バナーが横切っては別の外側から戻ってくる様子。 --path secret で使う。 */
export default async ({ wait, start }) => {
  start();
  await wait(75000);
};
