// A picked file's contents, on the web: the picker hands back a blob: or
// data: address, which fetch() reads. The phone app's twin is picked-file.ts.

/** The file, to upload or to read. */
export async function readPickedFile(uri: string): Promise<Blob | ArrayBuffer> {
  return (await fetch(uri)).blob();
}

/** Its size in bytes, or null when it can't be told. */
export async function pickedFileSize(uri: string): Promise<number | null> {
  try {
    return (await (await fetch(uri)).blob()).size;
  } catch {
    return null;
  }
}

/** The file read as UTF-8 text (a .csv). */
export async function readPickedText(uri: string): Promise<string> {
  return (await fetch(uri)).text();
}
