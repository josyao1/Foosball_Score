/** Fast while watching/scoring; cheap, infrequent reconciliation elsewhere. */
export function refreshDelay({live,gamePage,failures}:{live:boolean;gamePage:boolean;failures:number}) {
  return Math.min(300000,(live?(gamePage?8000:15000):60000)*2**Math.min(failures,6));
}
