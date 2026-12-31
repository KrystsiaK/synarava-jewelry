import type { SavedPagePayload } from "@/app/admin/actions/pages";
import type { AdminIconName } from "@/components/admin/shared/admin-icons";
import type { PageRowAction } from "@/components/admin/pages/page-types";
import type { AdminProductLocaleSignal } from "@/lib/admin/list-products-shared";
import { isBuiltInPage } from "@/lib/content/built-in-pages";
import {
  isLegalDocumentSlug,
  isServicePageSlug,
  shippedLegalEntries,
  shippedServiceEntries,
} from "@/lib/content/document-section-defaults";
import { resolveHomeSectionVisibility } from "@/lib/content/home-sections";
import { seedLegalSectionEntries } from "@/lib/content/legal-sections";
import { pageLocaleReadiness } from "@/lib/pages/localization";

export function pageStatusLabel(page: SavedPagePayload) {
  if (page.status === "ARCHIVED") return "ARCHIVED";
  return page.status === "PUBLISHED" && page.visibility === "PUBLIC" ? "PUBLISHED" : "DRAFT";
}

export function isProtectedPage(slug: string) {
  return isBuiltInPage(slug) || slug === "manifesto";
}

export function pageActionCopy(target: PageRowAction) {
  if (target.action === "publish") {
    return {
      title: `Publish ${target.page.title}`,
      description:
        "This makes the page public. Site visitors may see the updated page immediately after cache revalidation.",
      confirmLabel: "Publish page",
      tone: "default" as const,
    };
  }
  if (target.action === "draft") {
    return {
      title: `Move ${target.page.title} to draft`,
      description:
        "This hides the page from public access where the site checks publishing state. The content remains editable in admin.",
      confirmLabel: "Move to draft",
      tone: "default" as const,
    };
  }
  if (target.action === "delete") {
    return {
      title: "Delete page",
      description:
        `This permanently removes ${target.page.title} and its translations. The public URL will stop working. This cannot be undone.`,
      confirmLabel: "Delete permanently",
      tone: "danger" as const,
    };
  }
  return {
    title: `Archive ${target.page.title}`,
    description:
      "This hides the page and keeps the record in admin. Use archive when content should disappear from the site but may be restored later.",
    confirmLabel: "Archive page",
    tone: "danger" as const,
  };
}

const PAGE_GROUPS = [
  { title: "Shop", slugs: ["home", "shop", "collections"] },
  { title: "About and help", slugs: ["about", "care", "faq", "shipping", "returns"] },
  { title: "Legal", slugs: ["terms-and-conditions", "offer", "privacy", "dispute-resolution"] },
] as const;

export function pageListTitle(page: Pick<SavedPagePayload, "slug" | "title">) {
  return page.slug === "home" ? "Home" : page.title;
}

export function pageFallbackIcon(slug: string): AdminIconName {
  switch (slug) {
    case "home": return "pageHouse";
    case "shop": return "pageStorefront";
    case "collections": return "pageStack";
    case "about": return "pageHeart";
    case "care": return "pageSparkle";
    case "faq": return "pageQuestion";
    case "shipping": return "pageTruck";
    case "returns": return "pageReturns";
    case "terms-and-conditions": return "pageScroll";
    case "offer": return "pageHandshake";
    case "privacy": return "pageLockKey";
    case "dispute-resolution": return "pageScales";
    default: return "pageFileText";
  }
}

function contentRecord(page: SavedPagePayload) {
  return page.content && typeof page.content === "object" && !Array.isArray(page.content)
    ? page.content as Record<string, unknown>
    : {};
}

export function pageListMeta(page: SavedPagePayload) {
  const content = contentRecord(page);
  if (page.slug === "home") {
    const visibility = resolveHomeSectionVisibility(content);
    const on = Object.values(visibility).filter(Boolean).length;
    return ` · ${on} of 6 sections on`;
  }
  if (page.slug === "collections") {
    const ids = Array.isArray(content.archiveCollectionIds)
      ? content.archiveCollectionIds.filter((id) => typeof id === "string" && id)
      : [];
    return ids.length > 0 ? ` · ${ids.length} collection${ids.length === 1 ? "" : "s"}` : "";
  }
  if (isLegalDocumentSlug(page.slug)) {
    const count = seedLegalSectionEntries(content.legalSections, shippedLegalEntries(page.slug, "en")).length;
    return count > 0 ? ` · ${count} section${count === 1 ? "" : "s"}` : "";
  }
  if (isServicePageSlug(page.slug)) {
    const count = seedLegalSectionEntries(content.serviceSections, shippedServiceEntries(page.slug, "en")).length;
    return count > 0 ? ` · ${count} section${count === 1 ? "" : "s"}` : "";
  }
  return "";
}

export function pageHeroImage(page: SavedPagePayload) {
  const image = contentRecord(page).heroImage;
  return typeof image === "string" && image ? image : null;
}

export function groupedPages(pages: SavedPagePayload[]) {
  const used = new Set<string>();
  const groups: { title: string; pages: SavedPagePayload[] }[] = PAGE_GROUPS.map((group) => {
    const rows = group.slugs.flatMap((slug) => {
      const page = pages.find((item) => item.slug === slug);
      if (!page) return [];
      used.add(page.id);
      return [page];
    });
    return { title: group.title, pages: rows };
  });
  groups.push({
    title: "Your pages",
    pages: pages.filter((page) => !used.has(page.id)),
  });
  return groups.filter((group) => group.pages.length > 0);
}

export function pageLocaleSignals(
  page: SavedPagePayload,
  locales: readonly { code: string; label: string }[],
): AdminProductLocaleSignal[] {
  const published = pageStatusLabel(page) === "PUBLISHED";
  return [{ code: "en", label: "English" }, ...locales].map((locale) => {
    const readiness = pageLocaleReadiness(
      {
        slug: page.slug,
        title: page.title,
        excerpt: page.excerpt,
        seoTitle: page.seoTitle,
        seoDescription: page.seoDescription,
        content: contentRecord(page),
        translations: page.translations,
      },
      locale.code,
      { published },
    );
    const translation = page.translations.find((row) => row.locale === locale.code);
    return {
      code: locale.code,
      label: locale.label,
      percent: readiness.percent,
      complete: readiness.complete,
      syncStatus: locale.code === "en" ? "NOT_APPLICABLE" : translation?.syncStatus ?? "NOT_APPLICABLE",
      missing: readiness.missing,
    };
  });
}
