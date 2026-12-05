export type Weekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export type Course = {
  id: string;
  title: string;
  teacher: string;
  location: string;
  startTime: string;
  endTime: string;
  weekday: Weekday;
  accent: string;
  courseCode?: string;
  teachClassId?: string;
  termId?: string;
  campus?: string;
  startPeriod?: number;
  endPeriod?: number;
  weeks?: number[];
};

export type Student = {
  name: string;
  studentId: string;
  college: string;
  campus: string;
  initials: string;
};

export type ServiceStatus = 'ready' | 'pending' | 'offline';

export type CampusService = {
  id: string;
  name: string;
  description: string;
  status: ServiceStatus;
};

export type CampusNotice = {
  id: string;
  title: string;
  summary: string;
  category: string;
  publishedAt: string;
  views?: number;
  important?: boolean;
  detailUrl: string;
};
