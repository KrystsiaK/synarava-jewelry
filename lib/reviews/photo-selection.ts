import { REVIEW_PHOTO_LIMITS } from "@/lib/reviews/photo-config";

export type PhotoSelectionError = "tooMany" | "tooLarge" | "tooLargeTotal";

export type PhotoSelectionResult = {
  files: File[];
  error?: PhotoSelectionError;
};

/** Single source of truth helper: merge picked files into the current list. */
export function mergeReviewPhotoSelection(
  current: File[],
  incoming: File[],
  limits: {
    maxFiles: number;
    maxBytesPerFile: number;
    maxBytesTotal: number;
  } = REVIEW_PHOTO_LIMITS,
): PhotoSelectionResult {
  if (current.length + incoming.length > limits.maxFiles) {
    return { files: current, error: "tooMany" };
  }

  let total = current.reduce((sum, file) => sum + file.size, 0);
  const accepted: File[] = [];
  let error: PhotoSelectionError | undefined;

  for (const file of incoming) {
    if (file.size > limits.maxBytesPerFile) {
      error = "tooLarge";
      continue;
    }
    if (total + file.size > limits.maxBytesTotal) {
      error = "tooLargeTotal";
      break;
    }
    total += file.size;
    accepted.push(file);
  }

  if (accepted.length === 0) {
    return { files: current, error };
  }

  return {
    files: [...current, ...accepted].slice(0, limits.maxFiles),
    error,
  };
}

export function removeReviewPhotoAt(current: File[], index: number): File[] {
  if (index < 0 || index >= current.length) return current;
  return current.filter((_, i) => i !== index);
}
