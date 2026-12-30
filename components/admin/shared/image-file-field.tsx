"use client";

import { useEffect, useRef, useState } from "react";
import { ImageUp } from "lucide-react";
import { AdminButton } from "@/components/synarava-cms";

type ImageFileFieldProps = {
  name: string;
  accept?: string;
  required?: boolean;
  currentImageUrl?: string | null;
  currentImageAlt?: string;
  currentImageLabel?: string;
  /** Id of the choose button, so an outer label can point at it. */
  fieldId?: string;
  /** `photo` crops to 4:3 the way a card shows it; the others fit the whole image. */
  previewAspect?: "square" | "video" | "photo";
  removeFieldName?: string;
  removeLabel?: string;
  onFileChange?: (file: File | null) => void;
  onRemoveChange?: (removing: boolean) => void;
  "aria-invalid"?: boolean;
};

function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  const kilobytes = bytes / 1024;
  if (kilobytes < 1024) return `${kilobytes.toFixed(1)} KB`;
  return `${(kilobytes / 1024).toFixed(1)} MB`;
}

export function ImageFileField({
  name,
  accept = "image/*",
  required = false,
  currentImageUrl,
  currentImageAlt = "Current image",
  currentImageLabel = "Current image",
  fieldId,
  previewAspect = "square",
  removeFieldName,
  removeLabel = "Remove",
  onFileChange,
  onRemoveChange,
  "aria-invalid": ariaInvalid,
}: ImageFileFieldProps) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [brokenCurrentImageUrl, setBrokenCurrentImageUrl] = useState("");
  const [removeCurrentImage, setRemoveCurrentImage] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const previewUrlRef = useRef("");

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const form = inputRef.current?.form;
    if (!form) return;

    // A resolved form action resets uncontrolled file inputs. Drop the preview
    // with them so the card cannot show a file the next save will not send.
    function handleReset() {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = "";
      }
      setSelectedFile(null);
      setPreviewUrl("");
      setRemoveCurrentImage(false);
    }

    form.addEventListener("reset", handleReset);
    return () => form.removeEventListener("reset", handleReset);
  }, []);

  function updateSelectedFile(file: File | null) {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = "";
    }

    setSelectedFile(file);
    if (file) {
      setRemoveCurrentImage(false);
    }

    if (!file || !file.type.startsWith("image/")) {
      setPreviewUrl("");
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    previewUrlRef.current = objectUrl;
    setPreviewUrl(objectUrl);
  }

  function clearSelectedFile() {
    updateSelectedFile(null);

    if (inputRef.current) {
      inputRef.current.value = "";
    }
    onFileChange?.(null);
  }

  function toggleRemoveCurrentImage() {
    const next = !removeCurrentImage;
    clearSelectedFile();
    setRemoveCurrentImage(next);
    onRemoveChange?.(next);
  }

  const currentImageBroken = Boolean(currentImageUrl && brokenCurrentImageUrl === currentImageUrl);

  const showCurrent = Boolean(currentImageUrl) && !selectedFile;
  const hasImage = Boolean(selectedFile) || (showCurrent && !removeCurrentImage);

  return (
    <div data-component="ImageFileField" className="adm-image-field">
      <input
        ref={inputRef}
        name={name}
        type="file"
        accept={accept}
        required={required}
        className="sr-only"
        tabIndex={-1}
        aria-label="Image file"
        aria-invalid={ariaInvalid}
        onChange={(event) => {
          const file = event.target.files?.[0] ?? null;
          updateSelectedFile(file);
          onFileChange?.(file);
        }}
      />
      {removeFieldName ? (
        <input type="hidden" name={removeFieldName} value={removeCurrentImage ? "1" : "0"} />
      ) : null}

      <div
        className="adm-image-field__frame"
        data-aspect={previewAspect}
        data-empty={hasImage ? undefined : "true"}
        data-invalid={ariaInvalid || (showCurrent && currentImageBroken) ? "true" : undefined}
      >
        {selectedFile ? (
          previewUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={previewUrl} alt={selectedFile.name} />
          ) : (
            <p>No preview for this file</p>
          )
        ) : removeCurrentImage ? (
          <p>The image will be removed after save</p>
        ) : !currentImageUrl ? (
          <p>No image yet</p>
        ) : currentImageBroken ? (
          <p>Image failed to load</p>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            ref={(node) => {
              if (node?.complete && node.naturalWidth === 0 && brokenCurrentImageUrl !== currentImageUrl) {
                setBrokenCurrentImageUrl(currentImageUrl);
              }
            }}
            src={currentImageUrl}
            alt={currentImageAlt}
            title={currentImageLabel}
            onLoad={(event) => {
              if (event.currentTarget.naturalWidth === 0) setBrokenCurrentImageUrl(currentImageUrl);
            }}
            onError={() => setBrokenCurrentImageUrl(currentImageUrl)}
          />
        )}
      </div>

      {selectedFile ? (
        <p className="adm-image-field__note">
          <strong>Selected image</strong> · {selectedFile.name} · {formatFileSize(selectedFile.size)}
        </p>
      ) : showCurrent && currentImageBroken ? (
        <p className="adm-image-field__note">{currentImageUrl}</p>
      ) : null}

      <div className="adm-image-field__actions">
        <AdminButton id={fieldId} variant="secondary" onClick={() => inputRef.current?.click()}>
          <ImageUp size={15} strokeWidth={2} aria-hidden="true" />
          {hasImage ? "Replace" : "Choose image"}
        </AdminButton>
        {selectedFile ? (
          <AdminButton variant="ghost" aria-label="Clear selected image" onClick={clearSelectedFile}>
            Clear
          </AdminButton>
        ) : showCurrent && removeFieldName ? (
          <AdminButton variant="ghost" onClick={toggleRemoveCurrentImage}>
            {removeCurrentImage ? "Undo remove" : removeLabel}
          </AdminButton>
        ) : null}
      </div>
    </div>
  );
}
