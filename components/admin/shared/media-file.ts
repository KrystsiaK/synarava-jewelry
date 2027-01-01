/** Shared file preview helpers for admin photo and video controls. */

export function formatMediaFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  const kilobytes = bytes / 1024;
  if (kilobytes < 1024) return `${kilobytes.toFixed(1)} KB`;
  return `${(kilobytes / 1024).toFixed(1)} MB`;
}

export function formatMediaDuration(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) return "";
  const whole = Math.round(seconds);
  const minutes = Math.floor(whole / 60);
  const rest = String(whole % 60).padStart(2, "0");
  return `${minutes}:${rest}`;
}

export function revokeMediaPreview(url: string) {
  if (url && typeof URL.revokeObjectURL === "function") URL.revokeObjectURL(url);
}

export function assignInputFile(input: HTMLInputElement | null, file: File | null) {
  if (!input) return;
  if (typeof DataTransfer === "function") {
    const transfer = new DataTransfer();
    if (file) transfer.items.add(file);
    input.files = transfer.files;
    return;
  }
  const files = file ? [file] : [];
  Object.defineProperty(input, "files", { configurable: true, value: files });
}
