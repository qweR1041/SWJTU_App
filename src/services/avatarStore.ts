import AsyncStorage from '@react-native-async-storage/async-storage';
import { File, Paths } from 'expo-file-system';

const AVATAR_KEY = 'jiaoda.profile-avatar.v1';
const AVATAR_PREFIX = 'profile-avatar-';

function fileExtension(uri: string) {
  const match = uri.split('?')[0]?.match(/\.(jpe?g|png|webp|heic)$/i);
  return match?.[1]?.toLowerCase() ?? 'jpg';
}

export const avatarStore = {
  async load(): Promise<string | null> {
    try {
      const uri = await AsyncStorage.getItem(AVATAR_KEY);
      if (!uri) {
        return null;
      }
      const file = new File(uri);
      if (!file.exists) {
        await AsyncStorage.removeItem(AVATAR_KEY);
        return null;
      }
      return uri;
    } catch {
      return null;
    }
  },

  async save(sourceUri: string): Promise<string> {
    const previousUri = await AsyncStorage.getItem(AVATAR_KEY);
    const destination = new File(
      Paths.document,
      `${AVATAR_PREFIX}${Date.now()}.${fileExtension(sourceUri)}`,
    );
    const source = new File(sourceUri);
    await source.copy(destination);
    await AsyncStorage.setItem(AVATAR_KEY, destination.uri);

    if (previousUri && previousUri !== destination.uri) {
      try {
        const previous = new File(previousUri);
        if (previous.exists) {
          previous.delete();
        }
      } catch {
        // The previous image may already have been removed by the system.
      }
    }

    return destination.uri;
  },
};
