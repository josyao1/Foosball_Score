import { LocalRepository } from '../lib/storage';
import { cloudConfigured, createCloudRepository } from '../lib/supabase';
import { seasonReview } from './season';

// One read from the same league cache as Home. Never poll during a replay.
async function loadSeasonData() {
  const repo = cloudConfigured ? createCloudRepository() : new LocalRepository(localStorage);
  return repo.load();
}

export async function releasedReview() {
  return seasonReview(await loadSeasonData());
}

export async function releasedLeagueReview() {
  const [{leagueReview},data]=await Promise.all([import('./league'),loadSeasonData()]);
  return leagueReview(data);
}
