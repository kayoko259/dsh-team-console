/**
 * dsh-team-console browser half.
 * Loaded as a DSH client bundle; contributes the 团队 view beside 对话 / 轨迹 / 上下文.
 */
window.__ModuleLoader__.load({
  id: 'dsh-team-console',
  factory: (loadModule) => {
    const React = loadModule('react')
    const h = React.createElement
    const { useCallback, useEffect, useRef, useState } = React

    const VIEW_ID = 'dsh-team-console.team'
    const VIEW_ORDER = 40
    const TITLE = '团队'
    const API_BASE = 'api/dsh-team-console'
    const BRAND = 'dsh-team-console'
    const STYLE_ID = 'dsh-team-console-style'

    const CSS = `
/* dsh-team-console — scoped visual system · long-term team view */
.dtc-root {
  --dtc-bg: var(--dsh-bg-primary, #0b1018);
  --dtc-panel: color-mix(in srgb, var(--dsh-bg-secondary, #121a27) 88%, #ffffff 3%);
  --dtc-panel-2: color-mix(in srgb, var(--dsh-bg-secondary, #121a27) 94%, #000000 0%);
  --dtc-line: color-mix(in srgb, var(--dsh-text-primary, #e8eef7) 12%, transparent);
  --dtc-line-soft: color-mix(in srgb, var(--dsh-text-primary, #e8eef7) 7%, transparent);
  --dtc-text: var(--dsh-text-primary, #e8eef7);
  --dtc-muted: color-mix(in srgb, var(--dsh-text-primary, #e8eef7) 70%, transparent);
  --dtc-faint: color-mix(in srgb, var(--dsh-text-primary, #e8eef7) 55%, transparent);
  --dtc-teal: #42dac8;
  --dtc-teal-soft: color-mix(in srgb, #42dac8 13%, transparent);
  --dtc-violet: #9694ff;
  --dtc-violet-soft: color-mix(in srgb, #9694ff 14%, transparent);
  --dtc-amber: #f3bc62;
  --dtc-amber-soft: color-mix(in srgb, #f3bc62 13%, transparent);
  --dtc-red: #ff7f88;
  --dtc-red-soft: color-mix(in srgb, #ff7f88 13%, transparent);
  --dtc-green: #68dba2;
  --dtc-green-soft: color-mix(in srgb, #68dba2 12%, transparent);
  position: relative;
  isolation: isolate;
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  width: 100%;
  height: 100%;
  min-height: 0;
  overflow: hidden;
  color: var(--dtc-text);
  font-family: "Segoe UI Variable", "Segoe UI", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif;
  font-size: 13px;
  line-height: 1.5;
  background:
    radial-gradient(115% 44% at 100% 0%, rgba(72, 217, 207, 0.085), transparent 58%),
    radial-gradient(80% 38% at 0% 10%, rgba(150, 148, 255, 0.07), transparent 62%),
    var(--dtc-bg);
  -webkit-font-smoothing: antialiased;
  container-type: inline-size;
  container-name: dtc;
}
.dtc-root *, .dtc-root *::before, .dtc-root *::after { box-sizing: border-box; }
.dtc-root button { font: inherit; color: inherit; }
.dtc-root button:focus-visible,
.dtc-root input[type="range"]:focus-visible,
.dtc-root [tabindex]:focus-visible { outline: 2px solid var(--dtc-teal); outline-offset: 2px; }
.dtc-root ::selection { background: rgba(66, 218, 200, 0.28); }
.dtc-scroll {
  position: relative;
  flex: 1 1 auto;
  min-height: 0;
  overflow-x: hidden;
  overflow-y: auto;
  /* Conversation views sit under the floating composer; keep the last row clear of it. */
  padding: 20px 16px calc(var(--dsh-composer-height, 152px) + 24px);
  scrollbar-width: thin;
  scrollbar-color: rgba(125, 150, 170, 0.35) transparent;
}
.dtc-scroll::-webkit-scrollbar { width: 7px; }
.dtc-scroll::-webkit-scrollbar-thumb { background: rgba(125, 150, 170, 0.3); border-radius: 8px; }
.dtc-inner { width: 100%; max-width: 1160px; min-height: 100%; margin: 0 auto; }

/* Responsive layout: task focus first on narrow canvases; persistent team beside it when wide. */
.dtc-dashboard { display: grid; grid-template-columns: minmax(0, 1fr); align-items: start; }
.dtc-col { min-width: 0; }
.dtc-dashboard .dtc-col-main { order: 1; }
.dtc-dashboard .dtc-col-side { order: 2; }
.dtc-dashboard > .dtc-footnote { grid-column: 1 / -1; order: 3; }
@container dtc (min-width: 800px) {
  .dtc-scroll { padding: 24px clamp(20px, 3.2cqw, 38px) calc(var(--dsh-composer-height, 152px) + 28px); }
  .dtc-dashboard { grid-template-columns: minmax(282px, 322px) minmax(0, 1fr); column-gap: clamp(16px, 2.2cqw, 26px); }
  .dtc-dashboard > .dtc-col-side,
  .dtc-dashboard > .dtc-col-main { order: 0; }
  .dtc-dashboard > .dtc-footnote { order: 3; }
  .dtc-dashboard .dtc-card { margin-bottom: 13px; }
  .dtc-dashboard .dtc-task-prompt { -webkit-line-clamp: 3; }
}

/* header */
.dtc-header { display: flex; align-items: center; gap: 11px; margin-bottom: 12px; padding: 0 2px; }
.dtc-brand {
  display: grid; place-items: center; flex: 0 0 auto;
  width: 40px; height: 40px; border-radius: 13px;
  color: #05151a;
  background: linear-gradient(145deg, #6ff4e3 0%, #66c9ee 46%, #9c9aff 100%);
  box-shadow: 0 6px 20px rgba(70, 213, 206, 0.2), inset 0 1px 0 rgba(255,255,255,0.55);
}
.dtc-brand svg { width: 23px; height: 23px; }
.dtc-heading { min-width: 0; flex: 1 1 auto; }
.dtc-title { margin: 0; font-size: 20px; font-weight: 690; letter-spacing: 0.01em; line-height: 1.22; }
.dtc-eyebrow { margin: 2px 0 0; color: var(--dtc-faint); font-size: 10px; font-weight: 650; letter-spacing: 0.13em; text-transform: uppercase; }
.dtc-live {
  display: inline-flex; align-items: center; gap: 6px; flex: 0 0 auto;
  padding: 4px 9px; border: 1px solid rgba(66, 218, 200, 0.22);
  border-radius: 999px; color: var(--dtc-teal);
  background: rgba(66, 218, 200, 0.07);
  font-size: 11px; font-weight: 600; letter-spacing: 0.03em;
}
.dtc-live-dot { width: 5px; height: 5px; border-radius: 50%; background: currentColor; box-shadow: 0 0 0 3px rgba(66, 218, 200, 0.12); animation: dtc-pulse 2.4s ease-in-out infinite; }
.dtc-live.is-warn { color: var(--dtc-amber); border-color: rgba(243, 188, 98, 0.25); background: rgba(243, 188, 98, 0.07); }
.dtc-live.is-error { color: var(--dtc-red); border-color: rgba(255, 127, 136, 0.25); background: rgba(255, 127, 136, 0.08); }
@keyframes dtc-pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.38; } }
.dtc-icon-btn {
  display: inline-grid; place-items: center; flex: 0 0 auto;
  width: 30px; height: 30px; padding: 0; border-radius: 10px;
  color: var(--dtc-muted); background: transparent; border: 1px solid transparent;
  cursor: pointer; transition: background .16s ease, color .16s ease, border-color .16s ease;
}
.dtc-icon-btn:hover { color: var(--dtc-text); background: rgba(255,255,255,0.055); border-color: var(--dtc-line); }
.dtc-icon-btn:disabled { opacity: 0.35; cursor: not-allowed; }
.dtc-spin { animation: dtc-spin .9s linear infinite; }
@keyframes dtc-spin { to { transform: rotate(360deg); } }

/* team overview */
.dtc-overview {
  margin-bottom: 15px; padding: 12px 15px 11px;
  border: 1px solid var(--dtc-line); border-radius: 16px;
  background: linear-gradient(135deg, rgba(66,218,200,0.075), rgba(150,148,255,0.045) 55%, rgba(255,255,255,0.022));
  box-shadow: inset 0 1px 0 rgba(255,255,255,0.04), 0 10px 28px rgba(0,0,0,0.08);
}
.dtc-overview-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px 16px; }
.dtc-metric { min-width: 0; }
.dtc-metric-label { margin: 0 0 2px; color: var(--dtc-faint); font-size: 10.5px; font-weight: 650; letter-spacing: 0.08em; }
.dtc-metric-value { display: flex; align-items: baseline; flex-wrap: wrap; gap: 4px; margin: 0; line-height: 1.15; font-variant-numeric: tabular-nums; }
.dtc-metric-value strong { font-size: 23px; font-weight: 720; letter-spacing: -0.02em; color: var(--dtc-text); }
.dtc-metric-value span { color: var(--dtc-faint); font-size: 11px; font-weight: 560; }
.dtc-metric.is-ready .dtc-metric-value strong { color: var(--dtc-teal); }
.dtc-metric.is-partial .dtc-metric-value strong { color: var(--dtc-amber); }
.dtc-metric-note { margin-top: 4px; color: var(--dtc-muted); font-size: 11px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dtc-continuity { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 9px; margin-top: 10px; padding-top: 9px; border-top: 1px solid var(--dtc-line-soft); }
.dtc-continuity-label { display: inline-flex; align-items: center; gap: 5px; color: var(--dtc-faint); font-size: 10.5px; font-weight: 600; letter-spacing: 0.04em; white-space: nowrap; }
.dtc-continuity-label svg { color: var(--dtc-violet); }
.dtc-continuity-chips { display: flex; flex-wrap: wrap; gap: 5px; min-width: 0; }
.dtc-continuity-chip { padding: 1px 7px; border-radius: 999px; border: 1px solid rgba(150,148,255,0.16); background: rgba(150,148,255,0.075); color: var(--dtc-muted); font-size: 10.5px; line-height: 1.55; white-space: nowrap; font-variant-numeric: tabular-nums; }
.dtc-continuity-chip b { color: var(--dtc-text); font-weight: 650; }

/* generic panels */
.dtc-card {
  position: relative;
  margin-bottom: 12px; padding: 13px 14px 12px;
  background: linear-gradient(155deg, rgba(255,255,255,0.043), rgba(255,255,255,0.014) 58%, rgba(255,255,255,0.024));
  border: 1px solid var(--dtc-line);
  border-radius: 15px;
  box-shadow: 0 8px 26px rgba(0, 0, 0, 0.09), inset 0 1px 0 rgba(255, 255, 255, 0.035);
}
.dtc-card-head { display: flex; align-items: center; gap: 8px; min-width: 0; margin-bottom: 9px; }
.dtc-card-title { display: inline-flex; align-items: center; gap: 7px; min-width: 0; margin: 0; font-size: 12.5px; font-weight: 660; letter-spacing: 0.02em; }
.dtc-card-title svg { flex: 0 0 auto; color: var(--dtc-muted); }
.dtc-card-meta { margin-left: auto; color: var(--dtc-faint); font-size: 10.5px; white-space: nowrap; font-variant-numeric: tabular-nums; }

/* lead */
.dtc-lead { overflow: hidden; padding: 12px 13px 11px; }
.dtc-lead::before { content: ""; position: absolute; inset: 0; pointer-events: none; background: radial-gradient(90% 150% at 100% 0%, rgba(243, 188, 98, 0.115), transparent 60%); }
.dtc-lead-top { position: relative; display: flex; align-items: center; gap: 10px; }
.dtc-avatar {
  position: relative; display: grid; place-items: center; flex: 0 0 auto;
  width: 36px; height: 36px; border-radius: 11px;
  font-size: 13.5px; font-weight: 700; letter-spacing: 0.01em;
}
.dtc-avatar.is-lead { color: #2d1d04; background: linear-gradient(145deg, #ffe0a1, #f3b555); box-shadow: 0 5px 15px rgba(243, 188, 98, 0.18), inset 0 1px 0 rgba(255,255,255,0.55); }
.dtc-avatar.is-worker { color: #9bf6ec; background: linear-gradient(145deg, rgba(66,218,200,0.2), rgba(150,148,255,0.18)); border: 1px solid rgba(110, 226, 216, 0.22); }
.dtc-avatar.is-pending { color: var(--dtc-faint); background: rgba(255,255,255,0.035); border: 1px dashed rgba(255,255,255,0.14); animation: dtc-breathe 1.7s ease-in-out infinite; }
@keyframes dtc-breathe { 0%, 100% { opacity: 0.55; } 50% { opacity: 1; } }
.dtc-avatar-badge { position: absolute; right: -4px; bottom: -4px; display: grid; place-items: center; width: 17px; height: 17px; border-radius: 50%; color: #2d1d04; background: #ffd98c; border: 2px solid #1a1c22; }
.dtc-lead-info { flex: 1 1 auto; min-width: 0; }
.dtc-lead-name-row { display: flex; align-items: center; flex-wrap: wrap; gap: 5px 6px; }
.dtc-lead-name { font-size: 13.5px; font-weight: 690; letter-spacing: 0.01em; }
.dtc-protected { display: inline-flex; align-items: center; gap: 3px; padding: 1px 6px; border-radius: 6px; color: var(--dtc-amber); background: rgba(243, 188, 98, 0.11); border: 1px solid rgba(243, 188, 98, 0.19); font-size: 10px; font-weight: 650; letter-spacing: 0.03em; }
.dtc-lead-sub { margin-top: 2px; color: var(--dtc-faint); font-size: 11px; }
.dtc-lead-note { position: relative; display: flex; gap: 7px; align-items: flex-start; margin-top: 9px; padding-top: 8px; border-top: 1px solid var(--dtc-line-soft); color: var(--dtc-muted); font-size: 11px; line-height: 1.55; }
.dtc-lead-note svg { flex: 0 0 auto; margin-top: 2px; color: var(--dtc-amber); opacity: 0.9; }

/* status pills */
.dtc-tone { display: inline-flex; align-items: center; gap: 5px; flex: 0 0 auto; padding: 1px 7px; border-radius: 999px; font-size: 10.5px; font-weight: 600; line-height: 1.55; white-space: nowrap; border: 1px solid transparent; }
.dtc-tone::before { content: ""; width: 5px; height: 5px; border-radius: 50%; background: currentColor; opacity: 0.95; }
.dtc-tone-teal { color: var(--dtc-teal); background: var(--dtc-teal-soft); border-color: rgba(66, 218, 200, 0.16); }
.dtc-tone-violet { color: var(--dtc-violet); background: var(--dtc-violet-soft); border-color: rgba(150, 148, 255, 0.17); }
.dtc-tone-idle { color: var(--dtc-muted); background: rgba(255,255,255,0.04); border-color: var(--dtc-line-soft); }
.dtc-tone-amber { color: var(--dtc-amber); background: var(--dtc-amber-soft); border-color: rgba(243, 188, 98, 0.17); }
.dtc-tone-red { color: var(--dtc-red); background: var(--dtc-red-soft); border-color: rgba(255, 127, 136, 0.17); }
.dtc-tone-green { color: var(--dtc-green); background: var(--dtc-green-soft); border-color: rgba(104, 219, 162, 0.17); }
.dtc-tone-amber::before, .dtc-tone-teal::before { animation: dtc-pulse 1.9s ease-in-out infinite; }

/* long-term roster */
.dtc-roster-card { padding-bottom: 11px; }
.dtc-roster { display: flex; flex-direction: column; gap: 5px; }
.dtc-member {
  display: flex; align-items: center; gap: 9px; min-width: 0;
  padding: 7px 8px; border-radius: 11px;
  background: rgba(255,255,255,0.022); border: 1px solid var(--dtc-line-soft);
  transition: background .16s ease, border-color .16s ease;
}
.dtc-member:hover { background: rgba(255,255,255,0.042); border-color: var(--dtc-line); }
.dtc-member.is-working { border-color: rgba(66,218,200,0.20); background: linear-gradient(90deg, rgba(66,218,200,0.055), rgba(66,218,200,0.018)); }
.dtc-member .dtc-avatar { width: 28px; height: 28px; border-radius: 9px; font-size: 11.5px; }
.dtc-member-main { flex: 1 1 auto; min-width: 0; }
.dtc-member-name { display: flex; align-items: center; gap: 5px; min-width: 0; font-size: 12px; font-weight: 640; white-space: nowrap; overflow: hidden; }
.dtc-member-label { flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.dtc-member-role { flex: 0 0 auto; color: var(--dtc-faint); font-size: 10px; font-weight: 450; }
.dtc-member-job { margin-top: 1px; color: var(--dtc-teal); font-size: 10.5px; line-height: 1.5; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dtc-member-job.is-idle { color: var(--dtc-faint); }
.dtc-member-meta { display: flex; align-items: center; gap: 5px; min-width: 0; margin-top: 2px; color: var(--dtc-faint); font-size: 9.8px; line-height: 1.45; overflow: hidden; }
.dtc-member-handoff { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--dtc-muted); }
.dtc-member-continuity { flex: 0 1 auto; min-width: 0; margin-left: auto; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--dtc-faint); font-variant-numeric: tabular-nums; }
.dtc-member-stats { flex: 0 0 auto; display: flex; flex-direction: column; align-items: flex-end; gap: 3px; text-align: right; }
.dtc-member-done { color: var(--dtc-faint); font-size: 9.8px; font-variant-numeric: tabular-nums; white-space: nowrap; line-height: 1.35; }
.dtc-roster-empty { padding: 9px 4px 4px; color: var(--dtc-faint); font-size: 11px; line-height: 1.6; text-align: center; }
.dtc-roster-more {
  display: flex; align-items: center; justify-content: center; gap: 5px; width: 100%;
  margin-top: 7px; padding: 5px 8px; border-radius: 9px;
  border: 1px solid var(--dtc-line-soft); background: rgba(255,255,255,0.022);
  color: var(--dtc-muted); font-size: 10.5px !important; cursor: pointer;
  transition: background .15s ease, color .15s ease, border-color .15s ease;
}
.dtc-roster-more:hover { color: var(--dtc-teal); background: rgba(66,218,200,0.06); border-color: rgba(66,218,200,0.24); }

/* team seats */
.dtc-seat-readout { display: flex; align-items: baseline; gap: 5px; margin-left: auto; white-space: nowrap; }
.dtc-seat-readout strong { font-size: 19px; font-weight: 720; line-height: 1; letter-spacing: -0.02em; color: var(--dtc-text); font-variant-numeric: tabular-nums; }
.dtc-seat-readout span { color: var(--dtc-faint); font-size: 10.5px; }
.dtc-slider-row { display: flex; align-items: center; gap: 10px; margin: 3px 0 8px; }
.dtc-step {
  display: grid; place-items: center; flex: 0 0 auto;
  width: 30px; height: 30px; padding: 0; border-radius: 10px;
  color: var(--dtc-text); background: rgba(255,255,255,0.045);
  border: 1px solid var(--dtc-line); cursor: pointer;
  transition: background .15s ease, border-color .15s ease, transform .1s ease, opacity .15s ease;
}
.dtc-step:hover:not(:disabled) { background: rgba(66, 218, 200, 0.12); border-color: rgba(66, 218, 200, 0.35); color: var(--dtc-teal); }
.dtc-step:active:not(:disabled) { transform: scale(0.94); }
.dtc-step:disabled { opacity: 0.28; cursor: not-allowed; }
.dtc-range-wrap { position: relative; flex: 1 1 auto; height: 30px; display: flex; align-items: center; min-width: 0; }
.dtc-range { --dtc-pct: 0%; width: 100%; height: 22px; margin: 0; padding: 0; appearance: none; -webkit-appearance: none; outline: none; background: transparent; cursor: pointer; accent-color: var(--dtc-teal); }
.dtc-range::-webkit-slider-runnable-track { height: 5px; border-radius: 99px; background: linear-gradient(90deg, var(--dtc-teal) 0%, #6fd8ea var(--dtc-pct), rgba(255,255,255,0.12) var(--dtc-pct), rgba(255,255,255,0.12) 100%); }
.dtc-range::-webkit-slider-thumb { -webkit-appearance: none; width: 17px; height: 17px; margin-top: -6px; border-radius: 50%; background: #f6fbfc; border: 3px solid #1b5154; box-shadow: 0 0 0 1px rgba(66, 218, 200, 0.7), 0 2px 9px rgba(0,0,0,0.4), 0 0 14px rgba(66,218,200,0.38); }
.dtc-range::-moz-range-track { height: 5px; border-radius: 99px; background: rgba(255,255,255,0.12); }
.dtc-range::-moz-range-progress { height: 5px; border-radius: 99px; background: linear-gradient(90deg, var(--dtc-teal), #6fd8ea); }
.dtc-range::-moz-range-thumb { width: 13px; height: 13px; border-radius: 50%; background: #f6fbfc; border: 3px solid #1b5154; box-shadow: 0 0 0 1px rgba(66, 218, 200, 0.7), 0 0 14px rgba(66,218,200,0.38); }
.dtc-range:disabled { opacity: 0.5; cursor: wait; }
.dtc-range:focus-visible::-webkit-slider-thumb { box-shadow: 0 0 0 3px rgba(66, 218, 200, 0.5), 0 2px 9px rgba(0,0,0,0.4); }
.dtc-seat-scale { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 4px 2px; padding: 0 2px; margin-bottom: 8px; }
.dtc-seat-pip {
  display: inline-flex; align-items: center; justify-content: center; gap: 2px;
  height: 22px; min-width: 23px; padding: 0 5px; border-radius: 7px;
  border: 1px solid transparent; background: transparent; color: var(--dtc-faint);
  font-size: 10.5px; font-weight: 620; font-variant-numeric: tabular-nums; cursor: pointer;
  transition: background .15s ease, color .15s ease, border-color .15s ease;
}
.dtc-seat-pip:hover:not(:disabled) { background: rgba(255,255,255,0.05); color: var(--dtc-text); }
.dtc-seat-pip:disabled { cursor: wait; opacity: 0.6; }
.dtc-seat-pip.is-on { color: var(--dtc-teal); background: rgba(66,218,200,0.11); border-color: rgba(66,218,200,0.2); }
.dtc-seat-pip.is-lead { color: var(--dtc-amber); background: rgba(243,188,98,0.11); border-color: rgba(243,188,98,0.2); cursor: default; }
.dtc-seat-caption { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 7px; margin: 0; color: var(--dtc-faint); font-size: 10.5px; line-height: 1.55; }
.dtc-seat-caption strong { color: var(--dtc-muted); font-weight: 600; }
.dtc-saving { display: inline-flex; align-items: center; gap: 5px; margin-left: auto; color: var(--dtc-amber); font-size: 10.5px; white-space: nowrap; }

/* current task */
.dtc-task { overflow: hidden; }
.dtc-task.is-active { border-color: rgba(66,218,200,0.19); background: linear-gradient(150deg, rgba(66,218,200,0.062), rgba(255,255,255,0.022) 55%, rgba(255,255,255,0.028)); }
.dtc-task.is-completed { background: linear-gradient(155deg, rgba(255,255,255,0.032), rgba(255,255,255,0.013)); box-shadow: 0 6px 20px rgba(0,0,0,0.07); }
.dtc-task-prompt {
  margin: 0 0 9px; padding: 8px 10px; border-radius: 10px;
  color: var(--dtc-text); background: rgba(0,0,0,0.16); border: 1px solid var(--dtc-line-soft);
  font-size: 12px; line-height: 1.62; overflow-wrap: anywhere;
  display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden;
}
.dtc-task.is-completed .dtc-task-prompt { -webkit-line-clamp: 2; color: var(--dtc-muted); }
.dtc-task-prompt.is-expanded { display: block; }
.dtc-task-bottom { display: flex; align-items: center; flex-wrap: wrap; gap: 5px 9px; }
.dtc-task-numbers { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 2px 5px; margin-left: auto; color: var(--dtc-faint); font-size: 10.5px; white-space: normal; font-variant-numeric: tabular-nums; }
.dtc-task-numbers b { color: var(--dtc-muted); font-weight: 620; }
.dtc-progress { height: 4px; margin-top: 9px; border-radius: 99px; background: rgba(255,255,255,0.075); overflow: hidden; }
.dtc-progress > i { display: block; height: 100%; border-radius: inherit; background: linear-gradient(90deg, var(--dtc-teal), var(--dtc-violet)); transition: width .35s ease; box-shadow: 0 0 9px rgba(66,218,200,0.45); }
.dtc-task-empty { display: flex; align-items: flex-start; gap: 10px; padding: 1px; }
.dtc-task-empty-icon { display: grid; place-items: center; flex: 0 0 auto; width: 31px; height: 31px; border-radius: 10px; color: var(--dtc-teal); background: rgba(66,218,200,0.08); border: 1px solid rgba(66,218,200,0.14); }
.dtc-task-empty strong { display: block; margin-bottom: 2px; font-size: 12.5px; font-weight: 630; }
.dtc-task-empty p { margin: 0; color: var(--dtc-faint); font-size: 11.5px; line-height: 1.62; }

/* collaboration tabs */
.dtc-coordination { padding-bottom: 13px; }
.dtc-tabs { display: flex; align-items: center; gap: 2px; padding: 3px; margin-bottom: 11px; border-radius: 10px; background: rgba(0,0,0,0.17); border: 1px solid var(--dtc-line-soft); }
.dtc-tab {
  flex: 1 1 0; display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  min-height: 28px; padding: 4px 8px; border: 1px solid transparent; border-radius: 8px;
  background: transparent; color: var(--dtc-muted); font-size: 12px !important; font-weight: 580;
  cursor: pointer; transition: background .15s ease, color .15s ease, border-color .15s ease;
}
.dtc-tab:hover { color: var(--dtc-text); }
.dtc-tab.is-active { color: var(--dtc-text); background: rgba(255,255,255,0.07); border-color: rgba(255,255,255,0.06); box-shadow: 0 2px 6px rgba(0,0,0,0.12); }
.dtc-tab-count { min-width: 17px; padding: 0 4px; border-radius: 5px; background: rgba(255,255,255,0.07); color: var(--dtc-faint); font-size: 10.5px; line-height: 17px; text-align: center; font-variant-numeric: tabular-nums; }
.dtc-tab.is-active .dtc-tab-count { color: var(--dtc-teal); background: rgba(66,218,200,0.1); }
.dtc-empty-state { padding: 22px 12px 20px; text-align: center; color: var(--dtc-faint); }
.dtc-empty-state .dtc-empty-art { display: grid; place-items: center; width: 38px; height: 38px; margin: 0 auto 8px; border-radius: 12px; color: var(--dtc-faint); background: rgba(255,255,255,0.035); border: 1px solid var(--dtc-line-soft); }
.dtc-empty-state strong { display: block; margin-bottom: 2px; color: var(--dtc-muted); font-size: 12px; font-weight: 600; }
.dtc-empty-state p { margin: 0; font-size: 11.5px; line-height: 1.6; }

/* jobs: active + pending pickup first, history folded */
.dtc-jobs { display: flex; flex-direction: column; gap: 12px; }
.dtc-job-group { display: flex; flex-direction: column; gap: 7px; }
.dtc-group-head { display: flex; align-items: center; gap: 7px; min-width: 0; margin: 0 2px; }
.dtc-group-title { display: inline-flex; align-items: center; gap: 6px; margin: 0; flex: 0 0 auto; color: var(--dtc-muted); font-size: 11px; font-weight: 660; letter-spacing: 0.04em; }
.dtc-group-title::before { content: ""; width: 6px; height: 6px; border-radius: 50%; background: var(--dtc-faint); }
.dtc-job-group.is-pending .dtc-group-title { color: var(--dtc-amber); }
.dtc-job-group.is-pending .dtc-group-title::before { background: var(--dtc-amber); box-shadow: 0 0 0 3px rgba(243,188,98,0.11); }
.dtc-job-group.is-active .dtc-group-title { color: var(--dtc-teal); }
.dtc-job-group.is-active .dtc-group-title::before { background: var(--dtc-teal); box-shadow: 0 0 0 3px rgba(66,218,200,0.11); animation: dtc-pulse 1.9s ease-in-out infinite; }
.dtc-group-count { flex: 0 0 auto; min-width: 17px; padding: 0 5px; border-radius: 5px; background: rgba(255,255,255,0.06); color: var(--dtc-faint); font-size: 10px; line-height: 17px; text-align: center; font-variant-numeric: tabular-nums; }
.dtc-group-hint { min-width: 0; margin-left: auto; color: var(--dtc-faint); font-size: 10.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dtc-list { display: flex; flex-direction: column; gap: 7px; }
.dtc-job { padding: 10px 11px 9px; border-radius: 12px; border: 1px solid var(--dtc-line-soft); background: rgba(255,255,255,0.023); transition: border-color .16s ease, background .16s ease; }
.dtc-job:hover { border-color: var(--dtc-line); background: rgba(255,255,255,0.035); }
.dtc-job.is-running { border-color: rgba(66,218,200,0.21); background: linear-gradient(110deg, rgba(66,218,200,0.055), rgba(66,218,200,0.018)); }
.dtc-job.is-pending { border-color: rgba(243,188,98,0.26); background: linear-gradient(110deg, rgba(243,188,98,0.075), rgba(243,188,98,0.018)); box-shadow: 0 4px 16px rgba(0,0,0,0.08); }
.dtc-job.is-pending:hover { border-color: rgba(243,188,98,0.38); background: linear-gradient(110deg, rgba(243,188,98,0.095), rgba(243,188,98,0.022)); }
.dtc-job.is-history { padding: 8px 10px; border-radius: 10px; background: rgba(255,255,255,0.018); box-shadow: none; }
.dtc-job.is-history.is-failed { border-color: rgba(255,127,136,0.17); }
.dtc-job-head { display: flex; align-items: flex-start; gap: 7px; }
.dtc-job-title { flex: 1 1 auto; min-width: 0; font-size: 12px; font-weight: 620; line-height: 1.55; overflow-wrap: anywhere; }
.dtc-job.is-history .dtc-job-title { color: var(--dtc-muted); font-size: 11.5px; font-weight: 580; }
.dtc-job-meta { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 8px; margin-top: 5px; color: var(--dtc-faint); font-size: 10.5px; font-variant-numeric: tabular-nums; }
.dtc-job-assignee { display: inline-flex; align-items: center; gap: 4px; color: var(--dtc-muted); font-weight: 560; }
.dtc-job-delivery { display: inline-flex; align-items: center; gap: 3px; margin-left: auto; white-space: nowrap; }
.dtc-job-delivery.is-delivered { color: var(--dtc-green); }
.dtc-job-delivery.is-waiting { color: var(--dtc-amber); }
.dtc-job-result { margin: 7px 0 0; padding: 8px 9px; border-radius: 8px; background: rgba(0,0,0,0.14); border: 1px solid var(--dtc-line-soft); color: var(--dtc-muted); font-size: 11px; line-height: 1.65; overflow-wrap: anywhere; white-space: pre-wrap; }
.dtc-job-result.is-collapsed { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; white-space: normal; }
.dtc-receipt-full { max-height: 300px; margin: 7px 0 0; padding: 9px 10px; overflow: auto; border-radius: 8px; border: 1px solid var(--dtc-line-soft); background: rgba(0,0,0,0.20); color: var(--dtc-muted); font: 11px/1.68 ui-monospace, "Cascadia Code", Consolas, monospace; white-space: pre-wrap; overflow-wrap: anywhere; scrollbar-width: thin; }
.dtc-job-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 3px 12px; margin-top: 4px; }
.dtc-job-result-btn { display: inline-flex; align-items: center; gap: 3px; margin: 0; padding: 1px 0; border: 0; background: transparent; color: var(--dtc-teal); font-size: 10.5px !important; cursor: pointer; }
.dtc-job-result-btn:hover { text-decoration: underline; text-underline-offset: 2px; }
.dtc-quiet-line { display: flex; align-items: center; justify-content: center; gap: 5px; padding: 4px 2px 1px; color: var(--dtc-faint); font-size: 10.5px; text-align: center; }
.dtc-quiet-line svg { color: var(--dtc-green); opacity: 0.8; }
.dtc-history { margin-top: 1px; padding-top: 9px; border-top: 1px solid var(--dtc-line-soft); }
.dtc-history-toggle {
  display: flex; align-items: center; gap: 6px; width: 100%; padding: 5px 7px; border-radius: 9px;
  border: 1px solid var(--dtc-line-soft); background: rgba(255,255,255,0.018);
  color: var(--dtc-faint); cursor: pointer; text-align: left;
  transition: background .15s ease, border-color .15s ease, color .15s ease;
}
.dtc-history-toggle:hover { color: var(--dtc-muted); background: rgba(255,255,255,0.035); border-color: var(--dtc-line); }
.dtc-history-toggle .dtc-group-title { color: var(--dtc-muted); }
.dtc-history-toggle .dtc-group-title::before { background: var(--dtc-faint); box-shadow: none; animation: none; }
.dtc-history-summary { flex: 1 1 auto; min-width: 0; margin-left: 2px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--dtc-faint); font-size: 10.5px; }
.dtc-history-chevron { flex: 0 0 auto; color: var(--dtc-faint); transition: transform .16s ease; }
.dtc-history-toggle.is-open .dtc-history-chevron { transform: rotate(90deg); }
.dtc-history-list { margin-top: 7px; gap: 5px; }

/* compact event timeline */
.dtc-timeline { position: relative; display: flex; flex-direction: column; gap: 0; padding: 1px 0; }
.dtc-event { position: relative; display: flex; gap: 9px; padding: 0 0 10px 0; }
.dtc-event:last-child { padding-bottom: 1px; }
.dtc-event-rail { position: relative; flex: 0 0 auto; width: 15px; display: flex; justify-content: center; }
.dtc-event-dot { position: relative; z-index: 1; width: 7px; height: 7px; margin-top: 5px; border-radius: 50%; background: var(--dtc-faint); box-shadow: 0 0 0 3px var(--dtc-bg); }
.dtc-event-rail::after { content: ""; position: absolute; top: 13px; bottom: -12px; width: 1px; background: var(--dtc-line-soft); }
.dtc-event:last-child .dtc-event-rail::after { display: none; }
.dtc-event.is-teal .dtc-event-dot { background: var(--dtc-teal); box-shadow: 0 0 0 3px var(--dtc-bg), 0 0 9px rgba(66,218,200,0.45); }
.dtc-event.is-violet .dtc-event-dot { background: var(--dtc-violet); }
.dtc-event.is-amber .dtc-event-dot { background: var(--dtc-amber); }
.dtc-event.is-red .dtc-event-dot { background: var(--dtc-red); }
.dtc-event.is-green .dtc-event-dot { background: var(--dtc-green); }
.dtc-event-body { flex: 1 1 auto; min-width: 0; }
.dtc-event-top { display: flex; align-items: baseline; flex-wrap: wrap; gap: 2px 7px; }
.dtc-event-title { color: var(--dtc-text); font-size: 11.5px; font-weight: 600; line-height: 1.55; overflow-wrap: anywhere; }
.dtc-event-time { margin-left: auto; color: var(--dtc-faint); font-size: 10px; white-space: nowrap; font-variant-numeric: tabular-nums; }
.dtc-event-text { margin-top: 2px; color: var(--dtc-muted); font-size: 11px; line-height: 1.6; overflow-wrap: anywhere; white-space: pre-wrap; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.dtc-event-route { display: inline-flex; align-items: center; gap: 3px; margin-bottom: 2px; color: var(--dtc-faint); font-size: 10px; }
.dtc-event-route b { color: var(--dtc-muted); font-weight: 560; }
.dtc-event-link { display: inline-flex; align-items: center; gap: 3px; margin: 3px 0 0; padding: 0; border: 0; background: transparent; color: var(--dtc-violet); font-size: 10.5px !important; cursor: pointer; white-space: nowrap; }
.dtc-event-link:hover { text-decoration: underline; text-underline-offset: 2px; }
.dtc-event-full { max-height: 230px; margin: 5px 0 0; padding: 8px 9px; overflow: auto; border-radius: 8px; border: 1px solid var(--dtc-line-soft); background: rgba(0,0,0,0.18); color: var(--dtc-muted); font: 10.5px/1.68 ui-monospace, "Cascadia Code", Consolas, monospace; white-space: pre-wrap; overflow-wrap: anywhere; scrollbar-width: thin; }
.dtc-more-btn { display: flex; align-items: center; justify-content: center; gap: 5px; width: 100%; margin-top: 9px; padding: 6px 8px; border-radius: 9px; border: 1px solid var(--dtc-line-soft); background: rgba(255,255,255,0.022); color: var(--dtc-muted); font-size: 10.5px !important; cursor: pointer; transition: background .15s ease, color .15s ease, border-color .15s ease; }
.dtc-more-btn:hover { color: var(--dtc-teal); background: rgba(66,218,200,0.055); border-color: rgba(66,218,200,0.22); }

/* notices and states */
.dtc-alert { display: flex; align-items: flex-start; gap: 8px; padding: 9px 10px; margin-bottom: 11px; border-radius: 11px; color: var(--dtc-red); background: rgba(255,127,136,0.075); border: 1px solid rgba(255,127,136,0.2); font-size: 11px; line-height: 1.55; overflow-wrap: anywhere; }
.dtc-alert.is-warn { color: var(--dtc-amber); background: rgba(243,188,98,0.07); border-color: rgba(243,188,98,0.18); }
.dtc-alert svg { flex: 0 0 auto; margin-top: 1px; }
.dtc-alert-body { flex: 1 1 auto; min-width: 0; }
.dtc-alert button { flex: 0 0 auto; padding: 3px 8px; border-radius: 6px; border: 1px solid currentColor; background: transparent; color: inherit; font-size: 11px !important; cursor: pointer; opacity: 0.85; }
.dtc-skeleton { border-radius: 14px; background: linear-gradient(100deg, rgba(255,255,255,0.028) 20%, rgba(255,255,255,0.06) 42%, rgba(255,255,255,0.028) 64%); background-size: 220% 100%; animation: dtc-shimmer 1.5s linear infinite; border: 1px solid var(--dtc-line-soft); }
@keyframes dtc-shimmer { from { background-position: 120% 0; } to { background-position: -120% 0; } }
.dtc-welcome { display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 360px; padding: 22px 16px; text-align: center; }
.dtc-welcome-art { position: relative; display: grid; place-items: center; width: 64px; height: 64px; margin-bottom: 14px; border-radius: 20px; color: var(--dtc-teal); background: linear-gradient(145deg, rgba(66,218,200,0.12), rgba(150,148,255,0.1)); border: 1px solid rgba(110,226,216,0.19); box-shadow: 0 12px 36px rgba(0,0,0,0.16); }
.dtc-welcome-art::before, .dtc-welcome-art::after { content: ""; position: absolute; border: 1px solid rgba(110,226,216,0.1); border-radius: 25px; pointer-events: none; }
.dtc-welcome-art::before { inset: -8px; }
.dtc-welcome-art::after { inset: -17px; border-color: rgba(110,226,216,0.045); }
.dtc-welcome h2 { margin: 0 0 6px; font-size: 15px; font-weight: 660; letter-spacing: 0.01em; }
.dtc-welcome p { max-width: 270px; margin: 0 0 13px; color: var(--dtc-muted); font-size: 12px; line-height: 1.7; }
.dtc-primary-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-height: 32px; padding: 5px 13px; border-radius: 9px; border: 1px solid rgba(66,218,200,0.23); color: var(--dtc-teal); background: rgba(66,218,200,0.09); font-size: 12px !important; font-weight: 590; cursor: pointer; transition: background .15s ease, border-color .15s ease; }
.dtc-primary-btn:hover { background: rgba(66,218,200,0.15); border-color: rgba(66,218,200,0.36); }
.dtc-footnote { margin: 12px 2px 0; padding-top: 11px; border-top: 1px solid var(--dtc-line-soft); display: flex; align-items: flex-start; gap: 6px; color: var(--dtc-faint); font-size: 10.5px; line-height: 1.6; }
.dtc-footnote svg { flex: 0 0 auto; margin-top: 1px; color: var(--dtc-teal); opacity: 0.75; }
.dtc-footnote code { font-family: ui-monospace, "Cascadia Code", Consolas, monospace; font-size: 10px; opacity: 0.9; }
.dtc-error-text { color: var(--dtc-red); }
@media (max-width: 380px) {
  .dtc-scroll { padding: 16px 12px calc(var(--dsh-composer-height, 152px) + 20px); }
  .dtc-card { padding: 11px 11px 10px; }
  .dtc-header { gap: 9px; }
  .dtc-title { font-size: 18px; }
  .dtc-live { padding: 3px 7px; font-size: 10px; }
  .dtc-overview { padding: 10px 12px; }
  .dtc-metric-value strong { font-size: 21px; }
  .dtc-group-hint { display: none; }
}
@media (max-width: 340px) {
  .dtc-live { display: none; }
  .dtc-seat-pip { min-width: 19px; padding: 0 3px; }
  .dtc-member-role { display: none; }
}
@media (prefers-reduced-motion: reduce) {
  .dtc-root *, .dtc-root *::before, .dtc-root *::after { animation-duration: 0.01ms !important; animation-iteration-count: 1 !important; transition-duration: 0.01ms !important; }
}

/* long-term reuse marks, compact receipt cards and native disclosure */
.dtc-reuse-badge { flex: 0 0 auto; margin-left: auto; padding: 0 5px; border-radius: 5px; color: var(--dtc-violet); background: rgba(150,148,255,0.10); border: 1px solid rgba(150,148,255,0.18); font-size: 9px; font-weight: 620; line-height: 1.55; letter-spacing: 0.02em; white-space: nowrap; }
.dtc-member-session { flex: 0 0 auto; margin-left: auto; color: var(--dtc-faint); font-family: ui-monospace, "Cascadia Code", Consolas, monospace; font-size: 9px; letter-spacing: 0; opacity: 0.8; white-space: nowrap; }
.dtc-member-main .dtc-member-continuity { display: block; margin-left: 0; margin-top: 1px; }
.dtc-receipt-headline { margin-top: 7px; color: var(--dtc-text); font-size: 11.5px; font-weight: 650; line-height: 1.55; overflow-wrap: anywhere; }
.dtc-job.is-history .dtc-receipt-headline { color: var(--dtc-muted); }
.dtc-receipt-meta { margin-top: 3px; color: var(--dtc-faint); font-size: 9.8px; line-height: 1.5; font-variant-numeric: tabular-nums; }
.dtc-receipt-details { margin-top: 5px; }
.dtc-receipt-details > summary { list-style: none; width: fit-content; }
.dtc-receipt-details > summary::-webkit-details-marker { display: none; }
.dtc-receipt-details[open] .dtc-details-open-label { display: none; }
.dtc-receipt-details:not([open]) .dtc-details-close-label { display: none; }
.dtc-receipt-size { color: var(--dtc-faint); font-variant-numeric: tabular-nums; }
.dtc-receipt-details .dtc-job-result-btn:hover { text-decoration: underline; text-underline-offset: 2px; }

/* Long-term reserve pool. */
.dtc-reserve-card { padding-bottom: 14px; background: linear-gradient(155deg, rgba(157, 152, 255, 0.055), rgba(141, 211, 255, 0.025) 55%, transparent 100%); }
.dtc-reserve-note { margin: 0 0 11px; color: var(--dtc-muted); font-size: 10.5px; line-height: 1.65; }
.dtc-reserve-list { display: flex; flex-direction: column; gap: 6px; }
.dtc-reserve-member { display: flex; align-items: center; gap: 9px; min-width: 0; padding: 8px 9px; border-radius: 12px; background: rgba(150, 148, 255, 0.035); border: 1px solid rgba(150, 148, 255, 0.11); }
.dtc-reserve-member .dtc-avatar { width: 28px; height: 28px; border-radius: 9px; font-size: 11.5px; }
.dtc-reserve-main { flex: 1 1 auto; min-width: 0; }
.dtc-reserve-name { display: flex; align-items: center; gap: 7px; min-width: 0; }
.dtc-reserve-label { min-width: 0; color: var(--dtc-ink); font-size: 12px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dtc-reserve-name .dtc-reuse-badge { flex: 0 0 auto; margin-left: auto; }
.dtc-reserve-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 5px 8px; margin-top: 3px; color: var(--dtc-muted); font-size: 10px; line-height: 1.45; }
.dtc-reserve-session { min-width: 0; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-family: ui-monospace, SFMono-Regular, Consolas, monospace; }
.dtc-reserve-stats { flex: 0 0 auto; display: flex; flex-direction: column; align-items: flex-end; gap: 5px; }
.dtc-reserve-more { margin: 9px 2px 0; color: var(--dtc-muted); font-size: 10px; line-height: 1.5; }

/* Unified team workspace: Team Console contributes only the live seat control; Fleet supplies the rest. */
.dtc-seat-primary { margin-bottom: 10px; }
.dtc-seat-primary .dtc-seats { margin-bottom: 0; padding: 15px 17px 13px; border-color: rgba(66,218,200,0.24); background: linear-gradient(135deg, rgba(66,218,200,0.105), rgba(150,148,255,0.06) 58%, rgba(255,255,255,0.022)); box-shadow: 0 10px 28px rgba(0,0,0,0.10), inset 0 1px 0 rgba(255,255,255,0.045); }
.dtc-seat-primary .dtc-slider-row { margin-top: 5px; gap: 12px; }
.dtc-seat-primary .dtc-seat-readout strong { font-size: 22px; }
.dtc-fleet-host { min-width: 0; color: var(--dtc-text); }
.dtc-fleet-host .lc-root { height: auto; min-height: 0; padding: 0; overflow: visible; background: transparent; color: var(--dtc-text); }
/* Retired Fleet-only panels: event inspection and file activity (including their loading placeholders). */
.dtc-fleet-host .lc-pulse-events,
.dtc-fleet-host .lc-pulse-events-skel,
.dtc-fleet-host .lc-pulse-files-slot,
.dtc-fleet-host .lc-pulse-files-skel { display: none !important; }
/* Main agent identity: a gold crown follows the lead through the seat control and every Fleet view. */
.dtc-seat-pip.is-lead { color: #ffd27a; border-color: rgba(243,188,98,0.34); background: rgba(243,188,98,0.09); }
.dtc-seat-pip.is-lead[aria-pressed="true"] { color: #2b1a02; border-color: #ffd27a; background: linear-gradient(135deg, #ffe39b, #f3ad46); box-shadow: 0 0 12px rgba(243,188,98,0.28); }
.dtc-fleet-host .lc-comms-avatar-self { position: relative; overflow: visible; box-shadow: 0 0 0 1.5px rgba(255,210,122,0.68), 0 0 10px rgba(243,188,98,0.18); }
.dtc-fleet-host .lc-comms-avatar-self::after { content: "👑"; position: absolute; z-index: 3; top: -8px; left: 50%; transform: translateX(-50%) rotate(-10deg); font: 12px/1 "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif; pointer-events: none; filter: drop-shadow(0 1px 2px rgba(0,0,0,0.55)); }
.dtc-fleet-host .lc-agent-self-badge { display: inline-flex; align-items: center; gap: 2px; color: #ffd27a; border-color: rgba(243,188,98,0.4); background: rgba(243,188,98,0.11); font-weight: 650; }
.dtc-fleet-host .lc-agent-self-badge::before { content: "👑"; font: 10px/1 "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif; }
.dtc-fleet-host .lc-inc-ledger > .lc-inc-row:first-child .lc-inc-row-name::before { content: "👑"; display: inline-block; margin-right: 3px; font-size: 10px; line-height: 1; }
.dtc-fleet-empty { display: flex; align-items: center; gap: 8px; padding: 14px 16px; border: 1px dashed var(--dtc-line); border-radius: 13px; color: var(--dtc-muted); font-size: 11.5px; line-height: 1.6; }
@media (max-width: 380px) {
  .dtc-seat-primary .dtc-seats { padding: 13px 12px 11px; }
}

`

    const ICONS = {
      crown: ['M3.2 8.2 7.7 12l4.3-7 4.3 7 4.5-3.8-1.7 9.3H4.9L3.2 8.2Z', 'M5.4 20.2h13.2'],
      refresh: ['M20 7v5h-5', 'M4 17v-5h5', 'M6.1 8.1A7 7 0 0 1 18.5 7', 'M17.9 15.9A7 7 0 0 1 5.5 17'],
      minus: ['M5 12h14'],
      plus: ['M12 5v14', 'M5 12h14'],
      lock: ['M7 10V7a5 5 0 0 1 10 0v3', 'M5 10h14v10H5z', 'M12 14v2.5'],
      shield: ['M12 3 4.5 6v5.3c0 4.4 3.1 7.8 7.5 9.7 4.4-1.9 7.5-5.3 7.5-9.7V6L12 3Z', 'm8.8 11.8 2.2 2.2 4.2-4.4'],
      spark: ['m12 3 1.7 5.3L19 10l-5.3 1.7L12 17l-1.7-5.3L5 10l5.3-1.7L12 3Z', 'm19 16 .8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8L19 16Z'],
      users: ['M16 20v-1.7a3.3 3.3 0 0 0-3.3-3.3H6.3A3.3 3.3 0 0 0 3 18.3V20', 'M9.5 11.2a3.6 3.6 0 1 0 0-7.2 3.6 3.6 0 0 0 0 7.2Z', 'M21 20v-1.7a3.3 3.3 0 0 0-2.5-3.2', 'M15.5 4.2a3.3 3.3 0 0 1 0 6.4'],
      bot: ['M12 8V4.5', 'M9 4.5h6', 'M5 8h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2Z', 'M8.5 12.5h.01', 'M15.5 12.5h.01', 'M9 15.5h6'],
      send: ['m21 3-9.8 9.8', 'M21 3 14.3 21l-3.1-8.2L3 9.7 21 3Z'],
      list: ['M8 6h12', 'M8 12h12', 'M8 18h12', 'M4 6h.01', 'M4 12h.01', 'M4 18h.01'],
      history: ['M3 12a9 9 0 1 0 2.7-6.4L3 8', 'M3 3v5h5', 'M12 7v5l3.2 2'],
      alert: ['M10.3 3.9 2.2 18a2 2 0 0 0 1.8 3h16a2 2 0 0 0 1.8-3L13.7 3.9a2 2 0 0 0-3.4 0Z', 'M12 9v4', 'M12 17h.01'],
      check: ['m5 12 4.2 4.2L19 6.5'],
      checkCircle: ['M21 11.1V12a9 9 0 1 1-5.3-8.2', 'm9 11 3 3L22 4'],
      arrow: ['M4 12h15', 'm13 6 6 6-6 6'],
      clock: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z', 'M12 7v5l3 2'],
      activity: ['M2.5 12h4l2.4-7 5.5 14 2.4-7h4.7'],
      layers: ['m12 3 9 5-9 5-9-5 9-5Z', 'm3 12 9 5 9-5', 'm3 16 9 5 9-5'],
      chevron: ['m9 5 7 7-7 7'],
      target: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z', 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z', 'M12 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z'],
      dots: ['M5 12h.01', 'M12 12h.01', 'M19 12h.01'],
    }

    function Glyph({ name, size = 15, className, strokeWidth = 1.8 }) {
      const paths = ICONS[name] || ICONS.dots
      return h(
        'svg',
        {
          className, width: size, height: size, viewBox: '0 0 24 24', fill: 'none',
          stroke: 'currentColor', strokeWidth, strokeLinecap: 'round', strokeLinejoin: 'round',
          'aria-hidden': 'true', focusable: 'false',
        },
        paths.map((d, index) => h('path', { key: index, d })),
      )
    }

    const STATUS_MAP = {
      idle: ['待命', 'idle'], ready: ['待命', 'idle'], waiting: ['待命', 'idle'],
      parked: ['长期待命', 'violet'],
      warming: ['入职中', 'amber'], starting: ['启动中', 'amber'], pending: ['待处理', 'amber'], queued: ['排队中', 'idle'], 'pending-approval': ['等待确认', 'amber'],
      working: ['工作中', 'teal'], running: ['工作中', 'teal'], active: ['进行中', 'teal'], assigned: ['执行中', 'teal'], in_progress: ['执行中', 'teal'],
      done: ['已完成', 'green'], completed: ['已完成', 'green'], succeeded: ['已完成', 'green'], success: ['已完成', 'green'], delivered: ['已回传', 'green'], error: ['异常', 'red'], failed: ['失败', 'red'], cancelled: ['已取消', 'idle'], aborted: ['已中止', 'amber'], timeout: ['超时', 'amber'], retry: ['重试中', 'amber'], stopped: ['已停止', 'idle'], blocked: ['受阻', 'red'],
    }
    function statusInfo(status) {
      const key = typeof status === 'string' ? status : ''
      if (key && Object.hasOwn(STATUS_MAP, key)) return STATUS_MAP[key]
      return [toText(status, '') || '未知', 'idle']
    }
    function Tone({ status, children, label }) {
      const [defaultLabel, tone] = statusInfo(status)
      return h('span', { className: `dtc-tone dtc-tone-${tone}` }, children || label || defaultLabel)
    }

    function fmtClock(value) {
      const date = value == null ? null : new Date(value)
      if (!date || Number.isNaN(date.getTime())) return '--:--:--'
      try {
        return new Intl.DateTimeFormat('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).format(date)
      } catch {
        return date.toTimeString().slice(0, 8)
      }
    }
    function fmtDuration(ms) {
      const seconds = Math.max(0, Math.round((Number(ms) || 0) / 1000))
      if (seconds < 60) return `${seconds} 秒`
      const minutes = Math.floor(seconds / 60)
      if (minutes < 60) return `${minutes} 分 ${String(seconds % 60).padStart(2, '0')} 秒`
      return `${Math.floor(minutes / 60)} 小时 ${String(minutes % 60).padStart(2, '0')} 分`
    }
    function shortSession(id) {
      if (!id) return '—'
      return String(id).length > 15 ? `${String(id).slice(0, 7)}…${String(id).slice(-5)}` : String(id)
    }
    function memberInitial(member) {
      const name = member.display || member.name || 'A'
      return String(name).replace(/^智能体\s*/, '').trim().slice(0, 1).toUpperCase() || 'A'
    }

    // Expanding to the full 8-seat team may wait for several teammates to
    // finish warming up; 12s was too short and showed a false timeout after
    // the server had already applied the new seat count.
    const REQUEST_TIMEOUT_MS = 45000
    const MEMBER_READY = new Set(['idle', 'working'])
    const MEMBER_WARMING = new Set(['warming'])
    const MEMBER_KNOWN = new Set(['idle', 'working', 'warming', 'error', 'terminating'])

    function isRecord(value) {
      return value !== null && typeof value === 'object' && !Array.isArray(value)
    }
    function toText(value, fallback = '') {
      if (typeof value === 'string') return value
      if (typeof value === 'number' || typeof value === 'boolean') return String(value)
      return fallback
    }
    function errorText(error, fallback = '操作失败，请稍后重试。') {
      if (error == null) return fallback
      if (typeof error === 'string') return error.trim() || fallback
      if (error instanceof Error) return toText(error.message, '') || fallback
      if (isRecord(error)) {
        const direct = toText(error.error, '') || toText(error.message, '') || toText(error.msg, '')
        if (direct.trim()) return direct
        try {
          const serialized = JSON.stringify(error)
          if (serialized && serialized !== '{}' && serialized !== '[]') return serialized
        } catch {}
      }
      return toText(error, '') || fallback
    }
    function toFiniteInt(value, fallback) {
      const numeric = Number(value)
      return Number.isFinite(numeric) ? Math.trunc(numeric) : fallback
    }
    function toPositiveInt(value, fallback) {
      const numeric = toFiniteInt(value, fallback)
      return numeric > 0 ? numeric : fallback
    }
    const CONTINUITY_FIELDS = [
      { key: 'handoffs', label: '交接', short: '交接' },
      { key: 'reused', label: '成员复用', short: '复用' },
      { key: 'coldResumes', label: '冷恢复', short: '冷恢复' },
    ]
    function normalizeState(raw) {
      if (!isRecord(raw)) return null
      const normalizeMember = (member, index, fallbackPrefix) => ({
        ...member,
        id: member.id ?? `${fallbackPrefix}-${index}`,
        name: toText(member.name, ''),
        display: toText(member.display, ''),
        status: toText(member.status, ''),
        sessionShort: toText(member.sessionShort, ''),
        reused: member.reused === true,
        currentJobTitle: member.currentJobTitle == null ? null : (toText(member.currentJobTitle, '') || null),
        completedJobs: toFiniteInt(member.completedJobs, 0),
        failedJobs: toFiniteInt(member.failedJobs, 0),
        continuity: readContinuity(member.continuity),
      })
      const members = (Array.isArray(raw.members) ? raw.members.filter(isRecord) : []).map((member, index) => normalizeMember(member, index, 'member'))
      const reserve = (Array.isArray(raw.reserve) ? raw.reserve.filter(isRecord) : []).map((member, index) => ({
        ...normalizeMember(member, index, 'reserve'),
      }))
      const rawMetrics = isRecord(raw.metrics) ? raw.metrics : {}
      const metrics = {
        ...rawMetrics,
        reserveMembers: Math.max(reserve.length, Math.max(0, toFiniteInt(rawMetrics.reserveMembers, 0))),
        longTermMembers: Math.max(1 + members.length + reserve.length, Math.max(0, toFiniteInt(rawMetrics.longTermMembers, 0))),
      }
      const lead = isRecord(raw.lead) ? { ...raw.lead, display: toText(raw.lead.display, ''), status: toText(raw.lead.status, '') } : null
      const jobs = (Array.isArray(raw.jobs) ? raw.jobs.filter(isRecord) : []).map((job) => ({
        ...job,
        title: toText(job.title, ''),
        assignee: toText(job.assignee, ''),
        status: toText(job.status, ''),
        result: job.result == null ? null : toText(job.result, ''),
      }))
      const events = (Array.isArray(raw.events) ? raw.events.filter(isRecord) : []).map((event) => ({
        ...event,
        kind: toText(event.kind, ''),
        title: toText(event.title, ''),
        text: toText(event.text, ''),
        from: toText(event.from, ''),
        to: toText(event.to, ''),
      }))
      const rawTask = isRecord(raw.task) ? raw.task : null
      const task = rawTask ? { ...rawTask, prompt: toText(rawTask.prompt, '') } : null
      const minSeats = Math.max(1, toPositiveInt(raw.minSeats, 1))
      const maxSeats = Math.max(minSeats, toPositiveInt(raw.maxSeats, 8))
      const desiredSeats = Math.min(maxSeats, Math.max(minSeats, toFiniteInt(raw.desiredSeats, minSeats)))
      // Warming teammates are listed by name in `members`; count them as pending hires,
      // never as seated, and never render an extra anonymous placeholder for them.
      const derivedReady = 1 + members.filter((member) => MEMBER_READY.has(member.status)).length
      const derivedWarm = members.filter((member) => MEMBER_WARMING.has(member.status)).length
      const hasKnownStatuses = members.some((member) => MEMBER_KNOWN.has(member.status))
      const serverActual = toFiniteInt(raw.actualSeats, NaN)
      const serverWarm = Math.max(0, toFiniteInt(raw.pendingHires, 0))
      return {
        ...raw,
        available: raw.available === true,
        minSeats,
        maxSeats,
        desiredSeats,
        actualSeats: Math.max(1, hasKnownStatuses ? derivedReady : (Number.isFinite(serverActual) ? serverActual : derivedReady)),
        pendingHires: Math.max(derivedWarm, serverWarm),
        lead,
        members,
        reserve,
        metrics,
        task,
        jobs,
        events,
        lastError: raw.lastError == null || raw.lastError === '' ? null : errorText(raw.lastError, ''),
        continuity: readContinuity(raw.continuity),
      }
    }

    async function request(sessionId, action, body, signal) {
      const isPost = action === 'seats'
      const url = `${API_BASE}/${action}${!isPost && sessionId ? `?sessionId=${encodeURIComponent(sessionId)}` : ''}`
      const controller = typeof AbortController === 'function' ? new AbortController() : null
      let timedOut = false
      let timeout = null
      const forwardAbort = () => { if (controller) controller.abort() }
      if (signal) {
        if (signal.aborted) forwardAbort()
        else if (typeof signal.addEventListener === 'function') signal.addEventListener('abort', forwardAbort, { once: true })
      }
      if (controller) timeout = setTimeout(() => { timedOut = true; controller.abort() }, REQUEST_TIMEOUT_MS)
      const timeoutMessage = () => new Error(isPost
        ? `调整席位超时（${Math.round(REQUEST_TIMEOUT_MS / 1000)} 秒），请点击重试。`
        : `请求超时（${Math.round(REQUEST_TIMEOUT_MS / 1000)} 秒），请重试。`)

      let response
      try {
        try {
          response = await fetch(url, {
            method: isPost ? 'POST' : 'GET',
            cache: 'no-store',
            credentials: 'same-origin',
            headers: isPost ? { 'Content-Type': 'application/json' } : undefined,
            body: isPost ? JSON.stringify({ ...body, sessionId }) : undefined,
            signal: controller ? controller.signal : (signal || undefined),
          })
        } catch (error) {
          if (error && error.name === 'AbortError') {
            if (timedOut) throw timeoutMessage()
            throw error
          }
          throw new Error('无法连接团队控制台，请确认插件宿主仍在运行。')
        }
        let payload = null
        let parsed = false
        try { payload = await response.json(); parsed = true } catch (error) {
          if (timedOut) throw timeoutMessage()
          if (error && error.name === 'AbortError') throw error
        }
        if (!response.ok) {
          const detail = isRecord(payload) ? (errorText(payload.error, '') || errorText(payload.message, '')) : ''
          const failure = new Error(detail || (parsed ? `请求失败（HTTP ${response.status}）` : `请求失败（HTTP ${response.status}，响应不是有效的 JSON）`))
          if (isRecord(payload)) { failure.payload = payload; failure.status = response.status }
          throw failure
        }
        if (!parsed || !isRecord(payload)) throw new Error(parsed ? '团队控制台返回了无法识别的响应。' : '团队控制台返回了空响应或非 JSON 内容。')
        if (payload.ok === false) {
          const failure = new Error(errorText(payload.error ?? payload.message, '请求失败，请稍后重试。'))
          failure.payload = payload
          failure.status = response.status
          throw failure
        }
        return payload
      } finally {
        if (timeout) clearTimeout(timeout)
        if (signal && typeof signal.removeEventListener === 'function') signal.removeEventListener('abort', forwardAbort)
      }
    }

    function useTeamState(sessionId) {
      const [data, setData] = useState(null)
      const [error, setError] = useState(null)
      const [loading, setLoading] = useState(true)
      const [tickToken, setTickToken] = useState(0)
      const requestRef = useRef(0)
      const sessionRef = useRef(undefined)
      const applyData = useCallback((next) => {
        setData((previous) => {
          const previousRevision = Number(previous?.revision)
          const nextRevision = Number(next?.revision)
          if (previous && Number.isFinite(previousRevision) && Number.isFinite(nextRevision) && nextRevision < previousRevision) return previous
          return next
        })
      }, [])
      useEffect(() => {
        if (!sessionId) {
          requestRef.current += 1
          sessionRef.current = ''
          setData(null); setError(null); setLoading(false); return undefined
        }
        let active = true
        let timer = null
        let controller = null
        let failures = 0
        const changedSession = sessionRef.current !== sessionId
        sessionRef.current = sessionId
        if (changedSession) { setData(null); setError(null) }
        setLoading(true)
        const isHidden = () => typeof document !== 'undefined' && document.visibilityState === 'hidden'
        const nextDelay = () => {
          if (isHidden()) return 1500
          if (failures <= 0) return 900
          return Math.min(5000, 900 * (2 ** Math.min(failures, 8)))
        }
        const schedule = () => {
          if (!active) return
          if (timer) clearTimeout(timer)
          timer = setTimeout(() => {
            timer = null
            if (!active) return
            if (isHidden()) { schedule(); return }
            pull()
          }, nextDelay())
        }
        const wake = () => {
          if (!active || isHidden()) return
          if (timer) { clearTimeout(timer); timer = null }
          pull()
        }
        const pull = async () => {
          if (!active) return
          const my = ++requestRef.current
          if (controller) controller.abort()
          controller = new AbortController()
          let timedOut = false
          const timeout = setTimeout(() => { timedOut = true; controller.abort() }, 9000)
          try {
            const response = await fetch(`${API_BASE}/state?sessionId=${encodeURIComponent(sessionId)}`, { cache: 'no-store', credentials: 'same-origin', headers: { Accept: 'application/json' }, signal: controller.signal })
            let payload = null
            try { payload = await response.json() } catch (parseError) { if (timedOut) throw parseError }
            if (!response.ok) {
              const detail = isRecord(payload) ? (errorText(payload.error, '') || errorText(payload.message, '')) : ''
              throw new Error(detail || (isRecord(payload) ? `读取团队状态失败（HTTP ${response.status}）` : `读取团队状态失败（HTTP ${response.status}，响应不是有效的 JSON）`))
            }
            if (!isRecord(payload)) throw new Error('团队状态响应不是有效的 JSON 对象。')
            if (payload.ok === false || !isRecord(payload.state)) throw new Error(errorText(payload.error, '团队状态响应格式无效。'))
            const state = normalizeState(payload.state)
            if (!state) throw new Error('团队状态响应格式无效。')
            if (!active || my !== requestRef.current) return
            failures = 0
            applyData(state); setError(null); setLoading(false)
          } catch (cause) {
            if (!active || my !== requestRef.current) return
            failures += 1
            const aborted = Boolean(cause && cause.name === 'AbortError')
            const message = timedOut || aborted
              ? (timedOut ? '状态读取超时，正在重试…' : '状态读取已中断，正在重试…')
              : errorText(cause, '读取团队状态失败，正在重试…')
            setError(message)
            setLoading(false)
          } finally {
            clearTimeout(timeout)
            if (active && my === requestRef.current) schedule()
          }
        }
        if (typeof document !== 'undefined') document.addEventListener('visibilitychange', wake)
        if (typeof window !== 'undefined') window.addEventListener('focus', wake)
        pull()
        return () => {
          active = false
          if (timer) clearTimeout(timer)
          if (controller) controller.abort()
          if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', wake)
          if (typeof window !== 'undefined') window.removeEventListener('focus', wake)
        }
      }, [sessionId, tickToken, applyData])
      const refresh = useCallback(() => setTickToken((value) => value + 1), [])
      return { data, setData: applyData, error, loading, refresh }
    }

    function compactText(value, limit = 0) {
      let text = toText(value, '').replace(/\r\n?/g, '\n')
      // Preview text only: keep the raw receipt intact for the on-demand reader.
      text = text
        .replace(/^\s*```[^\n]*$/gm, '')
        .replace(/^\s*~~~[^\n]*$/gm, '')
        .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
        .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
        .replace(/(\*\*|__|~~|`)/g, '')
        .replace(/^\s{0,3}(#{1,6}|>)\s*/gm, '')
        .replace(/^\s*(?:[-*+]|\d+[.)])\s+/gm, '')
        .replace(/^\s*\|?(?:\s*:?-{2,}:?\s*\|)+\s*:?-{2,}:?\s*\|?\s*$/gm, '')
        .replace(/\s*\|\s*/g, ' · ')
        .replace(/[ \t]+\n/g, '\n')
        .replace(/\n{2,}/g, ' · ')
        .replace(/\s*\n\s*/g, ' · ')
        .replace(/[ \t]{2,}/g, ' ')
        .replace(/(?: · ){2,}/g, ' · ')
        .trim()
      if (limit > 0 && text.length > limit) text = `${text.slice(0, limit).trimEnd()}…`
      return text
    }

    function readContinuity(raw) {
      if (!isRecord(raw)) return null
      const next = {}
      for (const field of CONTINUITY_FIELDS) next[field.key] = Math.max(0, toFiniteInt(raw[field.key], 0))
      return next
    }
    function continuityShort(raw) {
      if (!isRecord(raw)) return ''
      return CONTINUITY_FIELDS
        .filter((field) => field.short && Number(raw[field.key]) > 0)
        .map((field) => `${field.short} ${toFiniteInt(raw[field.key], 0)}`)
        .join(' · ')
    }
    function summarizeContinuity(data) {
      const metrics = isRecord(data?.metrics) ? data.metrics : null
      const fromMetrics = metrics ? { handoffs: metrics.handoffs } : null
      const records = [data?.continuity, fromMetrics, ...((data?.members || []).map((member) => member.continuity))].filter(isRecord)
      if (!records.length) return null
      const total = {}
      let sum = 0
      for (const field of CONTINUITY_FIELDS) {
        total[field.key] = records.reduce((max, record) => Math.max(max, Math.max(0, toFiniteInt(record[field.key], 0))), 0)
        sum += total[field.key]
      }
      return sum > 0 ? total : null
    }

    function Header({ connected, live, error, onRefresh, refreshing, disabled }) {
      return h(
        'header', { className: 'dtc-header' },
        h('div', { className: 'dtc-brand' }, h(Glyph, { name: 'users', size: 23, strokeWidth: 1.9 })),
        h('div', { className: 'dtc-heading' },
          h('h1', { className: 'dtc-title' }, '长期团队'),
          h('p', { className: 'dtc-eyebrow' }, '理解需求 · 按需分派 · 汇总验收'),
        ),
        h('span', { className: `dtc-live${!connected ? ' is-warn' : error ? ' is-error' : ''}`, title: connected ? '每 0.9 秒同步团队状态' : '连接中断，正在重试', role: 'status' },
          h('i', { className: 'dtc-live-dot', 'aria-hidden': 'true' }),
          error && connected ? '重连中' : !connected ? '连接中' : live ? '实时同步' : '已暂停',
        ),
        h('button', { type: 'button', className: 'dtc-icon-btn', title: '立即刷新团队状态', 'aria-label': '立即刷新团队状态', disabled: disabled || refreshing, onClick: onRefresh },
          h(Glyph, { name: 'refresh', size: 15, className: refreshing ? 'dtc-spin' : '' }),
        ),
      )
    }

    function TeamOverview({ data }) {
      const members = data.members || []
      const seatedTotal = 1 + members.length
      const total = Math.max(seatedTotal, Math.max(0, toFiniteInt(data.metrics?.longTermMembers, 0)))
      const reserveCount = Math.max(0, toFiniteInt(data.metrics?.reserveMembers, 0))
      const ready = Math.min(total, Math.max(0, toFiniteInt(data.actualSeats, 1)))
      const missing = Math.max(0, seatedTotal - ready)
      const allReady = missing === 0
      const working = members.filter((member) => member.status === 'working' || member.status === 'running' || Boolean(member.currentJobId)).length
      const continuity = summarizeContinuity(data)
      return h('section', { className: 'dtc-overview', 'aria-label': '长期团队概览' },
        h('div', { className: 'dtc-overview-grid' },
          h('div', { className: 'dtc-metric' },
            h('p', { className: 'dtc-metric-label' }, '长期成员'),
            h('p', { className: 'dtc-metric-value' }, h('strong', null, total), h('span', null, '位 · 固定编制')),
            h('div', { className: 'dtc-metric-note' }, `1 位主代理 · ${Math.max(0, total - 1)} 位长期队友${reserveCount > 0 ? ` · ${reserveCount} 位待命保留` : ''}`),
          ),
          h('div', { className: `dtc-metric ${allReady ? 'is-ready' : 'is-partial'}` },
            h('p', { className: 'dtc-metric-label' }, '在线就绪'),
            h('p', { className: 'dtc-metric-value' }, h('strong', null, ready), h('span', null, `/ ${seatedTotal} 位`)),
            h('div', { className: 'dtc-metric-note' }, allReady ? (working ? `全员就绪 · ${working} 位队友执行中` : (reserveCount > 0 ? `${reserveCount} 位长期待命 · 会话仍保留` : '全员就绪 · 可随时分派')) : `${missing} 位成员正在加入，稍候就绪`),
          ),
        ),
        continuity ? h('div', { className: 'dtc-continuity', 'aria-label': '协作连续性摘要' },
          h('span', { className: 'dtc-continuity-label', title: '固定成员持续复用，上下文交接让协作不断档' }, h(Glyph, { name: 'layers', size: 11 }), '协作连续性'),
          h('div', { className: 'dtc-continuity-chips' },
            CONTINUITY_FIELDS.filter((field) => continuity[field.key] > 0).map((field) =>
              h('span', { key: field.key, className: 'dtc-continuity-chip' }, `${field.label} `, h('b', null, continuity[field.key])),
            ),
          ),
        ) : null,
      )
    }

    function LeadCard({ lead }) {
      return h(
        'section', { className: 'dtc-card dtc-lead', 'aria-label': '主智能体（受保护）' },
        h('div', { className: 'dtc-lead-top' },
          h('div', { className: 'dtc-avatar is-lead' },
            h(Glyph, { name: 'crown', size: 19, strokeWidth: 1.7 }),
            h('span', { className: 'dtc-avatar-badge' }, h(Glyph, { name: 'lock', size: 9, strokeWidth: 2.5 })),
          ),
          h('div', { className: 'dtc-lead-info' },
            h('div', { className: 'dtc-lead-name-row' },
              h('span', { className: 'dtc-lead-name' }, lead?.display || '主代理'),
              h('span', { className: 'dtc-protected' }, h(Glyph, { name: 'lock', size: 9, strokeWidth: 2.3 }), '受保护'),
              h(Tone, { status: lead?.status || 'idle' }),
            ),
            h('div', { className: 'dtc-lead-sub' }, '主持协调 · 唯一固定席位'),
          ),
        ),
        h('div', { className: 'dtc-lead-note' },
          h(Glyph, { name: 'spark', size: 13 }),
          h('span', null, '始终保留 1 席。它先判断任务是否值得并行：符合条件的才拆分指派队友，并由它验收结果、接管回传。'),
        ),
      )
    }

    function Avatar({ member, isLead, className }) {
      return h('div', { className: `dtc-avatar ${isLead ? 'is-lead' : 'is-worker'}${className ? ` ${className}` : ''}`, 'aria-hidden': 'true' },
        isLead ? h(Glyph, { name: 'crown', size: 15, strokeWidth: 1.8 }) : memberInitial(member),
      )
    }

    function memberHandoff(member, events) {
      const names = new Set([member.id, member.display, member.name].filter((value) => typeof value === 'string' && value.trim()).map((value) => value.trim()))
      if (!names.size) return ''
      for (const event of events || []) {
        const kind = String(event.kind || '').toLowerCase()
        const aboutHandoff = kind === 'handoff' || kind.startsWith('handoff') || kind === 'briefing' || /交接|简报/.test(event.title || '')
        if (!aboutHandoff) continue
        if (!names.has(event.from) && !names.has(event.to)) continue
        const text = compactText(event.text, 52) || compactText(event.title, 52)
        if (text) return text
      }
      return ''
    }

    function MemberRow({ member, events }) {
      const warming = member.status === 'warming'
      const working = member.status === 'working' || member.status === 'running' || member.status === 'active' || Boolean(member.currentJobId)
      const display = member.display || member.name || '执行队友'
      const jobText = member.currentJobTitle
        ? `执行：${member.currentJobTitle}`
        : (warming ? '正在接入工作区与工具…' : '空闲待命，有合适委派时响应')
      const handoff = memberHandoff(member, events)
      const continuity = continuityShort(member.continuity)
      const reused = member.reused === true
      const sessionShort = toText(member.sessionShort, '').trim()
      const rawLabel = toText(member.statusLabel, '').trim()
      const statusLabel = rawLabel.length > 18 ? `${rawLabel.slice(0, 18)}…` : rawLabel
      const done = Math.max(0, toFiniteInt(member.completedJobs, 0))
      const failed = Math.max(0, toFiniteInt(member.failedJobs, 0))
      return h('div', { className: `dtc-member${working ? ' is-working' : ''}`, role: 'listitem' },
        h(Avatar, { member: { ...member, display }, className: warming ? 'is-pending' : undefined }),
        h('div', { className: 'dtc-member-main' },
          h('div', { className: 'dtc-member-name' },
            h('span', { className: 'dtc-member-label' }, display),
            h('span', { className: 'dtc-member-role' }, '执行队友'),
            reused ? h('span', { className: 'dtc-reuse-badge', title: '长期成员，在新会话中继续复用' }, '长期复用') : null,
          ),
          h('div', { className: `dtc-member-job${member.currentJobTitle || warming ? '' : ' is-idle'}`, title: jobText }, jobText),
          h('div', { className: 'dtc-member-meta' },
            h('span', { className: 'dtc-member-handoff', title: handoff ? `最近交接：${handoff}` : '暂无最近交接记录' }, handoff ? `最近交接：${handoff}` : '尚无最近交接'),
            sessionShort ? h('span', { className: 'dtc-member-session', title: `成员会话：${sessionShort}` }, shortSession(sessionShort)) : null,
          ),
          continuity ? h('div', { className: 'dtc-member-continuity', title: '成员连续性：交接与长期复用' }, continuity) : null,
        ),
        h('div', { className: 'dtc-member-stats' },
          h(Tone, { status: member.status, label: statusLabel || undefined }),
          h('span', { className: 'dtc-member-done' }, `交付 ${done}${failed ? ` · 失败 ${failed}` : ''}`),
        ),
      )
    }

    const ROSTER_PREVIEW = 7
    function RosterCard({ members, events }) {
      const [expanded, setExpanded] = useState(false)
      const overflow = Math.max(0, members.length - ROSTER_PREVIEW)
      useEffect(() => { if (members.length <= ROSTER_PREVIEW) setExpanded(false) }, [members.length])
      const visible = expanded ? members : members.slice(0, ROSTER_PREVIEW)
      return h(
        'section', { className: 'dtc-card dtc-roster-card', 'aria-label': '长期团队成员' },
        h('div', { className: 'dtc-card-head' },
          h('h2', { className: 'dtc-card-title' }, h(Glyph, { name: 'users', size: 14 }), '长期成员'),
          h('span', { className: 'dtc-card-meta' }, members.length ? `${members.length} 位队友` : '暂无队友'),
        ),
        members.length ? h('div', { className: 'dtc-roster', role: 'list', 'aria-label': '长期队友名单' },
          visible.map((member, index) => h(MemberRow, {
            key: member.id ?? `member-${index}`, member, events,
          })),
        ) : h('p', { className: 'dtc-roster-empty' }, '目前只有主代理。调整下方席位后，队友会在这里长期入驻。'),
        overflow > 0 ? h('button', {
          type: 'button', className: 'dtc-roster-more', 'aria-expanded': expanded,
          onClick: () => setExpanded((value) => !value),
        }, h(Glyph, { name: 'chevron', size: 11, className: expanded ? 'dtc-history-chevron is-open' : 'dtc-history-chevron' }), expanded ? `收起成员名单（仅显示 ${ROSTER_PREVIEW} 位）` : `展开其余 ${overflow} 位队友`, h('span', { className: 'dtc-group-count' }, members.length)) : null,
      )
    }

    function ReserveRow({ member }) {
      const display = member.display || member.name || '长期队友'
      const done = Math.max(0, toFiniteInt(member.completedJobs, 0))
      const failed = Math.max(0, toFiniteInt(member.failedJobs, 0))
      const reused = member.reused === true
      const sessionShort = toText(member.sessionShort, '').trim()
      return h('div', { className: 'dtc-reserve-member', role: 'listitem' },
        h(Avatar, { member: { ...member, display } }),
        h('div', { className: 'dtc-reserve-main' },
          h('div', { className: 'dtc-reserve-name' },
            h('span', { className: 'dtc-reserve-label' }, display),
            reused ? h('span', { className: 'dtc-reuse-badge', title: '长期成员，在新会话中继续复用' }, '长期复用') : null,
          ),
          h('div', { className: 'dtc-reserve-meta' },
            sessionShort ? h('span', { className: 'dtc-reserve-session', title: `成员会话：${sessionShort}` }, `会话 ${shortSession(sessionShort)}`) : h('span', { className: 'dtc-reserve-session' }, '会话已保留'),
          ),
        ),
        h('div', { className: 'dtc-reserve-stats' },
          h(Tone, { status: 'parked' }),
          h('span', { className: 'dtc-member-done' }, `交付 ${done}${failed ? ` · 失败 ${failed}` : ''}`),
        ),
      )
    }

    function ReserveCard({ members, count }) {
      const list = Array.isArray(members) ? members : []
      const retained = Math.max(list.length, Math.max(0, toFiniteInt(count, 0)))
      if (retained <= 0) return null
      const missing = Math.max(0, retained - list.length)
      return h('section', { className: 'dtc-card dtc-reserve-card', 'aria-label': '长期待命池' },
        h('div', { className: 'dtc-card-head' },
          h('h2', { className: 'dtc-card-title' }, h(Glyph, { name: 'clock', size: 14 }), '长期待命池'),
          h('span', { className: 'dtc-card-meta' }, `${retained} 位保留`),
        ),
        h('p', { className: 'dtc-reserve-note' }, '席位缩减后，固定成员、会话与上下文仍被保留；扩容时优先归队。'),
        list.length ? h('div', { className: 'dtc-reserve-list', role: 'list', 'aria-label': '长期待命队友' },
          list.map((member, index) => h(ReserveRow, { key: member.id ?? `reserve-${index}`, member })),
        ) : null,
        missing > 0 ? h('p', { className: 'dtc-reserve-more' }, `另有 ${missing} 位长期队友处于待命保留，名单待同步。`) : null,
      )
    }

    function SeatEditor({ data, seats, setSeats, pending, onCommit, notice }) {
      const min = Math.max(1, Number(data.minSeats) || 1)
      const max = Math.max(min, Number(data.maxSeats) || 8)
      const current = Math.min(max, Math.max(min, Number(seats) || min))
      const desired = data.desiredSeats
      const actual = data.actualSeats
      const warm = data.pendingHires || 0
      const saving = pending != null
      const pct = max === min ? 100 : ((current - min) / (max - min)) * 100
      const set = (next) => {
        const value = Math.min(max, Math.max(min, next))
        setSeats(value)
        if (!saving) onCommit(value)
      }
      const pips = []
      for (let n = min; n <= max; n += 1) {
        pips.push(h('button', {
          key: n, type: 'button', disabled: saving,
          className: `dtc-seat-pip${n === 1 ? ' is-lead' : n <= current ? ' is-on' : ''}`,
          'aria-pressed': n === current,
          title: n === 1 ? '仅保留主代理（王冠标识，1 席）' : `将团队设为 ${n} 席`,
          'aria-label': n === 1 ? '设为 1 席，仅保留带王冠标识的主代理' : `团队设为 ${n} 席`,
          onClick: () => { if (n !== current) set(n) },
        }, n === 1 ? h(Glyph, { name: 'crown', size: 12, strokeWidth: 1.9 }) : n))
      }
      const warmLabel = warm > 0 ? ` · ${warm} 个席位入职中` : ''
      const phaseText = current > actual
        ? `正在扩充团队${warmLabel || '…'}`
        : current < actual
          ? (warm > 0 ? `正在调整团队${warmLabel}` : '正在释放多余席位…')
          : (warm > 0 ? `正在扩充团队${warmLabel}` : '')
      return h(
        'section', { className: 'dtc-card dtc-seats', 'aria-label': '实时调整参会智能体数量' },
        h('div', { className: 'dtc-card-head' },
          h('h2', { className: 'dtc-card-title' }, h(Glyph, { name: 'activity', size: 14 }), '实时席位'),
          h('div', { className: 'dtc-seat-readout', title: `设定 ${current} 席，实际已就位 ${actual} 席` },
            h('strong', null, current), h('span', null, `/ ${max} 席`),
          ),
        ),
        h('div', { className: 'dtc-slider-row' },
          h('button', { type: 'button', className: 'dtc-step', 'aria-label': '减少一个参会席位', title: '减少一席', disabled: saving || current <= min, onClick: () => set(current - 1) }, h(Glyph, { name: 'minus', size: 15 })),
          h('div', { className: 'dtc-range-wrap' },
            h('input', {
              type: 'range', className: 'dtc-range', min, max, step: 1, value: current,
              style: { '--dtc-pct': `${pct}%` }, disabled: saving,
              'aria-label': '参会智能体总席位（含主智能体）', 'aria-valuemin': min, 'aria-valuemax': max, 'aria-valuenow': current,
              'aria-valuetext': `共 ${current} 席，含 1 个固定主智能体`,
              onChange: (event) => setSeats(Math.min(max, Math.max(min, Number(event.target.value)))),
              onPointerUp: (event) => { const next = Number(event.currentTarget.value); if (next !== desired && !saving) onCommit(next) },
              onKeyUp: (event) => { if (event.key === 'ArrowLeft' || event.key === 'ArrowRight' || event.key === 'ArrowUp' || event.key === 'ArrowDown' || event.key === 'Home' || event.key === 'End' || event.key === 'PageUp' || event.key === 'PageDown') { const next = Number(event.currentTarget.value); if (next !== desired) onCommit(next) } },
              onBlur: (event) => { const next = Number(event.currentTarget.value); if (next !== desired && !saving) onCommit(next) },
            }),
          ),
          h('button', { type: 'button', className: 'dtc-step', 'aria-label': '增加一个参会席位', title: '增加一席', disabled: saving || current >= max, onClick: () => set(current + 1) }, h(Glyph, { name: 'plus', size: 15 })),
        ),
        h('div', { className: 'dtc-seat-scale', role: 'group', 'aria-label': '快速设定席位' }, pips),
        h('p', { className: 'dtc-seat-caption' },
          h('span', null, '拖动滑块或点击数字，设定立即生效。', h('strong', null, ' 第 1 席属于主代理（王冠标识）；点 1 即单席协作。')),
          saving ? h('span', { className: 'dtc-saving' }, h(Glyph, { name: 'refresh', size: 11, className: 'dtc-spin' }), '正在同步…') : null,
        ),
        phaseText && h('div', { className: 'dtc-card-head', role: 'status', style: { margin: '7px 0 0' } },
          h('span', { className: 'dtc-card-title', style: { fontSize: '11px', fontWeight: 560, color: 'var(--dtc-muted)' } },
            h(Glyph, { name: 'activity', size: 12 }), phaseText),
        ),
        notice ? h('div', { className: `dtc-alert${notice.tone === 'warn' ? ' is-warn' : ''}`, role: notice.error ? 'alert' : 'status', style: { marginTop: '8px', marginBottom: 0 } },
          h(Glyph, { name: 'alert', size: 13 }),
          h('div', { className: 'dtc-alert-body' }, notice.text),
          notice.retry ? h('button', { type: 'button', onClick: notice.retry }, '重试') : null,
        ) : null,
      )
    }

    function TaskCard({ task, jobs }) {
      const [expanded, setExpanded] = useState(false)
      useEffect(() => { setExpanded(false) }, [task?.id])
      if (!task) {
        return h('section', { className: 'dtc-card dtc-task', 'aria-label': '当前任务' },
          h('div', { className: 'dtc-task-empty' },
            h('div', { className: 'dtc-task-empty-icon' }, h(Glyph, { name: 'send', size: 14 })),
            h('div', null,
              h('strong', null, '等待你的下一条指令'),
              h('p', null, '直接在对话里发送任务即可。主智能体会先按全局规则判断是否适合并行：默认独立完成，确有并行收益时才拆解、分派，并把队友的结果验收后回传给你。'),
            ),
          ),
        )
      }
      const currentJobs = jobs.filter((job) => job.taskId === task.id)
      const finished = currentJobs.filter((job) => ['done', 'completed', 'succeeded', 'success', 'failed', 'error', 'cancelled', 'stopped', 'timeout'].includes(job.status))
      const progress = currentJobs.length ? Math.min(100, Math.round((finished.length / currentJobs.length) * 100)) : (task.status === 'done' ? 100 : 0)
      const taskDone = task.status === 'done' || task.status === 'completed' || task.status === 'success'
      const settledTask = taskDone || ['failed', 'error', 'cancelled', 'stopped', 'timeout'].includes(task.status)
      const prompt = task.prompt || ''
      const canToggle = Boolean(prompt) && (prompt.length > 44 || prompt.includes('\n'))
      return h('section', { className: `dtc-card dtc-task ${settledTask ? 'is-completed' : 'is-active'}`, 'aria-label': '当前任务' },
        h('div', { className: 'dtc-card-head' },
          h('h2', { className: 'dtc-card-title' }, h(Glyph, { name: 'target', size: 14 }), settledTask ? '最近任务' : '进行中的任务'),
          h(Tone, { status: task.status }),
        ),
        h('p', { className: `dtc-task-prompt${expanded ? ' is-expanded' : ''}`, title: expanded ? '' : (prompt || '') }, prompt || '（无任务描述）'),
        h('div', { className: 'dtc-task-bottom' },
          canToggle ? h('button', { type: 'button', className: 'dtc-job-result-btn', 'aria-expanded': expanded, onClick: () => setExpanded(!expanded) }, expanded ? '收起任务全文' : '展开任务全文') : null,
          h('span', { className: 'dtc-task-numbers' }, '已分派 ', h('b', null, currentJobs.length), ' · 已收尾 ', h('b', null, finished.length), taskDone ? ' · 主智能体已完成任务' : ''),
        ),
        h('div', { className: 'dtc-progress', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': progress, 'aria-label': '任务子步骤完成度' }, h('i', { style: { width: `${progress}%` } })),
      )
    }

    const JOB_DONE = new Set(['done', 'completed', 'succeeded', 'success', 'delivered'])
    const JOB_FAIL = new Set(['failed', 'error', 'cancelled', 'stopped', 'timeout', 'blocked'])
    function isJobSettled(job) {
      return Boolean(job.delivered) || JOB_DONE.has(job.status) || JOB_FAIL.has(job.status) || job.finishedAt != null
    }
    function JobCard({ job, history = false }) {
      const [open, setOpen] = useState(false)
      const settled = isJobSettled(job)
      const isRunning = !settled
      const isFailed = JOB_FAIL.has(job.status)
      const delivered = Boolean(job.delivered)
      const pendingPickup = settled && !delivered
      // Backends may send a deliberately concise receipt card. Prefer it for preview,
      // while keeping the raw result available verbatim behind native <details>.
      const card = isRecord(job.card) ? job.card : null
      const rawResult = typeof job.result === 'string' ? job.result : ''
      const hasRaw = rawResult.trim().length > 0
      const headline = card ? compactText(toText(card.headline, ''), 120) : ''
      const cardSummary = card ? compactText(toText(card.summary, ''), 320) : ''
      const hasCard = Boolean(headline || cardSummary)
      const hasResult = hasRaw || hasCard
      const fallback = hasRaw ? compactText(rawResult, 300) : ''
      const detailed = hasRaw && (rawResult.length > 140 || fallback.length > 72 || /[\r\n]/.test(rawResult.trim()))
      const summaryText = hasCard ? cardSummary : fallback
      const headlineText = headline && headline !== cardSummary ? headline : ''
      const showSummary = hasResult && !(history && !open)
      const showRawDetails = hasRaw && showSummary && (history || hasCard || detailed)
      const fullChars = card ? Math.max(0, toFiniteInt(card.fullChars, 0)) : 0
      const rawSize = fullChars > 0 ? fullChars : rawResult.length
      const wasTrimmed = Boolean(card && (card.truncated === true || (fullChars > 0 && cardSummary.length > 0 && fullChars > cardSummary.length)))
      // Jobs are refreshed every second; the same keyed <details> keeps its reading state.
      const toneClass = `${pendingPickup ? ' is-pending' : ''}${isRunning && ['running', 'working', 'active'].includes(job.status) ? ' is-running' : ''}${isFailed ? ' is-failed' : ''}${history ? ' is-history' : ''}`
      return h('article', { className: `dtc-job${toneClass}` },
        h('div', { className: 'dtc-job-head' },
          h('div', { className: 'dtc-job-title' }, job.title || '未命名委派'),
          h(Tone, { status: job.status }),
        ),
        h('div', { className: 'dtc-job-meta' },
          h('span', { className: 'dtc-job-assignee' }, h(Glyph, { name: 'bot', size: 11 }), job.assignee || '未分配'),
          h('span', null, isRunning ? `已执行 ${fmtDuration(job.durationMs)}` : (job.finishedAt ? fmtClock(job.finishedAt) : (job.durationMs != null ? fmtDuration(job.durationMs) : '--:--:--'))),
          h('span', { className: `dtc-job-delivery ${delivered ? 'is-delivered' : (pendingPickup ? 'is-waiting' : '')}`, title: delivered ? '结果已交给主智能体' : (pendingPickup ? '等待主智能体接收' : '进行中') },
            h(Glyph, { name: delivered ? 'checkCircle' : 'clock', size: 10 }), delivered ? '已回传主智能体' : (pendingPickup ? '待主智能体接收' : '进行中'),
          ),
        ),
        showSummary ? h('div', { className: 'dtc-job-result-wrap' },
          headlineText ? h('div', { className: 'dtc-receipt-headline' }, headlineText) : null,
          summaryText ? h('div', { className: `dtc-job-result${(detailed && !hasCard) || (hasCard && (summaryText.length > 60 || wasTrimmed)) ? ' is-collapsed' : ''}` }, summaryText) : null,
          wasTrimmed ? h('div', { className: 'dtc-receipt-meta' }, `精简卡片 · 原文 ${rawSize} 字${card?.truncated === true ? '（已截断）' : ''}`) : null,
        ) : null,
        showRawDetails ? h('details', { className: 'dtc-receipt-details' },
          h('summary', { className: 'dtc-job-result-btn' },
            h('span', { className: 'dtc-details-open-label' }, '查看完整回执'),
            h('span', { className: 'dtc-details-close-label' }, '收起完整回执'),
            rawSize > 0 ? h('span', { className: 'dtc-receipt-size' }, ` · ${rawSize} 字`) : null,
          ),
          h('pre', { className: 'dtc-receipt-full', 'aria-label': '完整回执原文' }, rawResult),
        ) : null,
        history && hasResult ? h('div', { className: 'dtc-job-actions' },
          h('button', { type: 'button', className: 'dtc-job-result-btn', 'aria-expanded': open, onClick: () => setOpen(!open) },
            open ? '收起回执' : '查看回执'),
        ) : null,
      )
    }

    function JobGroup({ tone, title, hint, jobs }) {
      return h('section', { className: `dtc-job-group is-${tone}`, 'aria-label': title },
        h('div', { className: 'dtc-group-head' },
          h('h3', { className: 'dtc-group-title' }, title),
          h('span', { className: 'dtc-group-count' }, jobs.length),
          hint ? h('span', { className: 'dtc-group-hint' }, hint) : null,
        ),
        h('div', { className: 'dtc-list' }, jobs.map((job, index) => h(JobCard, { key: job.id ?? `${job.title || 'job'}-${index}`, job }))),
      )
    }

    function HistoryJobs({ jobs }) {
      const [open, setOpen] = useState(false)
      const failed = jobs.filter((job) => JOB_FAIL.has(job.status)).length
      return h('section', { className: 'dtc-history', 'aria-label': '历史委派' },
        h('button', { type: 'button', className: `dtc-history-toggle${open ? ' is-open' : ''}`, 'aria-expanded': open, onClick: () => setOpen((value) => !value) },
          h(Glyph, { name: 'chevron', size: 11, className: 'dtc-history-chevron' }),
          h('span', { className: 'dtc-group-title' }, '历史委派'),
          h('span', { className: 'dtc-group-count' }, jobs.length),
          h('span', { className: 'dtc-history-summary' }, failed ? `${jobs.length} 项已收取 · ${failed} 项未成功` : `${jobs.length} 项已收取`),
          h('span', { className: 'dtc-history-summary', style: { flex: '0 0 auto', marginLeft: 0 } }, open ? '收起' : '展开'),
        ),
        open ? h('div', { className: 'dtc-list dtc-history-list' },
          jobs.map((job, index) => h(JobCard, { key: job.id ?? `history-${index}`, job, history: true })),
        ) : null,
      )
    }

    function JobsView({ jobs }) {
      if (!jobs.length) return h(EmptyState, { icon: 'layers', title: '尚无委派', text: '主智能体接到任务后，会把适合并行的子任务指派给队友；这里会实时出现每项委派与回执。' })
      const pending = jobs.filter((job) => isJobSettled(job) && !job.delivered)
      const active = jobs.filter((job) => !isJobSettled(job))
      const history = jobs.filter((job) => isJobSettled(job) && job.delivered)
      return h('div', { className: 'dtc-jobs' },
        pending.length ? h(JobGroup, { tone: 'pending', title: '待收取交付', hint: '等待主智能体验收收取', jobs: pending }) : null,
        active.length ? h(JobGroup, { tone: 'active', title: '进行中', hint: '队友正在执行，结果将实时回传', jobs: active }) : null,
        !pending.length && !active.length ? h('div', { className: 'dtc-quiet-line' }, h(Glyph, { name: 'checkCircle', size: 12 }), '当前没有进行中的委派或待收取交付。') : null,
        history.length ? h(HistoryJobs, { jobs: history }) : null,
      )
    }

    function eventTone(kind, title = '') {
      const text = `${kind || ''} ${title || ''}`.toLowerCase()
      if (/error|fail|失败|异常|中断/.test(text)) return 'red'
      if (/handoff|交接|briefing/.test(text)) return 'violet'
      if (/hire|fire|seat|released|hired|席位|入职|离席|缩编/.test(text)) return 'amber'
      if (/complet|done|deliver|完成|回传|验收/.test(text)) return 'green'
      if (/delegat|dispatch|assign|委派|分派|指派|开工|执行/.test(text)) return 'teal'
      return 'violet'
    }
    const EVENT_LABELS = {
      task: '任务', task_created: '任务', task_received: '接收任务', delegation: '任务委派', job: '委派', job_created: '任务委派', job_finished: '执行回执', assignment: '任务分派', handoff: '上下文交接', handoff_sent: '交接发出', handoff_ack: '交接确认', seat: '席位调整', seats: '席位调整', hire: '队友入职', session: '会话', lead: '主智能体', delivery: '结果回传', reminder: '协调提醒', stop: '收尾', error: '异常', briefing: '任务简报', merge: '结果整合', accepted: '任务验收', release: '席位释放', resized: '席位调整',
    }
    function eventLabel(kind, title) {
      if (!kind) return title || '团队动态'
      const key = String(kind).toLowerCase()
      return (Object.hasOwn(EVENT_LABELS, key) ? EVENT_LABELS[key] : undefined) || title || kind
    }
    const EVENT_PREVIEW_COUNT = 6
    function EventRow({ event }) {
      const [expanded, setExpanded] = useState(false)
      useEffect(() => { setExpanded(false) }, [event.id])
      const tone = eventTone(event.kind, event.title)
      const raw = event.text || ''
      const text = raw.trim()
      const preview = text ? compactText(text, 200) : ''
      const canExpand = Boolean(text) && (text.length > 110 || preview !== text || /[\r\n]/.test(text))
      const route = event.from || event.to
        ? h('div', { className: 'dtc-event-route' }, h('b', null, event.from || '系统'), h(Glyph, { name: 'arrow', size: 9 }), h('b', null, event.to || '团队'))
        : null
      return h('div', { className: `dtc-event is-${tone}` },
        h('div', { className: 'dtc-event-rail' }, h('i', { className: 'dtc-event-dot', 'aria-hidden': 'true' })),
        h('div', { className: 'dtc-event-body' },
          route,
          h('div', { className: 'dtc-event-top' },
            h('span', { className: 'dtc-event-title' }, event.title || eventLabel(event.kind)),
            h('span', { className: 'dtc-event-time' }, fmtClock(event.at)),
          ),
          preview ? h('div', { className: 'dtc-event-text', title: canExpand ? '展开原文可查看完整交接内容' : preview }, preview) : null,
          canExpand ? h('button', { type: 'button', className: 'dtc-event-link', 'aria-expanded': expanded, onClick: () => setExpanded(!expanded) }, expanded ? '收起原文' : '查看原文') : null,
          expanded && text ? h('pre', { className: 'dtc-event-full', 'aria-label': '原始交接内容' }, raw) : null,
        ),
      )
    }

    function Timeline({ events, sessionId }) {
      const [showAll, setShowAll] = useState(false)
      useEffect(() => { setShowAll(false) }, [sessionId])
      if (!events.length) return h(EmptyState, { icon: 'history', title: '尚无交接记录', text: '席位变化、委派下发、上下文交接和结果回传都会记录在这里，按最新在前排列。' })
      const hidden = Math.max(0, events.length - EVENT_PREVIEW_COUNT)
      const visible = showAll ? events : events.slice(0, EVENT_PREVIEW_COUNT)
      return h(React.Fragment, null,
        h('div', { className: 'dtc-timeline', role: 'log', 'aria-label': '团队交接记录（最新在前）', 'aria-live': 'off' },
          visible.map((event, index) => h(EventRow, { key: event.id != null ? String(event.id) : `${event.at || ''}-${index}`, event })),
        ),
        hidden > 0 ? h('button', { type: 'button', className: 'dtc-more-btn', 'aria-expanded': showAll, onClick: () => setShowAll((value) => !value) },
          h(Glyph, { name: showAll ? 'minus' : 'history', size: 11 }),
          showAll ? '收起较早动态' : `展开其余 ${hidden} 条较早动态`,
        ) : null,
      )
    }

    function EmptyState({ icon, title, text }) {
      return h('div', { className: 'dtc-empty-state' },
        h('div', { className: 'dtc-empty-art' }, h(Glyph, { name: icon, size: 18 })),
        h('strong', null, title), h('p', null, text),
      )
    }

    function Welcome({ sessionId, data, error, loading, refresh, reason }) {
      return h('div', { className: 'dtc-welcome' },
        h('div', { className: 'dtc-welcome-art' }, h(Glyph, { name: loading ? 'activity' : 'users', size: 29, strokeWidth: 1.6 })),
        h('h2', null, loading && !data ? '正在连接团队…' : '等待当前会话就绪'),
        h('p', { role: !loading && !data && error ? 'alert' : undefined }, loading && !data ? '正在确认主智能体与团队成员状态，通常只需片刻。' : (reason || error || '打开一个对话后，团队控制台会自动接管。主智能体会保留第 1 席，其余席位可按需实时扩容。')),
        h('button', { type: 'button', className: 'dtc-primary-btn', onClick: refresh }, h(Glyph, { name: 'refresh', size: 13, className: loading ? 'dtc-spin' : '' }), '重新连接'),
        sessionId ? h('p', { style: { marginTop: '11px', fontFamily: 'ui-monospace, Consolas, monospace', fontSize: '9px', opacity: 0.7 } }, `会话 ${shortSession(sessionId)}`) : null,
      )
    }

    function TeamConsole({ sessionId }) {
      const { data, setData, error, loading, refresh } = useTeamState(sessionId)
      const [fleetBridge, setFleetBridge] = useState(null)
      useEffect(() => {
        const syncFleet = () => setFleetBridge(window.__DSH_FLEET_BRIDGE__ || null)
        syncFleet()
        window.addEventListener('dsh-fleet-bridge-change', syncFleet)
        return () => window.removeEventListener('dsh-fleet-bridge-change', syncFleet)
      }, [])
      const FleetView = fleetBridge && typeof fleetBridge.Component === 'function' ? fleetBridge.Component : null
      const [seats, setSeats] = useState(null)
      const [pending, setPending] = useState(null)
      const [notice, setNotice] = useState(null)
      const [tab, setTab] = useState('jobs')
      const savingRef = useRef(false)
      const commitSeqRef = useRef(0)
      const actionAbortRef = useRef(null)
      const activeSessionRef = useRef(sessionId)
      activeSessionRef.current = sessionId
      const desired = data?.desiredSeats
      const desiredRef = useRef(desired)
      desiredRef.current = desired
      const idRef = useRef(null)
      if (!idRef.current) idRef.current = `dtc-${Math.random().toString(36).slice(2, 9)}`
      const jobsTabRef = useRef(null)
      const eventsTabRef = useRef(null)
      useEffect(() => {
        if (desired != null && pending == null) setSeats(desired)
      }, [desired, pending])
      useEffect(() => {
        savingRef.current = false
        commitSeqRef.current += 1
        const previous = actionAbortRef.current
        actionAbortRef.current = null
        if (previous) { try { previous.abort() } catch {} }
        setNotice(null); setPending(null); setSeats(null)
        return () => {
          commitSeqRef.current += 1
          savingRef.current = false
          const running = actionAbortRef.current
          actionAbortRef.current = null
          if (running) { try { running.abort() } catch {} }
        }
      }, [sessionId])
      const commit = useCallback(async (next) => {
        const session = sessionId
        if (!session || savingRef.current) return
        savingRef.current = true
        const seq = ++commitSeqRef.current
        const controller = typeof AbortController === 'function' ? new AbortController() : null
        actionAbortRef.current = controller
        const isCurrent = () => activeSessionRef.current === session && commitSeqRef.current === seq
        setPending(next); setNotice(null)
        try {
          const result = await request(session, 'seats', { seats: next }, controller ? controller.signal : undefined)
          const state = normalizeState(result.state)
          if (!state) throw new Error('团队控制台返回了无法识别的席位状态。')
          if (!isCurrent()) return
          setData(state)
          setSeats(next)
          if (result.warning) setNotice({ text: errorText(result.warning, '席位调整已生效。'), tone: 'warn' })
        } catch (cause) {
          if (!isCurrent()) return
          if (cause && cause.name === 'AbortError') return
          const message = errorText(cause, '调整席位失败，请重试。')
          setNotice({
            text: message,
            tone: 'warn',
            error: true,
            retry: () => {
              if (activeSessionRef.current !== session) return
              savingRef.current = false
              setPending(null)
              commit(next)
            },
          })
          setSeats(desiredRef.current ?? 1)
        } finally {
          if (commitSeqRef.current === seq) {
            savingRef.current = false
            if (actionAbortRef.current === controller) actionAbortRef.current = null
            setPending(null)
          }
          if (activeSessionRef.current === session) refresh()
        }
      }, [sessionId, refresh, setData])
      const onRefresh = useCallback(() => { refresh() }, [refresh])
      const selectTab = (next, focusTab) => {
        setTab(next)
        if (focusTab) {
          const target = next === 'jobs' ? jobsTabRef.current : eventsTabRef.current
          if (target && typeof target.focus === 'function') target.focus()
        }
      }
      const onTabKeyDown = (event) => {
        const key = event.key
        if (key !== 'ArrowLeft' && key !== 'ArrowRight' && key !== 'Home' && key !== 'End') return
        event.preventDefault()
        let next = tab
        if (key === 'Home') next = 'jobs'
        else if (key === 'End') next = 'events'
        else next = tab === 'jobs' ? 'events' : 'jobs'
        selectTab(next, true)
      }
      const available = Boolean(data && data.available)
      const currentSeats = seats ?? data?.desiredSeats ?? 1
      const jobs = data?.jobs || []
      const events = data?.events || []
      const baseId = idRef.current
      const jobsTabId = `${baseId}-tab-jobs`
      const eventsTabId = `${baseId}-tab-events`
      const panelId = `${baseId}-panel`
      return h('div', { className: 'dtc-root', 'data-conversation-composer-overlay': '' },
        h('div', { className: 'dtc-scroll' },
          h('div', { className: 'dtc-inner' },
            available ? h(React.Fragment, null,
              h('div', { className: 'dtc-seat-primary' }, h(SeatEditor, { data, seats: currentSeats, setSeats, pending, onCommit: commit, notice })),
              error ? h('div', { className: 'dtc-alert', role: 'alert' }, h(Glyph, { name: 'alert', size: 13 }), h('div', { className: 'dtc-alert-body' }, error)) : null,
              data.lastError ? h('div', { className: 'dtc-alert is-warn', role: 'status' }, h(Glyph, { name: 'alert', size: 13 }), h('div', { className: 'dtc-alert-body' }, data.lastError)) : null,
            ) : h('div', { className: 'dtc-fleet-empty', role: 'status' }, loading ? '正在连接席位控制…' : (error || data?.reason || '当前会话暂不支持调整席位。')),
            h('section', { className: 'dtc-fleet-host', 'aria-label': '编队洞察' },
              FleetView ? h(FleetView, { sessionId }) : h('div', { className: 'dtc-fleet-empty', role: 'status' }, '正在载入编队洞察…'),
            ),
          ),
        ),
      )
    }

    function apply(ctx) {
      const style = document.createElement('style')
      style.id = STYLE_ID
      style.textContent = CSS
      document.head.appendChild(style)
      let stopSlot
      const removeSlot = () => {
        const stop = stopSlot
        stopSlot = undefined
        if (stop) { try { stop() } catch {} }
      }
      const disposeAll = () => {
        removeSlot()
        try { style.remove() } catch {}
      }
      ctx.effect(() => {
        if (!document.getElementById(STYLE_ID)) document.head.appendChild(style)
        try {
          stopSlot = ctx.slots.inject('conversation.view', () => ctx.slots.register({
            name: 'conversation.view',
            id: VIEW_ID,
            order: VIEW_ORDER,
            label: () => TITLE,
          }, TeamConsole))
        } catch (cause) {
          console.error(`[${BRAND}] 无法注册顶部团队视图`, cause)
        }
        return () => {
          removeSlot()
        }
      })
      ctx.on('dispose', () => { try { disposeAll() } catch {} })
      return disposeAll
    }

    return { name: BRAND, inject: ['slots'], apply }
  },
})
