import { netflixAdapter } from '../src/second-viewer/netflix-adapter.js';

// Second Viewer link for Netflix: lets the Second
// Viewer app on this computer pause Netflix, read the time and get the subtitles when you ask.
export default defineContentScript({
  matches: ['https://www.netflix.com/*'],
  runAt: 'document_idle',
  main() {
    netflixAdapter();
    console.log('[ACB] Second Viewer: Netflix page ready for the app');
  },
});
