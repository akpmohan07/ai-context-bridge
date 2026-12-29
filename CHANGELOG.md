# Changelog

All notable changes to this project are documented here. Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versioning follows [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added
- **YouTube → Open in AI** ([#44](https://github.com/akpmohan07/ai-context-bridge/issues/44)): a button next to Like on video pages sends the title, description, timestamped transcript, and top and latest comments to Claude, ChatGPT, Gemini or the clipboard. A **YouTube** toggle in the popup turns it off.
- **Right-click selected text → AI** on any page ([#23](https://github.com/akpmohan07/ai-context-bridge/issues/23)): **Open selection in AI** sends it to Claude, ChatGPT or Gemini, or copies it, with the page's title and address. New permissions, neither of which shows an install warning: `contextMenus` and `activeTab` (access to a page only when you use the menu on it).
- The popup highlights the setting for the page you're on ([#42](https://github.com/akpmohan07/ai-context-bridge/issues/42)).

### Fixed
- Firefox: handoffs, popup settings and background features now work. They failed because Firefox's `chrome.*` calls return no promises ([#46](https://github.com/akpmohan07/ai-context-bridge/issues/46)).
- Usage: after a mid-week limit reset, past days keep what was used on them, and finished weeks and efficiency count usage from before the reset ([#43](https://github.com/akpmohan07/ai-context-bridge/issues/43)).

## [2.1.0] - 2026-12-01

### Added
- **Claude unused capacity** in the popup ([#27](https://github.com/akpmohan07/ai-context-bridge/issues/27)): rings for the current 5-hour session and the week, a used vs. unused bar for the week, a column per day, when each resets, a **History** toggle with week chips to open past weeks (and how much of each expired), and an **efficiency** score, the average share of the weekly limit used over the last 6 finished weeks. Read in the background every 5 minutes from the same endpoint as claude.ai's Settings → Usage page, so Claude Code, desktop and mobile usage count too. Stored only on the device; a **Usage Tracking** toggle turns it off.
- **Second Viewer link** for YouTube and Netflix ([#36](https://github.com/akpmohan07/ai-context-bridge/issues/36), [#40](https://github.com/akpmohan07/ai-context-bridge/issues/40)): when the Second Viewer app is running on the same computer, it can read the playing video's title, position, captions or subtitles and a frame, and pause, play or seek it, over a local WebSocket (`ws://127.0.0.1:8781`). Does nothing if the app isn't running.
- **Worth it?** video scores ([#39](https://github.com/akpmohan07/ai-context-bridge/issues/39)), optional and off by default: Watch/Skip badges on YouTube videos in Inoreader, and a **Score this video** button on YouTube watch pages. Scores come from a separate companion program you install yourself (`companion/worth-it/`), reached through native messaging.
- New permissions: `alarms`, `scripting`; host permissions for `https://claude.ai/*`, `https://www.youtube.com/*`, `https://www.netflix.com/*` and `http://127.0.0.1/*`. Optional, asked only when you turn on Worth it?: `nativeMessaging` and Inoreader.

### Changed
- Three Second Viewer files ported from [asbplayer](https://github.com/asbplayer/asbplayer) are AGPL-3.0 (see README, License); builds that include them are distributed under AGPL-3.0, source on GitHub.
- `PRIVACY.md` covers usage tracking, the Second Viewer link and Worth it?.

### Fixed
- Copy for AI shows a copy icon instead of a navigation arrow ([#29](https://github.com/akpmohan07/ai-context-bridge/issues/29)).

### Testing
- 224 unit tests; CI's `unit` job (tests plus coverage floors) is now the required merge gate ([#37](https://github.com/akpmohan07/ai-context-bridge/issues/37)).
- The ChatGPT handoff E2E moved to the connected tier, because chatgpt.com now asks logged-out visitors to log in; CI-tier E2E is green again ([#31](https://github.com/akpmohan07/ai-context-bridge/issues/31)).

## [2.0.0] - 2026-09-11: first release of the WXT rewrite

A full rewrite onto [WXT](https://wxt.dev), built for feature parity and stability across all three destinations rather than new features. See [`docs/key-engineering-decisions/`](docs/key-engineering-decisions/) for write-ups of the harder problems this cycle solved.

### Added
- **Gemini support** across the board: Reddit/Medium → Gemini handoff, and Gemini Time Awareness (record-only, see [ADR-2](docs/key-engineering-decisions/ADR-2-platform-api-timing.md)).
- **Per-platform, per-feature settings**: Time Awareness, Ambient Sounds, the ChatGPT Assistant Button, and each source can now be toggled independently, replacing one global switch.
- Popup redesigned: tinted per-platform section bands, Sources grouped last, and the section for whatever site you're currently on surfaces first.
- `CHANGELOG.md` and `docs/key-engineering-decisions/` (5 ADRs).
- A `release` GitHub Actions workflow wired to `wxt submit`, submitting to **Chrome Web Store, Edge Add-ons, and Firefox Add-ons (AMO)** all in one command.
- New scripts: `npm run submit`, `npm run submit:init`, `npm run zip:firefox`.

### Changed
- **Content handoff rebuilt**: content now travels through `chrome.storage.local` with a one-time id in the URL fragment instead of a `?q=`/`?prompt=` query string (see [ADR-1](docs/key-engineering-decisions/ADR-1-handoff-transport.md)).
- Fixes an `HTTP 414` on large Reddit/Medium threads and a cross-tab payload collision.
- Reddit extraction reads the rendered `<shreddit-post>`/`<shreddit-comment>` DOM instead of the `.json` API, which had become 403/throttled for anonymous requests.
- Composer injection unified across Claude (contenteditable), Gemini (Quill), and ChatGPT's logged-out React `<textarea>`: one code path, one poll/retry loop (see [ADR-5](docs/key-engineering-decisions/ADR-5-composer-injection.md)).
- Entire codebase migrated to WXT (`entrypoints/` + `src/**`); `manifest.json` is now generated, not hand-edited.

### Fixed
- Sub-minute gaps in Time Awareness no longer render `0 min since last message`.
- A brand-new chat's second message no longer misreads as "no prior message" (the send timestamp now carries over to the just-assigned conversation id).
- Claude's "use caution, this may have been AI-generated" interstitial no longer stalls a handoff: the composer poll extended to ~15s with a focus requirement.

### Testing
- 77 unit tests (up from ~50), functional-core/imperative-shell split.
- Two-tier E2E: a CI-gating tier with no login, and a "connected" tier (`connectOverCDP` into a real, signed-in Chrome) for Reddit and each platform's authenticated flows (see [ADR-3](docs/key-engineering-decisions/ADR-3-testing-strategy.md)).

[Unreleased]: https://github.com/akpmohan07/ai-context-bridge/compare/v2.1.0...HEAD
[2.1.0]: https://github.com/akpmohan07/ai-context-bridge/compare/v2.0.0...v2.1.0
[2.0.0]: https://github.com/akpmohan07/ai-context-bridge/releases/tag/v2.0.0
