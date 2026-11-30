import { Capacitor } from '@capacitor/core';
import {
  AdMob,
  AdmobConsentStatus,
  MaxAdContentRating,
} from '@capacitor-community/admob';

/**
 * AdMob integration (Phase 6.3).
 *
 * - Google test ad units by default — replace `AD_UNIT_IDS` with your own
 *   AdMob unit ids (one per platform) before release, and set
 *   `TESTING` to false once the app ids are the production ones.
 * - The browser build never loads ads: every function is a no-op unless
 *   running inside the iOS/Android Capacitor shell.
 * - Consent: Google UMP consent form (GDPR/EEA) on first launch, then the iOS
 *   App Tracking Transparency prompt; if ads may not be requested we stay silent.
 */
const TESTING = true;

/** Google's official demo interstitial ids (safe for development). */
const AD_UNIT_IDS = {
  ios: 'ca-app-pub-3940256099942544/4411468910',
  android: 'ca-app-pub-3940256099942544/1033173712',
} as const;

/** Show an interstitial every N finished games (never for the first game). */
const AD_EVERY_N_GAMES = 2;

let initialized = false;
let canRequestAds = false;
let finishedGames = 0;

export function isAdsAvailable(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

function adUnitId(): string {
  return Capacitor.getPlatform() === 'ios' ? AD_UNIT_IDS.ios : AD_UNIT_IDS.android;
}

/** Consent + SDK init + ATT; safe to call more than once. */
export async function initAds(): Promise<void> {
  if (!isAdsAvailable() || initialized) return;
  initialized = true;
  try {
    let consent = await AdMob.requestConsentInfo();
    if (consent.isConsentFormAvailable && consent.status === AdmobConsentStatus.REQUIRED) {
      consent = await AdMob.showConsentForm();
    }
    canRequestAds = consent.canRequestAds;
    if (!canRequestAds) return;
    await AdMob.initialize(
      TESTING
        ? { initializeForTesting: true, maxAdContentRating: MaxAdContentRating.General }
        : { maxAdContentRating: MaxAdContentRating.General },
    );
    // iOS App Tracking Transparency — no-op on Android/web.
    await AdMob.requestTrackingAuthorization();
  } catch (error) {
    console.warn('[ads] init failed', error);
  }
}

/** Called after a game ends (only on native). Frequency-capped. */
export async function maybeShowInterstitialAfterGame(): Promise<void> {
  if (!isAdsAvailable() || !canRequestAds) return;
  finishedGames += 1;
  if (finishedGames < AD_EVERY_N_GAMES) return;
  finishedGames = 0;
  try {
    await AdMob.prepareInterstitial({ adId: adUnitId() });
    await AdMob.showInterstitial();
  } catch (error) {
    console.warn('[ads] interstitial failed', error);
  }
}

/** Lets the player review/change their ad consent (GDPR). */
export async function showAdPrivacyOptions(): Promise<void> {
  if (!isAdsAvailable()) return;
  try {
    await AdMob.showPrivacyOptionsForm();
  } catch (error) {
    console.warn('[ads] privacy options failed', error);
  }
}
