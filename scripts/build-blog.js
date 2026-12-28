// @ts-check
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readPosts } from './blog-posts.js';

const SITE = 'https://sanmenso.com';

const escapeAttribute = (value) =>
  value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');

/** 記事のタイトルと画像がSNSのカードに出るよう、記事ごとの入口のHTMLを作る。 */
export function buildPostHtml(html, post) {
  const url = `${SITE}/blog/${post.slug}`;
  const title = escapeAttribute(`${post.title} | 三面相`);
  const replacements = {
    'property="og:title"': title,
    'name="twitter:title"': title,
    'property="og:url"': url,
    'property="og:type"': 'article',
    ...(post.summary && {
      'name="description"': escapeAttribute(post.summary),
      'property="og:description"': escapeAttribute(post.summary),
      'name="twitter:description"': escapeAttribute(post.summary),
    }),
    ...(post.cover && {
      'property="og:image"': `${SITE}${encodeURI(post.cover)}`,
      'name="twitter:image"': `${SITE}${encodeURI(post.cover)}`,
    }),
  };
  const replace = (source, pattern, text) => {
    if (!pattern.test(source)) throw new Error(`index.html に ${pattern} が見つかりません。`);
    return source.replace(pattern, (_, before, after) => `${before}${text}${after}`);
  };
  let result = replace(html, /(<title>)[^<]*(<\/title>)/, title);
  result = replace(result, /(<link[^>]+rel="canonical"[^>]+href=")[^"]*(")/, url);
  for (const [name, text] of Object.entries(replacements))
    result = replace(result, new RegExp(`(<meta[^>]*${name} content=")[^"]*(")`), text);
  return result;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const html = await readFile(path.join(root, 'dist/index.html'), 'utf8');
  const posts = await readPosts(root);
  await mkdir(path.join(root, 'dist/blog'), { recursive: true });
  for (const post of posts)
    await writeFile(path.join(root, `dist/blog/${post.slug}.html`), buildPostHtml(html, post));
  console.log(`Built ${posts.length} blog post entries.`);
}
