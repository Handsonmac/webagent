import { app, screen, type BrowserWindow } from 'electron';
import { spawn, spawnSync, type ChildProcessWithoutNullStreams } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import type { WebViewBounds } from '../src/types';

interface PendingCall {
  resolve: (val: any) => void;
  reject: (err: Error) => void;
}

interface HostedChromeWindow {
  hwnd: number;
  pid: number;
}

export class NativeChromeHost {
  private worker: ChildProcessWithoutNullStreams | null = null;
  private nextId = 1;
  private pending = new Map<number, PendingCall>();
  private windows = new Map<string, HostedChromeWindow>();
  private boundsInFlight = false;
  private boundsQueued: { accountId: string; mainWindow: BrowserWindow; dipBounds: WebViewBounds } | null = null;

  start(): void {
    if (process.platform !== 'win32') return; // win-host.ps1 embedding is Windows-only; mac/linux use standalone launch
    if (this.worker) return;
    const scriptPath = app.isPackaged
      ? path.join(process.resourcesPath, 'win-host.ps1')
      : path.join(__dirname, '..', '..', 'electron', 'win-host.ps1');

    this.worker = spawn(
      'powershell',
      ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', scriptPath],
      { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true }
    );

    const rl = readline.createInterface({ input: this.worker.stdout, crlfDelay: Infinity });
    rl.on('line', (line) => {
      if (!line.trim()) return;
      try {
        const msg = JSON.parse(line) as { id: number; ok: boolean; error?: string };
        const req = this.pending.get(msg.id);
        if (req) {
          this.pending.delete(msg.id);
          req.resolve(msg);
        }
      } catch {
        // ignore
      }
    });

    this.worker.stderr.on('data', (d) => console.error('[nexbr] win-host stderr:', String(d).trim()));
    this.worker.on('error', (e) => {
      console.error('[nexbr] win-host spawn error:', e);
      for (const req of this.pending.values()) req.reject(e);
      this.pending.clear();
      this.worker = null;
    });
    this.worker.on('exit', () => {
      for (const req of this.pending.values()) {
        req.reject(new Error('win-host exited'));
      }
      this.pending.clear();
      this.worker = null;
    });
  }

  private call<T = any>(payload: Record<string, unknown>): Promise<T> {
    if (!this.worker) this.start();
    if (!this.worker) return Promise.reject(new Error('win-host unavailable'));
    const id = this.nextId++;
    // Never hang forever: a stuck win-host used to make the globe button
    // look dead (no window, no error). Time out and restart the worker.
    const timeoutMs = payload.cmd === 'launch' ? 35000 : 6000;
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        console.error('[nexbr] win-host call timed out:', payload.cmd);
        try { this.worker?.kill(); } catch { /* ignore */ }
        this.worker = null;
        reject(new Error(`win-host ${String(payload.cmd)} timed out`));
      }, timeoutMs);
      this.pending.set(id, {
        resolve: (v) => { clearTimeout(timer); resolve(v); },
        reject: (e) => { clearTimeout(timer); reject(e); }
      });
      this.worker!.stdin.write(JSON.stringify({ id, ...payload }) + '\n', (err) => {
        if (err) { this.pending.delete(id); clearTimeout(timer); reject(err); }
      });
    });
  }

  findSystemBrowser(): { name: string; exe: string } | null {
    const envExe = process.env.NEXBR_BROWSER_EXE;
    if (envExe && fs.existsSync(envExe)) return { name: 'Chrome', exe: envExe };
    const localAppData = process.env.LOCALAPPDATA || '';
    const extra = localAppData ? [{ name: 'Chrome', exe: `${localAppData}\\Google\\Chrome\\Application\\chrome.exe` }] : [];
    const platformCandidates =
      process.platform === 'darwin'
        ? [
            { name: 'Chrome', exe: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' },
            { name: 'Edge', exe: '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge' },
            { name: 'Chromium', exe: '/Applications/Chromium.app/Contents/MacOS/Chromium' },
            { name: 'Brave', exe: '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser' }
          ]
        : process.platform === 'linux'
          ? [
              { name: 'Chrome', exe: '/usr/bin/google-chrome' },
              { name: 'Chrome', exe: '/usr/bin/google-chrome-stable' },
              { name: 'Chromium', exe: '/usr/bin/chromium' },
              { name: 'Chromium', exe: '/usr/bin/chromium-browser' },
              { name: 'Edge', exe: '/usr/bin/microsoft-edge' },
              { name: 'Brave', exe: '/usr/bin/brave-browser' }
            ]
          : [
              { name: 'Chrome', exe: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe' },
              { name: 'Chrome', exe: 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe' },
              { name: 'Edge', exe: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe' },
              { name: 'Edge', exe: 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe' }
            ];
    const candidates = [...extra, ...platformCandidates];
    const found = candidates.find((c) => c.exe && fs.existsSync(c.exe)) || null;
    if (!found) console.error('[nexbr] no system browser found, checked:', candidates.map((c) => `${c.exe}=${fs.existsSync(c.exe)}`).join(' '));
    return found;
  }

  private getScreenRect(mainWindow: BrowserWindow, dipBounds: WebViewBounds) {
    const contentBounds = mainWindow.getContentBounds();
    // Clamp to the host content area so Chrome can never cover the
    // toolbar/sidebars or extend past the Nexbr window.
    const localX = Math.min(Math.max(0, dipBounds.x), Math.max(0, contentBounds.width - 1));
    const localY = Math.min(Math.max(0, dipBounds.y), Math.max(0, contentBounds.height - 1));
    const absDip = {
      x: Math.round(contentBounds.x + localX),
      y: Math.round(contentBounds.y + localY),
      width: Math.max(1, Math.round(Math.min(dipBounds.width, contentBounds.width - localX))),
      height: Math.max(1, Math.round(Math.min(dipBounds.height, contentBounds.height - localY)))
    };
    return screen.dipToScreenRect(mainWindow, absDip);
  }

  private getOwnerHwnd(mainWindow: BrowserWindow): number {
    const buf = mainWindow.getNativeWindowHandle();
    return buf.length >= 8 ? Number(buf.readBigUInt64LE(0)) : buf.readUInt32LE(0);
  }

  /** 程序退出时同步清理自己托管的浏览器：先优雅关闭，仍存活的再强制结束，避免遗留孤儿进程占用配置目录。 */
  killAllSync(): void {
    const pids = Array.from(new Set(Array.from(this.windows.values()).map((w) => w.pid))).filter((p) => p > 0);
    if (pids.length === 0) return;
    const isAlive = (pid: number): boolean => {
      try {
        process.kill(pid, 0);
        return true;
      } catch {
        return false;
      }
    };
    for (const pid of pids) {
      try {
        process.platform === 'win32' ? spawnSync('taskkill', ['/PID', String(pid), '/T'], { windowsHide: true, timeout: 3000 }) : process.kill(pid, 'SIGTERM');
      } catch {
        // ignore
      }
    }
    const sleeper = new Int32Array(new SharedArrayBuffer(4));
    const deadline = Date.now() + 1500;
    while (Date.now() < deadline && pids.some(isAlive)) {
      Atomics.wait(sleeper, 0, 0, 100);
    }
    for (const pid of pids.filter(isAlive)) {
      try {
        process.platform === 'win32' ? spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { windowsHide: true, timeout: 3000 }) : process.kill(pid, 'SIGTERM');
      } catch {
        // ignore
      }
    }
    this.windows.clear();
  }

  hasWindow(accountId: string): boolean {
    return this.windows.has(accountId);
  }

  async ensureAndAttach(
    accountId: string,
    partition: string,
    url: string,
    proxyRules: string | undefined,
    mainWindow: BrowserWindow,
    dipBounds: WebViewBounds
  ): Promise<{ ok: boolean; browser?: string; error?: string }> {
    if (process.platform !== 'win32') {
      return this.launchStandalone(accountId, partition, url, proxyRules);
    }
    const rect = this.getScreenRect(mainWindow, dipBounds);
    const existing = this.windows.get(accountId);
    if (existing) {
      const res = await this.call<{ ok: boolean; dead?: boolean }>({
        cmd: 'setBounds',
        hwnd: existing.hwnd,
        x: rect.x,
        y: rect.y,
        w: rect.width,
        h: rect.height
      });
      if (res.ok) return { ok: true };
      this.windows.delete(accountId);
    }

    const browser = this.findSystemBrowser();
    if (!browser) {
      return { ok: false, error: '未检测到系统安装的 Chrome 或 Edge 浏览器' };
    }

    const safeDirName = partition.replace(/[^a-zA-Z0-9_-]/g, '_');
    const profileDir = path.join(app.getPath('userData'), 'system-profiles', safeDirName);
    fs.mkdirSync(profileDir, { recursive: true });

    const args = [
      `--user-data-dir=${profileDir}`,
      `--app=${url}`,
      '--window-position=-32000,-32000',
      `--window-size=${rect.width},${rect.height}`,
      '--force-webrtc-ip-handling-policy=disable_non_proxied_udp',
      '--no-first-run',
      '--disable-background-mode',
      '--no-default-browser-check'
    ];
    if (proxyRules && proxyRules.trim()) {
      args.push(`--proxy-server=${proxyRules.trim()}`);
    }

    const res = await this.call<{ ok: boolean; pid?: number; hwnd?: number; error?: string }>({
      cmd: 'launch',
      exe: browser.exe,
      args,
      ownerHwnd: this.getOwnerHwnd(mainWindow),
      x: rect.x,
      y: rect.y,
      w: rect.width,
      h: rect.height
    });

    if (!res.ok || !res.hwnd) {
      return { ok: false, error: res.error || '启动内嵌浏览器窗口失败' };
    }

    this.windows.set(accountId, { hwnd: res.hwnd, pid: res.pid || 0 });
    return { ok: true, browser: browser.name };
  }


  /** macOS/Linux degradation: no HWND embedding; launch the system browser
   * as a standalone app window with its own profile dir per slot. */
  private async launchStandalone(
    accountId: string,
    partition: string,
    url: string,
    proxyRules: string | undefined
  ): Promise<{ ok: boolean; browser?: string; error?: string }> {
    const existing = this.windows.get(accountId);
    if (existing && existing.pid > 0) {
      try { process.kill(existing.pid, 0); return { ok: true }; } catch { this.windows.delete(accountId); }
    }
    const browser = this.findSystemBrowser();
    if (!browser) return { ok: false, error: '未找到系统 Chrome/Chromium/Edge，请先安装' };
    const profileDir = path.join(app.getPath('userData'), 'chrome-profiles', partition.replace(/[^a-zA-Z0-9_-]/g, '_'));
    fs.mkdirSync(profileDir, { recursive: true });
    const args = [`--user-data-dir=${profileDir}`, '--no-first-run', '--no-default-browser-check', `--app=${url}`];
    if (proxyRules && proxyRules.trim()) args.push(`--proxy-server=${proxyRules.trim()}`);
    try {
      const child = spawn(browser.exe, args, { detached: true, stdio: 'ignore' });
      child.unref();
      this.windows.set(accountId, { hwnd: 0, pid: child.pid || 0 });
      return { ok: true, browser: browser.name };
    } catch (e) {
      return { ok: false, error: String(e) };
    }
  }

  async setBounds(accountId: string, mainWindow: BrowserWindow, dipBounds: WebViewBounds): Promise<void> {
    if (process.platform !== 'win32') return;
    // Coalesce drag storms: only the latest bounds matter, otherwise the
    // win-host queue lags behind the host window and Chrome trails/floats.
    if (this.boundsInFlight) {
      this.boundsQueued = { accountId, mainWindow, dipBounds };
      return;
    }
    this.boundsInFlight = true;
    try {
      let cur = { accountId, mainWindow, dipBounds };
      for (;;) {
        const win = this.windows.get(cur.accountId);
        if (win && !cur.mainWindow.isDestroyed()) {
          const rect = this.getScreenRect(cur.mainWindow, cur.dipBounds);
          const res = await this.call<{ ok: boolean; dead?: boolean }>({
            cmd: 'setBounds',
            hwnd: win.hwnd,
            x: rect.x,
            y: rect.y,
            w: rect.width,
            h: rect.height
          });
          if (res.dead) this.windows.delete(cur.accountId);
        }
        if (!this.boundsQueued) break;
        cur = this.boundsQueued;
        this.boundsQueued = null;
      }
    } finally {
      this.boundsInFlight = false;
    }
  }

  async hideAllExcept(keepIds: Set<string>): Promise<void> {
    if (process.platform !== 'win32') return;
    for (const [id, win] of this.windows.entries()) {
      if (!keepIds.has(id)) {
        await this.call({ cmd: 'hide', hwnd: win.hwnd }).catch(() => {});
      }
    }
  }

  async closeAccount(accountId: string): Promise<void> {
    const win = this.windows.get(accountId);
    if (!win) return;
    this.windows.delete(accountId);
    await this.call({ cmd: 'close', hwnd: win.hwnd }).catch(() => {});
  }

  async closeAll(): Promise<void> {
    for (const win of this.windows.values()) {
      await this.call({ cmd: 'close', hwnd: win.hwnd }).catch(() => {});
    }
    this.windows.clear();
    if (this.worker) {
      this.worker.kill();
      this.worker = null;
    }
  }
}

