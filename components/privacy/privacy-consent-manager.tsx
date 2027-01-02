"use client";

import Script from "next/script";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { CookiePreferencesForm } from "@/components/privacy/cookie-preferences-form";
import { AnimatedModal } from "@/components/ui/animated-modal";
import { ArtifactButton } from "@/components/ui/artifact-button";
import { useTranslations } from "@/lib/i18n/context";
import { localePath } from "@/lib/i18n/routing";
import { initializeClientTelemetry, publishClientTelemetry } from "@/lib/telemetry/client";
import {
  createPrivacyConsent,
  parsePrivacyConsent,
  PRIVACY_CONSENT_CHANGED_EVENT,
  type PrivacyConsent,
  type PrivacyConsentChoices,
} from "@/lib/privacy/consent";
import {
  revokeClarityConsent,
  signalClarityConsentV2,
} from "@/lib/privacy/clarity-consent";
import {
  DEFAULT_PRIVACY_CHOICES,
  persistPrivacyConsent,
  writeConsentCookie,
} from "@/lib/privacy/consent-persistence";

type ShopifyPrivacyConfig = {
  storefrontAccessToken: string;
  checkoutRootDomain: string;
  storefrontRootDomain: string;
};

type ShopifyConsent = {
  analytics?: "" | "yes" | "no";
  marketing?: "" | "yes" | "no";
  preferences?: "" | "yes" | "no";
};

type ShopifyCustomerPrivacy = {
  currentVisitorConsent(): ShopifyConsent;
  setTrackingConsent(
    consent: PrivacyConsentChoices & ShopifyPrivacyConfig & { headlessStorefront: true },
    callback: (result?: { error?: string[] }) => void,
  ): void;
};

declare global {
  interface Window {
    Shopify?: {
      loadFeatures(
        features: Array<{ name: string; version: string }>,
        callback: (error?: Error) => void,
      ): void;
      customerPrivacy?: ShopifyCustomerPrivacy;
    };
    dataLayer?: Array<Record<string, unknown>>;
    fbq?: (...args: unknown[]) => void;
    _fbq?: unknown;
  }
}

function consentFromShopify(value: ShopifyConsent): PrivacyConsent | null {
  const hasDecision = [value.analytics, value.marketing, value.preferences]
    .some((choice) => choice === "yes" || choice === "no");
  if (!hasDecision) return null;
  return createPrivacyConsent({
    analytics: value.analytics === "yes",
    marketing: value.marketing === "yes",
    preferences: value.preferences === "yes",
  });
}

function ConsentDestinations({
  consent,
  gtmId,
  metaPixelId,
  claritySiteId,
  nonce,
}: {
  consent: PrivacyConsent | null;
  gtmId?: string;
  metaPixelId?: string;
  claritySiteId?: string;
  nonce?: string;
}) {
  const hadAnalyticsClarity = useRef(false);

  useEffect(() => {
    if (!consent?.analytics || !gtmId) return;
    window.dataLayer ??= [];
    window.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
  }, [consent?.analytics, gtmId]);

  // Clarity Consent API v2: EEA/UK/CH need an explicit signal after script load.
  // Source = existing banner consent; script still loads only with analytics.
  useEffect(() => {
    if (!claritySiteId) return;

    if (consent?.analytics) {
      signalClarityConsentV2({
        analytics: consent.analytics,
        marketing: consent.marketing,
      });
      hadAnalyticsClarity.current = true;
      return;
    }

    if (hadAnalyticsClarity.current) {
      revokeClarityConsent();
      hadAnalyticsClarity.current = false;
    }
  }, [claritySiteId, consent?.analytics, consent?.marketing]);

  return (
    <>
      {consent?.analytics && gtmId ? (
        <Script
          id="consent-aware-google-tag-manager"
          src={`https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(gtmId)}`}
          strategy="afterInteractive"
          nonce={nonce}
        />
      ) : null}
      {consent?.analytics && claritySiteId ? (
        <Script
          id="consent-aware-clarity"
          strategy="afterInteractive"
          nonce={nonce}
          onReady={() => {
            if (!consent) return;
            signalClarityConsentV2({
              analytics: consent.analytics,
              marketing: consent.marketing,
            });
          }}
          dangerouslySetInnerHTML={{
            __html: `(function(c,l,a,r,i,t,y){c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y)})(window,document,"clarity","script",${JSON.stringify(claritySiteId)});`,
          }}
        />
      ) : null}
      {consent?.marketing && metaPixelId ? (
        <Script
          id="consent-aware-meta-pixel"
          strategy="afterInteractive"
          nonce={nonce}
          dangerouslySetInnerHTML={{
            __html: `!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init',${JSON.stringify(metaPixelId)});fbq('track','PageView');`,
          }}
        />
      ) : null}
    </>
  );
}

/** Accept and reject look the same: neither option is pushed on the visitor. */
const CHOICE_BUTTON_CLASS =
  "min-h-14 border-0 bg-background px-2 !text-[0.9375rem] !font-semibold tracking-[0.06em] hover:bg-background/85 focus-visible:underline! underline-offset-4 [clip-path:polygon(3%_0,100%_7%,97%_100%,0_91%)]";

const TEXT_LINK_CLASS =
  "inline-flex min-h-11 items-center !text-sm !font-medium underline! decoration-1 underline-offset-4 hover:no-underline!";

export function PrivacyConsentManager({
  initialConsent,
  shopifyConfig,
  gtmId,
  metaPixelId,
  claritySiteId,
  nonce,
}: {
  initialConsent?: string;
  shopifyConfig?: ShopifyPrivacyConfig;
  gtmId?: string;
  metaPixelId?: string;
  claritySiteId?: string;
  nonce?: string;
}) {
  const { t, locale } = useTranslations();
  // The card is for shoppers: in the admin it covered the sign-in button.
  const isAdmin = usePathname()?.startsWith("/admin");
  const [consent, setConsent] = useState<PrivacyConsent | null>(() => parsePrivacyConsent(initialConsent));
  const [draft, setDraft] = useState<PrivacyConsentChoices>(() => consent ?? DEFAULT_PRIVACY_CHOICES);
  const [preferencesOpen, setPreferencesOpen] = useState(false);
  const previousConsent = useRef(consent);

  const syncShopify = useCallback((next: PrivacyConsent) => {
    const api = window.Shopify?.customerPrivacy;
    if (!api || !shopifyConfig) return;
    api.setTrackingConsent(
      {
        analytics: next.analytics,
        marketing: next.marketing,
        preferences: next.preferences,
        headlessStorefront: true,
        ...shopifyConfig,
      },
      (result) => {
        if (result?.error?.length) {
          publishClientTelemetry("client_error", { errorType: "ShopifyConsentSyncError" });
        }
      },
    );
  }, [shopifyConfig]);

  const save = useCallback((choices: PrivacyConsentChoices) => {
    persistPrivacyConsent(choices, previousConsent.current);
    setPreferencesOpen(false);
  }, []);

  useEffect(() => {
    initializeClientTelemetry();
    // Page (`/cookie-settings`) and other surfaces persist via the shared
    // helper and dispatch this event so destinations / draft stay in sync
    // without a full reload (withdrawal still reloads itself).
    const onConsentChanged = (event: Event) => {
      const next = (event as CustomEvent<PrivacyConsent>).detail;
      if (!next) return;
      previousConsent.current = next;
      setConsent(next);
      setDraft(next);
      syncShopify(next);
    };
    window.addEventListener(PRIVACY_CONSENT_CHANGED_EVENT, onConsentChanged);
    return () => window.removeEventListener(PRIVACY_CONSENT_CHANGED_EVENT, onConsentChanged);
  }, [syncShopify]);

  function initializeShopifyPrivacy() {
    if (!window.Shopify?.loadFeatures) return;
    window.Shopify.loadFeatures(
      [{ name: "consent-tracking-api", version: "0.1" }],
      (error) => {
        if (error) {
          publishClientTelemetry("client_error", { errorType: "ShopifyPrivacyApiLoadError" });
          return;
        }
        const customerPrivacy = window.Shopify?.customerPrivacy;
        if (!customerPrivacy) return;
        const shopifyConsent = consentFromShopify(customerPrivacy.currentVisitorConsent());
        if (!consent && shopifyConsent) {
          writeConsentCookie(shopifyConsent);
          previousConsent.current = shopifyConsent;
          setConsent(shopifyConsent);
          setDraft(shopifyConsent);
        } else if (consent) {
          syncShopify(consent);
        }
      },
    );
  }

  return (
    <>
      {shopifyConfig ? (
        <Script
          id="shopify-customer-privacy-api"
          src="https://cdn.shopify.com/shopifycloud/consent-tracking-api/v0.1/consent-tracking-api.js"
          strategy="afterInteractive"
          nonce={nonce}
          onReady={initializeShopifyPrivacy}
          onError={() => publishClientTelemetry("client_error", { errorType: "ShopifyPrivacyScriptError" })}
        />
      ) : null}

      <ConsentDestinations consent={consent} gtmId={gtmId} metaPixelId={metaPixelId} claritySiteId={claritySiteId} nonce={nonce} />

      {!consent && !preferencesOpen && !isAdmin ? (
        <section
          aria-labelledby="privacy-consent-title"
          className="fixed inset-x-0 bottom-0 z-[70] drop-shadow-[0_-6px_24px_rgb(0_0_0/0.3)] sm:inset-x-auto sm:right-6 sm:bottom-6 sm:w-[31.25rem] sm:max-w-[calc(100vw-3rem)]"
          data-slot="privacy-consent-banner"
        >
          {/* Inverted theme tokens: dark card on the light site, pearl card on the dark one. */}
          <div className="max-h-[calc(100dvh-1.5rem)] overflow-y-auto bg-foreground bg-[radial-gradient(120%_90%_at_90%_0,color-mix(in_srgb,var(--color-accent)_24%,transparent),transparent_58%)] px-5.5 pt-13 pb-[calc(0.5rem+env(safe-area-inset-bottom))] text-background [clip-path:polygon(0_26px,100%_0,100%_100%,0_100%)] in-data-[theme=dark]:bg-[#f5f6f8] in-data-[theme=dark]:bg-none sm:px-8.5 sm:pt-11 sm:pb-4 sm:[clip-path:polygon(0_20px,100%_0,98.5%_100%,0_98%)]">
            <h2 id="privacy-consent-title" className="font-serif text-[2.5rem] font-normal leading-none tracking-[-0.02em]">
              {t("privacyConsent.title")}{" "}
              <em className="block text-[#e9a9a0] in-data-[theme=dark]:text-[#a6192e]">
                {t("privacyConsent.titleAccent")}
              </em>
            </h2>
            <p className="mt-3.5 text-base leading-normal text-background/80">{t("privacyConsent.description")}</p>
            <div className="mt-5.5 grid grid-cols-2 gap-2.5">
              <ArtifactButton
                variant="choice"
                className={CHOICE_BUTTON_CLASS}
                onClick={() => save({ preferences: true, analytics: true, marketing: true })}
              >
                {t("privacyConsent.acceptAll")}
              </ArtifactButton>
              <ArtifactButton
                variant="choice"
                className={CHOICE_BUTTON_CLASS}
                onClick={() => save(DEFAULT_PRIVACY_CHOICES)}
              >
                {t("privacyConsent.rejectAll")}
              </ArtifactButton>
            </div>
            <div className="mt-1.5 flex flex-wrap justify-between gap-x-4">
              <button
                type="button"
                className={TEXT_LINK_CLASS}
                onClick={() => {
                  setDraft(consent ?? DEFAULT_PRIVACY_CHOICES);
                  setPreferencesOpen(true);
                }}
              >
                {t("privacyConsent.customize")}
              </button>
              <Link href={`${localePath(locale, "/privacy")}#cookies`} className={TEXT_LINK_CLASS}>
                {t("privacyConsent.policyLink")}
              </Link>
            </div>
          </div>
        </section>
      ) : null}

      <AnimatedModal
        open={preferencesOpen}
        onClose={() => setPreferencesOpen(false)}
        ariaLabelledBy="privacy-preferences-title"
        zIndexClassName="z-[80]"
        backdropZIndexClassName="z-[75]"
        className="pointer-events-auto max-h-[min(46rem,calc(100vh-3rem))] w-full max-w-2xl overflow-y-auto border border-foreground/20 bg-background p-6 shadow-2xl sm:p-8"
      >
        <CookiePreferencesForm
          variant="modal"
          titleId="privacy-preferences-title"
          value={draft}
          onChange={setDraft}
          onSave={save}
          onRejectAll={() => save(DEFAULT_PRIVACY_CHOICES)}
        />
      </AnimatedModal>
    </>
  );
}
