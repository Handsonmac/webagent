import { contextBridge, ipcRenderer } from 'electron';

// WebAgent host bridge: page tool requests are forwarded by the main process
// to local Nexus (loopback whitelist enforced in main). Exec status and
// dangerous-operation confirmation report to the Lite bottom status bar.
contextBridge.exposeInMainWorld('__nexusWorkbenchBridge', {
  fetchBridge: (url: string, method: string, headers: Record<string, string>, body: string | null, timeout: number) =>
    ipcRenderer.invoke('webagent:fetchBridge', { url, method, headers, body, timeout }),
  reportExec: (state: string, tool: string, argsSummary?: string, resultSummary?: string) =>
    ipcRenderer.send('webagent:reportExec', { state, tool, argsSummary, resultSummary }),
  confirmExec: (tool: string, argsSummary: string, reason?: string) =>
    ipcRenderer.invoke('webagent:confirmExec', { tool, argsSummary, reason })
});
