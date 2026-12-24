"use client";

import Link from "next/link";
import { useTransition } from "react";

import { saveProductReviewsSettingsAction } from "@/app/admin/actions/reviews";
import { adminSharedHref } from "@/components/admin/shared/admin-paths";
import { useAdminToast } from "@/components/admin/shared/admin-toast";
import { AdminButton, AdminCheckboxField } from "@/components/synarava-cms";
import {
  PRODUCT_REVIEWS_SETTINGS_FIELD_DEFS,
  type ProductReviewsSettings,
} from "@/lib/reviews/settings-fields";

export function ReviewsSettingsEditor({ settings }: { settings: ProductReviewsSettings }) {
  const [isPending, startTransition] = useTransition();
  const { pushToast } = useAdminToast();

  function formAction(formData: FormData) {
    startTransition(async () => {
      const result = await saveProductReviewsSettingsAction(formData);
      if (result.error) pushToast({ message: result.error, tone: "error" });
      if (result.success) pushToast({ message: result.success, tone: "success" });
    });
  }

  return (
    <form
      action={formAction}
      data-component="ReviewsSettingsEditor"
      className="adm-glass adm-glass__panel grid gap-4 p-5 md:p-6"
    >
      <div>
        <h2 className="adm-glass__section-title">Settings</h2>
        <p className="adm-glass__caption mt-1">
          Headings and buttons of the reviews section are edited in{" "}
          <Link href={adminSharedHref("shared-reviews")} className="adm-glass__link">
            Shared, Review texts
          </Link>
          .
        </p>
      </div>
      {PRODUCT_REVIEWS_SETTINGS_FIELD_DEFS.map((field) => (
        <AdminCheckboxField
          key={field.key}
          name={field.key}
          label={field.label}
          defaultChecked={settings[field.key]}
          value="true"
        >
          <p className="adm-glass__caption">{field.hint}</p>
        </AdminCheckboxField>
      ))}
      <AdminButton type="submit" variant="secondary" className="w-fit" busy={isPending}>
        Save settings
      </AdminButton>
    </form>
  );
}
