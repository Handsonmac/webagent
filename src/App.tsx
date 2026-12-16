import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Copy,
  Home,
  Minus,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  List,
  LayoutGrid,
  Globe,
  Plus,
  RotateCw,
  Settings as SettingsIcon,
  Square,
  Sun,
  Trash2,
  Send,
  X
} from 'lucide-react';
import type { LiteSnapshot, SlotStatusKind } from './types';
import geminiIcon from './assets/gemini.png';
import gptIcon from './assets/gpt.png';
import claudeIcon from './assets/claude.png';
import deepseekIcon from './assets/deepseek.png';
import nexbrIcon from './assets/nexbr.png';
import aistudioIcon from './assets/aistudio.png';
import kimiIcon from './assets/kimi.png';
import qwenIcon from './assets/qwen.png';
import doubaoIcon from './assets/doubao.png';
import duckIcon from './assets/duck.png';
import zaiIcon from './assets/zai.png';
import githubIcon from './assets/github.png';
import { DEFAULT_SHORTCUTS, type ShortcutAction } from './types';
import { t, setLang } from './i18n';

const ADDABLE = () => [
  { id: 'claude', name: 'Claude' },
  { id: 'aistudio', name: 'AI Studio' }, { id: 'kimi', name: 'Kimi' },
  { id: 'qwen', name: t('通义千问') }, { id: 'doubao', name: t('豆包') },
  { id: 'duck', name: 'Duck.ai' }, { id: 'zai', name: 'Z.ai' }
];
const SHORTCUT_LABELS = (): Record<ShortcutAction, string> => ({
  collapseLeft: t('收起/展开左栏'), toggleRightPanel: t('开关右面板'), openSettings: t('打开设置'),
  refreshPage: t('刷新网页'), nextSlot: t('下一个槽位'), prevSlot: t('上一个槽位'),
  injectPrompt: t('注入 webagent 提示词'), rename: t('重命名'), slotSearch: t('全局槽位搜索')
});

const SLOT_STATUS_META = (): Record<SlotStatusKind, { label: string; color: string; title: string }> => ({
  crashed: { label: t('崩溃'), color: 'var(--danger)', title: t('页面崩溃/无响应（已尝试自动重载）') },
  confirm: { label: t('待确认'), color: 'var(--warning)', title: t('等待危险操作确认') },
  running: { label: t('执行中'), color: 'var(--accent-brand)', title: t('工具执行中') },
  'login-expired': { label: t('登录过期'), color: 'var(--text-tertiary)', title: t('可能登录过期（在登录页）') },
  ready: { label: t('已注入'), color: 'var(--success)', title: t('WebAgent 已注入就绪') },
  idle: { label: t('可用'), color: 'var(--text-tertiary)', title: t('可用') }
});
const SLOT_STATUS_PRIORITY: Record<SlotStatusKind, number> = {
  idle: 0, ready: 1, 'login-expired': 2, running: 3, confirm: 4, crashed: 5
};

function slotStatusOf(snap: LiteSnapshot, slotId: string): SlotStatusKind {
  return snap.slotStates?.[slotId]?.status || (snap.injectedSlots.includes(slotId) ? 'ready' : 'idle');
}

function StatusDot({ kind, size = 8 }: { kind: SlotStatusKind; size?: number }) {
  const meta = SLOT_STATUS_META()[kind];
  return (
    <span
      title={meta.title}
      className={`inline-block shrink-0 rounded-full ${kind === 'running' ? 'nexbr-dot-running' : ''}`}
      style={{ width: size, height: size, background: meta.color, opacity: kind === 'idle' ? 0.55 : 1 }}
    />
  );
}
function comboOf(e: KeyboardEvent): string {
  const parts: string[] = [];
  if (e.ctrlKey || e.metaKey) parts.push('Ctrl');
  if (e.altKey) parts.push('Alt');
  if (e.shiftKey) parts.push('Shift');
  const key = e.key.length === 1 ? e.key.toUpperCase() : e.key;
  if (!['Control','Alt','Shift','Meta'].includes(key)) parts.push(key);
  return parts.join('+');
}

const PROVIDER_ICONS: Record<string, string> = {
  gemini: geminiIcon,
  gpt: gptIcon,
  claude: claudeIcon,
  deepseek: deepseekIcon, aistudio: aistudioIcon, kimi: kimiIcon, qwen: qwenIcon,
  doubao: doubaoIcon, duck: duckIcon, zai: zaiIcon, github: githubIcon
};

function ProviderAvatar({ id, name, size, active, icon }: { id: string; name: string; size: number; active?: boolean; icon?: string }) {
  const src = PROVIDER_ICONS[id] || icon;
  const pad = Math.round(size * 0.18);
  return (
    <span
      title={name}
      className="flex flex-none items-center justify-center overflow-hidden rounded-full"
      style={{
        width: size,
        height: size,
        aspectRatio: '1 / 1',
        padding: pad,
        boxSizing: 'border-box',
        background: active ? 'var(--bg-selected)' : 'var(--bg-surface-raised)',
        border: '1px solid var(--border-subtle)'
      }}
    >
      {src ? (
        <img src={src} alt={name} className="h-full w-full flex-none object-contain" draggable={false} />
      ) : (
        <span className="font-bold" style={{ fontSize: Math.round(size * 0.4), color: 'var(--text-secondary)' }}>
          {name.slice(0, 1).toUpperCase()}
        </span>
      )}
    </span>
  );
}

interface ConfirmRequest {
  id: string;
  tool: string;
  argsSummary: string;
}

const btn =
  'nexbr-btn no-drag inline-flex items-center justify-center rounded-lg px-2 py-1.5 text-[13px] transition duration-200 ease-out active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-default)]';
const iconBtn = `${btn} h-8 w-8 p-0`;

export default function App() {
  const [snap, setSnap] = useState<LiteSnapshot | null>(null);
  if (snap) setLang(snap.resolvedLanguage || 'zh');
  const [showSettings, setShowSettings] = useState(false);
  const [showCustom, setShowCustom] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customUrl, setCustomUrl] = useState('');
  const [aboutOpen, setAboutOpen] = useState(false);
  const [execPanelOpen, setExecPanelOpen] = useState(true);
  const execListRef = useRef<HTMLDivElement | null>(null);
  const execTopIdRef = useRef<string | null>(null);
  const execPendingRef = useRef(0);
  useEffect(() => {
    const pending = (snap?.execCards || []).filter((c) => c.state === 'confirm').length;
    if (pending > execPendingRef.current) setExecPanelOpen(true);
    execPendingRef.current = pending;
  }, [snap?.execCards]);
  useEffect(() => {
    const cards = snap?.execCards || [];
    const top = cards[0]?.id || null;
    if (top && top !== execTopIdRef.current) {
      execTopIdRef.current = top;
      const el = execListRef.current;
      if (el) el.scrollTop = 0;
    }
  }, [snap?.execCards]);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renamingProviderId, setRenamingProviderId] = useState<string | null>(null);
  const [recording, setRecording] = useState<ShortcutAction | null>(null);
  useEffect(() => { window.nexLite.setShortcutRecording(Boolean(recording)); }, [recording]);
  const [shortcutMsg, setShortcutMsg] = useState('');
  const [selection, setSelection] = useState<{ type: 'platform' | 'slot'; id: string; source: 'sidebar' | 'tab' } | null>(null);
  const [renameText, setRenameText] = useState('');
  const [confirmReq, setConfirmReq] = useState<ConfirmRequest | null>(null);
  const [promptMsg, setPromptMsg] = useState('');
  useEffect(() => { if (!promptMsg) return; const t = setTimeout(() => setPromptMsg(''), 2000); return () => clearTimeout(t); }, [promptMsg]);
  const [openProviderId, setOpenProviderId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState('');
  const [toastVisible, setToastVisible] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchIndex, setSearchIndex] = useState(0);
  const [showHelp, setShowHelp] = useState(false);
  const [tplMenuOpen, setTplMenuOpen] = useState(false);
  const [slotMenu, setSlotMenu] = useState<{ slotId: string; x: number; y: number } | null>(null);
  const [tplName, setTplName] = useState('');
  const [tplContent, setTplContent] = useState('');
  const [sysDark, setSysDark] = useState(
    () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-color-scheme: dark)').matches
  );
  const [loadPct, setLoadPct] = useState(0);
  const [loadFade, setLoadFade] = useState(false);
  const webAreaRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    void window.nexLite.getState().then(setSnap);
    const offState = window.nexLite.onStateChanged(setSnap);
    const offConfirm = window.nexLite.onExecConfirmRequest((payload) => setConfirmReq(payload));
    const offSearch = window.nexLite.onOpenSlotSearch(() => {
      setSearchQuery('');
      setSearchIndex(0);
      setShowSearch(true);
    });
    return () => {
      offState();
      offConfirm();
      offSearch();
    };
  }, []);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const fn = (e: MediaQueryListEvent) => setSysDark(e.matches);
    mq.addEventListener('change', fn);
    return () => mq.removeEventListener('change', fn);
  }, []);

  useEffect(() => {
    if (!snap) return;
    const resolved = snap.settings.theme === 'system' ? (sysDark ? 'dark' : 'light') : snap.settings.theme;
    document.documentElement.setAttribute('data-theme', resolved);
    try {
      localStorage.setItem('nexbr-theme', resolved);
    } catch { /* private mode */ }
  }, [snap?.settings.theme, sysDark]);

  // Loading progress for the active slot (main reports did-start/stop-loading).
  const activeLoading = Boolean(snap?.activeAccountId && snap.slotStates?.[snap.activeAccountId]?.loading);
  const activeAccountIdKey = snap?.activeAccountId || '';
  useEffect(() => {
    if (activeLoading) {
      setLoadFade(false);
      setLoadPct(10);
      const t = setInterval(() => setLoadPct((p) => Math.min(90, p + 8 + Math.random() * 12)), 220);
      return () => clearInterval(t);
    }
    setLoadPct((p) => (p ? 100 : 0));
    const t = setTimeout(() => {
      setLoadFade(true);
      setTimeout(() => setLoadPct(0), 400);
    }, 140);
    return () => clearTimeout(t);
  }, [activeLoading, activeAccountIdKey]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!snap) return;
      const target = e.target as HTMLElement | null;
      const typing = Boolean(target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable));
      if (recording) {
        e.preventDefault();
        if (e.key === 'Escape') { setRecording(null); return; }
        const combo = comboOf(e);
        if (!combo || ['Ctrl','Alt','Shift','Ctrl+Shift','Ctrl+Alt'].includes(combo)) return;
        if (['Ctrl+C', 'Ctrl+V', 'Ctrl+X', 'Ctrl+A', 'Ctrl+Z', 'Ctrl+W', 'Ctrl+T', 'Ctrl+N', 'Ctrl+R'].includes(combo) && combo !== snap.settings.shortcuts[recording]) {
          setShortcutMsg(t("冲突：${combo} 是网页/系统保留键，换一个组合", combo));
          setRecording(null);
          return;
        }
        const conflict = (Object.entries(snap.settings.shortcuts) as [ShortcutAction, string][])
          .find(([a, c]) => a !== recording && c === combo);
        if (conflict) {
          setShortcutMsg(t("冲突：${combo} 已用于「${SHORTCUT_LABELS()[conflict[0]]}」", combo, SHORTCUT_LABELS()[conflict[0]]));
          setRecording(null);
          return;
        }
        setShortcutMsg('');
        setRecording(null);
        void window.nexLite.updateSettings({ shortcuts: { ...snap.settings.shortcuts, [recording]: combo } }).then(setSnap);
        return;
      }
      if (showHelp && e.key === 'Escape') { setShowHelp(false); return; }
      const preCombo = comboOf(e);
      if (preCombo === (snap.settings.shortcuts.slotSearch || 'Ctrl+K') && !showSearch) {
        e.preventDefault();
        setSearchQuery('');
        setSearchIndex(0);
        setShowSearch(true);
        return;
      }
      if (e.key === '?' && !typing && !renamingId && !renamingProviderId && !showSearch) {
        setShowHelp(true);
        return;
      }
      if (typing || renamingId || renamingProviderId) return;
      const combo = comboOf(e);
      const upd = (patch: Partial<LiteSnapshot['settings']>) => void window.nexLite.updateSettings(patch).then(setSnap);
      const slots = snap.accounts.filter((a) => a.providerId === snap.activeProviderId).sort((a, b) => a.slotIndex - b.slotIndex);
      const idx = slots.findIndex((a) => a.id === snap.activeAccountId);
      if (/^Alt\+[1-8]$/.test(combo)) {
        const slot = slots[Number(combo.slice(4)) - 1];
        if (slot) { e.preventDefault(); void window.nexLite.selectAccount(slot.id).then(setSnap); }
        return;
      }
      const action = (Object.entries(snap.settings.shortcuts) as [ShortcutAction, string][]).find(([, c]) => c === combo)?.[0];
      if (!action) return;
      e.preventDefault();
      if (action === 'collapseLeft') upd({ sidebarCollapsed: !snap.settings.sidebarCollapsed });
      else if (action === 'toggleRightPanel') upd({ rightPanelOpen: !snap.settings.rightPanelOpen });
      else if (action === 'openSettings') setShowSettings((v) => !v);
      else if (action === 'refreshPage') void window.nexLite.navAction('reload');
      else if (action === 'nextSlot' && slots.length) void window.nexLite.selectAccount(slots[(idx + 1) % slots.length].id).then(setSnap);
      else if (action === 'prevSlot' && slots.length) void window.nexLite.selectAccount(slots[(idx - 1 + slots.length) % slots.length].id).then(setSnap);
      else if (action === 'injectPrompt') {
        if (!snap.settings.promptInjectEnabled) setPromptMsg(t('提示词注入已关闭，去设置里开启'));
        else void window.nexLite.injectWebAgentPrompt().then((r) => setPromptMsg(r.ok ? '' : t("发送失败：${r.error || \'未知原因\'}", r.error || t('未知原因'))));
      } else if (action === 'rename') {
        const sel = selection || { type: 'slot' as const, id: snap.activeAccountId || '', source: 'sidebar' as const };
        if (sel.type === 'platform') {
          const provider = snap.providers.find((pp) => pp.id === sel.id);
          if (!provider) return;
          if (snap.settings.sidebarCollapsed) upd({ sidebarCollapsed: false });
          setRenamingProviderId(provider.id);
          setRenameText(provider.shortName);
        } else {
          const slot = snap.accounts.find((a) => a.id === sel.id);
          if (!slot) return;
          if (snap.settings.sidebarCollapsed) upd({ sidebarCollapsed: false });
          setOpenProviderId(slot.providerId);
          setRenamingId(slot.id);
          setRenameText(slot.label);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [snap, selection, renamingId, renamingProviderId, recording, showSearch, showHelp]);

  // Shortcuts intercepted in the main process (works with focus inside the
  // webview too); execute the same actions as the shell keydown path.
  useEffect(() => {
    if (!snap) return;
    const off = window.nexLite.onShortcut((action) => {
      const upd = (patch: Partial<LiteSnapshot['settings']>) => void window.nexLite.updateSettings(patch).then(setSnap);
      const slots = snap.accounts.filter((a) => a.providerId === snap.activeProviderId).sort((a, b) => a.slotIndex - b.slotIndex);
      const idx = slots.findIndex((a) => a.id === snap.activeAccountId);
      if (action.startsWith('altSlot:')) {
        const slot = slots[Number(action.slice(8)) - 1];
        if (slot) void window.nexLite.selectAccount(slot.id).then(setSnap);
      } else if (action === 'slotSearch') {
        setSearchQuery('');
        setSearchIndex(0);
        setShowSearch(true);
      } else if (action === 'collapseLeft') upd({ sidebarCollapsed: !snap.settings.sidebarCollapsed });
      else if (action === 'toggleRightPanel') upd({ rightPanelOpen: !snap.settings.rightPanelOpen });
      else if (action === 'openSettings') setShowSettings((v) => !v);
      else if (action === 'refreshPage') void window.nexLite.navAction('reload');
      else if (action === 'nextSlot' && slots.length) void window.nexLite.selectAccount(slots[(idx + 1) % slots.length].id).then(setSnap);
      else if (action === 'prevSlot' && slots.length) void window.nexLite.selectAccount(slots[(idx - 1 + slots.length) % slots.length].id).then(setSnap);
      else if (action === 'injectPrompt') {
        if (!snap.settings.promptInjectEnabled) setPromptMsg(t('提示词注入已关闭，去右栏开启'));
        else void window.nexLite.injectWebAgentPrompt().then((r) => setPromptMsg(r.ok ? '' : t("发送失败：${r.error || \'未知原因\'}", r.error || t('未知原因'))));
      } else if (action === 'rename') {
        const sel = selection || { type: 'slot' as const, id: snap.activeAccountId || '', source: 'sidebar' as const };
        if (sel.type === 'platform') {
          const provider = snap.providers.find((pp) => pp.id === sel.id);
          if (!provider) return;
          if (snap.settings.sidebarCollapsed) upd({ sidebarCollapsed: false });
          setShowSettings(false);
          setRenamingProviderId(provider.id);
          setRenameText(provider.shortName);
        } else {
          const slot = snap.accounts.find((a) => a.id === sel.id);
          if (!slot) return;
          if (snap.settings.sidebarCollapsed) upd({ sidebarCollapsed: false });
          setShowSettings(false);
          setOpenProviderId(slot.providerId);
          setRenamingId(slot.id);
          setRenameText(slot.label);
        }
      }
    });
    return () => { off(); };
  }, [snap, selection]);

  useEffect(() => {
    if (!snap?.exec.tool) return;
    setToastVisible(true);
    if (snap.exec.state === 'running' || snap.exec.state === 'confirm') return;
    const t = setTimeout(() => setToastVisible(false), 5000);
    return () => clearTimeout(t);
  }, [snap?.exec.at, snap?.exec.state, snap?.exec.tool]);

  useEffect(() => {
    if (!toastMsg) return;
    const t = setTimeout(() => setToastMsg(''), 4000);
    return () => clearTimeout(t);
  }, [toastMsg]);

  // Keep the native WebContentsView glued to the web area div.
  useEffect(() => {
    const el = webAreaRef.current;
    if (!el) return;
    const report = () => {
      const r = el.getBoundingClientRect();
      void window.nexLite.setBounds({ x: r.x, y: r.y, width: r.width, height: r.height });
    };
    report();
    const ro = new ResizeObserver(report);
    ro.observe(el);
    window.addEventListener('resize', report);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', report);
    };
  }, [snap !== null, showSettings]);

  useEffect(() => {
    void window.nexLite.setWebViewVisible(!(showSettings || showSearch || showHelp));
  }, [showSettings, showSearch, showHelp]);

  if (!snap) {
    return (
      <div className="flex h-full items-center justify-center text-sm" style={{ color: 'var(--text-secondary)' }}>
        {t('Nexbr 加载中…')}
      </div>
    );
  }

  const resolvedTheme = snap.settings.theme === 'system' ? (sysDark ? 'dark' : 'light') : snap.settings.theme;
  const dark = resolvedTheme === 'dark';

  const cloneSlotNow = async (accountId: string) => {
    setSlotMenu(null);
    const r = await window.nexLite.cloneAccountSlot(accountId);
    setSnap(r.snapshot);
    const active = r.snapshot.activeAccountId ? r.snapshot.accounts.find((a) => a.id === r.snapshot.activeAccountId) : undefined;
    setToastMsg(r.ok ? t("已克隆槽位：${active?.label || ''}（登录态已复制，独立 partition）", active?.label || '') : t("克隆失败：${r.error || \'未知原因\'}", r.error || t('未知原因')));
  };

  const injectWithTemplate = (templateId?: string) => {
    setTplMenuOpen(false);
    if (!snap.settings.promptInjectEnabled) {
      setPromptMsg(t('提示词注入已关闭，去设置里开启'));
      return;
    }
    void window.nexLite.injectWebAgentPrompt(templateId).then((r) =>
      setPromptMsg(r.ok ? '' : t("发送失败：${r.error || \'未知原因\'}", r.error || t('未知原因')))
    );
  };

  const searchItems = snap.accounts.flatMap((slot) => {
    const provider = snap.providers.find((p) => p.id === slot.providerId);
    if (!provider) return [];
    const hay = `${provider.shortName} ${provider.name} #${slot.slotIndex} ${slot.label}`.toLowerCase();
    return hay.includes(searchQuery.trim().toLowerCase()) ? [{ provider, slot }] : [];
  });
  const collapsed = snap.settings.sidebarCollapsed;
  const drawerOpenId = openProviderId === null ? snap.activeProviderId : openProviderId;

  const commitProviderRename = async (providerId: string) => {
    if (renameText.trim()) setSnap(await window.nexLite.updateProviderName(providerId, renameText));
    setRenamingProviderId(null);
  };

  const commitRename = async (accountId: string) => {
    if (renameText.trim()) setSnap(await window.nexLite.updateAccountLabel(accountId, renameText));
    setRenamingId(null);
  };

  const panelOpen = snap.settings.rightPanelOpen;
  const togglePanel = () => void window.nexLite.updateSettings({ rightPanelOpen: !panelOpen }).then(setSnap);
  const toastActive = Boolean(confirmReq || toastMsg || (toastVisible && snap.exec.tool));
  const toast = toastActive && (
            <div
              data-nexbr-toast
              className="fixed bottom-4 z-40 flex w-[300px] items-center gap-2 rounded-xl px-3 py-2.5 text-[12px] shadow-lg"
              style={{ right: panelOpen ? 312 : 12, background: 'var(--bg-surface-raised)', border: '1px solid var(--border-default)', color: 'var(--text-secondary)' }}
            >
              <span className="min-w-0 flex-1 truncate" title={confirmReq ? `${confirmReq.tool} ${confirmReq.argsSummary}` : toastMsg || snap.exec.tool}>
                {confirmReq
                  ? t("危险操作待确认：${confirmReq.tool} ${confirmReq.argsSummary}", confirmReq.tool, confirmReq.argsSummary)
                  : toastMsg ||
                    (snap.exec.state === 'running'
                      ? t("执行中：${snap.exec.tool}", snap.exec.tool)
                      : snap.exec.state === 'done'
                        ? t("已完成：${snap.exec.tool}", snap.exec.tool)
                        : snap.exec.state === 'failed'
                          ? t("失败：${snap.exec.tool}", snap.exec.tool)
                          : snap.exec.tool)}
              </span>
              {confirmReq && (
                <>
                  <button
                    className={`${btn} shrink-0 font-medium`}
                    style={{ background: 'var(--btn-primary-bg)', color: 'var(--btn-primary-text)' }}
                    onClick={() => {
                      void window.nexLite.respondExecConfirm(confirmReq.id, true);
                      setConfirmReq(null);
                    }}
                  >
                    {t('执行')}
                  </button>
                  <button
                    className={`${btn} shrink-0`}
                    style={{ border: '1px solid var(--btn-secondary-border)', color: 'var(--btn-secondary-text)' }}
                    onClick={() => {
                      void window.nexLite.respondExecConfirm(confirmReq.id, false);
                      setConfirmReq(null);
                    }}
                  >
                    {t('拒绝')}
                  </button>
                </>
              )}
            </div>
  );
  const toolbar = (
          <div
            data-nexbr-toolbar className="flex h-11 shrink-0 items-center gap-1 px-2" style={{ background: 'var(--bg-sidebar)', borderTop: '1px solid var(--border-subtle)' }}
            
          >
            <button className={iconBtn} style={{ color: 'var(--text-secondary)' }} title={t('后退')} onClick={() => void window.nexLite.navAction('back')}>
              <ArrowLeft size={16} />
            </button>
            <button className={iconBtn} style={{ color: 'var(--text-secondary)' }} title={t('前进')} onClick={() => void window.nexLite.navAction('forward')}>
              <ArrowRight size={16} />
            </button>
            <button className={iconBtn} style={{ color: 'var(--text-secondary)' }} title={t('刷新')} onClick={() => void window.nexLite.navAction('reload')}>
              <RotateCw size={15} />
            </button>
            <button className={iconBtn} style={{ color: 'var(--text-secondary)' }} title={t('回首页')} onClick={() => void window.nexLite.navAction('home')}>
              <Home size={15} />
            </button>
            <button
              className={iconBtn}
              style={{ color: 'var(--text-primary)', background: snap.chromeEmbedded ? 'var(--bg-selected)' : 'transparent', border: snap.chromeEmbedded ? '1px solid var(--border-default)' : '1px solid transparent' }}
              title={snap.chromeEmbedded ? t('真 Chrome 已嵌入，点击切回内置网页') : t('用真 Chrome 嵌入打开当前槽位（Google 登录）')}
              onClick={() => { setPromptMsg(t('正在切换真 Chrome…')); void window.nexLite.toggleChrome().then((s2) => { setSnap(s2); setPromptMsg(s2.exec.state === 'failed' ? s2.exec.tool : s2.chromeEmbedded ? t('真 Chrome 已嵌入，Google 登录用这个') : t('已切回内置浏览器')); }).catch((e) => setPromptMsg(t('真 Chrome 嵌入失败：${String(e)}', String(e)))); }}
            >
              <Globe size={16} />
            </button>
          </div>
  );

  return (
    <div className="flex h-full flex-col" style={{ background: 'var(--bg-app)' }}>
      {/* Title bar */}
      <div
        className="drag-region flex h-10 shrink-0 items-center justify-between px-3"
        style={{ background: 'var(--bg-sidebar)', borderBottom: '1px solid var(--border-subtle)' }}
      >
        <div className="flex items-center gap-2">
          <img src={nexbrIcon} alt="Nexbr" className="h-6 w-6 flex-none rounded-md object-cover" draggable={false} />
          <span className="text-[13px] font-semibold">Nexbr</span>
          <span className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
            v{snap.version}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button className={iconBtn} style={{ color: 'var(--text-secondary)' }} onClick={() => void window.nexLite.windowControl('minimize')} title={t('最小化')}>
            <Minus size={15} />
          </button>
          <button className={iconBtn} style={{ color: 'var(--text-secondary)' }} onClick={() => void window.nexLite.windowControl('maximize')} title={t('最大化')}>
            <Square size={13} />
          </button>
          <button className={iconBtn} style={{ color: 'var(--text-secondary)' }} onClick={() => void window.nexLite.windowControl('close')} title={t('关闭')}>
            <X size={16} />
          </button>
        </div>
      </div>

      <div className="flex min-h-0 flex-1">
        {/* Sidebar */}
        <aside
          className={`flex shrink-0 flex-col overflow-hidden p-2 transition-[width] duration-300 ease-in-out ${collapsed ? 'w-[60px]' : 'w-[220px]'}`}
          style={{ background: 'var(--bg-sidebar)', borderRight: '1px solid var(--border-subtle)' }}
        >
          <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto">
          <div className="flex items-center justify-between px-2 pb-1 pt-1">
            {!collapsed && (
              <span className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: 'var(--text-tertiary)' }}>
                {t('平台')}
              </span>
            )}
            <button
              className={`${iconBtn} ${collapsed ? 'mx-auto' : ''}`}
              style={{ color: 'var(--text-secondary)' }}
              title={collapsed ? t('展开侧栏') : t('收起侧栏')}
              onClick={() => void window.nexLite.updateSettings({ sidebarCollapsed: !collapsed }).then(setSnap)}
            >
              {collapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
            </button>
          </div>
          {snap.providers.map((provider) => {
            const slots = snap.accounts
              .filter((a) => a.providerId === provider.id)
              .sort((a, b) => a.slotIndex - b.slotIndex);
            const isActiveProvider = provider.id === snap.activeProviderId;
            const providerStatus: SlotStatusKind = slots.reduce<SlotStatusKind>(
              (best, s) => {
                const k = slotStatusOf(snap, s.id);
                return SLOT_STATUS_PRIORITY[k] > SLOT_STATUS_PRIORITY[best] ? k : best;
              },
              'idle'
            );
            return (
              <div key={provider.id} className="mb-1">
                <div
                  className={`nexbr-row group flex cursor-pointer items-center rounded-lg py-1.5 ${collapsed ? 'justify-center px-0' : 'justify-between px-2'}`}
                  style={{
                    background: isActiveProvider ? 'var(--bg-selected)' : undefined,
                    color: 'var(--text-primary)'
                  }}
                  onClick={() => {
                    setShowSettings(false);
                    setSelection({ type: 'platform', id: provider.id, source: 'sidebar' });
                    if (collapsed) {
                      void window.nexLite.selectProvider(provider.id).then(setSnap);
                    } else if (drawerOpenId === provider.id) {
                      setOpenProviderId('');
                    } else {
                      setOpenProviderId(provider.id);
                      void window.nexLite.selectProvider(provider.id).then(setSnap);
                    }
                  }}
                >
                  {collapsed ? (
                    <span className="relative mx-auto flex-none">
                      <ProviderAvatar id={provider.id} name={t(provider.shortName)} size={36} active={isActiveProvider} icon={provider.icon} />
                      {providerStatus !== 'idle' && (
                        <span
                          className="absolute -bottom-0.5 -right-0.5 flex items-center justify-center rounded-full"
                          style={{ background: 'var(--bg-sidebar)', boxShadow: '0 0 0 2px var(--bg-sidebar)' }}
                          title={t("平台状态汇总：${SLOT_STATUS_META()[providerStatus].label}", SLOT_STATUS_META()[providerStatus].label)}
                        >
                          <StatusDot kind={providerStatus} size={9} />
                        </span>
                      )}
                    </span>
                  ) : (
                    <span className="flex min-w-0 items-center gap-2">
                      <ProviderAvatar id={provider.id} name={t(provider.shortName)} size={24} active={isActiveProvider} icon={provider.icon} />
                      {renamingProviderId === provider.id ? (
                        <input
                          className="w-full py-0.5 text-[12px]"
                          value={renameText}
                          autoFocus
                          onChange={(e) => setRenameText(e.target.value)}
                          onBlur={() => void commitProviderRename(provider.id)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') void commitProviderRename(provider.id);
                            if (e.key === 'Escape') setRenamingProviderId(null);
                          }}
                          onClick={(e) => e.stopPropagation()}
                        />
                      ) : (
                        <span className="flex min-w-0 items-center gap-1.5">
                          <span className="truncate text-[13px] font-medium">{t(provider.shortName)}</span>
                          {providerStatus !== 'idle' && (
                            <span title={t("平台状态汇总：${SLOT_STATUS_META()[providerStatus].label}", SLOT_STATUS_META()[providerStatus].label)}>
                              <StatusDot kind={providerStatus} />
                            </span>
                          )}
                        </span>
                      )}
                    </span>
                  )}
                  {!collapsed && (
                  <span className="flex items-center gap-1">
                    <span className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
                      {t('{0} 号', slots.length)}
                    </span>
                    {!provider.builtin && (
                      <button
                        className="no-drag hidden rounded p-0.5 group-hover:block"
                        style={{ color: 'var(--text-tertiary)' }}
                        title={t('删除自定义平台')}
                        onClick={(e) => {
                          e.stopPropagation();
                          void window.nexLite.removeCustomProvider(provider.id).then(setSnap);
                        }}
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </span>
                  )}
                </div>
                {!collapsed && (
                  <div
                    className="grid transition-[grid-template-rows] duration-300 ease-in-out"
                    style={{ gridTemplateRows: drawerOpenId === provider.id ? 'minmax(0,1fr)' : 'minmax(0,0fr)' }}
                  >
                    <div className="min-h-0 overflow-hidden">
                    <div className="ml-3 px-2 pb-0.5 pt-1 text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
                      {t('查看全部槽位（{0}）', slots.length)}
                    </div>
                    <div className="max-h-[220px] overflow-y-auto pr-1">
                    {slots.map((slot) => {
                    const isActive = slot.id === snap.activeAccountId;
                    return (
                      <div
                        key={slot.id}
                        className="nexbr-row group ml-3 flex cursor-pointer items-center justify-between rounded-lg px-2 py-1"
                        style={{
                          background: isActive ? 'var(--bg-selected)' : undefined,
                          border: `1px solid ${isActive ? 'var(--border-default)' : 'transparent'}`
                        }}
                        onClick={() => { setSelection({ type: 'slot', id: slot.id, source: 'sidebar' }); void window.nexLite.selectAccount(slot.id).then(setSnap); }}
                        onDoubleClick={() => {
                          setRenamingId(slot.id);
                          setRenameText(slot.label);
                        }}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          setSlotMenu({ slotId: slot.id, x: e.clientX, y: e.clientY });
                        }}
                        title={t('双击改名 · 右键菜单（克隆/重命名/删除）')}
                      >
                        {renamingId === slot.id && selection?.source !== 'tab' ? (
                          <input
                            className="w-full py-0.5 text-[12px]"
                            value={renameText}
                            autoFocus
                            onChange={(e) => setRenameText(e.target.value)}
                            onBlur={() => void commitRename(slot.id)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') void commitRename(slot.id);
                              if (e.key === 'Escape') setRenamingId(null);
                            }}
                            onClick={(e) => e.stopPropagation()}
                          />
                        ) : (
                          <>
                            <span className="flex min-w-0 items-center gap-1.5">
                              <span className="truncate text-[12px]" style={{ color: isActive ? 'var(--text-primary)' : 'var(--text-secondary)' }}>
                                #{slot.slotIndex} {slot.label}
                              </span>
                              <StatusDot kind={slotStatusOf(snap, slot.id)} />
                              <span className="shrink-0 text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
                                {SLOT_STATUS_META()[slotStatusOf(snap, slot.id)].label}
                              </span>
                            </span>
                            <span className="flex shrink-0 items-center gap-0.5">
                              <button
                                className="no-drag hidden rounded p-0.5 group-hover:block"
                                style={{ color: 'var(--text-tertiary)' }}
                                title={t('克隆槽位（复制登录态到新槽位）')}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void cloneSlotNow(slot.id);
                                }}
                              >
                                <Copy size={12} />
                              </button>
                              <button
                                className="no-drag hidden rounded p-0.5 group-hover:block"
                                style={{ color: 'var(--text-tertiary)' }}
                                title={t('删除槽位')}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void window.nexLite.removeAccountSlot(slot.id).then(setSnap);
                                }}
                              >
                                <X size={13} />
                              </button>
                            </span>
                          </>
                        )}
                      </div>
                    );
                    })}
                    </div>
                    <button
                      className="ml-3 mt-1 flex w-[calc(100%-12px)] items-center justify-center gap-1 rounded-md px-2 py-1 text-[12px]"
                      style={{ border: '1px dashed var(--border-default)', color: 'var(--text-secondary)' }}
                      title={t('添加槽位')}
                      onClick={() => void window.nexLite.addAccountSlot(provider.id).then(setSnap)}
                    >
                      <Plus size={13} /> {t('添加槽位')}
                    </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}

          </div>
          {/* Sidebar footer: status / webagent switch / theme / settings / custom URL */}
          <div className="shrink-0 pt-2" style={{ borderTop: '1px solid var(--border-subtle)' }}>
            <div className="relative">
              {tplMenuOpen && (
                <div className="fixed inset-0 z-40" onClick={() => setTplMenuOpen(false)} onContextMenu={(e) => { e.preventDefault(); setTplMenuOpen(false); }} />
              )}
              {tplMenuOpen && (
                <div
                  className="absolute bottom-full left-0 z-50 mb-1 min-w-[190px] rounded-lg p-1 shadow-lg"
                  style={{ background: 'var(--bg-surface-raised)', border: '1px solid var(--border-default)' }}
                >
                  <div className="px-2 py-1 text-[11px]" style={{ color: 'var(--text-tertiary)' }}>{t('选择提示词模板注入')}</div>
                  {snap.settings.promptTemplates.map((tpl) => (
                    <button
                      key={tpl.id}
                      className={`${btn} w-full justify-start`}
                      onClick={() => injectWithTemplate(tpl.id)}
                    >
                      <span className="truncate">{tpl.name}{tpl.isDefault ? t('（默认）') : ''}</span>
                    </button>
                  ))}
                </div>
              )}
              <button
                className={`${btn} w-full font-medium`}
                style={{
                  border: '1px solid var(--border-default)',
                  background: snap.settings.promptInjectEnabled ? 'var(--btn-primary-bg)' : 'var(--bg-surface-raised)',
                  color: snap.settings.promptInjectEnabled ? 'var(--btn-primary-text)' : 'var(--text-tertiary)'
                }}
                title={snap.settings.promptInjectEnabled ? t('左键：注入并直接发送 · 右键：选模板') : t('提示词注入已关闭，去设置里开启')}
                onClick={() => injectWithTemplate()}
                onContextMenu={(e) => {
                  e.preventDefault();
                  if ((snap.settings.promptTemplates || []).length) setTplMenuOpen(true);
                }}
              >
                {collapsed ? <Send size={16} /> : 'webagent'}
              </button>
            </div>
            {!collapsed && promptMsg && (
              <div className="px-1 pt-1 text-[11px] leading-4" style={{ color: 'var(--text-tertiary)' }}>{promptMsg}</div>
            )}
            <div className="mt-1.5">
            {showCustom ? (
              <div className="flex flex-col gap-1.5 px-1">
                <input placeholder={t('名称，如 Kimi')} value={customName} onChange={(e) => setCustomName(e.target.value)} />
                <input placeholder={t('网址，如 kimi.moonshot.cn')} value={customUrl} onChange={(e) => setCustomUrl(e.target.value)} />
                <div className="flex gap-1.5">
                  <button
                    className={`${btn} flex-1 font-medium`}
                    style={{ background: 'var(--btn-primary-bg)', color: 'var(--btn-primary-text)' }}
                    onClick={() => {
                      if (!customUrl.trim()) return;
                      void window.nexLite
                        .addCustomProvider(customName.trim() || customUrl.trim(), customUrl.trim())
                        .then((s) => {
                          setSnap(s);
                          setShowCustom(false);
                          setCustomName('');
                          setCustomUrl('');
                        });
                    }}
                  >
                    {t('添加')}
                  </button>
                  <button
                    className={`${btn} flex-1`}
                    style={{ border: '1px solid var(--btn-secondary-border)', color: 'var(--btn-secondary-text)' }}
                    onClick={() => setShowCustom(false)}
                  >
                    {t('取消')}
                  </button>
                </div>
              </div>
            ) : (
              <button
                className={`${btn} w-full`}
                style={{ border: '1px dashed var(--border-default)', color: 'var(--text-secondary)' }}
                title={t('自定义网址')}
                onClick={() => {
                  if (collapsed) void window.nexLite.updateSettings({ sidebarCollapsed: false }).then(setSnap);
                  setShowCustom(true);
                }}
              >
                <Plus size={14} className={collapsed ? '' : 'mr-1'} /> {!collapsed && t('自定义网址')}
              </button>
            )}
            </div>
            <div className="mt-1.5">
              <button
                className={`${btn} w-full`}
                style={{
                  border: '1px solid var(--border-default)',
                  color: showSettings ? 'var(--text-primary)' : 'var(--text-secondary)',
                  background: showSettings ? 'var(--bg-selected)' : 'transparent'
                }}
                title={t('设置')}
                onClick={() => setShowSettings((v) => !v)}
              >
                <SettingsIcon size={15} className={collapsed ? '' : 'mr-1'} /> {!collapsed && t('设置')}
              </button>
            </div>
            <div className={`flex items-center gap-1.5 px-2 pb-0.5 pt-2 text-[12px] ${collapsed ? 'justify-center' : ''}`} title={`Nexus ${snap.nexusOnline ? t('在线') : t('离线')} · ${t('桥')} :${snap.bridge.port} ${snap.bridge.listening ? t('监听中') : snap.bridge.occupied ? t('被占用') : t('未监听')}`} style={{ color: 'var(--text-secondary)' }}>
              <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: snap.nexusOnline ? 'var(--success)' : 'var(--warning)' }} />
              {!collapsed && (
                <span className="truncate">
                  {snap.nexusOnline ? t('在线') : t('离线')} · Nexus :8787 · {t('桥')} :{snap.bridge.port}{' '}
                  {snap.bridge.listening ? t('监听中') : snap.bridge.occupied ? t('被占用') : t('未监听')}
                </span>
              )}
            </div>
          </div>
        </aside>

        {/* Main column */}
        <main className="flex min-w-0 flex-1 flex-col">
          {/* Page-load progress (2px strip at the top of the web area; height reserved so the native view does not jump) */}
          <div className="h-[2px] shrink-0" style={{ background: 'transparent' }}>
            <div
              data-testid="nexbr-loadbar"
              className="h-full"
              style={{
                width: `${loadPct}%`,
                opacity: loadPct ? (loadFade ? 0 : 1) : 0,
                background: 'var(--accent-brand)',
                transition: 'width 0.25s ease, opacity 0.35s ease'
              }}
            />
          </div>
          {/* Web area / settings */}
          <div className="relative min-h-0 flex-1">
            <div ref={webAreaRef} className="absolute inset-0" style={{ background: 'var(--bg-app)' }} />
            {showSettings && (
              <div className="absolute inset-0 overflow-y-auto p-6" style={{ background: 'var(--bg-app)' }}>
                <div className="mx-auto max-w-[560px]">
                  <h2 className="mb-4 text-[16px] font-semibold">{t('设置')}</h2>
                  <SettingsRow label={t('主题')} hint={t('深色 / 浅色 / 跟随系统')}>
                    <div className="flex gap-1.5">
                      <button className={btn} style={{ border: '1px solid var(--border-default)', background: snap.settings.theme === 'dark' ? 'var(--bg-selected)' : 'transparent', color: 'var(--text-primary)' }} onClick={() => void window.nexLite.updateSettings({ theme: 'dark' }).then(setSnap)}>{t('深色')}</button>
                      <button className={btn} style={{ border: '1px solid var(--border-default)', background: snap.settings.theme === 'light' ? 'var(--bg-selected)' : 'transparent', color: 'var(--text-primary)' }} onClick={() => void window.nexLite.updateSettings({ theme: 'light' }).then(setSnap)}>{t('浅色')}</button>
                      <button className={btn} style={{ border: '1px solid var(--border-default)', background: snap.settings.theme === 'system' ? 'var(--bg-selected)' : 'transparent', color: 'var(--text-primary)' }} onClick={() => void window.nexLite.updateSettings({ theme: 'system' }).then(setSnap)}>{t('跟随系统')}</button>
                    </div>
                  </SettingsRow>
                  <SettingsRow label={t('WebAgent 注入')} hint={t('DeepSeek / Gemini / Kimi 网页跑 Nexus 命令；Claude/GPT 不注入')}>
                    <Toggle
                      value={snap.settings.webagentEnabled}
                      onChange={(v) => void window.nexLite.updateSettings({ webagentEnabled: v }).then(setSnap)}
                    />
                  </SettingsRow>
                  <SettingsRow label={t('默认用真实浏览器打开')} hint={t('所有平台/槽位默认真 Chrome 嵌入；关则用内置浏览器，底栏地球图标可手动切换')}>
                    <Toggle value={snap.settings.defaultRealBrowser} onChange={(v) => void window.nexLite.updateSettings({ defaultRealBrowser: v }).then(setSnap)} />
                  </SettingsRow>
                  <SettingsRow label={t('自动执行工具')} hint={t('普通命令直接执行')}>
                    <Toggle
                      value={snap.settings.autoExecute}
                      onChange={(v) => void window.nexLite.updateSettings({ autoExecute: v }).then(setSnap)}
                    />
                  </SettingsRow>
                      <SettingsRow label={t('工作目录')} hint={t('WebAgent 默认 workspace，留空用 Nexus 默认')}>
                    <input
                      className="w-[260px]"
                      placeholder={t('如 D:\\nexbr-workspace')}
                      defaultValue={snap.settings.workspaceDir}
                      onBlur={(e) =>
                        void window.nexLite.updateSettings({ workspaceDir: e.target.value.trim() }).then(setSnap)
                      }
                    />
                      </SettingsRow>
                  <SettingsRow label={t('Nexus 专属 MCP 路径')} hint={t('插件设置中心同项，留空用默认')}>
                    <input className="w-[260px]" placeholder={t('如 D:\\nexbr-workspace')} defaultValue={snap.settings.exclusiveMcpPath} onBlur={(e) => void window.nexLite.updateSettings({ exclusiveMcpPath: e.target.value.trim() }).then(setSnap)} />
                  </SettingsRow>
                  <SettingsRow label={t('Skill 技能库路径')} hint={t('插件设置中心同项，留空用默认')}>
                    <input className="w-[260px]" placeholder={t('如 D:\\nexbr-workspace')} defaultValue={snap.settings.skillsPath} onBlur={(e) => void window.nexLite.updateSettings({ skillsPath: e.target.value.trim() }).then(setSnap)} />
                  </SettingsRow>
                  <SettingsRow label={t('界面语言')} hint={t('WebAgent 注入层语言')}>
                    <select value={snap.settings.language} onChange={(e) => void window.nexLite.updateSettings({ language: e.target.value as typeof snap.settings.language }).then(setSnap)}>
                      <option value="system">{t('跟随系统')}</option>
                      <option value="zh-CN">简体中文</option>
                      <option value="en-US">English</option>
                      <option value="ja-JP">日本語</option>
                      <option value="de-DE">Deutsch</option>
                    </select>
                  </SettingsRow>

                  <h3 className="mb-1 mt-6 text-[14px] font-semibold">{t('提示词模板')}</h3>
                  <p className="py-1 text-[12px] leading-5" style={{ color: 'var(--text-tertiary)' }}>
                    {t('左键 webagent 按钮用默认模板，右键选其他模板注入。默认模板是内置精确提示词，不可删不可改。')}
                  </p>
                  {snap.settings.promptTemplates.map((tpl) => (
                    <div key={tpl.id} className="py-3" style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="min-w-0 truncate text-[13px] font-medium">
                          {tpl.name}
                          {tpl.isDefault && (
                            <span className="ml-2 rounded px-1.5 py-0.5 text-[11px]" style={{ background: 'var(--bg-selected)', color: 'var(--text-secondary)' }}>
                              {t('默认 · 不可删')}
                            </span>
                          )}
                        </span>
                        {!tpl.isDefault && (
                          <div className="flex shrink-0 gap-1.5">
                            <button
                              className={btn}
                              style={{ border: '1px solid var(--border-default)', color: 'var(--text-primary)' }}
                              onClick={() => {
                                const el = document.getElementById(`tpl-content-${tpl.id}`) as HTMLTextAreaElement | null;
                                const content = el?.value ?? tpl.content;
                                void window.nexLite.updateSettings({
                                  promptTemplates: snap.settings.promptTemplates.map((x) => (x.id === tpl.id ? { ...x, content } : x))
                                }).then(setSnap);
                              }}
                            >
                              {t('保存')}
                            </button>
                            <button
                              className={btn}
                              style={{ border: '1px solid var(--btn-secondary-border)', color: 'var(--btn-secondary-text)' }}
                              onClick={() => void window.nexLite.updateSettings({
                                promptTemplates: snap.settings.promptTemplates.filter((x) => x.id !== tpl.id)
                              }).then(setSnap)}
                            >
                              {t('删除')}
                            </button>
                          </div>
                        )}
                      </div>
                      <textarea
                        id={`tpl-content-${tpl.id}`}
                        key={`${tpl.id}:${tpl.content.length}`}
                        className="mt-2 w-full"
                        rows={4}
                        defaultValue={tpl.content}
                        disabled={tpl.isDefault}
                        placeholder={t('模板内容（注入到当前网页输入框，不自动发送）')}
                      />
                      {tpl.isDefault && <div className="mt-1 text-[11px]" style={{ color: 'var(--text-tertiary)' }}>{t('内置精确提示词（只读）')}</div>}
                    </div>
                  ))}
                  <div className="flex flex-col gap-1.5 py-3">
                    <input className="w-[220px]" placeholder={t('新模板名称')} value={tplName} onChange={(e) => setTplName(e.target.value)} />
                    <textarea className="w-full" rows={3} placeholder={t('新模板内容')} value={tplContent} onChange={(e) => setTplContent(e.target.value)} />
                    <div>
                      <button
                        className={`${btn} font-medium`}
                        style={{ background: 'var(--btn-primary-bg)', color: 'var(--btn-primary-text)' }}
                        onClick={() => {
                          const name = tplName.trim();
                          const content = tplContent;
                          if (!name || !content.trim()) return;
                          const id = `tpl-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
                          void window.nexLite.updateSettings({
                            promptTemplates: [...snap.settings.promptTemplates, { id, name: name.slice(0, 30), content }]
                          }).then((s) => { setSnap(s); setTplName(''); setTplContent(''); });
                        }}
                      >
                        {t('添加模板')}
                      </button>
                    </div>
                  </div>
                  <details id="settings-webagent" className="mt-6">
                    <summary className="cursor-pointer text-[14px] font-semibold">{t('WebAgent 高级')}</summary>
                    <SettingsRow label={t('限流自动重试')} hint={t('rate limit 冷却重试')}><Toggle value={snap.settings.autoRetry} onChange={(v) => void window.nexLite.updateSettings({ autoRetry: v }).then(setSnap)} /></SettingsRow>
                    <SettingsRow label={t('安全审核模式')} hint={t('追加审核备注不覆盖')}><Toggle value={snap.settings.reviewSafeMode} onChange={(v) => void window.nexLite.updateSettings({ reviewSafeMode: v }).then(setSnap)} /></SettingsRow>
                    <SettingsRow label={t('折叠执行过程')} hint={t('工具过程默认折叠')}><Toggle value={snap.settings.foldProcess} onChange={(v) => void window.nexLite.updateSettings({ foldProcess: v }).then(setSnap)} /></SettingsRow>
                    <SettingsRow label={t('发送延迟(秒)')} hint="0.5–10"><input className="w-[72px]" type="number" min={0} max={5} step={0.5} defaultValue={snap.settings.sendDelay} onBlur={(e) => void window.nexLite.updateSettings({ sendDelay: Math.min(5, Math.max(0, Number(e.target.value) || 0)) }).then(setSnap)} /></SettingsRow>
                  </details>
                  <h3 className="mb-1 mt-6 text-[14px] font-semibold">{t('添加平台')}</h3>
                  <div className="flex flex-wrap gap-1.5 py-2">
                    {ADDABLE().map((a) => {
                      const exists = snap.providers.some((pp) => pp.id === a.id);
                      return (
                        <button key={a.id} className={btn} style={{ border: '1px solid var(--border-default)', color: exists ? 'var(--text-tertiary)' : 'var(--text-primary)' }} onClick={() => void window.nexLite.addBuiltinProvider(a.id).then((s) => { setSnap(s); setShowSettings(false); })}>
                          {exists ? t("${a.name}（已添加）", a.name) : `+ ${a.name}`}
                        </button>
                      );
                    })}
                  </div>
                  <h3 className="mb-1 mt-6 text-[14px] font-semibold">{t('快捷键')}</h3>
                  {(Object.keys(SHORTCUT_LABELS()) as ShortcutAction[]).map((action) => (
                    <SettingsRow key={action} label={SHORTCUT_LABELS()[action]} hint={recording === action ? t('按下新组合键，Esc 取消') : t('点击右侧录制')}>
                      <button className={btn} style={{ border: '1px solid var(--border-default)', color: 'var(--text-primary)', minWidth: 120 }} onClick={() => { setShortcutMsg(''); setRecording(action); }}>
                        {recording === action ? t('录制中…') : snap.settings.shortcuts[action]}
                      </button>
                    </SettingsRow>
                  ))}
                  <div className="flex items-center gap-2 py-2">
                    <button className={btn} style={{ border: '1px solid var(--border-default)', color: 'var(--text-secondary)' }} onClick={() => void window.nexLite.updateSettings({ shortcuts: { ...DEFAULT_SHORTCUTS } }).then(setSnap)}>{t('恢复默认快捷键')}</button>
                    <span className="text-[12px]" style={{ color: 'var(--warning)' }}>{shortcutMsg}</span>
                    <span className="text-[12px]" style={{ color: 'var(--text-tertiary)' }}>{t('Alt+1..8 跳槽位（固定）')}</span>
                  </div>
                  <h3 className="mb-1 mt-6 text-[14px] font-semibold">{t('自定义网址')}</h3>
                  {snap.providers.filter((p) => !p.builtin).map((p) => (
                    <div key={p.id} className="flex items-center justify-between gap-2 py-2" style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                      <div className="min-w-0">
                        <div className="truncate text-[13px] font-medium">{t(p.shortName)}</div>
                        <div className="truncate text-[12px]" style={{ color: 'var(--text-tertiary)' }}>{p.url}</div>
                      </div>
                      <button
                        className={btn}
                        style={{ border: '1px solid var(--btn-secondary-border)', color: 'var(--btn-secondary-text)' }}
                        onClick={() => void window.nexLite.removeCustomProvider(p.id).then(setSnap)}
                      >
                        {t('删除')}
                      </button>
                    </div>
                  ))}
                  <div className="flex gap-1.5 py-3">
                    <input className="w-[140px]" placeholder={t('名称，如 Kimi')} value={customName} onChange={(e) => setCustomName(e.target.value)} />
                    <input className="flex-1" placeholder={t('网址，如 kimi.moonshot.cn')} value={customUrl} onChange={(e) => setCustomUrl(e.target.value)} />
                    <button
                      className={`${btn} font-medium`}
                      style={{ background: 'var(--btn-primary-bg)', color: 'var(--btn-primary-text)' }}
                      onClick={() => {
                        if (!customUrl.trim()) return;
                        void window.nexLite.addCustomProvider(customName.trim() || customUrl.trim(), customUrl.trim()).then((s) => {
                          setSnap(s);
                          setCustomName('');
                          setCustomUrl('');
                          setShowSettings(false);
                        });
                      }}
                    >
                      {t('添加')}
                    </button>
                  </div>

                  <h3 className="mb-1 mt-6 text-[14px] font-semibold">{t('连接状态')}</h3>
                  <div className="py-1 text-[12px] leading-6" style={{ color: 'var(--text-secondary)' }}>
                    <div>{t('Nexus 桥 8787：')}{snap.nexusOnline ? t('在线') : t('离线')}</div>
                    <div>WebAgent Bridge 18080：{snap.coreOnline ? t('在线') : t('离线')}</div>
                    <div>{t('Nexbr 桥 {0}：', snap.bridge.port)}{snap.bridge.listening ? t('监听中') : snap.bridge.occupied ? t('被占用（关掉旧 Nex）') : snap.bridge.error || t('未监听')}</div>
                    <div>{t('当前槽位注入：')}{snap.exec.tool === 'WebAgent 已注入' ? t('已注入') : snap.settings.webagentEnabled ? t('待注入/不支持该平台') : t('已关闭')}</div>
                    <button className="underline" onClick={() => void window.nexLite.retestDiag().then(setSnap)}>{t('重测')}</button>
                  </div>
                  <p className="mt-4 text-[12px] leading-5" style={{ color: 'var(--text-tertiary)' }}>
                    {t('改 WebAgent 相关设置后，刷新当前网页（工具栏刷新按钮）生效。')}
                  </p>
                </div>
              </div>
            )}
          </div>

        </main>
        {/* Right panel only (nothing else); toolbar at panel bottom. Closed: no bottom strip (toast segment only while visible). */}
        <div
          className="shrink-0 overflow-hidden transition-[width] duration-200 ease-out"
          style={{ width: panelOpen ? 300 : 0 }}
        >
          <div
            className="flex h-full w-[300px] flex-col"
            style={{ background: 'var(--bg-sidebar)', borderLeft: panelOpen ? '1px solid var(--border-subtle)' : 'none' }}
          >
            <aside data-nexbr-right-panel className="flex min-h-0 flex-1 flex-col overflow-hidden">
              <div className="flex h-11 shrink-0 items-center justify-between px-3" style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                <span className="text-[13px] font-semibold">webagent</span>
                <button className={iconBtn} style={{ color: 'var(--text-secondary)' }} title={t('收起右面板')} onClick={togglePanel}>
                  <PanelRightClose size={16} />
                </button>
              </div>
              <div data-nexbr-switches className="min-h-0 flex-1 overflow-y-auto px-3 pb-3" style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                <SettingsRow label={t('提示词注入')} hint={t('关则禁止注入')}><Toggle value={snap.settings.promptInjectEnabled} onChange={(v) => void window.nexLite.updateSettings({ promptInjectEnabled: v }).then(setSnap)} /></SettingsRow>
                <SettingsRow label={t('自动执行')} hint={t('开：直接执行 · 关：卡片待确认')}><Toggle value={snap.settings.autoExecute} onChange={(v) => void window.nexLite.updateSettings({ autoExecute: v }).then(setSnap)} /></SettingsRow>
                <SettingsRow label={t('静默记忆')} hint={t('隐藏 memory_set 代码块')}><Toggle value={snap.settings.silentMemory} onChange={(v) => void window.nexLite.updateSettings({ silentMemory: v }).then(setSnap)} /></SettingsRow>
                <SettingsRow label={t('数据脱敏')} hint={t('遮蔽 key/token/路径')}><Toggle value={snap.settings.desensitization} onChange={(v) => void window.nexLite.updateSettings({ desensitization: v }).then(setSnap)} /></SettingsRow>
                <SettingsRow label={t('安全润色')} hint={t('仅追加批注，不覆盖原文')}><Toggle value={snap.settings.reviewSafeMode} onChange={(v) => void window.nexLite.updateSettings({ reviewSafeMode: v }).then(setSnap)} /></SettingsRow>
                <SettingsRow label={t('限流冷却恢复')} hint={t('限流时自动冷却重试')}><Toggle value={snap.settings.autoRetry} onChange={(v) => void window.nexLite.updateSettings({ autoRetry: v }).then(setSnap)} /></SettingsRow>
              <SettingsRow label={t('每条消息附带协议提醒')} hint={t('防止后续对话忘记人机模式')}><Toggle value={snap.settings.protocolReminder} onChange={(v) => void window.nexLite.updateSettings({ protocolReminder: v }).then(setSnap)} /></SettingsRow>
                <SettingsRow label={t('回填延迟缓冲')} hint={t('回填结果前等待秒数')}>
                  <span className="flex items-center gap-2">
                    <input type="range" min={0} max={5} step={0.5} value={snap.settings.sendDelay} className="w-[104px] nexbr-range" onChange={(e) => void window.nexLite.updateSettings({ sendDelay: Number(e.target.value) }).then(setSnap)} />
                    <span className="w-[36px] text-right text-[12px] tabular-nums">{snap.settings.sendDelay.toFixed(1)}s</span>
                  </span>
                </SettingsRow>
                <SettingsRow label={t('连续自动调用上限')} hint={t('达到轮数自动熔断')}>
                  <span className="flex items-center gap-2">
                    <input type="range" min={1} max={100} step={1} value={snap.settings.maxSteps} className="w-[104px] nexbr-range" onChange={(e) => void window.nexLite.updateSettings({ maxSteps: Number(e.target.value) }).then(setSnap)} />
                    <span className="w-[36px] text-right text-[12px] tabular-nums">{snap.settings.maxSteps} {t('轮')}</span>
                  </span>
                </SettingsRow>
                <SettingsRow label={t('危险操作确认')} hint={t('删除/推送等先确认')}><Toggle value={snap.settings.confirmDangerous} onChange={(v) => void window.nexLite.updateSettings({ confirmDangerous: v }).then(setSnap)} /></SettingsRow>
</div>
              <div data-nexbr-exec-panel className="shrink-0 px-3 pb-3 pt-3">
{(() => {
                  const cards = snap.execCards || [];
                  const pending = cards.filter((c) => c.state === 'confirm').length;
                  const clearable = cards.some((c) => c.state === 'done' || c.state === 'failed' || c.state === 'rejected');
                  return (
                  <div data-nexbr-exec-panel className="mt-2 flex flex-col overflow-hidden rounded-lg" style={{ border: '1px solid var(--border-subtle)', background: 'var(--bg-surface)' }}>
                    <div className="flex h-9 shrink-0 items-center justify-between gap-2 px-2.5" style={{ borderBottom: execPanelOpen ? '1px solid var(--border-subtle)' : 'none' }}>
                      <span className="flex min-w-0 items-center text-[12px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                        {t('AI 请求执行工具')}
                        {pending > 0 && <span data-nexbr-pending-badge className="ml-2 shrink-0 rounded-full px-1.5 py-0.5 text-[11px]" style={{ background: 'var(--warning)', color: 'var(--btn-primary-text)' }}>{t('{0} 待确认', pending)}</span>}
                      </span>
                      <span className="flex shrink-0 items-center gap-1">
                        <button
                          className="flex h-7 w-7 items-center justify-center rounded-md"
                          style={{ color: clearable ? 'var(--text-secondary)' : 'var(--text-tertiary)', opacity: clearable ? 1 : 0.4 }}
                          title={t('清理已完成/失败/已拒绝卡片（待确认保留）')}
                          disabled={!clearable}
                          onClick={() => void window.nexLite.clearExecCards()}
                        >
                          <Trash2 size={14} />
                        </button>
                        <button
                          className="flex h-7 items-center rounded-md px-1.5 text-[11px]"
                          style={{ color: 'var(--text-secondary)' }}
                          title={execPanelOpen ? t('折叠执行卡片面板') : t('展开执行卡片面板')}
                          onClick={() => { setExecPanelOpen((v) => !v); if (!execPanelOpen) requestAnimationFrame(() => { if (execListRef.current) execListRef.current.scrollTop = 0; }); }}
                        >
                          {execPanelOpen ? t('折叠') : t('展开')}
                        </button>
                      </span>
                    </div>
                    {execPanelOpen && (
                      <div ref={execListRef} data-nexbr-exec-cards className="space-y-2 overflow-y-auto p-2" style={{ height: cards.length === 0 ? '48px' : 'min(180px, 24vh)' }}>
                        {cards.length === 0 && <div className="flex h-full items-center justify-center text-[12px]" style={{ color: 'var(--text-tertiary)' }}>{t('暂无执行记录')}</div>}
    {(snap.execCards || []).slice(0, 20).map((card) => (
                          <div key={card.id} className="rounded-lg p-2.5 text-[12px]" style={{ background: 'var(--bg-surface-raised)', border: '1px solid var(--border-subtle)' }}>
                            <div className="flex items-center justify-between gap-2">
                              <span className="min-w-0 truncate font-medium">{card.tool}</span>
                              <span className="shrink-0" style={{ color: card.state === 'confirm' ? 'var(--warning)' : card.state === 'failed' || card.state === 'rejected' ? 'var(--danger, #e5484d)' : 'var(--text-tertiary)' }}>
                                {card.state === 'confirm' ? t('待确认') : card.state === 'running' ? t('执行中') : card.state === 'done' ? t('已完成') : card.state === 'rejected' ? t('已拒绝') : t('失败')}
                              </span>
                            </div>
                            {card.argsSummary && <div className="mt-1 break-all font-mono text-[11px] leading-4" style={{ color: 'var(--text-tertiary)' }}>{card.argsSummary}</div>}
                            {card.resultSummary && <div className="mt-1 break-all text-[11px] leading-4" style={{ color: 'var(--text-tertiary)' }}>{card.resultSummary}</div>}
                            {card.state === 'confirm' && (
                              <div className="mt-2 flex gap-2">
                                <button className="flex-1 rounded-md py-1.5 text-[12px] font-medium" style={{ background: 'var(--btn-primary-bg)', color: 'var(--btn-primary-text)' }} onClick={() => { void window.nexLite.respondExecConfirm(card.id, true); setConfirmReq((c) => (c && c.id === card.id ? null : c)); }}>{t('执行')}</button>
                                <button className="flex-1 rounded-md py-1.5 text-[12px]" style={{ border: '1px solid var(--border-default)', color: 'var(--text-secondary)' }} onClick={() => { void window.nexLite.respondExecConfirm(card.id, false); setConfirmReq((c) => (c && c.id === card.id ? null : c)); }}>{t('拒绝')}</button>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  );
                })()}
                </div>
            <div data-nexbr-about className="shrink-0 px-3" style={{ borderTop: '1px solid var(--border-subtle)' }}>
                  <button
                    className="flex w-full items-center justify-between py-2.5 text-left text-[13px] font-medium"
                    style={{ color: 'var(--text-secondary)' }}
                    onClick={() => setAboutOpen((v) => !v)}
                  >
                    <span>{t('关于 Nexbr')}</span>
                    <span className="text-[11px]">{aboutOpen ? t('收起') : t('展开')}</span>
                  </button>
                  {aboutOpen && (
                    <div className="pb-3 text-[12px] leading-5" style={{ color: 'var(--text-tertiary)' }}>
                      <p>{t('Nexbr 是为多开网页 AI 准备的，具备 WebAgent 全部能力。每个窗口/槽位独立隔离，拥有独立登录态，可同时登录多个平台与账号。')}</p>
                      <p className="mt-2">{t('GPT、Gemini 通过 MCP 方式接入 Nexus；其余网页 AI（DeepSeek、Google AI Studio、Kimi、通义千问 Qwen、Z.ai、Duck.ai、Claude、豆包等）通过 WebAgent 注入方式接入，让网页 AI 经 Nexus 执行本地命令。')}</p>
                      <p className="mt-2">{t('也支持添加自定义网址，并可用真实浏览器模式嵌入打开（适合 Google 登录）。')}</p>
                    </div>
                  )}
                </div>
            </aside>
            {panelOpen && toolbar}
          </div>
        </div>
      </div>

      {toast}
      {/* Ctrl+K slot search overlay */}
      {showSearch && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh]"
          style={{ background: 'rgba(0,0,0,0.45)' }}
          onClick={() => setShowSearch(false)}
        >
          <div
            className="w-[540px] max-w-[92vw] overflow-hidden rounded-xl shadow-2xl"
            style={{ background: 'var(--bg-surface-raised)', border: '1px solid var(--border-default)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <input
              autoFocus
              className="w-full border-0 px-4 py-3 text-[14px]"
              style={{ background: 'transparent', border: 'none', borderBottom: '1px solid var(--border-subtle)', borderRadius: 0 }}
              placeholder={t('搜索平台 / 账号名，Enter 直达，Esc 关闭')}
              value={searchQuery}
              onChange={(e) => { setSearchQuery(e.target.value); setSearchIndex(0); }}
              onKeyDown={(e) => {
                if (e.key === 'Escape') { e.preventDefault(); setShowSearch(false); }
                else if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  setSearchIndex((i) => Math.min(searchItems.length - 1, i + 1));
                } else if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  setSearchIndex((i) => Math.max(0, i - 1));
                } else if (e.key === 'Enter') {
                  e.preventDefault();
                  const item = searchItems[Math.min(searchIndex, searchItems.length - 1)];
                  if (item) {
                    setShowSearch(false);
                    setOpenProviderId(item.provider.id);
                    setSelection({ type: 'slot', id: item.slot.id, source: 'sidebar' });
                    void window.nexLite.selectAccount(item.slot.id).then(setSnap);
                  }
                }
              }}
            />
            <div className="max-h-[320px] overflow-y-auto p-1" onContextMenu={(e) => e.preventDefault()}>
              {searchItems.length === 0 && (
                <div className="px-3 py-4 text-[12px]" style={{ color: 'var(--text-tertiary)' }}>{t('无匹配槽位')}</div>
              )}
              {searchItems.map((item, i) => {
                const st = slotStatusOf(snap, item.slot.id);
                return (
                  <button
                    key={item.slot.id}
                    className={`${btn} w-full justify-start gap-2 px-3 py-2`}
                    style={{ background: i === searchIndex ? 'var(--bg-selected)' : 'transparent', color: 'var(--text-primary)' }}
                    onMouseEnter={() => setSearchIndex(i)}
                    onClick={() => {
                      setShowSearch(false);
                      setOpenProviderId(item.provider.id);
                      setSelection({ type: 'slot', id: item.slot.id, source: 'sidebar' });
                      void window.nexLite.selectAccount(item.slot.id).then(setSnap);
                    }}
                  >
                    <StatusDot kind={st} />
                    <span className="truncate text-[13px]">{t(item.provider.shortName)} · #{item.slot.slotIndex} {item.slot.label}</span>
                    <span className="ml-auto shrink-0 text-[11px]" style={{ color: 'var(--text-tertiary)' }}>{SLOT_STATUS_META()[st].label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ? shortcut help overlay */}
      {showHelp && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center"
          style={{ background: 'rgba(0,0,0,0.45)' }}
          onClick={() => setShowHelp(false)}
        >
          <div
            className="w-[420px] max-w-[92vw] rounded-xl p-4 shadow-2xl"
            style={{ background: 'var(--bg-surface-raised)', border: '1px solid var(--border-default)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[14px] font-semibold">{t('快捷键')}</span>
              <button className={iconBtn} style={{ color: 'var(--text-secondary)' }} onClick={() => setShowHelp(false)} title={t('关闭 (Esc)')}><X size={15} /></button>
            </div>
            {(Object.keys(SHORTCUT_LABELS()) as ShortcutAction[]).map((a) => (
              <div key={a} className="flex items-center justify-between py-1.5 text-[12px]" style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                <span style={{ color: 'var(--text-secondary)' }}>{SHORTCUT_LABELS()[a]}</span>
                <span className="rounded px-1.5 py-0.5 font-mono text-[11px]" style={{ background: 'var(--bg-selected)', color: 'var(--text-primary)' }}>{snap.settings.shortcuts[a]}</span>
              </div>
            ))}
            <div className="flex items-center justify-between py-1.5 text-[12px]" style={{ borderBottom: '1px solid var(--border-subtle)' }}>
              <span style={{ color: 'var(--text-secondary)' }}>{t('按编号跳槽位（固定）')}</span>
              <span className="rounded px-1.5 py-0.5 font-mono text-[11px]" style={{ background: 'var(--bg-selected)', color: 'var(--text-primary)' }}>Alt+1..8</span>
            </div>
            <div className="flex items-center justify-between py-1.5 text-[12px]">
              <span style={{ color: 'var(--text-secondary)' }}>{t('快捷键提示（本浮层）')}</span>
              <span className="rounded px-1.5 py-0.5 font-mono text-[11px]" style={{ background: 'var(--bg-selected)', color: 'var(--text-primary)' }}>?</span>
            </div>
            <div className="pt-2 text-[11px]" style={{ color: 'var(--text-tertiary)' }}>{t('设置里可改每个快捷键；Esc 关闭本浮层。')}</div>
          </div>
        </div>
      )}

      {/* Slot context menu */}
      {slotMenu && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setSlotMenu(null)} onContextMenu={(e) => { e.preventDefault(); setSlotMenu(null); }} />
          <div
            className="fixed z-50 min-w-[150px] rounded-lg p-1 shadow-lg"
            style={{
              left: Math.min(slotMenu.x, window.innerWidth - 170),
              top: Math.min(slotMenu.y, window.innerHeight - 140),
              background: 'var(--bg-surface-raised)',
              border: '1px solid var(--border-default)'
            }}
          >
            <button className={`${btn} w-full justify-start`} onClick={() => void cloneSlotNow(slotMenu.slotId)}>{t('克隆槽位')}</button>
            <button
              className={`${btn} w-full justify-start`}
              onClick={() => {
                const slot = snap.accounts.find((a) => a.id === slotMenu.slotId);
                setSlotMenu(null);
                if (!slot) return;
                if (snap.settings.sidebarCollapsed) void window.nexLite.updateSettings({ sidebarCollapsed: false }).then(setSnap);
                setSelection({ type: 'slot', id: slot.id, source: 'sidebar' });
                setOpenProviderId(slot.providerId);
                setRenamingId(slot.id);
                setRenameText(slot.label);
              }}
            >
              {t('重命名')}
            </button>
            <button
              className={`${btn} w-full justify-start`}
              style={{ color: 'var(--danger)' }}
              onClick={() => {
                const id = slotMenu.slotId;
                setSlotMenu(null);
                void window.nexLite.removeAccountSlot(id).then(setSnap);
              }}
            >
              {t('删除槽位')}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

function SettingsRow({
  label,
  hint,
  children
}: {
  label: string;
  hint: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className="flex items-center justify-between gap-4 py-3"
      style={{ borderBottom: '1px solid var(--border-subtle)' }}
    >
      <div>
        <div className="text-[13px] font-medium">{label}</div>
        <div className="mt-0.5 text-[12px]" style={{ color: 'var(--text-tertiary)' }}>
          {hint}
        </div>
      </div>
      {children}
    </div>
  );
}

function Toggle({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      className="no-drag relative h-6 w-11 shrink-0 rounded-full transition-colors"
      style={{ background: value ? 'var(--btn-primary-bg)' : 'var(--bg-selected)', border: '1px solid var(--border-default)', boxShadow: 'inset 0 1px 2px rgba(0,0,0,.25)' }}
      onClick={() => onChange(!value)}
    >
      <span
        className="absolute top-1/2 h-4 w-4 -translate-y-1/2 rounded-full transition-all"
        style={{
          left: value ? 24 : 4,
          background: value ? 'var(--btn-primary-text)' : 'var(--text-tertiary)', boxShadow: '0 1px 3px rgba(0,0,0,.35)'
        }}
      />
    </button>
  );
}
