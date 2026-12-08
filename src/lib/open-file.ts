// Opening or keeping a document's file, in the phone app.
//
// The file is fetched into the app's cache, then Android's own sheet offers
// what to do with it: open it in a PDF reader or a photo viewer, save it to
// Files or Drive, or send it. Opening its address in the browser instead left
// a photo in a browser tab and saved nothing. The web's twin is
// open-file.web.ts.

import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { isSaveable, mimeTypeFor } from './file-types';

export async function openFileOnDevice(url: string, fileName: string, fileType: string): Promise<void> {
  const safeName = fileName.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '_').trim().slice(-120) || 'document';
  const file = await File.downloadFileAsync(url, new File(Paths.cache, safeName), { idempotent: true });
  await Sharing.shareAsync(file.uri, {
    mimeType: isSaveable(fileType) ? mimeTypeFor(fileType) : undefined,
    dialogTitle: fileName,
  });
}
