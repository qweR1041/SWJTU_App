import { md5 } from 'js-md5';
import {
  clearEncryptedJson,
  loadEncryptedJson,
  saveEncryptedJson,
} from './waterSessionStorage';

const SESSION_KEY = 'jiaoda.qzxy.session.v1';
const BASE_URL = 'https://v3-api.china-qzxy.cn';
const CLIENT_VERSION = '6.5.28';
const CONFIG_KEYS =
  'module_list,advertise_type,question_list,service_phone_list,banner_list_app,activity_list_app,aliCard_popup_config';

export type QuzhiCampusSession = {
  version: 1;
  loginCode: string;
  userId: string;
  accountId: string;
  projectId: string;
  telephone: string;
  name?: string;
  lastDevice?: QuzhiCampusDevice;
  devices?: QuzhiCampusDevice[];
  bleSessions?: Record<string, QuzhiBleSession>;
  savedAt: string;
};

export type QuzhiCampusDevice = {
  snCode: string;
  macAddress: string;
  deviceId?: string;
  name: string;
  projectId?: string;
  online: boolean;
  controlMode: 'cloud' | 'bluetooth';
  isBle?: boolean;
  realMac?: string;
  bigTypeId?: number;
  smallTypeId?: number;
};

export type QuzhiBleSession = {
  connectAddress: string;
  ledgerMac: string;
  protocolType: string;
  randomNumber: string;
  consumeDate: string;
  orderNo: string;
  startedAt: string;
};

type ApiResponse = {
  success?: boolean;
  errorCode?: number | string;
  errorMessage?: string;
  data?: unknown;
};

export class QuzhiCampusError extends Error {
  readonly code?: number;

  constructor(message: string, code?: number) {
    super(message);
    this.name = 'QuzhiCampusError';
    this.code = code;
  }
}

function smsSecret(telephone: string) {
  return md5(`${telephone.slice(0, 3)}${telephone.slice(-4)}klcx`);
}

function authFields(session: QuzhiCampusSession) {
  return {
    loginCode: session.loginCode,
    userId: session.userId,
    accountId: session.accountId,
    projectId: session.projectId,
    telephone: session.telephone,
    telPhone: session.telephone,
    phoneSystem: 'android',
    version: CLIENT_VERSION,
  };
}

function requestHeaders(projectId?: string) {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': 'application/x-www-form-urlencoded',
    'User-Agent': `QZXY-Android/${CLIENT_VERSION}`,
  };
  if (projectId) {
    headers['Config-Project'] = projectId;
    headers['Config-Keys'] = CONFIG_KEYS;
  }
  return headers;
}

async function parseResponse(response: Response) {
  if (!response.ok) {
    throw new QuzhiCampusError(`趣智校园服务返回 HTTP ${response.status}`);
  }
  let payload: ApiResponse;
  try {
    payload = (await response.json()) as ApiResponse;
  } catch {
    throw new QuzhiCampusError('趣智校园服务返回了无法解析的数据');
  }
  const code = Number(payload.errorCode);
  if (payload.success === true && code === 0) {
    return payload.data;
  }
  const message =
    String(payload.errorMessage || '').trim() || '趣智校园操作未成功';
  if (
    response.status === 401 ||
    response.status === 403 ||
    /登录|token|失效|过期|认证|未登录|请重新/i.test(message)
  ) {
    throw new QuzhiCampusError('趣智校园登录已过期，请重新登录', code);
  }
  throw new QuzhiCampusError(message, Number.isFinite(code) ? code : undefined);
}

function withQuery(path: string, fields: Record<string, string>) {
  const params = new URLSearchParams(fields);
  return `${BASE_URL}${path}${path.includes('?') ? '&' : '?'}${params}`;
}

async function get(
  path: string,
  session?: QuzhiCampusSession,
  extra?: Record<string, string>,
) {
  const fields = session ? { ...authFields(session), ...extra } : extra;
  const response = await fetch(withQuery(path, fields ?? {}), {
    method: 'GET',
    headers: requestHeaders(session?.projectId),
  });
  return parseResponse(response);
}

async function post(
  path: string,
  fields: Record<string, string>,
  session?: QuzhiCampusSession,
) {
  const body = new URLSearchParams(
    session ? { ...fields, ...authFields(session) } : fields,
  );
  const response = await fetch(`${BASE_URL}${path}`, {
    method: 'POST',
    headers: requestHeaders(session?.projectId),
    body: body.toString(),
  });
  return parseResponse(response);
}

export async function sendQuzhiCampusSms(phone: string) {
  await get('/user/verification/code/get', undefined, {
    telephone: phone,
    secret: smsSecret(phone),
    typeId: '3',
    platform: '1',
  });
}

export async function loginQuzhiCampus(phone: string, smsCode: string) {
  const data = await post('/user/registerAndLogin', {
    telephone: phone,
    smsCode,
    type: '5',
    phoneSystem: 'android',
    version: CLIENT_VERSION,
  });
  const record = data && typeof data === 'object' ? (data as Record<string, unknown>) : {};
  const account =
    record.userAccount && typeof record.userAccount === 'object'
      ? (record.userAccount as Record<string, unknown>)
      : {};
  const loginCode = String(record.loginCode ?? '').trim();
  const userId = String(record.userId ?? account.userId ?? '').trim();
  const accountId = String(account.accountId ?? '').trim();
  const projectId = String(account.projectId ?? '').trim();
  if (!loginCode || !userId || !accountId || !projectId) {
    throw new QuzhiCampusError('趣智校园登录成功，但会话字段不完整');
  }
  const session: QuzhiCampusSession = {
    version: 1,
    loginCode,
    userId,
    accountId,
    projectId,
    telephone: phone,
    name: String(account.name ?? '').trim() || undefined,
    savedAt: new Date().toISOString(),
  };
  await saveQuzhiCampusSession(session);
  return session;
}

export async function loadQuzhiCampusSession() {
  const session = await loadEncryptedJson<QuzhiCampusSession>(SESSION_KEY);
  return session?.version === 1 && session.loginCode ? session : null;
}

export async function saveQuzhiCampusSession(session: QuzhiCampusSession) {
  await saveEncryptedJson(SESSION_KEY, session);
}

export async function clearQuzhiCampusSession() {
  await clearEncryptedJson(SESSION_KEY);
}

export function quzhiCampusDevices(session: QuzhiCampusSession) {
  const stored = Array.isArray(session.devices) ? session.devices : [];
  const source = stored.length > 0
    ? stored
    : session.lastDevice
      ? [session.lastDevice]
      : [];
  const unique = new Map<string, QuzhiCampusDevice>();
  for (const device of source) {
    if (device.snCode && !unique.has(device.snCode)) {
      const isBle = device.isBle === true;
      unique.set(device.snCode, {
        ...device,
        isBle,
        controlMode: isBle ? 'bluetooth' : 'cloud',
      });
    }
  }
  return [...unique.values()];
}

export async function saveQuzhiBleSession(
  session: QuzhiCampusSession,
  snCode: string,
  activeSession: QuzhiBleSession | null,
) {
  const bleSessions = { ...(session.bleSessions ?? {}) };
  if (activeSession) {
    bleSessions[snCode] = activeSession;
  } else {
    delete bleSessions[snCode];
  }
  const saved = { ...session, bleSessions };
  await saveQuzhiCampusSession(saved);
  return saved;
}

export async function fetchQuzhiCampusBalance(session: QuzhiCampusSession) {
  const data = await get('/account/wallet', session);
  if (!data || typeof data !== 'object') {
    return null;
  }
  const value = Number((data as Record<string, unknown>).money);
  return Number.isFinite(value) ? value : null;
}

export async function fetchQuzhiActiveOrder(
  session: QuzhiCampusSession,
  snCode: string,
) {
  const data = await post(
    '/order/tcpDevice/query/rateOrder/using',
    { xfModel: '0', snCode },
    session,
  );
  if (!data || typeof data !== 'object') {
    return null;
  }
  const record = data as Record<string, unknown>;
  const orderNo = String(record.orderNo ?? '').trim();
  if (!orderNo) {
    return null;
  }
  return {
    orderNo,
    isOwner: record.isOwner === true,
    snCode:
      String(record.deviceSnCode ?? record.snCode ?? snCode)
        .replace(/[^0-9a-f]/gi, '')
        .toUpperCase() || snCode,
  };
}

export function parseQuzhiCampusDeviceCode(raw: string) {
  const trimmed = raw.trim();
  const value = (trimmed.includes(',')
    ? trimmed.slice(trimmed.lastIndexOf(',') + 1).trim()
    : trimmed)
    .replace(/[^0-9a-f]/gi, '')
    .toUpperCase();
  if (!/^[0-9A-F]{12}$/.test(value)) {
    throw new QuzhiCampusError('没有识别到 12 位趣智校园设备编号');
  }
  const macAddress = value.match(/.{2}/g)?.join(':') ?? '';
  return { snCode: value, macAddress };
}

async function projectAccountFor(
  session: QuzhiCampusSession,
  targetProjectId: string,
) {
  if (!targetProjectId || targetProjectId === session.projectId) {
    return session;
  }
  const data = await get('/user/project/list', session);
  if (!Array.isArray(data)) {
    throw new QuzhiCampusError('设备属于其他学校项目，但没有读到关联账户');
  }
  const matches = data
    .filter(
      (item): item is Record<string, unknown> =>
        !!item && typeof item === 'object',
    )
    .filter(
      (item) =>
        String(item.projectId ?? '') === targetProjectId &&
        String(item.userId ?? '') === session.userId,
    )
    .map((item) => String(item.accountId ?? '').trim())
    .filter(Boolean);
  const unique = [...new Set(matches)];
  if (unique.length !== 1) {
    throw new QuzhiCampusError('设备属于其他学校项目，账户信息不明确');
  }
  return {
    ...session,
    projectId: targetProjectId,
    accountId: unique[0]!,
  };
}

export async function fetchQuzhiCampusDevice(
  session: QuzhiCampusSession,
  macAddress: string,
) {
  const data = await get('/device/info/mac', session, { macAddress });
  if (!data || typeof data !== 'object') {
    throw new QuzhiCampusError('没有读取到该设备的信息');
  }
  const record = data as Record<string, unknown>;
  const snCode = String(record.snCode ?? '')
    .replace(/[^0-9a-f]/gi, '')
    .toUpperCase();
  if (!snCode) {
    throw new QuzhiCampusError('设备响应中没有序列号');
  }
  const device: QuzhiCampusDevice = {
    snCode,
    macAddress: String(record.macAddress ?? macAddress),
    deviceId: String(record.deviceId ?? ''),
    name: String(record.deviceName ?? record.name ?? '趣智校园设备'),
    projectId: String(record.projectId ?? session.projectId),
    online: Number(record.onlineStatusId ?? 0) === 1,
    isBle: record.isBle === true,
    controlMode: record.isBle === true ? 'bluetooth' : 'cloud',
    realMac:
      String(record.realMac ?? record.realMacAddress ?? '').trim() || undefined,
    bigTypeId: Number.isFinite(Number(record.bigTypeId))
      ? Number(record.bigTypeId)
      : undefined,
    smallTypeId: Number.isFinite(Number(record.smallTypeId))
      ? Number(record.smallTypeId)
      : undefined,
  };
  const updatedSession = await projectAccountFor(session, device.projectId ?? '');
  const devices = [
    device,
    ...quzhiCampusDevices(updatedSession).filter(
      (item) => item.snCode !== device.snCode,
    ),
  ];
  const saved = {
    ...updatedSession,
    devices,
    lastDevice: undefined,
  };
  await saveQuzhiCampusSession(saved);
  return { session: saved, device };
}

const BLE_OUTER_SIGN_KEY =
  '&key=sign-kailu-855c74a88b8b494187c99b08b8c9a744';

function sortedSignatureRaw(values: Record<string, string>) {
  return Object.keys(values)
    .sort()
    .map((key) => `${key}${values[key]}`)
    .join('');
}

function bluetoothSignature(loginCode: string, raw: string) {
  const inner = md5(`${raw}&key=${loginCode}`);
  return md5(`${inner}${BLE_OUTER_SIGN_KEY}`);
}

export function signQuzhiBluetoothRate(
  session: QuzhiCampusSession,
  deviceId: string,
  randomNumber: string,
) {
  return bluetoothSignature(
    session.loginCode,
    sortedSignatureRaw({
      deviceId,
      randomNumber: randomNumber.toLowerCase(),
      telephone: session.telephone,
      xfModel: '0',
    }),
  );
}

export function signQuzhiBluetoothUpload(
  session: QuzhiCampusSession,
  xfData: string,
) {
  return bluetoothSignature(
    session.loginCode,
    sortedSignatureRaw({
      loginCode: session.loginCode,
      telephone: session.telephone,
      xfData: xfData.toLowerCase(),
    }),
  );
}

export function signQuzhiBluetoothFail(
  session: QuzhiCampusSession,
  consumeDate: string,
) {
  return bluetoothSignature(
    session.loginCode,
    sortedSignatureRaw({
      consumeDate,
      loginCode: session.loginCode,
      telephone: session.telephone,
    }),
  );
}

async function postBluetoothRequest(
  path: string,
  fields: Record<string, string>,
  session: QuzhiCampusSession,
) {
  const body = new URLSearchParams({ ...fields, ...authFields(session) });
  const response = await fetch(`${BASE_URL}${path}`, {
    method: 'POST',
    headers: requestHeaders(session.projectId),
    body: body.toString(),
  });
  if (!response.ok) {
    throw new QuzhiCampusError(`趣智校园蓝牙服务返回 HTTP ${response.status}`);
  }
  let payload: ApiResponse;
  try {
    payload = (await response.json()) as ApiResponse;
  } catch {
    throw new QuzhiCampusError('趣智校园蓝牙服务返回了无法解析的数据');
  }
  return payload;
}

export async function requestQuzhiBluetoothRate(
  session: QuzhiCampusSession,
  input: {
    deviceId: string;
    macAddress: string;
    macType: string;
    bigTypeId: string;
    smallTypeId: string;
    protocolType: string;
    randomNumber: string;
  },
) {
  const payload = await postBluetoothRequest(
    '/order/downRate/bluetooth/rateOrder',
    {
      ...input,
      xfModel: '0',
      signature: signQuzhiBluetoothRate(
        session,
        input.deviceId,
        input.randomNumber,
      ),
    },
    session,
  );
  const code = Number(payload.errorCode);
  if (payload.success !== true || code !== 0) {
    throw new QuzhiCampusError(
      String(payload.errorMessage || '').trim() || '获取蓝牙计费信息失败',
      Number.isFinite(code) ? code : undefined,
    );
  }
  const record =
    payload.data && typeof payload.data === 'object'
      ? (payload.data as Record<string, unknown>)
      : {};
  const downData = String(record.downData ?? '').trim();
  if (!downData) {
    throw new QuzhiCampusError('服务端没有返回有效的蓝牙费率包');
  }
  return {
    downData,
    consumeDate: String(record.consumeDate ?? '').trim(),
    orderNo:
      String(record.orderNo ?? '').trim() ||
      String(record.liquidOrderNo ?? '').trim(),
  };
}

export async function uploadQuzhiBluetoothConsumption(
  session: QuzhiCampusSession,
  input: {
    protocolType: string;
    randomNumber: string;
    xfData: string;
  },
) {
  const xfData = input.xfData.toLowerCase();
  const payload = await postBluetoothRequest(
    '/order/upload/bluetooth/data',
    {
      protocolType: input.protocolType,
      randomNumber: input.randomNumber.toLowerCase(),
      xfData,
      signature: signQuzhiBluetoothUpload(session, xfData),
    },
    session,
  );
  const code = Number(payload.errorCode);
  if (![0, 206, 209].includes(code) || !payload.data) {
    throw new QuzhiCampusError(
      String(payload.errorMessage || '').trim() || '蓝牙消费数据上传失败',
      Number.isFinite(code) ? code : undefined,
    );
  }
  const record =
    payload.data && typeof payload.data === 'object'
      ? (payload.data as Record<string, unknown>)
      : {};
  return {
    clData: String(record.clData ?? '').trim(),
    upMoney: Number(record.upMoney ?? record.consumeMoney ?? 0),
  };
}

export async function reportQuzhiBluetoothFailure(
  session: QuzhiCampusSession,
  consumeDate: string,
) {
  if (!consumeDate) {
    return;
  }
  await postBluetoothRequest(
    '/order/upload/bluetooth/fail',
    {
      consumeDate,
      signature: signQuzhiBluetoothFail(session, consumeDate),
    },
    session,
  );
}

function activeOrder(data: unknown) {
  if (!data || typeof data !== 'object') {
    return null;
  }
  const record = data as Record<string, unknown>;
  const orderNo = String(record.orderNo ?? '').trim();
  if (!orderNo) {
    return null;
  }
  return {
    orderNo,
    snCode: String(record.deviceSnCode ?? record.snCode ?? '')
      .replace(/[^0-9a-f]/gi, '')
      .toUpperCase(),
  };
}

export async function startQuzhiCampusDevice(
  session: QuzhiCampusSession,
  snCode: string,
) {
  const existing = await post(
    '/order/tcpDevice/query/rateOrder/using',
    { xfModel: '0', snCode },
    session,
  );
  const current = activeOrder(existing);
  if (current) {
    return { orderNo: current.orderNo, alreadyRunning: true };
  }

  await post(
    '/order/tcpDevice/downRate/rateOrder',
    { xfModel: '0', snCode },
    session,
  );

  for (let attempt = 0; attempt < 9; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 700));
    try {
      const data = await post(
        '/order/tcpDevice/query/downRateResult',
        { snCode },
        session,
      );
      const orderNo = String(
        data && typeof data === 'object'
          ? (data as Record<string, unknown>).orderNo ?? ''
          : '',
      ).trim();
      if (orderNo) {
        return { orderNo, alreadyRunning: false };
      }
    } catch {
      // The server may still be preparing the valve; retry a bounded number.
    }
  }
  throw new QuzhiCampusError(
    '开阀请求已经提交，但尚未确认成功。请先在设备上确认状态，不要重复启动。',
  );
}

export async function stopQuzhiCampusDevice(
  session: QuzhiCampusSession,
  snCode: string,
  orderNo: string,
) {
  await post(
    '/order/tcpDevice/closeOrder',
    { snCode, orderNo },
    session,
  );
  for (let attempt = 0; attempt < 9; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    try {
      const data = await post(
        '/order/tcpDevice/query/rateOrder/using',
        { xfModel: '0', snCode },
        session,
      );
      const current = activeOrder(data);
      if (!current || current.orderNo !== orderNo) {
        return;
      }
    } catch {
      // Keep checking without sending a second close command.
    }
  }
  throw new QuzhiCampusError(
    '关阀请求已经提交，但设备仍未确认停止。请检查现场设备后再试。',
  );
}
