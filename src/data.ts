import type { AppData, Project, ProjectEvent, Settings, WorkSession } from "./types";

export const nowIso = () => new Date().toISOString();

export const uid = (prefix: string) => `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

const sampleProjects: Project[] = [
  {
    id: "project_paper",
    name: "论文阅读",
    description: "建立研究方向的论文知识结构",
    status: "进行中",
    createdAt: nowIso(),
    updatedAt: nowIso(),
    totalSeconds: 0
  },
  {
    id: "project_writing",
    name: "写作计划",
    description: "整理长期写作主题与可执行章节",
    status: "进行中",
    createdAt: nowIso(),
    updatedAt: nowIso(),
    totalSeconds: 0
  },
  {
    id: "project_software",
    name: "软件开发",
    description: "推进个人工具和实验模块",
    status: "进行中",
    createdAt: nowIso(),
    updatedAt: nowIso(),
    totalSeconds: 0
  }
];

const sampleEvents: ProjectEvent[] = [
  {
    id: "event_deep_learning",
    projectId: "project_paper",
    title: "阅读《深度学习综述》第一章",
    description: "先建立文章结构，再记录还不理解的问题。",
    status: "待开始",
    createdAt: nowIso(),
    updatedAt: nowIso(),
    totalSeconds: 0,
    latestProgress: "准备从摘要与引言开始阅读。",
    nextStep: "阅读第一章并整理核心概念。",
    progressRecords: []
  },
  {
    id: "event_lit_notes",
    projectId: "project_paper",
    title: "整理文献笔记",
    description: "把已有阅读材料整理成主题卡片。",
    status: "待开始",
    createdAt: nowIso(),
    updatedAt: nowIso(),
    totalSeconds: 0,
    nextStep: "按方法、数据、结论分类。",
    progressRecords: []
  },
  {
    id: "event_outline",
    projectId: "project_writing",
    title: "撰写引言部分",
    description: "只推进一小段，不要求一次写完。",
    status: "待开始",
    createdAt: nowIso(),
    updatedAt: nowIso(),
    totalSeconds: 0,
    nextStep: "列出三个主要论点。",
    progressRecords: []
  },
  {
    id: "event_schema",
    projectId: "project_software",
    title: "设计数据库结构",
    description: "先写出核心对象和字段。",
    status: "待开始",
    createdAt: nowIso(),
    updatedAt: nowIso(),
    totalSeconds: 0,
    nextStep: "确认项目、事件、会话之间的关系。",
    progressRecords: []
  }
];

export const defaultSettings: Settings = {
  reminderIntervalMinutes: 60,
  breakMinutes: 5,
  desktopNotification: true,
  sound: false,
  theme: "warm",
  fontScale: "normal"
};

export function createDefaultData(): AppData {
  return {
    version: 1,
    projects: sampleProjects,
    events: sampleEvents,
    sessions: [],
    settings: defaultSettings
  };
}

export function normalizeData(data: AppData | null): AppData {
  if (!data) return createDefaultData();
  return {
    version: 1,
    projects: data.projects ?? [],
    events: (data.events ?? []).map((event) => ({ ...event, progressRecords: event.progressRecords ?? [] })),
    sessions: data.sessions ?? [],
    settings: { ...defaultSettings, ...(data.settings ?? {}) }
  };
}

export function formatDuration(totalSeconds: number, compact = false) {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = seconds % 60;
  if (compact) {
    if (hours > 0) return `${hours} 小时 ${minutes} 分钟`;
    if (minutes > 0) return `${minutes} 分钟`;
    return `${rest} 秒`;
  }
  return [hours, minutes, rest].map((part) => String(part).padStart(2, "0")).join(":");
}

export function dateKey(date: Date | string) {
  const value = typeof date === "string" ? new Date(date) : date;
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function startOfWeek(date: Date) {
  const copy = new Date(date);
  const day = copy.getDay() || 7;
  copy.setHours(0, 0, 0, 0);
  copy.setDate(copy.getDate() - day + 1);
  return copy;
}

export function exportCsv(data: AppData) {
  const rows = [
    ["sessionId", "project", "event", "startedAt", "endedAt", "effectiveSeconds", "pauseSeconds", "result"],
    ...data.sessions.map((session) => {
      const project = data.projects.find((item) => item.id === session.projectId);
      const event = data.events.find((item) => item.id === session.eventId);
      return [
        session.id,
        project?.name ?? "",
        event?.title ?? "",
        session.startedAt,
        session.endedAt ?? "",
        String(session.effectiveSeconds),
        String(session.pauseSeconds),
        session.result ?? ""
      ];
    })
  ];
  return rows.map((row) => row.map((cell) => `"${cell.replace(/"/g, "\"\"")}"`).join(",")).join("\n");
}

export function exportMarkdown(data: AppData) {
  const lines = ["# Project Studio 数据导出", ""];
  for (const project of data.projects) {
    const events = data.events.filter((event) => event.projectId === project.id);
    lines.push(`## ${project.name}`, "", project.description || "暂无说明", "", `累计工作：${formatDuration(project.totalSeconds, true)}`, "");
    for (const event of events) {
      lines.push(`- ${event.title} · ${event.status} · ${formatDuration(event.totalSeconds, true)}`);
      if (event.latestProgress) lines.push(`  - 最新进展：${event.latestProgress}`);
      if (event.nextStep) lines.push(`  - 下一步：${event.nextStep}`);
    }
    lines.push("");
  }
  return lines.join("\n");
}

export function completedSessions(data: AppData): WorkSession[] {
  return data.sessions.filter((session) => session.status === "已结束" && session.endedAt);
}
