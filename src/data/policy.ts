/**
 * Static legal-policy version for the onboarding consent record.
 *
 * This is deliberately NOT the application version. Patch releases must never re-open the
 * onboarding wizard; bump this only for a material change to the Terms, Privacy Policy, or
 * age-eligibility terms. Keep it in sync with `ONBOARDING_POLICY_VERSION` in
 * `src-tauri/src/local_store.rs`.
 */
export const ONBOARDING_POLICY_VERSION = "2";
