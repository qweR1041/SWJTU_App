export type SecondClassroomCategory = {
  id: string;
  name: string;
  requiredHours: number;
  earnedHours: number;
  completed: boolean;
};

export type SecondClassroomRecord = {
  id: string;
  categoryId: string;
  categoryName: string;
  courseName: string;
  hours: number;
  mark: string;
  date: string;
  termId: string;
};

export type SecondClassroomData = {
  categories: SecondClassroomCategory[];
  records: SecondClassroomRecord[];
  totalRequiredHours: number;
  totalEarnedHours: number;
  updatedAt: string;
};

type RawObject = Record<string, unknown>;

export type SecondClassroomResponse = {
  flag?: boolean | string;
  obj?: RawObject[];
  datas?: RawObject[];
};

function text(value: unknown) {
  return typeof value === 'string' || typeof value === 'number'
    ? String(value).trim()
    : '';
}

function numberValue(value: unknown) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function parseSecondClassroom(
  payload: SecondClassroomResponse,
): SecondClassroomData {
  if (payload.flag !== true && String(payload.flag) !== 'true') {
    throw new Error('第二课堂登录状态已失效。');
  }

  const summary = Array.isArray(payload.obj) ? payload.obj : [];
  const rawRecords = Array.isArray(payload.datas) ? payload.datas : [];
  const categoryRows = summary
    .filter(
      (item) =>
        numberValue(item.bigTypeId) >= 1 &&
        numberValue(item.bigTypeId) <= 7 &&
        String(item.isUse) === '1',
    )
    .sort((left, right) => numberValue(left.orderNum) - numberValue(right.orderNum));

  const records: SecondClassroomRecord[] = rawRecords.map((item, index) => ({
    id: `${text(item.sid) || 'record'}-${index}`,
    categoryId: text(item.bigTypeId),
    categoryName: text(item.bigTypeName) || '其他',
    courseName: text(item.courseName) || '未命名活动',
    hours: numberValue(item.examCoursePeriod),
    mark: text(item.mark) || text(item.examRole),
    date: text(item.courseTime),
    termId: text(item.termId),
  }));

  const categories = categoryRows.map((row) => {
    const id = text(row.bigTypeId);
    const name = text(row.bigTypeName) || `类别${id}`;
    const requiredHours = numberValue(row.graduatePeriod);
    const earnedHours = records
      .filter((record) => record.categoryId === id)
      .reduce((sum, record) => sum + record.hours, 0);
    return {
      id,
      name,
      requiredHours,
      earnedHours,
      completed: earnedHours >= requiredHours,
    };
  });

  const earnedSummary = summary.find(
    (item) => numberValue(item.orderNum) === 9 && String(item.isUse) === '2',
  );
  const requiredSummary = summary.find(
    (item) => numberValue(item.orderNum) === 10 && String(item.isUse) === '2',
  );
  const totalEarnedHours =
    numberValue(earnedSummary?.graduatePeriod) ||
    categories.reduce((sum, category) => sum + category.earnedHours, 0);
  const totalRequiredHours =
    numberValue(requiredSummary?.graduatePeriod) ||
    categories.reduce((sum, category) => sum + category.requiredHours, 0);

  return {
    categories,
    records: records.sort(
      (left, right) =>
        Date.parse(right.date || '1970-01-01') -
          Date.parse(left.date || '1970-01-01') ||
      left.courseName.localeCompare(right.courseName, 'zh-CN'),
    ),
    totalRequiredHours,
    totalEarnedHours,
    updatedAt: new Date().toISOString(),
  };
}
