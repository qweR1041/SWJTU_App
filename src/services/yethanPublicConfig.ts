type YethanPublicConfigResponse = {
  code: string | number;
  data?: {
    termStartDate?: string;
    termLessonStr?: string;
  } | null;
};

export async function fetchYethanPublicConfig() {
  try {
    const response = await fetch(
      'https://yhxt.swjtu.edu.cn/yethan/public/sys/config/web',
      {
        headers: {
          Accept: 'application/json',
        },
      },
    );
    if (!response.ok) {
      return null;
    }

    const payload = (await response.json()) as YethanPublicConfigResponse;
    if (String(payload.code) !== '00000' || !payload.data) {
      return null;
    }

    return {
      termStartDate: payload.data.termStartDate,
      termLessonStr: payload.data.termLessonStr,
    };
  } catch {
    return null;
  }
}
