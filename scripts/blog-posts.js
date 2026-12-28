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

/** @typedef {{ kind: 'text' | 'photo' | 'note', tokens: any[] }} Piece */

const isPhotos = ({ type, tokens }) =>
  type === 'paragraph' &&
  tokens.some((token) => token.type === 'image') &&
  tokens.every((token) => ['image', 'br'].includes(token.type) || !token.raw.trim());

/**
 * 本文を、1枚ずつの紙に分ける。画像と引用はそれだけで1枚にし、
 * 文章は大きい見出し(##)か区切り(---)で次の紙へ移る。
 * @returns {Piece[]}
 */
export function splitPieces(tokens) {
  /** @type {Piece[]} */
  const pieces = [];
  /** @type {Piece | undefined} */
  let text;
  for (const token of tokens) {
    if (token.type === 'space' || token.type === 'def') continue;
    // 見出しだけの紙は閉じずに、画像や引用の後ろの文章もそこへ続ける。
    const isHeadingOnly = text?.tokens.every(({ type }) => type === 'heading');
    if (token.type === 'hr') text = undefined;
    else if (isPhotos(token) || token.type === 'blockquote') {
      if (!isHeadingOnly) text = undefined;
      if (token.type === 'blockquote') pieces.push({ kind: 'note', tokens: [token] });
      else
        for (const image of token.tokens.filter(({ type }) => type === 'image'))
          pieces.push({ kind: 'photo', tokens: [{ ...token, tokens: [image] }] });
    } else {
      if (!text || (token.type === 'heading' && token.depth <= 2)) {
        text = { kind: 'text', tokens: [] };
        pieces.push(text);
      }
      text.tokens.push(token);
    }
  }
  return pieces;
}

/** 文章の紙の隣に、すぐ後ろの画像か引用を1枚だけ並べる。画像や引用が続くときは2枚ずつ並べる。 */
export function groupRows(pieces) {
  const rows = [];
  for (const piece of pieces) {
    const row = rows.at(-1);
    if (piece.kind !== 'text' && row?.length === 1) row.push(piece);
    else rows.push([piece]);
  }
  return rows;
}

/** 本文をHTMLにする。画像には大きさを書き込み、読み込み中に文章が動かないようにする。 */
export async function renderBody(root, file, body) {
  /** @type {Map<string, { width?: number, height?: number }>} */
  const sizes = new Map();
  const marked = new Marked({
    gfm: true,
    breaks: true,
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
  const tokens = marked.lexer(body);
  /** @type {Set<string>} */
  const images = new Set();
  marked.walkTokens(tokens, (token) => {
    if (token.type === 'image') images.add(token.href);
  });
  for (const url of images) sizes.set(url, await getImageSize(root, file, url));

  const renderPiece = (/** @type {Piece} */ piece) =>
    `<div class="blog-piece blog-piece-${piece.kind}"><span class="blog-pin" aria-hidden="true"></span>${marked.parser(piece.tokens)}</div>`;
  return groupRows(splitPieces(tokens))
    .map((row) => `<div class="blog-row">${row.map(renderPiece).join('')}</div>`)
    .join('\n');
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
