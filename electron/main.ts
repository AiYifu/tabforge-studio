import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  protocol,
  screen,
  session,
  shell,
} from 'electron';
import * as fs from 'node:fs/promises';
import * as fsSync from 'node:fs';
import * as path from 'node:path';
import { pathToFileURL } from 'node:url';

const APP_SCHEME = 'tabforge';
const DIST_DIR = path.resolve(__dirname, '../dist');

protocol.registerSchemesAsPrivileged([
  {
    scheme: APP_SCHEME,
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
]);

let mainWindow: BrowserWindow | null = null;
let pendingOpenPath: string | null = null;

function getMimeType(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  const map: Record<string, string> = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.mjs': 'application/javascript; charset=utf-8',
    '.cjs': 'application/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2',
    '.ttf': 'font/ttf',
    '.otf': 'font/otf',
    '.eot': 'application/vnd.ms-fontobject',
    '.sf2': 'application/octet-stream',
    '.sf3': 'application/octet-stream',
    '.wasm': 'application/wasm',
  };
  return map[ext] || 'application/octet-stream';
}

function sendMenuAction(action: string): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('menu:action', action);
  }
}

function buildAppMenu(): void {
  const template: Electron.MenuItemConstructorOptions[] = [
    {
      label: '文件 (File)',
      submenu: [
        { label: '新建曲谱', accelerator: 'CmdOrCtrl+N', click: () => sendMenuAction('file:new') },
        { label: '打开吉他谱 (GP3/GP4/GP5/GPX/GP)...', accelerator: 'CmdOrCtrl+O', click: () => sendMenuAction('file:open') },
        { label: '音频自动扒谱 (Audio to Tab)...', accelerator: 'CmdOrCtrl+Shift+A', click: () => sendMenuAction('audio:transcribe') },
        { type: 'separator' },
        { label: '保存', accelerator: 'CmdOrCtrl+S', click: () => sendMenuAction('file:save') },
        { label: '另存为 Guitar Pro (.gp)...', accelerator: 'CmdOrCtrl+Shift+S', click: () => sendMenuAction('file:export-gp') },
        { label: '导出 Guitar Pro 5 (.gp5)...', click: () => sendMenuAction('file:export-gp5') },
        { label: '导出 MIDI (.mid)...', click: () => sendMenuAction('file:export-midi') },
        { label: '导出 alphaTex (.tex)...', click: () => sendMenuAction('file:export-tex') },
        { label: '导出高清乐谱 PDF...', accelerator: 'CmdOrCtrl+P', click: () => sendMenuAction('file:export-pdf') },
        { type: 'separator' },
        { role: 'quit', label: '退出' },
      ],
    },
    {
      label: '编辑 (Edit)',
      submenu: [
        { label: '撤销', accelerator: 'CmdOrCtrl+Z', click: () => sendMenuAction('edit:undo') },
        { label: '重做', accelerator: 'CmdOrCtrl+Y', click: () => sendMenuAction('edit:redo') },
        { type: 'separator' },
        { label: '复制当前拍', accelerator: 'CmdOrCtrl+C', click: () => sendMenuAction('edit:copy-beat') },
        { label: '粘贴到当前拍', accelerator: 'CmdOrCtrl+V', click: () => sendMenuAction('edit:paste-beat') },
        { label: '复制当前小节', accelerator: 'CmdOrCtrl+Shift+C', click: () => sendMenuAction('edit:copy-bar') },
        { label: '插入新小节', accelerator: 'CmdOrCtrl+Insert', click: () => sendMenuAction('edit:insert-bar') },
        { label: '删除当前小节', accelerator: 'CmdOrCtrl+Shift+Delete', click: () => sendMenuAction('edit:delete-bar') },
      ],
    },
    {
      label: '播放与练习 (Play)',
      submenu: [
        { label: '播放 / 暂停', click: () => sendMenuAction('play:toggle') },
        { label: '停止并回到开头', click: () => sendMenuAction('play:stop') },
        { type: 'separator' },
        { label: '切换节拍器', accelerator: 'F9', click: () => sendMenuAction('play:metronome') },
        { label: '切换预备拍 (Count-In)', accelerator: 'F10', click: () => sendMenuAction('play:countin') },
        { label: '切换区间循环', accelerator: 'F8', click: () => sendMenuAction('play:loop') },
        { label: '打开 / 关闭练习模式', accelerator: 'F6', click: () => sendMenuAction('view:practice') },
      ],
    },
    {
      label: '视图 (View)',
      submenu: [
        { label: '页面排版 (Page)', click: () => sendMenuAction('view:layout-page') },
        { label: '水平卷轴 (Horizontal)', click: () => sendMenuAction('view:layout-horizontal') },
        { type: 'separator' },
        { label: '切换虚拟指板', accelerator: 'F5', click: () => sendMenuAction('view:fretboard') },
        { label: '切换和声与音阶乐理分析', accelerator: 'F4', click: () => sendMenuAction('view:harmony') },
        { label: '切换音轨混音台', accelerator: 'F7', click: () => sendMenuAction('view:tracks') },
        { label: '切换曲谱信息检视器', click: () => sendMenuAction('view:inspector') },
        { type: 'separator' },
        { label: '放大界面字体 (A+)', accelerator: 'CmdOrCtrl+Shift+=', click: () => sendMenuAction('view:font-in') },
        { label: '缩小界面字体 (A-)', accelerator: 'CmdOrCtrl+Shift+-', click: () => sendMenuAction('view:font-out') },
        { label: '重置界面字体 (100%)', accelerator: 'CmdOrCtrl+Shift+0', click: () => sendMenuAction('view:font-reset') },
        { type: 'separator' },
        { label: '放大乐谱', accelerator: 'CmdOrCtrl+=', click: () => sendMenuAction('view:zoom-in') },
        { label: '缩小乐谱', accelerator: 'CmdOrCtrl+-', click: () => sendMenuAction('view:zoom-out') },
        { label: '重置缩放', accelerator: 'CmdOrCtrl+0', click: () => sendMenuAction('view:zoom-reset') },
        { type: 'separator' },
        { role: 'toggleDevTools', label: '开发者工具' },
      ],
    },
  ];
  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);
}

interface SavedWindowState {
  x?: number;
  y?: number;
  width: number;
  height: number;
  isMaximized?: boolean;
}

function getWindowStatePath(): string {
  return path.join(app.getPath('userData'), 'session', 'window-state.json');
}

function loadSavedWindowState(): SavedWindowState {
  const defaults: SavedWindowState = { width: 1480, height: 920, isMaximized: false };
  try {
    const raw = fsSync.readFileSync(getWindowStatePath(), 'utf-8');
    const parsed = JSON.parse(raw) as Partial<SavedWindowState>;
    const width = Math.max(1000, Number(parsed.width) || defaults.width);
    const height = Math.max(660, Number(parsed.height) || defaults.height);
    let x = typeof parsed.x === 'number' && Number.isFinite(parsed.x) ? parsed.x : undefined;
    let y = typeof parsed.y === 'number' && Number.isFinite(parsed.y) ? parsed.y : undefined;

    // Ensure saved coordinates are still visible on a currently attached monitor
    if (x !== undefined && y !== undefined) {
      const displays = screen.getAllDisplays();
      const visible = displays.some((d) => {
        const b = d.workArea;
        return x! + 120 > b.x && x! < b.x + b.width - 80 && y! + 60 > b.y && y! < b.y + b.height - 60;
      });
      if (!visible) {
        x = undefined;
        y = undefined;
      }
    }
    return { x, y, width, height, isMaximized: Boolean(parsed.isMaximized) };
  } catch {
    return defaults;
  }
}

function saveWindowStateSync(win: BrowserWindow): void {
  try {
    if (win.isDestroyed()) return;
    const isMaximized = win.isMaximized();
    const bounds = isMaximized ? win.getNormalBounds() : win.getBounds();
    const filePath = getWindowStatePath();
    fsSync.mkdirSync(path.dirname(filePath), { recursive: true });
    fsSync.writeFileSync(
      filePath,
      JSON.stringify(
        {
          x: bounds.x,
          y: bounds.y,
          width: bounds.width,
          height: bounds.height,
          isMaximized,
        },
        null,
        2
      ),
      'utf-8'
    );
  } catch {
    // ignore
  }
}

function createWindow(): void {
  const winState = loadSavedWindowState();

  mainWindow = new BrowserWindow({
    x: winState.x,
    y: winState.y,
    width: winState.width,
    height: winState.height,
    minWidth: 1020,
    minHeight: 660,
    backgroundColor: '#161920',
    title: 'TabForge Studio — Guitar Tablature Workstation',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      webSecurity: true,
    },
  });

  if (winState.isMaximized) {
    mainWindow.maximize();
  }

  let saveBoundsTimer: NodeJS.Timeout | null = null;
  const scheduleSaveBounds = () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (saveBoundsTimer) clearTimeout(saveBoundsTimer);
    saveBoundsTimer = setTimeout(() => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        saveWindowStateSync(mainWindow);
      }
    }, 300);
  };
  mainWindow.on('resize', scheduleSaveBounds);
  mainWindow.on('move', scheduleSaveBounds);
  mainWindow.on('maximize', scheduleSaveBounds);
  mainWindow.on('unmaximize', scheduleSaveBounds);
  mainWindow.on('close', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      saveWindowStateSync(mainWindow);
    }
  });

  // Allow microphone permission for live guitar tuner & practice pitch check
  session.defaultSession.setPermissionRequestHandler((_wc, permission, callback) => {
    if (permission === 'media') {
      callback(true);
      return;
    }
    callback(false);
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    mainWindow.loadURL(devUrl);
  } else {
    mainWindow.loadURL(`${APP_SCHEME}://app/index.html`);
  }

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  // Prevent Electron from ever navigating away when a user drops a file anywhere on the window
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith(`${APP_SCHEME}://`) && !url.startsWith('http://localhost:')) {
      event.preventDefault();
    }
  });

  mainWindow.webContents.on('did-finish-load', () => {
    if (pendingOpenPath && mainWindow) {
      mainWindow.webContents.send('file:open-external', pendingOpenPath);
      pendingOpenPath = null;
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function registerAppProtocol(): void {
  protocol.handle(APP_SCHEME, async (request) => {
    const url = new URL(request.url);
    let relPath = decodeURIComponent(url.pathname);
    if (relPath === '/' || relPath === '') {
      relPath = '/index.html';
    }
    const safePath = path.normalize(relPath).replace(/^(\.\.(\/|\\|$))+/, '');
    const fullPath = path.join(DIST_DIR, safePath);

    try {
      const data = await fs.readFile(fullPath);
      return new Response(new Uint8Array(data), {
        status: 200,
        headers: {
          'Content-Type': getMimeType(fullPath),
          'Access-Control-Allow-Origin': '*',
        },
      });
    } catch {
      // Fallback to index.html for SPA routes
      const fallback = path.join(DIST_DIR, 'index.html');
      try {
        const html = await fs.readFile(fallback);
        return new Response(new Uint8Array(html), {
          status: 200,
          headers: { 'Content-Type': 'text/html; charset=utf-8' },
        });
      } catch {
        return new Response('Not Found', { status: 404 });
      }
    }
  });
}

function registerIpcHandlers(): void {
  ipcMain.handle('dialog:openScore', async () => {
    if (!mainWindow) return null;
    const result = await dialog.showOpenDialog(mainWindow, {
      title: '打开吉他谱文件',
      properties: ['openFile'],
      filters: [
        {
          name: '所有支持的乐谱格式',
          extensions: ['gp', 'gp3', 'gp4', 'gp5', 'gpx', 'xml', 'musicxml', 'mxl', 'cap', 'tex', 'tg'],
        },
        { name: 'Guitar Pro 格式', extensions: ['gp', 'gp3', 'gp4', 'gp5', 'gpx'] },
        { name: 'MusicXML / alphaTex / Capella', extensions: ['xml', 'musicxml', 'mxl', 'tex', 'cap'] },
        { name: '所有文件', extensions: ['*'] },
      ],
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    const filePath = result.filePaths[0];
    const buf = await fs.readFile(filePath);
    return {
      filePath,
      fileName: path.basename(filePath),
      data: new Uint8Array(buf),
    };
  });

  ipcMain.handle('dialog:openAudio', async () => {
    if (!mainWindow) return null;
    const result = await dialog.showOpenDialog(mainWindow, {
      title: '导入音频进行自动扒谱',
      properties: ['openFile'],
      filters: [
        { name: '音频文件', extensions: ['wav', 'mp3', 'ogg', 'flac', 'm4a', 'aac', 'webm'] },
        { name: '所有文件', extensions: ['*'] },
      ],
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    const filePath = result.filePaths[0];
    const buf = await fs.readFile(filePath);
    return {
      filePath,
      fileName: path.basename(filePath),
      data: new Uint8Array(buf),
    };
  });

  ipcMain.handle('dialog:openSoundFont', async () => {
    if (!mainWindow) return null;
    const result = await dialog.showOpenDialog(mainWindow, {
      title: '导入自定义高质量吉他音源 (SoundFont .sf2 / .sf3)',
      properties: ['openFile'],
      filters: [
        { name: 'SoundFont 音色库', extensions: ['sf2', 'sf3'] },
        { name: '所有文件', extensions: ['*'] },
      ],
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    const filePath = result.filePaths[0];
    const buf = await fs.readFile(filePath);
    return {
      filePath,
      fileName: path.basename(filePath),
      data: new Uint8Array(buf),
    };
  });

  ipcMain.handle('file:readPath', async (_event, filePath: string) => {
    const buf = await fs.readFile(filePath);
    return {
      filePath,
      fileName: path.basename(filePath),
      data: new Uint8Array(buf),
    };
  });

  ipcMain.handle(
    'file:saveBytes',
    async (
      _event,
      payload: {
        data: Uint8Array;
        filePath?: string | null;
        defaultName?: string;
        filters?: { name: string; extensions: string[] }[];
        title?: string;
      }
    ) => {
      if (!mainWindow) return { saved: false };
      let targetPath = payload.filePath || null;
      if (!targetPath) {
        const res = await dialog.showSaveDialog(mainWindow, {
          title: payload.title || '保存文件',
          defaultPath: payload.defaultName || 'Untitled.gp',
          filters: payload.filters || [
            { name: 'Guitar Pro 7/8 (.gp)', extensions: ['gp'] },
            { name: 'Guitar Pro 5 (.gp5)', extensions: ['gp5'] },
          ],
        });
        if (res.canceled || !res.filePath) {
          return { saved: false };
        }
        targetPath = res.filePath;
      }
      await fs.writeFile(targetPath, Buffer.from(payload.data));
      return {
        saved: true,
        filePath: targetPath,
        fileName: path.basename(targetPath),
      };
    }
  );

  ipcMain.handle('file:exportPdf', async (_event, defaultName: string) => {
    if (!mainWindow) return { saved: false };
    const res = await dialog.showSaveDialog(mainWindow, {
      title: '导出乐谱为高清 PDF',
      defaultPath: defaultName || 'score.pdf',
      filters: [{ name: 'PDF 文档', extensions: ['pdf'] }],
    });
    if (res.canceled || !res.filePath) return { saved: false };

    const pdfBuffer = await mainWindow.webContents.printToPDF({
      printBackground: true,
      pageSize: 'A4',
      landscape: false,
      preferCSSPageSize: true,
    });
    await fs.writeFile(res.filePath, pdfBuffer);
    return { saved: true, filePath: res.filePath, fileName: path.basename(res.filePath) };
  });

  ipcMain.handle('window:setTitle', (_event, title: string) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.setTitle(title);
    }
  });

  ipcMain.handle(
    'session:saveLastScore',
    async (
      _event,
      payload: {
        filePath: string | null;
        fileName: string;
        gpBytes: Uint8Array;
        trackIndex: number;
        barIndex: number;
        beatIndex?: number;
        guitarString?: number;
        visibleTrackIndexes?: number[];
        scrollTop?: number;
        scrollLeft?: number;
        isDirty: boolean;
      }
    ) => {
      try {
        const sessionDir = path.join(app.getPath('userData'), 'session');
        await fs.mkdir(sessionDir, { recursive: true });
        await fs.writeFile(path.join(sessionDir, 'last-score.gp'), Buffer.from(payload.gpBytes));
        await fs.writeFile(
          path.join(sessionDir, 'last-session.json'),
          JSON.stringify(
            {
              filePath: payload.filePath,
              fileName: payload.fileName,
              trackIndex: payload.trackIndex,
              barIndex: payload.barIndex,
              beatIndex: payload.beatIndex ?? 0,
              guitarString: payload.guitarString ?? 6,
              visibleTrackIndexes: payload.visibleTrackIndexes ?? [0],
              scrollTop: payload.scrollTop ?? 0,
              scrollLeft: payload.scrollLeft ?? 0,
              isDirty: payload.isDirty,
              savedAt: Date.now(),
            },
            null,
            2
          ),
          'utf-8'
        );
        return { ok: true };
      } catch {
        return { ok: false };
      }
    }
  );

  ipcMain.handle('session:loadLastScore', async () => {
    try {
      const sessionDir = path.join(app.getPath('userData'), 'session');
      const metaRaw = await fs.readFile(path.join(sessionDir, 'last-session.json'), 'utf-8');
      const meta = JSON.parse(metaRaw) as {
        filePath?: string | null;
        fileName?: string;
        trackIndex?: number;
        barIndex?: number;
        beatIndex?: number;
        guitarString?: number;
        visibleTrackIndexes?: number[];
        scrollTop?: number;
        scrollLeft?: number;
        isDirty?: boolean;
      };

      const commonMeta = {
        trackIndex: meta.trackIndex ?? 0,
        barIndex: meta.barIndex ?? 0,
        beatIndex: meta.beatIndex ?? 0,
        guitarString: meta.guitarString ?? 6,
        visibleTrackIndexes: meta.visibleTrackIndexes ?? [0],
        scrollTop: meta.scrollTop ?? 0,
        scrollLeft: meta.scrollLeft ?? 0,
      };

      // If clean and original file still exists on disk, prefer original bytes; otherwise restore lossless .gp snapshot
      if (!meta.isDirty && meta.filePath) {
        try {
          const origBuf = await fs.readFile(meta.filePath);
          return {
            ...commonMeta,
            filePath: meta.filePath,
            fileName: meta.fileName || path.basename(meta.filePath),
            data: new Uint8Array(origBuf),
            isDirty: false,
            sourceExt: path.extname(meta.filePath).toLowerCase(),
          };
        } catch {
          // Original file moved/deleted -> fall through to lossless backup snapshot
        }
      }

      const snapBuf = await fs.readFile(path.join(sessionDir, 'last-score.gp'));
      return {
        ...commonMeta,
        filePath: meta.filePath ?? null,
        fileName: meta.fileName || '上次未保存谱子.gp',
        data: new Uint8Array(snapBuf),
        isDirty: Boolean(meta.isDirty),
        sourceExt: '.gp',
      };
    } catch {
      return null;
    }
  });

  ipcMain.handle('app:getVersion', () => app.getVersion());
}

// Check command line file argument (e.g. double clicking a .gp5 file)
const cliFile = process.argv.find((arg) =>
  /\.(gp|gp3|gp4|gp5|gpx|xml|musicxml|tex|cap)$/i.test(arg)
);
if (cliFile) {
  pendingOpenPath = cliFile;
}

app.whenReady().then(() => {
  registerAppProtocol();
  registerIpcHandlers();
  buildAppMenu();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// Keep reference used
void pathToFileURL;
