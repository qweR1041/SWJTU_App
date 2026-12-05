import * as aesjs from 'aes-js';
// Native implementation of the KLXCX water-control BLE protocol.
import {
  BleManager,
  State,
  fullUUID,
  type Characteristic,
  type Subscription,
} from 'react-native-ble-plx';
import { PermissionsAndroid, Platform } from 'react-native';
import {
  QuzhiCampusError,
  fetchQuzhiActiveOrder,
  requestQuzhiBluetoothRate,
  saveQuzhiBleSession,
  uploadQuzhiBluetoothConsumption,
  type QuzhiBleSession,
  type QuzhiCampusDevice,
  type QuzhiCampusSession,
} from './quzhiCampus';

const SERVICE_UUID = fullUUID('FF00');
const NOTIFY_UUID = fullUUID('FF01');
const WRITE_UUID = fullUUID('FF02');

const CMD_QUERY = 0x23;
const CMD_RATE = 0x21;
const CMD_CLOSE = 0x22;
const CMD_COLLECT = 0x85;
const CMD_WRITE_BACK = 0x86;
const ACK_OK = 0x80;
const CHUNK_SIZE = 20;
const AES_KEY = '20210118klcx@002';

type DeviceState = {
  protocolType: string;
  randomNumber: string;
  state: number;
  devType: number;
  a1: number;
};

type PendingReply = {
  command: number;
  resolve: (payload: Uint8Array) => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
};

function sleep(milliseconds: number) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function toHex(bytes: Uint8Array) {
  return [...bytes]
    .map((value) => value.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
}

function fromHex(value: string) {
  const normalized = value.replace(/\s+/g, '');
  if (!normalized || normalized.length % 2 !== 0) {
    return null;
  }
  const result = new Uint8Array(normalized.length / 2);
  for (let index = 0; index < result.length; index += 1) {
    const byte = Number.parseInt(
      normalized.slice(index * 2, index * 2 + 2),
      16,
    );
    if (!Number.isFinite(byte)) {
      return null;
    }
    result[index] = byte;
  }
  return result;
}

const BASE64_ALPHABET =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function bytesToBase64(input: Uint8Array) {
  let result = '';
  for (let index = 0; index < input.length; index += 3) {
    const first = input[index]!;
    const second = input[index + 1];
    const third = input[index + 2];
    result += BASE64_ALPHABET[first >> 2];
    result +=
      BASE64_ALPHABET[
        ((first & 0x03) << 4) | (second === undefined ? 0 : second >> 4)
      ];
    result +=
      second === undefined
        ? '='
        : BASE64_ALPHABET[
            ((second & 0x0f) << 2) | (third === undefined ? 0 : third >> 6)
          ];
    result += remainingBase64Character(third);
  }
  return result;
}

function remainingBase64Character(third: number | undefined) {
  if (third === undefined) {
    return '=';
  }
  return BASE64_ALPHABET[third & 0x3f];
}

function base64ToBytes(input: string) {
  const bytes: number[] = [];
  const values: number[] = [];
  for (const character of input) {
    if (character === '=') {
      break;
    }
    const value = BASE64_ALPHABET.indexOf(character);
    if (value < 0) {
      continue;
    }
    values.push(value);
    if (values.length === 4) {
      bytes.push(
        (values[0]! << 2) | (values[1]! >> 4),
        ((values[1]! & 0x0f) << 4) | (values[2]! >> 2),
        ((values[2]! & 0x03) << 6) | values[3]!,
      );
      values.length = 0;
    }
  }
  if (values.length === 2) {
    bytes.push((values[0]! << 2) | (values[1]! >> 4));
  } else if (values.length === 3) {
    bytes.push(
      (values[0]! << 2) | (values[1]! >> 4),
      ((values[1]! & 0x0f) << 4) | (values[2]! >> 2),
    );
  }
  return new Uint8Array(bytes);
}

function normalizeMac(value: string) {
  const compact = value.replace(/[^0-9A-F]/gi, '').toUpperCase();
  return compact.length === 12 ? compact : '';
}

function connectAddressFor(ledgerMac: string) {
  const normalized = normalizeMac(ledgerMac);
  if (!normalized) {
    return '';
  }
  const first = Number.parseInt(normalized.slice(0, 2), 16);
  if ((first & 0xc0) !== 0) {
    return normalized;
  }
  return `${(first | 0xc0).toString(16).padStart(2, '0').toUpperCase()}${normalized.slice(2)}`;
}

function formattedMac(value: string) {
  return normalizeMac(value).match(/.{2}/g)?.join(':') ?? value;
}

function buildFrame(
  command: number,
  data: Uint8Array = new Uint8Array(),
) {
  const length = data.length + 3;
  const frame = new Uint8Array(data.length + 8);
  frame[0] = 0x60;
  frame[1] = 0x00;
  frame[2] = length;
  frame[3] = 0x80;
  frame[4] = command;
  frame[5] = 0x00;
  frame.set(data, 6);
  let sum = 0x80 + command;
  for (const value of data) {
    sum += value;
  }
  frame[6 + data.length] = sum % 256;
  frame[7 + data.length] = 0x16;
  return frame;
}

function frameToWire(frame: Uint8Array) {
  const text = `#${toHex(frame)}\n`;
  return new Uint8Array([...text].map((character) => character.charCodeAt(0)));
}

function parseWireFrame(wire: Uint8Array) {
  if (wire.length < 2 || wire[wire.length - 1] !== 0x0a) {
    return null;
  }
  const start = wire[0] === 0x23 ? 1 : 0;
  const hex = [...wire.slice(start, -1)]
    .map((value) => String.fromCharCode(value))
    .join('');
  const frame = fromHex(hex);
  if (!frame || frame.length < 8 || frame[0] !== 0x60) {
    return null;
  }
  const length = frame[2]!;
  if (frame.length !== length + 5 || frame[frame.length - 1] !== 0x16) {
    return null;
  }
  const dataLength = length - 3;
  let sum = (frame[3]! + frame[4]!) % 256;
  for (let index = 0; index < dataLength; index += 1) {
    sum = (sum + frame[6 + index]!) % 256;
  }
  if (frame[frame.length - 2] !== sum) {
    return null;
  }
  return {
    command: frame[4]!,
    payload: frame.slice(6, 6 + dataLength),
  };
}

function parseDeviceState(payload: Uint8Array): DeviceState | null {
  if (payload.length === 0 || payload[0] !== ACK_OK) {
    return null;
  }
  if (payload.length === 28) {
    return {
      protocolType: '',
      randomNumber: toHex(payload.slice(21, 23)),
      state: payload[19]!,
      devType: payload[23]!,
      a1: payload[24]!,
    };
  }
  if (payload.length >= 31) {
    return {
      protocolType: payload[19]!.toString(16).padStart(2, '0').toUpperCase(),
      randomNumber: toHex(payload.slice(24, 28)),
      state: payload[28]!,
      devType: payload[29]!,
      a1: payload[30]!,
    };
  }
  return null;
}

function stripPadding(bytes: Uint8Array) {
  if (bytes.length === 0) {
    return bytes;
  }
  const padding = bytes[bytes.length - 1]!;
  if (padding > 0 && padding <= bytes.length) {
    const start = bytes.length - padding;
    let valid = true;
    for (let index = start; index < bytes.length; index += 1) {
      if (bytes[index] !== padding) {
        valid = false;
        break;
      }
    }
    if (valid) {
      return bytes.slice(0, start);
    }
  }
  const zero = bytes.indexOf(0);
  return zero >= 0 ? bytes.slice(0, zero) : bytes;
}

function decryptDeviceData(encrypted: string) {
  if (!encrypted) {
    return '';
  }
  try {
    const cipher = base64ToBytes(encrypted);
    if (!cipher.length || cipher.length % 16 !== 0) {
      return '';
    }
    const key = new Uint8Array(
      [...AES_KEY].map((character) => character.charCodeAt(0)),
    );
    const decrypted = new aesjs.ModeOfOperation.ecb(key).decrypt(cipher);
    const plain = stripPadding(decrypted);
    return [...plain].map((value) => String.fromCharCode(value)).join('');
  } catch {
    return '';
  }
}

function bleErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : '蓝牙操作失败';
}

async function requestBluetoothPermissions() {
  if (Platform.OS !== 'android') {
    throw new QuzhiCampusError('当前蓝牙直连仅在 Android 版提供');
  }
  if (Number(Platform.Version) >= 31) {
    const result = await PermissionsAndroid.requestMultiple([
      PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
      PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
    ]);
    if (
      result[PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN] !==
        PermissionsAndroid.RESULTS.GRANTED ||
      result[PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT] !==
        PermissionsAndroid.RESULTS.GRANTED
    ) {
      throw new QuzhiCampusError('需要蓝牙扫描和连接权限才能控制水控设备');
    }
    return;
  }

  const result = await PermissionsAndroid.request(
    PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
  );
  if (result !== PermissionsAndroid.RESULTS.GRANTED) {
    throw new QuzhiCampusError('旧版 Android 需要定位权限才能连接蓝牙设备');
  }
}

class QuzhiBleConnection {
  private manager = new BleManager();
  private connectedId = '';
  private notification: Subscription | null = null;
  private receiveBuffer: number[] = [];
  private pending: PendingReply | null = null;

  async connect(ledgerMac: string, realMac?: string) {
    await requestBluetoothPermissions();
    const state = await this.manager.state();
    if (state === State.PoweredOff) {
      await this.manager.enable();
      await sleep(700);
    }
    if ((await this.manager.state()) !== State.PoweredOn) {
      throw new QuzhiCampusError('请先开启手机蓝牙');
    }

    const address = normalizeMac(realMac ?? connectAddressFor(ledgerMac));
    if (!address) {
      throw new QuzhiCampusError('设备缺少有效的蓝牙 MAC 地址');
    }
    const connectId = formattedMac(address);

    if (this.connectedId === connectId && this.notification) {
      try {
        if (await this.manager.isDeviceConnected(connectId)) {
          return connectId;
        }
      } catch {
        // Fall through and establish a fresh connection.
      }
    }

    await this.disconnect();
    try {
      await this.manager.connectToDevice(connectId, {
        timeout: 15_000,
        refreshGatt: 'OnConnected',
      });
      await this.manager.discoverAllServicesAndCharacteristicsForDevice(
        connectId,
      );
      const services = await this.manager.servicesForDevice(connectId);
      if (!services.some((service) => service.uuid.toLowerCase() === SERVICE_UUID)) {
        throw new QuzhiCampusError('该设备不支持趣智校园蓝牙水控协议');
      }
      const characteristics =
        await this.manager.characteristicsForDevice(connectId, SERVICE_UUID);
      const hasNotify = characteristics.some(
        (item) => item.uuid.toLowerCase() === NOTIFY_UUID,
      );
      const hasWrite = characteristics.some(
        (item) => item.uuid.toLowerCase() === WRITE_UUID,
      );
      if (!hasNotify || !hasWrite) {
        throw new QuzhiCampusError('设备缺少蓝牙水控所需的通信特征');
      }

      this.connectedId = connectId;
      this.receiveBuffer = [];
      this.notification = this.manager.monitorCharacteristicForDevice(
        connectId,
        SERVICE_UUID,
        NOTIFY_UUID,
        (error, characteristic) => {
          if (error) {
            this.failPending(error);
            return;
          }
          if (characteristic?.value) {
            this.consumeNotification(characteristic);
          }
        },
        'jiaoda-qzxy-notify',
      );
      await sleep(350);
      return connectId;
    } catch (error) {
      await this.disconnect();
      throw new QuzhiCampusError(bleErrorMessage(error));
    }
  }

  async disconnect() {
    this.notification?.remove();
    this.notification = null;
    this.receiveBuffer = [];
    if (this.pending) {
      clearTimeout(this.pending.timer);
      this.pending.reject(new QuzhiCampusError('蓝牙连接已断开'));
      this.pending = null;
    }
    if (this.connectedId) {
      const id = this.connectedId;
      this.connectedId = '';
      try {
        await this.manager.cancelDeviceConnection(id);
      } catch {
        // The device may already be disconnected.
      }
    }
  }

  private consumeNotification(characteristic: Characteristic) {
    this.receiveBuffer.push(...base64ToBytes(characteristic.value ?? ''));
    while (true) {
      const end = this.receiveBuffer.indexOf(0x0a);
      if (end < 0) {
        return;
      }
      const wire = new Uint8Array(this.receiveBuffer.slice(0, end + 1));
      this.receiveBuffer.splice(0, end + 1);
      const frame = parseWireFrame(wire);
      if (!frame || !this.pending) {
        continue;
      }
      if (frame.command === this.pending.command) {
        const current = this.pending;
        this.pending = null;
        clearTimeout(current.timer);
        current.resolve(frame.payload);
      }
    }
  }

  private failPending(error: Error) {
    if (!this.pending) {
      return;
    }
    const current = this.pending;
    this.pending = null;
    clearTimeout(current.timer);
    current.reject(error);
  }

  private async writeWire(wire: Uint8Array) {
    if (!this.connectedId) {
      throw new QuzhiCampusError('蓝牙设备尚未连接');
    }
    for (let offset = 0; offset < wire.length; offset += CHUNK_SIZE) {
      const chunk = wire.slice(offset, offset + CHUNK_SIZE);
      await this.manager.writeCharacteristicWithResponseForDevice(
        this.connectedId,
        SERVICE_UUID,
        WRITE_UUID,
        bytesToBase64(chunk),
      );
      if (offset + CHUNK_SIZE < wire.length) {
        await sleep(20);
      }
    }
  }

  private sendAndAwait(
    command: number,
    data: Uint8Array = new Uint8Array(),
    timeout = 8_000,
  ) {
    if (!this.connectedId) {
      throw new QuzhiCampusError('蓝牙设备尚未连接');
    }
    if (this.pending) {
      throw new QuzhiCampusError('蓝牙命令正在处理中，请稍后重试');
    }
    this.receiveBuffer = [];

    return new Promise<Uint8Array>((resolve, reject) => {
      const timer = setTimeout(() => {
        if (this.pending?.command === command) {
          this.pending = null;
          reject(new QuzhiCampusError('设备蓝牙响应超时，请靠近后重试'));
        }
      }, timeout);
      this.pending = { command, resolve, reject, timer };
      void this.writeWire(frameToWire(buildFrame(command, data))).catch(
        (error) => {
          this.failPending(new QuzhiCampusError(bleErrorMessage(error)));
        },
      );
    });
  }

  async query() {
    const payload = await this.sendAndAwait(
      CMD_QUERY,
      new Uint8Array([0]),
    );
    const state = parseDeviceState(payload);
    if (!state) {
      throw new QuzhiCampusError('无法解析设备状态');
    }
    return state;
  }

  async writeRate(data: Uint8Array) {
    const payload = await this.sendAndAwait(CMD_RATE, data);
    return payload[0] === ACK_OK;
  }

  async closeValve() {
    const payload = await this.sendAndAwait(
      CMD_CLOSE,
      new Uint8Array([0]),
    );
    return payload[0] === ACK_OK;
  }

  async collect() {
    return this.sendAndAwait(CMD_COLLECT, new Uint8Array([0]));
  }

  async writeBack(data: Uint8Array) {
    const payload = await this.sendAndAwait(CMD_WRITE_BACK, data);
    return payload[0] === ACK_OK;
  }
}

const bleConnection = new QuzhiBleConnection();

export function disconnectQuzhiBluetooth() {
  return bleConnection.disconnect();
}

async function uploadConsumption(
  session: QuzhiCampusSession,
  state: DeviceState,
) {
  const payload = await bleConnection.collect();
  if (payload.length < 42 || payload[0] !== ACK_OK) {
    throw new QuzhiCampusError('没有读取到有效的消费数据');
  }
  const xfData = toHex(payload).toLowerCase();
  const uploaded = await uploadQuzhiBluetoothConsumption(session, {
    protocolType: state.protocolType,
    randomNumber: state.randomNumber,
    xfData,
  });
  const plain = decryptDeviceData(uploaded.clData);
  const writeBackHex = plain.includes('-') ? plain.slice(plain.indexOf('-') + 1) : '';
  const writeBackData = writeBackHex ? fromHex(writeBackHex) : null;
  let recordCleared = false;
  if (writeBackData?.length) {
    try {
      recordCleared = await bleConnection.writeBack(writeBackData);
    } catch {
      // The server has already recorded the bill. Do not report it as failed.
    }
  }
  return { ...uploaded, recordCleared };
}

export async function startQuzhiBluetoothDevice(
  session: QuzhiCampusSession,
  device: QuzhiCampusDevice,
) {
  if (!device.deviceId) {
    throw new QuzhiCampusError('设备信息缺少 deviceId，无法申请蓝牙费率');
  }
  const ledgerMac = normalizeMac(device.macAddress);
  if (!ledgerMac) {
    throw new QuzhiCampusError('设备缺少有效的台账 MAC 地址');
  }

  try {
    const connectAddress = await bleConnection.connect(
      ledgerMac,
      device.realMac,
    );
    const state = await bleConnection.query();
    if (state.state === 3 || state.state === 6) {
      await uploadConsumption(session, state);
      await bleConnection.disconnect();
      throw new QuzhiCampusError('上一笔消费已结算，请重新点击开始洗浴');
    }
    if (state.state === 1) {
      const currentOrder = await fetchQuzhiActiveOrder(
        session,
        device.snCode,
      );
      if (
        !currentOrder?.isOwner ||
        currentOrder.snCode !== device.snCode
      ) {
        throw new QuzhiCampusError('设备正在被其他账号使用');
      }
      const recoveredSession: QuzhiBleSession = {
        connectAddress,
        ledgerMac,
        protocolType: state.protocolType,
        randomNumber: state.randomNumber,
        consumeDate: '',
        orderNo: currentOrder.orderNo,
        startedAt: new Date().toISOString(),
      };
      const savedSession = await saveQuzhiBleSession(
        session,
        device.snCode,
        recoveredSession,
      );
      return {
        activeSession: recoveredSession,
        session: savedSession,
        confirmed: true,
        recovered: true,
      };
    }
    if (state.state !== 0) {
      throw new QuzhiCampusError('设备正在使用中');
    }

    const rate = await requestQuzhiBluetoothRate(session, {
      deviceId: device.deviceId,
      macAddress: ledgerMac,
      macType: `${state.devType.toString(16).padStart(2, '0')}${state.a1.toString(16).padStart(2, '0')}`,
      bigTypeId: String(device.bigTypeId ?? 0),
      smallTypeId: String(device.smallTypeId ?? 0),
      protocolType: state.protocolType,
      randomNumber: state.randomNumber,
    });
    const rateData = fromHex(rate.downData);
    if (!rateData?.length) {
      throw new QuzhiCampusError('服务端返回的蓝牙费率包无效');
    }

    const activeSession: QuzhiBleSession = {
      connectAddress,
      ledgerMac,
      protocolType: state.protocolType,
      randomNumber: state.randomNumber,
      consumeDate: rate.consumeDate,
      orderNo: rate.orderNo,
      startedAt: new Date().toISOString(),
    };
    const savedSession = await saveQuzhiBleSession(
      session,
      device.snCode,
      activeSession,
    );
    try {
      const opened = await bleConnection.writeRate(rateData);
      return {
        activeSession,
        session: savedSession,
        confirmed: opened,
        recovered: false,
      };
    } catch {
      await bleConnection.disconnect();
      return {
        activeSession,
        session: savedSession,
        confirmed: false,
        recovered: false,
      };
    }
  } catch (error) {
    await bleConnection.disconnect();
    throw error instanceof QuzhiCampusError
      ? error
      : new QuzhiCampusError(bleErrorMessage(error));
  }
}

export async function stopQuzhiBluetoothDevice(
  session: QuzhiCampusSession,
  device: QuzhiCampusDevice,
  activeSession: QuzhiBleSession,
) {
  try {
    async function connectForSettlement() {
      let lastError: unknown;
      for (let attempt = 0; attempt < 2; attempt += 1) {
        if (attempt > 0) {
          await sleep(600);
        }
        try {
          await bleConnection.connect(
            activeSession.ledgerMac,
            activeSession.connectAddress,
          );
          return;
        } catch (error) {
          lastError = error;
        }
      }
      throw new QuzhiCampusError(
        `无法连接设备完成结算：${bleErrorMessage(lastError)}`,
      );
    }

    await connectForSettlement();
    let state = await bleConnection.query();

    if (state.state === 0) {
      const savedSession = await saveQuzhiBleSession(
        session,
        device.snCode,
        null,
      );
      return {
        session: savedSession,
        upMoney: 0,
        recordCleared: true,
      };
    }

    if (state.state !== 3 && state.state !== 6) {
      const closed = await bleConnection.closeValve();
      if (!closed) {
        throw new QuzhiCampusError(
          '设备未确认关闭，请靠近设备后再次点击结束洗浴',
        );
      }

      await bleConnection.disconnect();
      await sleep(350);
      await connectForSettlement();

      for (let attempt = 0; attempt < 5; attempt += 1) {
        state = await bleConnection.query();
        if (state.state === 0 || state.state === 3 || state.state === 6) {
          break;
        }
        await sleep(500);
      }
    }

    if (state.state === 0) {
      const savedSession = await saveQuzhiBleSession(
        session,
        device.snCode,
        null,
      );
      return {
        session: savedSession,
        upMoney: 0,
        recordCleared: true,
      };
    }

    if (state.state !== 3 && state.state !== 6) {
      throw new QuzhiCampusError(
        '关闭指令已受理，但设备尚未进入可结算状态。请稍后再次点击结束洗浴。',
      );
    }

    let uploaded:
      | Awaited<ReturnType<typeof uploadConsumption>>
      | undefined;
    let uploadError: unknown;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      if (attempt > 0) {
        await sleep(800);
      }
      try {
        uploaded = await uploadConsumption(session, state);
        break;
      } catch (error) {
        uploadError = error;
      }
    }
    if (!uploaded) {
      throw new QuzhiCampusError(
        `设备已关闭，但消费结算未完成：${bleErrorMessage(uploadError)}。请再次点击结束洗浴重试。`,
      );
    }

    const savedSession = await saveQuzhiBleSession(
      session,
      device.snCode,
      null,
    );
    return {
      session: savedSession,
      upMoney: uploaded.upMoney,
      recordCleared: uploaded.recordCleared,
    };
  } finally {
    await bleConnection.disconnect();
  }
}
