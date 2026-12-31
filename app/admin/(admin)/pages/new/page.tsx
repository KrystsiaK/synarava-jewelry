import { PageCreateRoute } from "@/components/admin/pages/page-route-editor";
import { getAdminTranslationLocales } from "@/lib/i18n/admin-translation-locales";

export default async function NewPagePage() {
  return (
    <div className="adm-glass adm-glass--page">
      <PageCreateRoute translationLocales={await getAdminTranslationLocales()} />
    </div>
  );
}
