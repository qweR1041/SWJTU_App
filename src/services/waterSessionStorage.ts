import * as SecureStore from 'expo-secure-store';

export async function loadEncryptedJson<T>(key: string): Promise<T | null> {
  try {
    const raw = await SecureStore.getItemAsync(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export async function saveEncryptedJson(key: string, value: unknown) {
  await SecureStore.setItemAsync(key, JSON.stringify(value));
}

export async function clearEncryptedJson(key: string) {
  await SecureStore.deleteItemAsync(key);
}
