import { netflixAdapter } from '../src/second-viewer/netflix-adapter.js';

// Second Viewer link for Netflix (personal branch, not in the store build): lets the Second
// Viewer app on this Mac pause Netflix, read the time and get the subtitles when you ask.
export default defineContentScript({
  matches: ['https://www.netflix.com/*'],
  runAt: 'document_idle',
  main() {
    netflixAdapter();
  },
});
