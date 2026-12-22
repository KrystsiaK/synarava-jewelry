import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { StorefrontLocaleRecord } from "@/lib/i18n/storefront-locale-registry";

const mocks = vi.hoisted(() => ({
  pushToast: vi.fn(),
  addLanguageAction: vi.fn(),
  hideLanguageAction: vi.fn(),
  restoreLanguageAction: vi.fn(),
  publishLanguageAction: vi.fn(),
  exportLanguageAction: vi.fn(),
  deleteLanguageDataAction: vi.fn(),
  previewImportLanguageAction: vi.fn(),
  importLanguageAction: vi.fn(),
}));

vi.mock("@/components/admin/shared/admin-toast", () => ({
  useAdminToast: () => ({ pushToast: mocks.pushToast }),
}));

vi.mock("@/app/admin/actions/languages", () => ({
  addLanguageAction: mocks.addLanguageAction,
  hideLanguageAction: mocks.hideLanguageAction,
  restoreLanguageAction: mocks.restoreLanguageAction,
  publishLanguageAction: mocks.publishLanguageAction,
  exportLanguageAction: mocks.exportLanguageAction,
  deleteLanguageDataAction: mocks.deleteLanguageDataAction,
  previewImportLanguageAction: mocks.previewImportLanguageAction,
  importLanguageAction: mocks.importLanguageAction,
}));

import { LanguagesPanel } from "@/components/admin/translations/languages-panel";

const EN: StorefrontLocaleRecord = {
  id: "en",
  code: "en",
  routeSegment: "en",
  shopifyLocale: "en",
  intlLocale: "en",
  name: "English",
  nativeName: "English",
  isDefault: true,
  status: "PUBLISHED",
  isPublished: true,
  sortOrder: 0,
  retiredAt: null,
  deletedAt: null,
  shopifyUpdatedAt: null,
};

const PT: StorefrontLocaleRecord = {
  ...EN,
  id: "pt",
  code: "pt",
  routeSegment: "pt",
  shopifyLocale: "pt-PT",
  intlLocale: "pt-PT",
  name: "Portuguese",
  nativeName: "Português",
  isDefault: false,
  sortOrder: 1,
};

const RU_DRAFT: StorefrontLocaleRecord = {
  ...EN,
  id: "ru",
  code: "ru",
  routeSegment: "ru",
  shopifyLocale: "ru",
  intlLocale: "ru",
  name: "Russian",
  nativeName: "Русский",
  isDefault: false,
  status: "DRAFT",
  isPublished: false,
  sortOrder: 2,
};

const DE_RETIRED: StorefrontLocaleRecord = {
  ...EN,
  id: "de",
  code: "de",
  routeSegment: "de",
  shopifyLocale: "de",
  intlLocale: "de",
  name: "German",
  nativeName: "Deutsch",
  isDefault: false,
  status: "RETIRED",
  isPublished: false,
  sortOrder: 3,
  retiredAt: new Date("2026-09-01T00:00:00.000Z"),
};

const IT_DELETED: StorefrontLocaleRecord = {
  ...DE_RETIRED,
  id: "it",
  code: "it",
  routeSegment: "it",
  shopifyLocale: "it",
  intlLocale: "it",
  name: "Italian",
  nativeName: "Italiano",
  sortOrder: 4,
  deletedAt: new Date("2026-10-15T00:00:00.000Z"),
};

function localeRow(code: string) {
  return screen.getByRole("row", { name: new RegExp(`^${code}\\b`, "i") });
}

function renderPanel(
  locales: StorefrontLocaleRecord[] = [EN, PT, RU_DRAFT, DE_RETIRED],
  hasWriteLocales = true,
) {
  return render(
    <LanguagesPanel
      locales={locales}
      duplicateSegments={[]}
      sourceViolation={null}
      hasWriteLocales={hasWriteLocales}
    />,
  );
}

async function fillAddForm(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText("Code"), "fr");
  await user.type(screen.getByLabelText("Route segment"), "fr");
  await user.type(screen.getByLabelText("Shopify locale"), "fr");
  await user.type(screen.getByLabelText("Intl locale"), "fr");
  await user.type(screen.getByLabelText("Name"), "French");
  await user.type(screen.getByLabelText("Native name"), "Français");
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.addLanguageAction.mockResolvedValue({ success: "Added fr as Draft." });
  mocks.hideLanguageAction.mockResolvedValue({ success: "Hid pt." });
  mocks.restoreLanguageAction.mockResolvedValue({ success: "Restored de." });
  mocks.publishLanguageAction.mockResolvedValue({ success: "Published ru." });
  mocks.exportLanguageAction.mockResolvedValue({
    bundle: { locale: "pt", checksum: "abc", schemaVersion: 1 },
  });
  mocks.deleteLanguageDataAction.mockResolvedValue({ success: "Deleted de." });
  mocks.previewImportLanguageAction.mockResolvedValue({
    preview: {
      locale: "pt",
      counts: {
        products: 0,
        collections: 0,
        pages: 0,
        redirects: 0,
        fieldsChanged: 0,
        fieldsCreated: 0,
      },
      samples: [],
    },
  });
  mocks.importLanguageAction.mockResolvedValue({ success: "Imported pt." });
  URL.createObjectURL = vi.fn(() => "blob:export");
  URL.revokeObjectURL = vi.fn();
  HTMLAnchorElement.prototype.click = vi.fn();
  if (typeof File.prototype.text !== "function") {
    File.prototype.text = function text() {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result ?? ""));
        reader.onerror = () => reject(reader.error);
        reader.readAsText(this);
      });
    };
  }
});

describe("LanguagesPanel", () => {
  it("toasts a successful add and does not keep a bottom status message", async () => {
    const user = userEvent.setup();
    renderPanel();
    await fillAddForm(user);
    await user.click(screen.getByRole("button", { name: "Add" }));

    await waitFor(() => {
      expect(mocks.pushToast).toHaveBeenCalledWith({
        message: "Added fr as Draft.",
        tone: "success",
      });
    });
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("toasts an add error", async () => {
    mocks.addLanguageAction.mockResolvedValue({ error: "Locale already registered as fr." });
    const user = userEvent.setup();
    renderPanel();
    await fillAddForm(user);
    await user.click(screen.getByRole("button", { name: "Add" }));

    await waitFor(() => {
      expect(mocks.pushToast).toHaveBeenCalledWith({
        message: "Locale already registered as fr.",
        tone: "error",
      });
    });
  });

  it("clears the add form after success and keeps values after error", async () => {
    const user = userEvent.setup();
    const { unmount } = renderPanel();
    await fillAddForm(user);
    await user.click(screen.getByRole("button", { name: "Add" }));

    await waitFor(() => {
      expect(screen.getByLabelText("Code")).toHaveValue("");
    });
    expect(screen.getByLabelText("Name")).toHaveValue("");

    unmount();
    mocks.addLanguageAction.mockResolvedValue({ error: "Code and route segment are required." });
    renderPanel();
    await fillAddForm(user);
    await user.click(screen.getByRole("button", { name: "Add" }));

    await waitFor(() => {
      expect(mocks.pushToast).toHaveBeenCalledWith({
        message: "Code and route segment are required.",
        tone: "error",
      });
    });
    expect(screen.getByLabelText("Code")).toHaveValue("fr");
    expect(screen.getByLabelText("Name")).toHaveValue("French");
  });

  it("toasts hide, restore, export, delete, and import success and error", async () => {
    const user = userEvent.setup();
    renderPanel();
    await user.click(screen.getByRole("checkbox", { name: /show retired/i }));

    await user.click(within(localeRow("pt")).getByRole("button", { name: "Hide" }));
    await waitFor(() => {
      expect(mocks.pushToast).toHaveBeenCalledWith({ message: "Hid pt.", tone: "success" });
    });

    mocks.hideLanguageAction.mockResolvedValue({ error: "The default locale cannot be hidden." });
    await user.click(within(localeRow("pt")).getByRole("button", { name: "Hide" }));
    await waitFor(() => {
      expect(mocks.pushToast).toHaveBeenCalledWith({
        message: "The default locale cannot be hidden.",
        tone: "error",
      });
    });

    await user.click(within(localeRow("de")).getByRole("button", { name: "Restore" }));
    await waitFor(() => {
      expect(mocks.pushToast).toHaveBeenCalledWith({ message: "Restored de.", tone: "success" });
    });

    mocks.restoreLanguageAction.mockResolvedValue({ error: "Only retired locales can be restored." });
    await user.click(within(localeRow("de")).getByRole("button", { name: "Restore" }));
    await waitFor(() => {
      expect(mocks.pushToast).toHaveBeenCalledWith({
        message: "Only retired locales can be restored.",
        tone: "error",
      });
    });

    await user.click(within(localeRow("pt")).getByRole("button", { name: /export/i }));
    await waitFor(() => {
      expect(mocks.pushToast).toHaveBeenCalledWith({ message: "Exported pt.", tone: "success" });
    });

    mocks.exportLanguageAction.mockRejectedValue(new Error("Export failed."));
    await user.click(within(localeRow("pt")).getByRole("button", { name: /export/i }));
    await waitFor(() => {
      expect(mocks.pushToast).toHaveBeenCalledWith({ message: "Export failed.", tone: "error" });
    });

    mocks.exportLanguageAction.mockResolvedValue({
      bundle: { locale: "de", checksum: "de-sum", schemaVersion: 1 },
    });
    await user.click(within(localeRow("de")).getByRole("button", { name: /export/i }));
    await waitFor(() => {
      expect(mocks.pushToast).toHaveBeenCalledWith({ message: "Exported de.", tone: "success" });
    });
    await user.type(screen.getByLabelText("Type de to delete"), "de");
    await user.click(within(localeRow("de")).getByRole("button", { name: "Delete data" }));
    await waitFor(() => {
      expect(mocks.pushToast).toHaveBeenCalledWith({ message: "Deleted de.", tone: "success" });
    });

    mocks.deleteLanguageDataAction.mockResolvedValue({ error: "Type the language code exactly to confirm deletion." });
    await user.click(within(localeRow("de")).getByRole("button", { name: "Delete data" }));
    await waitFor(() => {
      expect(mocks.pushToast).toHaveBeenCalledWith({
        message: "Type the language code exactly to confirm deletion.",
        tone: "error",
      });
    });

    const file = new File(["{}"], "bundle.json", { type: "application/json" });
    const input = document.querySelector('input[type="file"]');
    expect(input).toBeTruthy();
    await user.upload(input as HTMLInputElement, file);
    await waitFor(() => {
      expect(screen.getByRole("dialog", { name: /import preview/i })).toBeVisible();
    });
    await user.click(screen.getByRole("checkbox", { name: /i reviewed this preview/i }));
    await user.click(screen.getByRole("button", { name: "Confirm import" }));
    await waitFor(() => {
      expect(mocks.pushToast).toHaveBeenCalledWith({ message: "Imported pt.", tone: "success" });
    });

    mocks.previewImportLanguageAction.mockResolvedValue({ error: "Could not build import preview." });
    await user.upload(document.querySelector('input[type="file"]') as HTMLInputElement, file);
    await waitFor(() => {
      expect(mocks.pushToast).toHaveBeenCalledWith({
        message: "Could not build import preview.",
        tone: "error",
      });
    });

    mocks.previewImportLanguageAction.mockResolvedValue({
      preview: {
        locale: "pt",
        counts: {
          products: 0,
          collections: 0,
          pages: 0,
          redirects: 0,
          fieldsChanged: 0,
          fieldsCreated: 0,
        },
        samples: [],
      },
    });
    mocks.importLanguageAction.mockResolvedValue({ error: "Import failed." });
    await user.upload(document.querySelector('input[type="file"]') as HTMLInputElement, file);
    await waitFor(() => {
      expect(screen.getByRole("dialog", { name: /import preview/i })).toBeVisible();
    });
    await user.click(screen.getByRole("checkbox", { name: /i reviewed this preview/i }));
    await user.click(screen.getByRole("button", { name: "Confirm import" }));
    await waitFor(() => {
      expect(mocks.pushToast).toHaveBeenCalledWith({ message: "Import failed.", tone: "error" });
    });
  });

  it("shows Publish on draft rows and hides it on published and deleted rows", async () => {
    const user = userEvent.setup();
    renderPanel([EN, PT, RU_DRAFT, IT_DELETED]);
    await user.click(screen.getByRole("checkbox", { name: /show retired/i }));

    expect(within(localeRow("ru")).getByRole("button", { name: "Publish" })).toBeVisible();
    expect(within(localeRow("pt")).queryByRole("button", { name: "Publish" })).toBeNull();
    expect(within(localeRow("it")).queryByRole("button", { name: "Publish" })).toBeNull();
  });

  it("publishes a draft after the buyer-visibility confirmation", async () => {
    const user = userEvent.setup();
    renderPanel();
    await user.click(within(localeRow("ru")).getByRole("button", { name: "Publish" }));

    expect(screen.getByText("Язык станет виден покупателям")).toBeVisible();
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Publish" }));

    await waitFor(() => {
      expect(mocks.publishLanguageAction).toHaveBeenCalledWith("ru");
      expect(mocks.pushToast).toHaveBeenCalledWith({ message: "Published ru.", tone: "success" });
    });
  });

  it("toasts a publish error", async () => {
    mocks.publishLanguageAction.mockResolvedValue({ error: "Deleted locale data must be imported before restore." });
    const user = userEvent.setup();
    renderPanel();
    await user.click(within(localeRow("ru")).getByRole("button", { name: "Publish" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Publish" }));

    await waitFor(() => {
      expect(mocks.pushToast).toHaveBeenCalledWith({
        message: "Deleted locale data must be imported before restore.",
        tone: "error",
      });
    });
  });
});
