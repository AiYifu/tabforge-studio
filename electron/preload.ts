import { contextBridge, ipcRenderer, webUtils } from 'electron';

export interface OpenedFileResult {
  filePath: string;
  fileName: string;
  data: Uint8Array;
}

export interface SaveBytesRequest {
  data: Uint8Array;
  filePath?: string | null;
  defaultName?: string;
  filters?: { name: string; extensions: string[] }[];
  title?: string;
}

export interface SaveFileResult {
  saved: boolean;
  filePath?: string;
  fileName?: string;
}

const electronApi = {
  openScore: (): Promise<OpenedFileResult | null> => ipcRenderer.invoke('dialog:openScore'),
  openAudio: (): Promise<OpenedFileResult | null> => ipcRenderer.invoke('dialog:openAudio'),
  openSoundFont: (): Promise<OpenedFileResult | null> => ipcRenderer.invoke('dialog:openSoundFont'),
  readPath: (filePath: string): Promise<OpenedFileResult> =>
    ipcRenderer.invoke('file:readPath', filePath),
  saveBytes: (payload: SaveBytesRequest): Promise<SaveFileResult> =>
    ipcRenderer.invoke('file:saveBytes', payload),
  exportPdf: (defaultName: string): Promise<SaveFileResult> =>
    ipcRenderer.invoke('file:exportPdf', defaultName),
  setTitle: (title: string): Promise<void> => ipcRenderer.invoke('window:setTitle', title),
  saveLastSession: (payload: {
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
  }): Promise<{ ok: boolean }> => ipcRenderer.invoke('session:saveLastScore', payload),
  loadLastSession: (): Promise<{
    filePath: string | null;
    fileName: string;
    data: Uint8Array;
    trackIndex: number;
    barIndex: number;
    beatIndex: number;
    guitarString: number;
    visibleTrackIndexes: number[];
    scrollTop: number;
    scrollLeft: number;
    isDirty: boolean;
    sourceExt: string;
  } | null> => ipcRenderer.invoke('session:loadLastScore'),
  getVersion: (): Promise<string> => ipcRenderer.invoke('app:getVersion'),
  getPathForFile: (file: File): string => {
    try {
      return webUtils.getPathForFile(file) || '';
    } catch {
      return '';
    }
  },
  onMenuAction: (cb: (action: string) => void): (() => void) => {
    const listener = (_event: Electron.IpcRendererEvent, action: string) => cb(action);
    ipcRenderer.on('menu:action', listener);
    return () => ipcRenderer.removeListener('menu:action', listener);
  },
  onExternalOpen: (cb: (filePath: string) => void): (() => void) => {
    const listener = (_event: Electron.IpcRendererEvent, filePath: string) => cb(filePath);
    ipcRenderer.on('file:open-external', listener);
    return () => ipcRenderer.removeListener('file:open-external', listener);
  },
};

contextBridge.exposeInMainWorld('tabforge', electronApi);
