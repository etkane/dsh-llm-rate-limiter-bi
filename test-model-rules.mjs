/**
 * Unit tests for model-rule resolution. Billing variants such as
 * `workbuddy/hy4.1-flash` (free quota) vs `workbuddy/hy4.1-flash-paid`
 * (paid credits) are independent models: each needs its own exact rule and
 * no relationship is inferred from the id suffix.
 *
 * Run: node test-model-rules.mjs
 */
import {
  BILLING_VARIANT_RE,
  billingVariantBaseKey,
  hasOwn,
  resolveModelRule,
  splitModelKey,
} from "./lib/model-rules.js";

let passed = 0;
let failed = 0;
function check(label, cond, detail) {
  if (cond) { passed += 1; console.log(`  ✓ ${label}`); }
  else { failed += 1; console.log(`  ✗ ${label}${detail === undefined ? "" : ` — ${detail}`}`); }
}
function eq(label, actual, expected) {
  check(label, actual === expected, `expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}

console.log("\n[1] key splitting and variant detection");
eq("suffix regex matches -paid", BILLING_VARIANT_RE.test("hy4.1-flash-paid"), true);
eq("suffix regex matches -free", BILLING_VARIANT_RE.test("hy4.1-flash-free"), true);
eq("suffix regex rejects plain id", BILLING_VARIANT_RE.test("hy4.1-flash"), false);
eq("split provider/model", JSON.stringify(splitModelKey("workbuddy/hy4.1-flash-paid")), JSON.stringify({ provider: "workbuddy", model: "hy4.1-flash-paid" }));
eq("split rejects key without slash", splitModelKey("hy4.1-flash-paid"), null);
eq("split keeps slashes inside model id", JSON.stringify(splitModelKey("workbuddy/org/hy4.1-flash-paid")), JSON.stringify({ provider: "workbuddy", model: "org/hy4.1-flash-paid" }));
eq("paid variant base", billingVariantBaseKey("workbuddy/hy4.1-flash-paid"), "workbuddy/hy4.1-flash");
eq("global paid variant base", billingVariantBaseKey("workbuddy-global/hy4.1-flash-paid"), "workbuddy-global/hy4.1-flash");
eq("free variant base", billingVariantBaseKey("workbuddy/hy4.1-flash-free"), "workbuddy/hy4.1-flash");
eq("uppercase suffix accepted", billingVariantBaseKey("workbuddy/hy4.1-flash-Paid"), "workbuddy/hy4.1-flash");
eq("plain model has no base", billingVariantBaseKey("workbuddy/hy4.1-flash"), null);
eq("unrelated suffix has no base", billingVariantBaseKey("workbuddy/hy4.1-flash-pro"), null);
eq("bare suffix has no base", billingVariantBaseKey("workbuddy/-paid"), null);
eq("hasOwn ignores prototype keys", hasOwn({}, "toString"), false);
eq("hasOwn finds own key", hasOwn({ "p/m": {} }, "p/m"), true);

console.log("\n[2] resolveModelRule — only exact entries govern a model");
{
  const cfg = {
    models: {
      "workbuddy/hy4.1-flash": { maxConcurrent: 2, maxRpm: 24, burstSize: 3 },
      "workbuddy-global/hy4.1-flash": { maxConcurrent: 1, maxRpm: 12, burstSize: 2 },
    },
  };
  const base = resolveModelRule(cfg, "workbuddy/hy4.1-flash");
  eq("base is exact configured", JSON.stringify({ ruleKey: base.ruleKey, inherited: base.inherited, configured: base.configured }), JSON.stringify({ ruleKey: "workbuddy/hy4.1-flash", inherited: false, configured: true }));
  eq("base limiter key is request key", base.limiterKey, "workbuddy/hy4.1-flash");

  const paid = resolveModelRule(cfg, "workbuddy/hy4.1-flash-paid");
  eq("paid is independent from the base model", JSON.stringify({ ruleKey: paid.ruleKey, inherited: paid.inherited, configured: paid.configured, baseKey: paid.baseKey }), JSON.stringify({ ruleKey: "workbuddy/hy4.1-flash-paid", inherited: false, configured: false, baseKey: null }));
  eq("paid limiter key stays the full variant id", paid.limiterKey, "workbuddy/hy4.1-flash-paid");

  const free = resolveModelRule(cfg, "workbuddy/hy4.1-flash-free");
  eq("free is independent from the base model", free.ruleKey, "workbuddy/hy4.1-flash-free");
  eq("free is unconfigured", free.configured, false);
  eq("free has its own limiter key", free.limiterKey, "workbuddy/hy4.1-flash-free");

  const globalPaid = resolveModelRule(cfg, "workbuddy-global/hy4.1-flash-paid");
  eq("global paid resolves to itself", globalPaid.ruleKey, "workbuddy-global/hy4.1-flash-paid");
  eq("global paid is not covered by its global base", globalPaid.configured, false);
}
{
  const cfg = {
    models: {
      "workbuddy/hy4.1-flash": { enabled: false },
      "workbuddy/hy4.1-flash-paid": { enabled: true, maxConcurrent: 3, maxRpm: 30, burstSize: 3 },
    },
  };
  const paid = resolveModelRule(cfg, "workbuddy/hy4.1-flash-paid");
  eq("exact variant entry overrides inherited base", paid.ruleKey, "workbuddy/hy4.1-flash-paid");
  eq("exact variant entry is not marked inherited", paid.inherited, false);
  eq("exact variant config enabled true", cfg.models[paid.ruleKey].enabled, true);

  const free = resolveModelRule(cfg, "workbuddy/hy4.1-flash-free");
  eq("free still resolves to itself", free.ruleKey, "workbuddy/hy4.1-flash-free");
  eq("free is unconfigured even when the base is disabled", free.configured, false);
}

console.log("\n[3] no cross-provider, cross-variant, or unrelated-model inheritance");
{
  const cfg = { models: { "workbuddy/hy4.1-flash": { maxConcurrent: 1 } } };
  const otherProvider = resolveModelRule(cfg, "workbuddy-global/hy4.1-flash");
  eq("global plain model is not covered by domestic base", otherProvider.configured, false);
  eq("global plain uses its own key", otherProvider.ruleKey, "workbuddy-global/hy4.1-flash");

  const otherModel = resolveModelRule(cfg, "workbuddy/hy4.1-pro");
  eq("other model is unconfigured", otherModel.configured, false);
  const otherProviderPaid = resolveModelRule(cfg, "workbuddy-global/hy4.1-flash-paid");
  eq("global variant is unconfigured", otherProviderPaid.configured, false);
  eq("unconfigured variant configured false", otherProviderPaid.inherited, false);
  eq("unconfigured variant rule key is itself", otherProviderPaid.ruleKey, "workbuddy-global/hy4.1-flash-paid");
}
{
  const cfg = { models: {} };
  const bare = resolveModelRule(cfg, "p/m-paid");
  eq("variant without base entry is unconfigured", bare.configured, false);
  eq("variant without base still reports baseKey? no", bare.baseKey, null);
  eq("missing models field is safe", resolveModelRule({}, "p/m-paid").configured, false);
  eq("null cfg is safe", resolveModelRule(null, "p/m").configured, false);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exitCode = failed === 0 ? 0 : 1;
