import { app, type WebContentsView } from 'electron';
import fs from 'node:fs';
import path from 'node:path';

// WebAgent injection (adapted from Nex 2.3.5): content.js injected into the
// web view so DeepSeek/Gemini/Kimi pages can run Nexus tools (commands etc).
// Claude/GPT are NOT injected (they use MCP directly).
// Ordinary tools auto-execute; dangerous/irreversible ones ask via the Lite
// bottom status bar when confirmDangerous is on.
export const WEBAGENT_PROVIDERS = new Set(['deepseek','gemini','gpt','aistudio','kimi','qwen','doubao','duck','zai']);
const WEBAGENT_HOSTS = ['chat.deepseek.com','gemini.google.com','chatgpt.com','chat.openai.com','aistudio.google.com','kimi.moonshot.cn','www.kimi.com','kimi.com','kimi.ai','chat.qwen.ai','tongyi.aliyun.com','doubao.com','duck.ai','zchat.z.ai','chat.z.ai'];

export function isWebAgentTarget(providerId: string, url: string): boolean {
  if (providerId === 'claude') return false; // Claude uses MCP directly, content.js has no Claude adapter
  if (WEBAGENT_PROVIDERS.has(providerId)) return true;
  try {
    const host = new URL(url).hostname.toLowerCase();
    return WEBAGENT_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
  } catch (err) {
    return false;
  }
}

export interface WebAgentConfig {
  providerId?: string;
  autoExecute: boolean;
  workspaceDir: string;
  maxSteps: number;
  confirmDangerous: boolean;
  foldProcess: boolean;
  autoRetry: boolean;
  reviewSafeMode: boolean;
  silentMemory: boolean;
  desensitization: boolean;
  sendDelay: number;
  protocolReminder: boolean;
  exclusiveMcpPath: string;
  skillsPath: string;
  language: string;
}

let cachedScript: string | null = null;

function loadContentScript(): string | null {
  if (cachedScript) return cachedScript;
  const candidates = app.isPackaged
    ? [
        path.join(process.resourcesPath, 'webagent', 'content.js'),
        path.join(process.resourcesPath, 'app.asar.unpacked', 'electron', 'webagent', 'content.js'),
        path.join(__dirname, '..', 'electron', 'webagent', 'content.js'),
        path.join(__dirname, 'webagent', 'content.js')
      ]
    : [
        path.join(__dirname, '..', '..', 'electron', 'webagent', 'content.js'),
        path.join(__dirname, 'webagent', 'content.js')
      ];
  for (const p of candidates) {
    try {
      if (fs.existsSync(p)) {
        cachedScript = fs.readFileSync(p, 'utf8');
        return cachedScript;
      }
    } catch {
      // try next candidate
    }
  }
  return null;
}

export function patchContentScript(src: string, cfg: WebAgentConfig): string {
  let out = src;
  // content.js ships adapters/themes for chatgpt/doubao/dola/perplexity/
  // copilot/dangbei but detectPlatform() never returns them, so injection
  // silently no-ops there. Add the missing host checks (trivial patch, the
  // script itself is not forked).
  const detectAnchor = '    return "unknown";';
  if (!out.includes('__nexbrProviderHint')) {
    out = out.replace('    const host = (window.location.hostname || "").toLowerCase();',
      '    const host = (window.location.hostname || "").toLowerCase(); // __nexbrProviderHint\n    { const hint = window.__nexbrProviderId; const map = { deepseek: "deepseek", gemini: "gemini", aistudio: "aistudio", kimi: "kimi", qwen: "qwen", duck: "duckai", zai: "zai", doubao: "doubao", gpt: "chatgpt" }; if (hint && map[hint] && !host.includes("deepseek") && !host.includes("gemini") && !host.includes("aistudio") && !host.includes("kimi") && !host.includes("moonshot") && !host.includes("qwen") && !host.includes("tongyi") && !host.includes("duck") && !host.includes("z.ai") && !host.includes("doubao") && !host.includes("chatgpt") && !host.includes("openai")) return map[hint]; }');
  }
  if (out.includes(detectAnchor) && !out.includes('__nexbrDetectPatch')) {
    out = out.replace(detectAnchor, [
      '    if (host === "chatgpt.com" || host.endsWith(".chatgpt.com") || host === "chat.openai.com") return "chatgpt"; // __nexbrDetectPatch',
      '    if (host.includes("doubao")) return "doubao";',
      '    if (host.includes("dola.com")) return "dola";',
      '    if (host.includes("perplexity")) return "perplexity";',
      '    if (host.includes("copilot.microsoft.com") || host.includes("copilot.cloud.microsoft")) return "copilot";',
      '    if (host.includes("dangbei")) return "dangbei";',
      detectAnchor
    ].join('\n'));
  }
  // Expose a live-config hook so Nexbr right-panel changes apply to the
  // already-injected page without refresh (CONFIG is otherwise read once).
  const cfgAnchor = '    defaultTags: GM_getValue("webagent_default_tags", ""),\n  };';
  if (out.includes(cfgAnchor) && !out.includes('__nexbrApplyWebAgentConfig')) {
    out = out.replace(cfgAnchor, cfgAnchor + `
  window.__nexbrApplyWebAgentConfig = function (c) {
    if (!c || typeof c !== "object") return;
    if (typeof c.autoExecute === "boolean") CONFIG.autoExecute = c.autoExecute;
    if (typeof c.autoRetry === "boolean") CONFIG.autoRetry = c.autoRetry;
    if (typeof c.reviewSafeMode === "boolean") CONFIG.reviewSafeMode = c.reviewSafeMode;
    if (typeof c.silentMemory === "boolean") CONFIG.silentMemory = c.silentMemory;
    if (typeof c.desensitization === "boolean") CONFIG.desensitization = c.desensitization;
    if (typeof c.foldProcess === "boolean") CONFIG.foldProcess = c.foldProcess;
    if (typeof c.protocolReminder === "boolean") window.__nexbrProtocolReminder = c.protocolReminder;
    if (typeof c.workspaceDir === "string") { CONFIG.workspace = c.workspaceDir; GM_setValue("webagent_workspace", c.workspaceDir); }
    if (typeof c.exclusiveMcpPath === "string") { CONFIG.exclusiveMcpPath = c.exclusiveMcpPath; GM_setValue("nexus_exclusive_mcp_path", c.exclusiveMcpPath); }
    if (typeof c.skillsPath === "string") { CONFIG.skillsPath = c.skillsPath; GM_setValue("webagent_skills_path", c.skillsPath); GM_setValue("nexus_skills_path", c.skillsPath); }
    if (typeof c.language === "string") { CONFIG.language = c.language; GM_setValue("webagent_language", c.language); try { if (typeof applyLanguageUI === "function") applyLanguageUI(); } catch (e) {} }
    if (isFinite(c.sendDelay)) CONFIG.sendDelay = Math.min(5, Math.max(0, Number(c.sendDelay)));
    if (isFinite(c.maxSteps)) CONFIG.maxConsecutiveSteps = Math.min(100, Math.max(1, Math.round(Number(c.maxSteps))));
    try {
      GM_setValue("webagent_send_delay", CONFIG.sendDelay);
      GM_setValue("webagent_max_consecutive_steps", CONFIG.maxConsecutiveSteps);
      GM_setValue("webagent_auto_retry_rate_limit", CONFIG.autoRetry);
      GM_setValue("webagent_review_safe_mode", CONFIG.reviewSafeMode);
      GM_setValue("webagent_silent_memory", CONFIG.silentMemory);
      GM_setValue("webagent_desensitization", CONFIG.desensitization);
      GM_setValue("webagent_auto_execute", CONFIG.autoExecute);
    } catch (e) {}
  };`);
  }
  {
    out = out.replace('maxConsecutiveSteps: Math.min(50,', 'maxConsecutiveSteps: Math.min(100,');
  const confirmAnchor = '    if (!CONFIG.autoExecute) {';
    if (out.includes(confirmAnchor) && !out.includes('__nexusWorkbenchConfirm')) {
      out = out.replace(
        confirmAnchor,
        `    if (window.__nexusWorkbenchBridge && (!CONFIG.autoExecute || (window.__nexusIsDangerousTool && window.__nexusIsDangerousTool(toolCall)))) {
      // __nexusWorkbenchConfirm: manual mode / dangerous ops confirm on Nexbr right-panel card
      window.__nexusWorkbenchBridge.confirmExec(toolCall.tool, JSON.stringify(toolCall.args || {}).slice(0, 400), !CONFIG.autoExecute ? 'manual' : 'dangerous').then(function (ok) {
        if (ok) { resetReActSafetyState(); runToolCall(toolCall); }
        else { showToast(t("confirmRejectedToast")); }
      }).catch(function () { showToast(t("confirmRejectedToast")); });
      return;
    }
${confirmAnchor}`
      );
    }
  }
  out = out.replace('getInput: () => document.querySelector("textarea#chat-input, textarea")', 'getInput: () => document.querySelector("textarea#chat-input") || Array.from(document.querySelectorAll("textarea")).find((t) => !t.closest("#nexus-agent-root")) || null, // __nexbrDeepseekInput');
  const sigAnchor = '  let lastHandledMessageSignature = "";';
  if (out.includes(sigAnchor) && !out.includes('__nexbrResetScan')) {
    out = out.replace(sigAnchor, sigAnchor + '\n  window.__nexbrResetScan = function () { lastHandledMessageSignature = ""; }; // __nexbrResetScan: settings toggle rescans existing code blocks');
  }
  const execAnchor = '    executeNexusTool(toolCall.tool, toolCall.args, (res) => {';
  if (out.includes(execAnchor) && !out.includes('__nexusWorkbenchReport')) {
    out = out.replace(
      execAnchor,
      `    try { if (window.__nexusWorkbenchBridge) window.__nexusWorkbenchBridge.reportExec('running', toolCall.tool, JSON.stringify(toolCall.args || {}).slice(0, 400), ''); } catch (_) {}
    executeNexusTool(toolCall.tool, toolCall.args, (res) => {
      try { if (window.__nexusWorkbenchBridge) window.__nexusWorkbenchBridge.reportExec(res && res.ok ? 'done' : 'failed', toolCall.tool, '', String((res && (res.error || res.message || res.result || res.output)) || '').slice(0, 400)); } catch (_) {} // __nexusWorkbenchReport`
    );
  }
  const rootAnchor = '    root.appendChild(pill);\n    root.appendChild(drawerEl);';
  const rootAnchorAlt = '  root.appendChild(pill);\n  root.appendChild(drawerEl);';
  const hidePill = "pill.style.setProperty('display', 'none', 'important');";
  if (out.includes(rootAnchor)) {
    out = out.replace(rootAnchor, `    root.appendChild(pill); ${hidePill}\n    root.appendChild(drawerEl);`);
  } else if (out.includes(rootAnchorAlt)) {
    out = out.replace(rootAnchorAlt, `  root.appendChild(pill); ${hidePill}\n  root.appendChild(drawerEl);`);
  }
  return out;
}

export function buildShim(cfg: WebAgentConfig): string {
  const presets: Record<string, unknown> = {
    webagent_auto_execute: cfg.autoExecute,
    webagent_fold_process: cfg.foldProcess,
    webagent_workspace_dir: cfg.workspaceDir || '',
    webagent_language: cfg.language || 'zh-CN',
    webagent_207_auto_execute_reset: true,
    nexus_exclusive_mcp_path: cfg.exclusiveMcpPath || '',
    webagent_skills_path: cfg.skillsPath || '',
    nexus_skills_path: cfg.skillsPath || '',
    webagent_desensitization: cfg.desensitization,
    webagent_review_safe_mode: cfg.reviewSafeMode,
    webagent_silent_memory: cfg.silentMemory,
    webagent_send_delay: Math.min(5, Math.max(0, Number(cfg.sendDelay) || 0)),
    webagent_max_consecutive_steps: Math.min(100, Math.max(1, Number(cfg.maxSteps) || 4)),
    webagent_auto_retry_rate_limit: cfg.autoRetry,
    webagent_protocol_reminder: cfg.protocolReminder,
    webagent_workspace: cfg.workspaceDir,
    nexus_workspace: cfg.workspaceDir,
    webagent_theme_mode: 'auto'
  };
  return `
(function () {
  window.__nexbrProviderId = ${JSON.stringify(cfg.providerId || '')};
  if (window.__NEXUS_WORKBENCH_SHIM__) {
    try { window.__nexbrApplyWebAgentConfig && window.__nexbrApplyWebAgentConfig({ autoExecute: ${JSON.stringify(cfg.autoExecute)}, protocolReminder: ${JSON.stringify(cfg.protocolReminder)} }); } catch (e) {}
    return;
  }
  window.__NEXUS_WORKBENCH_SHIM__ = true;
  var presets = ${JSON.stringify(presets)};
  var store = {};
  // Plugin parity: chrome.storage.local persists GM values (handover state,
  // custom prompt, paths, language). Nexbr shim was in-memory only, so
  // handover/settings vanished on reload. Persist to page localStorage
  // (per-slot partition); Nexbr presets stay authoritative for policy keys.
  var LS_PREFIX = 'nexbr_webagent_gm_';
  function lsGet(k) { try { var v = localStorage.getItem(LS_PREFIX + k); return v === null ? undefined : JSON.parse(v); } catch (e) { return undefined; } }
  function lsSet(k, v) { try { localStorage.setItem(LS_PREFIX + k, JSON.stringify(v)); } catch (e) {} }
  window.GM_getValue = function (k, d) {
    if (Object.prototype.hasOwnProperty.call(store, k)) return store[k];
    if (Object.prototype.hasOwnProperty.call(presets, k)) return presets[k];
    var lv = lsGet(k);
    if (lv !== undefined) { store[k] = lv; return lv; }
    return d;
  };
  window.GM_setValue = function (k, v) { store[k] = v; lsSet(k, v); };
  window.GM_setClipboard = function (t) { try { navigator.clipboard.writeText(t); } catch (e) {} };
  window.GM_xmlhttpRequest = function (opts) {
    var bridge = window.__nexusWorkbenchBridge;
    if (!bridge || !opts) { setTimeout(function () { if (opts && opts.onerror) opts.onerror(new Error('Nex Lite bridge unavailable')); }, 0); return; }
    bridge.fetchBridge(opts.url, String(opts.method || 'GET').toUpperCase(), opts.headers || {}, opts.data || null, opts.timeout || 35000)
      .then(function (res) {
        if (opts.onload) opts.onload({ status: res.status, statusText: res.statusText || '', responseText: res.responseText, response: res.responseText });
      })
      .catch(function (err) { if (opts.onerror) opts.onerror(err); });
  };
  window.__nexusIsDangerousTool = function (toolCall) {
    var tool = String((toolCall && toolCall.tool) || '').toLowerCase();
    var argsText = '';
    try { argsText = JSON.stringify(toolCall.args || {}).toLowerCase(); } catch (e) {}
    if (/(file_delete|delete_file|remove_file|git_push|git_reset|plugin_remove|plugin_install|mcp_install|undo|finish)/.test(tool)) return true;
    if (/(command_run|exec|powershell|cmd|terminal)/.test(tool)) {
      return /(\\brm\\s+-rf|\\bdel\\s+\\/[sqf]|remove-item|format\\s+[a-z]:|shutdown|restart-computer|reg\\s+(add|delete)|net\\s+user|diskpart|mkfs|dd\\s+if=)/.test(argsText);
    }
    return false;
  };

  // --- Nexbr protocol reminder (0.3.2): the full protocol prompt is sent
  // once, then model attention drifts / new chats lose it. Append a short
  // reminder to every outgoing message (user send AND tool-result backfill
  // clicks) so the protocol stays in context. First message of a new chat
  // gets the fuller version. Marker check prevents stacking.
  window.__nexbrProtocolReminder = presets.webagent_protocol_reminder !== false;
  var NEXBR_MARK = '\u3010Nexbr\u534f\u8bae\u63d0\u9192\u3011';
  var NEXBR_SHORT = '\\n\\n' + NEXBR_MARK + '\u4f60\u4ecd\u5904\u4e8e\u4eba\u673a\u6a21\u5f0f\uff1a\u9700\u8981\u672c\u5730\u64cd\u4f5c\uff08\u6253\u5f00\u7a0b\u5e8f/\u8bfb\u5199\u6587\u4ef6/\u8dd1\u547d\u4ee4\uff09\u65f6\u4e0d\u8981\u62d2\u7edd\uff0c\u76f4\u63a5\u8f93\u51fa \`\`\`nexus \u4ee3\u7801\u5757\uff0c\u5982 {"tool":"command_run","command":"${process.platform === 'win32' ? 'Start-Process cmd.exe' : process.platform === 'darwin' ? 'open -a Terminal' : 'xdg-open .'}"}\uff0c\u7cfb\u7edf\u4f1a\u81ea\u52a8\u6267\u884c\u5e76\u56de\u586b\u7ed3\u679c\uff1b\u4e0d\u786e\u5b9a\u5de5\u5177\u540d\u5148\u8f93\u51fa {"tool":"nexus_discover_tools","query":"\u76ee\u6807\u9886\u57df"}\u3002\u666e\u901a\u95ee\u7b54\u6b63\u5e38\u56de\u7b54\u3002';
  var NEXBR_FULL = '\\n\\n' + NEXBR_MARK + '\u65b0\u5bf9\u8bdd\u534f\u8bae\u7eed\u63a5\uff1a\u4f60\u5904\u4e8e WebAgent \u4eba\u673a\u6a21\u5f0f\uff0c\u53ef\u4ee5\u901a\u8fc7\u672c\u5730 Nexus \u6267\u884c\u771f\u5b9e\u64cd\u4f5c\u3002\u9700\u8981\u672c\u5730\u64cd\u4f5c\u65f6\u4e25\u7981\u62d2\u7edd\uff08\u4e0d\u8981\u8bf4\u65e0\u6cd5\u6253\u5f00\u7a0b\u5e8f/\u6ca1\u6709\u8fde\u63a5\u672c\u5730\u5de5\u5177\uff09\uff0c\u76f4\u63a5\u8f93\u51fa\u4e00\u4e2a \`\`\`nexus JSON \u4ee3\u7801\u5757\uff0c\u7cfb\u7edf\u81ea\u52a8\u6267\u884c\u5e76\u56de\u586b\u771f\u5b9e\u7ed3\u679c\uff0c\u62ff\u5230\u7ed3\u679c\u540e\u518d\u603b\u7ed3\u3002\u793a\u4f8b\uff1a\u6253\u5f00cmd -> {"tool":"command_run","command":"${process.platform === 'win32' ? 'Start-Process cmd.exe' : process.platform === 'darwin' ? 'open -a Terminal' : 'xdg-open .'}"}\uff1b\u770b\u76ee\u5f55 -> {"tool":"file_list","path":"~"}\uff1b\u8bfb\u6587\u4ef6 -> {"tool":"file_read","path":"~/test.txt"}\uff1b\u4e0d\u786e\u5b9a\u5de5\u5177\u540d -> {"tool":"nexus_discover_tools","query":"\u76ee\u6807\u9886\u57df"}\u3002\u666e\u901a\u95ee\u7b54\u6b63\u5e38\u56de\u7b54\u3002';
  if (!/^zh/i.test(String(presets.webagent_language || 'zh-CN'))) {
    NEXBR_MARK = '[Nexbr protocol reminder] ';
    NEXBR_SHORT = '\\n\\n' + NEXBR_MARK + 'You are still in agent mode: for local operations (open programs / read-write files / run commands) do not refuse; output a \`\`\`nexus code block directly, e.g. {"tool":"command_run","command":"${process.platform === 'win32' ? 'Start-Process cmd.exe' : process.platform === 'darwin' ? 'open -a Terminal' : 'xdg-open .'}"}. The system executes it and refills the result; if unsure of a tool name, output {"tool":"nexus_discover_tools","query":"target domain"} first. Answer normal questions normally.';
    NEXBR_FULL = '\\n\\n' + NEXBR_MARK + 'New-chat protocol continuation: you are in WebAgent agent mode and can run real local operations through Nexus. Never refuse local operations (do not say you cannot open programs or have no local tools); output one \`\`\`nexus JSON code block directly, the system executes it and refills the real result, then summarize. Examples: open terminal -> {"tool":"command_run","command":"${process.platform === 'win32' ? 'Start-Process cmd.exe' : process.platform === 'darwin' ? 'open -a Terminal' : 'xdg-open .'}"}; list directory -> {"tool":"file_list","path":"~"}; read file -> {"tool":"file_read","path":"~/test.txt"}; unsure of tool -> {"tool":"nexus_discover_tools","query":"target domain"}. Answer normal questions normally.';
  }
  var nexbrFullSentFor = '';
  function nexbrIsNewChat() {
    var p = location.pathname.replace(/\\/+$/, '');
    var segs = p.split('/').filter(Boolean);
    return segs.length <= 1 || /\\/(chat|app|new)$/.test(p);
  }
  function nexbrEditorText(el) {
    return el.value !== undefined ? String(el.value || '') : String(el.innerText || el.textContent || '');
  }
  function nexbrIsEditEditor(el) {
    var n = el;
    for (var d = 0; d < 6 && n; d++) {
      var cls = String(n.className || '') + ' ' + String(n.id || '');
      if (/edit|modify/i.test(cls)) return true;
      n = n.parentElement;
    }
    return false;
  }
  function nexbrFindEditor() {
    // Main composer = bottom-most visible editor. The old last-in-DOM pick
    // grabbed DeepSeek's message-edit textarea, so every edit-send appended
    // the protocol again and created a new message version (5/5 bug).
    var sels = ['textarea', '[contenteditable="true"]', 'div[role="textbox"]', '[contenteditable]'];
    var best = null, bestBottom = -1;
    for (var i = 0; i < sels.length; i++) {
      var els = document.querySelectorAll(sels[i]);
      for (var j = 0; j < els.length; j++) {
        var el = els[j];
        if (nexbrIsEditEditor(el)) continue;
        var r = el.getBoundingClientRect();
        if (r.width > 40 && r.height > 10 && nexbrEditorText(el).trim() && r.bottom > bestBottom) {
          best = el; bestBottom = r.bottom;
        }
      }
    }
    return best;
  }
  function nexbrProtocolLike(t) {
    return t.indexOf(NEXBR_MARK) >= 0 ||
      (t.length > 300 && /command_run/.test(t) && /nexus/i.test(t)) ||
      t.indexOf('\u4eba\u673a\u6a21\u5f0f') >= 0 && t.length > 300;
  }
  function nexbrConvKey() { return location.origin + location.pathname; }
  function nexbrAppendReminder(targetEl) {
    try {
      if (!window.__nexbrProtocolReminder) return;
      var el = nexbrFindEditor();
      if (!el) return;
      if (targetEl && targetEl !== el) return;
      var t = nexbrEditorText(el);
      if (!t.trim() || nexbrProtocolLike(t)) return;
      // Idempotent per exact outgoing text: repeat clicks/retries of the
      // same send must not append again.
      var hash = t.length + ':' + t.slice(0, 64) + ':' + t.slice(-64);
      var now = Date.now();
      if (window.__nexbrLastReminderHash === hash && now - (window.__nexbrLastReminderAt || 0) < 15000) return;
      var bodyHasProtocol = document.body && document.body.innerText.indexOf('\u4eba\u673a\u6a21\u5f0f\u5df2\u542f\u52a8') >= 0;
      var fullKey = 'nexbr_full_sent_' + nexbrConvKey();
      var fullAlready = false;
      try { fullAlready = sessionStorage.getItem(fullKey) === '1'; } catch (e) {}
      var useFull = nexbrIsNewChat() && !bodyHasProtocol && !fullAlready && nexbrFullSentFor !== nexbrConvKey();
      var add = useFull ? NEXBR_FULL : NEXBR_SHORT;
      el.focus();
      var done = false;
      try {
        if (el.setSelectionRange) el.setSelectionRange(t.length, t.length);
        else { var sel = window.getSelection(); sel.selectAllChildren(el); sel.collapseToEnd(); }
        done = document.execCommand('insertText', false, add);
      } catch (e) {}
      if (!done || nexbrEditorText(el).indexOf(NEXBR_MARK) < 0) {
        if (el.value !== undefined) {
          var proto = Object.getPrototypeOf(el);
          var desc = Object.getOwnPropertyDescriptor(proto, 'value');
          if (desc && desc.set) desc.set.call(el, t + add); else el.value = t + add;
          el.dispatchEvent(new Event('input', { bubbles: true }));
        } else {
          el.textContent = t + add;
          el.dispatchEvent(new Event('input', { bubbles: true }));
        }
      }
      if (nexbrEditorText(el).indexOf(NEXBR_MARK) >= 0) {
        window.__nexbrLastReminderHash = hash;
        window.__nexbrLastReminderAt = now;
        if (useFull) {
          nexbrFullSentFor = nexbrConvKey();
          try { sessionStorage.setItem(fullKey, '1'); } catch (e) {}
        }
      }
    } catch (e) {}
  }
  document.addEventListener('keydown', function (e) {
    if (!e.isTrusted) return;
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && !e.ctrlKey && !e.metaKey) {
      var el = e.target;
      if (el && (el.tagName === 'TEXTAREA' || el.isContentEditable)) nexbrAppendReminder(el);
    }
  }, true);
  document.addEventListener('click', function (e) {
    // Only the composer's own send button (trusted user click or the
    // content.js backfill click). The old div[class*="send"] match fired
    // on any click inside send-ish containers, including message edit.
    var b = e.target && e.target.closest ? e.target.closest('button,[role="button"]') : null;
    if (!b) return;
    var label = String(b.getAttribute('aria-label') || b.title || '');
    var cls = String(b.className || '');
    if (!/send|\u53d1\u9001|submit/i.test(label) && !/sendButton|send-button|send_btn/i.test(cls)) return;
    var el = nexbrFindEditor();
    if (!el) return;
    var node = b, inComposer = false;
    for (var d = 0; d < 8 && node; d++) {
      if (node.contains && node.contains(el)) { inComposer = true; break; }
      node = node.parentElement;
    }
    if (inComposer) nexbrAppendReminder(el);
  }, true);
  var style = document.createElement('style');
  style.textContent = '#nexus-agent-root .nexus-pill,.nexus-confirm-card{display:none !important;}';
  (document.head || document.documentElement).appendChild(style);
})();
`;
}

export async function injectWebAgent(
  view: WebContentsView,
  providerId: string,
  cfg: WebAgentConfig
): Promise<boolean> {
  const url = view.webContents.getURL();
  if (!isWebAgentTarget(providerId, url)) return false;
  const src = loadContentScript();
  console.log('[Nexbr] injectWebAgent', providerId, url, 'src', src ? src.length : null);
  if (!src) return false;
  try {
    const wrap = (code: string, label: string) =>
      `try { ${code} } catch (e) { window.__nexbrInjectError = ${JSON.stringify(label)} + ': ' + String((e && e.stack) || e); } window.__nexbrInjectError || ''`;
    const shimErr = await view.webContents.executeJavaScript(wrap(buildShim(cfg), 'shim'));
    console.log('[Nexbr] shim done', providerId, shimErr || 'ok');
    if (shimErr) return false;
    const contentErr = await view.webContents.executeJavaScript(wrap(patchContentScript(src, cfg), 'content'));
    console.log('[Nexbr] content done', providerId, contentErr || 'ok');
    if (contentErr) return false;
    return true;
  } catch (err) {
    console.error('[Nexbr] WebAgent inject failed', providerId, url, err);
    return false;
  }
}

