/* eslint-disable */
/**
 * dsh-speed-limit-general-settings — Client (browser) entry point.
 *
 * Registers the rate limiter's configuration page in the Plugins page's
 * `plugins.item` slot (DSH 0.1.7+). The page draws the card chrome — icon,
 * title, crumb, and the "open" navigation — and asks the entry for two views:
 *
 *   - `view: "summary"` → the one-line description on the card;
 *   - `view: "page"`    → the configuration body plus the live status panel.
 *
 * Configuration values and the write channel come from the page itself
 * (`props.form.state` / `props.form.mutate`), not from a plugin-owned
 * `settingsScope`: `dsh-settings` projects the Host entry's volatile Config
 * fields into one shared form per entry, and the page owns that form.
 *
 * Browser format: CJS-style factory registered via window.__ModuleLoader__.load
 * (loaded as a plain <script>, so NO top-level ESM `export` allowed).
 *
 * @module dsh-speed-limit-general-settings/client
 */
window.__ModuleLoader__.load({
	id: "dsh-speedlimitgeneralsettings-bi",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });

		// ── React imports (browser module system provides them) ──────────────
		let react, jsx, jsxs;
		react = require("react");
		({ jsx, jsxs } = require("react/jsx-runtime"));

		// ── Shared constants ──
		/**
		 * Settings namespace = the Host profile entry's id (its
		 * `cordis.patch.yml` row id). `dsh-settings` keys every form by
		 * `entry.options.id`, so this constant must match the row id.
		 */
		const name = "speed-limit-general-settings";
		/** Left sidebar entry id and main-page key. */
		const PANEL_ID = "speed-limit-general-settings";
		/** Locale dictionary namespace owned by this plugin. */
		const NS = "settings.llmRateLimiter";
		/** Static fiber inject: every service this bundle reads. */
		const inject = ["slots", "locale", "configForms"];

		/* ── locale dictionaries ─────────────────────────────────────────── */
		const zh = {
			title: "限速通用设置",
			description: "按模型限制 LLM 请求频率，并集中管理关联重试插件的参数",
			unavailable: "该插件当前未加载，暂时无法配置。",
			readOnly: "本部署的设置为只读。",
		};
		const en = {
			title: "General speed limit settings",
			description: "Per-model LLM rate limits plus related retry-plugin settings",
			unavailable: "This plugin is not loaded, so it cannot be configured right now.",
			readOnly: "This deployment stores settings read-only.",
		};

		/* ── CSS-in-JS (design tokens, injected once) ────────────────────── */
		(() => {
						const styles = `
.rlr-main{flex:1 1 auto;min-height:0;width:100%;box-sizing:border-box;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;background-color:var(--dsw-alias-bg-base,#14151a);background-image:radial-gradient(1100px 360px at 12% -10%,rgba(99,102,241,.11),transparent 64%);scrollbar-width:thin;scrollbar-color:rgba(128,128,150,.38) transparent}
.rlr-main::-webkit-scrollbar{width:10px;height:10px}
.rlr-main::-webkit-scrollbar-thumb{background:rgba(128,128,150,.32);border-radius:10px;border:2px solid transparent;background-clip:padding-box}
.rlr-main::-webkit-scrollbar-track{background:transparent}
.rlr-shell{max-width:1040px;margin:0 auto;padding:26px 32px 56px;box-sizing:border-box}
.rlr-hero{display:flex;flex-direction:column;gap:14px;margin-bottom:20px}
.rlr-heroBar{display:flex;align-items:center;gap:8px;min-height:30px}
.rlr-backBtn{display:inline-flex;align-items:center;gap:4px;height:30px;padding:0 12px;border-radius:999px;border:1px solid var(--dsw-alias-border-l4,rgba(128,128,150,.28));background:transparent;color:var(--dsw-alias-label-secondary,#a1a1aa);font-size:12.5px;cursor:pointer;transition:background .15s,color .15s,border-color .15s}
.rlr-backBtn:hover{background:rgba(128,128,150,.12);color:var(--dsw-alias-label-primary,#f4f4f5);border-color:var(--dsw-alias-border-l3,rgba(128,128,150,.4))}
.rlr-heroMain{display:flex;align-items:center;gap:14px}
.rlr-heroIcon{width:48px;height:48px;border-radius:14px;display:inline-flex;align-items:center;justify-content:center;flex:none;color:#fff;background:linear-gradient(135deg,#6366f1,#8b5cf6);box-shadow:0 8px 24px rgba(99,102,241,.28)}
.rlr-mainTitle{font-size:24px;font-weight:650;letter-spacing:-.02em;line-height:1.3;margin:0;color:var(--dsw-alias-label-primary,#f4f4f5)}
.rlr-mainDesc{font-size:13px;line-height:1.6;color:var(--dsw-alias-label-tertiary,#9ca3af);margin:3px 0 0}
.rlr-page{display:flex;flex-direction:column;gap:14px;min-width:0}
.rlr-tabs{display:flex;gap:6px;flex-wrap:wrap;padding:4px;border-radius:12px;border:1px solid var(--dsw-alias-border-l4,rgba(128,128,150,.2));background:var(--dsw-alias-surface-s2,#1b1c22)}
.rlr-tab{flex:1 1 auto;min-width:130px;height:34px;padding:0 14px;border:0;border-radius:8px;background:transparent;color:var(--dsw-alias-label-secondary,#a1a1aa);font-size:13px;font-weight:550;cursor:pointer;transition:background .15s,color .15s}
.rlr-tab:hover{background:rgba(128,128,150,.12);color:var(--dsw-alias-label-primary,#f4f4f5)}
.rlr-tabActive{background:linear-gradient(135deg,rgba(99,102,241,.24),rgba(139,92,246,.24));color:var(--dsw-alias-label-primary,#f4f4f5);box-shadow:inset 0 0 0 1px rgba(99,102,241,.38)}
.rlr-tabPane{display:flex;flex-direction:column;gap:14px;min-width:0}
.rlr-card{position:relative;display:flex;flex-direction:column;gap:11px;min-width:0;padding:18px 20px;border-radius:16px;box-sizing:border-box;border:1px solid var(--dsw-alias-border-l3,var(--dsw-alias-border-l4,rgba(128,128,150,.2)));background:var(--dsw-alias-card-fill,var(--dsw-alias-surface-s1,var(--dsw-alias-surface-s2,#1b1c22)));box-shadow:0 1px 2px rgba(0,0,0,.04),0 10px 28px rgba(0,0,0,.05)}
.rlr-controlsCard{padding:4px 20px}
.rlr-toggleRow{display:flex;flex-direction:column}
.rlr-toggle{display:flex;align-items:center;gap:13px;padding:12px 0;cursor:pointer;min-width:0}
.rlr-toggle+.rlr-toggle{border-top:1px solid var(--dsw-alias-border-l4,rgba(128,128,150,.16))}
.rlr-switch{appearance:none;-webkit-appearance:none;flex:none;width:36px;height:20px;margin:0;border-radius:999px;border:none;outline:none;cursor:pointer;position:relative;background:rgba(128,128,150,.34);transition:background .18s}
.rlr-switch::after{content:"";position:absolute;top:2px;left:2px;width:16px;height:16px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.3);transition:transform .18s}
.rlr-switch:checked{background:linear-gradient(135deg,#6366f1,#8b5cf6)}
.rlr-switch:checked::after{transform:translateX(16px)}
.rlr-switch:focus-visible{box-shadow:0 0 0 3px rgba(99,102,241,.32)}
.rlr-switch:disabled{opacity:.5;cursor:not-allowed}
.rlr-toggleText{display:flex;flex-direction:column;gap:2px;min-width:0}
.rlr-toggleTitle{font-size:13.5px;font-weight:550;color:var(--dsw-alias-label-primary,#f4f4f5);line-height:1.4}
.rlr-toggleDesc{font-size:12px;color:var(--dsw-alias-label-tertiary,#9ca3af);line-height:1.5}
.rlr-section{display:flex;flex-direction:column;gap:8px;min-width:0}
.rlr-sectHead{margin:0;font-size:15px;font-weight:600;letter-spacing:-.01em;color:var(--dsw-alias-label-primary,#f4f4f5)}
.rlr-cardHead{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
.rlr-headBtns{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.rlr-help{font-size:12.5px;color:var(--dsw-alias-label-tertiary,#9ca3af);line-height:1.7;margin:0}
.rlr-banner{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;font-size:12.5px;line-height:1.6;padding:10px 12px;border-radius:10px;margin:0;background:rgba(245,158,11,.12);border:1px solid rgba(245,158,11,.28);color:var(--dsw-alias-label-primary,#f4f4f5)}
.rlr-row{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:1px 0;min-width:0}
.rlr-label{min-width:168px;font-size:13px;color:var(--dsw-alias-label-secondary,#b5b7c0)}
.rlr-num{display:inline-flex;flex-direction:column;gap:3px;min-width:0}
.rlr-input{height:34px;width:150px;padding:0 10px;box-sizing:border-box;border-radius:9px;border:1px solid var(--dsw-alias-border-l4,rgba(128,128,150,.3));background:var(--dsw-alias-surface-s2,rgba(128,128,150,.07));color:var(--dsw-alias-label-primary,#f4f4f5);font-size:13px;font-variant-numeric:tabular-nums;outline:none;transition:border-color .15s,box-shadow .15s}
.rlr-input:focus{border-color:#6366f1;box-shadow:0 0 0 3px rgba(99,102,241,.18)}
.rlr-input:disabled{opacity:.55;cursor:not-allowed}
.rlr-inputErr{border-color:#ef4444;box-shadow:0 0 0 3px rgba(239,68,68,.15)}
.rlr-err{font-size:11.5px;line-height:1.4;color:#ef4444;max-width:240px}
.rlr-select{height:34px;padding:0 30px 0 10px;max-width:100%;border-radius:9px;border:1px solid var(--dsw-alias-border-l4,rgba(128,128,150,.3));background-color:var(--dsw-alias-surface-s2,rgba(128,128,150,.07));color:var(--dsw-alias-label-primary,#f4f4f5);font-size:13px;cursor:pointer;outline:none}
.rlr-select:focus{border-color:#6366f1;box-shadow:0 0 0 3px rgba(99,102,241,.18)}
.rlr-select:disabled{opacity:.55;cursor:not-allowed}
.rlr-btn{height:32px;padding:0 14px;border-radius:9px;border:none;cursor:pointer;font-size:13px;font-weight:550;color:#fff;background:linear-gradient(135deg,#6366f1,#7f5cf1);box-shadow:0 2px 10px rgba(99,102,241,.24);transition:filter .15s,transform .15s;white-space:nowrap}
.rlr-btn:hover:not(:disabled){filter:brightness(1.09)}
.rlr-btn:active:not(:disabled){transform:translateY(1px)}
.rlr-btn:disabled{opacity:.42;cursor:not-allowed;box-shadow:none}
.rlr-btnSec{height:32px;padding:0 12px;border-radius:9px;border:1px solid var(--dsw-alias-border-l4,rgba(128,128,150,.28));cursor:pointer;font-size:12.5px;font-weight:500;background:var(--dsw-alias-button-secondary-fill,rgba(128,128,150,.08));color:var(--dsw-alias-label-primary,#f4f4f5);transition:background .15s,border-color .15s,color .15s;white-space:nowrap}
.rlr-btnSec:hover:not(:disabled){background:rgba(128,128,150,.16);border-color:rgba(128,128,150,.42)}
.rlr-btnSec:disabled{opacity:.45;cursor:not-allowed}
.rlr-btnOff{color:#f59e0b;border-color:rgba(245,158,11,.35)}
.rlr-danger{width:32px;height:32px;padding:0;border-radius:9px;border:1px solid transparent;cursor:pointer;font-size:12px;background:transparent;color:var(--dsw-alias-label-tertiary,#9ca3af);transition:background .15s,color .15s,border-color .15s}
.rlr-danger:hover:not(:disabled){background:rgba(239,68,68,.12);color:#ef4444;border-color:rgba(239,68,68,.25)}
.rlr-danger:disabled{opacity:.45;cursor:not-allowed}
.rlr-status{color:var(--dsw-alias-label-tertiary,#9ca3af);margin:0;font-size:12.5px;line-height:1.6}
.rlr-statusHead{display:flex;align-items:center;gap:10px;margin:0}
.rlr-statusTitle{font-size:15px;font-weight:600;flex:1;letter-spacing:-.01em;color:var(--dsw-alias-label-primary,#f4f4f5)}
.rlr-phase{display:inline-flex;align-items:center;gap:4px;padding:2px 9px;border-radius:999px;font-size:11px;line-height:1.5;color:var(--dsw-alias-label-tertiary,#9ca3af);border:1px solid var(--dsw-alias-border-l4,rgba(128,128,150,.22))}
.rlr-phaseLive{color:#10b981;background:rgba(16,185,129,.10);border-color:rgba(16,185,129,.25)}
.rlr-phaseFailed{color:#ef4444;background:rgba(239,68,68,.1);border-color:rgba(239,68,68,.25)}
.rlr-statusMeta{display:flex;flex-wrap:wrap;gap:6px;margin:0}
.rlr-metaPill{display:inline-flex;align-items:center;padding:2px 9px;border-radius:999px;font-size:11px;line-height:1.5;background:rgba(99,102,241,.10);border:1px solid rgba(99,102,241,.22);color:var(--dsw-alias-label-secondary,#b5b7c0)}
.rlr-metaPillWarn{background:rgba(245,158,11,.12);border-color:rgba(245,158,11,.28);color:#d97706}
.rlr-chips{display:grid;grid-template-columns:repeat(auto-fit,minmax(128px,1fr));gap:10px;margin:0}
.rlr-stat{display:flex;flex-direction:column;gap:4px;min-width:0;padding:11px 13px;border-radius:12px;background:var(--dsw-alias-surface-s2,rgba(128,128,150,.07));border:1px solid var(--dsw-alias-border-l4,rgba(128,128,150,.15))}
.rlr-statLabel{font-size:11.5px;line-height:1.3;color:var(--dsw-alias-label-tertiary,#9ca3af)}
.rlr-statVal{font-size:20px;font-weight:600;line-height:1.2;letter-spacing:-.02em;font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-primary,#f4f4f5)}
.rlr-stat-ok .rlr-statVal{color:#10b981}
.rlr-stat-warn .rlr-statVal{color:#f59e0b}
.rlr-stat-err .rlr-statVal{color:#ef4444}
.rlr-chipWarn{background:rgba(245,158,11,.14);color:#d97706;border:1px solid rgba(245,158,11,.28);border-radius:999px;font-size:11px;padding:1px 8px;white-space:nowrap}
.rlr-legend{display:flex;align-items:center;flex-wrap:wrap;gap:5px 12px;margin:0}
.rlr-legendTitle{font-size:11.5px;color:var(--dsw-alias-label-tertiary,#9ca3af)}
.rlr-legendItem{display:inline-flex;align-items:center;gap:5px;font-size:11.5px;color:var(--dsw-alias-label-secondary,#b5b7c0)}
.rlr-legendDot{width:7px;height:7px;border-radius:50%;flex:none;background:var(--rlr-tone,#94a3b8)}
.rlr-emptyState{padding:18px 14px;text-align:center;border-radius:12px;border:1px dashed var(--dsw-alias-border-l4,rgba(128,128,150,.28));color:var(--dsw-alias-label-tertiary,#9ca3af);font-size:12.5px}
.rlr-modelsHead{display:flex;align-items:center;gap:8px;font-size:11px;color:var(--dsw-alias-label-tertiary,#9ca3af);line-height:1.4}
.rlr-models{display:flex;flex-direction:column;gap:4px;margin:0}
.rlr-mRow{position:relative;overflow:hidden;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:5px 11px 5px 14px;border-radius:8px;border:1px solid var(--dsw-alias-border-l4,rgba(128,128,150,.18));background:var(--dsw-alias-surface-s2,rgba(128,128,150,.05));transition:border-color .15s,background .15s}
.rlr-mRow::before{content:"";position:absolute;left:0;top:0;bottom:0;width:3px;background:var(--rlr-tone,#94a3b8)}
.rlr-mRow:hover{border-color:rgba(128,128,150,.36)}
.rlr-mInfo{display:flex;flex-direction:column;gap:2px;min-width:0;flex:1}
.rlr-mTop{display:flex;align-items:center;flex-wrap:nowrap;gap:6px 8px;min-width:0;overflow:hidden}
.rlr-mName{font-size:12.5px;font-weight:600;font-family:ui-monospace,SFMono-Regular,Consolas,"Liberation Mono",monospace;color:var(--dsw-alias-label-primary,#f4f4f5);overflow-wrap:anywhere;line-height:1.5}
.rlr-mSub{display:flex;align-items:center;flex-wrap:wrap;gap:2px 8px}
.rlr-mKind{font-size:10px;padding:0 5px;border-radius:5px;background:rgba(128,128,150,.13);color:var(--dsw-alias-label-secondary,#b5b7c0);white-space:nowrap;line-height:1.5}
.rlr-mMeta{font-size:10.5px;color:var(--dsw-alias-label-tertiary,#9ca3af);white-space:nowrap;font-variant-numeric:tabular-nums}
.rlr-mGauge{display:flex;flex-direction:column;align-items:flex-end;gap:3px;flex:none;min-width:88px}
.rlr-bar{width:88px;height:4px;border-radius:999px;background:rgba(128,128,150,.16);overflow:hidden;flex:none}
.rlr-barFill{display:block;height:100%;border-radius:inherit;background:linear-gradient(90deg,#6366f1,#8b5cf6);transition:width .35s}
.rlr-barFillWarn{background:linear-gradient(90deg,#f59e0b,#f97316)}
.rlr-mIdle{opacity:.72}
.rlr-rule-dedicated{--rlr-tone:#8b5cf6;--rlr-tone-soft:rgba(139,92,246,.13);--rlr-tone-border:rgba(139,92,246,.34)}
.rlr-rule-blacklist{--rlr-tone:#f59e0b;--rlr-tone-soft:rgba(245,158,11,.13);--rlr-tone-border:rgba(245,158,11,.34)}
.rlr-rule-whitelist{--rlr-tone:#10b981;--rlr-tone-soft:rgba(16,185,129,.13);--rlr-tone-border:rgba(16,185,129,.34)}
.rlr-rule-general{--rlr-tone:#60a5fa;--rlr-tone-soft:rgba(96,165,250,.13);--rlr-tone-border:rgba(96,165,250,.34)}
.rlr-rule-off{--rlr-tone:#94a3b8;--rlr-tone-soft:rgba(148,163,184,.13);--rlr-tone-border:rgba(148,163,184,.30)}
.rlr-ruleTag{display:inline-flex;align-items:center;gap:6px;padding:1px 8px;border-radius:999px;font-size:11px;font-weight:500;line-height:1.65;white-space:nowrap;color:color-mix(in srgb,var(--rlr-tone) 62%,var(--dsw-alias-label-primary,#f4f4f5));background:var(--rlr-tone-soft);border:1px solid var(--rlr-tone-border)}
.rlr-ruleDot{width:6px;height:6px;border-radius:50%;flex:none;background:var(--rlr-tone);box-shadow:0 0 0 2px color-mix(in srgb,var(--rlr-tone) 22%,transparent)}
.rlr-log{display:flex;flex-direction:column;gap:2px;margin:0;max-height:260px;overflow-y:auto;padding:8px;border-radius:12px;background:var(--dsw-alias-surface-s2,rgba(128,128,150,.05));border:1px solid var(--dsw-alias-border-l4,rgba(128,128,150,.14));font-family:ui-monospace,SFMono-Regular,Consolas,"Liberation Mono",monospace;font-size:11.5px}
.rlr-logRow{display:flex;align-items:center;gap:8px;padding:3px 6px;border-radius:6px;color:var(--dsw-alias-label-tertiary,#9ca3af);line-height:1.55}
.rlr-logRowNew{background:rgba(99,102,241,.12)}
.rlr-logEv{min-width:68px}
.rlr-logEvOk{color:#10b981}
.rlr-logEvWarn{color:#f59e0b}
.rlr-logEvErr{color:#ef4444}
.rlr-logMs{min-width:56px;text-align:right}
.rlr-logRowDedicated{--rlr-tone:#a78bfa;background:rgba(139,92,246,.10);border-left:2px solid #8b5cf6}
.rlr-logRowGeneral{--rlr-tone:#93c5fd;background:rgba(96,165,250,.08);border-left:2px solid #60a5fa}
.rlr-logRowBlacklist{--rlr-tone:#fbbf24;background:rgba(245,158,11,.09);border-left:2px solid #f59e0b}
.rlr-logRowOff{--rlr-tone:#94a3b8;border-left:2px solid rgba(148,163,184,.5)}
.rlr-logRowReject{--rlr-tone:#fca5a5;background:rgba(239,68,68,.10);border-left:2px solid #ef4444}
.rlr-logRule{color:var(--rlr-tone,#9ca3af);font-weight:600}
.rlr-logModelKey{font-size:10.5px;opacity:.75;overflow-wrap:anywhere}
.rlr-logConv{display:inline-block;max-width:180px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:1px 6px;border-radius:5px;background:rgba(148,163,184,.12);color:var(--dsw-alias-label-secondary,#cbd5e1);font-size:10.5px;vertical-align:middle}
.rlr-logBtns{display:inline-flex;gap:4px;margin-left:auto;flex:none}
.rlr-logBtn{padding:1px 6px;border-radius:5px;border:1px solid var(--dsw-alias-border-l4,rgba(128,128,150,.3));background:transparent;color:var(--dsw-alias-label-secondary,#c3c6d0);font-family:inherit;font-size:10.5px;cursor:pointer;white-space:nowrap}
.rlr-logBtn:hover{border-color:#6366f1;color:#e0e7ff}
.rlr-statusNotice{margin:6px 0 0;padding:5px 9px;border-radius:8px;background:rgba(99,102,241,.12);color:var(--dsw-alias-label-secondary,#c7d2fe);font-size:12px}
.rlr-chipsWrap{display:flex;flex-wrap:wrap;gap:6px;margin:2px 0}
.rlr-tag{display:inline-flex;align-items:center;gap:2px;max-width:100%;padding:2px 4px 2px 9px;border-radius:999px;background:rgba(128,128,150,.10);border:1px solid var(--dsw-alias-border-l4,rgba(128,128,150,.2));color:var(--dsw-alias-label-secondary,#b5b7c0);font-size:12px}
.rlr-tagText{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;overflow-wrap:anywhere}
.rlr-tagX{border:none;background:transparent;color:var(--dsw-alias-label-tertiary,#9ca3af);cursor:pointer;font-size:14px;line-height:1;padding:2px 5px;border-radius:50%}
.rlr-tagX:hover{color:#ef4444;background:rgba(239,68,68,.12)}
.rlr-modelRow{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:12px 14px;border-radius:12px;border:1px solid var(--dsw-alias-border-l4,rgba(128,128,150,.2));background:var(--dsw-alias-surface-s2,rgba(128,128,150,.05));margin:0;transition:border-color .15s}
.rlr-modelRow:hover{border-color:rgba(99,102,241,.4)}
.rlr-modelRowOff{opacity:.72}
.rlr-modelInfo{display:flex;flex-direction:column;gap:5px;flex:1;min-width:180px}
.rlr-modelName{display:flex;flex-direction:column;gap:1px;font-size:12.5px;font-weight:600;color:var(--dsw-alias-label-primary,#f4f4f5);overflow-wrap:anywhere;line-height:1.45}
.rlr-modelLabel{font-family:inherit;color:var(--dsw-alias-label-primary,#f4f4f5)}
.rlr-modelKey{font-size:11px;font-weight:400;font-family:ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--dsw-alias-label-tertiary,#9ca3af);overflow-wrap:anywhere}
.rlr-modelMeta{display:flex;flex-wrap:wrap;gap:4px 12px;font-size:11.5px;color:var(--dsw-alias-label-tertiary,#9ca3af);font-variant-numeric:tabular-nums}
.rlr-modelControls{display:flex;align-items:flex-start;gap:8px;flex-wrap:wrap}
.rlr-modelInputs{display:flex;align-items:flex-start;gap:7px;flex-wrap:wrap}
.rlr-modelNum{width:74px;height:32px;font-size:12px;padding:0 8px}
.rlr-modelStrategy{height:32px;font-size:12px;min-width:112px;padding:0 24px 0 8px}
.rlr-logRow .rlr-mMeta{font-size:11px;opacity:.8}
.rlr-rgCard{display:flex;flex-direction:column;gap:12px}
.rlr-rgHead{display:flex;align-items:center;gap:8px}
.rlr-rgBadge{font-size:11px;padding:1px 8px;border-radius:999px;color:#c084fc;background:rgba(168,85,247,.12);border:1px solid rgba(168,85,247,.3)}
.rlr-rgAttrib{display:flex;align-items:center;flex-wrap:wrap;gap:6px 10px;padding:9px 12px;border-radius:10px;background:rgba(99,102,241,.07);border:1px solid rgba(99,102,241,.2);font-size:12px;color:var(--dsw-alias-label-secondary,#b5b7c0)}
.rlr-rgAttribText{color:var(--dsw-alias-label-tertiary,#9ca3af)}
.rlr-rgPkg{font-family:ui-monospace,SFMono-Regular,Consolas,"Liberation Mono",monospace;font-size:12px;color:var(--dsw-alias-label-primary,#f4f4f5);background:rgba(128,128,150,.16);padding:1px 6px;border-radius:6px;overflow-wrap:anywhere}
.rlr-rgMeta{color:var(--dsw-alias-label-tertiary,#9ca3af);font-size:11.5px}
.rlr-rgLink{color:#818cf8;text-decoration:none;font-size:12px;margin-left:auto}
.rlr-rgLink:hover{text-decoration:underline}
.rlr-rgIntro{font-size:12px;line-height:1.65;color:var(--dsw-alias-label-tertiary,#9ca3af)}
.rlr-rgState{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:14px;border-radius:12px;border:1px dashed var(--dsw-alias-border-l4,rgba(128,128,150,.28));font-size:12.5px;line-height:1.6;color:var(--dsw-alias-label-secondary,#b5b7c0)}
.rlr-rgStateErr{color:#f87171;border-color:rgba(239,68,68,.3)}
.rlr-rgBody{display:flex;flex-direction:column;gap:14px}
.rlr-rgWarn{padding:9px 12px;border-radius:10px;font-size:12px;line-height:1.6;color:#d97706;background:rgba(245,158,11,.1);border:1px solid rgba(245,158,11,.28)}
.rlr-rgToggles{margin:0}
.rlr-rgGrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px 16px}
.rlr-rgField{display:flex;flex-direction:column;gap:4px;min-width:0}
.rlr-rgFieldWide{grid-column:1 / -1}
.rlr-rgLabel{font-size:12.5px;font-weight:550;color:var(--dsw-alias-label-primary,#f4f4f5);line-height:1.4}
.rlr-rgInput{width:100%;height:34px;box-sizing:border-box}
.rlr-rgArea{width:100%;min-height:70px;height:auto;padding:8px 10px;box-sizing:border-box;resize:vertical;font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:12px;line-height:1.55}
.rlr-rgHint{font-size:11.5px;line-height:1.5;color:var(--dsw-alias-label-tertiary,#9ca3af)}
.rlr-rgNotice{padding:9px 12px;border-radius:10px;font-size:12.5px;line-height:1.55}
.rlr-rgNotice-ok{color:#10b981;background:rgba(16,185,129,.1);border:1px solid rgba(16,185,129,.28)}
.rlr-rgNotice-err{color:#f87171;background:rgba(239,68,68,.1);border:1px solid rgba(239,68,68,.28)}
.rlr-rgActions{display:flex;align-items:center;flex-wrap:wrap;gap:8px}
.rlr-rgFoot{font-size:11.5px;color:var(--dsw-alias-label-tertiary,#9ca3af);line-height:1.5;flex:1;min-width:180px}
.rlr-pickerOverlay{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:flex-start;justify-content:center;padding:28px 16px;overflow-y:auto;background:rgba(8,9,13,.66);box-sizing:border-box}
.rlr-picker{display:flex;flex-direction:column;gap:11px;width:min(760px,100%);max-height:calc(100vh - 56px);margin:0 auto;padding:18px 20px;border-radius:16px;border:1px solid rgba(99,102,241,.45);background:var(--dsw-alias-card-fill,var(--dsw-alias-surface-s1,var(--dsw-alias-surface-s2,#1b1c22)));box-shadow:0 24px 64px rgba(0,0,0,.45);box-sizing:border-box;overflow:auto}
.rlr-pickerHead{display:flex;align-items:center;justify-content:space-between;gap:8px}
.rlr-pickerSearch{width:100%;height:36px}
.rlr-pickerBody{max-height:320px;overflow:auto;display:flex;flex-direction:column;gap:8px;padding-right:2px}
.rlr-pickerGroups{display:flex;flex-direction:column;gap:9px}
.rlr-pickGroup{display:flex;flex-direction:column;gap:2px}
.rlr-pickGroupHead{font-size:11.5px;font-weight:600;letter-spacing:.03em;color:var(--dsw-alias-label-tertiary,#9ca3af);padding:4px 4px 2px}
.rlr-pickRow{display:flex;align-items:center;gap:8px;padding:6px 8px;border-radius:8px;font-size:12px;cursor:pointer;border:1px solid transparent}
.rlr-pickRow:hover{background:var(--dsw-alias-surface-s2,rgba(128,128,150,.08));border-color:var(--dsw-alias-border-l4,rgba(128,128,150,.2))}
.rlr-pickRow input{accent-color:#6366f1}
.rlr-pickRowOff{opacity:.58;cursor:default}
.rlr-pickMain{display:flex;flex-direction:column;gap:1px;min-width:0;flex:1 1 auto}
.rlr-pickVisible{font-size:12.5px;font-weight:600;color:var(--dsw-alias-label-primary,#f4f4f5);overflow-wrap:anywhere;line-height:1.4}
.rlr-pickKey{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:11px;min-width:0;overflow-wrap:anywhere;color:var(--dsw-alias-label-tertiary,#9ca3af)}
.rlr-pickName{color:var(--dsw-alias-label-tertiary,#9ca3af);min-width:0;overflow-wrap:anywhere}
.rlr-mNameCol{display:flex;flex-direction:row;align-items:baseline;gap:6px;min-width:0;overflow:hidden}
.rlr-mLabel{font-size:12px;font-weight:600;color:var(--dsw-alias-label-primary,#f4f4f5);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:1.4}
.rlr-mKey{display:none;font-size:10px;font-family:ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--dsw-alias-label-tertiary,#9ca3af);white-space:nowrap}
.rlr-mRow:hover .rlr-mKey{display:inline}
.rlr-tagKey{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:10.5px;color:var(--dsw-alias-label-tertiary,#9ca3af);margin-left:4px;overflow-wrap:anywhere}
.rlr-variantTag{flex:none;font-size:11px;line-height:1;padding:3px 6px;border-radius:6px;color:#f59e0b;background:rgba(245,158,11,.12);border:1px solid rgba(245,158,11,.35)}
.rlr-manual{width:240px;max-width:100%}
@media (max-width:760px){
.rlr-shell{padding:18px 14px 40px}
.rlr-card{padding:15px 14px;border-radius:14px}
.rlr-controlsCard{padding:2px 14px}
.rlr-mainTitle{font-size:21px}
.rlr-label{min-width:0;width:100%}
.rlr-row{align-items:flex-start}
.rlr-mRow{flex-direction:column;align-items:stretch;gap:4px}
.rlr-mGauge{flex-direction:row;align-items:center;justify-content:space-between;min-width:0;width:100%}
.rlr-bar{flex:1;width:auto}
.rlr-modelRow{flex-wrap:wrap;align-items:flex-start}
.rlr-pickerBody{max-height:240px}
.rlr-pickerOverlay{padding:14px 10px}
.rlr-picker{max-height:calc(100vh - 28px);padding:14px}
.rlr-rgGrid{grid-template-columns:1fr}
.rlr-rgLink{margin-left:0}
}
`;
			const tagId = "@dsh-speed-limit-general-settings/rate-limiter-card.css";
			if (typeof document !== "undefined") {
				let tag = document.querySelector("style[data-plugin-css=" + JSON.stringify(tagId) + "]");
				if (tag === null || tag === undefined) {
					tag = document.createElement("style");
					tag.dataset.plugin = "dsh-speed-limit-general-settings";
					tag.dataset.pluginCss = tagId;
					document.head.appendChild(tag);
				}
				// Always refresh: a hot-reloaded bundle must replace stale CSS too.
				tag.textContent = styles;
			}
		})();

		/* ── helpers ─────────────────────────────────────────────────────── */
		function readNum(cfg, key, field) {
			return cfg.models?.[key]?.[field] ?? cfg.defaults?.[field] ?? 0;
		}

		/** Effective strategy for a model: own override > global strategy. */
		function effectiveModelStrategy(cfg, own) {
			if (own && typeof own.strategy === "string" && own.strategy !== "inherit") return own.strategy;
			return effectiveStrategy(cfg);
		}

		/** Whether token-bucket fields (burst / refill) apply to a model's effective strategy. */
		function usesBucketFields(cfg, own) {
			const st = effectiveModelStrategy(cfg, own);
			return st !== "unlimited" && st !== "sliding-window";
		}

		/* ── status channel access (dsh-context defensive idiom) ─────────── */
		const STATUS_CHANNEL = "/speed-limit-general-settings";

		/**
		 * The connection's bound generic-RPC caller, or undefined when the
		 * service is absent or hostile. Every read is guarded, so this can
		 * never throw — a missing channel degrades the panel, not the page.
		 */
		function rpcCallOf(ctx) {
			try {
				const rpc = ctx.get("connection")?.rpc;
				const fn = rpc?.call;
				if (rpc && typeof fn === "function") return fn.bind(rpc);
			} catch {}
			return undefined;
		}

		/** Format a duration in ms for the chips/log (compact). */
		function fmtMs(ms) {
			if (!Number.isFinite(ms) || ms <= 0) return "0";
			if (ms < 1000) return Math.round(ms) + "ms";
			if (ms < 60_000) return (ms / 1000).toFixed(1) + "s";
			return Math.round(ms / 60_000) + "m";
		}

		/** Human label for a strategy id. */
		function strategyLabel(id) {
			if (id === "sliding-window") return "滑动窗口";
			if (id === "unlimited") return "常规不限制（不含专属设置）";
			if (id === "unlimited-with-dedicated") return "不限制（含专属设置）";
			return "令牌桶";
		}

		/** Chinese label for a live-status event id. */
		function eventLabel(id) {
			if (id === "granted") return "通过";
			if (id === "completed") return "完成";
			if (id === "rejected") return "拒绝";
			if (id === "timeout") return "超时";
			if (id === "aborted") return "中止";
			if (id === "paused") return "暂停";
			if (id === "exempt") return "豁免";
			return id || "未知事件";
		}

		/** Chinese label for a live-status rule id. */
		function ruleLabel(id) {
			if (id === "dedicated") return "专用规则";
			if (id === "general") return "通用默认";
			if (id === "unlimited") return "全不限制";
			if (id === "general-unlimited") return "只限专属";
			if (id === "dedicated-paused") return "专用规则已暂停";
			if (id === "general-exempt") return "通用规则豁免";
			return id || "未知规则";
		}

		/** Short, unambiguous name of the globally active rule. */
		function globalRuleLabel(strategy) {
			if (strategy === "unlimited") return "全不限制";
			if (strategy === "unlimited-with-dedicated") return "只限专属";
			if (strategy === "token-bucket") return "令牌桶";
			if (strategy === "sliding-window") return "滑动窗口";
			return "全不限制";
		}

		/**
		 * Normalize legacy `strategy: unlimited` with dedicated models:
		 * existing configs expect dedicated rules to stay active even when the
		 * general strategy is unlimited. Only an explicit `strictUnlimited: true`
		 * (written by the "全不限制" option) bypasses
		 * every rule. Mirrors `effectiveStrategy()` in `lib/index.js`.
		 */
		function effectiveStrategy(cfg) {
			const raw = cfg?.strategy ?? "unlimited";
			if (raw === "unlimited" && cfg?.strictUnlimited !== true && Object.keys(cfg?.models ?? {}).length > 0) {
				return "unlimited-with-dedicated";
			}
			return raw;
		}

		/** Tunable polling cadence: first retry delay doubles up to 8s. */
		const POLL_MS = 1000;
		const POLL_MAX_MULTIPLIER = 8;

				/** Subscribe to a DSH observable snapshot store and return its current snapshot. */
		function useObservable(store) {
			const [, setTick] = react.useState(0);
			react.useEffect(() => {
				if (!store || typeof store.subscribe !== "function") return undefined;
				let unsub;
				try {
					unsub = store.subscribe(() => setTick((n) => n + 1));
				} catch { return undefined; }
				return () => { if (typeof unsub === "function") { try { unsub(); } catch {} } };
			}, [store]);
			if (!store || typeof store.getSnapshot !== "function") return undefined;
			try { return store.getSnapshot(); } catch { return undefined; }
		}

		/** Read a form snapshot from either a page-owned form ({state, mutate}) or a ConfigFormController. */
		function formSnapshotOf(form) {
			if (!form) return undefined;
			if (typeof form.getSnapshot === "function") {
				try { return form.getSnapshot(); } catch { return undefined; }
			}
			if (form.state !== undefined) return form.state;
			return undefined;
		}

		function listModeLabel(mode) {
			return mode === "blacklist" ? "黑名单" : mode === "whitelist" ? "白名单" : "关闭";
		}

		const BILLING_VARIANT_RE = /-(?:paid|free)$/i;

		/** Base `provider/model` key for a `-paid` / `-free` billing variant, else null. Must match lib/model-rules.js. */
		function billingVariantBaseKey(key) {
			if (typeof key !== "string") return null;
			const cut = key.indexOf("/");
			if (cut <= 0 || cut === key.length - 1) return null;
			const provider = key.slice(0, cut);
			const model = key.slice(cut + 1);
			if (!BILLING_VARIANT_RE.test(model)) return null;
			const base = model.replace(BILLING_VARIANT_RE, "");
			if (!base || base === model) return null;
			return provider + "/" + base;
		}

		/** Billing variant tag shown beside model ids such as `.../hy4.1-flash-paid`. */
		function billingVariantLabel(key) {
			const cut = typeof key === "string" ? key.lastIndexOf("/") : -1;
			const model = cut >= 0 ? key.slice(cut + 1) : String(key ?? "");
			const m = /-(paid|free)$/i.exec(model);
			return m ? (m[1].toLowerCase() === "paid" ? "收费变体" : "免费变体") : null;
		}

		/** Display-only `provider/model` key: replace -paid/-free with a Chinese variant tag.
		 *  Copy / 设为专属 / hover title always use the exact real key. */
		function displayModelKey(key) {
			const base = billingVariantBaseKey(key);
			if (!base) return key;
			return base + "（" + billingVariantLabel(key) + "）";
		}

		/**
		 * Stable, user-visible model name from the host model catalog.
		 * WorkBuddy's adapter already names paid/free variants as
		 * `Hy4.1 flash · x0.00` / `Hy4.1 flash · x0.03`; older catalogs only
		 * carry the bare name plus `creditMultiplier`, so add the same suffix
		 * here instead of inventing a label from the model id.
		 */
		function withModelPrice(name, model) {
			const raw = String(name ?? "").trim();
			if (!raw) return "";
			if (/[·•]\s*x\s*\d/i.test(raw)) return raw;
			const candidates = [model && model.creditMultiplier, model && model.multiplier, model && model.credit_multiplier];
			const mult = candidates.find((v) => typeof v === "number" && Number.isFinite(v));
			return mult === undefined ? raw : raw + " · x" + mult.toFixed(2);
		}

		/** `provider/model` → visible model name (`Hy4.1 flash · x0.03`). */
		function buildModelLabels(catalogState) {
			const value = catalogState && catalogState.value ? catalogState.value : catalogState;
			const groups = value && Array.isArray(value.groups) ? value.groups : [];
			const labels = {};
			for (const g of groups) {
				const gid = g && g.id != null ? String(g.id) : "";
				if (!gid) continue;
				for (const m of (g && Array.isArray(g.models) ? g.models : [])) {
					const mid = m && m.id != null ? String(m.id) : "";
					if (!mid) continue;
					const label = withModelPrice(m.name, m);
					if (label) labels[gid + "/" + mid] = label;
				}
			}
			return labels;
		}

		function modelLabelOf(key, labels) {
			return labels && Object.prototype.hasOwnProperty.call(labels, key) ? labels[key] : "";
		}

		/** Which rule applies to a model in the live status panel. */
		function ruleForModel(cfg, snap, key) {
			const c = cfg || {};
			const s = snap || {};
			if (c.enabled === false || s.enabled === false) {
				return { tone: "off", label: "全不限制", detail: "限速总开关已关闭，所有模型不执行限速" };
			}
			const strategy = effectiveStrategy(c.strategy !== undefined ? c : s);
			const ruleName = globalRuleLabel(strategy);
			if (strategy === "unlimited" && c.strictUnlimited === true) {
				return { tone: "off", label: "全不限制", detail: "「全不限制」下所有模型请求直接放行，专属配置也不生效" };
			}
			const dedicatedGeneralUnlimited = strategy === "unlimited-with-dedicated";
			const models = c.models;
			const own = models && Object.prototype.hasOwnProperty.call(models, key) ? models[key] : undefined;
			if (strategy === "unlimited" || dedicatedGeneralUnlimited) {
				// Under "全不限制" / "只限专属", the badge always shows the real
				// global rule; colour only indicates whether a dedicated config
				// exists for this model (not that it is being enforced).
				if (own && own.enabled !== false && own.strategy !== "unlimited") {
					return {
						tone: "dedicated",
						label: ruleName,
						detail: ruleName === "全不限制"
							? "当前真实规则为「全不限制」，所有请求直接放行；紫色仅表示该模型已有专属配置，当前未执行"
							: "当前真实规则为「只限专属」，该模型的专属规则已启用并生效",
					};
				}
				return {
					tone: "off",
					label: ruleName,
					detail: ruleName === "全不限制"
						? "当前真实规则为「全不限制」，该模型未执行任何限速"
						: "当前真实规则为「只限专属」，该模型未配置生效的专属规则，请求直接放行",
				};
			}
			if (own) {
				if (own && own.enabled === false) {
					return { tone: "off", label: ruleName, detail: "该模型有专属配置，但已单独禁用限速，当前执行通用默认限速" };
				}
				if (own && own.strategy === "unlimited") {
					return { tone: "off", label: ruleName, detail: "该模型专属策略为不限制，请求直接放行" };
				}
				return { tone: "dedicated", label: ruleName, detail: "该模型单独配置了规则，优先于黑/白名单" };
			}
			const legacy = (c.onlyListed !== undefined ? c.onlyListed : s.onlyListed) === true;
			const rawMode = c.listMode !== undefined ? c.listMode : s.listMode;
			const mode = rawMode === "blacklist" || rawMode === "whitelist" ? rawMode : "off";
			const list = Array.isArray(c.listModels) ? c.listModels : (Array.isArray(s.listModels) ? s.listModels : []);
			const listed = list.includes(key);
			if (mode === "off") {
				if (legacy) return { tone: "off", label: ruleName, detail: "旧版仅限制已配置模型的规则生效，该模型未单独配置" };
				return { tone: "general", label: ruleName, detail: "未单独配置，执行通用默认限速规则" };
			}
			if (mode === "blacklist") {
				if (listed) return { tone: "blacklist", label: ruleName, detail: "命中黑名单，执行通用默认限速规则" };
				return { tone: "off", label: ruleName, detail: "不在黑名单中，不执行通用限速规则" };
			}
			if (listed) return { tone: "whitelist", label: ruleName, detail: "命中白名单，豁免通用默认限速规则" };
			return { tone: "general", label: ruleName, detail: "不在白名单内，执行通用默认限速规则" };
		}

/* ── React component: live status panel ──────────────────────────── */
		function RateLimiterStatus({ statusCall, cfg, modelLabels, actor, writable }) {
			const [snap, setSnap] = react.useState(null);
			const [phase, setPhase] = react.useState("connecting");
			const prevRev = react.useRef(-1);
			const [highlight, setHighlight] = react.useState(false);
			const [logNotice, setLogNotice] = react.useState(null);

			react.useEffect(() => {
				const call = statusCall();
				if (call === undefined) {
					setPhase("no-channel");
					return undefined;
				}
				let stop = false;
				let timer = null;
				let failures = 0;

				const tick = async () => {
					try {
						const r = await call(STATUS_CHANNEL, "snapshot", {});
						if (stop) return;
						if (r?.ok !== true || !r.value) throw new Error("bad envelope");
						setSnap(r.value);
						setPhase("live");
						failures = 0;
					} catch {
						if (stop) return;
						failures += 1;
						setPhase("failed");
					}
					if (stop) return;
					const multiplier = Math.min(2 ** Math.min(failures, 3), POLL_MAX_MULTIPLIER);
					timer = setTimeout(tick, POLL_MS * multiplier);
				};

				tick();
				return () => {
					stop = true;
					if (timer) clearTimeout(timer);
				};
			}, [statusCall]);

			// Flash newly arrived events when `rev` advances between polls.
			react.useEffect(() => {
				if (!snap) return undefined;
				if (prevRev.current === -1) { prevRev.current = snap.rev; return undefined; }
				if (snap.rev === prevRev.current) return undefined;
				prevRev.current = snap.rev;
				setHighlight(true);
				const t = setTimeout(() => setHighlight(false), 700);
				return () => clearTimeout(t);
			}, [snap]);

			// ── non-live phases ──
			if (phase === "no-channel") {
				return jsx("div", { className: "rlr-card rlr-statusCard", children: jsx("div", { className: "rlr-status", children: "状态通道不可用（需要 DSH web 组合）" }) });
			}
			if (phase === "connecting" && !snap) {
				return jsx("div", { className: "rlr-card rlr-statusCard", children: jsx("div", { className: "rlr-status", children: "正在连接状态通道…" }) });
			}
			if (!snap) {
				return jsx("div", { className: "rlr-card rlr-statusCard", children: jsx("div", { className: "rlr-status", children: "连接中断，重试中…" }) });
			}

			const t = snap.totals ?? {};
			const avgWait = t.granted > 0 ? (t.totalWaitMs ?? 0) / t.granted : 0;
			const live = phase === "live";

			function onReset() {
				const call = statusCall();
				if (call === undefined) return;
				Promise.resolve(call(STATUS_CHANNEL, "reset", {})).catch(() => undefined);
			}

			function copyModelKey(key) {
				const done = () => setLogNotice("已复制 provider/model：" + key);
				try {
					const clip = typeof navigator !== "undefined" ? navigator.clipboard : undefined;
					if (clip && typeof clip.writeText === "function") {
						Promise.resolve(clip.writeText(key)).then(done, () => setLogNotice("复制失败：" + key));
						return;
					}
				} catch {}
				setLogNotice("复制失败：" + key);
			}
			function addDedicated(key) {
				if (!actor || writable === false) return;
				if (cfg?.models && Object.prototype.hasOwnProperty.call(cfg.models, key)) {
					setLogNotice("该模型已有专属规则，请在下方「模型专属配置」中修改。");
					return;
				}
				Promise.resolve(actor.mutate([{ op: "set", path: ["models", key], value: { maxConcurrent: 2, maxRpm: 20, burstSize: 2 } }]))
					.then((ok) => setLogNotice(ok === false
						? "写入专属规则失败：" + key
						: "已为 " + key + " 添加专属规则（并发 2 / RPM 20 / 突发 2），可继续在下方调整。"),
					() => setLogNotice("写入专属规则失败：" + key));
			}

			// Union of configured models and models that have actually been used.
			const snapModels = snap.models ?? {};
			const keys = Array.from(new Set([...Object.keys(cfg?.models ?? {}), ...Object.keys(snapModels)]));

			const stats = [
				{ label: "请求", value: String(t.requests ?? 0) },
				{ label: "通过", value: String(t.granted ?? 0), tone: "ok" },
				(t.rejected ?? 0) > 0 && { label: "拒绝", value: String(t.rejected), tone: "err" },
				(t.timeouts ?? 0) > 0 && { label: "超时", value: String(t.timeouts), tone: "warn" },
				(t.aborted ?? 0) > 0 && { label: "中止", value: String(t.aborted), tone: "warn" },
				{ label: "平均等待", value: fmtMs(avgWait) },
			].filter(Boolean);

			const modeForBadge = cfg?.listMode !== undefined ? cfg.listMode : snap.listMode;
			const listLen = Array.isArray(cfg?.listModels) ? cfg.listModels.length : (Array.isArray(snap.listModels) ? snap.listModels.length : 0);
			const metaBadges = [
				snap.onlyListed === true && modeForBadge === "off" && { label: "仅限已配置模型", tone: "warn" },
				(modeForBadge === "blacklist" || modeForBadge === "whitelist") && { label: listModeLabel(modeForBadge) + "模式 · " + listLen + " 个" },
			].filter(Boolean);

			const dedicatedKeys = Object.keys(cfg?.models ?? {});
			const activeDedicated = dedicatedKeys.filter((k) => cfg.models[k]?.enabled !== false);
			const pausedDedicated = dedicatedKeys.length - activeDedicated.length;
			const observedCount = Object.keys(snapModels).length;
			const summaryText = "已配置 " + dedicatedKeys.length + " 个模型专属规则（生效 " + activeDedicated.length
				+ "，暂停 " + pausedDedicated + "）· 实际调用过 " + observedCount
				+ " 个模型；显示「未调用」的模型仅表示尚无请求，不代表限速未生效。";

			const legend = [
				{ tone: "dedicated", label: "紫色：有专属规则" },
				{ tone: "blacklist", label: "橙色：通用黑名单" },
				{ tone: "whitelist", label: "绿色：白名单豁免" },
				{ tone: "general", label: "蓝色：通用限速" },
				{ tone: "off", label: "灰色：不限速" },
			];

			const events = Array.isArray(snap.events) ? snap.events.slice().reverse() : [];

			return jsxs("div", { className: "rlr-section rlr-card rlr-statusCard", children: [
				jsxs("div", { className: "rlr-statusHead", children: [
					jsx("span", { className: "rlr-statusTitle", children: "实时状态" }),
					jsx("span", {
						className: "rlr-phase" + (live ? " rlr-phaseLive" : " rlr-phaseFailed"),
						children: live ? "● 实时" : "○ 重试中",
					}),
					jsx("button", { type: "button", className: "rlr-btnSec rlr-resetBtn", onClick: onReset, children: "清零" }),
				] }),

				snap.enabled === false
					? jsx("div", { className: "rlr-status", children: "限速已停用" })
					: null,

				snap.enabled !== false && effectiveStrategy(cfg ?? snap) === "unlimited"
					? jsx("div", { className: "rlr-status", children: "当前策略为「全不限制」：所有模型请求直接放行，不执行并发与频率限制，专属配置也不生效。" })
					: null,

				snap.enabled !== false && effectiveStrategy(cfg ?? snap) === "unlimited-with-dedicated"
					? jsx("div", { className: "rlr-status", children: "当前策略为「只限专属」：未单独配置的模型不执行通用限速；仅下方「模型专属配置」中启用的规则生效。" })
					: null,

				metaBadges.length > 0
					? jsx("div", { className: "rlr-statusMeta", children: metaBadges.map((b, i) =>
						jsx("span", { className: "rlr-metaPill" + (b.tone === "warn" ? " rlr-metaPillWarn" : ""), children: b.label }, i)) })
					: null,

				jsx("div", { className: "rlr-status", style: { margin: "0" }, children: summaryText }),

				jsx("div", { className: "rlr-chips", children: stats.map((c, i) =>
					jsxs("div", { className: "rlr-stat" + (c.tone ? " rlr-stat-" + c.tone : ""), children: [
						jsx("span", { className: "rlr-statLabel", children: c.label }),
						jsx("strong", { className: "rlr-statVal", children: c.value }),
					] }, i),
				) }),

				jsxs("div", { className: "rlr-legend", children: [
					jsx("span", { className: "rlr-legendTitle", children: "颜色说明（规则文字为当前真实策略）" }),
					...legend.map((l) => jsxs("span", { className: "rlr-legendItem", children: [
						jsx("span", { className: "rlr-legendDot", style: { "--rlr-tone": l.tone === "dedicated" ? "#8b5cf6" : l.tone === "blacklist" ? "#f59e0b" : l.tone === "whitelist" ? "#10b981" : l.tone === "off" ? "#9ca3af" : "#60a5fa" } }),
						l.label,
					] }, l.tone)),
				] }),

				keys.length > 0
					? jsx("div", { className: "rlr-modelsHead", children: "下方每行 = 一个已配置或已调用的模型（悬停查看真实键；「未调用」表示尚无请求）" })
					: null,

				keys.length === 0
					? jsx("div", { className: "rlr-emptyState", children: "尚无模型调用记录，收到请求后会在这里显示规则与限流用量。" })
					: jsx("div", { className: "rlr-models", children: keys.map((key) => {
						const m = snapModels[key];
						const rule = ruleForModel(cfg, snap, key);
						const toneClass = "rlr-rule-" + rule.tone;
						const visibleLabel = modelLabelOf(key, modelLabels) || displayModelKey(key);
						const hasVisibleLabel = visibleLabel !== key;
						const nameNode = jsx("span", { className: "rlr-mNameCol", title: key, children: [
							jsx("span", { className: hasVisibleLabel ? "rlr-mLabel" : "rlr-mName", children: hasVisibleLabel ? visibleLabel : key }),
							hasVisibleLabel ? jsx("span", { className: "rlr-mKey", "data-key": key, children: displayModelKey(key) }) : null,
						] });
						const badge = jsxs("span", { className: "rlr-ruleTag " + toneClass, title: rule.detail, children: [
							jsx("span", { className: "rlr-ruleDot" }),
							rule.label,
						] });
						if (!m) {
							const own = cfg?.models?.[key];
							const ownBits = own ? [
								"并发 " + (own.maxConcurrent === 0 ? "不限制" : (own.maxConcurrent ?? "继承")),
								"RPM " + (own.maxRpm === 0 ? "不限制" : (own.maxRpm ?? "继承")),
								own.strategy ? "策略 " + strategyLabel(own.strategy) : null,
							].filter(Boolean).join(" · ") : null;
							return jsxs("div", { key, className: "rlr-mRow rlr-mIdle " + toneClass, title: "已配置专属规则，等待首次调用；真实键：" + key, children: [
								jsxs("div", { className: "rlr-mInfo", children: [
									jsxs("div", { className: "rlr-mTop", children: [
										nameNode,
										badge,
										jsx("span", { className: "rlr-mMeta", children: ownBits ? "专属参数：" + ownBits : "等待首次调用" }),
									] }),
								] }),
								jsx("span", { className: "rlr-mMeta", children: "未调用" }),
							] });
						}
						const isBucket = m.strategy !== "sliding-window";
						const numerator = isBucket ? (m.tokens ?? 0) : (m.countInWindow ?? 0);
						const denominator = isBucket ? (m.burstSize ?? 0) : (m.maxRpm ?? 0);
						const concurrencyUnlimited = (m.maxConcurrent ?? 0) <= 0 || m.concurrencyUnlimited === true;
						const rateUnlimited = isBucket
							? ((m.burstSize ?? 0) <= 0 || (m.refillRate ?? 0) <= 0 || m.rateUnlimited === true)
							: ((m.maxRpm ?? 0) <= 0 || m.rateUnlimited === true);
						const pct = !rateUnlimited && denominator > 0 ? Math.min(100, Math.round((numerator / denominator) * 100)) : 0;
						// A nearly empty bucket / a nearly full window both mean "close to throttling".
						const nearLimit = !rateUnlimited && (isBucket ? pct <= 20 : pct >= 80);
						return jsxs("div", { key, className: "rlr-mRow " + toneClass, children: [
							jsxs("div", { className: "rlr-mInfo", children: [
								jsxs("div", { className: "rlr-mTop", children: [nameNode, badge] }),
								jsxs("div", { className: "rlr-mSub", children: [
									jsx("span", { className: "rlr-mKind", children: strategyLabel(m.strategy) }),
									jsx("span", { className: "rlr-mMeta", children: concurrencyUnlimited ? "并发 不限制" : "并发 " + (m.concurrent ?? 0) + "/" + (m.maxConcurrent ?? 0) }),
									(() => {
										const lastConv = events.find((e) => e.model === key && e.conversation)?.conversation;
										return lastConv ? jsx("span", { className: "rlr-logConv", title: "最近对话：" + lastConv, children: "对话 · " + lastConv }) : null;
									})(),
									(m.queued ?? 0) > 0 ? jsx("span", { className: "rlr-chipWarn", children: "排队 " + m.queued }) : null,
								] }),
							] }),
							jsxs("div", { className: "rlr-mGauge", children: [
								jsx("span", { className: "rlr-mMeta", children: rateUnlimited ? "速率不限制" : (isBucket ? numerator + "/" + denominator : numerator + "/" + denominator + " 次/分") }),
								jsx("span", { className: "rlr-bar", children:
									jsx("span", { className: "rlr-barFill" + (nearLimit ? " rlr-barFillWarn" : ""), style: { width: pct + "%" } }),
								}),
							] }),
						] });
					}) }),

				events.length > 0
					? jsx("div", { className: "rlr-log", children: events.map((e, i) => {
						const good = e.event === "granted" || e.event === "completed";
						const bad = e.event === "rejected";
						const rule = typeof e.rule === "string" ? e.rule : "";
						const rowTone = bad || e.event === "timeout" || e.event === "aborted"
							? "Reject"
							: rule === "dedicated" ? "Dedicated"
							: rule === "general" ? "General"
							: rule === "unlimited" || rule === "dedicated-paused" || rule.startsWith("general-") ? "Off"
							: "";
						const d = new Date(e.ts ?? Date.now());
						const hh = String(d.getHours()).padStart(2, "0");
						const mm = String(d.getMinutes()).padStart(2, "0");
						const ss = String(d.getSeconds()).padStart(2, "0");
						return jsxs("div", {
							className: "rlr-logRow" + (rowTone ? " rlr-logRow" + rowTone : "") + (highlight && i === 0 ? " rlr-logRowNew" : ""),
							"data-rule": rule || undefined,
							children: [
								jsx("span", { children: hh + ":" + mm + ":" + ss }),
								jsx("span", {
									className: "rlr-logEv " + (good ? "rlr-logEvOk" : bad ? "rlr-logEvErr" : "rlr-logEvWarn"),
									"data-event": e.event || undefined,
									title: "事件：" + eventLabel(e.event),
									children: eventLabel(e.event),
								}),
								jsx("span", { className: "rlr-mName", title: e.model, children: modelLabelOf(e.model, modelLabels) || displayModelKey(e.model) }),
								jsx("code", {
									className: "rlr-logModelKey", "data-key": e.model,
									title: "真实键：" + e.model + "（复制、设为专属均使用真实键）",
									children: displayModelKey(e.model),
								}),
								e.conversation ? jsx("span", {
									className: "rlr-logConv",
									title: "来自对话：" + e.conversation,
									children: "对话 · " + e.conversation,
								}) : null,
								e.rule ? jsx("span", { className: "rlr-mMeta rlr-logRule", title: "命中规则：" + ruleLabel(e.rule), children: ruleLabel(e.rule) }) : null,
								(e.waitMs ?? 0) > 0
									? jsx("span", { className: "rlr-logMs", children: "等待 " + fmtMs(e.waitMs) })
									: null,
								jsxs("span", { className: "rlr-logBtns", children: [
									jsx("button", { className: "rlr-logBtn", type: "button", title: "复制 provider/model", onClick: () => copyModelKey(e.model), children: "复制" }),
									actor && writable !== false && e.model
										? jsx("button", {
											className: "rlr-logBtn", type: "button",
											title: "为该 provider/model 快速添加专属规则",
											onClick: () => addDedicated(e.model),
											children: "设为专属",
										}) : null,
								] }),
							],
						});
					}) })
					: null,
				logNotice ? jsx("div", { className: "rlr-statusNotice", role: "status", children: logNotice }) : null,
			] });
		}

/* ── numeric draft fields ────────────────────────────────────────── */
		/**
		 * Validate the raw text of a numeric field. The text stays verbatim in
		 * the input while editing (so "0.", "0.5" or a cleared field are never
		 * rewritten mid-keystroke); it is only interpreted on commit.
		 */
		function parseDraft(text, opts) {
			const raw = String(text).trim();
			if (raw === "") {
				if (opts.allowEmpty) return { kind: "empty" };
				return { kind: "invalid", message: "不能为空，请输入" + (opts.min !== undefined ? "不小于 " + opts.min + " 的" : "") + (opts.integer ? "整数" : "数字") };
			}
			if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(raw)) {
				return { kind: "invalid", message: "请输入" + (opts.integer ? "整数" : "数字") };
			}
			const num = Number(raw);
			if (!Number.isFinite(num) || (opts.integer && !Number.isInteger(num))) {
				return { kind: "invalid", message: "请输入" + (opts.integer ? "整数" : "数字") };
			}
			if (opts.min !== undefined && num < opts.min) {
				return { kind: "invalid", message: "不能小于 " + opts.min };
			}
			if (opts.max !== undefined && num > opts.max) {
				return { kind: "invalid", message: "不能大于 " + opts.max };
			}
			return { kind: "value", value: num };
		}

		/**
		 * A numeric field with a local draft.
		 *
		 * The settings page hands us a Host snapshot, and a write only lands in
		 * that snapshot after the async Host round-trip. Binding the input
		 * straight to the snapshot therefore rewrites the DOM value on every
		 * re-render, discarding keystrokes. Here the typed text lives in local
		 * state: the snapshot never overwrites it while editing, nothing is
		 * sent per keystroke, and one validated write is queued on blur / Enter.
		 * The draft stays visible until the accepted snapshot echoes it back.
		 *
		 * `onCommit(value)` receives the parsed number, `undefined` for a
		 * cleared optional field, and returns a promise of whether the Host
		 * accepted the write (`false` keeps the draft and shows an error).
		 */
		function NumInput(props) {
			const {
				value, fallback, allowEmpty = false, integer = false, min, max,
				disabled, onCommit, className, style, title, placeholder, label,
			} = props;
			const hasValue = value !== undefined && value !== null;
			const shownNum = hasValue ? value : fallback;
			const externalText = shownNum === undefined || shownNum === null ? "" : String(shownNum);
			const opts = { allowEmpty, integer, min, max };

			const [draft, setDraft] = react.useState(externalText);
			const [editing, setEditing] = react.useState(false);
			const [error, setError] = react.useState(null);
			const draftRef = react.useRef(externalText);
			const pendingRef = react.useRef(null);
			const seqRef = react.useRef(0);
			const aliveRef = react.useRef(true);
			const commitRef = react.useRef(null);

			react.useEffect(() => {
				aliveRef.current = true;
				return () => { aliveRef.current = false; };
			}, []);

			// Close the edit once the accepted snapshot carries the draft's value.
			// Any other snapshot refresh (another field, polling, a co-editor)
			// leaves the user's text untouched.
			react.useEffect(() => {
				if (!editing) return;
				const parsed = parseDraft(draftRef.current, opts);
				const matched = parsed.kind === "value"
					? hasValue && shownNum === parsed.value
					: parsed.kind === "empty" && !hasValue;
				if (matched) {
					pendingRef.current = null;
					setEditing(false);
					setError(null);
				}
			}, [externalText]);

			function commit() {
				if (disabled) return true;
				const parsed = parseDraft(draftRef.current, opts);
				if (parsed.kind === "invalid") {
					setError(parsed.message);
					setEditing(true);
					return false;
				}
				const unchanged = parsed.kind === "empty" ? !hasValue : (hasValue && shownNum === parsed.value);
				if (unchanged) {
					pendingRef.current = null;
					setEditing(false);
					setError(null);
					return true;
				}
				if (pendingRef.current === draftRef.current) return true;
				const seq = ++seqRef.current;
				pendingRef.current = draftRef.current;
				const fail = () => {
					if (!aliveRef.current || seqRef.current !== seq) return;
					pendingRef.current = null;
					setError("保存失败，请重试");
				};
				try {
					Promise.resolve(onCommit(parsed.kind === "empty" ? undefined : parsed.value))
						.then((ok) => {
							if (ok === false) { fail(); return; }
							if (aliveRef.current && seqRef.current === seq) setError(null);
						}, fail);
				} catch {
					fail();
				}
				return true;
			}
			commitRef.current = commit;

			function beginEdit() {
				if (!editing) {
					draftRef.current = externalText;
					setDraft(externalText);
				}
				setEditing(true);
			}
			function change(e) {
				const next = e && e.target ? e.target.value : "";
				draftRef.current = next;
				pendingRef.current = null;
				setDraft(next);
				setEditing(true);
				if (error !== null) setError(null);
			}
			function cancel() {
				seqRef.current += 1;
				pendingRef.current = null;
				draftRef.current = externalText;
				setDraft(externalText);
				setEditing(false);
				setError(null);
			}
			function blur() {
				commitRef.current();
			}
			function keyDown(e) {
				if (e.key === "Enter") {
					if (typeof e.preventDefault === "function") e.preventDefault();
					const ok = commitRef.current();
					if (ok !== false && e.currentTarget && typeof e.currentTarget.blur === "function") e.currentTarget.blur();
				} else if (e.key === "Escape") {
					cancel();
					if (e.currentTarget && typeof e.currentTarget.blur === "function") e.currentTarget.blur();
				}
			}

			const shown = editing ? draft : externalText;
			const inputClass = "rlr-input" + (error ? " rlr-inputErr" : "") + (className ? " " + className : "");
			return jsxs("span", { className: "rlr-num", children: [
				jsx("input", {
					type: "text",
					inputMode: integer ? "numeric" : "decimal",
					autoComplete: "off",
					spellCheck: false,
					"aria-label": label || title || placeholder,
					"aria-invalid": error ? true : undefined,
					className: inputClass,
					style,
					disabled: disabled === true,
					title,
					placeholder,
					value: shown,
					onFocus: beginEdit,
					onChange: change,
					onBlur: blur,
					onKeyDown: keyDown,
				}),
				error ? jsx("span", { className: "rlr-err", role: "alert", children: error }) : null,
			] });
		}

				/* ── React components: settings body, page shell, sidebar icon ───── */
		function RateLimiterSettings(props) {
			const { t, cfg, snap, writable, actor, statusCall, catalogState, refreshCatalog } = props;
			const [picker, setPicker] = react.useState(null);
			const [search, setSearch] = react.useState("");
			const [selected, setSelected] = react.useState([]);
			const [manualKey, setManualKey] = react.useState("");
			const [notice, setNotice] = react.useState(null);
			const [tab, setTab] = react.useState("live");

			function push(ops) {
				if (!actor || typeof actor.mutate !== "function") return Promise.resolve(false);
				try {
					return Promise.resolve(actor.mutate(ops)).then((ok) => ok !== false, () => false);
				} catch { return Promise.resolve(false); }
			}
			const setPath = (path, value) => push([{ op: "set", path, value }]);
			const unsetPath = (path) => push([{ op: "unset", path }]);

			const modelKeys = Object.keys(cfg.models ?? {});
			const listMode = cfg.listMode === "blacklist" || cfg.listMode === "whitelist" ? cfg.listMode : "off";
			const listModels = Array.isArray(cfg.listModels) ? cfg.listModels.filter((k) => typeof k === "string" && k.length > 0) : [];
			const legacyOnlyListed = cfg.onlyListed === true && listMode === "off";
			const existingSet = new Set(modelKeys);

			function addModel() {
				let key = null;
				try {
					if (typeof globalThis !== "undefined" && typeof globalThis.prompt === "function") {
						key = globalThis.prompt("添加模型限速 (格式: provider/model)\n例如: deepseek/deepseek-chat");
					}
				} catch { key = null; }
				if (!key) return;
				const k = String(key).trim();
				if (!k) return;
				setPath(["models", k], {});
			}
			function removeModel(key) { unsetPath(["models", key]); }
			function setModelField(key, field, value) {
				const path = ["models", key, field];
				if (value === undefined) return unsetPath(path);
				return setPath(path, value);
			}
			function setDefault(field, value) { return setPath(["defaults", field], value); }
			function setTop(field, value) { return setPath([field], value); }

			function setListMode(mode) {
				const ops = [{ op: "set", path: ["listMode"], value: mode }];
				if (cfg.onlyListed === true) ops.push({ op: "unset", path: ["onlyListed"] });
				push(ops);
			}
			function removeListModel(key) {
				setPath(["listModels"], listModels.filter((k) => k !== key));
			}
			function clearListModels() {
				setPath(["listModels"], []);
			}
			function closeLegacy() { unsetPath(["onlyListed"]); }

			function openPicker(kind) {
				setPicker(kind);
				setSearch("");
				setSelected([]);
				setManualKey("");
				setNotice(null);
				const st = catalogState && catalogState.status;
				if (st === "error" || st === "idle" || !catalogState) {
					try {
						const p = typeof refreshCatalog === "function" ? refreshCatalog() : undefined;
						if (p && typeof p.catch === "function") p.catch(() => {});
					} catch {}
				}
			}
			function closePicker() {
				setPicker(null);
				setSelected([]);
				setSearch("");
				setManualKey("");
				setNotice(null);
			}
			function toggleKey(key) {
				setSelected((prev) => prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]);
			}
			function addManualToSelection() {
				const k = manualKey.trim();
				if (!k) return;
				if (!selected.includes(k)) setSelected([...selected, k]);
				setManualKey("");
			}
			async function confirmPicker() {
				if (picker === "add") {
					const chosen = selected.filter((k) => !modelKeys.includes(k));
					if (chosen.length === 0) { closePicker(); return; }
					const ok = await push(chosen.map((k) => ({ op: "set", path: ["models", k], value: {} })));
					if (ok === false) setNotice("保存失败，请重试"); else closePicker();
				} else if (picker === "list") {
					const chosen = selected.filter((k) => !listModels.includes(k));
					if (chosen.length === 0) { closePicker(); return; }
					const next = Array.from(new Set([...listModels, ...chosen]));
					const ops = [{ op: "set", path: ["listModels"], value: next }];
					if (cfg.onlyListed === true) ops.push({ op: "unset", path: ["onlyListed"] });
					const ok = await push(ops);
					if (ok === false) setNotice("保存失败，请重试"); else closePicker();
				}
			}

			// Catalog projection: groups/models from the live `modelDirectories` service.
			const catalogValue = catalogState && catalogState.value ? catalogState.value : catalogState;
			const groups = catalogValue && Array.isArray(catalogValue.groups) ? catalogValue.groups : [];
			const catalogStatus = catalogState && catalogState.status;
			const catalogError = catalogState && catalogState.error;
			const modelLabels = buildModelLabels(catalogState);
			const q = search.trim().toLowerCase();
			const visibleGroups = [];
			const selectableKeys = [];
			for (const g of groups) {
				const gid = g && g.id != null ? String(g.id) : "";
				const gname = g && g.name != null ? String(g.name) : gid;
				const models = g && Array.isArray(g.models) ? g.models : [];
				const rows = [];
				for (const m of models) {
					const mid = m && m.id != null ? String(m.id) : "";
					if (!gid || !mid) continue;
					const key = gid + "/" + mid;
					const label = withModelPrice(m.name, m);
					const text = [key, gname, label, String(m.name ?? ""), String(m.description ?? "")].join(" ").toLowerCase();
					if (q && !text.includes(q)) continue;
					let stateLabel = null;
					if (picker === "add") {
						if (existingSet.has(key)) stateLabel = "已添加";
					} else if (existingSet.has(key)) {
						stateLabel = "已单独配置，不受名单影响";
					} else if (listModels.includes(key)) {
						stateLabel = "已在名单中";
					}
					rows.push({ key, id: mid, name: String(m.name ?? ""), label, stateLabel, variant: billingVariantLabel(key) });
					if (!stateLabel) selectableKeys.push(key);
				}
				if (rows.length > 0) visibleGroups.push({ id: gid, name: gname, rows });
			}
			const canBulk = writable && selectableKeys.length > 0;
			function selectVisible() {
				setSelected((prev) => Array.from(new Set([...prev, ...selectableKeys])));
			}

			const pickerView = picker === null ? null : jsxs("div", {
				className: "rlr-pickerOverlay", role: "presentation",
				onClick: (e) => { if (e && e.target === e.currentTarget) closePicker(); },
				children: jsxs("div", { className: "rlr-picker", role: "dialog", "aria-modal": "true", children: [
				jsxs("div", { className: "rlr-pickerHead", children: [
					jsx("span", { className: "rlr-sectHead", style: { margin: 0 }, children: picker === "add" ? "从列表选择模型（可多选）" : "从列表批量选择名单模型" }),
					jsx("button", { className: "rlr-btnSec", type: "button", onClick: closePicker, children: "关闭" }),
				] }),
				jsx("input", {
					className: "rlr-input rlr-pickerSearch", type: "search", autoComplete: "off",
					placeholder: "搜索 provider / 模型 ID / 名称…", value: search,
					onChange: (e) => setSearch(e && e.target ? e.target.value : ""),
				}),
				jsxs("div", { className: "rlr-pickerBody", children: [
					catalogStatus === "loading" && groups.length === 0
						? jsx("div", { className: "rlr-status", children: "正在加载模型列表…" }) : null,
					catalogStatus === "error"
						? jsxs("div", { className: "rlr-status", children: [
							"模型目录加载失败" + (catalogError ? "：" + String(catalogError) : ""),
							" ",
							jsx("button", { className: "rlr-btnSec", type: "button", onClick: () => { try { const p = typeof refreshCatalog === "function" ? refreshCatalog() : undefined; if (p && typeof p.catch === "function") p.catch(() => {}); } catch {} }, children: "重试" }),
						] }) : null,
					(!catalogState || (catalogStatus === "ready" && groups.length === 0))
						? jsx("div", { className: "rlr-status", children: "当前没有可用的模型目录，可在下方手动输入模型键。" }) : null,
					q && groups.length > 0 && visibleGroups.length === 0
						? jsx("div", { className: "rlr-status", children: "没有匹配的模型。" }) : null,
					visibleGroups.length > 0 ? jsx("div", { className: "rlr-pickerGroups", children: visibleGroups.map((g) =>
						jsxs("div", { className: "rlr-pickGroup", children: [
							jsx("div", { className: "rlr-pickGroupHead", children: g.name === g.id ? g.id : g.name + "（" + g.id + "）" }),
							g.rows.map((r) => jsxs("label", { className: "rlr-pickRow" + (r.stateLabel ? " rlr-pickRowOff" : ""), children: [
								jsx("input", {
									type: "checkbox", disabled: !!r.stateLabel || !writable,
									checked: !r.stateLabel && selected.includes(r.key),
									onChange: () => toggleKey(r.key),
								}),
								jsxs("span", { className: "rlr-pickMain", children: [
									jsx("span", { className: r.label ? "rlr-pickVisible" : "rlr-pickKey", "data-key": r.key, children: r.label || displayModelKey(r.key) }),
									r.label ? jsx("span", { className: "rlr-pickKey", "data-key": r.key, children: displayModelKey(r.key) }) : null,
								] }),
								!r.label && r.variant ? jsx("span", { className: "rlr-variantTag", title: "未能从模型目录读取可见名称；请以模型选择器里显示的倍率名称（如 Hy4.1 flash · x0.03）为准", children: r.variant }) : null,
								!r.label && r.name && r.name !== r.id ? jsx("span", { className: "rlr-pickName", children: r.name }) : null,
								r.stateLabel ? jsx("span", { className: "rlr-mKind", children: r.stateLabel }) : null,
							] }, r.key)),
						] }, g.id)) }) : null,
				] }),
				jsxs("div", { className: "rlr-row", children: [
					jsx("input", {
						className: "rlr-input rlr-manual", type: "text", autoComplete: "off", spellCheck: false,
						placeholder: "手动输入 provider/model", value: manualKey, disabled: !writable,
						onChange: (e) => setManualKey(e && e.target ? e.target.value : ""),
						onKeyDown: (e) => {
							if (e && e.key === "Enter") {
								if (typeof e.preventDefault === "function") e.preventDefault();
								addManualToSelection();
							}
						},
					}),
					jsx("button", { className: "rlr-btnSec", type: "button", disabled: !writable, onClick: addManualToSelection, children: "加入已选" }),
					jsx("span", { className: "rlr-status", style: { margin: 0 }, children: "已选 " + selected.length + " 个" }),
				] }),
				selected.length > 0 ? jsx("div", { className: "rlr-chipsWrap", children: selected.map((k) => {
					const label = modelLabelOf(k, modelLabels);
					return jsxs("span", { className: "rlr-tag", title: k, children: [
						jsx("span", { className: "rlr-tagText", children: label || k }),
						label ? jsx("span", { className: "rlr-tagKey", children: k }) : null,
						jsx("button", { className: "rlr-tagX", type: "button", title: "取消选择", onClick: () => setSelected((prev) => prev.filter((x) => x !== k)), children: "×" }),
					] }, k);
				}) }) : null,
				notice ? jsx("div", { className: "rlr-err", role: "alert", children: notice }) : null,
				jsxs("div", { className: "rlr-row", children: [
					jsx("button", { className: "rlr-btnSec", type: "button", disabled: !canBulk, onClick: selectVisible, children: "全选当前可选项（" + selectableKeys.length + "）" }),
					jsx("button", { className: "rlr-btnSec", type: "button", disabled: selected.length === 0, onClick: () => setSelected([]), children: "清空选择" }),
					jsx("button", { className: "rlr-btn", type: "button", disabled: !writable || selected.length === 0, onClick: confirmPicker, children: picker === "add" ? "添加所选模型（" + selected.length + "）" : "加入名单（" + selected.length + "）" }),
					jsx("button", { className: "rlr-btnSec", type: "button", onClick: closePicker, children: "取消" }),
				] }),
			] }) });

			const listStatusText = listMode === "off"
				? (legacyOnlyListed ? "" : (effectiveStrategy(cfg) === "unlimited-with-dedicated"
					? "只限专属：未单独配置的模型不执行通用限速，仅下方专属规则生效。"
					: effectiveStrategy(cfg) === "unlimited"
						? "当前「全不限制」：所有模型请求直接放行，专属规则也不生效。"
						: "未启用黑名单/白名单：所有未单独配置的模型均按默认配置限速。"))
				: listMode === "blacklist"
					? (listModels.length === 0 ? "黑名单为空：没有未单独配置的模型执行通用规则（均不限速）。" : "已选 " + listModels.length + " 个模型：仅这些未单独配置的模型执行通用规则，其余不限速。")
					: (listModels.length === 0 ? "白名单为空：未单独配置的模型均照常执行通用规则。" : "已选 " + listModels.length + " 个模型：这些未单独配置的模型不执行通用规则，其余照常限速。");

			return jsxs("div", { className: "rlr-page", children: [
				/* ── unavailable / read-only notices ── */
				snap?.status === "unavailable"
					? jsx("div", { className: "rlr-status", children: t("unavailable") })
					: null,
				snap !== undefined && !writable
					? jsx("div", { className: "rlr-status", children: t("readOnly") })
					: null,

				jsx("div", { className: "rlr-tabs", role: "tablist", children: [
					jsx("button", { type: "button", role: "tab", "aria-selected": tab === "live", className: "rlr-tab" + (tab === "live" ? " rlr-tabActive" : ""), onClick: () => setTab("live"), children: "实时展示" }),
					jsx("button", { type: "button", role: "tab", "aria-selected": tab === "limits", className: "rlr-tab" + (tab === "limits" ? " rlr-tabActive" : ""), onClick: () => setTab("limits"), children: "限速设置" }),
					jsx("button", { type: "button", role: "tab", "aria-selected": tab === "retryGuard", className: "rlr-tab" + (tab === "retryGuard" ? " rlr-tabActive" : ""), onClick: () => setTab("retryGuard"), children: "dsh-llm-retry-guard设置" }),
					jsx("button", { type: "button", role: "tab", "aria-selected": tab === "autoRetry", className: "rlr-tab" + (tab === "autoRetry" ? " rlr-tabActive" : ""), onClick: () => setTab("autoRetry"), children: "auto-retry设置" }),
				] }),
				jsx("div", { style: { display: tab === "live" ? undefined : "none" }, children: jsx(RateLimiterStatus, { statusCall, cfg, modelLabels, actor, writable }) }),
				jsxs("div", { className: "rlr-tabPane", style: { display: tab === "limits" ? undefined : "none" }, children: [
				/* ── 启用开关 / 左侧栏入口开关 ── */
				jsx("div", { className: "rlr-section rlr-card rlr-controlsCard", children: jsxs("div", { className: "rlr-toggleRow", children: [
					jsxs("label", { className: "rlr-toggle", children: [
						jsx("input", { className: "rlr-switch", type: "checkbox", checked: cfg.enabled ?? true, disabled: !writable, onChange: (e) => setTop("enabled", e.target.checked), "aria-label": "启用限速" }),
						jsxs("span", { className: "rlr-toggleText", children: [
							jsx("span", { className: "rlr-toggleTitle", children: "启用限速" }),
							jsx("span", { className: "rlr-toggleDesc", children: "总开关：关闭后所有模型请求直接放行" }),
						] }),
					] }),
					jsxs("label", { className: "rlr-toggle", title: "关闭后左侧「扩展」栏不再显示本插件入口；仍可在「插件」页打开本插件进行配置", children: [
						jsx("input", { className: "rlr-switch", type: "checkbox", checked: cfg.sidebarPanel !== false, disabled: !writable, onChange: (e) => setTop("sidebarPanel", e.target.checked), "aria-label": "在左侧扩展栏显示入口" }),
						jsxs("span", { className: "rlr-toggleText", children: [
							jsx("span", { className: "rlr-toggleTitle", children: "在左侧「扩展」栏显示「限速通用设置」入口" }),
							jsx("span", { className: "rlr-toggleDesc", children: "关闭后隐藏左侧入口，仍可在「插件」页打开本插件进行配置" }),
						] }),
					] }),
				] }) }),

				/* ── 通用规则：未单独配置模型的黑白名单 ── */
/* ── 通用规则：未单独配置模型的黑白名单 ── */
				jsxs("div", { className: "rlr-section rlr-card", children: [
					jsx("div", { className: "rlr-sectHead", children: "未单独配置模型的通用规则（黑名单 / 白名单）" }),
					jsx("div", { className: "rlr-help", children: "专属配置优先：已在下方添加专属配置的模型始终按专属规则执行，不受此处名单影响。黑名单：只对选中的模型执行通用规则，其余不限速；白名单：只对选中的模型豁免通用规则，其余照常限速。" }),
					legacyOnlyListed ? jsxs("div", { className: "rlr-banner", children: [
						jsx("span", { children: "旧版“仅限制已配置专属规则的模型”仍在生效，未单独配置的模型当前全部不限速。" }),
						jsx("button", { className: "rlr-btnSec", type: "button", disabled: !writable, onClick: closeLegacy, children: "关闭旧版限制" }),
					] }) : null,
					jsxs("div", { className: "rlr-row", children: [
						jsx("span", { className: "rlr-label", children: "名单模式" }),
						jsxs("select", {
							className: "rlr-select", value: listMode, disabled: !writable,
							title: "黑名单：只对选中的模型执行通用规则；白名单：只对选中的模型不执行通用规则",
							onChange: (e) => setListMode(e && e.target ? e.target.value : "off"),
							children: [
								jsx("option", { value: "off", children: "关闭（未单独配置的模型都执行通用规则）" }),
								jsx("option", { value: "blacklist", children: "黑名单（只对选中的模型执行通用规则）" }),
								jsx("option", { value: "whitelist", children: "白名单（只对选中的模型不执行通用规则）" }),
							],
						}),
					] }),
					listStatusText ? jsx("div", { className: "rlr-status", style: { margin: "0" }, children: listStatusText }) : null,
					listMode !== "off" ? jsxs("div", { className: "rlr-row", children: [
						jsx("button", { className: "rlr-btn", type: "button", disabled: !writable, title: "从模型目录批量勾选名单模型", onClick: () => openPicker("list"), children: "从列表批量选择" }),
						listModels.length > 0 ? jsx("button", { className: "rlr-btnSec", type: "button", disabled: !writable, onClick: clearListModels, children: "清空名单" }) : null,
					] }) : null,
					listModels.length > 0 ? jsx("div", { className: "rlr-chipsWrap", children: listModels.map((k) => {
						const label = modelLabelOf(k, modelLabels);
						return jsxs("span", { className: "rlr-tag", title: k, children: [
							jsx("span", { className: "rlr-tagText", children: label || k }),
							label ? jsx("span", { className: "rlr-tagKey", children: k }) : null,
							jsx("button", { className: "rlr-tagX", type: "button", disabled: !writable, title: "从名单移除", onClick: () => removeListModel(k), children: "×" }),
						] }, k);
					}) }) : null,
				] }),

				/* ── 默认配置 ── */
				jsxs("div", { className: "rlr-section rlr-card", children: [
					jsx("div", { className: "rlr-sectHead", children: "默认配置" }),
				jsx("div", { className: "rlr-help", children: "并发（最大并发数）：同一模型同时正在处理的请求数上限，超出后排队等待。RPM（每分钟最大请求数）：每分钟允许发起的请求数上限。突发容量：空闲时允许瞬间连续发出的请求数（令牌桶）。补充速率：每秒恢复的令牌数，决定持续请求的平均放行速度（令牌桶）。数值填 0 表示该项不限制；「不限制」策略下所有限速数值均不生效。" }),
				jsxs("div", { className: "rlr-row", children: [
					jsx("span", { className: "rlr-label", children: "策略" }),
					jsxs("select", { className: "rlr-select", value: effectiveStrategy(cfg), disabled: !writable, onChange: (e) => {
						const v = e.target.value;
						const ops = [{ op: "set", path: ["strategy"], value: v }];
						if (v === "unlimited") ops.push({ op: "set", path: ["strictUnlimited"], value: true });
						else if (cfg.strictUnlimited === true) ops.push({ op: "unset", path: ["strictUnlimited"] });
						push(ops);
					}, children: [
						jsx("option", { value: "unlimited-with-dedicated", children: "只限专属" }),
						jsx("option", { value: "unlimited", children: "全不限制" }),
						jsx("option", { value: "token-bucket", children: "令牌桶 (Token Bucket)" }),
						jsx("option", { value: "sliding-window", children: "滑动窗口 (Sliding Window)" }),
					] }),
				] }),
				jsx("div", { className: "rlr-strategyHelp", children: "全不限制：所有模型请求直接放行，通用限速与专属配置均不生效。只限专属：未单独配置的模型一律不检查并发与频率，通用黑/白名单也不执行；仅下方「模型专属配置」中启用的规则生效。令牌桶：桶内最多攒「突发容量」个令牌，每秒按「补充速率」补充；每个请求消耗 1 个令牌，适合允许短时突发的场景。滑动窗口：统计最近 60 秒内的请求数，超过「每分钟最大请求数」时受限，适合严格控制 RPM。" }),
				effectiveStrategy(cfg) === "unlimited"
					? jsx("div", { className: "rlr-banner", children: "当前策略为「全不限制」，所有限速数值与模型专属配置均不生效；切换到「只限专属」可让专属规则单独生效。" })
					: effectiveStrategy(cfg) === "unlimited-with-dedicated"
						? jsx("div", { className: "rlr-banner", children: "当前策略为「只限专属」：下方数值用于专属模型继承默认策略时的兜底；未单独配置的模型全部直接放行，已配置的专属规则正常生效。" })
					: null,
					jsxs("div", { className: "rlr-row", children: [
						jsx("span", { className: "rlr-label", children: "最大并发数" }),
						jsx(NumInput, { value: cfg.defaults?.maxConcurrent, fallback: 5, integer: true, min: 0, label: "最大并发数", title: "同一模型同时正在处理的请求数上限，超出后排队等待；0 表示不限制", disabled: !writable, onCommit: (v) => setDefault("maxConcurrent", v) }),
					] }),
					jsxs("div", { className: "rlr-row", children: [
						jsx("span", { className: "rlr-label", children: "每分钟最大请求数" }),
						jsx(NumInput, { value: cfg.defaults?.maxRpm, fallback: 60, integer: true, min: 0, label: "每分钟最大请求数", title: "RPM：每分钟允许发起的请求数上限；0 表示不限制", disabled: !writable, onCommit: (v) => setDefault("maxRpm", v) }),
					] }),
					effectiveStrategy(cfg) !== "sliding-window" && jsxs(react.Fragment, { children: [
						jsxs("div", { className: "rlr-row", children: [
							jsx("span", { className: "rlr-label", children: "突发容量" }),
							jsx(NumInput, { value: cfg.defaults?.burstSize, fallback: 10, integer: true, min: 0, label: "突发容量", title: "空闲时允许瞬间连续发出的请求数（令牌桶）；0 表示不做令牌速率限制", disabled: !writable, onCommit: (v) => setDefault("burstSize", v) }),
						] }),
						jsxs("div", { className: "rlr-row", children: [
							jsx("span", { className: "rlr-label", children: "补充速率 (个/秒)" }),
							jsx(NumInput, { value: cfg.defaults?.refillRate, fallback: 1, min: 0, label: "补充速率 (个/秒)", title: "每秒恢复的令牌数（令牌桶）；0 表示不做令牌速率限制", disabled: !writable, onCommit: (v) => setDefault("refillRate", v) }),
						] }),
					] }),
				] }),

				/* ── 模型专属配置 ── */
				jsxs("div", { className: "rlr-section rlr-card", children: [
					jsxs("div", { className: "rlr-cardHead", children: [
						jsx("div", { className: "rlr-sectHead", children: "模型专属配置" }),
						jsxs("div", { className: "rlr-headBtns", children: [
							jsx("button", { className: "rlr-btn", type: "button", disabled: !writable, title: "从模型目录勾选一个或多个模型", onClick: () => openPicker("add"), children: "+ 从列表选择" }),
							jsx("button", { className: "rlr-btnSec", type: "button", disabled: !writable, title: "手动输入模型键 provider/model", onClick: addModel, children: "+ 手动输入" }),
						] }),
					] }),
				jsx("div", { className: "rlr-help", children: "每个模型可单独指定策略；默认「跟随默认策略」。并发：同一模型同时进行的请求数上限；RPM：每分钟允许的请求数上限；突发/补充速率：令牌桶参数。留空表示继承默认值；「不限制」或「禁用」后该模型完全不限速。" }),
				jsx("div", { className: "rlr-help", children: "免费 / 收费变体：同一基础模型可能有多个独立 ID。插件优先显示模型目录里的用户可见名称（如「Hy4.1 flash · x0.00」与「Hy4.1 flash · x0.03」），并在下方标出模型键；收费 / 免费后缀在界面显示为「收费变体」/「免费变体」，鼠标悬停可查看真实键，复制与设为专属仍使用真实键。每个变体独立配置、独立限流、独立统计；插件不会按后缀猜测归属，请分别添加需要限速的变体。" }),
										modelKeys.length === 0 && jsx("p", { className: "rlr-status", children: "未配置模型专属限速，所有模型使用默认值。" }),
				modelKeys.map((key) => {
					const own = cfg.models?.[key] ?? {};
					const disabled = own.enabled === false;
					const label = modelLabelOf(key, modelLabels);
					const bucketFields = usesBucketFields(cfg, own);
					return jsxs("div", { className: "rlr-modelRow" + (disabled ? " rlr-modelRowOff" : ""), children: [
						jsxs("div", { className: "rlr-modelInfo", children: [
							jsx("span", { className: "rlr-modelName", title: key, children: [
								jsx("span", { className: "rlr-modelLabel", children: label || displayModelKey(key) }),
								label ? jsx("span", { className: "rlr-modelKey", "data-key": key, children: displayModelKey(key) }) : null,
							] }),
							jsxs("div", { className: "rlr-modelMeta", children: [
								jsx("span", { title: "该模型实际执行的限速策略", children: "策略: " + strategyLabel(effectiveModelStrategy(cfg, own)) }),
								jsx("span", { title: "该模型同时进行的请求数上限（0 表示不限制）", children: "并发: " + (readNum(cfg, key, "maxConcurrent") === 0 ? "不限制" : readNum(cfg, key, "maxConcurrent")) }),
								jsx("span", { title: "RPM：每分钟允许的请求数上限（0 表示不限制）", children: "RPM: " + (readNum(cfg, key, "maxRpm") === 0 ? "不限制" : readNum(cfg, key, "maxRpm")) }),
								bucketFields && jsx("span", { title: "突发：空闲时可连续放行的请求数（0 表示不限制）", children: "突发: " + (readNum(cfg, key, "burstSize") === 0 ? "不限制" : readNum(cfg, key, "burstSize")) }),
							] }),
						] }),
						jsxs("div", { className: "rlr-modelControls", children: [
							jsxs("div", { className: "rlr-modelInputs", children: [
								jsxs("select", {
									className: "rlr-select rlr-modelStrategy", value: own.strategy ?? "inherit", disabled: !writable,
									title: "该模型的专属策略；跟随默认策略时继承上方的全局策略",
									onChange: (e) => setModelField(key, "strategy", e.target.value === "inherit" ? undefined : e.target.value),
									children: [
										jsx("option", { value: "inherit", children: "跟随默认策略" }),
										jsx("option", { value: "token-bucket", children: "令牌桶" }),
										jsx("option", { value: "sliding-window", children: "滑动窗口" }),
										jsx("option", { value: "unlimited", children: "不限制" }),
									],
								}),
								jsx(NumInput, { className: "rlr-modelNum", value: cfg.models?.[key]?.maxConcurrent, allowEmpty: true, integer: true, min: 0, disabled: !writable, title: "并发：同时进行的请求数上限；0 表示不限制", placeholder: "并发", label: key + " 并发", onCommit: (v) => setModelField(key, "maxConcurrent", v) }),
								jsx(NumInput, { className: "rlr-modelNum", value: cfg.models?.[key]?.maxRpm, allowEmpty: true, integer: true, min: 0, disabled: !writable, title: "RPM：每分钟允许的请求数上限；0 表示不限制", placeholder: "RPM", label: key + " RPM", onCommit: (v) => setModelField(key, "maxRpm", v) }),
								bucketFields && jsx(NumInput, { className: "rlr-modelNum", value: cfg.models?.[key]?.burstSize, allowEmpty: true, integer: true, min: 0, disabled: !writable, title: "突发：空闲后可连续放行的请求数；0 表示不做令牌速率限制", placeholder: "突发", label: key + " 突发", onCommit: (v) => setModelField(key, "burstSize", v) }),
								bucketFields && jsx(NumInput, { className: "rlr-modelNum", value: cfg.models?.[key]?.refillRate, allowEmpty: true, min: 0, disabled: !writable, title: "补充速率：每秒恢复的令牌数；0 表示不做令牌速率限制", placeholder: "速率/秒", label: key + " 补充速率", onCommit: (v) => setModelField(key, "refillRate", v) }),
							] }),
								jsx("button", { className: "rlr-btnSec" + (disabled ? " rlr-btnOff" : ""), type: "button", disabled: !writable, onClick: () => { const v = cfg.models?.[key]?.enabled; setModelField(key, "enabled", v === false ? undefined : false); }, children: disabled ? "已禁用" : "禁用" }),
								jsx("button", { className: "rlr-danger", type: "button", disabled: !writable, onClick: () => removeModel(key), title: "删除", "aria-label": "删除 " + key, children: "✕" }),
							] }),
						] }, key);
					}),
				] }),

				/* ── 被限速时的行为 ── */
/* ── 被限速时的行为 ── */
				jsxs("div", { className: "rlr-section rlr-card", children: [
					jsx("div", { className: "rlr-sectHead", children: "被限速时的行为" }),
					jsxs("div", { className: "rlr-row", children: [
						jsx("label", { style: { display: "flex", alignItems: "center", gap: 4, cursor: "pointer" }, children: [
							jsx("input", { type: "radio", name: "rl-on-throttle", disabled: !writable, checked: cfg.onThrottled !== "reject", onChange: () => setTop("onThrottled", "queue") }),
							"排队等待",
						] }),
						jsx("label", { style: { display: "flex", alignItems: "center", gap: 4, cursor: "pointer" }, children: [
							jsx("input", { type: "radio", name: "rl-on-throttle", disabled: !writable, checked: cfg.onThrottled === "reject", onChange: () => setTop("onThrottled", "reject") }),
							"拒绝请求",
						] }),
					] }),
				cfg.onThrottled !== "reject" && jsxs("div", { className: "rlr-row", children: [
					jsx("span", { className: "rlr-label", children: "最大排队等待 (ms)" }),
					jsx(NumInput, { value: cfg.maxQueueWaitMs, fallback: 60000, min: 1000, label: "最大排队等待 (ms)", disabled: !writable, onCommit: (v) => setTop("maxQueueWaitMs", v) }),
				] }),
				jsxs("div", { className: "rlr-row", children: [
					jsx("span", { className: "rlr-label", children: "事件日志保留条数" }),
					jsx(NumInput, {
						value: cfg.logRetention, fallback: 32, integer: true, min: 0, max: 1000,
						label: "事件日志保留条数", title: "实时状态面板保留的最近请求日志条数；0 表示不记录日志，上限 1000",
						disabled: !writable, onCommit: (v) => setTop("logRetention", v),
					}),
					jsx("span", { className: "rlr-status", style: { margin: 0 }, children: "0 = 不记录日志（默认 32 条，上限 1000 条）" }),
				] }),
			] }),

				] }),
				jsx("div", { style: { display: tab === "retryGuard" ? undefined : "none" }, children: jsx(RetryGuardSettings, { statusCall }) }),
				jsx("div", { style: { display: tab === "autoRetry" ? undefined : "none" }, children: jsx(AutoRetrySettings, { statusCall }) }),
				pickerView,
			] });
		}

		/* ── dsh-llm-retry-guard settings bridge (cross-plugin card) ────── */
		const RETRY_GUARD_ENDPOINT = "retry-guard";
		const RETRY_GUARD_SAVE_ENDPOINT = "retry-guard-save";
		const RETRY_GUARD_FALLBACK = Object.freeze({
			packageName: "@dongasai/dsh-llm-retry-guard",
			id: "llm-retry-guard",
			repoUrl: "https://github.com/dongasai/dsh-llm-retry-guard#readme",
		});

		function retryGuardLines(text) {
			return String(text ?? "").split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
		}

		function retryGuardFormFromView(view) {
			const cfg = view && view.config ? view.config : {};
			const budget = cfg.maxRetriesByCode && typeof cfg.maxRetriesByCode === "object" ? cfg.maxRetriesByCode : {};
			return {
				salvage: cfg.salvage !== false,
				maxRetries: String(cfg.maxRetries ?? 5),
				initialDelayMs: String(cfg.initialDelayMs ?? 3000),
				maxDelayMs: String(cfg.maxDelayMs ?? 60000),
				jitterRatio: String(cfg.jitterRatio ?? 0.2),
				retryCodes: Array.isArray(cfg.retryCodes) ? cfg.retryCodes.join("\n") : "",
				maxRetriesByCode: Object.entries(budget).map(([code, times]) => code + "=" + times).join("\n"),
				extraPatterns: Array.isArray(cfg.extraPatterns) ? cfg.extraPatterns.join("\n") : "",
				mountFile: typeof cfg.mountFile === "string" ? cfg.mountFile : "",
				decisionFile: typeof cfg.decisionFile === "string" ? cfg.decisionFile : "",
			};
		}

		function retryGuardNumber(text, label, opts) {
			const raw = String(text ?? "").trim();
			const integer = !!(opts && opts.integer);
			if (raw === "") throw new Error(label + "不能为空");
			if (integer ? !/^[+-]?\d+$/.test(raw) : !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(raw)) {
				throw new Error(label + (integer ? "必须是整数" : "必须是数字"));
			}
			const value = Number(raw);
			if (!Number.isFinite(value) || (integer && !Number.isSafeInteger(value))) throw new Error(label + "超出可表示范围");
			if (opts && opts.min !== undefined && value < opts.min) throw new Error(label + "不能小于 " + opts.min);
			if (opts && opts.exclusiveMin !== undefined && value <= opts.exclusiveMin) throw new Error(label + "必须大于 " + opts.exclusiveMin);
			if (opts && opts.max !== undefined && value > opts.max) throw new Error(label + "不能大于 " + opts.max);
			return value;
		}

		function retryGuardPayloadFromForm(form) {
			const maxRetries = retryGuardNumber(form.maxRetries, "全局重试次数", { integer: true, min: 0 });
			const initialDelayMs = retryGuardNumber(form.initialDelayMs, "首次退避延迟", { exclusiveMin: 0, max: 3600000 });
			const maxDelayMs = retryGuardNumber(form.maxDelayMs, "最大退避延迟", { exclusiveMin: 0, max: 3600000 });
			if (initialDelayMs > maxDelayMs) throw new Error("首次退避延迟不能大于最大退避延迟");
			const jitterRatio = retryGuardNumber(form.jitterRatio, "退避抖动比例", { min: 0, max: 1 });

			const maxRetriesByCode = {};
			for (const line of retryGuardLines(form.maxRetriesByCode)) {
				const match = /^([^:=]+?)\s*[:=]\s*(.+)$/.exec(line);
				if (!match) throw new Error("按错误码覆盖预算的每一行格式应为 失败码=次数，例如 MALFORMED_RESPONSE=4");
				const code = match[1].trim();
				const timesText = match[2].trim();
				if (!code) throw new Error("按错误码覆盖预算的失败码不能为空");
				if (!/^\d+$/.test(timesText)) throw new Error("按错误码覆盖预算中 " + code + " 的次数必须是非负整数");
				const times = Number(timesText);
				if (!Number.isSafeInteger(times) || times < 0) throw new Error("按错误码覆盖预算中 " + code + " 的次数超出范围");
				if (times > maxRetries) throw new Error("按错误码覆盖预算中 " + code + " = " + times + " 超过全局重试次数 " + maxRetries + "（按码只能更保守）");
				if (Object.prototype.hasOwnProperty.call(maxRetriesByCode, code)) throw new Error("按错误码覆盖预算中失败码 " + code + " 重复");
				maxRetriesByCode[code] = times;
			}

			const extraPatterns = retryGuardLines(form.extraPatterns);
			for (const pattern of extraPatterns) {
				try {
					new RegExp(pattern, "i");
				} catch (error) {
					throw new Error("追加文本匹配中的正则无效：" + pattern + "（" + (error && error.message ? error.message : String(error)) + "）");
				}
			}

			const mountFile = String(form.mountFile ?? "").trim();
			const decisionFile = String(form.decisionFile ?? "").trim();
			return {
				salvage: !!form.salvage,
				maxRetries,
				initialDelayMs,
				maxDelayMs,
				jitterRatio,
				retryCodes: Array.from(new Set(retryGuardLines(form.retryCodes))),
				maxRetriesByCode,
				extraPatterns: Array.from(new Set(extraPatterns)),
				mountFile: mountFile === "" ? false : mountFile,
				decisionFile: decisionFile === "" ? false : decisionFile,
			};
		}

		function retryGuardUnavailableMessage(view) {
			const reason = view && view.reason;
			if (reason === "not-installed") return "未在当前 profile 中检测到 @dongasai/dsh-llm-retry-guard（流中断、坏采样时的兜底重试与工具参数修补）。请在插件市场搜索 @dongasai/dsh-llm-retry-guard 或从 https://github.com/dongasai/dsh-llm-retry-guard 安装并启用；安装后重新读取本页即可在这里修改它的参数。";
			if (reason === "editor-unavailable") return "当前 DSH 没有提供 configEditor 服务，无法修改其他插件的配置。请升级 DSH 后再试。";
			return "当前无法修改 dsh-llm-retry-guard 的配置。";
		}

		function retryGuardSameValue(a, b) {
			if (a === b) return true;
			if (Array.isArray(a) || Array.isArray(b)) {
				if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
				return a.every((item, i) => retryGuardSameValue(item, b[i]));
			}
			if (a && b && typeof a === "object" && typeof b === "object") {
				const ak = Object.keys(a), bk = Object.keys(b);
				if (ak.length !== bk.length) return false;
				return ak.every((k) => Object.prototype.hasOwnProperty.call(b, k) && retryGuardSameValue(a[k], b[k]));
			}
			return false;
		}

		function isRpcDisconnectError(error) {
			const text = String(error && error.message ? error.message : error);
			return /连接已断开|已卸载或重载|disconnected|connection.*(closed|lost)/i.test(text);
		}

		/**
		 * Settings card for the separate @dongasai/dsh-llm-retry-guard plugin.
		 * Host reads/writes its profile row through DSH configEditor; this UI
		 * only builds and validates the form payload. Attribution to that
		 * plugin is permanent and prominent because these fields do NOT belong
		 * to the rate limiter.
		 */
		function RetryGuardSettings(props) {
			const statusCall = props.statusCall;
			const [phase, setPhase] = react.useState("loading");
			const [view, setView] = react.useState(null);
			const [form, setForm] = react.useState(null);
			const [saving, setSaving] = react.useState(false);
			const [notice, setNotice] = react.useState(null);
			const [errorText, setErrorText] = react.useState("");
			const seqRef = react.useRef(0);

			async function readConfig() {
				const seq = ++seqRef.current;
				setPhase("loading");
				setNotice(null);
				setErrorText("");
				let call;
				try { call = typeof statusCall === "function" ? statusCall() : undefined; } catch { call = undefined; }
				if (typeof call !== "function") {
					if (seq === seqRef.current) {
						setPhase("failed");
						setErrorText("宿主 RPC 通道不可用，无法读取设置。");
					}
					return;
				}
				try {
					const r = await call(STATUS_CHANNEL, RETRY_GUARD_ENDPOINT, {});
					if (seq !== seqRef.current) return;
					if (!r || r.ok !== true) throw new Error(r && r.error && r.error.message ? r.error.message : "读取 dsh-llm-retry-guard 配置失败");
					const v = r.value;
					setView(v);
					if (v && v.available) {
						setForm(retryGuardFormFromView(v));
						setPhase("ready");
					} else {
						setForm(null);
						setPhase("unavailable");
					}
				} catch (error) {
					if (seq !== seqRef.current) return;
					setPhase("failed");
					setErrorText(error && error.message ? error.message : String(error));
				}
			}

			react.useEffect(() => {
				readConfig();
				return () => { seqRef.current += 1; };
			}, [statusCall]);

			function updateField(key, value) {
				setForm((prev) => (prev ? { ...prev, [key]: value } : prev));
				setNotice((prev) => (prev && prev.tone === "error" ? null : prev));
			}

			async function saveConfig() {
				if (saving) return;
				let config;
				try {
					config = retryGuardPayloadFromForm(form || {});
				} catch (error) {
					setNotice({ tone: "error", text: error && error.message ? error.message : String(error) });
					return;
				}
				let call;
				try { call = typeof statusCall === "function" ? statusCall() : undefined; } catch { call = undefined; }
				if (typeof call !== "function") {
					setNotice({ tone: "error", text: "宿主 RPC 通道不可用，无法保存设置。" });
					return;
				}
				setSaving(true);
				setNotice(null);
				const seqAtSave = seqRef.current;
				try {
					const r = await call(STATUS_CHANNEL, RETRY_GUARD_SAVE_ENDPOINT, { config, base: view && view.raw ? view.raw : {} });
					if (!r || r.ok !== true) throw new Error(r && r.error && r.error.message ? r.error.message : "保存 dsh-llm-retry-guard 配置失败");
					const v = r.value;
					if (seqRef.current !== seqAtSave) return;
					setView(v);
					if (v && v.available) {
						setForm(retryGuardFormFromView(v));
						setPhase("ready");
						setNotice({ tone: "success", text: "已保存，dsh-llm-retry-guard 已按新配置重载。" });
					} else {
						setForm(null);
						setPhase("unavailable");
					}
				} catch (error) {
					// ConfigEditor 的 editRow() 在写盘后会热重载插件，本页的 RPC 连接可能
					// 在响应返回前被短暂切断（“连接已断开，插件可能已卸载或重载”）。
					// 这不等于保存失败：等连接恢复后读回配置，若已落盘为本次提交的值则按成功处理。
					if (isRpcDisconnectError(error)) {
						let recovered = null;
						for (let attempt = 0; attempt < 30 && seqRef.current === seqAtSave; attempt += 1) {
							await new Promise((resolve) => setTimeout(resolve, 400));
							let freshCall;
							try { freshCall = typeof statusCall === "function" ? statusCall() : undefined; } catch { freshCall = undefined; }
							if (typeof freshCall !== "function") continue;
							try {
								const rr = await freshCall(STATUS_CHANNEL, RETRY_GUARD_ENDPOINT, {});
								if (rr && rr.ok === true && rr.value && rr.value.available && retryGuardSameValue(rr.value.raw, config)) {
									recovered = rr.value;
									break;
								}
							} catch {}
						}
						if (seqRef.current !== seqAtSave) return;
						if (recovered) {
							setView(recovered);
							setForm(retryGuardFormFromView(recovered));
							setPhase("ready");
							setNotice({ tone: "success", text: "已保存，dsh-llm-retry-guard 已按新配置重载。（热重载导致连接短暂中断，已自动确认保存结果）" });
							return;
						}
					}
					if (seqRef.current !== seqAtSave) return;
					setNotice({ tone: "error", text: error && error.message ? error.message : String(error) });
				} finally {
					setSaving(false);
				}
			}

			function resetForm() {
				if (view && view.available) setForm(retryGuardFormFromView(view));
				setNotice(null);
			}

			const plugin = view && view.plugin ? view.plugin : RETRY_GUARD_FALLBACK;
			const baseline = view && view.available ? retryGuardFormFromView(view) : null;
			const dirty = !!(form && baseline && JSON.stringify(form) !== JSON.stringify(baseline));

			function textField(key, label, hint, inputMode, placeholder) {
				return jsxs("label", { className: "rlr-rgField", children: [
					jsx("span", { className: "rlr-rgLabel", children: label }),
					jsx("input", {
						className: "rlr-input rlr-rgInput", type: "text", inputMode: inputMode || "text",
						autoComplete: "off", spellCheck: false, placeholder: placeholder || "",
						value: form ? form[key] : "", disabled: saving,
						onChange: (e) => updateField(key, e && e.target ? e.target.value : ""),
					}),
					jsx("span", { className: "rlr-rgHint", children: hint }),
				] });
			}

			function areaField(key, label, hint, placeholder) {
				return jsxs("label", { className: "rlr-rgField rlr-rgFieldWide", children: [
					jsx("span", { className: "rlr-rgLabel", children: label }),
					jsx("textarea", {
						className: "rlr-input rlr-rgArea", rows: 3, autoComplete: "off", spellCheck: false,
						placeholder: placeholder || "", value: form ? form[key] : "", disabled: saving,
						onChange: (e) => updateField(key, e && e.target ? e.target.value : ""),
					}),
					jsx("span", { className: "rlr-rgHint", children: hint }),
				] });
			}

			return jsxs("section", { className: "rlr-section rlr-card rlr-rgCard", children: [
				jsxs("div", { className: "rlr-rgHead", children: [
					jsx("div", { className: "rlr-sectHead", style: { margin: 0 }, children: "兜底重试 · 就地修补" }),
					jsx("span", { className: "rlr-rgBadge", children: "外部插件" }),
				] }),
				jsxs("div", { className: "rlr-rgAttrib", children: [
					jsx("span", { className: "rlr-rgAttribText", children: "归属插件" }),
					jsx("code", { className: "rlr-rgPkg", children: plugin.packageName || RETRY_GUARD_FALLBACK.packageName }),
					jsx("span", { className: "rlr-rgMeta", children: "条目 id：" + (plugin.id || RETRY_GUARD_FALLBACK.id) }),
					jsx("a", { className: "rlr-rgLink", href: plugin.repoUrl || RETRY_GUARD_FALLBACK.repoUrl, target: "_blank", rel: "noreferrer", children: "配置说明 ↗" }),
				] }),
				jsx("div", { className: "rlr-rgIntro", children: "以下参数属于 @dongasai/dsh-llm-retry-guard（流中断、坏采样时的兜底重试与工具参数修补），不是「限速通用设置」的限速参数。保存时通过 DSH 配置编辑器写入当前 profile 并重载该插件，不会改动上面的限速配置。" }),

				phase === "loading" ? jsx("div", { className: "rlr-rgState", children: "正在读取 dsh-llm-retry-guard 配置…" }) : null,
				phase === "failed" ? jsxs("div", { className: "rlr-rgState rlr-rgStateErr", children: [
					jsx("span", { children: "读取失败：" + errorText }),
					jsx("button", { className: "rlr-btnSec", type: "button", onClick: () => readConfig(), children: "再次读取" }),
				] }) : null,
				phase === "unavailable" ? jsx("div", { className: "rlr-rgState", children: retryGuardUnavailableMessage(view) }) : null,

				phase === "ready" && form ? jsxs("div", { className: "rlr-rgBody", children: [
					view && view.plugin && view.plugin.active === false
						? jsx("div", { className: "rlr-rgWarn", children: "检测到配置项，但该插件当前未处于活动状态；保存会写入配置并尝试按 DSH 生命周期启动或重载它。" })
						: null,
					jsx("div", { className: "rlr-toggleRow rlr-rgToggles", children:
						jsxs("label", { className: "rlr-toggle", children: [
							jsx("input", {
								className: "rlr-switch", type: "checkbox", checked: !!form.salvage, disabled: saving,
								onChange: (e) => updateField("salvage", e && e.target ? e.target.checked : false),
								"aria-label": "启用就地修补",
							}),
							jsxs("span", { className: "rlr-toggleText", children: [
								jsx("span", { className: "rlr-toggleTitle", children: "启用就地修补（salvage）" }),
								jsx("span", { className: "rlr-toggleDesc", children: "坏采样的工具参数能修好时补齐并救活本步（默认开启）；关闭后只保留重试层。" }),
							] }),
						] })
					}),
					jsxs("div", { className: "rlr-rgGrid", children: [
						textField("maxRetries", "全局重试次数（maxRetries）", "同一步最多兜底重试几次（默认 5）；用尽后交回 DSH 原错误。", "numeric", "5"),
						textField("initialDelayMs", "首次退避延迟 ms（initialDelayMs）", "首次重试前等待（默认 3000），后续指数增长；必须不大于最大延迟。", "decimal", "3000"),
						textField("maxDelayMs", "最大退避延迟 ms（maxDelayMs）", "单次等待上限（默认 60000）；取值范围 (0, 3600000]。", "decimal", "60000"),
						textField("jitterRatio", "退避抖动比例（jitterRatio）", "0–1，随机打散延迟避免并发重试（默认 0.2；0 表示不抖动）。", "decimal", "0.2"),
						textField("mountFile", "挂载心跳文件路径（mountFile）", "可选。每次该插件挂载时写一行 JSON 证明已加载；留空表示关闭。", "text", "留空 = 关闭（false）"),
						textField("decisionFile", "决策台账文件路径（decisionFile）", "可选。每次重试或修补决策追加一行 NDJSON；留空表示关闭。", "text", "留空 = 关闭（false）"),
						areaField("retryCodes", "追加错误码（retryCodes）", "每行一个失败码，仅追加在内置词表之外；内置已包含 MALFORMED_RESPONSE 以及常见并发、过载、流中断重试。", "例如 STREAM_CLOSED"),
						areaField("maxRetriesByCode", "按错误码覆盖重试预算（maxRetriesByCode）", "每行「失败码=次数」或「失败码: 次数」，次数只能小于等于全局重试次数；留空使用内置默认（MALFORMED_RESPONSE=4，随全局次数自动收窄）。", "MALFORMED_RESPONSE=4"),
						areaField("extraPatterns", "追加文本匹配正则（extraPatterns）", "每行一个不区分大小写的正则源码，叠加在内置词表之上，用于网关自造措辞。", "例如 gateway busy"),
					] }),
					notice ? jsx("div", { className: "rlr-rgNotice " + (notice.tone === "success" ? "rlr-rgNotice-ok" : "rlr-rgNotice-err"), role: "status", children: notice.text }) : null,
					jsxs("div", { className: "rlr-rgActions", children: [
						jsx("button", { className: "rlr-btn", type: "button", disabled: saving || !dirty, onClick: () => saveConfig(), children: saving ? "保存中…" : "保存并应用" }),
						jsx("button", { className: "rlr-btnSec", type: "button", disabled: saving || !dirty, onClick: () => resetForm(), children: "放弃修改" }),
						jsx("button", { className: "rlr-btnSec", type: "button", disabled: saving, onClick: () => readConfig(), children: "重新读取" }),
						jsx("span", { className: "rlr-rgFoot", children: "保存后 dsh-llm-retry-guard 会按新配置重载；正在等待中的请求可能沿用旧配置直至重载完成。" }),
					] }),
				] }) : null,
			] });
		}

		/* ── dsh-auto-retry settings bridge (cross-plugin card) ────── */
		const AUTO_RETRY_ENDPOINT = "auto-retry";
		const AUTO_RETRY_SAVE_ENDPOINT = "auto-retry-save";
		const AUTO_RETRY_FALLBACK = Object.freeze({
			packageName: "dsh-auto-retry",
			id: "auto-retry",
			repoUrl: "https://github.com/Mark930209/GoDSH/tree/main/plugins/auto-retry",
		});

		function autoRetryLines(text) {
			return String(text ?? "").split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
		}

		function autoRetryFormFromView(view) {
			const cfg = view && view.config ? view.config : {};
			return {
				enabled: cfg.enabled !== false,
				maxRequestRetries: String(cfg.maxRequestRetries ?? 6),
				initialRetryDelayMs: String(cfg.initialRetryDelayMs ?? 2000),
				maxRetryDelayMs: String(cfg.maxRetryDelayMs ?? 60000),
				jitterRatio: String(cfg.jitterRatio ?? 0.2),
				resumeAfterFailure: cfg.resumeAfterFailure !== false,
				maxConsecutiveResumes: String(cfg.maxConsecutiveResumes ?? 5),
				initialResumeDelayMs: String(cfg.initialResumeDelayMs ?? 5000),
				maxResumeDelayMs: String(cfg.maxResumeDelayMs ?? 120000),
				pauseOnUserInput: cfg.pauseOnUserInput !== false,
				continuationPrompt: typeof cfg.continuationPrompt === "string" ? cfg.continuationPrompt : "",
			};
		}

		function autoRetryNumber(text, label, opts) {
			const raw = String(text ?? "").trim();
			const integer = !!(opts && opts.integer);
			if (raw === "") throw new Error(label + "不能为空");
			if (integer ? !/^[+-]?\d+$/.test(raw) : !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(raw)) {
				throw new Error(label + (integer ? "必须是整数" : "必须是数字"));
			}
			const value = Number(raw);
			if (!Number.isFinite(value) || (integer && !Number.isSafeInteger(value))) throw new Error(label + "超出可表示范围");
			if (opts && opts.min !== undefined && value < opts.min) throw new Error(label + "不能小于 " + opts.min);
			if (opts && opts.exclusiveMin !== undefined && value <= opts.exclusiveMin) throw new Error(label + "必须大于 " + opts.exclusiveMin);
			if (opts && opts.max !== undefined && value > opts.max) throw new Error(label + "不能大于 " + opts.max);
			return value;
		}

		function autoRetryPayloadFromForm(form) {
			const bool = (key, label) => {
				if (typeof form[key] !== "boolean") throw new Error(label + "必须是布尔值");
				return form[key];
			};
			const int = (key, label, min, max) => autoRetryNumber(form[key], label, { integer: true, min, max });
			const maxRequestRetries = int("maxRequestRetries", "单个请求最大重试次数", 0, 50);
			const initialRetryDelayMs = int("initialRetryDelayMs", "请求重试首次延迟", 0, 600000);
			const maxRetryDelayMs = int("maxRetryDelayMs", "请求重试最大延迟", 0, 3600000);
			if (initialRetryDelayMs > maxRetryDelayMs) throw new Error("请求重试首次延迟不能大于最大延迟");
			const jitterRatio = autoRetryNumber(form.jitterRatio, "退避抖动比例", { min: 0, max: 1 });
			const maxConsecutiveResumes = int("maxConsecutiveResumes", "最大连续续跑次数", 0, 100);
			const initialResumeDelayMs = int("initialResumeDelayMs", "续跑首次延迟", 0, 3600000);
			const maxResumeDelayMs = int("maxResumeDelayMs", "续跑最大延迟", 0, 7200000);
			if (initialResumeDelayMs > maxResumeDelayMs) throw new Error("续跑首次延迟不能大于最大延迟");
			return {
				enabled: bool("enabled", "enabled"),
				maxRequestRetries,
				initialRetryDelayMs,
				maxRetryDelayMs,
				jitterRatio,
				resumeAfterFailure: bool("resumeAfterFailure", "resumeAfterFailure"),
				maxConsecutiveResumes,
				initialResumeDelayMs,
				maxResumeDelayMs,
				pauseOnUserInput: bool("pauseOnUserInput", "pauseOnUserInput"),
				continuationPrompt: typeof form.continuationPrompt === "string" ? form.continuationPrompt : "",
			};
		}

		function autoRetryUnavailableMessage(view) {
			const reason = view && view.reason;
			if (reason === "not-installed") return "未在当前 profile 中检测到 dsh-auto-retry（Mark930209/GoDSH 的 GoDSH 仓库插件，用于请求失败自动重试与会话失败自动续跑）。请在插件市场搜索 dsh-auto-retry 或从 https://github.com/Mark930209/GoDSH/tree/main/plugins/auto-retry 安装并启用；安装后重新读取本页即可在这里修改它的参数。";
			if (reason === "editor-unavailable") return "当前 DSH 没有提供 configEditor 服务，无法修改其他插件的配置。请升级 DSH 后再试。";
			return "当前无法修改 dsh-auto-retry 的配置。";
		}

		function autoRetrySameValue(a, b) {
			if (a === b) return true;
			if (Array.isArray(a) || Array.isArray(b)) {
				if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
				return a.every((item, i) => autoRetrySameValue(item, b[i]));
			}
			if (a && b && typeof a === "object" && typeof b === "object") {
				const ak = Object.keys(a), bk = Object.keys(b);
				if (ak.length !== bk.length) return false;
				return ak.every((k) => Object.prototype.hasOwnProperty.call(b, k) && autoRetrySameValue(a[k], b[k]));
			}
			return false;
		}

		function isRpcDisconnectError(error) {
			const text = String(error && error.message ? error.message : error);
			return /连接已断开|已卸载或重载|disconnected|connection.*(closed|lost)/i.test(text);
		}

		/**
		 * Settings card for the separate dsh-auto-retry plugin.
		 * Host reads/writes its profile row through DSH configEditor; this UI
		 * only builds and validates the form payload. Attribution to that
		 * plugin is permanent and prominent because these fields do NOT belong
		 * to the rate limiter.
		 */
		function AutoRetrySettings(props) {
			const statusCall = props.statusCall;
			const [phase, setPhase] = react.useState("loading");
			const [view, setView] = react.useState(null);
			const [form, setForm] = react.useState(null);
			const [saving, setSaving] = react.useState(false);
			const [notice, setNotice] = react.useState(null);
			const [errorText, setErrorText] = react.useState("");
			const seqRef = react.useRef(0);

			async function readConfig() {
				const seq = ++seqRef.current;
				setPhase("loading");
				setNotice(null);
				setErrorText("");
				let call;
				try { call = typeof statusCall === "function" ? statusCall() : undefined; } catch { call = undefined; }
				if (typeof call !== "function") {
					if (seq === seqRef.current) {
						setPhase("failed");
						setErrorText("宿主 RPC 通道不可用，无法读取设置。");
					}
					return;
				}
				try {
					const r = await call(STATUS_CHANNEL, AUTO_RETRY_ENDPOINT, {});
					if (seq !== seqRef.current) return;
					if (!r || r.ok !== true) throw new Error(r && r.error && r.error.message ? r.error.message : "读取 dsh-auto-retry 配置失败");
					const v = r.value;
					setView(v);
					if (v && v.available) {
						setForm(autoRetryFormFromView(v));
						setPhase("ready");
					} else {
						setForm(null);
						setPhase("unavailable");
					}
				} catch (error) {
					if (seq !== seqRef.current) return;
					setPhase("failed");
					setErrorText(error && error.message ? error.message : String(error));
				}
			}

			react.useEffect(() => {
				readConfig();
				return () => { seqRef.current += 1; };
			}, [statusCall]);

			function updateField(key, value) {
				setForm((prev) => (prev ? { ...prev, [key]: value } : prev));
				setNotice((prev) => (prev && prev.tone === "error" ? null : prev));
			}

			async function saveConfig() {
				if (saving) return;
				let config;
				try {
					config = autoRetryPayloadFromForm(form || {});
				} catch (error) {
					setNotice({ tone: "error", text: error && error.message ? error.message : String(error) });
					return;
				}
				let call;
				try { call = typeof statusCall === "function" ? statusCall() : undefined; } catch { call = undefined; }
				if (typeof call !== "function") {
					setNotice({ tone: "error", text: "宿主 RPC 通道不可用，无法保存设置。" });
					return;
				}
				setSaving(true);
				setNotice(null);
				const seqAtSave = seqRef.current;
				try {
					const r = await call(STATUS_CHANNEL, AUTO_RETRY_SAVE_ENDPOINT, { config, base: view && view.raw ? view.raw : {} });
					if (!r || r.ok !== true) throw new Error(r && r.error && r.error.message ? r.error.message : "保存 dsh-auto-retry 配置失败");
					const v = r.value;
					if (seqRef.current !== seqAtSave) return;
					setView(v);
					if (v && v.available) {
						setForm(autoRetryFormFromView(v));
						setPhase("ready");
						setNotice({ tone: "success", text: "已保存，dsh-auto-retry 已按新配置重载。" });
					} else {
						setForm(null);
						setPhase("unavailable");
					}
				} catch (error) {
					// ConfigEditor 的 editRow() 在写盘后会热重载插件，本页的 RPC 连接可能
					// 在响应返回前被短暂切断（“连接已断开，插件可能已卸载或重载”）。
					// 这不等于保存失败：等连接恢复后读回配置，若已落盘为本次提交的值则按成功处理。
					if (isRpcDisconnectError(error)) {
						let recovered = null;
						for (let attempt = 0; attempt < 30 && seqRef.current === seqAtSave; attempt += 1) {
							await new Promise((resolve) => setTimeout(resolve, 400));
							let freshCall;
							try { freshCall = typeof statusCall === "function" ? statusCall() : undefined; } catch { freshCall = undefined; }
							if (typeof freshCall !== "function") continue;
							try {
								const rr = await freshCall(STATUS_CHANNEL, AUTO_RETRY_ENDPOINT, {});
								if (rr && rr.ok === true && rr.value && rr.value.available && autoRetrySameValue(rr.value.raw, config)) {
									recovered = rr.value;
									break;
								}
							} catch {}
						}
						if (seqRef.current !== seqAtSave) return;
						if (recovered) {
							setView(recovered);
							setForm(autoRetryFormFromView(recovered));
							setPhase("ready");
							setNotice({ tone: "success", text: "已保存，dsh-auto-retry 已按新配置重载。（热重载导致连接短暂中断，已自动确认保存结果）" });
							return;
						}
					}
					if (seqRef.current !== seqAtSave) return;
					setNotice({ tone: "error", text: error && error.message ? error.message : String(error) });
				} finally {
					setSaving(false);
				}
			}

			function resetForm() {
				if (view && view.available) setForm(autoRetryFormFromView(view));
				setNotice(null);
			}

			const plugin = view && view.plugin ? view.plugin : AUTO_RETRY_FALLBACK;
			const baseline = view && view.available ? autoRetryFormFromView(view) : null;
			const dirty = !!(form && baseline && JSON.stringify(form) !== JSON.stringify(baseline));

			function textField(key, label, hint, inputMode, placeholder) {
				return jsxs("label", { className: "rlr-rgField", children: [
					jsx("span", { className: "rlr-rgLabel", children: label }),
					jsx("input", {
						className: "rlr-input rlr-rgInput", type: "text", inputMode: inputMode || "text",
						autoComplete: "off", spellCheck: false, placeholder: placeholder || "",
						value: form ? form[key] : "", disabled: saving,
						onChange: (e) => updateField(key, e && e.target ? e.target.value : ""),
					}),
					jsx("span", { className: "rlr-rgHint", children: hint }),
				] });
			}

			function areaField(key, label, hint, placeholder) {
				return jsxs("label", { className: "rlr-rgField rlr-rgFieldWide", children: [
					jsx("span", { className: "rlr-rgLabel", children: label }),
					jsx("textarea", {
						className: "rlr-input rlr-rgArea", rows: 3, autoComplete: "off", spellCheck: false,
						placeholder: placeholder || "", value: form ? form[key] : "", disabled: saving,
						onChange: (e) => updateField(key, e && e.target ? e.target.value : ""),
					}),
					jsx("span", { className: "rlr-rgHint", children: hint }),
				] });
			}

			return jsxs("section", { className: "rlr-section rlr-card rlr-rgCard", children: [
				jsxs("div", { className: "rlr-rgHead", children: [
					jsx("div", { className: "rlr-sectHead", style: { margin: 0 }, children: "自动重试 · 失败续跑" }),
					jsx("span", { className: "rlr-rgBadge", children: "外部插件" }),
				] }),
				jsxs("div", { className: "rlr-rgAttrib", children: [
					jsx("span", { className: "rlr-rgAttribText", children: "归属插件" }),
					jsx("code", { className: "rlr-rgPkg", children: plugin.packageName || AUTO_RETRY_FALLBACK.packageName }),
					jsx("span", { className: "rlr-rgMeta", children: "条目 id：" + (plugin.id || AUTO_RETRY_FALLBACK.id) }),
					jsx("a", { className: "rlr-rgLink", href: plugin.repoUrl || AUTO_RETRY_FALLBACK.repoUrl, target: "_blank", rel: "noreferrer", children: "安装来源 ↗" }),
				] }),
				jsx("div", { className: "rlr-rgIntro", children: "以下参数属于 dsh-auto-retry（Mark930209/GoDSH，请求失败自动重试与会话失败自动续跑），不是「限速通用设置」的限速参数。保存时通过 DSH 配置编辑器写入当前 profile 并重载该插件，不会改动限速配置。" }),

				phase === "loading" ? jsx("div", { className: "rlr-rgState", children: "正在读取 dsh-auto-retry 配置…" }) : null,
				phase === "failed" ? jsxs("div", { className: "rlr-rgState rlr-rgStateErr", children: [
					jsx("span", { children: "读取失败：" + errorText }),
					jsx("button", { className: "rlr-btnSec", type: "button", onClick: () => readConfig(), children: "再次读取" }),
				] }) : null,
				phase === "unavailable" ? jsx("div", { className: "rlr-rgState", children: autoRetryUnavailableMessage(view) }) : null,

				phase === "ready" && form ? jsxs("div", { className: "rlr-rgBody", children: [
					view && view.plugin && view.plugin.active === false
						? jsx("div", { className: "rlr-rgWarn", children: "检测到配置项，但该插件当前未处于活动状态；保存会写入配置并尝试按 DSH 生命周期启动或重载它。" })
						: null,
					jsxs("div", { className: "rlr-toggleRow rlr-rgToggles", children: [
						jsxs("label", { className: "rlr-toggle", children: [
							jsx("input", {
								className: "rlr-switch", type: "checkbox", checked: !!form.enabled, disabled: saving,
								onChange: (e) => updateField("enabled", e && e.target ? e.target.checked : false),
								"aria-label": "启用自动重试",
							}),
							jsxs("span", { className: "rlr-toggleText", children: [
								jsx("span", { className: "rlr-toggleTitle", children: "启用自动重试（enabled）" }),
								jsx("span", { className: "rlr-toggleDesc", children: "总开关：关闭后请求失败不再自动重试（默认开启）。" }),
							] }),
						] }),
						jsxs("label", { className: "rlr-toggle", children: [
							jsx("input", {
								className: "rlr-switch", type: "checkbox", checked: !!form.resumeAfterFailure, disabled: saving,
								onChange: (e) => updateField("resumeAfterFailure", e && e.target ? e.target.checked : false),
								"aria-label": "失败后自动续跑",
							}),
							jsxs("span", { className: "rlr-toggleText", children: [
								jsx("span", { className: "rlr-toggleTitle", children: "失败后自动续跑（resumeAfterFailure）" }),
								jsx("span", { className: "rlr-toggleDesc", children: "会话级失败后自动发送续跑提示（默认开启）。" }),
							] }),
						] }),
						jsxs("label", { className: "rlr-toggle", children: [
							jsx("input", {
								className: "rlr-switch", type: "checkbox", checked: !!form.pauseOnUserInput, disabled: saving,
								onChange: (e) => updateField("pauseOnUserInput", e && e.target ? e.target.checked : false),
								"aria-label": "用户输入时暂停",
							}),
							jsxs("span", { className: "rlr-toggleText", children: [
								jsx("span", { className: "rlr-toggleTitle", children: "用户输入时暂停自动续跑（pauseOnUserInput）" }),
								jsx("span", { className: "rlr-toggleDesc", children: "检测到用户新输入即暂停自动续跑，避免打断对话（默认开启）。" }),
							] }),
						] }),
					] }),
					jsxs("div", { className: "rlr-rgGrid", children: [
						textField("maxRequestRetries", "单个请求最大重试次数（maxRequestRetries）", "范围 0–50，默认 6。", "numeric", "6"),
						textField("initialRetryDelayMs", "请求重试首次延迟 ms（initialRetryDelayMs）", "范围 0–600000，默认 2000；不能大于请求重试最大延迟。", "numeric", "2000"),
						textField("maxRetryDelayMs", "请求重试最大延迟 ms（maxRetryDelayMs）", "范围 0–3600000，默认 60000。", "numeric", "60000"),
						textField("jitterRatio", "退避抖动比例（jitterRatio）", "0–1，默认 0.2；0 表示不抖动。", "decimal", "0.2"),
						textField("maxConsecutiveResumes", "最大连续续跑次数（maxConsecutiveResumes）", "范围 0–100，默认 5。", "numeric", "5"),
						textField("initialResumeDelayMs", "续跑首次延迟 ms（initialResumeDelayMs）", "范围 0–3600000，默认 5000；不能大于续跑最大延迟。", "numeric", "5000"),
						textField("maxResumeDelayMs", "续跑最大延迟 ms（maxResumeDelayMs）", "范围 0–7200000，默认 120000。", "numeric", "120000"),
						textField("continuationPrompt", "续跑提示词（continuationPrompt）", "可选。留空使用插件内置默认续跑提示。", "text", "留空 = 使用默认提示"),
					] }),
					notice ? jsx("div", { className: "rlr-rgNotice " + (notice.tone === "success" ? "rlr-rgNotice-ok" : "rlr-rgNotice-err"), role: "status", children: notice.text }) : null,
					jsxs("div", { className: "rlr-rgActions", children: [
						jsx("button", { className: "rlr-btn", type: "button", disabled: saving || !dirty, onClick: () => saveConfig(), children: saving ? "保存中…" : "保存并应用" }),
						jsx("button", { className: "rlr-btnSec", type: "button", disabled: saving || !dirty, onClick: () => resetForm(), children: "放弃修改" }),
						jsx("button", { className: "rlr-btnSec", type: "button", disabled: saving, onClick: () => readConfig(), children: "重新读取" }),
						jsx("span", { className: "rlr-rgFoot", children: "保存后 dsh-auto-retry 会按新配置重载；已经发起的请求可能沿用旧配置直至重载完成。" }),
					] }),
				] }) : null,
			] });
		}


		/**
		 * Plugins-page card and the sidebar main page share one body.
		 * `props.form` may be a page-owned `{state, mutate}` or a live
		 * ConfigFormController (`getSnapshot` + `subscribe`); `useObservable`
		 * keeps the sidebar page in sync with config changes.
		 */
		function RateLimiterCard(props) {
			const t = typeof props.t === "function" ? props.t : (key) => key;
			const form = props.form;
			const liveForm = form && typeof form.getSnapshot === "function" ? form : null;
			const observed = useObservable(liveForm);
			const snap = observed !== undefined ? observed : formSnapshotOf(form);
			const catalogStore = typeof props.getCatalogStore === "function" ? props.getCatalogStore() : undefined;
			const catalogState = useObservable(catalogStore);

			if (props.view === "summary") return jsx("span", { children: t("description") });

			const cfg = snap?.status === "ready" && snap.value ? snap.value : {};
			const writable = snap === undefined ? true : snap.writable !== false;
			const actor = form && typeof form.mutate === "function" ? { mutate: (ops) => form.mutate(ops) } : null;
			return jsx(RateLimiterSettings, {
				t, cfg, snap, writable, actor,
				statusCall: props.statusCall,
				catalogState, refreshCatalog: props.refreshCatalog,
			});
		}

		/** Sidebar "main" slot page: standalone configuration page opened from the left sidebar. */
		function RateLimiterMainPage(props) {
			const t = typeof props.t === "function" ? props.t : (key) => key;
			return jsx("div", { className: "rlr-main", children:
				jsxs("div", { className: "rlr-shell", children: [
					jsxs("header", { className: "rlr-hero", children: [
						jsx("div", { className: "rlr-heroBar", children:
							typeof props.onBack === "function" ? jsx("button", { type: "button", className: "rlr-backBtn", onClick: props.onBack, children: "← 返回对话" }) : null
						}),
						jsxs("div", { className: "rlr-heroMain", children: [
							jsx("span", { className: "rlr-heroIcon", children: jsx(RateLimiterPanelIcon, { size: 24, active: true }) }),
							jsxs("div", { className: "rlr-heroText", children: [
								jsx("h2", { className: "rlr-mainTitle", children: t("title") }),
								jsx("div", { className: "rlr-mainDesc", children: t("description") }),
							] }),
						] }),
					] }),
					jsx(RateLimiterCard, {
						view: "page", form: props.form, t,
						statusCall: props.statusCall,
						getCatalogStore: props.getCatalogStore,
						refreshCatalog: props.refreshCatalog,
					}),
				] })
			});
		}

		/** Icon shown in the left sidebar Extensions list (`sidebar.panellist`). */
/** Icon shown in the left sidebar Extensions list (`sidebar.panellist`). */
		function RateLimiterPanelIcon(props) {
			const size = props && typeof props.size === "number" ? props.size : 16;
			const active = !!(props && props.active === true);
			const width = active ? 1.6 : 1.3;
			return jsxs("svg", { width: size, height: size, viewBox: "0 0 16 16", fill: "none", "aria-hidden": "true", children: [
				jsx("path", { d: "M2.5 11.5a5.5 5.5 0 1 1 11 0", stroke: "currentColor", strokeWidth: width, strokeLinecap: "round" }),
				jsx("path", { d: "M8 11.5l2.6-3.8", stroke: "currentColor", strokeWidth: width, strokeLinecap: "round" }),
				jsx("circle", { cx: "8", cy: "11.5", r: "1", fill: "currentColor" }),
			] });
		}

		/* ── Plugin registration ── */
		/**
		 * Mount the Plugins-page card, the sidebar main page and (optionally)
		 * the left-sidebar entry. The sidebar entry is registered or withdrawn
		 * live according to `config.sidebarPanel` (default: shown).
		 *
		 * @param ctx - the browser plugin context.
		 */
		function apply(ctx) {
			const t = ctx.locale.bind(NS);
			ctx.effect(() => ctx.locale.register(NS, { zh, en }), "speed-limit-general-settings: dictionaries");

			function getFormController() {
				try {
					const cf = ctx.configForms;
					return cf && typeof cf.get === "function" ? cf.get(name) : undefined;
				} catch { return undefined; }
			}
			function getCatalogStore() {
				try { return ctx.get("modelDirectories")?.catalogState; } catch { return undefined; }
			}
			function refreshCatalog() {
				try {
					const svc = ctx.get("modelDirectories");
					if (svc && typeof svc.refreshCatalog === "function") return svc.refreshCatalog();
				} catch {}
				return undefined;
			}
			function statusCall() { return rpcCallOf(ctx); }
			function backToSession() {
				try {
					const layout = ctx.get("layout");
					if (layout && typeof layout.selectPanel === "function") layout.selectPanel(null);
				} catch {}
			}
			function sidebarVisible() {
				try {
					const snap = formSnapshotOf(getFormController());
					if (snap && snap.status === "ready" && snap.value) return snap.value.sidebarPanel !== false;
				} catch {}
				return true;
			}

			// `whileServed` keeps the card off the page entirely unless the Host
			// exposes this namespace: `dsh-settings` drops any entry whose Config
			// has no volatile field (`lib/index.js:419`), so an entry that never
			// appears there has nothing to configure.
			ctx.effect(() => ctx.configForms.whileServed([name], () => {
				const disposers = [];
				const keep = (d) => { if (typeof d === "function") disposers.push(d); return d; };

				keep(ctx.slots.inject("plugins.item", () => ctx.slots.register({
					name: "plugins.item",
					id: name,
					// Official `plugins.item` occupants take 10/20/30/40; 900 parks
					// this third-party card after all of them.
					order: 900,
					label: () => t("title"),
					locale: NS,
					// `statusCall` is resolved per render (never cached) so a
					// late-arriving or hot-reloaded connection service is picked up
					// without re-registering the page.
					inject: () => ({ statusCall, getCatalogStore, refreshCatalog }),
				}, RateLimiterCard)));

				keep(ctx.slots.inject("main", () => ctx.slots.register({
					name: "main",
					key: PANEL_ID,
					locale: NS,
					inject: () => ({
						form: getFormController(),
						statusCall,
						getCatalogStore,
						refreshCatalog,
						onBack: backToSession,
					}),
				}, RateLimiterMainPage)));

				let sidebarDispose = null;
				let sidebarShown = false;
				function mountSidebar() {
					const dispose = ctx.slots.inject("sidebar.panellist", () => ctx.slots.register({
						name: "sidebar.panellist",
						id: PANEL_ID,
						order: 90,
						label: () => t("title"),
						locale: NS,
					}, RateLimiterPanelIcon));
					sidebarDispose = typeof dispose === "function" ? dispose : null;
					sidebarShown = true;
				}
				function unmountSidebar() {
					if (typeof sidebarDispose === "function") { try { sidebarDispose(); } catch {} }
					sidebarDispose = null;
					sidebarShown = false;
				}
				function syncSidebar() {
					const show = sidebarVisible();
					if (show === sidebarShown) return;
					if (show) mountSidebar(); else unmountSidebar();
				}
				syncSidebar();
				let unsubscribe = null;
				const controller = getFormController();
				if (controller && typeof controller.subscribe === "function") {
					try { unsubscribe = controller.subscribe(syncSidebar); } catch {}
				}
				disposers.push(() => {
					if (typeof unsubscribe === "function") { try { unsubscribe(); } catch {} }
					unmountSidebar();
				});
				return () => {
					for (let i = disposers.length - 1; i >= 0; i -= 1) {
						try { disposers[i](); } catch {}
					}
				};
			}), "speed-limit-general-settings: browser registration");
		}

		exports.apply = apply;
		exports.PANEL_ID = PANEL_ID;
		exports.inject = inject;
		exports.name = name;
		exports.NS = NS;
		return module.exports;
	},
});
