import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { buildPostHtml } from '../scripts/build-blog.js';
import { blogPlugin } from '../scripts/blog-plugin.js';
import {
  groupRows,
  parsePost,
  readPosts,
  renderBody,
  sortPosts,
  splitPieces,
} from '../scripts/blog-posts.js';
import { getPageKey } from '../src/pageLoaders.js';
import { getPageTitle, isKnownPath } from '../src/utils/routes.js';

const repositoryRoot = fileURLToPath(new URL('..', import.meta.url));
const write = (fields, body = '本文') => `---\n${fields}\n---\n\n${body}`;

describe('記事のファイル', () => {
  it('先頭の欄と本文を読む。Windowsの改行でも同じになる', () => {
    const source = write('title: "曲: その1"\ndate: 2026-12-28\ntags: 制作、日記, 音楽');
    const { post, body } = parsePost('first-post.md', source);
    expect(post).toMatchObject({ slug: 'first-post', title: '曲: その1', draft: false });
    expect(post.tags).toEqual(['制作', '日記', '音楽']);
    expect(body.trim()).toBe('本文');
    expect(parsePost('first-post.md', source.replaceAll('\n', '\r\n')).post).toEqual(post);
  });

  it.each([
    ['日本語.md', write('title: a\ndate: 2026-12-28'), 'ファイル名'],
    ['a.md', '本文だけ', '---'],
    ['a.md', write('date: 2026-12-28'), 'title'],
    ['a.md', write('title: a\ndate: 2026-02-31'), 'date'],
    ['a.md', write('title: a\ndate: 2026-12-28\ntitel: b'), 'titel'],
    ['a.md', write('title: a\ndate: 2026-12-28\ndraft: yes'), 'draft'],
  ])('書き間違いを、ファイル名と理由つきで止める: %s %#', (file, source, reason) => {
    expect(() => parsePost(file, source)).toThrow(`content/blog/${file}`);
    expect(() => parsePost(file, source)).toThrow(reason);
  });

  it('新しい順に並べる', () => {
    const posts = [
      { slug: 'b', date: '2026-01-02' },
      { slug: 'c', date: '2026-03-01' },
      { slug: 'a', date: '2026-01-02' },
    ];
    expect(sortPosts(posts).map(({ slug }) => slug)).toEqual(['c', 'a', 'b']);
  });

  it('リポジトリの記事は、すべて変換できる', async () => {
    const posts = await readPosts(repositoryRoot, { includeDrafts: true });
    expect(new Set(posts.map(({ slug }) => slug)).size).toBe(posts.length);
  });
});

describe('本文', () => {
  it('画像に大きさを書き込み、外部のリンクだけを新しいタブで開く', async () => {
    const html = await renderBody(
      repositoryRoot,
      'a.md',
      '![絵](/images/numunumu_icon.webp "説明")\n\n[中](/works) [外](https://note.com)',
    );
    expect(html).toMatch(
      /<img src="\/images\/numunumu_icon\.webp" alt="絵" width="\d+" height="\d+"/,
    );
    expect(html).toContain('説明</span>');
    expect(html).toContain('<a href="/works">中</a>');
    expect(html).toContain('<a href="https://note.com" target="_blank" rel="noopener noreferrer">');
  });

  it('文章・画像・引用を、1枚ずつの紙に分けて並べる', async () => {
    const photo = '![](/images/numunumu_icon.webp)';
    const html = await renderBody(
      repositoryRoot,
      'a.md',
      `はじめ\n\n続き\n\n${photo}\n\n> 引用\n\n## 見出し\n\n文\n\n### 小見出し\n\n文\n\n---\n\n最後 ${photo}`,
    );
    const rows = html
      .split('<div class="blog-row">')
      .slice(1)
      .map((row) => [...row.matchAll(/blog-piece-(\w+)/g)].map(([, kind]) => kind));
    expect(rows).toEqual([['text', 'photo'], ['note'], ['text'], ['text']]);
    expect(html).not.toContain('<hr');
    expect(groupRows([{ kind: 'photo' }, { kind: 'photo' }, { kind: 'photo' }])).toHaveLength(2);
  });

  it('見出しのすぐ下に画像があっても、見出しと文章は同じ紙に残る', () => {
    const image = { type: 'paragraph', raw: '', tokens: [{ type: 'image', raw: 'x' }] };
    const pieces = splitPieces([
      { type: 'heading', depth: 2 },
      image,
      { type: 'paragraph', raw: 'a', tokens: [{ type: 'text', raw: 'a' }] },
    ]);
    expect(pieces.map(({ kind, tokens }) => [kind, tokens.length])).toEqual([
      ['text', 2],
      ['photo', 1],
    ]);
  });

  it('表示できない画像を、ビルドの前に知らせる', async () => {
    const render = (body) => renderBody(repositoryRoot, 'a.md', body);
    await expect(render('![](https://example.com/a.png)')).rejects.toThrow('public/images/');
    await expect(render('![](/images/no-such-file.webp)')).rejects.toThrow('見つかりません');
  });
});

describe('下書きと公開', () => {
  let root;
  beforeEach(async () => {
    root = await mkdtemp(path.join(tmpdir(), 'blog-'));
    await mkdir(path.join(root, 'content/blog'), { recursive: true });
    const add = (name, fields) =>
      writeFile(path.join(root, `content/blog/${name}.md`), write(fields));
    await add('open', 'title: 公開\ndate: 2026-12-01');
    await add('secret-draft', 'title: 秘密\ndate: 2026-12-02\ndraft: true');
  });
  afterEach(() => rm(root, { recursive: true, force: true }));

  it('下書きは開発中だけ見え、公開用のビルドには名前も残らない', async () => {
    const read = async (command) => {
      const plugin = /** @type {any} */ (blogPlugin({ root }));
      plugin.config({}, { command });
      return (
        (await plugin.load('\0virtual:blog-titles')) + (await plugin.load('\0virtual:blog-posts'))
      );
    };
    expect(await read('serve')).toContain('secret-draft');
    const built = await read('build');
    expect(built).toContain('open');
    expect(built).not.toMatch(/secret-draft|秘密/);
  });
});

describe('記事のURL', () => {
  it('存在する記事だけを受け付ける', async () => {
    for (const { slug, title } of await readPosts(repositoryRoot, { includeDrafts: true })) {
      expect(isKnownPath(`/blog/${slug}`)).toBe(true);
      expect(getPageTitle(`/blog/${slug}`)).toBe(title);
      expect(getPageKey(`/blog/${slug}`)).toBe('blog');
    }
    expect(isKnownPath('/blog/unknown')).toBe(false);
  });

  it('記事ごとのHTMLに、タイトルと画像を入れる', async () => {
    const html = buildPostHtml(await readFile(path.join(repositoryRoot, 'index.html'), 'utf8'), {
      slug: 'a',
      title: '"夜" & $1',
      summary: '説明',
      cover: '/images/a.webp',
    });
    expect(html).toContain('<title>&quot;夜&quot; &amp; $1 | 三面相</title>');
    expect(html).toContain('property="og:title" content="&quot;夜&quot; &amp; $1 | 三面相"');
    expect(html).toContain('rel="canonical" href="https://sanmenso.com/blog/a"');
    expect(html).toContain('property="og:image" content="https://sanmenso.com/images/a.webp"');
    expect(html).toContain('property="og:type" content="article"');
    expect(html).toContain('property="og:description" content="説明"');
  });
});
