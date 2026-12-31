import { CollectionCreateRoute } from "@/components/admin/collections/collection-route-editor";
import { getAdminTranslationLocales } from "@/lib/i18n/admin-translation-locales";

export default async function NewCollectionPage() {
  return <CollectionCreateRoute translationLocales={await getAdminTranslationLocales()} />;
}
