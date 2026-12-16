import { contextBridge, ipcRenderer } from 'electron';
import type { LiteSettings, LiteSnapshot, WebViewBounds } from '../src/types';

const api = {
  getState: (): Promise<LiteSnapshot> => ipcRenderer.invoke('lite:getState'),
  setBounds: (bounds: WebViewBounds): Promise<void> => ipcRenderer.invoke('webview:setBounds', bounds),
  setWebViewVisible: (visible: boolean): Promise<void> => ipcRenderer.invoke('webview:setVisible', visible),
  windowControl: (action: 'minimize' | 'maximize' | 'close'): Promise<void> =>
    ipcRenderer.invoke('window:control', action),
  selectProvider: (providerId: string): Promise<LiteSnapshot> =>
    ipcRenderer.invoke('provider:select', providerId),
  selectAccount: (accountId: string): Promise<LiteSnapshot> =>
    ipcRenderer.invoke('account:select', accountId),
  addAccountSlot: (providerId: string): Promise<LiteSnapshot> =>
    ipcRenderer.invoke('account:addSlot', providerId),
  removeAccountSlot: (accountId: string): Promise<LiteSnapshot> =>
    ipcRenderer.invoke('account:removeSlot', accountId),
  updateAccountLabel: (accountId: string, label: string): Promise<LiteSnapshot> =>
    ipcRenderer.invoke('account:updateLabel', accountId, label),
  updateProviderName: (providerId: string, name: string): Promise<LiteSnapshot> =>
    ipcRenderer.invoke('provider:updateName', providerId, name),
  retestDiag: (): Promise<LiteSnapshot> => ipcRenderer.invoke('diag:retest'),
  toggleChrome: (): Promise<LiteSnapshot> => ipcRenderer.invoke('chrome:toggle'),
  addBuiltinProvider: (providerId: string): Promise<LiteSnapshot> =>
    ipcRenderer.invoke('provider:addBuiltin', providerId),
  addCustomProvider: (name: string, url: string): Promise<LiteSnapshot> =>
    ipcRenderer.invoke('provider:addCustom', name, url),
  removeCustomProvider: (providerId: string): Promise<LiteSnapshot> =>
    ipcRenderer.invoke('provider:removeCustom', providerId),
  navAction: (action: 'back' | 'forward' | 'reload' | 'home'): Promise<void> =>
    ipcRenderer.invoke('webview:nav', action),
  updateSettings: (patch: Partial<LiteSettings>): Promise<LiteSnapshot> =>
    ipcRenderer.invoke('settings:update', patch),
  cloneAccountSlot: (accountId: string): Promise<{ ok: boolean; error?: string; snapshot: LiteSnapshot }> =>
    ipcRenderer.invoke('account:cloneSlot', accountId),
  injectWebAgentPrompt: (templateId?: string): Promise<{ ok: boolean; error?: string }> =>
    ipcRenderer.invoke('webagent:injectPrompt', templateId),
  respondExecConfirm: (id: string, approved: boolean): Promise<void> =>
    ipcRenderer.invoke('webagent:respondConfirm', id, approved),
  clearExecCards: (): Promise<void> => ipcRenderer.invoke('webagent:clearExecCards'),
  onStateChanged: (cb: (snapshot: LiteSnapshot) => void) => {
    const handler = (_evt: unknown, snapshot: LiteSnapshot) => cb(snapshot);
    ipcRenderer.on('lite:stateChanged', handler);
    return () => ipcRenderer.removeListener('lite:stateChanged', handler);
  },
  onExecConfirmRequest: (cb: (payload: { id: string; tool: string; argsSummary: string }) => void) => {
    const handler = (_evt: unknown, payload: { id: string; tool: string; argsSummary: string }) => cb(payload);
    ipcRenderer.on('lite:execConfirmRequest', handler);
    return () => ipcRenderer.removeListener('lite:execConfirmRequest', handler);
  },
  onOpenSlotSearch: (cb: () => void) => {
    const handler = () => cb();
    ipcRenderer.on('lite:openSlotSearch', handler);
    return () => ipcRenderer.removeListener('lite:openSlotSearch', handler);
  },
  onShortcut: (cb: (action: string) => void) => {
    const handler = (_evt: unknown, action: string) => cb(action);
    ipcRenderer.on('lite:shortcut', handler);
    return () => ipcRenderer.removeListener('lite:shortcut', handler);
  },
  setShortcutRecording: (v: boolean): void => { ipcRenderer.send('shortcut:recording', v); }
};

contextBridge.exposeInMainWorld('nexLite', api);
export type NexLiteApi = typeof api;

