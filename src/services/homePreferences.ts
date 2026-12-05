import AsyncStorage from '@react-native-async-storage/async-storage';

export type HomePreferences = {
  greeting: string;
  salutation: string;
};

export const defaultHomePreferences: HomePreferences = {
  greeting: '',
  salutation: '交大人',
};

const PREFERENCES_KEY = 'jiaoda.home.preferences.v1';
const MAX_GREETING_LENGTH = 24;
const MAX_SALUTATION_LENGTH = 16;

function cleanText(value: unknown, maxLength: number) {
  return typeof value === 'string'
    ? value.trim().replace(/\s+/g, ' ').slice(0, maxLength)
    : '';
}

function normalizePreferences(value: Partial<HomePreferences>): HomePreferences {
  return {
    greeting: cleanText(value.greeting, MAX_GREETING_LENGTH),
    salutation:
      cleanText(value.salutation, MAX_SALUTATION_LENGTH) ||
      defaultHomePreferences.salutation,
  };
}

export const homePreferences = {
  async load(): Promise<HomePreferences> {
    try {
      const raw = await AsyncStorage.getItem(PREFERENCES_KEY);
      if (!raw) {
        return defaultHomePreferences;
      }
      return normalizePreferences(JSON.parse(raw) as Partial<HomePreferences>);
    } catch {
      return defaultHomePreferences;
    }
  },

  async save(value: HomePreferences): Promise<HomePreferences> {
    const normalized = normalizePreferences(value);
    await AsyncStorage.setItem(PREFERENCES_KEY, JSON.stringify(normalized));
    return normalized;
  },
};
