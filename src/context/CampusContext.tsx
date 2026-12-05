import {
  createContext,
  PropsWithChildren,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  courses as initialCourses,
  notices as initialNotices,
  student,
} from '../data/mockData';
import { newsCache } from '../services/newsCache';
import { studentCache } from '../services/studentCache';
import { timetableCache } from '../services/timetableCache';
import { ParsedTimetable } from '../services/yethanTimetable';
import { CampusNotice, Course, Student } from '../types';

type CampusContextValue = {
  student: Student;
  studentSource: 'placeholder' | 'yethan';
  courses: Course[];
  timetableSource: 'demo' | 'yethan';
  termId: string;
  termName: string;
  termStartDate: string;
  timetableSyncedAt: string | null;
  notices: CampusNotice[];
  newsSource: 'demo' | 'yethan';
  newsSyncedAt: string | null;
  newsRefreshToken: number;
  applyTimetable: (timetable: ParsedTimetable, termStartDate?: string) => void;
  applyNotices: (notices: CampusNotice[]) => void;
  applyStudentProfile: (profile: Partial<Student>) => void;
  refreshNews: () => void;
};

const CampusContext = createContext<CampusContextValue | null>(null);

export function CampusProvider({ children }: PropsWithChildren) {
  const [studentProfile, setStudentProfile] = useState<Student>(student);
  const [studentSource, setStudentSource] = useState<'placeholder' | 'yethan'>(
    'placeholder',
  );
  const [courses, setCourses] = useState<Course[]>(initialCourses);
  const [timetableSource, setTimetableSource] = useState<'demo' | 'yethan'>('demo');
  const [termId, setTermId] = useState('124');
  const [termName, setTermName] = useState('2026-2027第1学期');
  const [termStartDate, setTermStartDate] = useState('2026-09-07');
  const [timetableSyncedAt, setTimetableSyncedAt] = useState<string | null>(null);
  const [notices, setNotices] = useState<CampusNotice[]>(initialNotices);
  const [newsSource, setNewsSource] = useState<'demo' | 'yethan'>('demo');
  const [newsSyncedAt, setNewsSyncedAt] = useState<string | null>(null);
  const [newsRefreshToken, setNewsRefreshToken] = useState(0);

  useEffect(() => {
    let active = true;
    void timetableCache.load().then((cached) => {
      if (!active || !cached) {
        return;
      }

      setCourses(cached.courses);
      setTimetableSource('yethan');
      setTermId(cached.termId);
      setTermName(cached.termName);
      setTermStartDate(cached.termStartDate);
      setTimetableSyncedAt(cached.syncedAt);
    });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    void studentCache.load().then((cached) => {
      if (!active || !cached) {
        return;
      }
      setStudentProfile(cached);
      setStudentSource('yethan');
    });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    void newsCache.load().then((cached) => {
      if (!active || !cached) {
        return;
      }

      setNotices(cached.notices);
      setNewsSource('yethan');
      setNewsSyncedAt(cached.syncedAt);
    });

    return () => {
      active = false;
    };
  }, []);

  const applyTimetable = useCallback(
    (timetable: ParsedTimetable, nextTermStartDate?: string) => {
      setCourses(timetable.courses);
      setTimetableSource('yethan');
      setTermId(timetable.termId);
      setTermName(timetable.termName);
      setTimetableSyncedAt(new Date().toISOString());
      if (nextTermStartDate) {
        setTermStartDate(nextTermStartDate);
      }
      void timetableCache
        .save(timetable, nextTermStartDate ?? termStartDate)
        .catch(() => undefined);
    },
    [termStartDate],
  );

  const applyNotices = useCallback((nextNotices: CampusNotice[]) => {
    setNotices(nextNotices);
    setNewsSource('yethan');
    const syncedAt = new Date().toISOString();
    setNewsSyncedAt(syncedAt);
    void newsCache.save(nextNotices).catch(() => undefined);
  }, []);

  const applyStudentProfile = useCallback((profile: Partial<Student>) => {
    setStudentProfile((current) => {
      const name = profile.name?.trim() || current.name;
      const next: Student = {
        name,
        studentId:
          profile.studentId?.trim() ||
          (current.studentId === '同步课表后显示' ? '' : current.studentId),
        college:
          profile.college?.trim() ||
          (current.college === '同步课表后显示' ? '' : current.college),
        campus: profile.campus?.trim() || current.campus,
        initials: profile.initials?.trim() || name.slice(0, 1) || '交',
      };
      void studentCache.save(next).catch(() => undefined);
      return next;
    });
    setStudentSource('yethan');
  }, []);

  const refreshNews = useCallback(() => {
    setNewsRefreshToken((current) => current + 1);
  }, []);

  const value = useMemo(
    () => ({
      student: studentProfile,
      studentSource,
      courses,
      timetableSource,
      termId,
      termName,
      termStartDate,
      timetableSyncedAt,
      notices,
      newsSource,
      newsSyncedAt,
      newsRefreshToken,
      applyTimetable,
      applyNotices,
      applyStudentProfile,
      refreshNews,
    }),
    [
      applyTimetable,
      courses,
      applyNotices,
      applyStudentProfile,
      notices,
      newsRefreshToken,
      newsSource,
      newsSyncedAt,
      refreshNews,
      studentProfile,
      studentSource,
      termId,
      termName,
      termStartDate,
      timetableSource,
      timetableSyncedAt,
    ],
  );

  return <CampusContext.Provider value={value}>{children}</CampusContext.Provider>;
}

export function useCampus() {
  const context = useContext(CampusContext);
  if (!context) {
    throw new Error('useCampus must be used within CampusProvider');
  }
  return context;
}
