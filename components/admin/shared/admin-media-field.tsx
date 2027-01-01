"use client";

import { useEffect, useRef, useState } from "react";
import { Play } from "lucide-react";

import { AdminButton } from "@/components/admin/shared/admin-button";
import {
  assignInputFile,
  formatMediaDuration,
  formatMediaFileSize,
  revokeMediaPreview,
} from "@/components/admin/shared/media-file";
import { resolveSiteVideoMimeType } from "@/lib/media/video-mime";

const MEDIA_ACCEPT = "image/*,video/mp4,video/webm,application/mp4,.mp4,.webm,.m4v";
const MAX_VIDEO_BYTES = 100 * 1024 * 1024;

function isVideoFile(file: File) {
  return Boolean(resolveSiteVideoMimeType({ mimeType: file.type, filename: file.name }));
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
 * One photo-or-video card. A chosen photo stays on the named file input.
 * A video file stays off the form and is uploaded on Save through /admin/api/videos.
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
  const photoInputRef = useRef<HTMLInputElement>(null);
  const photoPreviewRef = useRef("");
  const videoPreviewRef = useRef("");

  const savedVideo = currentVideoUrl?.trim() ?? "";
  const savedPhoto = currentPhotoUrl?.trim() ?? "";
  const showingVideo = Boolean(pendingVideo) || (Boolean(savedVideo) && !removeVideo);
  const showingPhoto = Boolean(pendingPhoto) || (Boolean(savedPhoto) && !removePhoto);
  const videoSrc = videoPreview || (!pendingVideo && !removeVideo ? savedVideo : "");
  const photoSrc = photoPreview || (!pendingPhoto && !removePhoto ? savedPhoto : "");
  const submittedVideoUrl = removeVideo && !pendingVideo ? "" : savedVideo;
  const sizeLabel = pendingVideo ? formatMediaFileSize(pendingVideo.size) : "";
  const badge = ["Video", durationLabel, sizeLabel].filter(Boolean).join(" · ");

  useEffect(() => {
    onVideoPresenceChange?.(showingVideo);
  }, [onVideoPresenceChange, showingVideo]);

  useEffect(() => {
    return () => {
      revokeMediaPreview(photoPreviewRef.current);
      revokeMediaPreview(videoPreviewRef.current);
    };
  }, []);

  function setPhotoPreviewUrl(file: File | null) {
    if (photoPreviewRef.current) {
      revokeMediaPreview(photoPreviewRef.current);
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
      revokeMediaPreview(videoPreviewRef.current);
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
  }

  function choosePendingPhoto(file: File | null) {
    setPendingPhoto(file);
    setPhotoPreviewUrl(file);
    if (file) setRemovePhoto(false);
    assignInputFile(photoInputRef.current, file);
  }

  function onChooseFile(file: File | null) {
    setChooseError("");
    if (!file) return;

    if (isVideoFile(file)) {
      if (file.size > MAX_VIDEO_BYTES) {
        setChooseError(`“${file.name}” must be 100 MB or smaller. Nothing changed.`);
        return;
      }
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

  function removeMedia() {
    if (showingVideo) {
      choosePendingVideo(null);
      if (savedVideo) setRemoveVideo(true);
      if (mediaInputRef.current) mediaInputRef.current.value = "";
      return;
    }
    choosePendingPhoto(null);
    if (savedPhoto) setRemovePhoto(true);
  }

  function undoRemove() {
    setRemoveVideo(false);
    setRemovePhoto(false);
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
        <>
          <input
            ref={photoInputRef}
            type="file"
            name={photoName}
            accept="image/*"
            className="sr-only"
            tabIndex={-1}
            aria-label="Image file"
            onChange={(event) => {
              choosePendingPhoto(event.target.files?.[0] ?? null);
            }}
          />
          <input type="hidden" name={removePhotoFieldName} value={removePhoto && !pendingPhoto ? "1" : "0"} />
        </>
      ) : null}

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
                const label = formatMediaDuration(event.currentTarget.duration);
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
          <AdminButton variant="ghost" onClick={() => photoInputRef.current?.click()}>
            Change
          </AdminButton>
        </div>
      ) : null}
    </div>
  );
}
