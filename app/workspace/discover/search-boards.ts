import type { Board } from '@/lib/board-registry';
import { filterJobs, type DiscoveryJob } from '@/lib/job-discovery';
import { loadDiscoveryFeed, type DiscoveryFeed } from '@/lib/job-discovery-server';

export type Coverage = Pick<DiscoveryFeed, 'checkedAt' | 'partial' | 'error'> & {
  company: string;
  matches: number;
};

// Only the fixed trio or a single registered board can reach this function.
// Never treat a group key as a posting identity or pass filters to a provider.
export async function searchBoards(boards: readonly Board[], keywords: string, location: string, hideSenior: boolean) {
  const results = await Promise.all(boards.map(async board => {
    const feed = await loadDiscoveryFeed(board.key);
    return {...feed, jobs: filterJobs(feed.jobs, keywords, location, hideSenior)};
  }));
  if (results.length === 1) return {feed: results[0]};
  const coverage: Coverage[] = results.map(({checkedAt, partial, error, jobs}, index) => ({
    company: boards[index].company, checkedAt, partial, error, matches: jobs.length,
  }));
  // Interleave without assigning a fit score or letting one board bury the rest.
  const jobs: DiscoveryJob[] = [];
  for (let i = 0; results.some(result => result.jobs.length > i); i++) {
    for (const result of results) if (result.jobs[i]) jobs.push(result.jobs[i]);
  }
  const feed: DiscoveryFeed = {
    jobs, checkedAt: null,
    partial: results.some(result => result.partial || result.error),
    invalid: results.reduce((total, result) => total + result.invalid, 0),
    excluded: results.reduce((total, result) => total + result.excluded, 0),
    error: results.every(result => result.error) ? 'None of the selected boards could be loaded. Try again later.' : undefined,
  };
  return {feed, coverage};
}
