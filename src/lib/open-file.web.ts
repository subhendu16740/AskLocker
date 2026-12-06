// On the web a document's file opens in a new tab; the phone app's twin is
// open-file.ts.

export async function openFileOnDevice(url: string, _fileName: string, _fileType: string): Promise<void> {
  window.open(url, '_blank', 'noopener');
}
