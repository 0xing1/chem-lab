<div align="center">

# 反应场 · 开放式 3D 化学实验室

**基于 React 19、Three.js（R3F）与 TypeScript 的交互式三维化学实验平台，支持单文件离线构建与条件驱动反应引擎**

[![Live Demo](https://img.shields.io/badge/Live%20Demo-GitHub%20Pages-2563eb?style=flat-square&logo=githubpages&logoColor=white)](https://0xing1.github.io/chem-lab/)
[![React](https://img.shields.io/badge/React-19-0f172a?style=flat-square&logo=react&logoColor=38bdf8)](https://react.dev/)
[![Three.js](https://img.shields.io/badge/Three.js-0.188-0f172a?style=flat-square&logo=threedotjs&logoColor=white)](https://threejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-7-0f172a?style=flat-square&logo=typescript&logoColor=60a5fa)](https://www.typescriptlang.org/)
[![Tests](https://img.shields.io/badge/Vitest-140%2F140%20Pass-16a34a?style=flat-square)](#开发与验证)
[![License](https://img.shields.io/badge/License-MIT-475569?style=flat-square)](LICENSE)

[在线体验](https://0xing1.github.io/chem-lab/) · [界面预览](#界面预览) · [核心特性](#核心特性) · [架构设计](#架构设计) · [开发与验证](#开发与验证)

</div>

---

## 项目简介

**反应场（chem-lab）** 将高精度 Blender 建模器材、统一动作时间轴与纯 TypeScript 条件驱动化学反应引擎结合在浏览器端，提供**自由实验**与 **12 个分步引导实验**两种模式。所有 GLB 器材模型、Draco / Basis 解码器与课程数据均通过 `vite-plugin-singlefile` 内联为单一离线 HTML 文件，可直接双击运行或部署至静态托管平台。

---

## 界面预览

| 自由实验台（冷灰主题 · 全套分区收纳后架） | 热分解气体级联（深色主题 · 橡皮塞与导气装置） |
| :---: | :---: |
| ![自由实验台](media/screenshots/01-workbench.png) | ![热分解气体级联](media/screenshots/02-thermal-dark.png) |

| 分步实验引导（酸碱中和 + 酚酞变色） | 反应判定结果（分子 / 离子方程式与实验记录） |
| :---: | :---: |
| ![酸碱中和引导](media/screenshots/03-acid-base-guide.png) | ![反应结果与记录](media/screenshots/04-reaction-result.png) |

---

## 核心特性

### 1. 开放式 3D 实验台与精修器材
- **18 套定制 GLB 资产**：包含精修实验台、分区收纳后架（`storage-station-refined-v4`）、内外壁分离玻璃器皿（烧杯 / 锥形瓶 / 圆底试管）、贯通孔单孔橡皮塞（支持**装配 / 剖视**切换）、酒精灯、铁架台、三脚架、滴管、药匙、玻璃棒与温度计。
- **自由交互与拓扑连接**：支持自由拖拽摆放、自动对齐吸附、**`gas-flow` 导气连接**（锥形瓶 B → 双托槽支架 → 烧杯 A）与热分解专用倾斜夹持装置。
- **三套工作台色调**：支持**冷灰 / 暖灰 / 深色**即时切换，并适配物理玻璃折射（`MeshPhysicalMaterial`）、弯月面、火焰粒子、气泡、有色沉淀与噪声气团。

### 2. 条件驱动反应引擎（纯 TypeScript）
- **62 种结构化物质**：覆盖常见酸碱盐、金属单质、氧化物、指示剂与气体，追踪容器内物质的量、溶剂水量、浓度层级、温度、催化剂与 pH 估算值。
- **反应判定与级联传导**：基于 `ReactionContext` 计算 `TriggeredReaction[]` 与 `PhenomenonTimeline`，已覆盖铜与盐酸 / 浓稀硝酸、铁置换铜、CO₂ 与石灰水沉淀 / 过量溶解、氢氧化铜生成与溶解、铁离子检验、过氧化氢催化分解、碳酸氢钠热分解气体级联、酸碱中和与酚酞 / 石蕊变色。
- **可纠错实验流程**：支持提前执行、误取试剂、半量加酸、错序操作与断开导管对比，并通过统一撤回栈恢复操作前的成分与装置拓扑。

### 3. 12 个分步引导实验
按 **金属与氧化还原**、**沉淀与溶解**、**制气与检验**、**酸碱与指示剂** 四组组织；右侧面板同步展示器材清单、原料用量、步骤指引、观察重点与容器实时读数。

### 4. 统一时钟与可验证边界
- 动作动画与反应现象共享 `MotionProvider` 时钟：投料在落点接触时刻触发变化，器材归位后提交容器状态与实验记录；切换或重置实验会安全取消未提交动作。
- 页面明确标注「教学模拟」边界：液体流动、气体扩散、温度与 pH 属于教学近似，不替代真实实验测量与安全规范。

---

## 架构设计

```mermaid
flowchart LR
  UI["src/App.tsx & src/app/\n实验面板 · 读数 · 实验记录"]
  STORE["src/app/store/\nZustand labStore · 拓扑 · 撤回栈"]
  CHEM["src/chemistry/\n62 种物质 · 条件反应引擎 · 时间轴"]
  SCENE["src/scene/\nR3F Canvas · 器材装配 · 动作动画"]
  VFX["src/vfx/\n液面 · 气泡 · 沉淀 · 火焰 · 气团"]
  ASSETS["src/assets/models/\n18 套 GLB · Basis / Draco 解码"]
  DATA["src/data/\n课程章节 · 方程式 · 校验 Schema"]

  UI <--> STORE
  STORE <--> CHEM
  STORE --> SCENE
  SCENE --> VFX
  ASSETS --> SCENE
  DATA --> UI & CHEM
```

### 目录结构

```text
chem-lab/
├── index.html                  # 应用入口（内联 SVG 图标与 SEO 元数据）
├── src/
│   ├── App.tsx                 # 主工作区、实验选择与主题切换
│   ├── app/                    # 实验引导面板、状态管理（labStore / heatingRig）
│   ├── chemistry/              # 62 种物质目录与纯 TS 条件反应引擎
│   ├── domain/                 # 器材状态、实验动作契约、持久化与课程审计
│   ├── data/                   # 教材章节、知识点、方程式与 Zod 校验
│   ├── scene/                  # Three.js / R3F 场景、GLB 加载、导管与运动时钟
│   ├── vfx/                    # 化学现象粒子与着色器效果
│   ├── assets/                 # 在用 GLB 模型注册表与解码器
│   └── styles/                 # 开放实验室三套主题样式
├── public/                     # GLB 模型公开副本、Basis / Draco 解码器与模型清单
├── scripts/                    # Blender 建模脚本、数据校验与 GLB 检测工具
├── tests/                      # 21 组 Vitest 单元测试与 Playwright E2E 用例
├── media/                      # 矢量图标与桌面端实拍截图
├── vite.config.ts              # vite-plugin-singlefile 单文件离线构建
└── LICENSE                     # MIT
```

> 各 GLB 模型的来源、协议与三角面统计见 [`public/models/MODELS_MANIFEST.md`](public/models/MODELS_MANIFEST.md)。

---

## 开发与验证

```bash
# 安装依赖
npm install

# 启动本地开发服务器
npm run dev

# 一键校验（课程数据 + Vitest 单测 + TypeScript 检查 + 单文件构建）
npm run verify
```

常用独立命令：

| 命令 | 说明 |
| :--- | :--- |
| `npm run check:data` | 校验课程结构、知识点关联与方程式 Schema |
| `npm test` | 运行 Vitest 单元测试（包含几何射线检测、GLB 副本一致性与反应引擎） |
| `npm run typecheck` | TypeScript 类型检查（`tsc --noEmit`） |
| `npm run build` | 生成单文件离线版 `dist/高中化学虚拟实验室.html`（~12.6 MB，gzip ~3.7 MB） |
| `npm run inspect:models` | 校验 `public/models/` 下 GLB 文件头与包围盒 |

### 实测验证结果
- `npm run check:data`：21 章 / 127 知识点 / 96 方程式 / 46 实验 / 11 组反应规则校验通过
- `npm run typecheck`：0 报错
- `npm test`：**21 / 21 测试文件、140 / 140 用例全部通过**
- `npm run build`：单文件离线构建成功（gzip 约 3.73 MB）
- 无头 Chrome（WebGL）子路径模拟验证：页面正常渲染，`console` 报错 0

---

## 在线体验

部署于 GitHub Pages（由 `gh-pages` 分支托管编译后的单文件 `index.html`）：

- **[https://0xing1.github.io/chem-lab/](https://0xing1.github.io/chem-lab/)**

> 提示：首屏需加载内联的 3D 模型与 WASM 解码器（gzip 约 3.7 MB），首次打开请稍候数秒。

---

## 许可与说明

- 本项目源码采用 [MIT License](LICENSE) © 2026 0xing1
- 外部 CC0 模型、Blender 建模流程参考及第三方依赖许可详见 `public/models/MODELS_MANIFEST.md`
