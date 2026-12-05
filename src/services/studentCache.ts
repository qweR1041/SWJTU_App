import AsyncStorage from '@react-native-async-storage/async-storage';
import { Student } from '../types';

const CACHE_KEY = 'jiaoda.student-profile.v1';

export const studentCache = {
  async load(): Promise<Student | null> {
    try {
      const raw = await AsyncStorage.getItem(CACHE_KEY);
      return raw ? (JSON.parse(raw) as Student) : null;
    } catch {
      return null;
    }
  },

  async save(student: Student): Promise<void> {
    await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(student));
  },
};
