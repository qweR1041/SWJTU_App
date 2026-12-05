import * as SecureStore from 'expo-secure-store';

const SESSION_KEY = 'jiaoda.yethan.session.v1';
const SESSION_VERSION = 1;

export type YethanSession = {
  version: 1;
  cookies: string;
  authorization?: string;
  ytoken?: string;
  savedAt: string;
  expiresAt?: string;
};

export type YethanSessionInput = Omit<YethanSession, 'version' | 'savedAt'>;

let memorySession: YethanSession | null = null;

function parseSession(raw: string): YethanSession | null {
  try {
    const parsed = JSON.parse(raw) as Partial<YethanSession>;
    if (
      parsed.version !== SESSION_VERSION ||
      typeof parsed.cookies !== 'string' ||
      typeof parsed.savedAt !== 'string'
    ) {
      return null;
    }

    return {
      version: SESSION_VERSION,
      cookies: parsed.cookies,
      authorization:
        typeof parsed.authorization === 'string' ? parsed.authorization : undefined,
      ytoken: typeof parsed.ytoken === 'string' ? parsed.ytoken : undefined,
      savedAt: parsed.savedAt,
      expiresAt: typeof parsed.expiresAt === 'string' ? parsed.expiresAt : undefined,
    };
  } catch {
    return null;
  }
}

async function canUseSecureStore() {
  try {
    return await SecureStore.isAvailableAsync();
  } catch {
    return false;
  }
}

/**
 * Stores the session in iOS Keychain or Android Keystore-backed storage.
 * Web preview keeps credentials in memory only and never writes them to localStorage.
 */
export const yethanSessionStore = {
  async save(input: YethanSessionInput): Promise<void> {
    if (!input.cookies.trim()) {
      throw new Error('A valid Yethan cookie session is required.');
    }

    const session: YethanSession = {
      version: SESSION_VERSION,
      cookies: input.cookies,
      authorization: input.authorization,
      ytoken: input.ytoken,
      savedAt: new Date().toISOString(),
      expiresAt: input.expiresAt,
    };

    if (await canUseSecureStore()) {
      await SecureStore.setItemAsync(SESSION_KEY, JSON.stringify(session));
      memorySession = null;
      return;
    }

    memorySession = session;
  },

  async load(): Promise<YethanSession | null> {
    if (!(await canUseSecureStore())) {
      return memorySession;
    }

    const raw = await SecureStore.getItemAsync(SESSION_KEY);
    return raw ? parseSession(raw) : null;
  },

  async clear(): Promise<void> {
    memorySession = null;
    if (await canUseSecureStore()) {
      await SecureStore.deleteItemAsync(SESSION_KEY);
    }
  },

  async hasSession(): Promise<boolean> {
    return (await this.load()) !== null;
  },
};
