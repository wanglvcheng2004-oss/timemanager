export type ProjectStatus = "进行中" | "暂停" | "已完成" | "已归档";
export type EventStatus =
  | "待开始"
  | "进行中"
  | "已完成一部分"
  | "已完成"
  | "暂时搁置"
  | "不再进行";
export type SessionStatus = "进行中" | "已暂停" | "已结束" | "异常中断";
export type SessionResult = "已完成" | "已完成一部分" | "暂时搁置" | "不再进行";

export interface ProgressRecord {
  id: string;
  sessionId: string;
  createdAt: string;
  result: SessionResult;
  summary: string;
  nextStep?: string;
  note?: string;
}

export interface Project {
  id: string;
  name: string;
  description: string;
  status: ProjectStatus;
  createdAt: string;
  updatedAt: string;
  lastWorkedAt?: string;
  totalSeconds: number;
}

export interface ProjectEvent {
  id: string;
  projectId: string;
  title: string;
  description: string;
  status: EventStatus;
  createdAt: string;
  updatedAt: string;
  lastWorkedAt?: string;
  totalSeconds: number;
  latestProgress?: string;
  nextStep?: string;
  progressRecords: ProgressRecord[];
}

export interface WorkSession {
  id: string;
  projectId: string;
  eventId: string;
  startedAt: string;
  endedAt?: string;
  effectiveSeconds: number;
  pauseSeconds: number;
  status: SessionStatus;
  result?: SessionResult;
  report?: {
    summary: string;
    nextStep?: string;
    artifact?: string;
    reason?: string;
    reconsiderCondition?: string;
  };
}

export interface Settings {
  reminderIntervalMinutes: number;
  breakMinutes: number;
  desktopNotification: boolean;
  sound: boolean;
  theme: "warm";
  fontScale: "normal" | "large";
}

export interface AppData {
  version: 1;
  projects: Project[];
  events: ProjectEvent[];
  sessions: WorkSession[];
  settings: Settings;
}

export interface ProjectStudioApi {
  loadData: () => Promise<AppData | null>;
  saveData: (data: AppData) => Promise<{ ok: boolean; path?: string }>;
  exportData: (payload: { data: string; format: "json" | "csv" | "markdown" }) => Promise<{ ok: boolean; path?: string; canceled?: boolean }>;
  openDataDir: () => Promise<{ ok: boolean; path?: string }>;
  clearData: () => Promise<{ ok: boolean }>;
}

declare global {
  interface Window {
    projectStudio?: ProjectStudioApi;
  }
}
