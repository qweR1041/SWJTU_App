import {
  QuzhiCampusError,
  type QuzhiBleSession,
  type QuzhiCampusDevice,
  type QuzhiCampusSession,
} from './quzhiCampus';

function unsupported(): never {
  throw new QuzhiCampusError('蓝牙直连设备仅支持 Android 客户端');
}

export async function startQuzhiBluetoothDevice(
  _session: QuzhiCampusSession,
  _device: QuzhiCampusDevice,
): Promise<never> {
  unsupported();
}

export async function stopQuzhiBluetoothDevice(
  _session: QuzhiCampusSession,
  _device: QuzhiCampusDevice,
  _activeSession: QuzhiBleSession,
): Promise<never> {
  unsupported();
}

export async function disconnectQuzhiBluetooth() {
  return undefined;
}
