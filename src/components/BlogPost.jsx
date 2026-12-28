import React, { Suspense } from 'react';
import { Helmet } from 'react-helmet-async';
import { NUMUNUMU_TEXT, useNumunumu } from '../NumunumuContext';
import { formatDate, getPaper, handleBlogLink } from '../utils/blog';
import { lazyWithReload } from '../utils/lazyWithReload';

const bodies = new Map();

/** 本文は、開いた記事のぶんだけ読み込む。中身は自分のリポジトリの記事をビルド時に変換したもの。 */
const getBody = ({ slug, load }) => {
    if (!bodies.has(slug)) {
        bodies.set(slug, lazyWithReload(async () => {
            const { default: html } = await load();
            return { default: () => <div className="blog-body" dangerouslySetInnerHTML={{ __html: html }} /> };
        }));
    }
    return bodies.get(slug);
};

const Neighbor = ({ post, order, label, onNavigate }) => {
    const { isNumunumuMode } = useNumunumu();
    const path = `/blog/${post.slug}`;

    return (
        <a
            href={path}
            onClick={(event) => handleBlogLink(event, path, onNavigate)}
            className="blog-paper blog-neighbor"
            style={getPaper(order)}
        >
            <span className="blog-pin" aria-hidden="true" />
            <span className="blog-neighbor-label">{label}</span>
            <span className="blog-neighbor-title">{isNumunumuMode ? NUMUNUMU_TEXT : post.title}</span>
        </a>
    );
};

const BlogPost = ({ post, order, newer, older, onNavigate }) => {
    const { isNumunumuMode } = useNumunumu();
    const Body = getBody(post);

    return (
        <div className="blog-board blog-board-post">
            <Helmet>
                <meta property="og:url" content={`https://sanmenso.com/blog/${post.slug}`} />
                <meta property="og:type" content="article" />
                {post.summary && <meta name="description" content={post.summary} />}
                {post.summary && <meta property="og:description" content={post.summary} />}
                {post.summary && <meta name="twitter:description" content={post.summary} />}
            </Helmet>
            <a href="/blog" className="blog-back" onClick={(event) => handleBlogLink(event, '/blog', onNavigate)}>
                <span aria-hidden="true">←</span> {isNumunumuMode ? NUMUNUMU_TEXT : '掲示板へ戻る'}
            </a>
            <article className="blog-sheet">
                <span className="blog-pin" aria-hidden="true" />
                <header className="blog-sheet-header">
                    <p className="blog-paper-date">
                        <time dateTime={post.date}>{formatDate(post.date)}</time>
                        {post.draft && <span className="blog-draft">下書き</span>}
                    </p>
                    <h1>{isNumunumuMode ? NUMUNUMU_TEXT : post.title}</h1>
                    {post.tags.length > 0 && !isNumunumuMode && (
                        <p className="blog-tags">
                            {post.tags.map((tag) => <span key={tag}>{tag}</span>)}
                        </p>
                    )}
                </header>
                {post.cover && <img className="blog-sheet-cover" src={post.cover} alt="" />}
                {isNumunumuMode ? (
                    <div className="blog-body"><p>{NUMUNUMU_TEXT}</p></div>
                ) : (
                    <Suspense fallback={<p className="blog-loading" role="status">読み込んでいます…</p>}>
                        <Body />
                    </Suspense>
                )}
            </article>
            {(newer || older) && (
                <nav className="blog-neighbors" aria-label="前後の記事">
                    {newer && <Neighbor post={newer} order={order + 1} label="新しい記事" onNavigate={onNavigate} />}
                    {older && <Neighbor post={older} order={order - 1} label="前の記事" onNavigate={onNavigate} />}
                </nav>
            )}
        </div>
    );
};

export default BlogPost;
