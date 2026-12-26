import { useEffect, type CSSProperties, type ReactNode } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";

import { AdminToastProvider } from "@/components/admin/shared/admin-toast";

import { ReviewsCms } from "./reviews-cms";
import { ReviewsSettingsEditor } from "./reviews-settings-editor";

const lightVars = {
  "--adm-panel": "#ffffff",
  "--adm-panel-elevated": "#ece9e3",
  "--adm-ink": "#211d19",
  "--adm-muted": "#675e55",
  "--adm-subtle": "#746a61",
  "--adm-accent-soft": "rgba(138, 102, 31, 0.1)",
  background: "#f7f4ef",
  color: "#211d19",
} as CSSProperties;

function ThemeFrame({
  children,
  theme = "light",
}: {
  children: ReactNode;
  theme?: "light" | "dark";
}) {
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
  }, [theme]);
  const vars =
    theme === "dark"
      ? ({
          "--adm-panel": "#161311",
          "--adm-panel-elevated": "#221e1b",
          "--adm-ink": "#f4efe8",
          "--adm-muted": "#c2b8ae",
          "--adm-subtle": "#a89e94",
          "--adm-accent-soft": "rgba(214, 176, 96, 0.16)",
          background: "#090807",
          color: "#f4efe8",
        } as CSSProperties)
      : lightVars;
  return (
    <AdminToastProvider>
      <div
        className="adm-glass adm-glass--page admin-modal-root min-h-screen p-6"
        data-theme={theme}
        style={vars}
      >
        {children}
      </div>
    </AdminToastProvider>
  );
}

const samplePage = {
  items: [
    {
      id: "r1",
      productId: "p1",
      productSlug: "lava-ring",
      productName: "Lava Ring",
      productImageUrl: null,
      locale: "en",
      localeConfirmed: false,
      rating: 5,
      title: "Quietly beautiful",
      body: "The finish is even better in person.",
      authorName: "Marta A.",
      authorEmail: "marta@example.com",
      status: "PENDING" as const,
      verifiedPurchase: false,
      createdAt: "2026-11-15T12:00:00.000Z",
      moderatedAt: null,
      moderatedBy: null,
      translations: [
        { locale: "pt", title: "Discretamente bela", body: "O acabamento é ainda melhor ao vivo." },
        { locale: "ru", title: "Сдержанная красота", body: "Отделка вживую ещё лучше." },
      ],
      photos: [{ id: "ph1", position: 0, width: 800, height: 800 }],
      signals: [{ signal: "duplicate_sha256", createdAt: "2026-11-15T12:01:00.000Z" }],
    },
    {
      id: "r2",
      productId: "p1",
      productSlug: "lava-ring",
      productName: "Lava Ring",
      productImageUrl: null,
      locale: "pt",
      localeConfirmed: false,
      rating: 4,
      title: "Uma peça considerada",
      body: "Embalagem cuidada e confortável no dia a dia.",
      authorName: "Inês S.",
      authorEmail: "ines@example.com",
      status: "PUBLISHED" as const,
      verifiedPurchase: false,
      createdAt: "2026-11-10T09:30:00.000Z",
      moderatedAt: "2026-11-11T10:00:00.000Z",
      moderatedBy: "admin@synarava.com",
      translations: [
        { locale: "en", title: "A considered piece", body: "Careful packaging and comfortable every day." },
        { locale: "ru", title: "Продуманная вещь", body: "Аккуратная упаковка и комфорт каждый день." },
      ],
      photos: [],
      signals: [],
    },
  ],
  total: 2,
  page: 1,
  pageSize: 25,
};

const localeTabs = [
  { code: "en", label: "English" },
  { code: "pt", label: "Português" },
  { code: "ru", label: "Русский" },
];

const sixLocaleTabs = [
  ...localeTabs,
  { code: "es", label: "Español" },
  { code: "it", label: "Italiano" },
  { code: "fr", label: "Français" },
];

const sixLanguagePage = {
  ...samplePage,
  items: samplePage.items.map((item) =>
    item.id === "r1"
      ? {
          ...item,
          translations: [
            ...item.translations,
            { locale: "es", title: "Belleza discreta", body: "El acabado es aún mejor en persona." },
            { locale: "it", title: "Bellezza discreta", body: "La finitura è ancora più bella dal vivo." },
            { locale: "fr", title: "Beauté discrète", body: "La finition est encore plus belle en vrai." },
          ],
        }
      : item,
  ),
};

const initialListState = {
  q: "",
  rating: "ALL" as const,
  page: "1",
};

const meta = {
  title: "Admin/Reviews",
  parameters: { layout: "fullscreen" },
} satisfies Meta;

export default meta;

export const ModerationTable: StoryObj = {
  render: () => (
    <ThemeFrame>
      <ReviewsCms
        initialPage={samplePage}
        initialListState={initialListState}
        localeTabs={localeTabs}
        requiredTranslationLocales={localeTabs.map((tab) => tab.code)}
      />
    </ThemeFrame>
  ),
};

export const ThreeLanguages: StoryObj = {
  render: () => (
    <ThemeFrame>
      <ReviewsCms
        initialPage={samplePage}
        initialListState={initialListState}
        localeTabs={localeTabs}
        requiredTranslationLocales={localeTabs.map((tab) => tab.code)}
      />
    </ThemeFrame>
  ),
};

export const ThreeLanguagesDark: StoryObj = {
  render: () => (
    <ThemeFrame theme="dark">
      <ReviewsCms
        initialPage={samplePage}
        initialListState={initialListState}
        localeTabs={localeTabs}
        requiredTranslationLocales={localeTabs.map((tab) => tab.code)}
      />
    </ThemeFrame>
  ),
};

export const SixLanguages: StoryObj = {
  render: () => (
    <ThemeFrame>
      <ReviewsCms
        initialPage={sixLanguagePage}
        initialListState={initialListState}
        localeTabs={sixLocaleTabs}
        requiredTranslationLocales={["en", "pt", "ru"]}
      />
    </ThemeFrame>
  ),
};

export const SixLanguagesDark: StoryObj = {
  render: () => (
    <ThemeFrame theme="dark">
      <ReviewsCms
        initialPage={sixLanguagePage}
        initialListState={initialListState}
        localeTabs={sixLocaleTabs}
        requiredTranslationLocales={["en", "pt", "ru"]}
      />
    </ThemeFrame>
  ),
};

export const Settings: StoryObj = {
  render: () => (
    <ThemeFrame>
      <ReviewsSettingsEditor
        settings={{
          moderationBeforePublish: true,
        }}
      />
    </ThemeFrame>
  ),
};
