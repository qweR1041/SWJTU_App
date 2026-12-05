import AsyncStorage from '@react-native-async-storage/async-storage';
import { CampusNotice } from '../types';

const CACHE_KEY = 'jiaoda.campus-news.v1';
const CACHE_VERSION = 1;

type CachedNews = {
  version: 1;
  syncedAt: string;
  notices: CampusNotice[];
};

function isCachedNews(value: unknown): value is CachedNews {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const cached = value as Partial<CachedNews>;
  return (
    cached.version === CACHE_VERSION &&
    typeof cached.syncedAt === 'string' &&
    Array.isArray(cached.notices)
  );
}

export const newsCache = {
  async load(): Promise<CachedNews | null> {
    try {
      const raw = await AsyncStorage.getItem(CACHE_KEY);
      if (!raw) {
        return null;
      }
      const parsed: unknown = JSON.parse(raw);
      return isCachedNews(parsed) ? parsed : null;
    } catch {
      return null;
    }
  },

  async save(notices: CampusNotice[]): Promise<CachedNews> {
    const cached: CachedNews = {
      version: CACHE_VERSION,
      syncedAt: new Date().toISOString(),
      notices,
    };
    await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(cached));
    return cached;
  },
};
