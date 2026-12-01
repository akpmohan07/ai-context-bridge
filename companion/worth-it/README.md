# Worth it? companion (macOS)

Scores long YouTube videos **before you watch** (#39, design on #35). Each video is scored
once with your own `claude -p` and stored in `~/.worth-it/scores.json`. The extension
shows the number as a badge on Inoreader's YouTube cards.

```
nightly batch / CLI ──► yt-dlp + SponsorBlock/DeArrow ──► claude -p ──► ~/.worth-it/scores.json
                                                                          │
Inoreader page ◄── extension ◄── native messaging host (read-only) ◄──────┘
```

**Score:** the model rates narrative, promise kept, minutes of real content and comment
stances against fixed anchors; `src/worth-it/score.js` combines them into 0–100.
**≥ 50 = Watch**, below = Skip. Inoreader cards show the verdict, profile fit and
the video's payoff at a glance; hover for the reason and score breakdown. Fit is
separate from the Watch/Skip score and uses the optional viewer profile.
On a YouTube watch page, **Score this video** runs the scorer for that video;
**Score again** refreshes an existing record with the latest rubric.

## Setup

Needs `node`, `yt-dlp` and a logged-in `claude` CLI.

1. **Feeds:** export OPML from Inoreader (Preferences → Import/Export) to
   `~/.worth-it/feeds.opml`. Channel feeds are switched to long-form-only (`UULF`) automatically.
2. **Profile (optional):** copy `profile.example.md` to `~/.worth-it/profile.md` and edit it.
3. **Native host:** `companion/worth-it/install-host.sh <extension-id>`. The ID is on
   `chrome://extensions`; unpacked and store copies differ, so pass each one you use.
4. **Nightly batch:** `companion/worth-it/install-batch.sh` (03:30, up to 20 videos,
   log in `~/.worth-it/batch.log`). `--remove` unschedules it.
5. In the extension popup, turn on **Worth it? on Inoreader** for feed badges, or
   **Worth it? on YouTube** to score the open video on demand. Allow the requested
   site access for each feature you enable.

## Commands

```bash
node companion/worth-it/worth-it.mjs score <url|id>... [--force]
node companion/worth-it/worth-it.mjs list
node companion/worth-it/worth-it.mjs show <url|id>
node companion/worth-it/worth-it.mjs batch [--limit 20] [--days 3]
```

## What leaves your Mac

The video ID goes to YouTube (via yt-dlp) and to SponsorBlock/DeArrow (crowd data).
The transcript, comments and your profile go to Claude through your own `claude` login.
The extension itself only talks to the local host and sends nothing anywhere.
