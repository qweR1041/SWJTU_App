import * as Calendar from 'expo-calendar';
import { AgendaItem } from './agendaStore';

export class CalendarPermissionError extends Error {
  constructor() {
    super('Calendar permission was not granted.');
    this.name = 'CalendarPermissionError';
  }
}

export class CalendarUnavailableError extends Error {
  constructor() {
    super('No writable calendar is available.');
    this.name = 'CalendarUnavailableError';
  }
}

function agendaDates(item: AgendaItem) {
  const startDate = new Date(`${item.date}T${item.time}:00`);
  if (Number.isNaN(startDate.getTime())) {
    throw new Error('Invalid agenda date.');
  }
  const endDate = new Date(startDate.getTime() + 30 * 60 * 1000);
  return { startDate, endDate };
}

export async function syncAgendaToCalendar(item: AgendaItem) {
  const permission = await Calendar.requestCalendarPermissions(false);
  if (!permission.granted) {
    throw new CalendarPermissionError();
  }

  const calendars = await Calendar.getCalendars(Calendar.EntityTypes.EVENT);
  const writableCalendars = calendars.filter(
    (calendar) => calendar.allowsModifications,
  );
  const calendar =
    writableCalendars.find((itemCalendar) => itemCalendar.isPrimary) ??
    writableCalendars[0];

  if (!calendar) {
    throw new CalendarUnavailableError();
  }

  const { startDate, endDate } = agendaDates(item);
  const event = await calendar.createEvent({
    title: item.title,
    startDate,
    endDate,
    notes: '由“交大生活”创建',
    alarms: [{ relativeOffset: -5 }],
  });

  return event.id;
}

export async function removeAgendaFromCalendar(eventId?: string) {
  if (!eventId) {
    return;
  }
  try {
    const event = await Calendar.ExpoCalendarEvent.get(eventId);
    await event.delete();
  } catch {
    // The user may already have removed it from the system calendar.
  }
}
