const MAX_VIDEO_BYTES = 100 * 1024 * 1024;

export type SiteVideoUploadProgress = {
  loaded: number;
  total: number;
};

/** Drop video files so a 100 MB upload never enters a page Server Action. */
export function stripVideoFiles(formData: FormData) {
  for (const [key, value] of [...formData.entries()]) {
    if (!(value instanceof File) || value.size === 0) continue;
    const video = value.type.startsWith("video/")
      || value.type === "application/mp4"
      || /\.(?:mp4|m4v|webm)$/i.test(value.name);
    if (video) formData.delete(key);
  }
  return formData;
}

export function uploadSiteVideo(input: {
  file: File;
  slot: string;
  signal?: AbortSignal;
  onProgress?: (progress: SiteVideoUploadProgress) => void;
}): Promise<{ url: string }> {
  if (input.file.size > MAX_VIDEO_BYTES) {
    return Promise.reject(new Error(`“${input.file.name}” must be 100 MB or smaller. Nothing changed.`));
  }

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const body = new FormData();
    body.set("slot", input.slot);
    body.set("file", input.file, input.file.name);

    const abort = () => xhr.abort();
    input.signal?.addEventListener("abort", abort);

    xhr.open("POST", "/admin/api/videos");
    xhr.responseType = "json";
    xhr.upload.onprogress = (event) => {
      if (!event.lengthComputable) return;
      input.onProgress?.({ loaded: event.loaded, total: event.total });
    };
    xhr.onload = () => {
      input.signal?.removeEventListener("abort", abort);
      const payload = xhr.response && typeof xhr.response === "object" ? xhr.response as { url?: string; error?: string } : {};
      if (xhr.status >= 200 && xhr.status < 300 && typeof payload.url === "string") {
        resolve({ url: payload.url });
        return;
      }
      reject(new Error(payload.error || "Video upload failed. Nothing changed."));
    };
    xhr.onerror = () => {
      input.signal?.removeEventListener("abort", abort);
      reject(new Error("Video upload failed. Nothing changed."));
    };
    xhr.onabort = () => {
      input.signal?.removeEventListener("abort", abort);
      reject(new Error("Video upload cancelled. Nothing changed."));
    };
    xhr.send(body);
  });
}
