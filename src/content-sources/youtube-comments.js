// Reads a video's comments from the endpoint YouTube's own page uses, sorted
// both ways: "Top" for what most viewers thought, "Newest" for what people say
// now. By video ID, so nothing has to be scrolled into view and the previous
// video's comments can't leak in. `post(body)` returns the parsed response;
// the page-world script supplies it.
const PAGES_PER_SORT = 2; // 20 comments each

// First value stored under `key`, anywhere in a response.
function findFirst(node, key, accept = () => true) {
    if (!node || typeof node !== 'object') return undefined;
    for (const [k, v] of Object.entries(node)) {
        if (k === key && accept(v)) return v;
        const inner = findFirst(v, key, accept);
        if (inner !== undefined) return inner;
    }
    return undefined;
}

export function commentsIn(response) {
    const out = [];
    for (const m of response?.frameworkUpdates?.entityBatchUpdate?.mutations ?? []) {
        const c = m.payload?.commentEntityPayload;
        const text = c?.properties?.content?.content?.replace(/\s+/g, ' ').trim();
        if (!text || c.properties.replyLevel) continue;
        out.push({
            id: c.properties.commentId,
            author: c.author?.displayName ?? '',
            owner: !!c.author?.isCreator,
            when: c.properties.publishedTime ?? '',
            likes: c.toolbar?.likeCountNotliked ?? '',
            text,
        });
    }
    return out;
}

function nextPageToken(response) {
    for (const e of response?.onResponseReceivedEndpoints ?? []) {
        const items = (e.reloadContinuationItemsCommand ?? e.appendContinuationItemsAction)?.continuationItems;
        const token = items?.at(-1)?.continuationItemRenderer?.continuationEndpoint?.continuationCommand?.token;
        if (token) return token;
    }
    return null;
}

async function withMorePages(post, first) {
    const comments = commentsIn(first);
    let token = nextPageToken(first);
    for (let page = 1; page < PAGES_PER_SORT && token; page++) {
        const response = await post({ continuation: token }).catch(() => null); // keep what we have
        comments.push(...commentsIn(response));
        token = nextPageToken(response);
    }
    return comments;
}

export async function fetchComments(videoId, post) {
    const watch = await post({ videoId });
    const section = findFirst(watch, 'itemSectionRenderer', (s) => s?.sectionIdentifier === 'comment-item-section');
    const token = findFirst(section, 'token');
    if (!token) return { top: [], latest: [] }; // comments are turned off

    const first = await post({ continuation: token });
    // [Top, Newest]: by position, since the titles are translated.
    const newest = findFirst(first, 'sortFilterSubMenuRenderer')?.subMenuItems?.[1]
        ?.serviceEndpoint?.continuationCommand?.token;
    const [top, latest] = await Promise.all([
        withMorePages(post, first),
        newest ? post({ continuation: newest }).then((r) => withMorePages(post, r)).catch(() => []) : [],
    ]);
    const seen = new Set(top.map((c) => c.id));
    return { top, latest: latest.filter((c) => !seen.has(c.id)) };
}
