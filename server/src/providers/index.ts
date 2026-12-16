import { ProviderHttp } from './http';
import { EspnProvider } from './espn';
import { OpenLigaProvider } from './openLigaDb';
import type { SportsProvider } from './types';
export const http = new ProviderHttp();
export const providers: Record<string, SportsProvider> = {
  espn: new EspnProvider(http),
  openligadb: new OpenLigaProvider(http),
};
