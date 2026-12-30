// ===== AG_SIDEBAR_QUOTA_BEGIN =====
(function () {
  try {
    if (window.top !== window || globalThis.__AG_SIDEBAR_QUOTA_PRELOAD__) return;
    globalThis.__AG_SIDEBAR_QUOTA_PRELOAD__ = true;

    const { ipcRenderer, webFrame } = require('electron');

    const CARD_ID = 'ag-sidebar-quota-card';
    const STYLE_ID = 'ag-sidebar-quota-style';
    const BOOT_POPOVER_ID = 'ag-boot-cinema-popover';
    const BOOT_HOST_ID = 'ag-boot-cinema-host';
    const CRT_VEIL_ID = 'ag-we2-crt-veil';
    const HANDOFF_FX_ID = 'ag-boot-handoff-fx';
    const LS_COLLAPSED_KEY = 'ag_sidebar_quota_collapsed_v2';
    const LS_EXPANDED_KEY = 'ag_sidebar_quota_expanded_v2';
    const LS_COMPACT_KEY = 'ag_sidebar_compact_prefs_v1';

    const state = {
      data: null,
      loading: false,
      lastFetchAt: 0,
      collapsed: false,
      showDetails: false,
      context: null,
      activeConvId: '',
      composer: null,
      autoCompactEnabled: false,
      autoCompactThreshold: 80,
      oneShotPending: false,
      oneShotConvId: '',
      compactSubmitting: false,
      draggingThreshold: false
    };

    try {
      state.collapsed = localStorage.getItem(LS_COLLAPSED_KEY) === '1';
      state.showDetails = localStorage.getItem(LS_EXPANDED_KEY) === '1';
      const savedCmp = JSON.parse(localStorage.getItem(LS_COMPACT_KEY) || '{}');
      if (savedCmp && typeof savedCmp === 'object') {
        if (typeof savedCmp.autoCompactEnabled === 'boolean') {
          state.autoCompactEnabled = savedCmp.autoCompactEnabled;
        }
        const th = Number(savedCmp.autoCompactThreshold);
        if (Number.isFinite(th) && th >= 40 && th <= 95) {
          state.autoCompactThreshold = Math.round(th);
        }
      }
    } catch {}

    const CSS = `
#${CARD_ID} {
  position: relative;
  box-sizing: border-box;
  width: calc(100% - 16px);
  margin: 4px 8px 6px 8px;
  padding: 9px 10px 9px 10px;
  border-radius: 12px;
  overflow: hidden;
  background:
    radial-gradient(circle at 100% 0%, color-mix(in srgb, var(--primary, #38b6ff) 11%, transparent) 0%, transparent 62%),
    color-mix(in srgb, var(--card, rgba(255,255,255,0.06)) 90%, var(--sidebar, transparent));
  border: 1px solid color-mix(in srgb, var(--primary, #38b6ff) 24%, var(--card-border, var(--border, rgba(128,128,128,0.22))));
  box-shadow: 0 2px 10px color-mix(in srgb, var(--primary, #38b6ff) 7%, transparent);
  color: var(--foreground, inherit);
  font-family: inherit;
  font-size: 11px;
  line-height: 1.35;
  user-select: none;
  flex-shrink: 0;
  transition: border-color 0.2s ease, box-shadow 0.2s ease, background 0.2s ease;
  -webkit-app-region: no-drag;
}
#${CARD_ID}::before {
  content: '';
  position: absolute;
  top: 0;
  left: 12px;
  right: 12px;
  height: 2px;
  border-radius: 0 0 999px 999px;
  background: linear-gradient(90deg, transparent, var(--primary, #38b6ff), color-mix(in srgb, var(--primary, #38b6ff) 55%, #7dd3fc), transparent);
  opacity: 0.72;
  pointer-events: none;
}
#${CARD_ID}:hover {
  border-color: color-mix(in srgb, var(--primary, #38b6ff) 48%, var(--border, rgba(128,128,128,0.28)));
  box-shadow: 0 3px 14px color-mix(in srgb, var(--primary, #38b6ff) 14%, transparent);
}
#${CARD_ID}.ag-sq-collapsed {
  padding: 6px 10px;
  cursor: pointer;
}
#${CARD_ID} .ag-sq-pocket-bg {
  position: absolute;
  right: -6px;
  bottom: -10px;
  width: 56px;
  height: 38px;
  color: var(--primary, #38b6ff);
  opacity: 0.08;
  pointer-events: none;
}
#${CARD_ID}.ag-sq-collapsed .ag-sq-pocket-bg {
  display: none;
}
#${CARD_ID} .ag-sq-head {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
#${CARD_ID} .ag-sq-title-wrap {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
  cursor: pointer;
}
#${CARD_ID} .ag-sq-pocket-ico {
  width: 15px;
  height: 15px;
  flex-shrink: 0;
  color: var(--primary, #38b6ff);
}
#${CARD_ID} .ag-sq-title {
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.01em;
  color: var(--foreground, inherit);
  white-space: nowrap;
}
#${CARD_ID} .ag-sq-badge {
  font-size: 9px;
  font-weight: 600;
  line-height: 1;
  padding: 2px 5px;
  border-radius: 999px;
  color: var(--primary, #38b6ff);
  background: color-mix(in srgb, var(--primary, #38b6ff) 14%, transparent);
  border: 1px solid color-mix(in srgb, var(--primary, #38b6ff) 24%, transparent);
  white-space: nowrap;
}
#${CARD_ID} .ag-sq-summary-mini {
  font-size: 10.5px;
  font-weight: 600;
  color: var(--foreground, inherit);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  font-variant-numeric: tabular-nums;
}
#${CARD_ID} .ag-sq-actions {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  flex-shrink: 0;
}
#${CARD_ID} .ag-sq-icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  padding: 0;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--muted-foreground, #888);
  cursor: pointer;
  transition: background 0.14s ease, color 0.14s ease;
}
#${CARD_ID} .ag-sq-icon-btn:hover {
  background: color-mix(in srgb, var(--primary, #38b6ff) 14%, transparent);
  color: var(--foreground, inherit);
}
#${CARD_ID} .ag-sq-icon-btn.spinning svg {
  animation: agSqSpin 0.8s linear infinite;
}
@keyframes agSqSpin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}
#${CARD_ID} .ag-sq-body {
  position: relative;
  margin-top: 8px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
#${CARD_ID} .ag-sq-metric {
  display: flex;
  flex-direction: column;
  gap: 4px;
  cursor: pointer;
}
#${CARD_ID} .ag-sq-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
#${CARD_ID} .ag-sq-label {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 10.5px;
  font-weight: 600;
  color: var(--foreground, inherit);
  white-space: nowrap;
}
#${CARD_ID} .ag-sq-dot {
  width: 6px;
  height: 6px;
  border-radius: 999px;
  background: var(--primary, #38b6ff);
  flex-shrink: 0;
}
#${CARD_ID} .ag-sq-dot.weekly {
  background: var(--success, #34d399);
}
#${CARD_ID} .ag-sq-val {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 11px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
#${CARD_ID} .ag-sq-reset-pill {
  font-size: 9px;
  font-weight: 500;
  line-height: 1.2;
  padding: 1.5px 5px;
  border-radius: 999px;
  color: var(--muted-foreground, #8e98a8);
  background: color-mix(in srgb, var(--foreground, #888) 7%, transparent);
}
#${CARD_ID} .ag-sq-track {
  position: relative;
  width: 100%;
  height: 5px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--foreground, #888) 12%, transparent);
  overflow: hidden;
}
#${CARD_ID} .ag-sq-fill {
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, var(--primary, #0084d6), color-mix(in srgb, var(--primary, #38b6ff) 72%, #7dd3fc));
  box-shadow: 0 0 8px color-mix(in srgb, var(--primary, #38b6ff) 35%, transparent);
  transition: width 0.38s cubic-bezier(0.22, 1, 0.36, 1), background 0.25s ease;
}
#${CARD_ID} .ag-sq-fill.weekly {
  background: linear-gradient(90deg, var(--success, #34d399), var(--primary, #38b6ff));
  box-shadow: 0 0 8px color-mix(in srgb, var(--success, #34d399) 28%, transparent);
}
#${CARD_ID} .ag-sq-fill.warn {
  background: linear-gradient(90deg, var(--warning, #d97706), #fbbf24);
  box-shadow: 0 0 8px rgba(245, 158, 11, 0.32);
}
#${CARD_ID} .ag-sq-fill.low {
  background: linear-gradient(90deg, var(--error, #dc2626), #fb7185);
  box-shadow: 0 0 8px rgba(239, 68, 68, 0.36);
}
#${CARD_ID} .ag-sq-extra {
  margin-top: 2px;
  padding-top: 6px;
  border-top: 1px dashed color-mix(in srgb, var(--primary, #38b6ff) 24%, var(--border, rgba(128,128,128,0.22)));
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 9.5px;
  color: var(--muted-foreground, #888);
}
#${CARD_ID} .ag-sq-extra-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  font-variant-numeric: tabular-nums;
}
#${CARD_ID} .ag-sq-email {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
#${CARD_ID} .ag-sq-empty {
  margin-top: 5px;
  font-size: 10px;
  color: var(--muted-foreground, #888);
}
#${CARD_ID} .ag-sq-ctx {
  margin-top: 2px;
  padding-top: 7px;
  border-top: 1px dashed color-mix(in srgb, var(--primary, #38b6ff) 24%, var(--border, rgba(128,128,128,0.22)));
  display: flex;
  flex-direction: column;
  gap: 5px;
}
#${CARD_ID} .ag-sq-dot.ctx {
  background: color-mix(in srgb, var(--primary, #38b6ff) 85%, #a78bfa);
}
#${CARD_ID} .ag-sq-dot.ctx.warn {
  background: var(--warning, #f59e0b);
}
#${CARD_ID} .ag-sq-dot.ctx.low {
  background: var(--error, #ef4444);
}
#${CARD_ID} .ag-sq-ctx-btns {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}
#${CARD_ID} .ag-sq-pill-btn {
  border: 1px solid color-mix(in srgb, var(--border, rgba(128,128,128,0.28)) 90%, transparent);
  background: color-mix(in srgb, var(--foreground, #888) 6%, transparent);
  color: var(--foreground, inherit);
  border-radius: 999px;
  padding: 1.5px 6px;
  font-family: inherit;
  font-size: 9.5px;
  font-weight: 600;
  line-height: 1.3;
  cursor: pointer;
  white-space: nowrap;
  transition: background 0.14s ease, border-color 0.14s ease, color 0.14s ease;
}
#${CARD_ID} .ag-sq-pill-btn:hover {
  background: color-mix(in srgb, var(--primary, #38b6ff) 16%, transparent);
  border-color: color-mix(in srgb, var(--primary, #38b6ff) 52%, transparent);
}
#${CARD_ID} .ag-sq-pill-btn.on {
  background: color-mix(in srgb, var(--primary, #38b6ff) 20%, transparent);
  border-color: color-mix(in srgb, var(--primary, #38b6ff) 68%, transparent);
  color: var(--primary, #38b6ff);
}
#${CARD_ID} .ag-sq-pill-btn.pending {
  background: color-mix(in srgb, var(--warning, #f59e0b) 18%, transparent);
  border-color: color-mix(in srgb, var(--warning, #f59e0b) 65%, transparent);
  color: var(--warning, #f59e0b);
}
#${CARD_ID} .ag-sq-pill-btn:disabled {
  opacity: 0.48;
  cursor: default;
}
#${CARD_ID} .ag-sq-ctx-meter {
  position: relative;
  height: 14px;
  display: flex;
  align-items: center;
  cursor: ew-resize;
  touch-action: none;
}
#${CARD_ID} .ag-sq-ctx-track {
  position: relative;
  width: 100%;
  height: 5px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--foreground, #888) 12%, transparent);
  overflow: hidden;
}
#${CARD_ID} .ag-sq-fill.ctx {
  background: linear-gradient(90deg, var(--primary, #38b6ff), color-mix(in srgb, var(--primary, #38b6ff) 62%, #a78bfa));
  box-shadow: 0 0 8px color-mix(in srgb, var(--primary, #38b6ff) 32%, transparent);
}
#${CARD_ID} .ag-sq-th-line {
  position: absolute;
  top: 2px;
  bottom: 2px;
  width: 1.5px;
  border-radius: 1px;
  background: color-mix(in srgb, var(--foreground, #fff) 55%, var(--primary, #38b6ff));
  transform: translateX(-50%);
  pointer-events: none;
  opacity: 0.72;
}
#${CARD_ID} .ag-sq-th-knob {
  position: absolute;
  top: 50%;
  width: 10px;
  height: 10px;
  border-radius: 50%;
  transform: translate(-50%, -50%);
  background: var(--background, #0f172a);
  border: 2px solid var(--muted-foreground, #94a3b8);
  box-shadow: 0 1px 4px rgba(0,0,0,0.38);
  pointer-events: none;
  transition: transform 0.12s ease, border-color 0.15s ease, box-shadow 0.15s ease;
}
#${CARD_ID} .ag-sq-ctx-meter.auto-on .ag-sq-th-knob {
  border-color: var(--primary, #38b6ff);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--primary, #38b6ff) 24%, transparent), 0 1px 5px rgba(0,0,0,0.42);
}
#${CARD_ID} .ag-sq-ctx-meter:hover .ag-sq-th-knob,
#${CARD_ID} .ag-sq-ctx-meter.dragging .ag-sq-th-knob {
  transform: translate(-50%, -50%) scale(1.22);
}
#${CARD_ID} .ag-sq-ctx-sub {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  font-size: 9.5px;
  color: var(--muted-foreground, #8e98a8);
  font-variant-numeric: tabular-nums;
}
#${CARD_ID} .ag-sq-ctx-sub b {
  color: var(--foreground, inherit);
  font-weight: 600;
}
#${CARD_ID} .ag-sq-ctx-status {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
#${BOOT_POPOVER_ID} {
  position: fixed;
  z-index: 2147482500;
  width: 296px;
  box-sizing: border-box;
  padding: 12px 13px 10px;
  border-radius: 12px;
  background: color-mix(in srgb, var(--card, #11161e) 94%, #000000);
  border: 1px solid color-mix(in srgb, var(--primary, #22b8ff) 32%, var(--border, rgba(255,255,255,0.16)));
  box-shadow: 0 18px 42px rgba(0, 0, 0, 0.45), 0 0 0 1px rgba(255, 255, 255, 0.05) inset;
  backdrop-filter: blur(18px);
  -webkit-backdrop-filter: blur(18px);
  color: var(--foreground, #eef3f8);
  font-family: inherit;
  font-size: 11px;
  line-height: 1.4;
  user-select: none;
  -webkit-app-region: no-drag;
}
#${BOOT_POPOVER_ID} .ag-bp-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  font-size: 11.5px;
  font-weight: 700;
  margin-bottom: 10px;
  padding-bottom: 7px;
  border-bottom: 1px solid color-mix(in srgb, var(--border, rgba(255,255,255,0.14)) 80%, transparent);
}
#${BOOT_POPOVER_ID} .ag-bp-head-right {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}
#${BOOT_POPOVER_ID} .ag-bp-save-badge {
  font-size: 9.5px;
  font-weight: 600;
  padding: 1px 6px;
  border-radius: 999px;
  border: 1px solid color-mix(in srgb, var(--border, rgba(255,255,255,0.16)) 80%, transparent);
  background: color-mix(in srgb, var(--foreground, #fff) 5%, transparent);
  color: var(--muted-foreground, #94a3b8);
  white-space: nowrap;
}
#${BOOT_POPOVER_ID} .ag-bp-save-badge.saved {
  border-color: color-mix(in srgb, #22c55e 52%, transparent);
  background: color-mix(in srgb, #22c55e 14%, transparent);
  color: #4ade80;
}
#${BOOT_POPOVER_ID} .ag-bp-save-badge.warn {
  border-color: color-mix(in srgb, #f59e0b 55%, transparent);
  background: color-mix(in srgb, #f59e0b 14%, transparent);
  color: #fbbf24;
}
#${BOOT_POPOVER_ID} .ag-bp-close {
  border: 0;
  background: transparent;
  color: var(--muted-foreground, #8892a0);
  font-size: 15px;
  line-height: 1;
  width: 20px;
  height: 20px;
  border-radius: 6px;
  cursor: pointer;
}
#${BOOT_POPOVER_ID} .ag-bp-close:hover {
  background: color-mix(in srgb, var(--foreground, #fff) 10%, transparent);
  color: var(--foreground, #fff);
}
#${BOOT_POPOVER_ID} .ag-bp-group {
  display: flex;
  flex-direction: column;
  gap: 5px;
  margin-bottom: 9px;
}
#${BOOT_POPOVER_ID} .ag-bp-grid2 {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 5px;
}
#${BOOT_POPOVER_ID} .ag-bp-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 7px;
}
#${BOOT_POPOVER_ID} .ag-bp-label {
  font-size: 10.5px;
  color: var(--muted-foreground, #94a3b8);
  white-space: nowrap;
}
#${BOOT_POPOVER_ID} .ag-bp-seg {
  display: inline-flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 3px;
}
#${BOOT_POPOVER_ID} .ag-bp-chip {
  border: 1px solid color-mix(in srgb, var(--border, rgba(255,255,255,0.16)) 85%, transparent);
  background: color-mix(in srgb, var(--foreground, #fff) 4%, transparent);
  color: var(--muted-foreground, #cbd5e1);
  border-radius: 7px;
  padding: 3px 7px;
  font-size: 10px;
  font-family: inherit;
  cursor: pointer;
  transition: background 0.14s ease, border-color 0.14s ease, color 0.14s ease;
}
#${BOOT_POPOVER_ID} .ag-bp-chip:hover {
  background: color-mix(in srgb, var(--primary, #22b8ff) 14%, transparent);
  color: var(--foreground, #fff);
}
#${BOOT_POPOVER_ID} .ag-bp-chip.on {
  background: color-mix(in srgb, var(--primary, #22b8ff) 22%, transparent);
  border-color: color-mix(in srgb, var(--primary, #22b8ff) 72%, transparent);
  color: var(--foreground, #fff);
  font-weight: 600;
}
#${BOOT_POPOVER_ID} .ag-bp-input {
  flex: 1;
  min-width: 0;
  max-width: 170px;
  box-sizing: border-box;
  border-radius: 7px;
  border: 1px solid color-mix(in srgb, var(--border, rgba(255,255,255,0.18)) 85%, transparent);
  background: color-mix(in srgb, var(--foreground, #fff) 5%, transparent);
  color: var(--foreground, #fff);
  padding: 3px 8px;
  font-size: 10.5px;
  font-family: inherit;
  outline: none;
}
#${BOOT_POPOVER_ID} .ag-bp-input:focus {
  border-color: var(--primary, #22b8ff);
}
#${BOOT_POPOVER_ID} .ag-bp-status {
  margin: 4px 0 9px;
  padding: 4px 7px;
  border-radius: 6px;
  background: color-mix(in srgb, var(--primary, #22b8ff) 8%, transparent);
  color: var(--muted-foreground, #94a3b8);
  font-size: 9.5px;
  line-height: 1.35;
}
#${BOOT_POPOVER_ID} .ag-bp-foot {
  display: flex;
  gap: 6px;
}
#${BOOT_POPOVER_ID} .ag-bp-btn {
  flex: 1;
  border-radius: 8px;
  border: 1px solid color-mix(in srgb, var(--border, rgba(255,255,255,0.18)) 85%, transparent);
  background: color-mix(in srgb, var(--foreground, #fff) 5%, transparent);
  color: var(--foreground, #fff);
  padding: 6px 6px;
  font-size: 10.5px;
  font-weight: 600;
  font-family: inherit;
  white-space: nowrap;
  cursor: pointer;
  transition: background 0.14s ease, border-color 0.14s ease, opacity 0.14s ease;
}
#${BOOT_POPOVER_ID} .ag-bp-btn:hover {
  background: color-mix(in srgb, var(--foreground, #fff) 10%, transparent);
}
#${BOOT_POPOVER_ID} .ag-bp-btn.primary {
  background: var(--primary, #22b8ff);
  border-color: transparent;
  color: var(--primary-foreground, #041019);
}
#${BOOT_POPOVER_ID} .ag-bp-btn.primary:hover {
  opacity: 0.9;
}
#${BOOT_POPOVER_ID} .ag-bp-hint {
  margin-top: 7px;
  text-align: center;
  font-size: 9.5px;
  color: var(--muted-foreground, #7a8594);
}
#${CRT_VEIL_ID} {
  position: fixed;
  inset: 0;
  z-index: 2147480000;
  pointer-events: none;
  overflow: hidden;
}
#${CRT_VEIL_ID}::before {
  content: '';
  position: absolute;
  inset: 0;
  background:
    repeating-linear-gradient(
      to bottom,
      rgba(255, 255, 255, 0.018) 0px,
      rgba(255, 255, 255, 0.018) 1px,
      transparent 1px,
      transparent 3px
    );
  opacity: 0.85;
}
#${CRT_VEIL_ID}::after {
  content: '';
  position: absolute;
  inset: 0;
  background: radial-gradient(ellipse at center, transparent 60%, rgba(0, 0, 0, 0.3) 100%);
}
#${CRT_VEIL_ID}.ag-crt-light::before {
  display: none;
}
#${CRT_VEIL_ID}.ag-crt-light::after {
  background: radial-gradient(ellipse at center, transparent 70%, rgba(11, 11, 13, 0.07) 100%);
}
#${CRT_VEIL_ID} .ag-crt-badge {
  position: absolute;
  top: 9px;
  right: 152px;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 7px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  background: rgba(5, 5, 6, 0.56);
  color: rgba(244, 244, 246, 0.78);
  font: 600 9px/1.2 "Cascadia Mono", Consolas, monospace;
  letter-spacing: 0.14em;
  text-transform: uppercase;
}
#${CRT_VEIL_ID}.ag-crt-light .ag-crt-badge {
  border-color: rgba(11, 11, 13, 0.16);
  background: rgba(247, 247, 248, 0.78);
  color: rgba(11, 11, 13, 0.78);
}
#${CRT_VEIL_ID} .ag-crt-dot {
  width: 5px;
  height: 5px;
  border-radius: 999px;
  background: #e60012;
  box-shadow: 0 0 6px rgba(230, 0, 18, 0.75);
  animation: agCrtPulse 2.8s ease-in-out infinite;
}
@keyframes agCrtPulse {
  0%, 100% { opacity: 0.45; }
  50% { opacity: 1; }
}
@media (prefers-reduced-motion: reduce) {
  #${CRT_VEIL_ID} .ag-crt-dot { animation: none; }
}

/* ===== Layer 2: Synchronized 550W Workspace Arrival Choreography ===== */
#${HANDOFF_FX_ID} {
  --bh-accent: var(--primary, #dc1825);
  position: fixed;
  inset: 0;
  z-index: 2147482900;
  pointer-events: none;
  overflow: hidden;
}
#${HANDOFF_FX_ID} .ag-bh-veil {
  position: absolute;
  inset: 0;
  background: radial-gradient(
    ellipse 76% 68% at 50% 50%,
    rgba(5, 5, 6, 0.04) 0%,
    rgba(5, 5, 6, 0.28) 65%,
    rgba(5, 5, 6, 0.56) 100%
  );
  opacity: 0.92;
  will-change: opacity;
  transition: opacity 720ms cubic-bezier(.22, 1, .36, 1);
}
#${HANDOFF_FX_ID}.ag-bh-light .ag-bh-veil {
  background: radial-gradient(
    ellipse 76% 68% at 50% 50%,
    rgba(5, 5, 6, 0.06) 0%,
    rgba(5, 5, 6, 0.20) 68%,
    rgba(5, 5, 6, 0.36) 100%
  );
}
#${HANDOFF_FX_ID}.ag-bh-go .ag-bh-veil {
  opacity: 0;
}
#${HANDOFF_FX_ID} .ag-bh-scan {
  position: absolute;
  left: 0;
  right: 0;
  top: 0;
  height: 2px;
  background: linear-gradient(
    90deg,
    transparent 0%,
    color-mix(in srgb, var(--bh-accent) 45%, transparent) 16%,
    color-mix(in srgb, var(--bh-accent) 95%, #ffffff) 50%,
    color-mix(in srgb, var(--bh-accent) 45%, transparent) 84%,
    transparent 100%
  );
  box-shadow: 0 0 18px color-mix(in srgb, var(--bh-accent) 55%, transparent);
  opacity: 0;
  transform: translate3d(0, -10px, 0);
  will-change: transform, opacity;
}
#${HANDOFF_FX_ID}.ag-bh-go .ag-bh-scan {
  animation: agBhScanSweep 760ms cubic-bezier(.25, .8, .25, 1) forwards;
}
@keyframes agBhScanSweep {
  0% { opacity: 0; transform: translate3d(0, 0vh, 0); }
  14% { opacity: 0.62; }
  78% { opacity: 0.34; }
  100% { opacity: 0; transform: translate3d(0, 100vh, 0); }
}
#${HANDOFF_FX_ID} .ag-bh-corner {
  position: absolute;
  width: 24px;
  height: 24px;
  opacity: 0;
  will-change: transform, opacity;
  transition:
    transform 620ms cubic-bezier(.16, 1, .3, 1),
    opacity 260ms ease;
}
#${HANDOFF_FX_ID} .ag-bh-corner::before,
#${HANDOFF_FX_ID} .ag-bh-corner::after {
  content: '';
  position: absolute;
  background: var(--bh-accent);
  box-shadow: 0 0 10px color-mix(in srgb, var(--bh-accent) 55%, transparent);
}
#${HANDOFF_FX_ID} .ag-bh-tl { top: 14px; left: 14px; transform: translate3d(18px, 18px, 0); }
#${HANDOFF_FX_ID} .ag-bh-tl::before { top: 0; left: 0; width: 22px; height: 1.5px; }
#${HANDOFF_FX_ID} .ag-bh-tl::after { top: 0; left: 0; width: 1.5px; height: 22px; }
#${HANDOFF_FX_ID} .ag-bh-tr { top: 14px; right: 14px; transform: translate3d(-18px, 18px, 0); }
#${HANDOFF_FX_ID} .ag-bh-tr::before { top: 0; right: 0; width: 22px; height: 1.5px; }
#${HANDOFF_FX_ID} .ag-bh-tr::after { top: 0; right: 0; width: 1.5px; height: 22px; }
#${HANDOFF_FX_ID} .ag-bh-bl { bottom: 14px; left: 14px; transform: translate3d(18px, -18px, 0); }
#${HANDOFF_FX_ID} .ag-bh-bl::before { bottom: 0; left: 0; width: 22px; height: 1.5px; }
#${HANDOFF_FX_ID} .ag-bh-bl::after { bottom: 0; left: 0; width: 1.5px; height: 22px; }
#${HANDOFF_FX_ID} .ag-bh-br { bottom: 14px; right: 14px; transform: translate3d(-18px, -18px, 0); }
#${HANDOFF_FX_ID} .ag-bh-br::before { bottom: 0; right: 0; width: 22px; height: 1.5px; }
#${HANDOFF_FX_ID} .ag-bh-br::after { bottom: 0; right: 0; width: 1.5px; height: 22px; }
#${HANDOFF_FX_ID}.ag-bh-go .ag-bh-corner {
  opacity: 0.78;
  transform: translate3d(0, 0, 0);
}
#${HANDOFF_FX_ID}.ag-bh-out .ag-bh-corner {
  opacity: 0;
  transition: opacity 360ms ease;
}
#${HANDOFF_FX_ID} .ag-bh-pill {
  position: absolute;
  right: 22px;
  bottom: 18px;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 4px 10px;
  border-radius: 999px;
  border: 1px solid color-mix(in srgb, var(--bh-accent) 42%, rgba(255, 255, 255, 0.16));
  background: rgba(8, 9, 12, 0.72);
  color: rgba(244, 244, 246, 0.90);
  font: 600 9.5px/1.25 "Cascadia Mono", "JetBrains Mono", Consolas, monospace;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  box-shadow: 0 6px 24px rgba(0, 0, 0, 0.28);
  opacity: 0;
  transform: translate3d(0, 6px, 0);
  will-change: transform, opacity;
  transition:
    opacity 240ms ease,
    transform 340ms cubic-bezier(.16, 1, .3, 1);
}
#${HANDOFF_FX_ID}.ag-bh-light .ag-bh-pill {
  background: rgba(247, 247, 248, 0.88);
  color: rgba(11, 11, 13, 0.86);
  border-color: color-mix(in srgb, var(--bh-accent) 45%, rgba(11, 11, 13, 0.16));
  box-shadow: 0 6px 20px rgba(11, 11, 13, 0.10);
}
#${HANDOFF_FX_ID}.ag-bh-go .ag-bh-pill {
  opacity: 1;
  transform: translate3d(0, 0, 0);
}
#${HANDOFF_FX_ID}.ag-bh-out .ag-bh-pill {
  opacity: 0;
  transform: translate3d(0, -4px, 0);
  transition-duration: 320ms;
}
#${HANDOFF_FX_ID} .ag-bh-dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--bh-accent);
  box-shadow: 0 0 8px var(--bh-accent);
}
#${CARD_ID}.ag-sq-handoff-wake {
  animation: agSqHandoffWake 760ms cubic-bezier(.16, 1, .3, 1);
}
@keyframes agSqHandoffWake {
  0% {
    border-color: color-mix(in srgb, var(--primary, #dc1825) 88%, #ffffff);
    box-shadow: 0 0 0 1px color-mix(in srgb, var(--primary, #dc1825) 45%, transparent), 0 0 22px color-mix(in srgb, var(--primary, #dc1825) 36%, transparent);
  }
  100% {
    border-color: color-mix(in srgb, var(--primary, #38b6ff) 24%, var(--card-border, var(--border, rgba(128,128,128,0.22))));
    box-shadow: 0 2px 10px color-mix(in srgb, var(--primary, #38b6ff) 7%, transparent);
  }
}
@media (prefers-reduced-motion: reduce) {
  #${HANDOFF_FX_ID} .ag-bh-scan { display: none; }
  #${HANDOFF_FX_ID} .ag-bh-corner { transform: none !important; }
  #${CARD_ID}.ag-sq-handoff-wake { animation: none; }
}
`;

    // Minimalist Doraemon 4D Pocket icon (no bell!)
    const POCKET_ICO_SVG =
      '<svg class="ag-sq-pocket-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M3.5 8.5 Q12 10.5 20.5 8.5 C20.5 15.8 16.8 20 12 20 C7.2 20 3.5 15.8 3.5 8.5 Z" fill="currentColor" fill-opacity="0.14"/>' +
      '<path d="M6.2 11.2 C6.5 15.2 8.9 17.5 12 17.5 C15.1 17.5 17.5 15.2 17.8 11.2" stroke-dasharray="2.2 2.2" stroke-width="1.35" opacity="0.78"/>' +
      '<path d="M12 2.5 L12.8 4.7 L15 5.5 L12.8 6.3 L12 8.5 L11.2 6.3 L9 5.5 L11.2 4.7 Z" fill="currentColor" stroke="none"/>' +
      '</svg>';

    // Subtle decorative 4D pocket watermark curve in bottom-right of card
    const POCKET_BG_SVG =
      '<svg class="ag-sq-pocket-bg" viewBox="0 0 64 44" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">' +
      '<path d="M4 6 Q32 12 60 6 C60 28 48 40 32 40 C16 40 4 28 4 6 Z" fill="currentColor" fill-opacity="0.35"/>' +
      '<path d="M10 11 C11 26 20 34 32 34 C44 34 53 26 54 11" stroke-dasharray="4 3"/>' +
      '</svg>';

    // Wandering Earth 2 MOSS (550W) optical lens icon & subtle aperture watermark
    const MOSS_ICO_SVG =
      '<svg class="ag-sq-pocket-ico" viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
      '<circle cx="12" cy="12" r="9.5" fill="#111824" stroke="currentColor" stroke-width="1.6"/>' +
      '<circle cx="12" cy="12" r="6.8" fill="#1b0608" stroke="#5a171c" stroke-width="1"/>' +
      '<circle cx="12" cy="12" r="4.3" fill="#ff3b40"/>' +
      '<circle cx="12" cy="12" r="1.5" fill="#ffe8e8"/>' +
      '<ellipse cx="10.4" cy="10.3" rx="1.6" ry="0.8" transform="rotate(-32 10.4 10.3)" fill="#ffffff" opacity="0.65"/>' +
      '</svg>';

    const MOSS_BG_SVG =
      '<svg class="ag-sq-pocket-bg" viewBox="0 0 64 48" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">' +
      '<circle cx="38" cy="30" r="22" stroke-dasharray="8 5"/>' +
      '<circle cx="38" cy="30" r="14"/>' +
      '<circle cx="38" cy="30" r="5" fill="#ff3b40" fill-opacity="0.55" stroke="none"/>' +
      '</svg>';

    let themeProbeEl = null;
    let lastWe2Active = null;
    let nonWe2StableSince = 0;
    let bootStartedAt = Date.now();
    let handoffFxCleanupTimer = null;
    const BOOT_PREFS_KEY = 'ag_boot_cinema_prefs_v3';
    let bootOverlayCleanup = null;
    let bootPopoverEl = null;
    let bootPopoverOpening = false;
    let bootServerCache = null;

    let bootPrefsCache = null;
    let prefsLoaded = false;
    let prefsDirty = false;
    let prefsHydratePromise = null;
    let diskSaveState = 'idle'; // 'idle' | 'saving' | 'saved' | 'warn'
    let diskSaveText = '自动保存';
    let diskSaveDebounceTimer = null;
    let onSaveStateChange = null;
    let diskLastWe2Active = null;

    function normalizeBootPrefs(raw) {
      const defaults = {
        engine: 'chain',          // 'chain' | 'ueg' | '550c' | 'startup'
        trigger: 'we2',           // 'we2' | 'always' | 'manual'
        c550Mode: 'simple',       // 'simple' | 'full' (in chain mode; standalone 550c defaults to full if chosen)
        c550FullStandalone: true, // keep full terminal when running 550c alone
        c550Scheme: 'amber',      // 'amber' | 'cyan' | 'green' | 'white'
        c550Speed: 1,             // 0.75 | 1 | 1.5 | 2
        operatorName: '',
        startupTheme: 'dark',     // 'dark' | 'light'
        startupSpeed: 1,          // 1 | 1.5 | 2
        crtOverlay: false         // default OFF for clean Swiss minimalist v3.0.0 style (toggleable)
      };
      if (raw && typeof raw === 'object') {
        if (['chain', 'ueg', '550c', 'startup'].includes(raw.engine)) defaults.engine = raw.engine;
        if (['we2', 'always', 'manual'].includes(raw.trigger)) defaults.trigger = raw.trigger;
        if (raw.c550Mode === 'simple' || raw.c550Mode === 'full') defaults.c550Mode = raw.c550Mode;
        if (typeof raw.c550FullStandalone === 'boolean') defaults.c550FullStandalone = raw.c550FullStandalone;
        if (['amber', 'cyan', 'green', 'white'].includes(raw.c550Scheme)) defaults.c550Scheme = raw.c550Scheme;
        if ([0.75, 1, 1.5, 2].includes(Number(raw.c550Speed))) defaults.c550Speed = Number(raw.c550Speed);
        if (typeof raw.operatorName === 'string') defaults.operatorName = raw.operatorName.slice(0, 48);
        if (raw.startupTheme === 'dark' || raw.startupTheme === 'light') defaults.startupTheme = raw.startupTheme;
        if ([1, 1.5, 2].includes(Number(raw.startupSpeed))) defaults.startupSpeed = Number(raw.startupSpeed);
        if (typeof raw.crtOverlay === 'boolean') defaults.crtOverlay = raw.crtOverlay;
      }
      return defaults;
    }

    function setDiskSaveUi(nextState, nextText) {
      diskSaveState = nextState;
      diskSaveText = nextText;
      if (typeof onSaveStateChange === 'function') {
        try { onSaveStateChange(diskSaveState, diskSaveText); } catch {}
      }
    }

    function loadBootPrefs() {
      if (bootPrefsCache) return { ...bootPrefsCache };
      let raw = null;
      try {
        raw = JSON.parse(localStorage.getItem(BOOT_PREFS_KEY) || '{}');
      } catch {}
      bootPrefsCache = normalizeBootPrefs(raw);
      return { ...bootPrefsCache };
    }

    function clampCompactThreshold(v) {
      const n = Math.round(Number(v));
      if (!Number.isFinite(n)) return 80;
      return Math.max(40, Math.min(95, n));
    }

    function buildDiskPrefsPayload(prefs) {
      const normalized = normalizeBootPrefs(prefs || loadBootPrefs());
      return {
        ...normalized,
        cardCollapsed: Boolean(state.collapsed),
        cardShowDetails: Boolean(state.showDetails),
        autoCompactEnabled: Boolean(state.autoCompactEnabled),
        autoCompactThreshold: clampCompactThreshold(state.autoCompactThreshold)
      };
    }

    function flushDiskPrefsNow(payload) {
      if (diskSaveDebounceTimer) {
        clearTimeout(diskSaveDebounceTimer);
        diskSaveDebounceTimer = null;
      }
      return ipcRenderer.invoke('ag-sidebar-quota:save-prefs', payload)
        .then((res) => {
          if (res && res.ok) {
            setDiskSaveUi('saved', '✓ 已保存至本地');
            return true;
          }
          setDiskSaveUi('warn', '未写入磁盘');
          return false;
        })
        .catch(() => {
          setDiskSaveUi('warn', '请运行安装脚本');
          return false;
        });
    }

    function saveBootPrefs(prefs, opts) {
      const normalized = normalizeBootPrefs(prefs);
      bootPrefsCache = normalized;
      prefsDirty = true;
      try {
        localStorage.setItem(BOOT_PREFS_KEY, JSON.stringify(normalized));
      } catch {}
      const payload = buildDiskPrefsPayload(normalized);
      const debounceMs = opts && Number(opts.debounceMs) > 0 ? Number(opts.debounceMs) : 0;
      if (debounceMs > 0) {
        setDiskSaveUi('saving', '保存中…');
        if (diskSaveDebounceTimer) clearTimeout(diskSaveDebounceTimer);
        return new Promise((resolve) => {
          diskSaveDebounceTimer = setTimeout(() => {
            diskSaveDebounceTimer = null;
            flushDiskPrefsNow(payload).then(resolve);
          }, debounceMs);
        });
      }
      setDiskSaveUi('saving', '保存中…');
      return flushDiskPrefsNow(payload);
    }

    function saveCardUiPrefs() {
      try {
        localStorage.setItem(LS_COLLAPSED_KEY, state.collapsed ? '1' : '0');
        localStorage.setItem(LS_EXPANDED_KEY, state.showDetails ? '1' : '0');
        localStorage.setItem(LS_COMPACT_KEY, JSON.stringify({
          autoCompactEnabled: Boolean(state.autoCompactEnabled),
          autoCompactThreshold: clampCompactThreshold(state.autoCompactThreshold)
        }));
      } catch {}
      const payload = buildDiskPrefsPayload(loadBootPrefs());
      ipcRenderer.invoke('ag-sidebar-quota:save-prefs', payload).catch(() => {});
    }

    function applyHydratedDiskPrefs(raw) {
      if (!raw || typeof raw !== 'object' || Object.keys(raw).length === 0) return;
      if (typeof raw.lastWe2Active === 'boolean') {
        diskLastWe2Active = raw.lastWe2Active;
      }
      if (!prefsDirty) {
        bootPrefsCache = normalizeBootPrefs(raw);
        try {
          localStorage.setItem(BOOT_PREFS_KEY, JSON.stringify(bootPrefsCache));
        } catch {}
      }
      let cardChanged = false;
      if (typeof raw.cardCollapsed === 'boolean' && state.collapsed !== raw.cardCollapsed) {
        state.collapsed = raw.cardCollapsed;
        cardChanged = true;
        try { localStorage.setItem(LS_COLLAPSED_KEY, state.collapsed ? '1' : '0'); } catch {}
      }
      if (typeof raw.cardShowDetails === 'boolean' && state.showDetails !== raw.cardShowDetails) {
        state.showDetails = raw.cardShowDetails;
        cardChanged = true;
        try { localStorage.setItem(LS_EXPANDED_KEY, state.showDetails ? '1' : '0'); } catch {}
      }
      if (typeof raw.autoCompactEnabled === 'boolean' && state.autoCompactEnabled !== raw.autoCompactEnabled) {
        state.autoCompactEnabled = raw.autoCompactEnabled;
        cardChanged = true;
      }
      if (raw.autoCompactThreshold !== undefined) {
        const th = clampCompactThreshold(raw.autoCompactThreshold);
        if (state.autoCompactThreshold !== th) {
          state.autoCompactThreshold = th;
          cardChanged = true;
        }
      }
      try {
        localStorage.setItem(LS_COMPACT_KEY, JSON.stringify({
          autoCompactEnabled: Boolean(state.autoCompactEnabled),
          autoCompactThreshold: clampCompactThreshold(state.autoCompactThreshold)
        }));
      } catch {}
      if (cardChanged) {
        const card = document.getElementById(CARD_ID);
        if (card) renderCardContent(card);
      }
      syncWe2CrtVeil();
    }

    function hydrateDiskPrefs() {
      if (prefsHydratePromise) return prefsHydratePromise;
      prefsHydratePromise = ipcRenderer.invoke('ag-sidebar-quota:load-prefs')
        .then((res) => {
          if (res && res.ok) {
            if (res.prefs && typeof res.prefs === 'object') {
              applyHydratedDiskPrefs(res.prefs);
            }
            if (diskSaveState === 'idle') {
              setDiskSaveUi('saved', '已同步本地');
            }
          } else {
            setDiskSaveUi('warn', '本地读取异常');
          }
        })
        .catch(() => {
          if (diskSaveState === 'idle') {
            setDiskSaveUi('warn', '请运行安装脚本');
          }
        })
        .finally(() => {
          prefsLoaded = true;
        });
      return prefsHydratePromise;
    }

    function parseRgbStr(s) {
      const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(String(s || ''));
      return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
    }

    function rgbClose(a, b, tol) {
      if (!a || !b) return false;
      return Math.abs(a[0] - b[0]) <= tol && Math.abs(a[1] - b[1]) <= tol && Math.abs(a[2] - b[2]) <= tol;
    }

    function isWe2LightMode() {
      try {
        const html = document.documentElement;
        if (html.classList.contains('light') || html.getAttribute('data-theme') === 'light') return true;
        if (html.classList.contains('dark') || html.getAttribute('data-theme') === 'dark') return false;
        if (themeProbeEl && themeProbeEl.isConnected) {
          const bg = parseRgbStr(getComputedStyle(themeProbeEl).backgroundColor);
          if (bg) return (0.2126 * bg[0] + 0.7152 * bg[1] + 0.0722 * bg[2]) > 140;
        }
      } catch {}
      return false;
    }

    function isThemePaintReady() {
      try {
        if (!themeProbeEl || !themeProbeEl.isConnected) {
          themeProbeEl = document.createElement('div');
          themeProbeEl.setAttribute('aria-hidden', 'true');
          themeProbeEl.style.cssText = 'position:fixed;left:-9999px;top:-9999px;width:1px;height:1px;visibility:hidden;pointer-events:none;background-color:var(--background);color:var(--primary);';
          (document.documentElement || document.body).appendChild(themeProbeEl);
        }
        const cs = getComputedStyle(themeProbeEl);
        const bgStr = String(cs.backgroundColor || '').trim();
        if (!bgStr || bgStr === 'transparent' || /^rgba\(\s*0\s*,\s*0\s*,\s*0\s*,\s*0\s*\)$/i.test(bgStr)) {
          return false;
        }
        return Boolean(parseRgbStr(bgStr));
      } catch {}
      return false;
    }

    function isWanderingEarth2Theme() {
      try {
        if (!themeProbeEl || !themeProbeEl.isConnected) {
          themeProbeEl = document.createElement('div');
          themeProbeEl.setAttribute('aria-hidden', 'true');
          themeProbeEl.style.cssText = 'position:fixed;left:-9999px;top:-9999px;width:1px;height:1px;visibility:hidden;pointer-events:none;background-color:var(--background);color:var(--primary);';
          (document.documentElement || document.body).appendChild(themeProbeEl);
        }
        const cs = getComputedStyle(themeProbeEl);
        const bg = parseRgbStr(cs.backgroundColor);
        const primary = parseRgbStr(cs.color);
        // WE2 v3.0.0: Pure Black/White + MOSS Crimson Red (BV1bmNYemEX7 Swiss Minimalist)
        if (rgbClose(bg, [5, 5, 6], 4) && rgbClose(primary, [220, 24, 37], 6)) return true;
        if (rgbClose(bg, [247, 247, 248], 4) && rgbClose(primary, [214, 0, 18], 6)) return true;
        // WE2 v2.0.0 & v1.0.0 fallback detection (so detection works before re-applying theme)
        if (rgbClose(bg, [7, 6, 5], 4) && rgbClose(primary, [232, 160, 32], 5)) return true;
        if (rgbClose(bg, [233, 231, 225], 4) && rgbClose(primary, [200, 50, 27], 5)) return true;
        if (rgbClose(bg, [8, 12, 18], 3) && rgbClose(primary, [34, 184, 255], 3)) return true;
        if (rgbClose(bg, [243, 246, 250], 3) && rgbClose(primary, [11, 105, 163], 3)) return true;

        const imgs = document.querySelectorAll('img[src^="data:image/svg+xml"]');
        for (const img of imgs) {
          const src = img.getAttribute('src') || '';
          if (src.includes('we2-moss')) return true;
          try {
            if (decodeURIComponent(src).includes('we2-moss')) return true;
          } catch {}
        }
      } catch {}
      return false;
    }

    function syncWe2CrtVeil() {
      try {
        const we2 = isWanderingEarth2Theme();
        const prefs = loadBootPrefs();
        let veil = document.getElementById(CRT_VEIL_ID);
        if (!we2 || !prefs.crtOverlay) {
          if (veil) veil.remove();
          return;
        }
        ensureStyle();
        if (!veil) {
          veil = document.createElement('div');
          veil.id = CRT_VEIL_ID;
          veil.setAttribute('aria-hidden', 'true');
          veil.innerHTML = '<div class="ag-crt-badge"><span class="ag-crt-dot"></span><span>550W · MOSS</span></div>';
          (document.body || document.documentElement).appendChild(veil);
        }
        veil.classList.toggle('ag-crt-light', isWe2LightMode());
      } catch {}
    }

    function getDefaultOperatorName(prefs) {
      const custom = String((prefs && prefs.operatorName) || '').trim();
      if (custom) return custom;
      const planName = state.data && state.data.plan && state.data.plan.name;
      if (planName && String(planName).trim()) return String(planName).trim().slice(0, 32);
      return '刘培强';
    }

    function shouldAutoPlayBoot(prefs) {
      if (prefs.trigger === 'manual') return false;
      if (prefs.trigger === 'always') return true;
      return isWanderingEarth2Theme();
    }

    function build550cUrl(baseUrl, prefs, isChain) {
      const p = new URLSearchParams();
      const mode = isChain ? prefs.c550Mode : (prefs.c550FullStandalone ? 'full' : prefs.c550Mode);
      p.set('mode', mode);
      p.set('scheme', prefs.c550Scheme);
      p.set('speed', String(prefs.c550Speed));
      if (isChain) p.set('chain', '1');
      return `${baseUrl}/550c/index.html?${p.toString()}`;
    }

    function buildUegUrl(baseUrl, prefs) {
      const p = new URLSearchParams();
      const op = getDefaultOperatorName(prefs);
      p.set('name', op);
      p.set('scope', 'Antigravity · 550W / 550C 终端');
      p.set('issuer', 'UEG 联合政府 · 身份管理局');
      p.set('valid', '本次会话 · 随登出失效');
      p.set('level', 'LEVEL 5 · 最高授权');
      p.set('audio', '0');
      return `${baseUrl}/ueg/ueg.html?${p.toString()}`;
    }

    function buildStartupUrl(baseUrl, prefs) {
      const p = new URLSearchParams();
      const op = getDefaultOperatorName(prefs);
      p.set('theme', prefs.startupTheme);
      p.set('speed', String(prefs.startupSpeed));
      p.set('identity', op);
      p.set('sound', '1');
      p.set('brand', isWanderingEarth2Theme() ? 'moss' : 'antigravity');
      return `${baseUrl}/startup/index.html?${p.toString()}`;
    }

    function createCustomBgmPlayer(bgmUrl, targetGain) {
      let ctx = null;
      let gainNode = null;
      let srcNode = null;
      let stopped = false;
      let baseGain = Number.isFinite(targetGain) ? targetGain : 0.65;

      const start = async () => {
        try {
          const resp = await fetch(bgmUrl, { cache: 'no-store' });
          if (!resp.ok || stopped) return;
          const arr = await resp.arrayBuffer();
          if (stopped) return;
          const AudioCtx = window.AudioContext || window.webkitAudioContext;
          if (!AudioCtx) return;
          ctx = new AudioCtx();
          if (ctx.state === 'suspended') {
            ctx.resume().catch(() => {});
          }
          const audioBuf = await ctx.decodeAudioData(arr);
          if (stopped) return;
          gainNode = ctx.createGain();
          gainNode.gain.setValueAtTime(0.001, ctx.currentTime);
          gainNode.gain.linearRampToValueAtTime(baseGain, ctx.currentTime + 0.6);
          gainNode.connect(ctx.destination);
          srcNode = ctx.createBufferSource();
          srcNode.buffer = audioBuf;
          srcNode.loop = true;
          srcNode.connect(gainNode);
          srcNode.start(0);
        } catch {}
      };

      const duck = (isDucked) => {
        if (!ctx || !gainNode || stopped) return;
        try {
          const target = isDucked ? 0.22 : baseGain;
          gainNode.gain.cancelScheduledValues(ctx.currentTime);
          gainNode.gain.setValueAtTime(gainNode.gain.value, ctx.currentTime);
          gainNode.gain.linearRampToValueAtTime(target, ctx.currentTime + 0.24);
        } catch {}
      };

      const fadeOutAndStop = (fadeMs) => {
        if (stopped) return;
        stopped = true;
        const dur = Math.max(0.12, (Number(fadeMs) || 350) / 1000);
        try {
          if (ctx && gainNode) {
            gainNode.gain.cancelScheduledValues(ctx.currentTime);
            gainNode.gain.setValueAtTime(gainNode.gain.value, ctx.currentTime);
            gainNode.gain.linearRampToValueAtTime(0.0001, ctx.currentTime + dur);
          }
        } catch {}
        setTimeout(() => {
          try { if (srcNode) srcNode.stop(); } catch {}
          try { if (ctx) ctx.close(); } catch {}
          srcNode = null;
          gainNode = null;
          ctx = null;
        }, Math.round(dur * 1000) + 120);
      };

      const resume = () => {
        try {
          if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
        } catch {}
      };

      start();
      return { duck, resume, fadeOutAndStop };
    }

    function syncDiskWe2Flag(we2Active) {
      const val = Boolean(we2Active);
      if (diskLastWe2Active === val) return;
      diskLastWe2Active = val;
      try {
        ipcRenderer.invoke('ag-sidebar-quota:save-prefs', { lastWe2Active: val }).catch(() => {});
      } catch {}
    }

    function triggerWorkspaceHandoffFx(payload) {
      try {
        // Only run visual arrival choreography in primary Hub workspace view
        if (!document.body) return;
        if (!document.getElementById(CARD_ID) && (window.innerWidth || 0) < 480) return;
        ensureStyle();
        if (handoffFxCleanupTimer) {
          clearTimeout(handoffFxCleanupTimer);
          handoffFxCleanupTimer = null;
        }
        const prev = document.getElementById(HANDOFF_FX_ID);
        if (prev) prev.remove();

        const p = payload && typeof payload === 'object' ? payload : {};
        const isLight = isWe2LightMode();
        const opName = String(p.operatorName || loadBootPrefs().operatorName || '').trim().slice(0, 20);
        const label = p.isWe2 === false
          ? (opName ? `ANTIGRAVITY // LINK ONLINE · ${opName}` : 'ANTIGRAVITY // INTERFACE ONLINE')
          : (opName ? `550W // LINK ONLINE · ${opName}` : '550W (MOSS) // INTERFACE ONLINE');

        const fx = document.createElement('div');
        fx.id = HANDOFF_FX_ID;
        fx.setAttribute('aria-hidden', 'true');
        if (isLight) fx.classList.add('ag-bh-light');
        if (p.engine === '550c' && p.scheme === 'amber') {
          fx.style.setProperty('--bh-accent', isLight ? '#d60012' : '#e8a020');
        } else if (p.engine === '550c' && p.scheme === 'cyan') {
          fx.style.setProperty('--bh-accent', '#4fd1c5');
        } else if (p.engine === '550c' && p.scheme === 'green') {
          fx.style.setProperty('--bh-accent', '#9ab830');
        }
        fx.innerHTML =
          '<div class="ag-bh-veil"></div>' +
          '<div class="ag-bh-scan"></div>' +
          '<div class="ag-bh-corner ag-bh-tl"></div>' +
          '<div class="ag-bh-corner ag-bh-tr"></div>' +
          '<div class="ag-bh-corner ag-bh-bl"></div>' +
          '<div class="ag-bh-corner ag-bh-br"></div>' +
          `<div class="ag-bh-pill"><span class="ag-bh-dot"></span><span>${escHtml(label)}</span></div>`;
        document.body.appendChild(fx);

        const card = document.getElementById(CARD_ID);
        if (card) {
          card.classList.remove('ag-sq-handoff-wake');
          void card.offsetWidth;
          card.classList.add('ag-sq-handoff-wake');
          setTimeout(() => { try { card.classList.remove('ag-sq-handoff-wake'); } catch {} }, 820);
        }

        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            if (fx.isConnected) fx.classList.add('ag-bh-go');
          });
        });

        setTimeout(() => {
          if (fx.isConnected) fx.classList.add('ag-bh-out');
        }, 760);

        handoffFxCleanupTimer = setTimeout(() => {
          handoffFxCleanupTimer = null;
          try { fx.remove(); } catch {}
        }, 1220);
      } catch {}
    }

    async function playBootCinema(opts) {
      if (!prefsLoaded) {
        await hydrateDiskPrefs();
      }
      const prefs = loadBootPrefs();
      const engine = (opts && opts.engine) || prefs.engine;
      const isForced = Boolean(opts && opts.force);
      const source = String((opts && opts.source) || (isForced ? 'manual' : 'auto'));
      if (bootOverlayCleanup) {
        if (!isForced) return;
        bootOverlayCleanup(true);
      }
      closeBootPopover();

      // Prefer native isolated WebContentsView in main process (separate renderer = locked 60fps, zero UI flash)
      try {
        const nativeRes = await ipcRenderer.invoke('ag-sidebar-quota:play-boot-native', {
          engine,
          prefs,
          isWe2: isWanderingEarth2Theme(),
          force: isForced,
          source
        });
        if (nativeRes && nativeRes.ok) return;
      } catch {}

      let srv;
      try {
        srv = await ipcRenderer.invoke('ag-sidebar-quota:get-boot-server');
      } catch (err) {
        return;
      }
      if (!srv || !srv.ok || !srv.baseUrl) return;
      bootServerCache = srv;

      const baseUrl = srv.baseUrl;
      const isChain = engine === 'chain';
      const schemeBg = {
        amber: '#050403',
        green: '#010601',
        cyan: '#010608',
        white: '#010101'
      };
      const initialBg =
        engine === 'startup'
          ? (prefs.startupTheme === 'light' ? '#e5e3df' : '#000000')
          : (engine === 'ueg' ? '#05060a' : (schemeBg[prefs.c550Scheme] || '#050403'));

      const host = document.createElement('div');
      host.id = BOOT_HOST_ID;
      host.style.cssText =
        'position:fixed;inset:0;z-index:2147483000;overflow:hidden;opacity:1;' +
        `background:${initialBg};transition:opacity 420ms cubic-bezier(.4,0,.2,1);-webkit-app-region:no-drag;`;
      (document.body || document.documentElement).appendChild(host);

      const bgm = srv.hasCustomBgm
        ? createCustomBgmPlayer(`${baseUrl}/custom/bgm`, 0.62)
        : createCustomBgmPlayer(`${baseUrl}/sfx/cinema-bed.wav`, 0.24);
      let disposed = false;
      let uegDissolved = false;
      let skipped = false;
      let activeFrame = null;
      let uegFrame = null;
      let loadWatchdog = null;
      let chainRevealTimer = null;

      function clearTimers() {
        if (loadWatchdog) { clearTimeout(loadWatchdog); loadWatchdog = null; }
        if (chainRevealTimer) { clearTimeout(chainRevealTimer); chainRevealTimer = null; }
      }

      function focusFrame(fr) {
        try {
          if (fr && fr.contentWindow) fr.contentWindow.focus();
        } catch {}
      }

      function makeIframe(src, colorScheme, zIndex) {
        const fr = document.createElement('iframe');
        fr.setAttribute('allow', 'autoplay');
        fr.setAttribute('allowtransparency', 'true');
        fr.setAttribute('title', 'Boot Animation');
        fr.style.cssText =
          `position:absolute;inset:0;width:100%;height:100%;border:0;display:block;z-index:${zIndex};` +
          `background:transparent;color-scheme:${colorScheme};opacity:1;transition:opacity 240ms ease;`;
        fr.src = src;
        return fr;
      }

      function finish(wasSkipped) {
        if (disposed) return;
        disposed = true;
        clearTimers();
        window.removeEventListener('message', onMessage);
        document.removeEventListener('keydown', onKeyDown, true);
        if (bootOverlayCleanup === finish) bootOverlayCleanup = null;
        if (bgm) {
          bgm.fadeOutAndStop(wasSkipped ? 320 : 2200);
        }
        if (uegDissolved && !wasSkipped) {
          host.style.transition = 'opacity 160ms ease';
          host.style.opacity = '0';
          setTimeout(() => { try { host.remove(); } catch {} }, 180);
          return;
        }
        if (!wasSkipped) {
          triggerWorkspaceHandoffFx({
            engine,
            scheme: prefs.c550Scheme,
            operatorName: prefs.operatorName || '',
            isWe2: isWanderingEarth2Theme()
          });
        }
        host.style.transition = 'opacity 520ms cubic-bezier(.22,1,.36,1)';
        host.style.opacity = '0';
        setTimeout(() => { try { host.remove(); } catch {} }, 560);
      }

      bootOverlayCleanup = finish;

      function onKeyDown(e) {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          skipped = true;
          finish(true);
        }
      }
      document.addEventListener('keydown', onKeyDown, true);

      function startUegFrame(crossfadeFromFrame) {
        if (disposed || uegFrame) return;
        const fr = makeIframe(buildUegUrl(baseUrl, prefs), 'dark', crossfadeFromFrame ? 1 : 2);
        uegFrame = fr;
        activeFrame = fr;
        let revealed = false;

        const reveal = () => {
          if (revealed || disposed) return;
          revealed = true;
          if (chainRevealTimer) { clearTimeout(chainRevealTimer); chainRevealTimer = null; }
          if (loadWatchdog) { clearTimeout(loadWatchdog); loadWatchdog = null; }
          if (crossfadeFromFrame) {
            crossfadeFromFrame.style.opacity = '0';
            setTimeout(() => {
              try { crossfadeFromFrame.remove(); } catch {}
              focusFrame(fr);
            }, 260);
          } else {
            focusFrame(fr);
          }
        };

        fr.addEventListener('load', reveal, { once: true });
        fr.addEventListener('error', () => finish(true), { once: true });
        host.appendChild(fr);
        if (crossfadeFromFrame) {
          chainRevealTimer = setTimeout(reveal, 1200);
        } else {
          loadWatchdog = setTimeout(() => { if (!revealed) finish(true); }, 4500);
        }
      }

      function onMessage(ev) {
        if (disposed) return;
        const d = ev.data;
        if (d === 'ag-550c:skip' || d === 'ag-startup:skip' || d === 'ueg:skip') {
          skipped = true;
          finish(true);
          return;
        }
        if (d === 'ag-550c:fade-start') {
          finish(false);
          return;
        }
        if (d === 'ag-startup:fade-start') {
          host.style.background = 'transparent';
          if (activeFrame) activeFrame.style.background = 'transparent';
          return;
        }
        if (d === 'ag-550c:chain-ready') {
          if (skipped || !isChain) { finish(true); return; }
          host.style.background = '#050506';
          startUegFrame(activeFrame);
          return;
        }
        if (d === 'ag-550c:done' || d === 'ag-startup:done' || d === 'ueg:done') {
          finish(skipped);
          return;
        }
        if (d === 'ueg:finale-ready') {
          host.style.background = 'transparent';
          if (uegFrame) {
            uegFrame.style.background = 'transparent';
            uegFrame.style.colorScheme = 'dark';
          }
          return;
        }
        if (d === 'ueg:dissolve-start') {
          uegDissolved = true;
          host.style.background = 'transparent';
          host.style.pointerEvents = 'none';
          if (uegFrame) {
            uegFrame.style.background = 'transparent';
            uegFrame.style.colorScheme = 'dark';
          }
          return;
        }
        if (d === 'ueg:voice-start') {
          if (bgm) bgm.duck(true);
          return;
        }
        if (d === 'ueg:voice-end') {
          if (bgm) bgm.duck(false);
          return;
        }
        if (d === 'ueg:gesture') {
          if (bgm) bgm.resume();
          return;
        }
      }
      window.addEventListener('message', onMessage);

      // Mount initial engine frame
      if (engine === 'ueg') {
        startUegFrame(null);
      } else if (engine === 'startup') {
        const cs = prefs.startupTheme === 'light' ? 'light' : 'dark';
        const fr = makeIframe(buildStartupUrl(baseUrl, prefs), cs, 2);
        activeFrame = fr;
        let loaded = false;
        fr.addEventListener('load', () => {
          loaded = true;
          if (loadWatchdog) { clearTimeout(loadWatchdog); loadWatchdog = null; }
          focusFrame(fr);
        }, { once: true });
        fr.addEventListener('error', () => finish(true), { once: true });
        host.appendChild(fr);
        loadWatchdog = setTimeout(() => { if (!loaded) finish(true); }, 4500);
      } else {
        // '550c' or 'chain'
        const fr = makeIframe(build550cUrl(baseUrl, prefs, isChain), 'dark', 2);
        activeFrame = fr;
        let loaded = false;
        fr.addEventListener('load', () => {
          loaded = true;
          if (loadWatchdog) { clearTimeout(loadWatchdog); loadWatchdog = null; }
          focusFrame(fr);
        }, { once: true });
        fr.addEventListener('error', () => finish(true), { once: true });
        host.appendChild(fr);
        loadWatchdog = setTimeout(() => { if (!loaded) finish(true); }, 4500);
      }
    }

    function closeBootPopover() {
      onSaveStateChange = null;
      if (bootPopoverEl) {
        try { bootPopoverEl.remove(); } catch {}
        bootPopoverEl = null;
      }
      document.removeEventListener('mousedown', onPopoverOutside, true);
      document.removeEventListener('keydown', onPopoverKey, true);
    }

    function onPopoverOutside(e) {
      if (!bootPopoverEl) return;
      if (bootPopoverEl.contains(e.target)) return;
      const btn = e.target && e.target.closest ? e.target.closest('[data-ag-sq="boot-menu"]') : null;
      if (btn) return;
      closeBootPopover();
    }

    function onPopoverKey(e) {
      if (e.key === 'Escape' && bootPopoverEl) {
        e.stopPropagation();
        closeBootPopover();
      }
    }

    async function openBootPopover(anchorEl) {
      if (bootPopoverEl) {
        closeBootPopover();
        return;
      }
      if (bootPopoverOpening) return;
      bootPopoverOpening = true;
      try {
        ensureStyle();
        if (!prefsLoaded) {
          await hydrateDiskPrefs();
        }
        let srvInfo = bootServerCache;
        if (!srvInfo) {
          try {
            srvInfo = await ipcRenderer.invoke('ag-sidebar-quota:get-boot-server');
            if (srvInfo && srvInfo.ok) {
              bootServerCache = srvInfo;
              if (!prefsDirty && srvInfo.prefs && typeof srvInfo.prefs === 'object') {
                applyHydratedDiskPrefs(srvInfo.prefs);
              }
            }
          } catch {}
        }
        if (bootPopoverEl) return;

        const prefs = loadBootPrefs();
        const pop = document.createElement('div');
        pop.id = BOOT_POPOVER_ID;
        const rect = anchorEl ? anchorEl.getBoundingClientRect() : { left: 16, bottom: window.innerHeight - 180, top: window.innerHeight - 200 };
        const popLeft = Math.max(10, Math.min(window.innerWidth - 312, rect.left - 8));
        const popBottom = Math.max(16, window.innerHeight - rect.top + 8);
        pop.style.left = `${popLeft}px`;
        pop.style.bottom = `${popBottom}px`;

        function segHtml(key, items, current) {
          return `<div class="ag-bp-seg">` +
            items.map((it) =>
              `<button type="button" class="ag-bp-chip ${String(current) === String(it.v) ? 'on' : ''}" data-bp-k="${key}" data-bp-v="${escHtml(String(it.v))}">${escHtml(it.label)}</button>`
            ).join('') +
            `</div>`;
        }

        function badgeClassFor(st) {
          if (st === 'saved') return 'saved';
          if (st === 'warn') return 'warn';
          return '';
        }

        function syncSaveBadgeDom(st, txt) {
          const badge = pop.querySelector('[data-bp-save-badge]');
          if (!badge) return;
          badge.className = `ag-bp-save-badge ${badgeClassFor(st)}`.trim();
          badge.textContent = txt;
        }

        onSaveStateChange = syncSaveBadgeDom;

        function renderPopover() {
          const show550 = prefs.engine === 'chain' || prefs.engine === '550c';
          const showSta = prefs.engine === 'startup';
          const audioBadge = srvInfo && srvInfo.ok
            ? (srvInfo.hasCustomBgm
                ? '纯动画一镜到底 · 已加载自定义 BGM · 选项自动保存至本地'
                : '纯动画一镜到底（已关闭语音）· 选项自动永久保存至本地')
            : '未连接本地动画服务';

          pop.innerHTML =
            `<div class="ag-bp-head">` +
              `<span>开机动画 · 一镜到底</span>` +
              `<span class="ag-bp-head-right">` +
                `<span class="ag-bp-save-badge ${badgeClassFor(diskSaveState)}" data-bp-save-badge>${escHtml(diskSaveText)}</span>` +
                `<button type="button" class="ag-bp-close" data-bp-act="close" title="关闭">×</button>` +
              `</span>` +
            `</div>` +
            `<div class="ag-bp-group">` +
              `<div class="ag-bp-label">动画引擎</div>` +
              `<div class="ag-bp-grid2">` +
                [
                  { v: 'chain', label: '550C + UEG 一镜到底' },
                  { v: 'ueg', label: 'UEG 一镜到底' },
                  { v: '550c', label: '550C 原版终端' },
                  { v: 'startup', label: '极简档案一镜到底' }
                ].map((it) =>
                  `<button type="button" class="ag-bp-chip ${prefs.engine === it.v ? 'on' : ''}" data-bp-k="engine" data-bp-v="${it.v}">${it.label}</button>`
                ).join('') +
              `</div>` +
            `</div>` +
            `<div class="ag-bp-row">` +
              `<span class="ag-bp-label">触发时机</span>` +
              segHtml('trigger', [
                { v: 'we2', label: '流浪地球2' },
                { v: 'always', label: '每次启动' },
                { v: 'manual', label: '仅手动' }
              ], prefs.trigger) +
            `</div>` +
            (show550
              ? `<div class="ag-bp-row">` +
                  `<span class="ag-bp-label">550C 配色</span>` +
                  segHtml('c550Scheme', [
                    { v: 'amber', label: '琥珀' },
                    { v: 'cyan', label: '冰青' },
                    { v: 'green', label: '磷绿' },
                    { v: 'white', label: '冷白' }
                  ], prefs.c550Scheme) +
                `</div>` +
                `<div class="ag-bp-row">` +
                  `<span class="ag-bp-label">${prefs.engine === 'chain' ? '连播片头' : '550C 模式'}</span>` +
                  segHtml(prefs.engine === 'chain' ? 'c550Mode' : 'c550FullStandalone',
                    prefs.engine === 'chain'
                      ? [{ v: 'simple', label: 'Logo 简版' }, { v: 'full', label: '完整终端' }]
                      : [{ v: 'true', label: '完整终端' }, { v: 'false', label: 'Logo 简版' }],
                    prefs.engine === 'chain' ? prefs.c550Mode : String(prefs.c550FullStandalone)) +
                `</div>` +
                `<div class="ag-bp-row">` +
                  `<span class="ag-bp-label">550C 倍速</span>` +
                  segHtml('c550Speed', [
                    { v: '0.75', label: '0.75×' },
                    { v: '1', label: '1×' },
                    { v: '1.5', label: '1.5×' },
                    { v: '2', label: '2×' }
                  ], prefs.c550Speed) +
                `</div>`
              : '') +
            (showSta
              ? `<div class="ag-bp-row">` +
                  `<span class="ag-bp-label">档案底色</span>` +
                  segHtml('startupTheme', [
                    { v: 'dark', label: '深黑' },
                    { v: 'light', label: '暖白' }
                  ], prefs.startupTheme) +
                `</div>` +
                `<div class="ag-bp-row">` +
                  `<span class="ag-bp-label">播放倍速</span>` +
                  segHtml('startupSpeed', [
                    { v: '1', label: '1×' },
                    { v: '1.5', label: '1.5×' },
                    { v: '2', label: '2×' }
                  ], prefs.startupSpeed) +
                `</div>`
              : '') +
            `<div class="ag-bp-row">` +
              `<span class="ag-bp-label">550C 屏幕质感</span>` +
              segHtml('crtOverlay', [
                { v: 'true', label: '开启' },
                { v: 'false', label: '关闭' }
              ], String(prefs.crtOverlay)) +
            `</div>` +
            `<div class="ag-bp-row">` +
              `<span class="ag-bp-label">操作员名称</span>` +
              `<input class="ag-bp-input" type="text" data-bp-input="operatorName" placeholder="${escHtml(getDefaultOperatorName({ operatorName: '' }))}" value="${escHtml(prefs.operatorName)}"/>` +
            `</div>` +
            `<div class="ag-bp-status">${escHtml(audioBadge)}</div>` +
            `<div class="ag-bp-foot">` +
              `<button type="button" class="ag-bp-btn" data-bp-act="open-audio">自定义 BGM</button>` +
              `<button type="button" class="ag-bp-btn" data-bp-act="save-close">保存设置</button>` +
              `<button type="button" class="ag-bp-btn primary" data-bp-act="preview">立即预览</button>` +
            `</div>` +
            `<div class="ag-bp-hint">快捷键 Ctrl+Alt+M 重播 · Esc 跳过</div>`;
        }

        renderPopover();
        pop.addEventListener('click', (e) => {
          const chip = e.target.closest('[data-bp-k]');
          if (chip) {
            const k = chip.getAttribute('data-bp-k');
            const v = chip.getAttribute('data-bp-v');
            if (k === 'c550Speed' || k === 'startupSpeed') prefs[k] = Number(v);
            else if (k === 'c550FullStandalone' || k === 'crtOverlay') prefs[k] = v === 'true';
            else prefs[k] = v;
            saveBootPrefs(prefs);
            if (k === 'crtOverlay') syncWe2CrtVeil();
            renderPopover();
            return;
          }
          const actEl = e.target.closest('[data-bp-act]');
          if (!actEl) return;
          const act = actEl.getAttribute('data-bp-act');
          if (act === 'close') {
            closeBootPopover();
          } else if (act === 'save-close') {
            saveBootPrefs(prefs).finally(() => closeBootPopover());
          } else if (act === 'preview') {
            saveBootPrefs(prefs).finally(() => {
              closeBootPopover();
              playBootCinema({ force: true });
            });
          } else if (act === 'open-audio') {
            ipcRenderer.invoke('ag-sidebar-quota:open-custom-audio-dir').catch(() => {});
          }
        });
        pop.addEventListener('input', (e) => {
          const inp = e.target.closest('[data-bp-input="operatorName"]');
          if (!inp) return;
          prefs.operatorName = String(inp.value || '').slice(0, 48);
          saveBootPrefs(prefs, { debounceMs: 250 });
        });

        (document.body || document.documentElement).appendChild(pop);
        bootPopoverEl = pop;
        setTimeout(() => {
          document.addEventListener('mousedown', onPopoverOutside, true);
          document.addEventListener('keydown', onPopoverKey, true);
        }, 0);
      } finally {
        bootPopoverOpening = false;
      }
    }

    function checkThemeTransitionForMoss() {
      const paintReady = isThemePaintReady();
      if (!paintReady) return;
      const we2Active = isWanderingEarth2Theme();
      syncWe2CrtVeil();
      const elapsedSinceBoot = Date.now() - bootStartedAt;
      // Avoid writing a false `lastWe2Active: false` to disk while Antigravity is still hydrating plugin themes
      if (prefsLoaded && (we2Active || elapsedSinceBoot > 6000 || diskLastWe2Active !== true)) {
        syncDiskWe2Flag(we2Active);
      }
      if (!we2Active) {
        if (!nonWe2StableSince) nonWe2StableSince = Date.now();
      }
      if (lastWe2Active === null) {
        lastWe2Active = we2Active;
        return;
      }
      if (we2Active !== lastWe2Active) {
        const wasActive = lastWe2Active;
        lastWe2Active = we2Active;
        if (we2Active || elapsedSinceBoot > 6000 || diskLastWe2Active !== true) {
          syncDiskWe2Flag(we2Active);
        }
        // Re-render sidebar card immediately so icon/watermark swaps live
        const card = document.getElementById(CARD_ID);
        if (card) renderCardContent(card);
        // Only play boot animation on a genuine live switch from a stable non-WE2 theme INTO WE2
        // (well after initial cold-launch theme hydration has settled).
        if (!wasActive && we2Active) {
          const stableNonWe2Ms = nonWe2StableSince ? (Date.now() - nonWe2StableSince) : 0;
          nonWe2StableSince = 0;
          if (elapsedSinceBoot > 12000 && stableNonWe2Ms >= 1500) {
            const prefs = loadBootPrefs();
            if (prefs.trigger !== 'manual') {
              let bootBusy = false;
              try {
                const st = ipcRenderer.sendSync('ag-sidebar-quota:get-cold-boot-status-sync');
                if (st && st.active) bootBusy = true;
              } catch {}
              if (!bootBusy) {
                playBootCinema({ force: false, source: 'theme-switch' });
              }
            }
          }
        }
      }
    }

    const PLAY_ICO_SVG =
      '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<polygon points="6 4 20 12 6 20 6 4"/></svg>';

    const REFRESH_SVG =
      '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M21 12a9 9 0 1 1-2.64-6.36"/><polyline points="21 3 21 9 15 9"/></svg>';

    const CHEVRON_DOWN_SVG =
      '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<polyline points="6 9 12 15 18 9"/></svg>';

    const CHEVRON_RIGHT_SVG =
      '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<polyline points="9 6 15 12 9 18"/></svg>';

    function escHtml(s) {
      return String(s || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }

    function fmtPct(v) {
      const n = Number(v);
      if (!Number.isFinite(n)) return '--';
      if (n >= 99.95) return '100%';
      return `${n.toFixed(1)}%`;
    }

    function fmtCountdownZh(resetAtMs) {
      const ms = Number(resetAtMs);
      if (!Number.isFinite(ms) || ms <= 0) return '';
      const diff = ms - Date.now();
      if (diff <= 0) return '即将刷新';
      const totalMin = Math.floor(diff / 60000);
      const days = Math.floor(totalMin / 1440);
      const hours = Math.floor((totalMin % 1440) / 60);
      const mins = totalMin % 60;
      if (days > 0) return `${days}天${hours}时`;
      if (hours > 0) return `${hours}时${mins}分`;
      return `${Math.max(1, mins)}分钟`;
    }

    function levelClass(pct, isWeekly) {
      const n = Number(pct);
      if (!Number.isFinite(n)) return isWeekly ? 'weekly' : '';
      if (n < 15) return 'low';
      if (n < 35) return 'warn';
      return isWeekly ? 'weekly' : '';
    }

    function ensureStyle() {
      if (document.getElementById(STYLE_ID)) return;
      const st = document.createElement('style');
      st.id = STYLE_ID;
      st.textContent = CSS;
      (document.head || document.documentElement).appendChild(st);
    }

    function findSidebarAndAnchor() {
      const vh = window.innerHeight || 800;
      const seedEl =
        document.querySelector('[data-testid="new-conversation-button"]') ||
        document.querySelector('[data-testid="conversation-row-sidebar"]') ||
        document.querySelector('[data-testid="project-group"]') ||
        document.querySelector('aside, nav');

      let sidebar = null;
      if (seedEl) {
        let cur = seedEl;
        while (cur && cur !== document.body && cur !== document.documentElement) {
          const r = cur.getBoundingClientRect();
          if (r.left <= 28 && r.width >= 140 && r.width <= 460 && r.height >= vh * 0.55) {
            sidebar = cur;
            const cs = getComputedStyle(cur);
            if (cs.display === 'flex' && cs.flexDirection === 'column') {
              const parent = cur.parentElement;
              if (parent && parent !== document.body) {
                const pr = parent.getBoundingClientRect();
                if (pr.width > 480) break;
              }
            }
          }
          cur = cur.parentElement;
        }
      }
      if (!sidebar) return null;

      const sRect = sidebar.getBoundingClientRect();
      if (sRect.width < 140 || sRect.height < vh * 0.45) {
        return { sidebar, collapsedSidebar: true, anchorParent: null, insertBefore: null };
      }

      const candidates = Array.from(sidebar.querySelectorAll('button, a, [role="button"]'));
      let settingsBtn = null;
      for (let i = candidates.length - 1; i >= 0; i--) {
        const el = candidates[i];
        if (el.closest(`#${CARD_ID}`)) continue;
        const r = el.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0) continue;
        if (r.bottom < sRect.bottom - 200) continue;
        const tid = (el.getAttribute('data-testid') || '').toLowerCase();
        const aria = (el.getAttribute('aria-label') || '').trim();
        const title = (el.getAttribute('title') || '').trim();
        const href = (el.getAttribute('href') || '').toLowerCase();
        const txt = (el.textContent || '').replace(/\s+/g, ' ').trim();
        const isMatch =
          tid.includes('setting') ||
          href.includes('/settings') ||
          /^(settings|设置|偏好设置|preferences)$/i.test(aria) ||
          /^(settings|设置|偏好设置|preferences)$/i.test(title) ||
          /^(settings|设置)$/i.test(txt);
        if (isMatch) {
          settingsBtn = el;
          break;
        }
      }

      if (settingsBtn) {
        let anchor = settingsBtn;
        for (let depth = 0; depth < 3; depth++) {
          const p = anchor.parentElement;
          if (!p || p === sidebar) break;
          const pStyle = getComputedStyle(p);
          const pRect = p.getBoundingClientRect();
          const isHorizontalRow = pStyle.display.includes('flex') && pStyle.flexDirection === 'row' && pRect.height <= 68;
          const isSingleWrapper = p.children.length === 1 && pRect.height <= 68;
          if (isHorizontalRow || isSingleWrapper) {
            anchor = p;
          } else {
            break;
          }
        }
        if (anchor.parentElement && sidebar.contains(anchor.parentElement)) {
          return {
            sidebar,
            collapsedSidebar: false,
            anchorParent: anchor.parentElement,
            insertBefore: anchor
          };
        }
      }

      const directChildren = Array.from(sidebar.children).filter(
        (c) => c.id !== CARD_ID && c.getBoundingClientRect().height > 0
      );
      const lastChild = directChildren[directChildren.length - 1] || null;
      return {
        sidebar,
        collapsedSidebar: false,
        anchorParent: sidebar,
        insertBefore: lastChild
      };
    }

    function fmtTokensShort(n) {
      const v = Number(n);
      if (!Number.isFinite(v) || v <= 0) return '0';
      if (v >= 1000000) return `${(v / 1000000).toFixed(v >= 10000000 ? 1 : 2)}M`;
      if (v >= 1000) return `${Math.round(v / 1000)}K`;
      return String(Math.round(v));
    }

    function ctxLevelClass(pct, thresh) {
      const n = Number(pct);
      if (!Number.isFinite(n)) return 'ctx';
      if (n >= 90) return 'low';
      if (n >= Math.max(40, Number(thresh) || 80)) return 'warn';
      return 'ctx';
    }

    function showPreloadToast(text, isWarn) {
      try {
        const old = document.getElementById('ag-sq-toast');
        if (old) old.remove();
        const el = document.createElement('div');
        el.id = 'ag-sq-toast';
        el.textContent = String(text || '');
        el.style.cssText = [
          'position:fixed',
          'left:50%',
          'bottom:84px',
          'transform:translateX(-50%)',
          'z-index:2147483647',
          'padding:6px 14px',
          'border-radius:999px',
          'font-size:12px',
          'font-weight:600',
          'pointer-events:none',
          'background:color-mix(in srgb, var(--card, #111827) 94%, #000)',
          'color:var(--foreground, #eef3f8)',
          `border:1px solid ${isWarn ? 'var(--warning, #f59e0b)' : 'var(--primary, #38b6ff)'}`,
          'box-shadow:0 8px 24px rgba(0,0,0,0.32)',
          'backdrop-filter:blur(16px)'
        ].join(';');
        (document.body || document.documentElement).appendChild(el);
        setTimeout(() => { try { el.remove(); } catch {} }, 2400);
      } catch {}
    }

    function renderCardContent(card) {
      if (state.draggingThreshold) return;
      const payload = state.data;
      const groups = payload && Array.isArray(payload.groups) ? payload.groups : [];
      const plan = payload && payload.plan ? payload.plan : null;
      const primaryGroup = groups.find((g) => g.key === 'gemini') || groups[0] || null;
      const otherGroups = primaryGroup ? groups.filter((g) => g !== primaryGroup) : [];
      const we2 = isWanderingEarth2Theme();
      const headIco = we2 ? MOSS_ICO_SVG : POCKET_ICO_SVG;
      const bgWatermark = we2 ? MOSS_BG_SVG : POCKET_BG_SVG;

      const b5 = primaryGroup && (primaryGroup.buckets.find((b) => b.window === '5h') || primaryGroup.buckets[0]);
      const bW = primaryGroup && primaryGroup.buckets.find((b) => b.window === 'weekly');

      const ctx = state.context && state.context.hasConversation && state.context.conversationId === state.activeConvId
        ? state.context
        : null;
      const thresh = clampCompactThreshold(state.autoCompactThreshold);
      const autoOn = Boolean(state.autoCompactEnabled);
      const ctxPct = ctx ? Number(ctx.contextPct || 0) : 0;
      const ctxCls = ctxLevelClass(ctxPct, thresh);
      const oneShotHere = Boolean(state.oneShotPending && (!state.oneShotConvId || state.oneShotConvId === state.activeConvId));

      card.classList.toggle('ag-sq-collapsed', state.collapsed);

      const miniParts = [];
      if (primaryGroup) {
        miniParts.push(`5h ${b5 ? fmtPct(b5.remainingPct) : '--'}`);
        if (ctx) miniParts.push(`上下文 ${Math.round(ctxPct)}%`);
        else if (bW) miniParts.push(`周 ${fmtPct(bW.remainingPct)}`);
      }
      const miniText = miniParts.length
        ? miniParts.join(' · ')
        : (state.loading ? '同步中…' : '模型额度');

      if (state.collapsed) {
        const nextCollapsedHtml =
          `<div class="ag-sq-head">` +
            `<div class="ag-sq-title-wrap" data-ag-sq="toggle-collapse" title="${we2 ? '展开 550W 额度卡片' : '展开百宝袋额度卡片'}">` +
              `${headIco}` +
              `<span class="ag-sq-summary-mini">${escHtml(miniText)}</span>` +
            `</div>` +
            `<div class="ag-sq-actions">` +
              `<button type="button" class="ag-sq-icon-btn" data-ag-sq="boot-menu" title="开机动画设置 / 预览 (Ctrl+Alt+M)">${PLAY_ICO_SVG}</button>` +
              `<button type="button" class="ag-sq-icon-btn ${state.loading ? 'spinning' : ''}" data-ag-sq="refresh" title="刷新额度与上下文">${REFRESH_SVG}</button>` +
              `<button type="button" class="ag-sq-icon-btn" data-ag-sq="toggle-collapse" title="展开">${CHEVRON_RIGHT_SVG}</button>` +
            `</div>` +
          `</div>`;
        if (card.__agLastHtml !== nextCollapsedHtml) {
          card.__agLastHtml = nextCollapsedHtml;
          card.innerHTML = nextCollapsedHtml;
        }
        return;
      }

      const compBtnLabel = state.compactSubmitting
        ? '压缩中'
        : (oneShotHere ? '待压缩' : '压缩');
      const compBtnCls = oneShotHere ? 'pending' : '';
      const compBtnTitle = oneShotHere
        ? '已预约本轮回复结束后自动压缩（点击取消）'
        : '立即执行 /compact 压缩上下文（回复中点击则预约本轮结束自动压缩）';
      const autoBtnLabel = autoOn ? `自动 ${thresh}%` : '自动关';
      const autoBtnTitle = autoOn
        ? `上下文 ≥ ${thresh}% 时对话结束自动压缩（点击关闭，拖动下方圆点调阈值）`
        : `点击开启自动压缩（当前阈值 ${thresh}%，拖动下方圆点可调）`;

      let ctxSubLeft = '新建 / 未选对话';
      if (ctx) {
        const tokText = `${fmtTokensShort(ctx.contextTokens)} / ${fmtTokensShort(ctx.maxContextTokens)}`;
        if (oneShotHere) {
          ctxSubLeft = '已预约本轮结束压缩';
        } else if (state.composer && state.composer.hasQueuedCompact) {
          ctxSubLeft = '队列中已有 /compact';
        } else if (ctx.hasPendingCompact) {
          ctxSubLeft = '正在压缩上下文…';
        } else if (ctx.activeSubagents > 0) {
          ctxSubLeft = `${tokText} · 子代理(${ctx.activeSubagents})`;
        } else if (ctx.compacted) {
          ctxSubLeft = `已压缩 · ${tokText}`;
        } else if (ctx.completedCompactCount > 0) {
          ctxSubLeft = `${tokText} · 已压${ctx.completedCompactCount}次`;
        } else {
          ctxSubLeft = tokText;
        }
      }
      const ctxTitleTip = ctx
        ? `当前上下文 ${fmtTokensShort(ctx.contextTokens)} / ${fmtTokensShort(ctx.maxContextTokens)} (${ctxPct.toFixed(1)}%) · 拖动进度条圆点可调整自动压缩阈值 (40%–95%)`
        : '左右拖动进度条圆点可设置自动压缩阈值 (40%–95%)';

      const ctxSectionHtml =
        `<div class="ag-sq-ctx">` +
          `<div class="ag-sq-row">` +
            `<span class="ag-sq-label" title="${escHtml(ctxTitleTip)}">` +
              `<span class="ag-sq-dot ctx ${ctxCls === 'ctx' ? '' : ctxCls}"></span>` +
              `<span>上下文</span>` +
              `<span style="font-variant-numeric:tabular-nums;color:var(--muted-foreground,#8e98a8);font-weight:700">${ctx ? escHtml(`${Math.round(ctxPct)}%`) : '--'}</span>` +
            `</span>` +
            `<span class="ag-sq-ctx-btns">` +
              `<button type="button" class="ag-sq-pill-btn ${compBtnCls}" data-ag-sq="compact-now" ${(!state.activeConvId || state.compactSubmitting) ? 'disabled' : ''} title="${escHtml(compBtnTitle)}">${escHtml(compBtnLabel)}</button>` +
              `<button type="button" class="ag-sq-pill-btn ${autoOn ? 'on' : ''}" data-ag-sq="toggle-auto-compact" data-ag-sq-auto-btn title="${escHtml(autoBtnTitle)}">${escHtml(autoBtnLabel)}</button>` +
            `</span>` +
          `</div>` +
          `<div class="ag-sq-ctx-meter ${autoOn ? 'auto-on' : ''}" data-ag-sq-meter="1" title="左右拖动圆点设置自动压缩阈值（40%–95%）">` +
            `<div class="ag-sq-ctx-track"><div class="ag-sq-fill ${ctxCls}" style="width:${Math.max(0, Math.min(100, ctxPct))}%"></div></div>` +
            `<div class="ag-sq-th-line" data-ag-sq-th-line style="left:${thresh}%"></div>` +
            `<div class="ag-sq-th-knob" data-ag-sq-th-knob style="left:${thresh}%"></div>` +
          `</div>` +
          `<div class="ag-sq-ctx-sub">` +
            `<span class="ag-sq-ctx-status" title="${escHtml(ctxSubLeft)}">${escHtml(ctxSubLeft)}</span>` +
            `<span data-ag-sq-th-label>${autoOn ? `≥<b>${thresh}%</b> 自动压` : `阈值 <b>${thresh}%</b>`}</span>` +
          `</div>` +
        `</div>`;

      let quotaHtml = '';
      if (!primaryGroup) {
        quotaHtml = `<div class="ag-sq-empty">${state.loading ? (we2 ? '正在接入 550W 量子节点…' : '正在从百宝袋读取额度…') : escHtml((payload && payload.error) || '暂未获取到额度数据')}</div>`;
      } else {
        const pct5 = b5 ? b5.remainingPct : 0;
        const cd5 = b5 ? fmtCountdownZh(b5.resetAtMs) : '';
        const cls5 = levelClass(pct5, false);

        const pctW = bW ? bW.remainingPct : 0;
        const cdW = bW ? fmtCountdownZh(bW.resetAtMs) : '';
        const clsW = levelClass(pctW, true);

        const extraRows = [];
        if (state.showDetails) {
          for (const g of otherGroups) {
            const o5 = g.buckets.find((b) => b.window === '5h') || g.buckets[0];
            const oW = g.buckets.find((b) => b.window === 'weekly');
            extraRows.push(
              `<div class="ag-sq-extra-row">` +
                `<span>${escHtml(g.label)}</span>` +
                `<span>5h ${escHtml(o5 ? fmtPct(o5.remainingPct) : '--')} · 周 ${escHtml(oW ? fmtPct(oW.remainingPct) : '--')}</span>` +
              `</div>`
            );
          }
          if (plan || state.lastFetchAt) {
            extraRows.push(
              `<div class="ag-sq-extra-row">` +
                `<span class="ag-sq-email">${escHtml((plan && (plan.planName || plan.email)) || 'Antigravity')}</span>` +
                `<span>${state.lastFetchAt ? new Date(state.lastFetchAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}</span>` +
              `</div>`
            );
          }
        }

        quotaHtml =
          `<div class="ag-sq-metric" data-ag-sq="toggle-details" title="点击展开/收起其他模型与账号信息">` +
            `<div class="ag-sq-row">` +
              `<span class="ag-sq-label"><span class="ag-sq-dot"></span><span>5小时额度</span></span>` +
              `<span class="ag-sq-val">` +
                `<span>${escHtml(fmtPct(pct5))}</span>` +
                `<span class="ag-sq-reset-pill">${cd5 ? escHtml(cd5) : '满额'}</span>` +
              `</span>` +
            `</div>` +
            `<div class="ag-sq-track"><div class="ag-sq-fill ${cls5}" style="width:${Math.max(0, Math.min(100, pct5))}%"></div></div>` +
          `</div>` +
          (bW
            ? `<div class="ag-sq-metric" data-ag-sq="toggle-details" title="点击展开/收起其他模型与账号信息">` +
                `<div class="ag-sq-row">` +
                  `<span class="ag-sq-label"><span class="ag-sq-dot weekly"></span><span>周额度</span></span>` +
                  `<span class="ag-sq-val">` +
                    `<span>${escHtml(fmtPct(pctW))}</span>` +
                    `<span class="ag-sq-reset-pill">${cdW ? escHtml(cdW) : '满额'}</span>` +
                  `</span>` +
                `</div>` +
                `<div class="ag-sq-track"><div class="ag-sq-fill ${clsW}" style="width:${Math.max(0, Math.min(100, pctW))}%"></div></div>` +
              `</div>`
            : '') +
          (extraRows.length ? `<div class="ag-sq-extra">${extraRows.join('')}</div>` : '');
      }

      const bodyHtml = `<div class="ag-sq-body">${quotaHtml}${ctxSectionHtml}</div>`;

      const nextHtml =
        `${bgWatermark}` +
        `<div class="ag-sq-head">` +
          `<div class="ag-sq-title-wrap" data-ag-sq="toggle-details" title="点击展开/收起 Claude 等更多额度">` +
            `${headIco}` +
            `<span class="ag-sq-title">模型额度</span>` +
            (we2 ? `<span class="ag-sq-badge">550W</span>` : (primaryGroup ? `<span class="ag-sq-badge">${escHtml(primaryGroup.label)}</span>` : '')) +
          `</div>` +
          `<div class="ag-sq-actions">` +
            `<button type="button" class="ag-sq-icon-btn" data-ag-sq="boot-menu" title="开机动画设置 / 预览 (Ctrl+Alt+M)">${PLAY_ICO_SVG}</button>` +
            `<button type="button" class="ag-sq-icon-btn ${state.loading ? 'spinning' : ''}" data-ag-sq="refresh" title="立即刷新额度与上下文">${REFRESH_SVG}</button>` +
            `<button type="button" class="ag-sq-icon-btn" data-ag-sq="toggle-collapse" title="折叠为单行">${CHEVRON_DOWN_SVG}</button>` +
          `</div>` +
        `</div>` +
        bodyHtml;
      if (card.__agLastHtml !== nextHtml) {
        card.__agLastHtml = nextHtml;
        card.innerHTML = nextHtml;
      }
    }

    function getOrCreateCard() {
      let card = document.getElementById(CARD_ID);
      if (!card) {
        card = document.createElement('div');
        card.id = CARD_ID;
        card.setAttribute('data-ag-sidebar-quota', 'true');
        card.addEventListener('click', (e) => {
          const btn = e.target && e.target.closest ? e.target.closest('[data-ag-sq]') : null;
          if (!btn) return;
          e.stopPropagation();
          const act = btn.getAttribute('data-ag-sq');
          if (act === 'refresh') {
            refreshQuota(true);
            refreshActiveContext(true);
          } else if (act === 'boot-menu') {
            openBootPopover(card);
          } else if (act === 'toggle-collapse') {
            state.collapsed = !state.collapsed;
            saveCardUiPrefs();
            renderCardContent(card);
          } else if (act === 'toggle-details') {
            state.showDetails = !state.showDetails;
            saveCardUiPrefs();
            renderCardContent(card);
          } else if (act === 'compact-now') {
            void triggerCompactContext({ auto: false });
          } else if (act === 'toggle-auto-compact') {
            state.autoCompactEnabled = !state.autoCompactEnabled;
            saveCardUiPrefs();
            renderCardContent(card);
            showPreloadToast(
              state.autoCompactEnabled
                ? `已开启自动压缩：上下文 ≥ ${state.autoCompactThreshold}% 时对话结束自动 /compact`
                : '已关闭自动压缩上下文'
            );
            if (state.autoCompactEnabled) {
              scheduleAutoCompactCheck(1200);
            } else {
              clearAutoCompactTimer('auto');
            }
          }
        });

        // Interactive threshold slider drag directly on the context progress bar (40% - 95%)
        card.addEventListener('pointerdown', (e) => {
          if (e.button !== 0) return;
          const meter = e.target && e.target.closest ? e.target.closest('[data-ag-sq-meter]') : null;
          if (!meter) return;
          e.preventDefault();
          e.stopPropagation();
          state.draggingThreshold = true;
          meter.classList.add('dragging');
          try { meter.setPointerCapture(e.pointerId); } catch {}

          const calcPct = (clientX) => {
            const r = meter.getBoundingClientRect();
            const norm = (clientX - r.left) / Math.max(1, r.width);
            return clampCompactThreshold(Math.round(norm * 100));
          };

          const updateDragVisual = (val) => {
            state.autoCompactThreshold = val;
            const line = meter.querySelector('[data-ag-sq-th-line]');
            const knob = meter.querySelector('[data-ag-sq-th-knob]');
            const autoBtn = card.querySelector('[data-ag-sq-auto-btn]');
            const thLbl = card.querySelector('[data-ag-sq-th-label]');
            if (line) line.style.left = `${val}%`;
            if (knob) knob.style.left = `${val}%`;
            if (autoBtn && state.autoCompactEnabled) autoBtn.textContent = `自动 ${val}%`;
            if (thLbl) thLbl.innerHTML = state.autoCompactEnabled ? `≥<b>${val}%</b> 自动压` : `阈值 <b>${val}%</b>`;
          };

          updateDragVisual(calcPct(e.clientX));

          const onMove = (ev) => {
            if (!state.draggingThreshold) return;
            updateDragVisual(calcPct(ev.clientX));
          };
          const onUp = (ev) => {
            if (!state.draggingThreshold) return;
            state.draggingThreshold = false;
            meter.classList.remove('dragging');
            try { meter.releasePointerCapture(ev.pointerId); } catch {}
            window.removeEventListener('pointermove', onMove, true);
            window.removeEventListener('pointerup', onUp, true);
            window.removeEventListener('pointercancel', onUp, true);

            const finalVal = calcPct(ev.clientX);
            state.autoCompactThreshold = finalVal;
            if (!state.autoCompactEnabled) {
              state.autoCompactEnabled = true;
            }
            saveCardUiPrefs();
            renderCardContent(card);
            showPreloadToast(`已设置上下文 ≥ ${finalVal}% 时对话结束自动压缩`);
            scheduleAutoCompactCheck(1400);
          };

          window.addEventListener('pointermove', onMove, true);
          window.addEventListener('pointerup', onUp, true);
          window.addEventListener('pointercancel', onUp, true);
        });
      }
      return card;
    }

    function mountCard() {
      ensureStyle();
      const target = findSidebarAndAnchor();
      const existing = document.getElementById(CARD_ID);
      if (!target) {
        if (existing) existing.style.display = 'none';
        return;
      }
      if (target.collapsedSidebar || !target.anchorParent) {
        if (existing) existing.style.display = 'none';
        return;
      }
      const card = getOrCreateCard();
      card.style.display = '';
      if (
        card.parentElement !== target.anchorParent ||
        (target.insertBefore && card.nextElementSibling !== target.insertBefore)
      ) {
        try {
          if (target.insertBefore && target.insertBefore.parentElement === target.anchorParent) {
            target.anchorParent.insertBefore(card, target.insertBefore);
          } else {
            target.anchorParent.appendChild(card);
          }
        } catch {}
      }
      renderCardContent(card);
    }

    async function refreshQuota(force) {
      if (state.loading && !force) return;
      state.loading = true;
      const existing = document.getElementById(CARD_ID);
      if (existing) renderCardContent(existing);
      try {
        const res = await ipcRenderer.invoke('ag-sidebar-quota:get', { force: Boolean(force) });
        if (res && typeof res === 'object') {
          state.data = res;
          if (res.ok) state.lastFetchAt = res.fetchedAtMs || Date.now();
        }
      } catch (err) {
        state.data = { ok: false, error: (err && err.message) || 'IPC 失败', groups: [] };
      } finally {
        state.loading = false;
        const card = document.getElementById(CARD_ID);
        if (card) renderCardContent(card);
      }
    }

    // ===== Main-World Starlight Liquid Glass Model & Effort Picker (React Fiber Direct Integration) =====
    // Runs in page main world via webFrame.executeJavaScript so __reactFiber$ and setSelectedModel work accurately.
    function starlightPickerMainWorld() {
      if (window.__AG_DORA_STARLIGHT_PICKER__) return;
      window.__AG_DORA_STARLIGHT_PICKER__ = true;

      const TIER_ORDER = ['off', 'minimal', 'low', 'medium', 'high', 'extra', 'extra high', 'xhigh', 'max', 'ultra'];
      const TIER_RE = /^(.*?)\s*\((off|minimal|low|medium|high|extra\s+high|extra|xhigh|max|ultra)(?:\s+thinking)?\)$/i;
      const BARE_TIER_RE = /^(.*?)\s+(off|minimal|low|medium|high|extra\s+high|extra|xhigh|max|ultra)\s*$/i;
      const MODEL_ID_TIER_RE = /-(off|minimal|low|medium|high|xhigh|max|ultra)$/i;

      const formatTierZh = (tier) => {
        const k = String(tier || '').toLowerCase().trim();
        if (k === 'xhigh' || k === 'extra' || k === 'extra high') return '极高';
        if (k === 'max') return '最高';
        if (k === 'ultra') return '极致';
        if (k === 'high') return '高';
        if (k === 'medium') return '中';
        if (k === 'low') return '低';
        if (k === 'minimal') return '极简';
        if (k === 'off') return '关闭';
        return tier ? tier.charAt(0).toUpperCase() + tier.slice(1) : '标准';
      };

      const tierRank = (tier) => {
        const idx = TIER_ORDER.indexOf(String(tier || '').toLowerCase().trim());
        return idx === -1 ? 50 : idx;
      };

      const modelAccentColor = (name) => {
        const n = String(name || '').toLowerCase();
        if (n.includes('neon')) return '#38bdf8';
        if (n.includes('helium')) return '#818cf8';
        if (n.includes('hydrogen')) return '#0ea5e9';
        if (n.includes('carbon')) return '#34d399';
        if (n.includes('claude')) return '#fb923c';
        return '#60a5fa';
      };

      const isDarkMode = () => {
        const html = document.documentElement;
        if (html.classList.contains('dark') || html.getAttribute('data-theme') === 'dark') return true;
        if (html.classList.contains('light') || html.getAttribute('data-theme') === 'light') return false;
        try {
          const bg = getComputedStyle(document.body).backgroundColor || '';
          const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(bg);
          if (m) {
            const lum = 0.2126 * Number(m[1]) + 0.7152 * Number(m[2]) + 0.0722 * Number(m[3]);
            return lum < 128;
          }
        } catch {}
        return true;
      };

      const readThemeVars = () => {
        const cs = getComputedStyle(document.documentElement);
        const get = (k, fb) => (cs.getPropertyValue(k) || '').trim() || fb;
        const dark = isDarkMode();
        return {
          dark,
          primary: get('--primary', dark ? '#38b6ff' : '#006eb8'),
          fg: get('--foreground', dark ? '#e8f3ff' : '#12263a'),
          muted: get('--muted-foreground', dark ? '#94a8c4' : '#52718c'),
          card: get('--card', dark ? '#132136' : '#ffffff'),
          bg: get('--background', dark ? '#0c1524' : '#f5faff'),
          border: get('--border', dark ? 'rgba(125,211,252,0.22)' : 'rgba(0,119,200,0.22)')
        };
      };

      const readPickerState = (trigger) => {
        if (!trigger) return null;
        const key = Object.keys(trigger).find((k) => k.startsWith('__reactFiber$'));
        let fiber = key && trigger[key];
        if (!fiber) return null;
        if (fiber.alternate) {
          let root = fiber;
          while (root.return) root = root.return;
          if (root.stateNode && root.stateNode.current && root !== root.stateNode.current) {
            fiber = fiber.alternate;
          }
        }

        let selector = null;
        let legacyProvider = null;
        let conversationId = '';
        let plannerPreference;

        for (let node = fiber; node; node = node.return) {
          const props = node.memoizedProps;
          if (!props || typeof props !== 'object') continue;
          if (!conversationId && 'conversationId' in props && typeof props.conversationId === 'string') {
            conversationId = props.conversationId;
          }
          const cand = props.value && typeof props.value === 'object' ? props.value : props;
          if (!selector && typeof cand.setSelectedModel === 'function' && cand.selectedModel && Array.isArray(cand.modelOptions)) {
            selector = cand;
          }
          if (selector && selector.orchestratorPick && plannerPreference === undefined && props.value && typeof props.value.getState === 'function') {
            try {
              const st = props.value.getState();
              if (st && typeof st.getPrefValue === 'function') {
                plannerPreference = st.getPrefValue('orchestratorModel');
              }
            } catch {}
          }
          if (
            !legacyProvider &&
            props.value &&
            typeof props.value.getModelConfigForConversation === 'function' &&
            typeof props.value.setModelConfigByLabelForConversation === 'function'
          ) {
            legacyProvider = props.value;
          }
        }

        const usable = (list) => {
          const map = new Map();
          for (const opt of list || []) {
            if (!opt || opt.disabled || opt.isDisabled || opt.isAvailable === false || opt.isHidden) continue;
            if (typeof opt.label !== 'string' || !opt.label.trim()) continue;
            if (!map.has(opt.label)) map.set(opt.label, opt);
          }
          return map;
        };

        const buildFamilies = (byLabel, skipOrchestrator) => {
          const isOrch = (opt) => /^(gemini-pro-coordinator|gemini-pro-orchestrator(?:-.+)?)$/.test((opt && opt.modelId) || '');
          const famMap = new Map();
          for (const [label, opt] of byLabel) {
            if (skipOrchestrator && isOrch(opt)) continue;
            const mParen = TIER_RE.exec(label);
            const mId = MODEL_ID_TIER_RE.exec(String((opt && opt.modelId) || ''));
            const mBare = !mParen ? BARE_TIER_RE.exec(label) : null;
            const famName = mParen
              ? mParen[1].trim()
              : (mBare && (mId || byLabel.has(`${mBare[1].trim()} (High)`) || byLabel.has(`${mBare[1].trim()} (Medium)`))
                  ? mBare[1].trim()
                  : (mBare && mId ? mBare[1].trim() : label));
            const tier = mParen ? mParen[2].trim() : (mId ? mId[1].trim() : (mBare ? mBare[2].trim() : null));
            if (!famMap.has(famName)) famMap.set(famName, { name: famName, tiers: [] });
            famMap.get(famName).tiers.push({ label, tier, opt });
          }
          for (const fam of famMap.values()) {
            fam.tiers.sort((a, b) => tierRank(a.tier) - tierRank(b.tier));
          }
          return [...famMap.values()];
        };

        if (selector) {
          const byLabel = usable(selector.modelOptions);
          let selected = (selector.selectedModel && selector.selectedModel.label) || '';
          if (!byLabel.has(selected)) return null;
          const selectedOpt = byLabel.get(selected);
          const isOrch = (opt) => /^(gemini-pro-coordinator|gemini-pro-orchestrator(?:-.+)?)$/.test((opt && opt.modelId) || '');
          const orchRoot = [...byLabel.values()].find((opt) => isOrch(opt));
          const pick = selector.orchestratorPick;
          const plannerOpts = Array.isArray(selector.orchestratorPlanners) ? usable(selector.orchestratorPlanners) : new Map();

          let orchestrator = null;
          if (orchRoot && pick && typeof pick.select === 'function' && plannerOpts.size && !(selector.bestOfNConfig && selector.bestOfNConfig.isBestOfNEnabled)) {
            const defaultPlanner =
              [...plannerOpts.values()].find((o) => o.value === plannerPreference) ||
              (selector.orchestratorDefaultPlanner && plannerOpts.get(selector.orchestratorDefaultPlanner.label));
            const currentPlanner = [...plannerOpts.values()].find((o) => o.value === pick.model) || defaultPlanner;
            const active = isOrch(selectedOpt);
            const plannerByLabel = new Map();
            for (const o of plannerOpts.values()) plannerByLabel.set(o.label, o);
            if (active && currentPlanner) selected = currentPlanner.label;
            orchestrator = {
              active,
              supported: true,
              canToggleFor(label) {
                return plannerByLabel.has(label);
              },
              toggle(currentLabel) {
                if (active) {
                  const standalone = byLabel.get(currentLabel);
                  if (standalone) return selector.setSelectedModel(standalone);
                } else {
                  const targetPlanner = plannerByLabel.get(currentLabel) || currentPlanner || defaultPlanner;
                  if (targetPlanner) {
                    pick.select(defaultPlanner && targetPlanner.value === defaultPlanner.value ? 0 : targetPlanner.value);
                    return selector.setSelectedModel(orchRoot);
                  }
                }
              },
              choosePlanner(label) {
                const p = plannerByLabel.get(label);
                if (p) {
                  pick.select(defaultPlanner && p.value === defaultPlanner.value ? 0 : p.value);
                  return selector.setSelectedModel(orchRoot);
                }
              }
            };
          }

          const families = buildFamilies(byLabel, Boolean(orchestrator));
          return {
            families,
            selected,
            orchestrator,
            choose(label) {
              if (orchestrator && orchestrator.active && orchestrator.canToggleFor(label)) {
                return orchestrator.choosePlanner(label);
              }
              const opt = byLabel.get(label);
              if (opt) return selector.setSelectedModel(opt);
            }
          };
        }

        if (legacyProvider && conversationId) {
          const byLabel = usable(legacyProvider.visibleModelConfigs);
          const curCfg = legacyProvider.getModelConfigForConversation(conversationId);
          const selected = (curCfg && curCfg.label) || '';
          if (!byLabel.has(selected)) return null;
          return {
            families: buildFamilies(byLabel, false),
            selected,
            orchestrator: null,
            choose(label) {
              return legacyProvider.setModelConfigByLabelForConversation(label, conversationId, false);
            }
          };
        }
        return null;
      };

      let popoverHost = null;
      let allowNativeUntil = 0;
      let suppressClickUntil = 0;
      let currentReposition = null;

      const closePopover = () => {
        if (popoverHost) {
          popoverHost.remove();
          popoverHost = null;
        }
        currentReposition = null;
        document.removeEventListener('pointerdown', onOutsideDown, true);
        document.removeEventListener('keydown', onEscDown, true);
        window.removeEventListener('resize', onWinResize);
      };

      const onOutsideDown = (ev) => {
        if (!popoverHost) return;
        const path = typeof ev.composedPath === 'function' ? ev.composedPath() : [];
        if (ev.target === popoverHost || popoverHost.contains(ev.target) || path.includes(popoverHost)) return;
        if (ev.target instanceof Element && ev.target.closest('button[data-testid="model-selector-trigger"]')) return;
        closePopover();
      };

      const onEscDown = (ev) => {
        if (ev.key === 'Escape') closePopover();
      };

      const onWinResize = () => {
        if (currentReposition) currentReposition();
      };

      const showMiniToast = (text) => {
        try {
          const old = document.getElementById('ag-dora-toast');
          if (old) old.remove();
          const t = readThemeVars();
          const el = document.createElement('div');
          el.id = 'ag-dora-toast';
          el.textContent = text;
          el.style.cssText = [
            'position:fixed',
            'left:50%',
            'bottom:86px',
            'transform:translateX(-50%)',
            'z-index:2147483647',
            'padding:6px 14px',
            'border-radius:999px',
            'font-size:12px',
            'font-weight:600',
            'pointer-events:none',
            `background:${t.dark ? 'rgba(14,24,42,0.92)' : 'rgba(255,255,255,0.94)'}`,
            `color:${t.fg}`,
            `border:1px solid ${t.primary}`,
            'box-shadow:0 8px 24px rgba(0,0,0,0.28)',
            'backdrop-filter:blur(16px)'
          ].join(';');
          document.body.appendChild(el);
          setTimeout(() => { try { el.remove(); } catch {} }, 1800);
        } catch {}
      };

      const openStarlightPopover = (trigger) => {
        if (popoverHost) {
          closePopover();
          return;
        }
        if (trigger.getAttribute('aria-expanded') === 'true') {
          document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        }
        const pickerState = readPickerState(trigger);
        if (!pickerState || !pickerState.families.length) return;

        const findCurrent = () => {
          for (const fam of pickerState.families) {
            const idx = fam.tiers.findIndex((t) => t.label === pickerState.selected);
            if (idx !== -1) return { fam, idx };
          }
          return { fam: pickerState.families[0], idx: 0 };
        };

        let { fam: activeFam, idx: activeIdx } = findCurrent();
        let listOpen = false;
        let previewIdx = activeIdx;

        popoverHost = document.createElement('div');
        popoverHost.id = 'ag-dora-starlight-host';
        popoverHost.style.cssText = 'position:fixed;inset:0;z-index:2147483646;pointer-events:none;';
        const shadow = popoverHost.attachShadow({ mode: 'open' });
        const tv = readThemeVars();
        const dark = tv.dark;
        const primary = tv.primary;

        const style = document.createElement('style');
        style.textContent = `
          * { box-sizing: border-box; }
          @keyframes starDrift {
            0% { background-position: 0 0, 12px 4px, 24px -4px, 6px 8px, 18px -2px, 0% 50%; }
            50% { background-position: 22px -3px, 34px 7px, 10px 5px, 28px -3px, 36px 4px, 100% 50%; }
            100% { background-position: 44px 0, 56px 4px, 24px -4px, 50px 8px, 58px -2px, 0% 50%; }
          }
          @keyframes cardIn {
            from { opacity: 0; transform: translateY(6px) scale(0.97); }
            to { opacity: 1; transform: translateY(0) scale(1); }
          }
          .card {
            position: fixed;
            width: 274px;
            max-width: calc(100vw - 20px);
            pointer-events: auto;
            border-radius: 20px;
            padding: 12px 14px 12px;
            overflow: hidden;
            font-family: system-ui, -apple-system, "Segoe UI", "Microsoft YaHei", sans-serif;
            background: ${dark
              ? `radial-gradient(circle at 100% 0%, color-mix(in srgb, ${primary} 16%, transparent) 0%, transparent 56%), linear-gradient(145deg, rgba(20,32,54,0.86), rgba(11,20,36,0.82))`
              : `radial-gradient(circle at 100% 0%, color-mix(in srgb, ${primary} 12%, transparent) 0%, transparent 56%), linear-gradient(145deg, rgba(255,255,255,0.92), rgba(238,247,255,0.86))`};
            border: 1px solid ${dark
              ? `color-mix(in srgb, ${primary} 34%, rgba(255,255,255,0.16))`
              : `color-mix(in srgb, ${primary} 28%, rgba(255,255,255,0.85))`};
            box-shadow: ${dark
              ? `0 20px 48px rgba(0,0,0,0.52), inset 0 1px 0 rgba(255,255,255,0.22), 0 0 24px color-mix(in srgb, ${primary} 14%, transparent)`
              : `0 16px 38px rgba(0,80,150,0.16), inset 0 1.5px 1px rgba(255,255,255,0.96)`};
            backdrop-filter: blur(26px) saturate(190%);
            -webkit-backdrop-filter: blur(26px) saturate(190%);
            color: ${tv.fg};
            animation: cardIn 140ms cubic-bezier(.16,1,.3,1);
            user-select: none;
          }
          .card::before {
            content: '';
            position: absolute;
            top: 0;
            left: 18px;
            right: 18px;
            height: 2px;
            border-radius: 0 0 999px 999px;
            background: linear-gradient(90deg, transparent, ${primary}, #7dd3fc, transparent);
            opacity: 0.85;
            pointer-events: none;
          }
          .top-row {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 6px;
            margin-bottom: 10px;
          }
          .icon-btn {
            position: relative;
            width: 28px;
            height: 28px;
            border-radius: 9px;
            border: 1px solid ${dark ? 'rgba(255,255,255,0.10)' : 'rgba(0,110,184,0.14)'};
            background: ${dark ? 'rgba(255,255,255,0.07)' : 'rgba(0,110,184,0.06)'};
            color: ${tv.muted};
            display: grid;
            place-items: center;
            cursor: pointer;
            transition: all .16s ease;
            flex-shrink: 0;
            padding: 0;
          }
          .icon-btn:hover {
            background: color-mix(in srgb, ${primary} 22%, transparent);
            border-color: color-mix(in srgb, ${primary} 48%, transparent);
            color: ${dark ? '#e8f3ff' : primary};
          }
          .icon-btn.active {
            background: linear-gradient(135deg, color-mix(in srgb, ${primary} 34%, transparent), rgba(124,58,237,0.34));
            border-color: ${primary};
            color: ${dark ? '#e0f2fe' : primary};
            box-shadow: 0 0 12px color-mix(in srgb, ${primary} 36%, transparent);
          }
          .icon-btn.disabled { opacity: 0.36; cursor: default; }
          .bolt-tip {
            position: absolute;
            left: -4px;
            bottom: calc(100% + 8px);
            padding: 5px 9px;
            border-radius: 10px;
            background: ${dark ? 'rgba(14,24,42,0.95)' : 'rgba(255,255,255,0.96)'};
            border: 1px solid color-mix(in srgb, ${primary} 30%, transparent);
            box-shadow: 0 8px 20px rgba(0,0,0,0.2);
            color: ${tv.fg};
            font-size: 11px;
            line-height: 1.35;
            white-space: nowrap;
            pointer-events: none;
            opacity: 0;
            transform: translateY(3px);
            transition: opacity .14s ease, transform .14s ease;
            z-index: 10;
          }
          .bolt-tip b { display: block; font-weight: 600; color: ${primary}; }
          .icon-btn:hover .bolt-tip { opacity: 1; transform: translateY(0); }
          .center-btn {
            flex: 1;
            min-width: 0;
            border: 0;
            background: transparent;
            cursor: pointer;
            text-align: center;
            padding: 2px 4px;
            border-radius: 9px;
            transition: background .14s ease;
          }
          .center-btn:hover { background: color-mix(in srgb, ${primary} 10%, transparent); }
          .tier-title {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 4px;
            font-size: 14.5px;
            font-weight: 700;
            letter-spacing: 0.01em;
            line-height: 1.2;
            background: linear-gradient(90deg, ${dark ? '#7dd3fc, #38b6ff, #a78bfa' : '#006eb8, #0095e8, #4f46e5'});
            -webkit-background-clip: text;
            -webkit-text-fill-color: transparent;
          }
          .model-sub {
            font-size: 11px;
            line-height: 1.25;
            color: ${tv.muted};
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            margin-top: 2px;
          }
          .slider-shell {
            position: relative;
            height: 22px;
            border-radius: 999px;
            background: ${dark ? 'rgba(8, 16, 30, 0.78)' : 'rgba(0, 110, 184, 0.11)'};
            box-shadow: inset 0 1px 3px ${dark ? 'rgba(0,0,0,0.52)' : 'rgba(0,80,150,0.14)'};
            cursor: pointer;
            touch-action: none;
            overflow: hidden;
          }
          .slider-fill {
            position: absolute;
            left: 0;
            top: 0;
            bottom: 0;
            border-radius: 999px;
            background-image:
              radial-gradient(circle at 14% 34%, rgba(255,255,255,0.96) 0 0.9px, transparent 1.4px),
              radial-gradient(circle at 32% 72%, rgba(224,242,254,0.9) 0 0.8px, transparent 1.3px),
              radial-gradient(circle at 54% 28%, rgba(255,255,255,0.94) 0 1px, transparent 1.5px),
              radial-gradient(circle at 71% 68%, rgba(255,244,184,0.92) 0 0.85px, transparent 1.3px),
              radial-gradient(circle at 86% 38%, rgba(255,255,255,0.96) 0 0.9px, transparent 1.4px),
              linear-gradient(90deg, #0077c8 0%, #38b6ff 38%, #6366f1 76%, #0077c8 100%);
            background-size: 44px 22px, 58px 22px, 50px 22px, 66px 22px, 40px 22px, 200% 100%;
            animation: starDrift 8s linear infinite;
            transition: width 110ms cubic-bezier(.22,1,.36,1);
            box-shadow: inset 0 1px 0 rgba(255,255,255,0.36), 0 0 14px color-mix(in srgb, ${primary} 42%, transparent);
          }
          .slider-shell.dragging .slider-fill,
          .slider-shell.dragging .slider-thumb { transition: none; }
          .slider-ticks { position: absolute; inset: 0; pointer-events: none; }
          .tick {
            position: absolute;
            top: 50%;
            width: 3.5px;
            height: 3.5px;
            border-radius: 50%;
            transform: translate(-50%, -50%);
            background: ${dark ? 'rgba(255,255,255,0.38)' : 'rgba(255,255,255,0.68)'};
          }
          .slider-thumb {
            position: absolute;
            top: 50%;
            width: 17px;
            height: 17px;
            border-radius: 50%;
            background: #ffffff;
            box-shadow: 0 1px 5px rgba(15,23,42,0.34), 0 0 0 1px color-mix(in srgb, ${primary} 35%, transparent);
            transform: translate(-50%, -50%);
            transition: left 110ms cubic-bezier(.22,1,.36,1), transform 120ms ease;
            pointer-events: none;
          }
          .slider-shell:hover .slider-thumb { transform: translate(-50%, -50%) scale(1.08); }
          .tier-labels {
            display: flex;
            justify-content: space-between;
            margin-top: 6px;
            padding: 0 2px;
          }
          .tier-lbl {
            border: 0;
            background: transparent;
            padding: 2px 5px;
            border-radius: 6px;
            font-family: inherit;
            font-size: 10.5px;
            color: ${tv.muted};
            cursor: pointer;
            transition: color .14s ease, background .14s ease;
          }
          .tier-lbl:hover {
            color: ${tv.fg};
            background: color-mix(in srgb, ${primary} 12%, transparent);
          }
          .tier-lbl.on {
            color: ${primary};
            font-weight: 700;
          }
          .family-list {
            margin-top: 9px;
            padding-top: 8px;
            border-top: 1px solid color-mix(in srgb, ${primary} 22%, transparent);
            max-height: 216px;
            overflow-y: auto;
            display: flex;
            flex-direction: column;
            gap: 2px;
          }
          .fam-item {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 6px;
            width: 100%;
            border: 0;
            background: transparent;
            color: inherit;
            border-radius: 9px;
            padding: 6px 8px;
            font-size: 12px;
            cursor: pointer;
            text-align: left;
            transition: background .14s ease;
          }
          .fam-item:hover { background: color-mix(in srgb, ${primary} 12%, transparent); }
          .fam-item.active {
            background: color-mix(in srgb, ${primary} 20%, transparent);
            font-weight: 600;
          }
          .fam-left { display: flex; align-items: center; gap: 7px; min-width: 0; }
          .fam-dot { width: 7px; height: 7px; border-radius: 50%; flex-shrink: 0; }
          .fam-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
          .fam-count { font-size: 10px; color: ${tv.muted}; flex-shrink: 0; }
          .native-link {
            margin-top: 5px;
            padding: 6px 7px 2px;
            border: 0;
            border-top: 1px solid color-mix(in srgb, ${primary} 16%, transparent);
            background: transparent;
            color: ${tv.muted};
            font-size: 10.5px;
            cursor: pointer;
            text-align: center;
            width: 100%;
          }
          .native-link:hover { color: ${tv.fg}; }
        `;

        const card = document.createElement('div');
        card.className = 'card';

        const applySliderPos = (fillEl, thumbEl, rVal) => {
          const r = Math.max(0, Math.min(1, rVal));
          fillEl.style.width = `calc(22px + (100% - 22px) * ${r})`;
          thumbEl.style.left = `calc(11px + (100% - 22px) * ${r})`;
        };

        const repositionCard = () => {
          if (!popoverHost || !card.isConnected) return;
          const tr = trigger.getBoundingClientRect();
          const ib = trigger.closest('[data-testid="agent-input-box"]');
          const ir = ib ? ib.getBoundingClientRect() : tr;
          const br = card.getBoundingClientRect();
          const cardW = br.width || 274;
          const cardH = br.height || 128;
          const pad = 10;
          const left = Math.max(pad, Math.min(window.innerWidth - cardW - pad, tr.left));
          let top = ir.top - cardH - 10;
          if (top < pad) top = Math.max(pad, tr.top - cardH - 8);
          if (top < pad) top = Math.min(window.innerHeight - cardH - pad, tr.bottom + 8);
          card.style.left = `${Math.round(left)}px`;
          card.style.top = `${Math.round(top)}px`;
        };
        currentReposition = repositionCard;

        const renderCard = () => {
          card.innerHTML = '';
          const tiers = activeFam.tiers;
          const curTier = tiers[previewIdx] || tiers[0];
          const count = tiers.length;
          const ratio = count <= 1 ? 1 : previewIdx / (count - 1);
          const orch = pickerState.orchestrator;
          const orchSupported = Boolean(orch && orch.supported && orch.canToggleFor(curTier.label));
          const orchActive = Boolean(orch && orch.active);

          const topRow = document.createElement('div');
          topRow.className = 'top-row';

          // Left button: 2x Orchestrator speed toggle
          const boltBtn = document.createElement('button');
          boltBtn.type = 'button';
          boltBtn.className = 'icon-btn' + (orchActive ? ' active' : '') + (!orchSupported && !orchActive ? ' disabled' : '');
          boltBtn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M13 2L4.5 13.5h6.5L10 22l9.5-12h-6.5L13 2z"/></svg>';
          const tip = document.createElement('div');
          tip.className = 'bolt-tip';
          tip.innerHTML = orchActive
            ? '<b>2x Orchestrator</b>常规步骤提速中'
            : (orchSupported
                ? '<b>2x 加速</b>开启 Orchestrator 编排'
                : '<b>四次元百宝袋</b>当前模型直连运行');
          boltBtn.appendChild(tip);
          boltBtn.onclick = () => {
            if (!orchSupported && !orchActive) return;
            orch.toggle(curTier.label);
            closePopover();
            showMiniToast(orchActive ? '已关闭 Orchestrator 加速' : '已开启 Orchestrator 加速');
          };

          // Center button: Current effort + model family (click to expand family picker)
          const centerBtn = document.createElement('button');
          centerBtn.type = 'button';
          centerBtn.className = 'center-btn';
          centerBtn.title = '点击切换模型系列';
          const tierTitle = document.createElement('div');
          tierTitle.className = 'tier-title';
          tierTitle.textContent = `${formatTierZh(curTier.tier)} ${listOpen ? '▾' : '›'}`;
          const modelSub = document.createElement('div');
          modelSub.className = 'model-sub';
          modelSub.textContent = (orchActive ? '⚡ ' : '') + activeFam.name;
          centerBtn.append(tierTitle, modelSub);
          centerBtn.onclick = () => {
            listOpen = !listOpen;
            renderCard();
            repositionCard();
          };

          // Right button: Reset to default effort
          const resetBtn = document.createElement('button');
          resetBtn.type = 'button';
          resetBtn.className = 'icon-btn';
          resetBtn.title = '重置思考强度为默认档位';
          resetBtn.innerHTML = '<svg width="13.5" height="13.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>';
          resetBtn.onclick = () => {
            const defIdx = Math.max(0, tiers.findIndex((t) => /^(high|medium)$/i.test(t.tier || '')));
            previewIdx = defIdx;
            activeIdx = defIdx;
            pickerState.choose(tiers[defIdx].label);
            renderCard();
          };

          topRow.append(boltBtn, centerBtn, resetBtn);
          card.appendChild(topRow);

          // Luminous Starlight Capsule Slider
          const sliderShell = document.createElement('div');
          sliderShell.className = 'slider-shell';
          sliderShell.tabIndex = 0;

          const fill = document.createElement('div');
          fill.className = 'slider-fill';

          const ticks = document.createElement('div');
          ticks.className = 'slider-ticks';
          if (count > 1) {
            for (let i = 0; i < count; i++) {
              const dot = document.createElement('span');
              dot.className = 'tick';
              dot.style.left = `calc(11px + (100% - 22px) * ${i / (count - 1)})`;
              ticks.appendChild(dot);
            }
          }

          const thumb = document.createElement('div');
          thumb.className = 'slider-thumb';
          applySliderPos(fill, thumb, ratio);
          sliderShell.append(fill, ticks, thumb);

          const ratioFromX = (clientX) => {
            const rect = sliderShell.getBoundingClientRect();
            return Math.max(0, Math.min(1, (clientX - rect.left - 11) / Math.max(1, rect.width - 22)));
          };

          let dragging = false;
          const labelButtons = [];
          const updateVisual = (norm, snap) => {
            if (count <= 1) return;
            const nextIdx = Math.round(norm * (count - 1));
            previewIdx = nextIdx;
            applySliderPos(fill, thumb, snap ? nextIdx / (count - 1) : norm);
            tierTitle.textContent = `${formatTierZh(tiers[nextIdx].tier)} ${listOpen ? '▾' : '›'}`;
            labelButtons.forEach((b, i) => b.classList.toggle('on', i === nextIdx));
          };

          sliderShell.onpointerdown = (ev) => {
            if (count <= 1) return;
            ev.preventDefault();
            dragging = true;
            sliderShell.classList.add('dragging');
            try { sliderShell.setPointerCapture(ev.pointerId); } catch {}
            updateVisual(ratioFromX(ev.clientX), false);
          };
          sliderShell.onpointermove = (ev) => {
            if (!dragging || count <= 1) return;
            updateVisual(ratioFromX(ev.clientX), false);
          };
          sliderShell.onpointerup = (ev) => {
            if (!dragging) return;
            dragging = false;
            sliderShell.classList.remove('dragging');
            try { sliderShell.releasePointerCapture(ev.pointerId); } catch {}
            const finalIdx = Math.round(ratioFromX(ev.clientX) * (count - 1));
            previewIdx = finalIdx;
            activeIdx = finalIdx;
            pickerState.choose(tiers[activeIdx].label);
            renderCard();
          };
          sliderShell.onkeydown = (ev) => {
            if (count <= 1) return;
            if (ev.key === 'ArrowLeft' && previewIdx > 0) {
              ev.preventDefault();
              previewIdx--;
              activeIdx = previewIdx;
              pickerState.choose(tiers[activeIdx].label);
              renderCard();
            } else if (ev.key === 'ArrowRight' && previewIdx < count - 1) {
              ev.preventDefault();
              previewIdx++;
              activeIdx = previewIdx;
              pickerState.choose(tiers[activeIdx].label);
              renderCard();
            }
          };

          card.appendChild(sliderShell);

          // Clickable Chinese tier labels beneath slider
          if (count > 1) {
            const labelsRow = document.createElement('div');
            labelsRow.className = 'tier-labels';
            tiers.forEach((t, i) => {
              const sp = document.createElement('button');
              sp.type = 'button';
              sp.className = 'tier-lbl' + (i === previewIdx ? ' on' : '');
              sp.textContent = formatTierZh(t.tier);
              sp.onclick = () => {
                previewIdx = i;
                activeIdx = i;
                pickerState.choose(tiers[i].label);
                renderCard();
              };
              labelButtons.push(sp);
              labelsRow.appendChild(sp);
            });
            card.appendChild(labelsRow);
          }

          // Expandable model family list + native menu escape hatch
          if (listOpen) {
            const list = document.createElement('div');
            list.className = 'family-list';
            for (const fam of pickerState.families) {
              const btn = document.createElement('button');
              btn.type = 'button';
              btn.className = 'fam-item' + (fam.name === activeFam.name ? ' active' : '');
              const left = document.createElement('span');
              left.className = 'fam-left';
              const dot = document.createElement('span');
              dot.className = 'fam-dot';
              dot.style.background = modelAccentColor(fam.name);
              const nm = document.createElement('span');
              nm.className = 'fam-name';
              nm.textContent = fam.name;
              left.append(dot, nm);
              const cnt = document.createElement('span');
              cnt.className = 'fam-count';
              cnt.textContent = fam.tiers.length > 1 ? `${fam.tiers.length} 档` : '单档';
              btn.append(left, cnt);
              btn.onclick = () => {
                const desiredTier = String(curTier.tier || '').toLowerCase();
                let nextIdx = fam.tiers.findIndex((t) => String(t.tier || '').toLowerCase() === desiredTier);
                if (nextIdx === -1) nextIdx = Math.max(0, fam.tiers.findIndex((t) => /^(high|medium)$/i.test(t.tier || '')));
                activeFam = fam;
                activeIdx = nextIdx;
                previewIdx = nextIdx;
                pickerState.choose(fam.tiers[nextIdx].label);
                listOpen = false;
                renderCard();
                repositionCard();
              };
              list.appendChild(btn);
            }
            const nativeBtn = document.createElement('button');
            nativeBtn.type = 'button';
            nativeBtn.className = 'native-link';
            nativeBtn.textContent = '打开原生模型菜单（或按住 Shift 点击）';
            nativeBtn.onclick = () => {
              closePopover();
              allowNativeUntil = Date.now() + 900;
              trigger.click();
            };
            list.appendChild(nativeBtn);
            card.appendChild(list);
          }
        };

        shadow.append(style, card);
        document.documentElement.appendChild(popoverHost);
        renderCard();
        repositionCard();
        document.addEventListener('pointerdown', onOutsideDown, true);
        document.addEventListener('keydown', onEscDown, true);
        window.addEventListener('resize', onWinResize);
      };

      const findModelTrigger = (ev) => {
        if (ev.shiftKey || Date.now() < allowNativeUntil) return null;
        const target = ev.target instanceof Element ? ev.target : (ev.target && ev.target.parentElement);
        const trigger = target && target.closest ? target.closest('button[data-testid="model-selector-trigger"]') : null;
        if (!trigger) return null;
        const st = readPickerState(trigger);
        return st && st.families.length ? trigger : null;
      };

      const stopEv = (ev) => {
        ev.preventDefault();
        ev.stopImmediatePropagation();
        ev.stopPropagation();
      };

      window.addEventListener('pointerdown', (ev) => {
        if (ev.button !== 0) return;
        const trigger = findModelTrigger(ev);
        if (!trigger) return;
        stopEv(ev);
        suppressClickUntil = Date.now() + 600;
        openStarlightPopover(trigger);
      }, true);

      window.addEventListener('mousedown', (ev) => {
        if (ev.button !== 0) return;
        const trigger = findModelTrigger(ev);
        if (!trigger) return;
        stopEv(ev);
      }, true);

      window.addEventListener('mouseup', (ev) => {
        if (ev.button !== 0) return;
        const trigger = findModelTrigger(ev);
        if (!trigger) return;
        stopEv(ev);
      }, true);

      window.addEventListener('click', (ev) => {
        const trigger = findModelTrigger(ev);
        if (!trigger) return;
        stopEv(ev);
        if (Date.now() > suppressClickUntil) openStarlightPopover(trigger);
      }, true);

      window.addEventListener('keydown', (ev) => {
        if (!['Enter', ' ', 'ArrowDown', 'ArrowUp'].includes(ev.key)) return;
        const trigger = findModelTrigger(ev);
        if (!trigger) return;
        stopEv(ev);
        openStarlightPopover(trigger);
      }, true);
    }

    // ===== Main-World Context & Auto-Compact Bridge (React Fiber + Safe Fallback) =====
    function contextCompactBridgeMainWorld() {
      if (window.__AG_SIDEBAR_COMPACT_BRIDGE__) return;
      window.__AG_SIDEBAR_COMPACT_BRIDGE__ = true;

      const UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

      const getLatestFiber = (el) => {
        if (!el) return null;
        const fk = Object.keys(el).find((k) => k.startsWith('__reactFiber$'));
        let f = fk && el[fk];
        if (!f) return null;
        if (f.alternate) {
          let root = f;
          while (root.return) root = root.return;
          if (root.stateNode && root.stateNode.current && root !== root.stateNode.current) {
            f = f.alternate;
          }
        }
        return f;
      };

      const itemLooksLikeCompact = (item) => {
        if (!item) return false;
        if (typeof item === 'string') return /^\s*\/compact(?:\s|$)/i.test(item);
        if (typeof item === 'object') {
          if (typeof item.text === 'string' && /^\s*\/compact(?:\s|$)/i.test(item.text)) return true;
          if (typeof item.userResponse === 'string' && /^\s*\/compact(?:\s|$)/i.test(item.userResponse)) return true;
          const items = Array.isArray(item.items) ? item.items : (Array.isArray(item.chunks) ? item.chunks : []);
          for (const ch of items) {
            if (!ch || typeof ch !== 'object') continue;
            const c = ch.chunk || ch;
            if (c.case === 'text' && typeof c.value === 'string' && /^\s*\/compact(?:\s|$)/i.test(c.value)) return true;
            const si = c.value && c.value.scopeItem;
            if (si && si.case === 'slashCommand' && si.value && si.value.info && si.value.info.name === 'compact') return true;
          }
        }
        return false;
      };

      const readActiveConversationId = () => {
        const seeds = [
          document.querySelector('button[data-testid="model-selector-trigger"]'),
          document.querySelector('[data-testid="agent-input-box"]')
        ].filter(Boolean);
        for (const el of seeds) {
          let f = getLatestFiber(el);
          for (let i = 0; f && i < 36; f = f.return, i++) {
            const p = f.memoizedProps;
            if (!p || typeof p !== 'object') continue;
            const cand = p.value && typeof p.value === 'object' ? p.value : p;
            for (const key of ['conversationId', 'activeConversationId', 'cascadeId']) {
              const v = cand[key];
              if (typeof v === 'string' && UUID_RE.test(v)) {
                const m = UUID_RE.exec(v);
                if (m) return m[0].toLowerCase();
              }
            }
          }
        }
        try {
          const loc = `${window.location.pathname || ''} ${window.location.search || ''} ${window.location.hash || ''}`;
          const m = UUID_RE.exec(loc);
          if (m) return m[0].toLowerCase();
        } catch {}
        return '';
      };

      const readComposerControl = () => {
        const ib = document.querySelector('[data-testid="agent-input-box"]');
        if (!ib) return null;
        let f = getLatestFiber(ib);
        let propsFound = null;
        for (let i = 0; f && i < 20; f = f.return, i++) {
          const p = f.memoizedProps;
          if (p && typeof p === 'object' && typeof p.handleSubmit === 'function') {
            propsFound = p;
            break;
          }
        }
        const hasCancelBtn = Boolean(document.querySelector('button[data-testid="input-cancel-button"]'));
        const isRunning = Boolean(propsFound && propsFound.isRunning) || hasCancelBtn;

        let queuedCount = 0;
        let hasQueuedCompact = false;
        const qCard = ib.querySelector('[data-testid="queued-messages-card"]') || document.querySelector('[data-testid="queued-messages-card"]');
        if (qCard) {
          try {
            let qf = getLatestFiber(qCard);
            const seenItems = [];
            for (let i = 0; qf && i < 12; qf = qf.return, i++) {
              const qp = qf.memoizedProps;
              if (qp && Array.isArray(qp.queuedUserInputs) && qp.queuedUserInputs.length > 0) {
                queuedCount = Math.max(queuedCount, qp.queuedUserInputs.length);
                seenItems.push(...qp.queuedUserInputs);
              }
              if (qp && Array.isArray(qp.queuedMessages) && qp.queuedMessages.length > 0) {
                queuedCount = Math.max(queuedCount, qp.queuedMessages.length);
                seenItems.push(...qp.queuedMessages);
              }
            }
            if (seenItems.some(itemLooksLikeCompact)) hasQueuedCompact = true;
          } catch {}
          if (!hasQueuedCompact && /\/compact(?:\s|$)/i.test(qCard.textContent || '')) {
            hasQueuedCompact = true;
          }
          if (queuedCount === 0 && (qCard.textContent || '').trim().length > 0) {
            queuedCount = 1;
          }
        }

        const editor = ib.querySelector('[contenteditable="true"]') || ib.querySelector('textarea');
        const draftRaw = editor
          ? String(editor.tagName === 'TEXTAREA' ? editor.value : (editor.textContent || '')).replace(/\u200B/g, '').trim()
          : '';
        const hasDraft = Boolean(draftRaw && !/^\/compact$/i.test(draftRaw));

        const compactDef = propsFound && Array.isArray(propsFound.slashCommandItems)
          ? propsFound.slashCommandItems.find((x) => (x && x.info && x.info.name === 'compact') || (x && x.title === 'compact'))
          : null;

        return {
          ib,
          props: propsFound,
          compactDef,
          isRunning,
          queuedCount,
          hasQueuedCompact,
          hasDraft,
          canDirectSubmit: Boolean(propsFound && typeof propsFound.handleSubmit === 'function' && compactDef && compactDef.info)
        };
      };

      const submitCompactNow = async () => {
        const ctrl = readComposerControl();
        if (!ctrl) return { ok: false, reason: 'no-composer' };
        if (ctrl.hasQueuedCompact) return { ok: false, reason: 'queued-compact-exists' };
        if (ctrl.isRunning) return { ok: false, reason: 'agent-running' };

        // Channel 1: Native React Fiber handleSubmit with official SlashCommandScopeItem (never touches user draft)
        if (ctrl.canDirectSubmit) {
          try {
            const chunk = {
              $typeName: 'exa.codeium_common_pb.TextOrScopeItem',
              chunk: {
                case: 'item',
                value: {
                  $typeName: 'exa.codeium_common_pb.ContextScopeItem',
                  scopeItem: {
                    case: 'slashCommand',
                    value: {
                      $typeName: 'exa.codeium_common_pb.SlashCommandScopeItem',
                      info: ctrl.compactDef.info,
                      argumentValues: {}
                    }
                  }
                }
              }
            };
            await ctrl.props.handleSubmit([chunk], [], () => {});
            return { ok: true, method: 'fiber' };
          } catch {}
        }

        // Channel 2: Safe DOM fallback (only when input box is empty so user draft is never overwritten)
        if (ctrl.hasDraft) return { ok: false, reason: 'has-draft' };
        const editor = ctrl.ib.querySelector('[contenteditable="true"]') || ctrl.ib.querySelector('textarea');
        if (!editor) return { ok: false, reason: 'no-editor' };
        try {
          editor.focus();
          if (editor.tagName === 'TEXTAREA') {
            const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
            if (setter) setter.call(editor, '/compact');
            else editor.value = '/compact';
            editor.dispatchEvent(new InputEvent('input', { bubbles: true, data: '/compact', inputType: 'insertText' }));
          } else {
            document.execCommand('insertText', false, '/compact');
          }
          await new Promise((r) => setTimeout(r, 120));
          const sendBtn = ctrl.ib.querySelector('button[data-testid="send-button"]') || ctrl.ib.querySelector('button[type="submit"]');
          if (sendBtn && !sendBtn.disabled) {
            sendBtn.click();
          } else {
            editor.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true }));
          }
          return { ok: true, method: 'dom' };
        } catch (err) {
          return { ok: false, reason: (err && err.message) || 'submit-error' };
        }
      };

      window.addEventListener('message', (ev) => {
        if (ev.source !== window || !ev.data || typeof ev.data !== 'object') return;
        const msg = ev.data;
        if (msg.type === 'ag-sq-compact:probe') {
          const convId = readActiveConversationId();
          const ctrl = readComposerControl();
          window.postMessage({
            type: 'ag-sq-compact:probe-result',
            reqId: msg.reqId,
            payload: {
              conversationId: convId,
              composer: ctrl ? {
                isRunning: ctrl.isRunning,
                queuedCount: ctrl.queuedCount,
                hasQueuedCompact: ctrl.hasQueuedCompact,
                hasDraft: ctrl.hasDraft,
                canDirectSubmit: ctrl.canDirectSubmit
              } : null
            }
          }, '*');
        } else if (msg.type === 'ag-sq-compact:submit') {
          submitCompactNow().then((res) => {
            window.postMessage({
              type: 'ag-sq-compact:submit-result',
              reqId: msg.reqId,
              payload: res
            }, '*');
          });
        }
      });
    }

    let starlightInjected = false;
    let compactBridgeInjected = false;
    function injectStarlightPicker() {
      if (!webFrame || typeof webFrame.executeJavaScript !== 'function') return;
      if (!starlightInjected) {
        starlightInjected = true;
        try {
          webFrame.executeJavaScript(`(${starlightPickerMainWorld.toString()})();`).catch(() => {
            starlightInjected = false;
          });
        } catch {
          starlightInjected = false;
        }
      }
      if (!compactBridgeInjected) {
        compactBridgeInjected = true;
        try {
          webFrame.executeJavaScript(`(${contextCompactBridgeMainWorld.toString()})();`).catch(() => {
            compactBridgeInjected = false;
          });
        } catch {
          compactBridgeInjected = false;
        }
      }
    }

    // ===== Preload Auto-Compact Guard & Orchestration =====
    let bridgeSeq = 0;
    const bridgeWaiters = new Map();
    const lastCompactByConv = new Map(); // convId -> { at, reqCount, completedCompactCount }
    let autoCompactTimer = null;
    let autoCompactTimerKind = ''; // 'oneshot' | 'auto' | ''
    let lastObservedConvId = null;
    let wasComposerBusy = false;
    let contextFetchInFlight = false;

    window.addEventListener('message', (ev) => {
      if (ev.source !== window || !ev.data || typeof ev.data !== 'object') return;
      const msg = ev.data;
      if (msg.type === 'ag-sq-compact:probe-result' || msg.type === 'ag-sq-compact:submit-result') {
        const waiter = bridgeWaiters.get(msg.reqId);
        if (waiter) {
          clearTimeout(waiter.timer);
          bridgeWaiters.delete(msg.reqId);
          waiter.resolve(msg.payload);
        }
      }
    });

    function callCompactBridge(type, timeoutMs) {
      injectStarlightPicker();
      return new Promise((resolve) => {
        const reqId = ++bridgeSeq;
        const timer = setTimeout(() => {
          bridgeWaiters.delete(reqId);
          resolve(null);
        }, timeoutMs || 1500);
        bridgeWaiters.set(reqId, { resolve, timer });
        try {
          window.postMessage({ type, reqId }, '*');
        } catch {
          clearTimeout(timer);
          bridgeWaiters.delete(reqId);
          resolve(null);
        }
      });
    }

    function evaluateAutoCompactGuard({
      threshold = 80,
      context = null,
      control = null,
      prevRecord = null,
      activeConversationId = '',
      now = Date.now()
    } = {}) {
      if (!control || control.isRunning) return { allow: false, reason: 'agent-running' };
      if (control.hasQueuedCompact) return { allow: false, reason: 'queued-compact-exists' };
      if (Number(control.queuedCount || 0) > 0) return { allow: false, reason: 'queued-messages-pending' };
      if (!context || typeof context !== 'object' || !context.hasConversation) return { allow: false, reason: 'no-context' };
      if (activeConversationId && context.conversationId && activeConversationId !== context.conversationId) {
        return { allow: false, reason: 'conversation-mismatch' };
      }
      if (context.runState && context.runState !== 'RUN_STATE_IDLE') {
        return { allow: false, reason: 'backend-running' };
      }
      if (Number(context.activeSubagents || 0) > 0) {
        return { allow: false, reason: 'subagents-running' };
      }
      if (context.hasPendingCompact) return { allow: false, reason: 'pending-compact-step' };
      if (context.compacted) return { allow: false, reason: 'already-compacted' };

      const pct = Number(context.contextPct || 0);
      if (pct < Number(threshold ?? 80)) return { allow: false, reason: 'below-threshold' };

      if (prevRecord && typeof prevRecord === 'object') {
        const curCompleted = Number(context.completedCompactCount ?? 0);
        const prevCompleted = Number(prevRecord.completedCompactCount);
        // Strictly block duplicate auto-/compact until the previously triggered one actually records a CHECKPOINT
        if (Number.isFinite(prevCompleted) && prevCompleted >= 0 && curCompleted <= prevCompleted) {
          return { allow: false, reason: 'awaiting-previous-compact-completion' };
        }
        if (now - Number(prevRecord.at || 0) < 60000) {
          return { allow: false, reason: 'cooldown' };
        }
        const reqCount = Number(context.requestCount || 0);
        if (reqCount > 0 && reqCount <= Number(prevRecord.reqCount || 0)) {
          return { allow: false, reason: 'no-new-requests' };
        }
      }
      return { allow: true, reason: 'ok' };
    }

    function clearAutoCompactTimer(kindFilter) {
      if (!autoCompactTimer) return;
      if (kindFilter && autoCompactTimerKind !== kindFilter) return;
      clearTimeout(autoCompactTimer);
      autoCompactTimer = null;
      autoCompactTimerKind = '';
    }

    function scheduleAutoCompactCheck(delayMs) {
      if (!state.autoCompactEnabled) return;
      if (autoCompactTimer && autoCompactTimerKind === 'oneshot') return;
      clearAutoCompactTimer('auto');
      autoCompactTimerKind = 'auto';
      autoCompactTimer = setTimeout(async () => {
        autoCompactTimer = null;
        autoCompactTimerKind = '';
        if (!state.autoCompactEnabled) return;
        const probe = await callCompactBridge('ag-sq-compact:probe', 1500);
        if (!probe || !probe.conversationId) return;
        state.activeConvId = probe.conversationId;
        state.composer = probe.composer;
        const ctx = await refreshActiveContext(true);
        const prevRecord = lastCompactByConv.get(probe.conversationId) || null;
        const guard = evaluateAutoCompactGuard({
          threshold: clampCompactThreshold(state.autoCompactThreshold),
          context: ctx,
          control: probe.composer,
          prevRecord,
          activeConversationId: probe.conversationId
        });
        if (guard.allow) {
          await triggerCompactContext({ auto: true });
        }
      }, delayMs || 1800);
    }

    async function refreshActiveContext(force) {
      const convId = state.activeConvId;
      if (!convId) {
        if (state.context) {
          state.context = null;
          const card = document.getElementById(CARD_ID);
          if (card) renderCardContent(card);
        }
        return null;
      }
      if (contextFetchInFlight && !force) return state.context;
      contextFetchInFlight = true;
      try {
        const res = await ipcRenderer.invoke('ag-sidebar-quota:get-context', {
          conversationId: convId,
          force: Boolean(force)
        });
        if (res && typeof res === 'object' && state.activeConvId === convId) {
          state.context = res;
          const card = document.getElementById(CARD_ID);
          if (card) renderCardContent(card);
          return res;
        }
      } catch {}
      finally {
        contextFetchInFlight = false;
      }
      return state.context;
    }

    async function triggerCompactContext({ auto = false } = {}) {
      if (state.compactSubmitting) return false;
      const probe = await callCompactBridge('ag-sq-compact:probe', 1500);
      const convId = (probe && probe.conversationId) || state.activeConvId;
      const ctrl = probe && probe.composer;
      if (!convId || !ctrl) {
        if (!auto) showPreloadToast('当前未处于可压缩的对话窗口', true);
        return false;
      }
      state.activeConvId = convId;
      state.composer = ctrl;

      if (ctrl.hasQueuedCompact) {
        if (!auto) showPreloadToast('排队队列中已存在待执行的 /compact，无需重复提交');
        return false;
      }

      const ctx = await refreshActiveContext(true);
      const backendBusy = Boolean(ctx && ((ctx.runState && ctx.runState !== 'RUN_STATE_IDLE') || ctx.activeSubagents > 0));
      if (ctrl.isRunning || backendBusy) {
        if (!auto) {
          if (state.oneShotPending && state.oneShotConvId === convId) {
            state.oneShotPending = false;
            state.oneShotConvId = '';
            showPreloadToast('已取消预约压缩');
          } else {
            state.oneShotPending = true;
            state.oneShotConvId = convId;
            showPreloadToast('当前正在回复中，已预约在本轮结束后自动压缩上下文');
          }
          const card = document.getElementById(CARD_ID);
          if (card) renderCardContent(card);
        }
        return false;
      }

      if (auto) {
        const guard = evaluateAutoCompactGuard({
          threshold: clampCompactThreshold(state.autoCompactThreshold),
          context: ctx,
          control: ctrl,
          prevRecord: lastCompactByConv.get(convId) || null,
          activeConversationId: convId
        });
        if (!guard.allow) return false;
      }

      const prevRecord = lastCompactByConv.get(convId);
      const nextRecord = {
        at: Date.now(),
        reqCount: Number((ctx && ctx.requestCount) || 0),
        completedCompactCount: Number((ctx && ctx.completedCompactCount) || 0)
      };

      state.compactSubmitting = true;
      lastCompactByConv.set(convId, nextRecord);
      state.oneShotPending = false;
      state.oneShotConvId = '';
      const cardBefore = document.getElementById(CARD_ID);
      if (cardBefore) renderCardContent(cardBefore);

      try {
        const submitRes = await callCompactBridge('ag-sq-compact:submit', 4000);
        if (submitRes && submitRes.ok) {
          const pctNow = Math.round(Number((ctx && ctx.contextPct) || 0));
          showPreloadToast(
            auto
              ? `上下文已达 ${pctNow}%（≥ ${clampCompactThreshold(state.autoCompactThreshold)}%），已自动执行 /compact`
              : '已发送 /compact 压缩上下文，完成后将自动更新占比'
          );
          setTimeout(() => { void refreshActiveContext(true); }, 2000);
          setTimeout(() => { void refreshActiveContext(true); }, 5500);
          setTimeout(() => { void refreshActiveContext(true); }, 10000);
          setTimeout(() => { void refreshActiveContext(true); }, 16000);
          return true;
        }
        if (prevRecord) lastCompactByConv.set(convId, prevRecord);
        else lastCompactByConv.delete(convId);
        if (!auto) {
          const reason = submitRes && submitRes.reason;
          if (reason === 'has-draft') {
            showPreloadToast('输入框中有未发送草稿，请清空后再试或手动输入 /compact', true);
          } else {
            showPreloadToast('暂无法触发 /compact，请稍后重试', true);
          }
        }
        return false;
      } catch {
        if (prevRecord) lastCompactByConv.set(convId, prevRecord);
        else lastCompactByConv.delete(convId);
        return false;
      } finally {
        state.compactSubmitting = false;
        const cardAfter = document.getElementById(CARD_ID);
        if (cardAfter) renderCardContent(cardAfter);
      }
    }

    let lastContextPollAt = 0;
    async function pollContextAndAutoCompactTick() {
      if (document.visibilityState !== 'visible') return;
      const probe = await callCompactBridge('ag-sq-compact:probe', 1200);
      if (!probe) return;

      const convId = String(probe.conversationId || '');
      const ctrl = probe.composer || null;
      const busyNow = Boolean(ctrl && ctrl.isRunning);

      if (convId !== state.activeConvId) {
        state.activeConvId = convId;
        state.composer = ctrl;
        state.context = null;
        lastObservedConvId = convId;
        wasComposerBusy = busyNow;
        clearAutoCompactTimer();
        if (state.oneShotPending && state.oneShotConvId && state.oneShotConvId !== convId) {
          state.oneShotPending = false;
          state.oneShotConvId = '';
        }
        const card = document.getElementById(CARD_ID);
        if (card) renderCardContent(card);
        if (convId) {
          lastContextPollAt = Date.now();
          await refreshActiveContext(true);
        }
        return;
      }

      state.composer = ctrl;
      if (lastObservedConvId === null) {
        lastObservedConvId = convId;
        wasComposerBusy = busyNow;
      }
      const justFinishedTurn = wasComposerBusy && !busyNow;
      wasComposerBusy = busyNow;

      if (justFinishedTurn && convId) {
        lastContextPollAt = Date.now();
        await refreshActiveContext(true);
        if (state.oneShotPending && state.oneShotConvId === convId) {
          clearAutoCompactTimer();
          autoCompactTimerKind = 'oneshot';
          autoCompactTimer = setTimeout(() => {
            autoCompactTimer = null;
            autoCompactTimerKind = '';
            void triggerCompactContext({ auto: false });
          }, 1200);
          return;
        }
        if (state.autoCompactEnabled) {
          scheduleAutoCompactCheck(1800);
        }
        return;
      }

      const now = Date.now();
      const pollInterval = busyNow ? 5000 : 8000;
      if (convId && now - lastContextPollAt >= pollInterval) {
        lastContextPollAt = now;
        const ctx = await refreshActiveContext(false);
        // Handle pending one-shot if backend just became idle (e.g. after background subagent finished)
        if (!busyNow && ctx && (!ctx.runState || ctx.runState === 'RUN_STATE_IDLE') && Number(ctx.activeSubagents || 0) === 0) {
          if (state.oneShotPending && state.oneShotConvId === convId && !autoCompactTimer) {
            autoCompactTimerKind = 'oneshot';
            autoCompactTimer = setTimeout(() => {
              autoCompactTimer = null;
              autoCompactTimerKind = '';
              void triggerCompactContext({ auto: false });
            }, 1000);
          } else if (state.autoCompactEnabled && !autoCompactTimer && Number(ctx.contextPct || 0) >= clampCompactThreshold(state.autoCompactThreshold)) {
            const guard = evaluateAutoCompactGuard({
              threshold: clampCompactThreshold(state.autoCompactThreshold),
              context: ctx,
              control: ctrl,
              prevRecord: lastCompactByConv.get(convId) || null,
              activeConversationId: convId
            });
            if (guard.allow) scheduleAutoCompactCheck(1600);
          }
        }
      }
    }

    let mountTimer = null;
    function scheduleMount() {
      if (mountTimer) return;
      mountTimer = setTimeout(() => {
        mountTimer = null;
        checkThemeTransitionForMoss();
        mountCard();
        injectStarlightPicker();
      }, 220);
    }

    function boot() {
      bootStartedAt = Date.now();
      mountCard();
      syncWe2CrtVeil();
      injectStarlightPicker();
      refreshQuota(false);

      // Receive synchronized Layer 2 workspace arrival cue from native boot engine
      try {
        ipcRenderer.removeAllListeners('ag-sidebar-quota:boot-handoff');
        ipcRenderer.on('ag-sidebar-quota:boot-handoff', (_ev, payload) => {
          triggerWorkspaceHandoffFx(payload);
        });
      } catch {}

      // Manual replay hotkey: Ctrl + Alt + M
      document.addEventListener('keydown', (e) => {
        if (e.ctrlKey && e.altKey && (e.key === 'm' || e.key === 'M')) {
          e.preventDefault();
          playBootCinema({ force: true, source: 'hotkey' });
        }
      }, true);

      // Hydrate disk preferences FIRST so cold-launch auto-play reliably uses saved engine & settings
      hydrateDiskPrefs().then(() => {
        syncWe2CrtVeil();
        const card = document.getElementById(CARD_ID);
        if (card) renderCardContent(card);
        const paintReady = isThemePaintReady();
        const detectedWe2 = paintReady ? isWanderingEarth2Theme() : false;
        if (paintReady && (detectedWe2 || diskLastWe2Active !== true)) {
          syncDiskWe2Flag(detectedWe2);
        }

        // Check whether main process ALREADY launched zero-flash native WebContentsView splash at window creation
        let nativeHandled = false;
        try {
          if (typeof ipcRenderer.sendSync === 'function') {
            const st = ipcRenderer.sendSync('ag-sidebar-quota:get-cold-boot-status-sync');
            if (st && (st.played || st.active || (st.claimed && st.nativeSupported))) {
              nativeHandled = true;
            }
          }
        } catch {}

        if (nativeHandled) {
          try { sessionStorage.setItem('ag_moss_boot_done_v1', '1'); } catch {}
          // Seed lastWe2Active from disk when cold theme CSS hasn't painted yet so late hydration NEVER double-triggers!
          if (diskLastWe2Active === true) {
            lastWe2Active = true;
            nonWe2StableSince = 0;
          } else if (paintReady) {
            lastWe2Active = detectedWe2;
          }
          return;
        }

        let alreadyPlayed = false;
        try { alreadyPlayed = sessionStorage.getItem('ag_moss_boot_done_v1') === '1'; } catch {}
        const initialPrefs = loadBootPrefs();
        if (!alreadyPlayed && initialPrefs.trigger !== 'manual') {
          let polls = 0;
          const maxPolls = 14;
          const pollTimer = setInterval(() => {
            polls++;
            // Re-check main-process cold boot claim every tick to close the multi-view race window
            try {
              const st = ipcRenderer.sendSync('ag-sidebar-quota:get-cold-boot-status-sync');
              if (st && (st.played || st.active || (st.claimed && st.nativeSupported))) {
                clearInterval(pollTimer);
                try { sessionStorage.setItem('ag_moss_boot_done_v1', '1'); } catch {}
                if (diskLastWe2Active === true) lastWe2Active = true;
                return;
              }
            } catch {}
            const currentPrefs = loadBootPrefs();
            if (shouldAutoPlayBoot(currentPrefs)) {
              clearInterval(pollTimer);
              lastWe2Active = isWanderingEarth2Theme();
              try { sessionStorage.setItem('ag_moss_boot_done_v1', '1'); } catch {}
              playBootCinema({ force: false, source: 'cold-fallback' });
            } else if (polls >= maxPolls) {
              clearInterval(pollTimer);
              if (isThemePaintReady()) lastWe2Active = isWanderingEarth2Theme();
            }
          }, 180);
        } else {
          if (diskLastWe2Active === true) {
            lastWe2Active = true;
          } else if (paintReady) {
            lastWe2Active = detectedWe2;
          }
        }
      });

      function isOwnUiNode(node) {
        if (!node) return false;
        const el = node.nodeType === 1 ? node : node.parentElement;
        if (!el || typeof el.closest !== 'function') return false;
        return Boolean(el.closest(`#${CARD_ID}, #${BOOT_POPOVER_ID}, #${BOOT_HOST_ID}, #${CRT_VEIL_ID}, #${HANDOFF_FX_ID}, #ag-sq-toast`));
      }

      const mo = new MutationObserver((records) => {
        if (Array.isArray(records) && records.length > 0 && records.every((r) => isOwnUiNode(r.target))) {
          return;
        }
        scheduleMount();
      });
      if (document.body) {
        mo.observe(document.body, { childList: true, subtree: true });
      }
      if (document.documentElement) {
        mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style', 'data-theme'] });
      }
      window.addEventListener('resize', scheduleMount, { passive: true });
      window.addEventListener('focus', () => {
        scheduleMount();
        if (Date.now() - state.lastFetchAt > 15000) refreshQuota(false);
        void pollContextAndAutoCompactTick();
      });

      setTimeout(() => { void pollContextAndAutoCompactTick(); }, 1200);
      setInterval(() => {
        void pollContextAndAutoCompactTick();
      }, 1500);

      setInterval(() => {
        checkThemeTransitionForMoss();
        if (document.visibilityState === 'visible') {
          refreshQuota(false);
        }
      }, 30000);
    }

    if (document.readyState === 'loading') {
      window.addEventListener('DOMContentLoaded', () => setTimeout(boot, 450), { once: true });
    } else {
      setTimeout(boot, 450);
    }
  } catch (err) {
    try { console.error('[ag-sidebar-quota] preload init error:', err); } catch {}
  }
})();
// ===== AG_SIDEBAR_QUOTA_END =====
