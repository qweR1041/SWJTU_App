import type { Course, Weekday } from '../types';

const DEFAULT_LESSON_TIMES = [
  ['08:00', '08:45'],
  ['08:50', '09:35'],
  ['09:50', '10:35'],
  ['10:40', '11:25'],
  ['11:30', '12:15'],
  ['14:00', '14:45'],
  ['14:50', '15:35'],
  ['15:40', '16:25'],
  ['16:40', '17:25'],
  ['17:30', '18:15'],
  ['19:30', '20:15'],
  ['20:20', '21:05'],
  ['21:10', '21:55'],
] as const;

const accentPalette = ['#087F7B', '#2879B9', '#D98B31', '#7B69B5', '#E36F5C'];

const weekdayMap: Record<string, Weekday> = {
  一: 1,
  二: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
  日: 7,
  天: 7,
};

type RawYethanCourse = Record<string, unknown>;

export type YethanTimetableResponse = {
  code: string | number;
  message?: string;
  data: RawYethanCourse[] | null;
};

export type ParsedTimetable = {
  termId: string;
  termName: string;
  courses: Course[];
  unscheduledCount: number;
};

export class YethanTimetableError extends Error {
  readonly code?: string;

  constructor(message: string, code?: string) {
    super(message);
    this.name = 'YethanTimetableError';
    this.code = code;
  }
}

function stringValue(value: unknown) {
  if (typeof value === 'string') {
    return value.trim();
  }
  if (typeof value === 'number') {
    return String(value);
  }
  if (Array.isArray(value)) {
    return value
      .filter((item): item is string | number => ['string', 'number'].includes(typeof item))
      .join('、');
  }
  return '';
}

function parseWeeks(weekText: string) {
  if (!weekText) {
    return [];
  }

  const weeks = new Set<number>();
  const rangePattern = /(\d{1,2})(?:\s*-\s*(\d{1,2}))?/g;
  let match: RegExpExecArray | null;

  while ((match = rangePattern.exec(weekText)) !== null) {
    const start = Number(match[1]);
    const end = Number(match[2] ?? match[1]);
    if (!Number.isFinite(start) || !Number.isFinite(end) || end < start || start < 1) {
      continue;
    }

    for (let week = start; week <= Math.min(end, 30); week += 1) {
      weeks.add(week);
    }
  }

  const onlyOddWeeks = weekText.includes('单');
  const onlyEvenWeeks = weekText.includes('双');

  return [...weeks]
    .filter((week) => !onlyOddWeeks || week % 2 === 1)
    .filter((week) => !onlyEvenWeeks || week % 2 === 0)
    .sort((left, right) => left - right);
}

function lessonTime(period: number, lessonTimes: readonly (readonly [string, string])[]) {
  return lessonTimes[period - 1] ?? DEFAULT_LESSON_TIMES[period - 1];
}

export function parseLessonTimes(termLessonStr?: string) {
  if (!termLessonStr) {
    return DEFAULT_LESSON_TIMES;
  }

  const parsed = termLessonStr
    .split(',')
    .map((item) => item.trim().split('-'))
    .filter((parts): parts is [string, string] => parts.length === 2)
    .map(([start, end]) => [start.trim(), end.trim()] as const);

  return parsed.length > 0 ? parsed : DEFAULT_LESSON_TIMES;
}

function parseSlot(
  rawTime: string,
  rawPlace: string,
  context: {
    course: RawYethanCourse;
    courseIndex: number;
    slotIndex: number;
    lessonTimes: readonly (readonly [string, string])[];
  },
): Course | null {
  const slotPattern =
    /^(?<weeks>.*?)\s*星期(?<weekday>[一二三四五六日天])\s+(?<startPeriod>\d{1,2})(?:\s*-\s*(?<endPeriod>\d{1,2}))?节\s*(?:@\s*)?(?<inlinePlace>.*)$/u;
  const match = slotPattern.exec(rawTime);
  if (!match?.groups) {
    return null;
  }

  const weekday = weekdayMap[match.groups.weekday ?? ''];
  const startPeriod = Number(match.groups.startPeriod);
  const endPeriod = Number(match.groups.endPeriod ?? match.groups.startPeriod);
  const start = lessonTime(startPeriod, context.lessonTimes);
  const end = lessonTime(endPeriod, context.lessonTimes);

  if (!weekday || !start || !end || !Number.isFinite(startPeriod) || !Number.isFinite(endPeriod)) {
    return null;
  }

  const locationWithCampus = rawPlace || match.groups.inlinePlace?.trim() || '';
  const campusFromLocation = locationWithCampus.match(/\(([^)]+)\)$/u)?.[1] ?? '';
  const location = locationWithCampus.replace(/\s*\([^)]+\)\s*$/u, '').trim() || '地点待定';
  const courseCode = stringValue(context.course.courseCode);
  const teachClassId = stringValue(context.course.teachClassId);
  const tid = stringValue(context.course.tid);
  const weeks = parseWeeks(match.groups.weeks ?? '');

  return {
    id: [tid || courseCode || context.courseIndex, teachClassId, context.slotIndex].join(':'),
    title: stringValue(context.course.courseName) || '未命名课程',
    teacher: stringValue(context.course.staffName) || '教师待定',
    location,
    startTime: start[0],
    endTime: end[1],
    weekday,
    accent:
      accentPalette[context.courseIndex % accentPalette.length] ??
      accentPalette[0] ??
      '#087F7B',
    courseCode: courseCode || undefined,
    teachClassId: teachClassId || undefined,
    termId: stringValue(context.course.termId) || undefined,
    campus: stringValue(context.course.campusName) || campusFromLocation || undefined,
    startPeriod,
    endPeriod,
    weeks,
  };
}

export function parseYethanTimetable(
  payload: YethanTimetableResponse,
  termLessonStr?: string,
): ParsedTimetable {
  const code = stringValue(payload.code);
  if (code !== '00000') {
    throw new YethanTimetableError(payload.message || '课表请求失败', code);
  }

  const rawCourses = payload.data ?? [];
  const lessonTimes = parseLessonTimes(termLessonStr);
  const courses: Course[] = [];
  let unscheduledCount = 0;
  let termId = '';
  let termName = '';

  rawCourses.forEach((course, courseIndex) => {
    termId ||= stringValue(course.termId);
    termName ||= stringValue(course.termName);
    let parsedForCourse = 0;

    for (let slotIndex = 1; slotIndex <= 40; slotIndex += 1) {
      const rawTime = stringValue(course[`classTime${slotIndex}`]);
      const rawPlace = stringValue(course[`classPlace${slotIndex}`]);
      if (!rawTime && !rawPlace) {
        continue;
      }

      const parsed = parseSlot(rawTime, rawPlace, {
        course,
        courseIndex,
        slotIndex,
        lessonTimes,
      });
      if (parsed) {
        courses.push(parsed);
        parsedForCourse += 1;
      }
    }

    if (parsedForCourse === 0) {
      unscheduledCount += 1;
    }
  });

  return { termId, termName, courses, unscheduledCount };
}

export function isCourseActiveInWeek(course: Course, week: number) {
  return !course.weeks || course.weeks.length === 0 || course.weeks.includes(week);
}
