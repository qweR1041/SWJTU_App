import { Weekday } from '../types';

const shortWeekdays = ['日', '一', '二', '三', '四', '五', '六'];

export function getGreeting(date = new Date()) {
  const hour = date.getHours();
  if (hour < 6) {
    return '夜深了';
  }
  if (hour < 11) {
    return '早上好';
  }
  if (hour < 14) {
    return '中午好';
  }
  if (hour < 18) {
    return '下午好';
  }
  return '晚上好';
}

export function getTodayLabel(date = new Date()) {
  return `${date.getMonth() + 1}月${date.getDate()}日 星期${shortWeekdays[date.getDay()]}`;
}

export function getCurrentWeekday(date = new Date()): Weekday {
  const day = date.getDay();
  return (day === 0 ? 7 : day) as Weekday;
}

export function getWeekDates(date = new Date(), today = new Date()) {
  const currentDay = getCurrentWeekday(date);
  const monday = new Date(date);
  monday.setDate(date.getDate() - (currentDay - 1));

  return Array.from({ length: 7 }, (_, index) => {
    const item = new Date(monday);
    item.setDate(monday.getDate() + index);
    return {
      weekday: (index + 1) as Weekday,
      dayLabel: shortWeekdays[item.getDay()] ?? '',
      dateLabel: String(item.getDate()).padStart(2, '0'),
      isToday: item.toDateString() === today.toDateString(),
    };
  });
}

export function formatMoney(value: number) {
  return value.toFixed(2);
}

export function getTeachingWeek(targetDate: Date, termStartDate: string) {
  const [year, month, day] = termStartDate.split('-').map(Number);
  if (!year || !month || !day) {
    return 1;
  }

  const start = new Date(year, month - 1, day);
  const target = new Date(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate());
  const elapsedDays = Math.floor((target.getTime() - start.getTime()) / 86_400_000);
  return Math.max(1, Math.floor(elapsedDays / 7) + 1);
}
