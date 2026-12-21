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

export interface TabForgeDesktopAPI {
  openScore: () => Promise<OpenedFileResult | null>;
  openAudio: () => Promise<OpenedFileResult | null>;
  openSoundFont?: () => Promise<OpenedFileResult | null>;
  readPath: (filePath: string) => Promise<OpenedFileResult>;
  saveBytes: (payload: SaveBytesRequest) => Promise<SaveFileResult>;
  exportPdf: (defaultName: string) => Promise<SaveFileResult>;
  setTitle: (title: string) => Promise<void>;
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
