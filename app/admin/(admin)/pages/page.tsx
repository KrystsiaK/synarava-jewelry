import { PagesCms } from "@/components/admin/pages/pages-cms";
import { getAdminCatalogData } from "@/lib/content/catalog";
import { getAdminTranslationLocales } from "@/lib/i18n/admin-translation-locales";

export default async function AdminPagesPage() {
  const [{ pages }, translationLocales] = await Promise.all([
    getAdminCatalogData(),
    getAdminTranslationLocales(),
  ]);

  return (
    <div className="space-y-8">
      <div>
        <p className="adm-section-tag mb-3">[ SYN-ADM // PGS ]</p>
        <h1 className="adm-page-title">Pages</h1>
        <p className="adm-page-subtitle">
          Editorial CMS for page copy, publishing state, and route-specific hero images.
        </p>
      </div>

      <PagesCms pages={pages} translationLocales={translationLocales} />
    </div>
  );
}
