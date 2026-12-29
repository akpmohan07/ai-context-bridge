// Which popup control belongs to the page you're on (#42). Pure: takes the
// active tab's URL.
//   section: moved to the top of the popup (null: keep the default order)
//   control: id of the setting to bring into view and highlight
const PAGES = [
    { host: 'claude.ai',         section: 'claude',  control: 'claudeTimerEnabled' },
    { host: 'chatgpt.com',       section: 'chatgpt', control: 'chatgptEnabled' },
    { host: 'gemini.google.com', section: 'gemini',  control: 'geminiTimerEnabled' },
    { host: 'reddit.com',        section: 'sources', control: 'redditEnabled' },
    { host: 'medium.com',        section: 'sources', control: 'mediumEnabled' },
    { host: 'youtube.com',       section: 'sources', control: 'youtubeEnabled' },
    { host: 'inoreader.com',     section: null,      control: 'worthItEnabled' },
];
const NONE = { section: null, control: null };

export function pageControl(url) {
    let host;
    try { host = new URL(url).hostname; } catch { return NONE; }
    const page = PAGES.find(p => host === p.host || host.endsWith(`.${p.host}`));
    return page ? { section: page.section, control: page.control } : NONE;
}
