/**
 * Small, dependency-free async file-reading helpers.
 *
 * These replace the legacy callback-based `FileReader` usage with the modern
 * non-blocking `File.text()` / `File.arrayBuffer()` APIs (with a safe
 * FileReader fallback for older browsers).
 */

/** Checks if a given File or Blob is a ZIP archive without pulling in jszip. */
export function isZipFile(file: File | Blob): boolean {
  const isZipType = file.type === 'application/zip' || file.type === 'application/x-zip-compressed';
  const hasZipName =
    'name' in file &&
    typeof (file as File).name === 'string' &&
    (file as File).name.toLowerCase().endsWith('.zip');
  return isZipType || hasZipName;
}

/** Read a text file without blocking the main thread with FileReader callbacks. */
export async function readFileAsText(file: File | Blob): Promise<string> {
  if (typeof (file as File).text === 'function') {
    return (file as File).text();
  }
  // Fallback for environments without Blob.prototype.text
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read file.'));
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.readAsText(file);
  });
}
