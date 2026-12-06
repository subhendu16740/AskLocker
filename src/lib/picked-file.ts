// A picked file's contents, in the phone app: read with expo-file-system.
//
// React Native's fetch() of a picked file's uri failed on Android ("Network
// request failed"), before anything was sent, so the phone app reads the
// file itself and uploads its bytes (Supabase's advice for React Native,
// where a Blob upload can arrive empty). The web's twin is
// picked-file.web.ts, which Metro uses for the web.

import { File } from 'expo-file-system';

/** The file's bytes, to upload or to read. */
export async function readPickedFile(uri: string): Promise<Blob | ArrayBuffer> {
  const bytes = await new File(uri).bytes();
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
}

/** Its size in bytes, or null when it can't be told. */
export async function pickedFileSize(uri: string): Promise<number | null> {
  try {
    const file = new File(uri);
    return file.exists ? file.size : null;
  } catch {
    return null;
  }
}

/** The file read as UTF-8 text (a .csv). */
export async function readPickedText(uri: string): Promise<string> {
  return new File(uri).text();
}
