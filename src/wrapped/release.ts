import { LocalRepository } from '../lib/storage';
import { cloudConfigured, createCloudRepository } from '../lib/supabase';
import { seasonReview } from './season';

// One read from the same league cache as Home. Never poll during a replay.
export async function releasedReview() {
  const repo = cloudConfigured ? createCloudRepository() : new LocalRepository(localStorage);
  return seasonReview(await repo.load());
}
