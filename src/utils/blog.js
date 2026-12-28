const PAPER_COLORS = ['#ffffff', '#FFD700', '#7DEBFF', '#FFB3D4'];

export const formatDate = (date) => date.replaceAll('-', '.');

/** 紙の色と傾き。いちばん古い記事を0とした順番から決めるので、記事が増えても前の紙は変わらない。 */
export const getPaper = (order) => {
    const tilt = 0.6 + ((order * 3) % 5) * 0.35;
    return {
        '--paper': PAPER_COLORS[order % PAPER_COLORS.length],
        '--tilt': `${order % 2 ? tilt : -tilt}deg`,
    };
};

/** ふつうのクリックはサイト内の移動にし、新しいタブで開く操作はブラウザに任せる。 */
export const handleBlogLink = (event, path, onNavigate) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    onNavigate(path);
};
