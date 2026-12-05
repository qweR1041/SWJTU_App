import AsyncStorage from '@react-native-async-storage/async-storage';

export type AgendaItem = {
  id: string;
  date: string;
  title: string;
  time: string;
  completed: boolean;
  calendarEventId?: string;
  createdAt: string;
};

const STORAGE_KEY = 'jiaoda.agenda.v1';

export function getLocalDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function sortAgenda(items: AgendaItem[]) {
  return [...items].sort((left, right) =>
    `${left.date} ${left.time}`.localeCompare(`${right.date} ${right.time}`),
  );
}

function isAgendaItem(value: unknown): value is AgendaItem {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const item = value as Partial<AgendaItem>;
  return (
    typeof item.id === 'string' &&
    typeof item.date === 'string' &&
    typeof item.title === 'string' &&
    typeof item.time === 'string' &&
    typeof item.completed === 'boolean' &&
    typeof item.createdAt === 'string'
  );
}

export const agendaStore = {
  async load(): Promise<AgendaItem[]> {
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return [];
      }
      const parsed: unknown = JSON.parse(raw);
      return Array.isArray(parsed) ? sortAgenda(parsed.filter(isAgendaItem)) : [];
    } catch {
      return [];
    }
  },

  async save(items: AgendaItem[]): Promise<void> {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(sortAgenda(items)));
  },
};
