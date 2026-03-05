export type StageRole = 'caller' | 'listener';

export interface CuePayload {
  text: string;
  createdAt: number;
  author: string;
  deviceName?: string | null;
}

export interface StageCue extends CuePayload {
  id: string;
}

export interface StageTransport {
  subscribe: (showCode: string, listener: (cues: StageCue[]) => void) => () => void;
  publish: (showCode: string, payload: CuePayload) => Promise<void>;
  clear: (showCode: string) => Promise<void>;
}

