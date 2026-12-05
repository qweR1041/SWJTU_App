import AsyncStorage from '@react-native-async-storage/async-storage';
import { Course } from '../types';
import { ParsedTimetable } from './yethanTimetable';

const CACHE_KEY = 'jiaoda.timetable.v1';
const CACHE_VERSION = 1;

export type CachedTimetable = {
  version: 1;
  termId: string;
  termName: string;
  termStartDate: string;
  syncedAt: string;
  courses: Course[];
};

function isCachedTimetable(value: unknown): value is CachedTimetable {
  if (!value || typeof value !== 'object') {
    return false;
  }

  const cached = value as Partial<CachedTimetable>;
  return (
    cached.version === CACHE_VERSION &&
    typeof cached.termId === 'string' &&
    typeof cached.termName === 'string' &&
    typeof cached.termStartDate === 'string' &&
    typeof cached.syncedAt === 'string' &&
    Array.isArray(cached.courses)
  );
}

export const timetableCache = {
  async load(): Promise<CachedTimetable | null> {
    try {
      const raw = await AsyncStorage.getItem(CACHE_KEY);
      if (!raw) {
        return null;
      }
      const parsed: unknown = JSON.parse(raw);
      return isCachedTimetable(parsed) ? parsed : null;
    } catch {
      return null;
    }
  },

  async save(
    timetable: ParsedTimetable,
    termStartDate: string,
  ): Promise<CachedTimetable> {
    const cached: CachedTimetable = {
      version: CACHE_VERSION,
      termId: timetable.termId,
      termName: timetable.termName,
      termStartDate,
      syncedAt: new Date().toISOString(),
      courses: timetable.courses,
    };
    await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(cached));
    return cached;
  },

  async clear(): Promise<void> {
    await AsyncStorage.removeItem(CACHE_KEY);
  },
};
