# AI Context Bridge

> One click carries full context into your AI chat, no copy-paste, and adds what it's missing, like a sense of time, and more.

<a href="https://opensource.org/licenses/Apache-2.0" target="_blank">![License: Apache 2.0](https://img.shields.io/badge/License-Apache%202.0-blue.svg)</a>
<a href="https://deepwiki.com/akpmohan07/ai-context-bridge" target="_blank">![Ask DeepWiki](docs/assets/deepwiki-badge.svg)</a>
<a href="https://chromewebstore.google.com/detail/ai-context-bridge/kjgmboacclalfjgcmooplnpimjalikfo" target="_blank">![Chrome Extension](https://img.shields.io/badge/Chrome_Extension-v2.1.0-green)</a>
<a href="https://microsoftedge.microsoft.com/addons/detail/jfnfbefcfahohimpnbelabdbohimlmfi" target="_blank">![Edge Add-on](https://img.shields.io/badge/Edge_Add--on-v2.1.0-blue)</a>
<a href="https://addons.mozilla.org/en-US/firefox/addon/ai-context-bridge/" target="_blank">![Firefox Add-on](https://img.shields.io/badge/Firefox_Add--on-v2.1.0-orange)</a>

**Roadmap:** [Next Release](https://github.com/users/akpmohan07/projects/5/views/3?sliceBy%5Bvalue%5D=v2.1.0) · [Future Release](https://github.com/users/akpmohan07/projects/5/views/3?sliceBy%5Bvalue%5D=type%3Aidea)

## Screenshots

| Reddit | Medium |
|--------|--------|
| ![Reddit](assets/screenshots/Reddit_final.png) | ![Medium](assets/screenshots/Medium_final.png) |

| ChatGPT | Claude.ai |
|---------|-----------|
| ![ChatGPT](assets/screenshots/ChatGpt_final.png) | ![Claude](assets/screenshots/Claude_final.png) |

| Popup |
|-------|
| ![Popup](assets/screenshots/Popup.png) |

## What it does

AI Context Bridge is a Chrome extension that bridges content from the web into your AI conversations, without copy-pasting.

**Sources → Destinations:**
- Reddit thread → Claude, ChatGPT, Gemini, or clipboard
- Medium article → Claude, ChatGPT, Gemini, or clipboard
- YouTube video (with transcript) → Claude, ChatGPT, Gemini, or clipboard
- Selected text on any page (right-click) → Claude, ChatGPT, Gemini, or clipboard
- ChatGPT conversation → Claude (summarize & continue, or get a second opinion)

**On-platform extras:**
- **Time Awareness** on Claude, ChatGPT *and* Gemini: prepends a time-context
  tag when it's the first message of a chat or there's been a 30+ minute gap
- **Ambient sounds** (Claude.ai): subtle audio presence during conversations
- **Default Model** (Claude.ai): pick the model handoffs open in
- **Unused capacity** (Claude.ai): how much of your weekly Claude limit you've
  used vs. will let expire, day by day, with past weeks and an efficiency average

**Video extras:**
- **Second Viewer link** (YouTube, Netflix): lets the Second Viewer app on your
  computer follow, pause and seek the video and read its captions
- **Worth it?** (optional): Watch/Skip scores on YouTube videos in Inoreader and
  on YouTube watch pages, from a companion program you install yourself

## Installation

**Chrome Web Store (recommended):**
<a href="https://chromewebstore.google.com/detail/ai-context-bridge/kjgmboacclalfjgcmooplnpimjalikfo" target="_blank">Install AI Context Bridge</a>

**Edge Add-ons:**
<a href="https://microsoftedge.microsoft.com/addons/detail/jfnfbefcfahohimpnbelabdbohimlmfi" target="_blank">Install AI Context Bridge</a>

**Firefox Add-ons:**
<a href="https://addons.mozilla.org/en-US/firefox/addon/ai-context-bridge/" target="_blank">Install AI Context Bridge</a>

**Manual:**
1. Clone the repo, `npm install`, `npm run build`
2. Open `chrome://extensions/` → enable Developer mode
3. Click "Load unpacked" → select `.output/chrome-mv3/`

## Features

Full catalog: [docs/features.md](docs/features.md).

### Sources

**Reddit**
An "Open in AI ▼" button appears on any Reddit thread. Click to choose:
- Open in Claude: sends the full thread with top comments
- Open in ChatGPT: same, opens in ChatGPT
- Open in Gemini: same, opens in Gemini
- Copy for AI: copies formatted context to clipboard

**Medium**
Same dropdown appears on any Medium article, with the same four destinations.

**YouTube**
**Open in AI** sits next to Like on any video page. It sends the video's details, transcript (up to about 3 hours), and its top and latest comments.

**Any page**
Select text, right-click and choose **Open selection in AI**, then Claude, ChatGPT, Gemini or Copy for AI. The page's title and address go with it.

### ChatGPT

A floating **Assistant Button** appears on ChatGPT conversations (toggle in the popup):
- **Summarize and Continue**: asks ChatGPT to summarize the conversation, then opens a new ChatGPT chat with that summary pre-loaded
- **Get Claude's Opinion**: sends the conversation to Claude for a second take

**Time Awareness**: prepends a time-context tag to your message when it's the first message in a new chat, or there's been a 30+ minute gap. Toggle in the popup.

### Gemini

**Time Awareness**: same behavior as ChatGPT's, but record-only (no history
seed). The first message in a chat started on another device shows a bare
timestamp rather than the gap; it self-heals on the next send. Toggle in the popup.

### Claude.ai

**Ambient Sounds (Presence)**: plays subtle background audio (breath on send, hum while generating, chime on reply). Toggle in the popup.

**Time Awareness**: same behavior as ChatGPT's. A time-context tag on the first message or after a real gap. Toggle in the popup.

**Default Model**: pick a model in the popup to use whenever content is handed off to Claude from Reddit, Medium, or ChatGPT.

**Unused capacity**: Claude shows how much of your weekly limit you've used; the popup shows what you're leaving unused before it resets. Two rings show the current 5-hour session and the week, a bar splits the week into used and unused, a column per day shows when the usage happened, and **History** opens a row of week chips (`15 – 22 Nov`, `8 – 15 Nov`, …) for past weeks and how much of each expired. **Efficiency** is the average share of the weekly limit you used over your last 6 finished weeks. Usage is read in the background every 5 minutes, so it covers Claude Code, the desktop app and mobile too, not just claude.ai tabs. A day shows `–` when no reading happened that day (browser closed or logged out); usage from such gaps counts toward the week but isn't put on a day. The **Usage Tracking** toggle under it turns the background reads off.

### Video

**Second Viewer link**: when the Second Viewer app is running on the same computer, it connects over a local WebSocket (`ws://127.0.0.1:8781`) and can read the playing YouTube or Netflix video's title, position, captions or subtitles and a frame, and pause, play or seek it. Nothing happens when the app isn't running.

**Worth it?** (off by default): turn on **Worth it? on Inoreader** or **on YouTube** in the popup. Inoreader shows a Watch/Skip score badge on each scored YouTube video; YouTube watch pages get a **Score this video** button. Scores come from the companion in [`companion/worth-it/`](companion/worth-it/README.md), which you install yourself; the extension reaches it through native messaging.

## Privacy

All processing is local. The extension reads page content only when you click a button or its right-click menu. To show your unused Claude capacity, it also checks your Claude usage in the background: it reads the same usage numbers as claude.ai's own settings page, using your existing login. It never reads your chats, and stores only usage percentages and times on your device. No data is sent to any other server. No tracking.

## Architecture

Built with [WXT](https://wxt.dev). `manifest.json` is generated from
`wxt.config.ts` + each entrypoint.

```
ai-context-bridge/
├── wxt.config.ts                  # manifest name/permissions/icons
├── entrypoints/
│   ├── background.js              # service worker: ChatGPT API response listener
│   ├── claude.content.js          # claude.ai: auto-send, Presence, Time Awareness, model catalog
│   ├── chatgpt.content.js         # chatgpt.com: floating button, Time Awareness
│   ├── gemini.content.js          # gemini.google.com: handoff insert, Time Awareness
│   ├── reddit.content.js          # reddit.com: menu injection
│   ├── medium.content.js          # medium.com: menu injection
│   └── popup/                     # index.html / main.js / style.css
└── src/
    ├── core/                      # schema, budget trimmer, formatter, defaults
    ├── ai-platforms/              # claude.js, chatgpt.js, gemini.js, registry.js
    ├── content-sources/           # reddit.js, medium.js
    ├── ui/                        # theme.js, floating-button.js, menu-injector.js
    ├── presence/                  # ambient sound state machine
    └── time/                      # message-timer.js, time-logic.js
```

- <a href="ARCHITECTURE.md" target="_blank">ARCHITECTURE.md</a>: full details and the contribution guide
- <a href="docs/key-engineering-decisions" target="_blank">docs/key-engineering-decisions</a>: write-ups (lightweight ADRs) of the harder problems this project solved, including the backend-less content handoff and reverse-engineering each platform's timing API

## Contributing

1. Fork the repo, `npm install`
2. `npm run dev` (HMR) or edit + `npm run build`
3. `npm test` for unit tests; `npm run test:e2e` for Playwright
4. Reload the extension in `chrome://extensions/` to test a production build
5. Submit a pull request

## License

Apache 2.0. See <a href="LICENSE" target="_blank">LICENSE</a>.

**Exception:** three Second Viewer files contain code ported from
[asbplayer](https://github.com/asbplayer/asbplayer) and stay under
**AGPL-3.0**, as their headers say: `src/second-viewer/youtube-captions.js`,
`src/second-viewer/netflix-data.js` and `entrypoints/netflix-main.content.js`. Builds that include it (including the store
builds from v2.1.0) are distributed under AGPL-3.0 as a whole, with full source
in this repository.

---

Made with ❤️ for the AI community

Product Engineer: <a href="https://www.linkedin.com/in/mohankumarsm/" target="_blank">Mohan</a> · Developer: <a href="https://github.com/claude" target="_blank">Claude Code</a> · <a href="https://github.com/akpmohan07/ai-context-bridge/issues" target="_blank">GitHub Issues</a>
