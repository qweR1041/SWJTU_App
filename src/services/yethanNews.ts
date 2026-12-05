import type { CampusNotice } from '../types';

type YethanNewsRecord = {
  newsId?: string;
  newsTitle?: string;
  newsAbstract?: string;
  newsCount?: number;
  isRed?: number;
  releaseTime?: string;
  newsMainType?: string;
  newsSecondType?: string;
};

export type YethanNewsResponse = {
  code: string | number;
  message?: string;
  data?: {
    records?: YethanNewsRecord[];
  } | null;
};

function stringValue(value: unknown) {
  if (typeof value === 'string') {
    return value.trim();
  }
  if (typeof value === 'number') {
    return String(value);
  }
  return '';
}

export class YethanNewsError extends Error {
  readonly code?: string;

  constructor(message: string, code?: string) {
    super(message);
    this.name = 'YethanNewsError';
    this.code = code;
  }
}

function normalizeReleaseTime(value: string) {
  const normalized = value.replace(' ', 'T');
  return /T\d{2}:\d{2}/.test(normalized) ? normalized : `${normalized}T00:00:00`;
}

export function parseYethanNews(payload: YethanNewsResponse): CampusNotice[] {
  const code = stringValue(payload.code);
  if (code !== '00000') {
    throw new YethanNewsError(payload.message || '通知同步失败', code);
  }

  const records = payload.data?.records ?? [];
  const seen = new Set<string>();
  const notices: CampusNotice[] = [];

  records.forEach((record, index) => {
    const id = stringValue(record.newsId) || `news-${index}`;
    const title = stringValue(record.newsTitle);
    if (!title || seen.has(id)) {
      return;
    }
    seen.add(id);

    const mainType = stringValue(record.newsMainType);
    const secondType = stringValue(record.newsSecondType);
    const publishedAt = normalizeReleaseTime(stringValue(record.releaseTime));

    notices.push({
      id,
      title,
      summary: stringValue(record.newsAbstract),
      category: [mainType, secondType].filter(Boolean).join('-') || '教务通知',
      publishedAt,
      views: typeof record.newsCount === 'number' ? record.newsCount : undefined,
      important: record.isRed === 1,
      detailUrl: `https://yhxt.swjtu.edu.cn/study/news/detail?newsId=${encodeURIComponent(id)}`,
    });
  });

  return notices.sort(
    (left, right) =>
      new Date(right.publishedAt).getTime() - new Date(left.publishedAt).getTime(),
  );
}
