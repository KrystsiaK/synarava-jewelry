"use client";

import { useEffect, useRef, useState } from "react";
import { Play } from "lucide-react";

import { AdminButton } from "@/components/admin/shared/admin-button";
import { AdminVideoField } from "@/components/admin/shared/admin-video-field";
import { ImageFileField } from "@/components/admin/shared/image-file-field";
import { resolveSiteVideoMimeType } from "@/lib/media/video-mime";

const MEDIA_ACCEPT = "image/*,video/mp4,video/webm,application/mp4,.mp4,.webm,.m4v";
const MAX_VIDEO_BYTES = 100 * 1024 * 1024;

function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  const kilobytes = bytes / 1024;
  if (kilobytes < 1024) return `${kilobytes.toFixed(1)} KB`;
  return `${(kilobytes / 1024).toFixed(1)} MB`;
}

function formatDuration(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) return "";
  const whole = Math.round(seconds);
  const minutes = Math.floor(whole / 60);
  const rest = String(whole % 60).padStart(2, "0");
  return `${minutes}:${rest}`;
}

function isVideoFile(file: File) {
  return Boolean(resolveSiteVideoMimeType({ mimeType: file.type, filename: file.name }));
}

function revokePreview(url: string) {
  if (url && typeof URL.revokeObjectURL === "function") URL.revokeObjectURL(url);
}

function assignFile(input: HTMLInputElement | null, file: File | null) {
  if (!input) return;
  if (typeof DataTransfer === "function") {
    const transfer = new DataTransfer();
    if (file) transfer.items.add(file);
    input.files = transfer.files;
  }
  input.dispatchEvent(new Event("change", { bubbles: true }));
}

export type AdminMediaFieldProps = {
  photoName?: string;
  videoUrlName: string;
  removeVideoFieldName?: string;
  removePhotoFieldName?: string;
  currentVideoUrl?: string | null;
  currentPhotoUrl?: string | null;
  photoAlt?: string;
  allowPhoto?: boolean;
  onPendingVideoChange?: (file: File | null) => void;
  onVideoPresenceChange?: (hasVideo: boolean) => void;
};

/**
 * One photo-or-video card. Photos still go through ImageFileField; videos stay
 * off the named form fields and are uploaded on Save through /admin/api/videos.
 */
export function AdminMediaField({
  photoName,
  videoUrlName,
  removeVideoFieldName,
  removePhotoFieldName = "removeHeroImage",
  currentVideoUrl,
  currentPhotoUrl,
  photoAlt = "Current image",
  allowPhoto = true,
  onPendingVideoChange,
  onVideoPresenceChange,
}: AdminMediaFieldProps) {
  const [pendingVideo, setPendingVideo] = useState<File | null>(null);
  const [pendingPhoto, setPendingPhoto] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState("");
  const [videoPreview, setVideoPreview] = useState("");
  const [durationLabel, setDurationLabel] = useState("");
  const [removeVideo, setRemoveVideo] = useState(false);
  const [removePhoto, setRemovePhoto] = useState(false);
  const [chooseError, setChooseError] = useState("");
  const mediaInputRef = useRef<HTMLInputElement>(null);
  const photoHostRef = useRef<HTMLDivElement>(null);
  const videoHostRef = useRef<HTMLDivElement>(null);
  const photoPreviewRef = useRef("");
  const videoPreviewRef = useRef("");

  const savedVideo = currentVideoUrl?.trim() ?? "";
  const savedPhoto = currentPhotoUrl?.trim() ?? "";
  const showingVideo = Boolean(pendingVideo) || (Boolean(savedVideo) && !removeVideo);
  const showingPhoto = Boolean(pendingPhoto) || (Boolean(savedPhoto) && !removePhoto);
  const videoSrc = videoPreview || (!pendingVideo && !removeVideo ? savedVideo : "");
  const photoSrc = photoPreview || (!pendingPhoto && !removePhoto ? savedPhoto : "");
  const submittedVideoUrl = removeVideo && !pendingVideo ? "" : savedVideo;
  const sizeLabel = pendingVideo ? formatFileSize(pendingVideo.size) : "";
  const badge = ["Video", durationLabel, sizeLabel].filter(Boolean).join(" · ");

  useEffect(() => {
    onVideoPresenceChange?.(showingVideo);
  }, [onVideoPresenceChange, showingVideo]);

  useEffect(() => {
    const input = photoHostRef.current?.querySelector<HTMLInputElement>(`input[name="${photoName}"]`) ?? null;
    if (!input) return;

    function handlePhotoChange() {
      const file = input?.files?.[0] ?? null;
      setPendingPhoto(file);
      setPhotoPreviewUrl(file);
      if (file) setRemovePhoto(false);
    }

    input.addEventListener("change", handlePhotoChange);
    return () => input.removeEventListener("change", handlePhotoChange);
  }, [photoName, savedPhoto]);

  useEffect(() => {
    return () => {
      revokePreview(photoPreviewRef.current);
      revokePreview(videoPreviewRef.current);
    };
  }, []);

  function photoInput() {
    return photoHostRef.current?.querySelector<HTMLInputElement>(`input[name="${photoName}"]`) ?? null;
  }

  function videoInput() {
    return videoHostRef.current?.querySelector<HTMLInputElement>('input[type="file"]') ?? null;
  }

  function setPhotoPreviewUrl(file: File | null) {
    if (photoPreviewRef.current) {
      revokePreview(photoPreviewRef.current);
      photoPreviewRef.current = "";
    }
    if (!file) {
      setPhotoPreview("");
      return;
    }
    const objectUrl = URL.createObjectURL(file);
    photoPreviewRef.current = objectUrl;
    setPhotoPreview(objectUrl);
  }

  function setVideoPreviewUrl(file: File | null) {
    if (videoPreviewRef.current) {
      revokePreview(videoPreviewRef.current);
      videoPreviewRef.current = "";
    }
    setDurationLabel("");
    if (!file) {
      setVideoPreview("");
      return;
    }
    const objectUrl = URL.createObjectURL(file);
    videoPreviewRef.current = objectUrl;
    setVideoPreview(objectUrl);
  }

  function choosePendingVideo(file: File | null) {
    setPendingVideo(file);
    setVideoPreviewUrl(file);
    if (file) setRemoveVideo(false);
    onPendingVideoChange?.(file);
    assignFile(videoInput(), file);
  }

  function choosePendingPhoto(file: File | null) {
    setPendingPhoto(file);
    setPhotoPreviewUrl(file);
    if (file) setRemovePhoto(false);
    assignFile(photoInput(), file);
  }

  function onChooseFile(file: File | null) {
    setChooseError("");
    if (!file) return;

    if (isVideoFile(file)) {
      if (file.size > MAX_VIDEO_BYTES) {
        setChooseError(`“${file.name}” must be 100 MB or smaller. Nothing changed.`);
        return;
      }
      choosePendingPhoto(null);
      choosePendingVideo(file);
      return;
    }

    if (!allowPhoto || !file.type.startsWith("image/")) {
      setChooseError(`“${file.name}” is not a supported photo or MP4 / WebM video. Nothing changed.`);
      return;
    }

    choosePendingPhoto(file);
  }

  function replaceMedia() {
    mediaInputRef.current?.click();
  }

  function clickPhotoAction(label: string) {
    const button = [...(photoHostRef.current?.querySelectorAll("button") ?? [])]
      .find((node) => node.textContent?.trim() === label);
    button?.click();
  }

  function removeMedia() {
    if (showingVideo) {
      choosePendingVideo(null);
      if (savedVideo) setRemoveVideo(true);
      if (mediaInputRef.current) mediaInputRef.current.value = "";
      return;
    }
    choosePendingPhoto(null);
    if (savedPhoto) {
      setRemovePhoto(true);
      clickPhotoAction("Remove");
    }
  }

  function undoRemove() {
    setRemoveVideo(false);
    if (removePhoto) {
      setRemovePhoto(false);
      clickPhotoAction("Undo remove");
    }
  }

  const pendingRemove = (removeVideo && !pendingVideo) || (!showingVideo && removePhoto && !pendingPhoto);
  const canRemove = showingVideo || showingPhoto || pendingRemove;

  return (
    <div data-component="AdminMediaField" className="adm-media-field">
      <input
        ref={mediaInputRef}
        type="file"
        accept={allowPhoto ? MEDIA_ACCEPT : "video/mp4,video/webm,application/mp4,.mp4,.webm,.m4v"}
        className="sr-only"
        tabIndex={-1}
        aria-label={allowPhoto ? "Photo or video file" : "Video file"}
        onChange={(event) => {
          onChooseFile(event.target.files?.[0] ?? null);
          event.target.value = "";
        }}
      />
      <input type="hidden" name={videoUrlName} value={submittedVideoUrl} />
      {removeVideoFieldName ? (
        <input type="hidden" name={removeVideoFieldName} value={removeVideo && !pendingVideo ? "1" : "0"} />
      ) : null}

      {allowPhoto && photoName ? (
        <div ref={photoHostRef} className="sr-only" aria-hidden="true">
          <ImageFileField
            name={photoName}
            currentImageUrl={savedPhoto || null}
            currentImageAlt={photoAlt}
            removeFieldName={removePhotoFieldName}
            previewAspect="photo"
          />
        </div>
      ) : null}
      <div ref={videoHostRef} className="sr-only" aria-hidden="true">
        <AdminVideoField
          name={`${videoUrlName}File`}
          currentVideoUrl={savedVideo || null}
          disabled
        />
      </div>

      <div
        className="adm-media-field__frame"
        data-empty={showingVideo || showingPhoto ? undefined : "true"}
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          onChooseFile(event.dataTransfer.files[0] ?? null);
        }}
      >
        {pendingRemove && removeVideo && !pendingVideo && showingPhoto && photoSrc ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photoSrc} alt={photoAlt} />
        ) : pendingRemove ? (
          <p>Undo to keep the current {removeVideo && !pendingVideo ? "video" : "photo"}.</p>
        ) : showingVideo && videoSrc ? (
          <>
            <video
              src={videoSrc}
              poster={showingPhoto ? photoSrc : undefined}
              muted
              playsInline
              preload="metadata"
              onLoadedMetadata={(event) => {
                const label = formatDuration(event.currentTarget.duration);
                if (label) setDurationLabel(label);
              }}
            />
            <span className="adm-media-field__play" aria-hidden="true">
              <Play size={18} fill="currentColor" />
            </span>
            <span className="adm-media-field__badge">{badge}</span>
          </>
        ) : showingPhoto && photoSrc ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photoSrc} alt={photoAlt} />
        ) : (
          <p>{allowPhoto ? "No photo or video yet" : "No video yet"}</p>
        )}
      </div>

      <div className="adm-media-field__actions">
        <AdminButton variant="secondary" onClick={pendingRemove ? undoRemove : replaceMedia}>
          {pendingRemove ? "Undo" : showingVideo || showingPhoto ? "Replace" : allowPhoto ? "Choose photo or video" : "Choose video"}
        </AdminButton>
        {canRemove && !pendingRemove ? (
          <AdminButton variant="ghost" onClick={removeMedia}>
            Remove
          </AdminButton>
        ) : null}
      </div>

      {pendingRemove ? (
        <p className="adm-media-field__note">
          The {removeVideo && !pendingVideo ? "video" : "photo"} will be removed when you press Save.
        </p>
      ) : null}
      {chooseError ? <p className="adm-media-field__note">{chooseError}</p> : null}
      {allowPhoto ? (
        <p className="adm-media-field__note">Photo, or a video MP4 / WebM up to 100 MB</p>
      ) : (
        <p className="adm-media-field__note">MP4 / WebM up to 100 MB</p>
      )}

      {showingVideo && allowPhoto ? (
        <div className="adm-media-field__poster">
          {showingPhoto && photoSrc ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photoSrc} alt="" />
          ) : (
            <span className="adm-media-field__poster-empty" />
          )}
          <p>
            {showingPhoto
              ? "Shown while the video loads or if it can't play"
              : "Add a photo — shown while the video loads or if it can't play. You can add one now."}
          </p>
          <AdminButton variant="ghost" onClick={() => photoInput()?.click()}>
            Change
          </AdminButton>
        </div>
      ) : null}
    </div>
  );
}
