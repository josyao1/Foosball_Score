// This entry point belongs only to the isolated review deployment.
import { STORAGE_KEY } from './lib/storage';

export async function seedDunkPreview() {
  if (!localStorage.getItem(STORAGE_KEY)) {
    const response = await fetch('/assets/dunk-preview.bin');
    if (!response.ok || !response.body) throw new Error('Could not load the league snapshot.');
    const data = await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).text();
    localStorage.setItem(STORAGE_KEY, data);
  }
}
