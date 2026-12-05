import { md5 } from 'js-md5';
import {
  clearEncryptedJson,
  loadEncryptedJson,
  saveEncryptedJson,
} from './waterSessionStorage';

const SESSION_KEY = 'jiaoda.ilife798.session.v1';
const BASE_URL = 'https://i.ilife798.com/api/v1';
const CLIENT_VERSION = '3.1.9';
const LOGIN_SALT = 'AbCdEfGhIjKlMnOpQrStUvWxYz12345';

export type ILife798Session = {
  version: 1;
  token: string;
  uid: string;
  eid: string;
  phone: string;
  savedAt: string;
};

export type ILife798Device = {
  id: string;
  name: string;
};

export type ILife798Home = {
  balance: number | null;
  devices: ILife798Device[];
};

type ApiResponse = {
  code?: number | string;
  msg?: string;
  data?: unknown;
};

export class ILife798Error extends Error {
  readonly code?: number;

  constructor(message: string, code?: number) {
    super(message);
    this.name = 'ILife798Error';
    this.code = code;
  }
}

function randomKey(length = 10) {
  const chars =
    'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let value = '';
  for (let index = 0; index < length; index += 1) {
    value += chars[Math.floor(Math.random() * chars.length)];
  }
  return value;
}

function loginSignature(phone: string, smsCode: string) {
  return md5(`authCode=${smsCode}&un=${phone}${LOGIN_SALT}`);
}

async function parseResponse(response: Response) {
  if (!response.ok) {
    throw new ILife798Error(`慧生活服务返回 HTTP ${response.status}`);
  }
  let payload: ApiResponse;
  try {
    payload = (await response.json()) as ApiResponse;
  } catch {
    throw new ILife798Error('慧生活服务返回了无法解析的数据');
  }
  const code = Number(payload.code);
  if (code === 0) {
    return payload.data;
  }
  if (code === -99) {
    throw new ILife798Error('慧生活登录已过期，请重新登录', code);
  }
  throw new ILife798Error(
    String(payload.msg || '').trim() || `慧生活操作失败（${code}）`,
    Number.isFinite(code) ? code : undefined,
  );
}

async function request(
  method: 'GET' | 'POST',
  path: string,
  options?: {
    token?: string;
    body?: Record<string, unknown>;
  },
) {
  const headers: Record<string, string> = {
    'User-Agent': `Android_ilife798_${CLIENT_VERSION}`,
    Accept: 'application/json, text/plain, */*',
    'Accept-Language': 'zh-Hans-CN;q=1',
    'Content-Type': 'application/json',
    ApplicationType: '1,1',
    VersionCode: CLIENT_VERSION,
  };
  if (options?.token) {
    headers.Authorization = options.token;
  }
  const response = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    body: options?.body ? JSON.stringify(options.body) : undefined,
  });
  return parseResponse(response);
}

export function createILife798Captcha() {
  const key = randomKey();
  return {
    key,
    url: `${BASE_URL}/captcha/?s=${encodeURIComponent(key)}&r=${Date.now()}`,
  };
}

export async function sendILife798Sms(
  phone: string,
  key: string,
  graphCode: string,
) {
  await request('POST', '/acc/login/code', {
    body: { un: phone, authCode: graphCode, s: key },
  });
}

export async function loginILife798(phone: string, smsCode: string) {
  const sign = loginSignature(phone, smsCode);
  const data = await request('POST', `/acc/login?sign=${sign}`, {
    body: { authCode: smsCode, un: phone },
  });
  const record =
    data && typeof data === 'object'
      ? ((data as Record<string, unknown>).al as Record<string, unknown> | undefined) ??
        (data as Record<string, unknown>)
      : {};
  const token = String(record.token ?? '').trim();
  if (!token) {
    throw new ILife798Error('慧生活登录成功，但未获得本机会话凭证');
  }
  const session: ILife798Session = {
    version: 1,
    token,
    uid: String(record.uid ?? record.id ?? ''),
    eid: String(record.eid ?? ''),
    phone,
    savedAt: new Date().toISOString(),
  };
  await saveILife798Session(session);
  return session;
}

export async function loadILife798Session() {
  const session = await loadEncryptedJson<ILife798Session>(SESSION_KEY);
  return session?.version === 1 && session.token ? session : null;
}

export async function saveILife798Session(session: ILife798Session) {
  await saveEncryptedJson(SESSION_KEY, session);
}

export async function clearILife798Session() {
  await clearEncryptedJson(SESSION_KEY);
}

function numberValue(value: unknown) {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function walletBalance(data: unknown) {
  if (!data || typeof data !== 'object') {
    return null;
  }
  const object = data as Record<string, unknown>;
  const candidates: Record<string, unknown>[] = [];
  if (object.aw && typeof object.aw === 'object') {
    candidates.push(object.aw as Record<string, unknown>);
  }
  if (Array.isArray(object.eps)) {
    candidates.push(
      ...object.eps.filter(
        (item): item is Record<string, unknown> =>
          !!item && typeof item === 'object',
      ),
    );
  }
  for (const wallet of candidates) {
    for (const key of ['total', 'olCash', 'balance']) {
      const value = numberValue(wallet[key]);
      if (value !== null) {
        return value;
      }
    }
  }
  return null;
}

export async function fetchILife798Home(
  session: ILife798Session,
): Promise<ILife798Home> {
  const [walletResult, deviceResult] = await Promise.allSettled([
    request('GET', '/acc/wallet/owner', { token: session.token }),
    request('GET', '/ui/app/master', { token: session.token }),
  ]);
  if (
    walletResult.status === 'rejected' &&
    walletResult.reason instanceof ILife798Error &&
    walletResult.reason.code === -99
  ) {
    throw walletResult.reason;
  }
  if (
    deviceResult.status === 'rejected' &&
    deviceResult.reason instanceof ILife798Error &&
    deviceResult.reason.code === -99
  ) {
    throw deviceResult.reason;
  }
  const devices: ILife798Device[] = [];
  if (deviceResult.status === 'fulfilled') {
    const data = deviceResult.value;
    const favorites =
      data && typeof data === 'object'
        ? (data as Record<string, unknown>).favos
        : null;
    if (Array.isArray(favorites)) {
      for (const item of favorites) {
        if (!item || typeof item !== 'object') {
          continue;
        }
        const record = item as Record<string, unknown>;
        const id = String(record.id ?? '').trim();
        if (id) {
          devices.push({
            id,
            name: String(record.name ?? '').trim() || id,
          });
        }
      }
    }
  }
  return {
    balance:
      walletResult.status === 'fulfilled'
        ? walletBalance(walletResult.value)
        : null,
    devices,
  };
}

export async function startILife798Device(
  session: ILife798Session,
  deviceId: string,
) {
  await request(
    'GET',
    `/dev/start?did=${encodeURIComponent(deviceId)}&upgrade=true&ptype=91&rcp=false`,
    { token: session.token },
  );
}

export async function stopILife798Device(
  session: ILife798Session,
  deviceId: string,
) {
  await request(
    'GET',
    `/dev/end?did=${encodeURIComponent(deviceId)}&rcp=false`,
    { token: session.token },
  );
}
