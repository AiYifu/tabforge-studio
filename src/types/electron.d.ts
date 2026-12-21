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

export interface LastSessionData {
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
}

export interface TabForgeDesktopAPI {
  openScore: () => Promise<OpenedFileResult | null>;
  openAudio: () => Promise<OpenedFileResult | null>;
  openSoundFont?: () => Promise<OpenedFileResult | null>;
  readPath: (filePath: string) => Promise<OpenedFileResult>;
  saveBytes: (payload: SaveBytesRequest) => Promise<SaveFileResult>;
  exportPdf: (defaultName: string) => Promise<SaveFileResult>;
  setTitle: (title: string) => Promise<void>;
  saveLastSession?: (payload: {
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
  }) => Promise<{ ok: boolean }>;
  loadLastSession?: () => Promise<LastSessionData | null>;
  getVersion: () => Promise<string>;
  getPathForFile?: (file: File) => string;
  onMenuAction: (cb: (action: string) => void) => () => void;
  onExternalOpen: (cb: (filePath: string) => void) => () => void;
}

declare global {
  interface Window {
    tabforge?: TabForgeDesktopAPI;
  }
}
