// @ts-check
import { access, readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { Marked } from 'marked';
import sharp from 'sharp';

/** @typedef {{ slug: string, title: string, date: string, summary: string, tags: string[], cover: string, draft: boolean }} Post */

const FIELDS = ['title', 'date', 'summary', 'tags', 'cover', 'draft'];

/** 書き間違いは、記事のファイル名と直し方が分かる形で止める。 */
const fail = (file, message) => {
  throw new Error(`content/blog/${file}: ${message}`);
};

const escapeHtml = (value) =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

const isRealDate = (value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
};

/**
 * 記事の先頭の「---」で囲んだ欄と、本文に分ける。
 * @returns {{ post: Post, body: string }}
 */
export function parsePost(file, source) {
  const slug = file.replace(/\.md$/, '');
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug))
    fail(file, 'ファイル名は半角の小文字・数字・ハイフンにしてください(URLになります)。');
  const match = source
    .replace(/^\uFEFF/, '')
    .replaceAll('\r\n', '\n')
    .match(/^---\n([\s\S]*?)\n---(?:\n|$)([\s\S]*)$/);
  if (!match) fail(file, '先頭に「---」で囲んだ title と date の欄が必要です。');

  /** @type {Record<string, string>} */
  const fields = {};
  for (const line of match[1].split('\n')) {
    if (!line.trim()) continue;
    const at = line.indexOf(':');
    const key = line.slice(0, at).trim();
    if (at < 1 || !FIELDS.includes(key))
      fail(file, `「${line}」を読めません。使える項目は ${FIELDS.join(' / ')} です。`);
    fields[key] = line
      .slice(at + 1)
      .trim()
      .replace(/^(["'])(.*)\1$/, '$2');
  }
  if (!fields.title) fail(file, 'title がありません。');
  if (!isRealDate(fields.date ?? '')) fail(file, 'date は 2026-12-28 の形で書いてください。');
  if (!['true', 'false', '', undefined].includes(fields.draft))
    fail(file, 'draft は true か false にしてください。');

  return {
    post: {
      slug,
      title: fields.title,
      date: fields.date,
      summary: fields.summary ?? '',
      tags: (fields.tags ?? '')
        .split(/[,、]/)
        .map((tag) => tag.trim())
        .filter(Boolean),
      cover: fields.cover ?? '',
      draft: fields.draft === 'true',
    },
    body: match[2],
  };
}

/** 新しい順。同じ日の記事は、ファイル名の順。 */
export const sortPosts = (posts) =>
  [...posts].sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug));

/** CSPで外部の画像は表示されないため、public/ にあるものだけを使う。 */
async function getImageSize(root, file, url) {
  if (!url.startsWith('/images/'))
    fail(file, `画像「${url}」は public/images/ に置き、/images/ から始まる場所で書いてください。`);
  const location = path.join(root, 'public', decodeURIComponent(url));
  await access(location).catch(() => fail(file, `画像 public${url} が見つかりません。`));
  const { width, height } = await sharp(location).metadata();
  return { width, height };
}

/** 本文をHTMLにする。画像には大きさを書き込み、読み込み中に文章が動かないようにする。 */
export async function renderBody(root, file, body) {
  /** @type {Map<string, { width?: number, height?: number }>} */
  const sizes = new Map();
  const marked = new Marked({
    gfm: true,
    breaks: true,
    async: true,
    walkTokens: async (token) => {
      if (token.type === 'image') sizes.set(token.href, await getImageSize(root, file, token.href));
    },
    renderer: {
      image({ href, title, text }) {
        const { width, height } = sizes.get(href) ?? {};
        const caption = title ? `<span class="blog-caption">${escapeHtml(title)}</span>` : '';
        return `<img src="${escapeHtml(href)}" alt="${escapeHtml(text)}" width="${width}" height="${height}" loading="lazy" decoding="async">${caption}`;
      },
      link({ href, tokens }) {
        const isExternal = /^https?:/.test(href);
        const attributes = isExternal ? ' target="_blank" rel="noopener noreferrer"' : '';
        return `<a href="${escapeHtml(href)}"${attributes}>${this.parser.parseInline(tokens)}</a>`;
      },
    },
  });
  return marked.parse(body);
}

/**
 * すべての記事を新しい順に読む。下書きは includeDrafts のときだけ含める。
 * @returns {Promise<Post[]>}
 */
export async function readPosts(root, { includeDrafts = false } = {}) {
  const directory = path.join(root, 'content/blog');
  const files = await readdir(directory).catch(() => []);
  const posts = [];
  for (const file of files.filter((name) => name.endsWith('.md'))) {
    const { post } = parsePost(file, await readFile(path.join(directory, file), 'utf8'));
    if (post.draft && !includeDrafts) continue;
    if (post.cover) await getImageSize(root, file, post.cover);
    posts.push(post);
  }
  return sortPosts(posts);
}
