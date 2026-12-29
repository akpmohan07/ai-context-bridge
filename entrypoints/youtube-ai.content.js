import { YouTubeSource } from '../src/content-sources/youtube.js';
import { Destinations } from '../src/ai-platforms/registry.js';
import { Clipboard } from '../src/utils/clipboard.js';
import { Defaults } from '../src/core/defaults.js';

// "Open in AI" on YouTube video pages (#44). Captions come from the page-world
// script, youtube-main.content.js.
export default defineContentScript({
  matches: ['https://www.youtube.com/*'],
  runAt: 'document_idle',
  main() {
    const youtube = new YouTubeSource();

    // One prompt wrapper, shared by every destination and by copy.
    const message = (text) =>
      `Here's a YouTube video I'd like to discuss. Please start with a brief summary of the key points, with timestamps, then I'll have some questions and thoughts to explore with you.\n\n${text}`;

    chrome.storage.sync.get({ youtubeEnabled: Defaults.youtubeEnabled }, (result) => {
      // No isMatch() check: YouTube reaches a video from its home page without
      // a reload, so injectUI() watches for one.
      if (!result.youtubeEnabled) return;
      youtube.injectUI({
        destinations: Destinations,
        openIn: async (platform) => platform.openWithContext(message(await youtube.getFormattedContent())),
        copyForAI: async () => Clipboard.copy(message(await youtube.getFormattedContent())),
      });
    });
  }
});
