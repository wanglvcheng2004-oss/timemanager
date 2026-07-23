import { useEffect, useMemo, useState } from "react";
import type { CSSProperties, MouseEvent as ReactMouseEvent } from "react";
import {
  Archive,
  BarChart3,
  Bell,
  BookOpen,
  Check,
  ChevronRight,
  Circle,
  Clock,
  Coffee,
  Database,
  Folder,
  FolderPlus,
  Pause,
  Play,
  Plus,
  Save,
  Settings,
  Square,
  Trash2,
  Trophy,
  X
} from "lucide-react";
import {
  completedSessions,
  createDefaultData,
  dateKey,
  exportCsv,
  exportMarkdown,
  formatDuration,
  normalizeData,
  nowIso,
  startOfWeek,
  uid
} from "./data";
import type { AppData, EventStatus, Project, ProjectEvent, ProjectStatus, SessionResult, WorkSession } from "./types";

type View = "projects" | "work" | "achievements" | "settings" | "uninstall";
type TimerState = "idle" | "running" | "paused" | "reporting";

interface DraftSession {
  id: string;
  projectId: string;
  eventId: string;
  startedAt: string;
  effectiveSeconds: number;
  pauseSeconds: number;
  continuousSeconds: number;
  status: TimerState;
  lastReminderAt: number;
  runningSinceMs?: number;
  pausedSinceMs?: number;
}

interface ProjectFormState {
  name: string;
  description: string;
  status: ProjectStatus;
}

interface EventFormState {
  title: string;
  description: string;
  status: EventStatus;
}

const navItems = [
  { id: "projects", label: "项目区", icon: Folder },
  { id: "work", label: "工作区", icon: Clock },
  { id: "achievements", label: "成就区", icon: Trophy },
  { id: "settings", label: "设置", icon: Settings }
] as const;

const eventStatuses: EventStatus[] = ["待开始", "进行中", "已完成一部分", "已完成", "暂时搁置", "不再进行"];
const projectStatuses: ProjectStatus[] = ["进行中", "暂停", "已完成", "已归档"];

function App() {
  const [data, setData] = useState<AppData>(() => createDefaultData());
  const [loaded, setLoaded] = useState(false);
  const [view, setView] = useState<View>("work");
  const [selectedProjectId, setSelectedProjectId] = useState("project_paper");
  const [selectedEventId, setSelectedEventId] = useState("event_deep_learning");
  const [editingProjectId, setEditingProjectId] = useState<string | null>(null);
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [projectForm, setProjectForm] = useState<ProjectFormState>({ name: "", description: "", status: "进行中" });
  const [eventForm, setEventForm] = useState<EventFormState>({ title: "", description: "", status: "待开始" });
  const [draftSession, setDraftSession] = useState<DraftSession | null>(null);
  const [showReminder, setShowReminder] = useState(false);
  const [reportResult, setReportResult] = useState<SessionResult>("已完成一部分");
  const [reportSummary, setReportSummary] = useState("");
  const [reportNextStep, setReportNextStep] = useState("");
  const [reportArtifact, setReportArtifact] = useState("");
  const [reportReason, setReportReason] = useState("");
  const [reportCondition, setReportCondition] = useState("");
  const [message, setMessage] = useState("");
  const [deleteConfirm, setDeleteConfirm] = useState("");
  const [clockNow, setClockNow] = useState(Date.now());
  const [projectColumnWidth, setProjectColumnWidth] = useState(300);
  const [sideColumnWidth, setSideColumnWidth] = useState(280);
  const [showCompletedEvents, setShowCompletedEvents] = useState(false);

  useEffect(() => {
    async function load() {
      const stored = await window.projectStudio?.loadData();
      const initialData = normalizeData(stored ?? null);
      setData(initialData);
      setSelectedProjectId(initialData.projects[0]?.id ?? "");
      setSelectedEventId(initialData.events.find((event) => event.projectId === initialData.projects[0]?.id)?.id ?? "");
      setLoaded(true);
    }
    load();
  }, []);

  useEffect(() => {
    if (!loaded) return;
    const timeout = window.setTimeout(() => {
      window.projectStudio?.saveData(data);
    }, 350);
    return () => window.clearTimeout(timeout);
  }, [data, loaded]);

  useEffect(() => {
    if (!draftSession || (draftSession.status !== "running" && draftSession.status !== "paused")) return;
    const interval = window.setInterval(() => {
      const tick = Date.now();
      setClockNow(tick);
      setDraftSession((current) => {
        if (!current || current.status !== "running") return current;
        const snapshot = getTimerSnapshot(current, tick);
        const reminderAt = data.settings.reminderIntervalMinutes * 60;
        if (reminderAt > 0 && snapshot.continuousSeconds >= reminderAt && snapshot.continuousSeconds - current.lastReminderAt >= reminderAt) {
          setShowReminder(true);
          return { ...current, lastReminderAt: snapshot.continuousSeconds };
        }
        return current;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [draftSession?.status, data.settings.reminderIntervalMinutes]);

  const selectedProject = data.projects.find((project) => project.id === selectedProjectId) ?? data.projects[0];
  const selectedEvent = data.events.find((event) => event.id === selectedEventId) ?? data.events.find((event) => event.projectId === selectedProject?.id);
  const activeEvents = data.events.filter((event) => event.projectId === selectedProject?.id && event.status !== "暂时搁置" && event.status !== "不再进行" && event.status !== "已完成");
  const selectedActiveEvent = activeEvents.find((event) => event.id === selectedEventId) ?? activeEvents[0];
  const currentDraftProject = data.projects.find((project) => project.id === draftSession?.projectId);
  const currentDraftEvent = data.events.find((event) => event.id === draftSession?.eventId);
  const timerSnapshot = draftSession ? getTimerSnapshot(draftSession, clockNow) : null;
  const workspaceGridStyle = {
    "--project-col": `${projectColumnWidth}px`,
    "--side-col": `${sideColumnWidth}px`
  } as CSSProperties;

  function getTimerSnapshot(session: DraftSession, timestamp = Date.now()) {
    const runningDelta = session.status === "running" && session.runningSinceMs ? Math.floor((timestamp - session.runningSinceMs) / 1000) : 0;
    const pauseDelta = session.status === "paused" && session.pausedSinceMs ? Math.floor((timestamp - session.pausedSinceMs) / 1000) : 0;
    return {
      effectiveSeconds: session.effectiveSeconds + Math.max(0, runningDelta),
      pauseSeconds: session.pauseSeconds + Math.max(0, pauseDelta),
      continuousSeconds: session.continuousSeconds + Math.max(0, runningDelta)
    };
  }

  function startColumnResize(column: "project" | "side", event: ReactMouseEvent<HTMLDivElement>) {
    event.preventDefault();
    const startX = event.clientX;
    const startProjectWidth = projectColumnWidth;
    const startSideWidth = sideColumnWidth;
    const onMove = (moveEvent: MouseEvent) => {
      const delta = moveEvent.clientX - startX;
      if (column === "project") {
        setProjectColumnWidth(Math.min(430, Math.max(220, startProjectWidth + delta)));
      } else {
        setSideColumnWidth(Math.min(420, Math.max(240, startSideWidth - delta)));
      }
    };
    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      document.body.classList.remove("is-resizing");
    };
    document.body.classList.add("is-resizing");
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  }

  function persistData(updater: (current: AppData) => AppData) {
    setData((current) => updater(current));
  }

  function flash(text: string) {
    setMessage(text);
    window.setTimeout(() => setMessage(""), 2200);
  }

  function createProject() {
    setEditingProjectId("new");
    setProjectForm({ name: "", description: "", status: "进行中" });
  }

  function saveProject() {
    if (!projectForm.name.trim()) return;
    const stamp = nowIso();
    if (editingProjectId === "new") {
      const project: Project = {
        id: uid("project"),
        name: projectForm.name.trim(),
        description: projectForm.description.trim(),
        status: projectForm.status,
        createdAt: stamp,
        updatedAt: stamp,
        totalSeconds: 0
      };
      persistData((current) => ({ ...current, projects: [project, ...current.projects] }));
      setSelectedProjectId(project.id);
    } else if (editingProjectId) {
      persistData((current) => ({
        ...current,
        projects: current.projects.map((project) =>
          project.id === editingProjectId
            ? { ...project, name: projectForm.name.trim(), description: projectForm.description.trim(), status: projectForm.status, updatedAt: stamp }
            : project
        )
      }));
    }
    setEditingProjectId(null);
  }

  function editProject(project: Project) {
    setEditingProjectId(project.id);
    setProjectForm({ name: project.name, description: project.description, status: project.status });
  }

  function createEvent() {
    if (!selectedProject) return;
    setEditingEventId("new");
    setEventForm({ title: "", description: "", status: "待开始" });
  }

  function editEvent(event: ProjectEvent) {
    setEditingEventId(event.id);
    setEventForm({ title: event.title, description: event.description, status: event.status });
  }

  function saveEvent() {
    if (!eventForm.title.trim() || !selectedProject) return;
    const stamp = nowIso();
    if (editingEventId === "new") {
      const event: ProjectEvent = {
        id: uid("event"),
        projectId: selectedProject.id,
        title: eventForm.title.trim(),
        description: eventForm.description.trim(),
        status: eventForm.status,
        createdAt: stamp,
        updatedAt: stamp,
        totalSeconds: 0,
        progressRecords: []
      };
      persistData((current) => ({ ...current, events: [event, ...current.events] }));
      setSelectedEventId(event.id);
    } else if (editingEventId) {
      persistData((current) => ({
        ...current,
        events: current.events.map((event) =>
          event.id === editingEventId
            ? { ...event, title: eventForm.title.trim(), description: eventForm.description.trim(), status: eventForm.status, updatedAt: stamp }
            : event
        )
      }));
    }
    setEditingEventId(null);
  }

  function archiveProject(projectId: string) {
    persistData((current) => ({
      ...current,
      projects: current.projects.map((project) => (project.id === projectId ? { ...project, status: "已归档", updatedAt: nowIso() } : project))
    }));
  }

  function deleteProject(project: Project) {
    const hasSessions = data.sessions.some((session) => session.projectId === project.id);
    if (hasSessions) {
      archiveProject(project.id);
      flash("已有工作记录的项目已归档，历史数据会继续保留。");
      return;
    }
    const remainingProjects = data.projects.filter((item) => item.id !== project.id);
    persistData((current) => ({
      ...current,
      projects: remainingProjects,
      events: current.events.filter((event) => event.projectId !== project.id)
    }));
    const nextProject = remainingProjects[0];
    setSelectedProjectId(nextProject?.id ?? "");
    setSelectedEventId(nextProject ? data.events.find((event) => event.projectId === nextProject.id)?.id ?? "" : "");
    flash("项目已删除。");
  }

  function deleteEvent(event: ProjectEvent) {
    const hasSessions = data.sessions.some((session) => session.eventId === event.id);
    if (hasSessions) {
      persistData((current) => ({
        ...current,
        events: current.events.map((item) => (item.id === event.id ? { ...item, status: "不再进行", updatedAt: nowIso() } : item))
      }));
      flash("已有工作记录的事件已标记为“不再进行”。");
      return;
    }
    persistData((current) => ({ ...current, events: current.events.filter((item) => item.id !== event.id) }));
  }

  function startWork() {
    const eventToStart = selectedActiveEvent;
    if (!selectedProject || !eventToStart) return;
    const stamp = nowIso();
    const startMs = Date.now();
    setDraftSession({
      id: uid("session"),
      projectId: selectedProject.id,
      eventId: eventToStart.id,
      startedAt: stamp,
      effectiveSeconds: 0,
      pauseSeconds: 0,
      continuousSeconds: 0,
      status: "running",
      lastReminderAt: 0,
      runningSinceMs: startMs
    });
    setClockNow(startMs);
    persistData((current) => ({
      ...current,
      events: current.events.map((event) => (event.id === eventToStart.id ? { ...event, status: "进行中", updatedAt: nowIso() } : event))
    }));
    setView("work");
  }

  function pauseWork() {
    const timestamp = Date.now();
    setClockNow(timestamp);
    setDraftSession((current) => {
      if (!current) return current;
      const snapshot = getTimerSnapshot(current, timestamp);
      return {
        ...current,
        status: "paused",
        effectiveSeconds: snapshot.effectiveSeconds,
        pauseSeconds: snapshot.pauseSeconds,
        continuousSeconds: 0,
        runningSinceMs: undefined,
        pausedSinceMs: timestamp
      };
    });
  }

  function resumeWork() {
    const timestamp = Date.now();
    setClockNow(timestamp);
    setDraftSession((current) => {
      if (!current) return current;
      const snapshot = getTimerSnapshot(current, timestamp);
      return {
        ...current,
        status: "running",
        effectiveSeconds: snapshot.effectiveSeconds,
        pauseSeconds: snapshot.pauseSeconds,
        continuousSeconds: 0,
        runningSinceMs: timestamp,
        pausedSinceMs: undefined
      };
    });
  }

  function beginReport() {
    const timestamp = Date.now();
    setShowReminder(false);
    setClockNow(timestamp);
    setDraftSession((current) => {
      if (!current) return current;
      const snapshot = getTimerSnapshot(current, timestamp);
      return {
        ...current,
        status: "reporting",
        effectiveSeconds: snapshot.effectiveSeconds,
        pauseSeconds: snapshot.pauseSeconds,
        continuousSeconds: snapshot.continuousSeconds,
        runningSinceMs: undefined,
        pausedSinceMs: undefined
      };
    });
    setReportResult("已完成一部分");
    setReportSummary("");
    setReportNextStep(currentDraftEvent?.nextStep ?? "");
    setReportArtifact("");
    setReportReason("");
    setReportCondition("");
  }

  function finishReport() {
    if (!draftSession || !currentDraftProject || !currentDraftEvent) return;
    if ((reportResult === "已完成一部分" || reportResult === "已完成") && !reportSummary.trim()) {
      flash("先写一下这次完成了什么。");
      return;
    }
    if (reportResult === "不再进行" && !reportReason.trim()) {
      flash("先写一下不再进行的原因。");
      return;
    }
    const stamp = nowIso();
    const snapshot = getTimerSnapshot(draftSession);
    const summary = reportSummary.trim() || reportReason.trim() || "本次工作已记录。";
    const session: WorkSession = {
      id: draftSession.id,
      projectId: draftSession.projectId,
      eventId: draftSession.eventId,
      startedAt: draftSession.startedAt,
      endedAt: stamp,
      effectiveSeconds: snapshot.effectiveSeconds,
      pauseSeconds: snapshot.pauseSeconds,
      status: "已结束",
      result: reportResult,
      report: {
        summary,
        nextStep: reportNextStep.trim() || undefined,
        artifact: reportArtifact.trim() || undefined,
        reason: reportReason.trim() || undefined,
        reconsiderCondition: reportCondition.trim() || undefined
      }
    };
    const nextStatus: EventStatus =
      reportResult === "已完成"
        ? "已完成"
        : reportResult === "已完成一部分"
          ? "已完成一部分"
          : reportResult === "暂时搁置"
            ? "暂时搁置"
            : "不再进行";

    persistData((current) => ({
      ...current,
      sessions: [session, ...current.sessions],
      projects: current.projects.map((project) =>
        project.id === draftSession.projectId
          ? {
              ...project,
              totalSeconds: project.totalSeconds + snapshot.effectiveSeconds,
              lastWorkedAt: stamp,
              updatedAt: stamp
            }
          : project
      ),
      events: current.events.map((event) =>
        event.id === draftSession.eventId
          ? {
              ...event,
              status: nextStatus,
              totalSeconds: event.totalSeconds + snapshot.effectiveSeconds,
              lastWorkedAt: stamp,
              updatedAt: stamp,
              latestProgress: summary,
              nextStep: reportNextStep.trim() || event.nextStep,
              progressRecords: [
                {
                  id: uid("progress"),
                  sessionId: session.id,
                  createdAt: stamp,
                  result: reportResult,
                  summary,
                  nextStep: reportNextStep.trim() || undefined,
                  note: reportArtifact.trim() || reportCondition.trim() || undefined
                },
                ...event.progressRecords
              ]
            }
          : event
      )
    }));
    setDraftSession(null);
    setShowReminder(false);
    setView("achievements");
    flash("本次工作已经记录。");
  }

  function updateSettings<K extends keyof AppData["settings"]>(key: K, value: AppData["settings"][K]) {
    persistData((current) => ({ ...current, settings: { ...current.settings, [key]: value } }));
  }

  async function exportData(format: "json" | "csv" | "markdown") {
    const body = format === "json" ? JSON.stringify(data, null, 2) : format === "csv" ? exportCsv(data) : exportMarkdown(data);
    const result = await window.projectStudio?.exportData({ data: body, format });
    if (result?.ok) flash("导出完成。");
  }

  async function clearAllData() {
    if (deleteConfirm !== "DELETE") return;
    await window.projectStudio?.clearData();
    const fresh = createDefaultData();
    setData(fresh);
    setSelectedProjectId(fresh.projects[0]?.id ?? "");
    setSelectedEventId(fresh.events[0]?.id ?? "");
    setDeleteConfirm("");
    flash("本地数据已清空，并已重新载入示例。");
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark"><BookOpen size={22} /></div>
          <div>
            <strong>Project Studio</strong>
            <span>专注当下，积累成果。</span>
          </div>
        </div>
        <nav>
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button key={item.id} className={view === item.id ? "nav-item active" : "nav-item"} onClick={() => setView(item.id)}>
                <Icon size={18} />
                {item.label}
              </button>
            );
          })}
        </nav>
        <button className={view === "uninstall" ? "nav-item danger active" : "nav-item danger"} onClick={() => setView("uninstall")}>
          <Trash2 size={18} />
          Uninstall
        </button>
      </aside>

      <main className={draftSession?.status === "running" ? "main focus" : "main"}>
        <header className="topbar">
          <p>专注当下，积累成果。</p>
          <div className="top-actions">
            <Bell size={18} />
            <span>本地数据 · 自动备份</span>
          </div>
        </header>
        {message && <div className="toast">{message}</div>}
        {view === "projects" && renderProjects()}
        {view === "work" && renderWork()}
        {view === "achievements" && renderAchievements()}
        {view === "settings" && renderSettings()}
        {view === "uninstall" && renderUninstall()}
      </main>

      {showReminder && draftSession && (
        <div className="modal-backdrop">
          <div className="modal reminder">
            <Coffee size={34} />
            <h2>你已经连续工作一小时。</h2>
            <p>喝点水，离开座位休息 {data.settings.breakMinutes} 分钟。</p>
            <div className="modal-actions">
              <button className="primary" onClick={() => { setShowReminder(false); pauseWork(); }}>开始休息</button>
              <button onClick={() => setShowReminder(false)}>{data.settings.breakMinutes} 分钟后提醒</button>
              <button onClick={() => setShowReminder(false)}>继续工作</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  function renderProjects() {
    const projectEvents = data.events.filter((event) => event.projectId === selectedProject?.id);
    const completedProjectEvents = projectEvents.filter((event) => event.status === "已完成");
    const visibleProjectEvents = showCompletedEvents ? completedProjectEvents : projectEvents.filter((event) => event.status !== "已完成");
    return (
      <section className="workspace three-col resizable-grid" style={workspaceGridStyle}>
        <ProjectList
          projects={data.projects}
          events={data.events}
          selectedProjectId={selectedProject?.id}
          onSelect={(id) => {
            setSelectedProjectId(id);
            setSelectedEventId(data.events.find((event) => event.projectId === id)?.id ?? "");
          }}
          onCreate={createProject}
        />
        <div className="column-resizer" role="separator" aria-label="调整项目栏宽度" onMouseDown={(event) => startColumnResize("project", event)} />
        <section className="panel wide-panel">
          <div className="section-header">
            <div>
              <p className="eyebrow">项目详情</p>
              <h1>{selectedProject?.name ?? "暂无项目"}</h1>
              <p>{selectedProject?.description ?? "项目保存方向，事件保存下一步。"}</p>
            </div>
            <div className="button-row">
              {selectedProject && <button onClick={() => editProject(selectedProject)}>编辑项目</button>}
              {selectedProject && <button onClick={() => archiveProject(selectedProject.id)}><Archive size={16} />归档</button>}
              {selectedProject && <button className="danger-soft" onClick={() => deleteProject(selectedProject)}><Trash2 size={16} />删除</button>}
              <button className={showCompletedEvents ? "primary" : ""} onClick={() => setShowCompletedEvents((value) => !value)}>
                <Check size={16} />
                已完成的事件 {completedProjectEvents.length}
              </button>
              <button className="primary" onClick={createEvent}><Plus size={16} />添加事件</button>
            </div>
          </div>
          {selectedProject && (
            <div className="stats-row">
              <Stat label="项目状态" value={selectedProject.status} />
              <Stat label="累计工作" value={formatDuration(selectedProject.totalSeconds, true)} />
              <Stat label="最近推进" value={selectedProject.lastWorkedAt ? dateKey(selectedProject.lastWorkedAt) : "尚未开始"} />
            </div>
          )}
          <div className="event-list">
            {visibleProjectEvents.map((event) => (
              <article key={event.id} className={selectedEventId === event.id ? "event-card selected" : "event-card"} onClick={() => setSelectedEventId(event.id)}>
                <Circle size={15} />
                <div>
                  <strong>{event.title}</strong>
                  <p>{event.nextStep || event.description || "等待下一次推进。"}</p>
                </div>
                <span className={`status ${statusTone(event.status)}`}>{event.status}</span>
                <div className="card-actions">
                  {event.status !== "已完成" && <button onClick={(error) => { error.stopPropagation(); setView("work"); setSelectedEventId(event.id); }}>开始工作</button>}
                  <button onClick={(error) => { error.stopPropagation(); editEvent(event); }}>编辑</button>
                  <button className="icon-danger" onClick={(error) => { error.stopPropagation(); deleteEvent(event); }}><Trash2 size={15} /></button>
                </div>
              </article>
            ))}
            {visibleProjectEvents.length === 0 && (
              <div className="empty-state">{showCompletedEvents ? "这个项目还没有已完成的事件。" : "当前没有未完成事件，可以添加一个新的项目事件。"}</div>
            )}
          </div>
        </section>
        <div className="column-resizer" role="separator" aria-label="调整信息栏宽度" onMouseDown={(event) => startColumnResize("side", event)} />
        {renderEditorPanel()}
      </section>
    );
  }

  function renderWork() {
    if (draftSession?.status === "reporting") return renderReport();
    if (draftSession) {
      return (
        <section className="workspace focus-work">
          <div className="focus-card">
            <p className="eyebrow">当前事件</p>
            <h1>{currentDraftEvent?.title}</h1>
            <p>{currentDraftProject?.name} · {currentDraftEvent?.nextStep || currentDraftEvent?.description || "正在积累真实的进展。"}</p>
            <div className="timer">{formatDuration(timerSnapshot?.effectiveSeconds ?? draftSession.effectiveSeconds)}</div>
            <div className="session-meta">
              <span>工作时间：{formatDuration(timerSnapshot?.effectiveSeconds ?? draftSession.effectiveSeconds)}</span>
              <span>暂停时间：{formatDuration(timerSnapshot?.pauseSeconds ?? draftSession.pauseSeconds)}</span>
              <span>{draftSession.status === "paused" ? "已暂停" : "正在工作"}</span>
            </div>
            <div className="button-row center">
              {draftSession.status === "running" ? (
                <button className="primary" onClick={pauseWork}><Pause size={16} />暂停</button>
              ) : (
                <button className="primary" onClick={resumeWork}><Play size={16} />继续工作</button>
              )}
              <button onClick={beginReport}><Square size={16} />结束工作</button>
            </div>
          </div>
        </section>
      );
    }
    return (
      <section className="workspace work-layout resizable-grid" style={workspaceGridStyle}>
        <ProjectList
          projects={data.projects}
          events={data.events}
          selectedProjectId={selectedProject?.id}
          onSelect={(id) => {
            setSelectedProjectId(id);
            setSelectedEventId(data.events.find((event) => event.projectId === id && event.status !== "已完成" && event.status !== "暂时搁置" && event.status !== "不再进行")?.id ?? "");
          }}
          onCreate={createProject}
        />
        <div className="column-resizer" role="separator" aria-label="调整项目栏宽度" onMouseDown={(event) => startColumnResize("project", event)} />
        <section className="panel list-panel">
          <div className="section-header slim">
            <div>
              <p className="eyebrow">选择项目事件</p>
              <h2>{selectedProject?.name ?? "选择项目"}</h2>
            </div>
            <button onClick={createEvent}><Plus size={16} />添加事件</button>
          </div>
          {activeEvents.map((event) => (
            <button key={event.id} className={selectedActiveEvent?.id === event.id ? "event-row active" : "event-row"} onClick={() => setSelectedEventId(event.id)}>
              <Circle size={15} />
              <span>{event.title}</span>
              <small>{event.status}</small>
            </button>
          ))}
          {activeEvents.length === 0 && <div className="empty-state">这个项目暂时没有可开始的事件。</div>}
          <div className="selected-work">
            <span>项目：{selectedProject?.name ?? "未选择"}</span>
            <strong>事件：{selectedActiveEvent?.title ?? "未选择"}</strong>
            <p>上次进展：{selectedActiveEvent?.latestProgress || selectedActiveEvent?.nextStep || "暂无记录，开始后留下第一条进展。"}</p>
          </div>
          <div className="button-row">
            <button className="primary large" disabled={!selectedActiveEvent} onClick={startWork}><Play size={18} />开始工作</button>
            <button onClick={createEvent}><Plus size={16} />添加项目事件</button>
          </div>
        </section>
      </section>
    );
  }

  function renderReport() {
    if (!draftSession) return null;
    return (
      <section className="workspace report-layout">
        <section className="panel report-panel">
          <p className="eyebrow">结束工作</p>
          <h1>记录发生了什么，而不是评价完成得够不够。</h1>
          <div className="segmented">
            {(["已完成", "已完成一部分", "暂时搁置", "不再进行"] as SessionResult[]).map((result) => (
              <button key={result} className={reportResult === result ? "active" : ""} onClick={() => setReportResult(result)}>{result}</button>
            ))}
          </div>
          {(reportResult === "已完成" || reportResult === "已完成一部分") && (
            <>
              <label>这次完成了什么？<textarea value={reportSummary} onChange={(event) => setReportSummary(event.target.value)} /></label>
              {reportResult === "已完成一部分" && <label>下一步是什么？可选<textarea value={reportNextStep} onChange={(event) => setReportNextStep(event.target.value)} /></label>}
              {reportResult === "已完成" && <label>成果位置，可选<input value={reportArtifact} onChange={(event) => setReportArtifact(event.target.value)} /></label>}
            </>
          )}
          {reportResult === "暂时搁置" && (
            <>
              <label>搁置原因<textarea value={reportReason} onChange={(event) => setReportReason(event.target.value)} /></label>
              <label>重新考虑条件<textarea value={reportCondition} onChange={(event) => setReportCondition(event.target.value)} /></label>
            </>
          )}
          {reportResult === "不再进行" && (
            <label>原因<input value={reportReason} onChange={(event) => setReportReason(event.target.value)} placeholder="价值不足 / 方向改变 / 重复事件 / 不再需要 / 其他" /></label>
          )}
          <button className="primary large" onClick={finishReport}><Check size={18} />完成汇报</button>
        </section>
        <aside className="summary-panel">
          <h2>本次会话摘要</h2>
          <Stat label="本次工作时长" value={formatDuration(timerSnapshot?.effectiveSeconds ?? draftSession.effectiveSeconds)} />
          <Stat label="暂停时间" value={formatDuration(timerSnapshot?.pauseSeconds ?? draftSession.pauseSeconds)} />
          <Stat label="项目" value={currentDraftProject?.name ?? ""} />
          <Stat label="事件" value={currentDraftEvent?.title ?? ""} />
          <Stat label="结果" value={reportResult} />
        </aside>
      </section>
    );
  }

  function renderAchievements() {
    return <Achievements data={data} />;
  }

  function renderSettings() {
    return (
      <section className="workspace settings-layout">
        <section className="panel">
          <p className="eyebrow">提醒设置</p>
          <h1>保持温和提醒。</h1>
          <label>工作提醒间隔
            <select value={data.settings.reminderIntervalMinutes} onChange={(event) => updateSettings("reminderIntervalMinutes", Number(event.target.value))}>
              <option value={45}>45 分钟</option>
              <option value={60}>60 分钟</option>
              <option value={90}>90 分钟</option>
            </select>
          </label>
          <label>建议休息时间
            <input type="number" min={1} max={30} value={data.settings.breakMinutes} onChange={(event) => updateSettings("breakMinutes", Number(event.target.value))} />
          </label>
          <label className="checkline"><input type="checkbox" checked={data.settings.desktopNotification} onChange={(event) => updateSettings("desktopNotification", event.target.checked)} />桌面通知</label>
          <label className="checkline"><input type="checkbox" checked={data.settings.sound} onChange={(event) => updateSettings("sound", event.target.checked)} />提醒声音</label>
        </section>
        <section className="panel">
          <p className="eyebrow">数据设置</p>
          <h1>数据留在本地。</h1>
          <div className="button-grid">
            <button onClick={() => exportData("json")}><Database size={17} />导出 JSON</button>
            <button onClick={() => exportData("csv")}><Database size={17} />导出 CSV</button>
            <button onClick={() => exportData("markdown")}><Database size={17} />导出 Markdown</button>
            <button onClick={() => window.projectStudio?.openDataDir()}><Folder size={17} />打开数据目录</button>
          </div>
        </section>
      </section>
    );
  }

  function renderUninstall() {
    return (
      <section className="workspace settings-layout">
        <section className="panel danger-panel">
          <p className="eyebrow">便携版</p>
          <h1>卸载 Project Studio</h1>
          <p>便携版不会注册系统卸载程序。删除应用文件前，你可以先导出数据；工作数据默认保存在本机应用数据目录。</p>
          <div className="button-row">
            <button onClick={() => exportData("json")}><Save size={16} />导出数据</button>
            <button onClick={() => window.projectStudio?.openDataDir()}><Folder size={16} />打开数据目录</button>
          </div>
        </section>
        <section className="panel danger-panel">
          <p className="eyebrow">危险操作</p>
          <h1>删除全部本地数据</h1>
          <p>此操作将删除项目、事件、工作记录和成就数据，并且无法恢复。系统会先保留一次备份。</p>
          <label>输入 DELETE 继续
            <input value={deleteConfirm} onChange={(event) => setDeleteConfirm(event.target.value)} />
          </label>
          <button className="danger-button" disabled={deleteConfirm !== "DELETE"} onClick={clearAllData}><Trash2 size={16} />删除全部数据</button>
        </section>
      </section>
    );
  }

  function renderEditorPanel() {
    return (
      <aside className="panel editor-panel">
        {editingProjectId ? (
          <>
            <div className="section-header slim"><h2>{editingProjectId === "new" ? "创建项目" : "编辑项目"}</h2><button className="ghost" onClick={() => setEditingProjectId(null)}><X size={16} /></button></div>
            <label>项目名称<input value={projectForm.name} onChange={(event) => setProjectForm({ ...projectForm, name: event.target.value })} /></label>
            <label>项目说明<textarea value={projectForm.description} onChange={(event) => setProjectForm({ ...projectForm, description: event.target.value })} /></label>
            <label>项目状态<select value={projectForm.status} onChange={(event) => setProjectForm({ ...projectForm, status: event.target.value as ProjectStatus })}>{projectStatuses.map((status) => <option key={status}>{status}</option>)}</select></label>
            <button className="primary" onClick={saveProject}>保存项目</button>
          </>
        ) : editingEventId ? (
          <>
            <div className="section-header slim"><h2>{editingEventId === "new" ? "添加事件" : "编辑事件"}</h2><button className="ghost" onClick={() => setEditingEventId(null)}><X size={16} /></button></div>
            <label>事件名称<input value={eventForm.title} onChange={(event) => setEventForm({ ...eventForm, title: event.target.value })} /></label>
            <label>事件说明<textarea value={eventForm.description} onChange={(event) => setEventForm({ ...eventForm, description: event.target.value })} /></label>
            <label>事件状态<select value={eventForm.status} onChange={(event) => setEventForm({ ...eventForm, status: event.target.value as EventStatus })}>{eventStatuses.map((status) => <option key={status}>{status}</option>)}</select></label>
            <button className="primary" onClick={saveEvent}>保存事件</button>
          </>
        ) : selectedEvent ? (
          <>
            <p className="eyebrow">事件信息</p>
            <h2>{selectedEvent.title}</h2>
            <p>{selectedEvent.description || "暂无说明"}</p>
            <Stat label="状态" value={selectedEvent.status} />
            <Stat label="累计工作" value={formatDuration(selectedEvent.totalSeconds, true)} />
            <Stat label="下一步" value={selectedEvent.nextStep || "尚未记录"} />
          </>
        ) : (
          <p>选择或创建一个事件。</p>
        )}
      </aside>
    );
  }
}

function ProjectList(props: {
  projects: Project[];
  events: ProjectEvent[];
  selectedProjectId?: string;
  onSelect: (id: string) => void;
  onCreate: () => void;
}) {
  return (
    <section className="panel project-list">
      <div className="section-header slim">
        <h2>项目区</h2>
        <button className="ghost" onClick={props.onCreate}><FolderPlus size={17} /></button>
      </div>
      {props.projects.map((project) => {
        const waiting = props.events.filter((event) => event.projectId === project.id && ["待开始", "进行中", "已完成一部分"].includes(event.status)).length;
        return (
          <button key={project.id} className={props.selectedProjectId === project.id ? "project-card active" : "project-card"} onClick={() => props.onSelect(project.id)}>
            <div>
              <strong>{project.name}</strong>
              <span>{waiting} 个待办事件</span>
            </div>
            <small>{project.status}</small>
            <ChevronRight size={16} />
          </button>
        );
      })}
    </section>
  );
}

function Achievements({ data }: { data: AppData }) {
  const sessions = useMemo(() => completedSessions(data), [data]);
  const now = new Date();
  const todayKey = dateKey(now);
  const weekStart = startOfWeek(now);
  const month = now.getMonth();
  const year = now.getFullYear();
  const todaySeconds = sessions.filter((session) => dateKey(session.endedAt!) === todayKey).reduce((sum, session) => sum + session.effectiveSeconds, 0);
  const weekSeconds = sessions.filter((session) => new Date(session.endedAt!) >= weekStart).reduce((sum, session) => sum + session.effectiveSeconds, 0);
  const monthSeconds = sessions.filter((session) => {
    const date = new Date(session.endedAt!);
    return date.getFullYear() === year && date.getMonth() === month;
  }).reduce((sum, session) => sum + session.effectiveSeconds, 0);
  const totalSeconds = sessions.reduce((sum, session) => sum + session.effectiveSeconds, 0);
  const sessionStatsByDay = new Map<string, { seconds: number; count: number }>();
  for (const session of sessions) {
    const key = dateKey(session.endedAt!);
    const current = sessionStatsByDay.get(key) ?? { seconds: 0, count: 0 };
    sessionStatsByDay.set(key, { seconds: current.seconds + session.effectiveSeconds, count: current.count + 1 });
  }
  const heatmapMonths = Array.from({ length: 6 }, (_, index) => {
    const monthDate = new Date(year, month - 5 + index, 1);
    const monthYear = monthDate.getFullYear();
    const monthIndex = monthDate.getMonth();
    const dayCount = new Date(monthYear, monthIndex + 1, 0).getDate();
    const blankDays = monthDate.getDay();
    const days = [
      ...Array.from({ length: blankDays }, (_, blankIndex) => ({ key: `${monthYear}-${monthIndex}-blank-${blankIndex}`, blank: true as const })),
      ...Array.from({ length: dayCount }, (_, dayIndex) => {
        const day = dayIndex + 1;
        const date = new Date(monthYear, monthIndex, day);
        const key = dateKey(date);
        const stats = sessionStatsByDay.get(key) ?? { seconds: 0, count: 0 };
        return { key, blank: false as const, day, seconds: stats.seconds, count: stats.count };
      })
    ];
    const seconds = days.reduce((sum, day) => (day.blank ? sum : sum + day.seconds), 0);
    return {
      key: `${monthYear}-${monthIndex}`,
      label: monthDate.toLocaleDateString("zh-CN", { year: "numeric", month: "long" }),
      seconds,
      days
    };
  });

  return (
    <section className="workspace achievements">
      <section className="panel">
        <p className="eyebrow">成就区</p>
        <h1>这些时间已经真实地投入到了你的项目中。</h1>
        <div className="stats-row">
          <Stat label="今日工作" value={formatDuration(todaySeconds, true)} />
          <Stat label="本周工作" value={formatDuration(weekSeconds, true)} />
          <Stat label="本月工作" value={formatDuration(monthSeconds, true)} />
          <Stat label="累计工作" value={formatDuration(totalSeconds, true)} />
        </div>
      </section>
      <section className="panel heatmap-panel">
        <div className="section-header slim"><h2>月度工作热力</h2><span>完成会话 {sessions.length}</span></div>
        <div className="monthly-heatmap">
          {heatmapMonths.map((monthItem) => (
            <section key={monthItem.key} className="month-block">
              <div className="month-heading">
                <strong>{monthItem.label}</strong>
                <span>{formatDuration(monthItem.seconds, true)}</span>
              </div>
              <div className="weekday-row">
                {["日", "一", "二", "三", "四", "五", "六"].map((weekday) => <span key={weekday}>{weekday}</span>)}
              </div>
              <div className="month-days">
                {monthItem.days.map((day) => (
                  day.blank ? (
                    <span key={day.key} className="heat blank" />
                  ) : (
                    <span key={day.key} className={`heat day-cell level-${heatLevel(day.seconds)}`} title={`${day.key} · ${formatDuration(day.seconds, true)} · ${day.count} 次会话`}>
                      <small>{day.day}</small>
                    </span>
                  )
                ))}
              </div>
            </section>
          ))}
        </div>
      </section>
      <section className="panel">
        <div className="section-header slim"><h2>项目贡献</h2><BarChart3 size={18} /></div>
        {data.projects.map((project) => (
          <div key={project.id} className="project-total">
            <span>{project.name}</span>
            <strong>{formatDuration(project.totalSeconds, true)}</strong>
          </div>
        ))}
      </section>
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="stat">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function heatLevel(seconds: number) {
  if (seconds === 0) return 0;
  if (seconds < 1800) return 1;
  if (seconds < 3600) return 2;
  if (seconds < 7200) return 3;
  if (seconds < 14400) return 4;
  return 5;
}

function statusTone(status: EventStatus) {
  if (status === "已完成") return "done";
  if (status === "暂时搁置") return "pause";
  if (status === "不再进行") return "danger";
  return "active";
}

export default App;
