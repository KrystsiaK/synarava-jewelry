"use client";

import { useRef, useState, useTransition } from "react";
import { Film } from "lucide-react";

import { saveFitFilmAction } from "@/app/admin/actions/site-videos";
import { AdminButton, AdminMediaField, AdminSectionCard } from "@/components/synarava-cms";
import { stripVideoFiles, uploadSiteVideo } from "@/components/admin/shared/upload-site-video";
import { useAdminToast } from "@/components/admin/shared/admin-toast";

export function FitFilmEditor({ currentVideoUrl }: { currentVideoUrl: string }) {
  const formRef = useRef<HTMLFormElement>(null);
  const pendingFileRef = useRef<File | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const { pushToast } = useAdminToast();
  const [isPending, startTransition] = useTransition();
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [videoUrl, setVideoUrl] = useState(currentVideoUrl);

  function cancelUpload() {
    abortRef.current?.abort();
  }

  function save() {
    const form = formRef.current;
    if (!form) return;
    startTransition(async () => {
      setError("");
      const formData = new FormData(form);
      const pending = pendingFileRef.current;
      try {
        if (pending) {
          const abort = new AbortController();
          abortRef.current = abort;
          setProgress(0);
          const uploaded = await uploadSiteVideo({
            file: pending,
            slot: "braceletFilm",
            signal: abort.signal,
            onProgress: ({ loaded, total }) => setProgress(total ? Math.round((loaded / total) * 100) : 0),
          });
          formData.set("braceletFilm", uploaded.url);
          formData.set("removeBraceletFilm", "0");
        }
        const result = await saveFitFilmAction(stripVideoFiles(formData));
        if (result.error) {
          setError(result.error);
          pushToast({ message: result.error, tone: "error" });
          return;
        }
        pendingFileRef.current = null;
        setVideoUrl(result.braceletFilm ?? "");
        pushToast({ message: result.success ?? "Fit film saved.", tone: "success" });
      } catch (caught) {
        const message = caught instanceof Error ? caught.message : "Video upload failed. Nothing changed.";
        setError(message);
        pushToast({ message, tone: "error" });
      } finally {
        abortRef.current = null;
        setProgress(null);
      }
    });
  }

  return (
    <form ref={formRef} onSubmit={(event) => { event.preventDefault(); save(); }}>
      <AdminSectionCard icon={Film} title="Fit film">
        <p className="adm-glass__caption">Shows on every product page</p>
        <AdminMediaField
          videoUrlName="braceletFilm"
          removeVideoFieldName="removeBraceletFilm"
          currentVideoUrl={videoUrl}
          allowPhoto={false}
          onPendingVideoChange={(file) => {
            pendingFileRef.current = file;
          }}
        />
        {progress !== null ? (
          <div className="grid gap-2">
            <p className="adm-media-field__note">Uploading video… {progress}%</p>
            <AdminButton type="button" variant="ghost" onClick={cancelUpload}>Cancel</AdminButton>
          </div>
        ) : null}
        {error ? <p className="adm-media-field__note">{error}</p> : null}
        <AdminButton type="submit" variant="primary" disabled={isPending} busy={isPending}>
          Save fit film
        </AdminButton>
      </AdminSectionCard>
    </form>
  );
}
