import AsyncStorage from '@react-native-async-storage/async-storage';
import { SecondClassroomData } from './secondClassroom';

const CACHE_KEY = 'jiaoda.second-classroom.v1';

function isSecondClassroomData(value: unknown): value is SecondClassroomData {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const data = value as Partial<SecondClassroomData>;
  return (
    Array.isArray(data.categories) &&
    Array.isArray(data.records) &&
    typeof data.totalRequiredHours === 'number' &&
    typeof data.totalEarnedHours === 'number' &&
    typeof data.updatedAt === 'string'
  );
}

export const secondClassroomCache = {
  async load(): Promise<SecondClassroomData | null> {
    try {
      const raw = await AsyncStorage.getItem(CACHE_KEY);
      if (!raw) {
        return null;
      }
      const parsed: unknown = JSON.parse(raw);
      return isSecondClassroomData(parsed) ? parsed : null;
    } catch {
      return null;
    }
  },

  async save(data: SecondClassroomData): Promise<void> {
    await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(data));
  },
};
