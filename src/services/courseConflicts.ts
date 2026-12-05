import type { Course } from '../types';

export type LaidOutCourse = {
  course: Course;
  laneIndex: number;
  laneCount: number;
};

function courseBounds(course: Course): [number, number] {
  const start = course.startPeriod ?? 1;
  const end = course.endPeriod ?? start;
  return [Math.max(1, start), Math.max(start, end)];
}

function uniqueCourses(courses: Course[]) {
  return [...new Map(courses.map((course) => [course.id, course])).values()];
}

export function coursesOverlap(left: Course, right: Course) {
  if (left.weekday !== right.weekday) {
    return false;
  }

  const [leftStart, leftEnd] = courseBounds(left);
  const [rightStart, rightEnd] = courseBounds(right);
  return leftStart <= rightEnd && rightStart <= leftEnd;
}

export function layoutCoursesWithoutOverlap(courses: Course[]): LaidOutCourse[] {
  const sorted = uniqueCourses(courses).sort((left, right) => {
    const [leftStart, leftEnd] = courseBounds(left);
    const [rightStart, rightEnd] = courseBounds(right);
    return (
      leftStart - rightStart ||
      rightEnd - leftEnd ||
      left.title.localeCompare(right.title, 'zh-CN')
    );
  });
  const laneEnds: number[] = [];
  const assignments = sorted.map((course) => {
    const [start, end] = courseBounds(course);
    let laneIndex = 0;

    while (laneIndex < laneEnds.length && (laneEnds[laneIndex] ?? 0) >= start) {
      laneIndex += 1;
    }

    laneEnds[laneIndex] = end;
    return { course, laneIndex };
  });
  const laneCount = Math.max(1, laneEnds.length);

  return assignments.map((assignment) => ({
    ...assignment,
    laneCount,
  }));
}

export function getCourseConflictGroups(courses: Course[]) {
  const remaining = uniqueCourses(courses).sort((left, right) => {
    const [leftStart] = courseBounds(left);
    const [rightStart] = courseBounds(right);
    return left.weekday - right.weekday || leftStart - rightStart;
  });
  const groups: Course[][] = [];

  while (remaining.length > 0) {
    const seed = remaining.shift();
    if (!seed) {
      break;
    }

    const group = [seed];
    let changed = true;
    while (changed) {
      changed = false;
      for (let index = remaining.length - 1; index >= 0; index -= 1) {
        const candidate = remaining[index];
        if (candidate && group.some((course) => coursesOverlap(course, candidate))) {
          group.push(candidate);
          remaining.splice(index, 1);
          changed = true;
        }
      }
    }

    if (group.length > 1) {
      groups.push(
        group.sort((left, right) => {
          const [leftStart] = courseBounds(left);
          const [rightStart] = courseBounds(right);
          return leftStart - rightStart || left.title.localeCompare(right.title, 'zh-CN');
        }),
      );
    }
  }

  return groups.sort((left, right) => {
    const leftStart = Math.min(...left.map((course) => courseBounds(course)[0]));
    const rightStart = Math.min(...right.map((course) => courseBounds(course)[0]));
    return (left[0]?.weekday ?? 0) - (right[0]?.weekday ?? 0) || leftStart - rightStart;
  });
}

export function getConflictPeriodRange(group: Course[]): [number, number] {
  const bounds = group.map(courseBounds);
  return [
    Math.min(...bounds.map(([start]) => start)),
    Math.max(...bounds.map(([, end]) => end)),
  ];
}
