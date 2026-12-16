import type { Competition, Health, Match, Sport } from '../../../shared/schema';
export interface SportsProvider {
  id: string;
  getCompetitions(sport: Sport): Promise<Competition[]>;
  getMatches(competition: Competition, date?: string): Promise<Match[]>;
  getMatchDetails(match: Match): Promise<Match>;
  normalizeMatchData(raw: unknown, competition: Competition): Match[];
  getProviderStatus(): Health;
}
