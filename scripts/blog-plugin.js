// @ts-check
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parsePost, readPosts, renderBody } from './blog-posts.js';

const TITLES = 'virtual:blog-titles';
const POSTS = 'virtual:blog-posts';

/**
 * content/blog/ のMarkdownを、サイトから読める形にする。
 * 変換はビルド時に済ませるので、Markdownを読むプログラムは閲覧者へ送らない。
 *
 * - virtual:blog-titles … { 記事の名前: タイトル }。URLが実在するかの判定に使う。
 * - virtual:blog-posts … 新しい順の一覧。本文は load() で、開いた記事だけを読み込む。
 *
 * 下書き(draft: true)は開発中だけ見え、公開用のビルドには本文も含めない。
 * @returns {import('vite').Plugin}
 */
export function blogPlugin({ root = fileURLToPath(new URL('..', import.meta.url)) } = {}) {
  const directory = path.join(root, 'content/blog');
  const isPost = (file) => path.dirname(path.resolve(file)) === directory && file.endsWith('.md');
  let includeDrafts = false;

  return {
    name: 'sanmenso-blog',
    config(_, { command }) {
      includeDrafts = command === 'serve';
    },
    resolveId(id) {
      return id === TITLES || id === POSTS ? `\0${id}` : undefined;
    },
    async load(id) {
      if (id !== `\0${TITLES}` && id !== `\0${POSTS}`) return undefined;
      const posts = await readPosts(root, { includeDrafts });
      if (id === `\0${TITLES}`)
        return `export default ${JSON.stringify(Object.fromEntries(posts.map(({ slug, title }) => [slug, title])))};`;
      const entries = posts.map((post) => {
        const file = path.join(directory, `${post.slug}.md`).replaceAll('\\', '/');
        return `{ ...${JSON.stringify(post)}, load: () => import(${JSON.stringify(file)}) }`;
      });
      return `export default [${entries.join(',\n')}];`;
    },
    async transform(source, id) {
      if (!isPost(id)) return undefined;
      const file = path.basename(id);
      const html = await renderBody(root, file, parsePost(file, source).body);
      return { code: `export default ${JSON.stringify(html)};`, map: null };
    },
    configureServer(server) {
      // 記事を保存・追加・削除したら、開いているページを読み直す。
      server.watcher.add(directory);
      server.watcher.on('all', (_, file) => {
        if (!isPost(file)) return;
        for (const id of [`\0${TITLES}`, `\0${POSTS}`]) {
          const module = server.moduleGraph.getModuleById(id);
          if (module) server.moduleGraph.invalidateModule(module);
        }
        server.ws.send({ type: 'full-reload' });
      });
    },
  };
}
