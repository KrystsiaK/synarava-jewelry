"use client";

import Script from "next/script";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";

import { CookiePreferencesForm } from "@/components/privacy/cookie-preferences-form";
import { AnimatedModal } from "@/components/ui/animated-modal";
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

/** Accept, reject and choose look the same: no option is pushed on the visitor. */
const BAR_BUTTON_CLASS =
  "min-h-11 shrink-0 px-1.5 font-semibold transition-colors last:-mr-1.5 hover:text-couture-red sm:px-3";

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

      {!consent && !preferencesOpen ? (
        <section
          aria-label={t("privacyConsent.title")}
          className="fixed inset-x-0 bottom-0 z-[70] border-t border-foreground/14 bg-background pb-[env(safe-area-inset-bottom)] text-xs"
          data-slot="privacy-consent-banner"
        >
          <div className="site-shell flex min-h-11 items-center gap-x-1">
            <Link
              href={`${localePath(locale, "/privacy")}#cookies`}
              title={t("privacyConsent.policyLink")}
              className="mr-auto leading-tight text-foreground/70 underline-offset-4 hover:underline"
            >
              {t("privacyConsent.description")}
            </Link>
            <button
              type="button"
              className={BAR_BUTTON_CLASS}
              onClick={() => save({ preferences: true, analytics: true, marketing: true })}
            >
              {t("privacyConsent.acceptAll")}
            </button>
            <button
              type="button"
              className={BAR_BUTTON_CLASS}
              onClick={() => save(DEFAULT_PRIVACY_CHOICES)}
            >
              {t("privacyConsent.rejectAll")}
            </button>
            <button
              type="button"
              className={BAR_BUTTON_CLASS}
              onClick={() => {
                setDraft(consent ?? DEFAULT_PRIVACY_CHOICES);
                setPreferencesOpen(true);
              }}
            >
              {t("privacyConsent.customize")}
            </button>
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
