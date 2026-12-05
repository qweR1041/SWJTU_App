import fs from 'node:fs';

const harPath = process.argv[2];
if (!harPath) {
  throw new Error('Usage: node scripts/analyze-har.mjs <path-to-har>');
}

const har = JSON.parse(fs.readFileSync(harPath, 'utf8'));
const entries = har.log?.entries ?? [];

function cleanUrl(value) {
  try {
    const url = new URL(value);
    const queryKeys = [...url.searchParams.keys()];
    return `${url.origin}${url.pathname}${queryKeys.length > 0 ? `?${queryKeys.join('&')}` : ''}`;
  } catch {
    return String(value).replace(/\?.*$/u, '?<redacted>');
  }
}

function cookieNames(value) {
  return String(value ?? '')
    .split(';')
    .map((part) => part.trim().split('=')[0])
    .filter(Boolean);
}

function summarizeJson(text) {
  try {
    const payload = JSON.parse(text);
    return {
      kind: 'json',
      keys: Object.keys(payload),
      flag: payload.flag,
      loginStatus: payload.loginStatus,
      statusCode: payload.statusCode,
      statusMsg: payload.statusMsg,
      objCount: Array.isArray(payload.obj) ? payload.obj.length : null,
      datasCount: Array.isArray(payload.datas) ? payload.datas.length : null,
    };
  } catch {
    return null;
  }
}

const relevant = entries.filter((entry) =>
  /ocw\.swjtu\.edu\.cn|cas\.swjtu\.edu\.cn|StudentAction|User(Login|Loading|Action)|personGrades/i.test(
    entry.request?.url ?? '',
  ),
);

const summaries = relevant.map((entry, index) => {
  const request = entry.request ?? {};
  const response = entry.response ?? {};
  const responseHeaders = response.headers ?? [];
  const requestHeaders = request.headers ?? [];
  const responseText = response.content?.text ?? '';
  const location = responseHeaders.find(
    (header) => header.name.toLowerCase() === 'location',
  )?.value;
  const requestCookieHeader = requestHeaders.find(
    (header) => header.name.toLowerCase() === 'cookie',
  )?.value;
  const setCookieNames = responseHeaders
    .filter((header) => header.name.toLowerCase() === 'set-cookie')
    .map((header) => String(header.value).split('=')[0]);
  const json = summarizeJson(responseText);
  let pageKind = '';

  if (/id=["']username["']/i.test(responseText)) {
    pageKind = 'login-form';
  } else if (/登录成功|学时|成绩|第二课堂/u.test(responseText)) {
    pageKind = 'content-page';
  }

  return {
    index: index + 1,
    method: request.method,
    url: cleanUrl(request.url),
    status: response.status,
    redirect: location ? cleanUrl(new URL(location, request.url).href) : '',
    mime: response.content?.mimeType ?? '',
    bodySize: response.content?.size ?? 0,
    postKeys: request.postData?.params?.map((item) => item.name) ?? [],
    requestCookieNames: cookieNames(requestCookieHeader),
    responseCookieNames: [...new Set(setCookieNames)],
    json,
    pageKind,
  };
});

console.log(`HAR entries: ${entries.length}; relevant: ${relevant.length}`);
for (const summary of summaries) {
  console.log(JSON.stringify(summary));
}
