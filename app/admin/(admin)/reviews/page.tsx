import { ReviewsCms } from "@/components/admin/reviews/reviews-cms";
import { ReviewsSettingsEditor } from "@/components/admin/reviews/reviews-settings-editor";
import {
  parseAdminReviewsListState,
  toAdminReviewListFilters,
} from "@/lib/admin/reviews-list-state";
import { requireAdminSession } from "@/lib/auth/admin-session";
import { getAdminTranslationLocales } from "@/lib/i18n/admin-translation-locales";
import { getRequiredReviewTranslationLocales } from "@/lib/reviews/required-translation-locales";
import { listAdminProductReviews } from "@/lib/reviews/queries";
import { getProductReviewsSettings } from "@/lib/reviews/settings";

type Props = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

export default async function AdminReviewsPage({ searchParams }: Props) {
  await requireAdminSession("/admin/reviews");
  const rawParams = (await searchParams) ?? {};
  const listState = parseAdminReviewsListState(rawParams);
  const filters = toAdminReviewListFilters(listState);

  const [initialPage, settings, translationLocales, requiredTranslationLocales] =
    await Promise.all([
      listAdminProductReviews(filters),
      getProductReviewsSettings(),
      getAdminTranslationLocales(),
      getRequiredReviewTranslationLocales(),
    ]);

  // Same tab set as product editors: English source + registry translation locales.
  const localeTabs = [
    { code: "en", label: "English" },
    ...translationLocales.map((locale) => ({ code: locale.code, label: locale.label })),
  ];

  return (
    <div className="adm-glass adm-glass--page grid gap-7">
      <header>
        <h1 className="adm-glass__title">Reviews</h1>
        <p className="adm-glass__caption mt-2 max-w-3xl">
          Read what the buyer wrote, check what visitors see in each language, publish. Emails are
          never shown on the site.
        </p>
      </header>

      <ReviewsCms
        key={JSON.stringify(listState)}
        initialPage={initialPage}
        initialListState={listState}
        localeTabs={localeTabs}
        requiredTranslationLocales={requiredTranslationLocales}
      />

      <ReviewsSettingsEditor settings={settings} />
    </div>
  );
}
