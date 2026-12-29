# Privacy Policy

AI Context Bridge is built around one principle: everything happens locally in your browser, on your device. There is no server operated by this extension's developer, so there is nowhere for your data to go except your own browser and the AI chat tab you choose to open.

## What the extension reads, and when

- The content of the current page (a Reddit thread, a Medium article, a YouTube video's details, transcript and comments, or a ChatGPT conversation), **only when you click a button the extension has added to that page**. It never reads page content automatically or in the background.
- Text you've selected on any page, **only when you right-click it and pick an AI or Copy for AI** from the extension's menu. The page's title and address (without its query string) go with it, so the AI knows where the text came from.
- The currently active tab's URL, only to decide which supported site you're on and to order the settings popup so the platform you're using appears first and its setting is highlighted.
- The completion of one specific ChatGPT network request (`https://chatgpt.com/backend-api/f/conversation`), for the Summarize and Continue / Get Claude's Opinion features. Only the request's completion is observed, never its contents.
- Your Claude usage numbers, for the unused-capacity view in the popup. Every 5 minutes, and when you open claude.ai or the popup, the extension asks claude.ai for the same usage percentages its own Settings → Usage page shows (`https://claude.ai/api/organizations/{id}/usage`), using your existing claude.ai login in this browser. It reads only the weekly and 5-hour session usage percentages and when each resets, never your chats, files or account details. Only the latest session percentage is kept; it has no history. Turn off **Usage Tracking** in the popup to stop these reads; numbers already stored stay on the device.

- **Second Viewer link (YouTube and Netflix).** When a YouTube or Netflix tab is open, the extension tries to connect to the Second Viewer app on your own computer (`ws://127.0.0.1:8781`). If that app isn't running, nothing happens. If it is, the app can ask for the playing video's title, position, captions or subtitles and a frame of the video, and can pause, play or seek it. This data goes only to that app on your computer, never over the internet by the extension.
- **Optional, off by default: Worth it? on Inoreader and YouTube.** Each has a separate popup toggle and asks only for that site's access plus native messaging. On Inoreader, the extension reads YouTube video IDs shown in the feed and looks up their saved scores. On a YouTube watch page, it reads the open video's ID and can start scoring it when you click **Score this video**. IDs go to the companion program on your computer; the extension itself sends nothing elsewhere. The companion is separate, optional software you install yourself (see `companion/worth-it/README.md` for what it sends and where).

Page content is used for exactly one purpose: handing it off to an AI chat you choose (Claude, ChatGPT, or Gemini), by opening a new tab to that AI and inserting the content into its message box. Usage numbers are used only to draw the usage view in the popup.

## What is stored, and where

- **Browser sync storage**: your own feature toggles (which platforms and features are enabled). Synced by your browser across your own signed-in devices, never accessible to anyone else.
- **Browser local storage**: three things. First, a short-lived handoff payload, the content you're sending to an AI, which is deleted automatically the moment the destination tab reads it, or after 60 seconds if it's never read. Second, a small cache of per-conversation "last message" timestamps, used only to power the Time Awareness feature. Third, your Claude usage history: the weekly usage percentage per week and per day, the times it was read, and your Claude organization id (to keep separate accounts apart). It stays on your device and is removed when you uninstall the extension.

## What this extension does not do

- Operate a server, collect analytics, or use any tracking or telemetry.
- Collect, transmit, or sell personal information, browsing history, keystrokes, or account credentials.
- Access any site beyond the ones it's built for (Reddit, Medium, ChatGPT, Claude.ai, Gemini, YouTube, Netflix, the Second Viewer app on your own computer, and Inoreader only if you turn on its Worth it? toggle). The one exception is right-clicking selected text: your browser then gives the extension access to that one page, only because you clicked. No broad host permission is requested.
- Share data with any third party, for any purpose.

## Source code

This extension is open source. Every line of what it does is readable at [github.com/akpmohan07/ai-context-bridge](https://github.com/akpmohan07/ai-context-bridge).

## Contact

Questions about this policy: akpmohan07@gmail.com
