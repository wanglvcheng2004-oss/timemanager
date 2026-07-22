# Project Studio

Project Studio 是一款本地优先的桌面项目工作台，适合用来管理长期项目、拆分可执行事件，并记录每一次真实投入的工作时间。

它不强调复杂排期，而是围绕一个更轻的工作流展开：选择项目，选择当前事件，开始计时，结束时留下进展、下一步或搁置原因。所有数据默认保存在本机，支持导出为 JSON、CSV 和 Markdown。

## 主要功能

- 项目区：创建、编辑、归档项目，维护项目事件。
- 事件管理：默认隐藏已完成事件，通过“已完成的事件”按钮单独查看。
- 工作区：在事件选择栏直接开始工作，支持正向计时、暂停、继续和结束汇报。
- 结束汇报：记录完成内容、下一步、成果位置、搁置原因或不再进行原因。
- 成就区：统计今日、本周、本月和累计工作时间，并按月份和日期显示绿色热力图。
- 数据导出：支持导出 JSON、CSV、Markdown，也可以打开本地数据目录。
- 便携使用：Electron 便携版构建，不依赖云端账号。

## 技术栈

- React 19
- TypeScript
- Vite
- Electron
- lucide-react

## 本地开发

```bash
npm install
npm run dev
```

开发命令会同时启动 Vite 和 Electron。

## 验证与构建

```bash
npm run typecheck
npm run build
npm run dist
```

`npm run dist` 会生成 Windows 便携版，产物输出到 `release/`。

## 数据位置

应用数据保存在 Electron 的 `userData` 目录下：

```text
data/project-studio.json
data/backups/
```

每次保存前会尝试生成备份，方便在误操作后恢复。

## 项目理念

Project Studio 把重点放在“下一件可以推进的事”上。项目提供方向，事件承载动作，工作记录留下证据；当时间慢慢累积，成就区会把这些投入变成可见的热力图。
