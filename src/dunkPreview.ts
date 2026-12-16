// This entry point belongs only to the isolated review deployment.
import { STORAGE_KEY } from './lib/storage';

async function openPreview() {
  if (!localStorage.getItem(STORAGE_KEY)) {
    const response = await fetch('/preview/league-snapshot.bin');
    if (!response.ok || !response.body) throw new Error('Could not load the league snapshot.');
    const data = await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).text();
    localStorage.setItem(STORAGE_KEY, data);
  }
  await import('./main');
}

openPreview().catch(() => {
  document.getElementById('root')!.textContent = 'Could not open the preview. Refresh to try again.';
});
