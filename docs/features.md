# Features

Full feature catalog. See [ARCHITECTURE.md](../ARCHITECTURE.md) for architecture,
[README.md](../README.md) for the user-facing summary.

## Shipped

| Feature | Source | AI Platform | Type |
|---|---|---|---|
| Reddit thread → Claude | Reddit | Claude | Feature |
| Reddit thread → ChatGPT | Reddit | ChatGPT | Feature |
| Reddit thread → Gemini | Reddit | Gemini | Feature |
| Reddit thread → Clipboard | Reddit | N/A | Feature |
| Medium article → Claude | Medium | Claude | Feature |
| Medium article → ChatGPT | Medium | ChatGPT | Feature |
| Medium article → Gemini | Medium | Gemini | Feature |
| Medium article → Clipboard | Medium | N/A | Feature |
| YouTube video → Claude | YouTube | Claude | Feature |
| YouTube video → ChatGPT | YouTube | ChatGPT | Feature |
| YouTube video → Gemini | YouTube | Gemini | Feature |
| YouTube video → Clipboard | YouTube | N/A | Feature |
| Selected text → Claude / ChatGPT / Gemini / Clipboard (right-click) | Any page | All | Feature |
| ChatGPT: Summarize and Continue | ChatGPT | ChatGPT | Feature |
| ChatGPT: Get Claude's Opinion | ChatGPT | Claude | Feature |
| ChatGPT: Time Awareness | ChatGPT | N/A | Feature |
| Gemini: Time Awareness | Gemini | N/A | Feature |
| Handoff: storage.local + composer insert (all destinations) | Core | N/A | Feature |
| Claude: Time Awareness | N/A | Claude | Feature |
| Claude: Presence (ambient sound) | N/A | Claude | Feature |
| Claude: Default Model preference | N/A | Claude | Feature |
| Claude: Unused capacity (weekly usage, day strip, week history, efficiency) | N/A | Claude | Feature |
| Second Viewer link: YouTube (state, controls, frame, captions) | YouTube | Second Viewer app | Feature |
| Second Viewer link: Netflix (state, controls, subtitles) | Netflix | Second Viewer app | Feature |
| Worth it?: Inoreader badges + YouTube "Score this video" (optional, companion app) | Inoreader / YouTube | N/A | Feature |
| Popup: feature toggles | Core | N/A | Feature |
| Popup: highlights the current page's setting | Core | N/A | Feature |
| Core content pipeline (schema/budget/formatter) | Core | N/A | Feature |

## Test infrastructure (shipped)

| Item | Source | AI Platform | Type |
|---|---|---|---|
| Vitest unit suite (L1, 133 tests) | Testing | N/A | Test |
| Playwright E2E scaffold | Testing | N/A | Test |
| Medium E2E (3 destinations) | Testing | N/A | Test |
| ChatGPT E2E (guest mode) | Testing | N/A | Test |
| CI wiring | Testing | N/A | Test |
| Reddit E2E (3 destinations, connected/manual-local) | Reddit | N/A | Test |
| Claude E2E: real handoff + Time Awareness + Presence | N/A | Claude | Test |
| Claude E2E: Presence state machine | N/A | Claude | Test |
| Claude E2E: claudeTimerEnabled gating | N/A | Claude | Test |
| Gemini E2E: Time Awareness branches (manual-local) | N/A | Gemini | Test |
| Gemini E2E: large-content handoff (manual-local) | N/A | Gemini | Test |

## Planned / open

Tracked as [GitHub Issues](https://github.com/akpmohan07/ai-context-bridge/issues)
on the [Project board](https://github.com/users/akpmohan07/projects/5) —
not duplicated here to avoid two sources of truth for in-flight work.
