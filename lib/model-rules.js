/**
 * Model-rule resolution shared by the host limiter.
 *
 * Rules are keyed by the exact `provider/model` route that reaches the host.
 * Billing variants such as `workbuddy/hy4.1-flash` (free quota) and
 * `workbuddy/hy4.1-flash-paid` (paid credits) are separate models with
 * separate rules and counters. The plugin deliberately does NOT infer a
 * relationship from id suffixes like `-paid` / `-free`: whether two ids are
 * the same priced model is a property of the provider catalog (visible names
 * such as `Hy4.1 flash · x0.00` / `Hy4.1 flash · x0.03`), not of the id
 * spelling. Configure each variant that needs rate limiting explicitly.
 */

const BILLING_VARIANT_RE = /-(?:paid|free)$/i;

function hasOwn(obj, key) {
  return obj != null && Object.prototype.hasOwnProperty.call(obj, key);
}

function splitModelKey(key) {
  if (typeof key !== "string") return null;
  const cut = key.indexOf("/");
  if (cut <= 0 || cut === key.length - 1) return null;
  return { provider: key.slice(0, cut), model: key.slice(cut + 1) };
}

/** Base billing id of a full provider/model key, or null when not a variant. */
function billingVariantBaseKey(key) {
  const parts = splitModelKey(key);
  if (!parts) return null;
  if (!BILLING_VARIANT_RE.test(parts.model)) return null;
  const base = parts.model.replace(BILLING_VARIANT_RE, "");
  if (!base || base === parts.model) return null;
  return parts.provider + "/" + base;
}

/**
 * Resolve which configured entry governs a request model key.
 * @param {{ models?: Record<string, unknown> }} cfg
 * @param {string} key - `provider/model` actually requested.
 * @returns {{ limiterKey: string, ruleKey: string, inherited: boolean, configured: boolean, baseKey: string | null }}
 */
function resolveModelRule(cfg, key) {
  const models = cfg && cfg.models && typeof cfg.models === "object" ? cfg.models : {};
  if (hasOwn(models, key)) {
    return { limiterKey: key, ruleKey: key, inherited: false, configured: true, baseKey: null };
  }
  return { limiterKey: key, ruleKey: key, inherited: false, configured: false, baseKey: null };
}

export { BILLING_VARIANT_RE, billingVariantBaseKey, hasOwn, resolveModelRule, splitModelKey };
