import React from 'react';
import { useParams } from 'react-router-dom';
import POSTS from 'virtual:blog-posts';
import { NUMUNUMU_SHORT_TEXT, NUMUNUMU_TEXT, useNumunumu } from '../NumunumuContext';
import BlogPost from '../components/BlogPost';
import { formatDate, getPaper, handleBlogLink } from '../utils/blog';
import './Blog.css';

const BlogPaper = ({ post, index, isLatest, onNavigate }) => {
    const { isNumunumuMode } = useNumunumu();
    const path = `/blog/${post.slug}`;

    return (
        <li className={isLatest ? 'blog-slot blog-slot-latest' : 'blog-slot'} style={{ '--order': index }}>
            <a
                href={path}
                onClick={(event) => handleBlogLink(event, path, onNavigate)}
                className="blog-paper"
                style={getPaper(POSTS.length - 1 - index)}
            >
                <span className="blog-pin" aria-hidden="true" />
                {post.cover && (
                    <img className="blog-paper-cover" src={post.cover} alt="" loading={isLatest ? undefined : 'lazy'} decoding="async" />
                )}
                <span className="blog-paper-text">
                    <span className="blog-paper-date">
                        <time dateTime={post.date}>{formatDate(post.date)}</time>
                        {isLatest && <span className="blog-stamp">{isNumunumuMode ? NUMUNUMU_SHORT_TEXT : '最新'}</span>}
                        {post.draft && <span className="blog-draft">下書き</span>}
                    </span>
                    <h2 className="blog-paper-title">{isNumunumuMode ? NUMUNUMU_TEXT : post.title}</h2>
                    {post.summary && (
                        <span className="blog-paper-summary">{isNumunumuMode ? NUMUNUMU_TEXT : post.summary}</span>
                    )}
                    {post.tags.length > 0 && !isNumunumuMode && (
                        <span className="blog-tags">
                            {post.tags.map((tag) => <span key={tag}>{tag}</span>)}
                        </span>
                    )}
                </span>
            </a>
        </li>
    );
};

const BlogBoard = ({ onNavigate }) => {
    const { isNumunumuMode } = useNumunumu();
    const heading = isNumunumuMode ? 'ぬむぬむ' : 'BLOG';

    return (
        <div className="blog-board">
            <header className="blog-heading">
                <h1 aria-label={isNumunumuMode ? NUMUNUMU_TEXT : 'BLOG'}>
                    {[...heading].map((letter, index) => (
                        <span key={index} className="blog-letter" aria-hidden="true">
                            <span className="blog-pin" />
                            {letter}
                        </span>
                    ))}
                </h1>
                <p>{isNumunumuMode ? NUMUNUMU_TEXT : '三面相が書いたものを、貼っておく掲示板。'}</p>
            </header>
            {POSTS.length > 0 ? (
                <ul className="blog-papers">
                    {POSTS.map((post, index) => (
                        <BlogPaper key={post.slug} post={post} index={index} isLatest={index === 0} onNavigate={onNavigate} />
                    ))}
                </ul>
            ) : (
                <p className="blog-empty">
                    <span className="blog-pin" aria-hidden="true" />
                    {isNumunumuMode ? NUMUNUMU_TEXT : 'まだ何も貼ってありません。'}
                </p>
            )}
        </div>
    );
};

const BlogPage = ({ onNavigate }) => {
    const { slug } = useParams();
    const index = POSTS.findIndex((post) => post.slug === slug);

    return (
        <div className="blog">
            {index < 0 ? (
                <BlogBoard onNavigate={onNavigate} />
            ) : (
                <BlogPost post={POSTS[index]} order={POSTS.length - 1 - index} newer={POSTS[index - 1]} older={POSTS[index + 1]} onNavigate={onNavigate} />
            )}
        </div>
    );
};

export default BlogPage;
