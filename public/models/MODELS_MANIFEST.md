# 化学实验室器材模型清单

下表五个早期模型均为二进制 glTF 2.0（GLB），已检查文件头前四字节为 `glTF`。表内模型均小于 5 MB，纹理已内嵌。历史收纳模型可能超过该体积。现用资源以 `src/assets/modelRegistry.ts` 和下文对应装配说明为准。

| 文件 | 大小 | SHA-256 | 原始包围盒尺寸（X × Y × Z，米） | 子节点 / 子网格 | 来源 | 协议 |
| --- | ---: | --- | --- | --- | --- | --- |
| `beaker.glb` | 108,584 B | `e91f2dde483c341ca345175ce35740308a5597184b7db9510864ec6d99aa664b` | 0.07759 × 0.09860 × 0.07198 | `beaker_250_mesh` / `beaker_250_mesh` | [tevy Beaker 250 ml](https://tevy.dev/models/beaker-250-ml) | CC0-1.0 |
| `erlenmeyer_flask.glb` | 1,202,836 B | `39728d14de4579abc7c1462611c5caf2e9a2bdaacffd983c35454b2b35f512b4` | 1.16939 × 1.89363 × 1.17200 | `Mesh` / `mesh-0` | [Mint Glass Erlenmeyer Flask](https://mint.gg/free-3d-models/glass-erlenmeyer-flask) | CC0-1.0 |
| `test_tube.glb` | 1,704,604 B | `2d13aa4d6bcf666e0809cbdf0e59d8aa2cace8f1463ae8ea37c5b9a4f94a28e9` | 0.65587 × 1.90609 × 0.65033 | `Mesh` / `mesh-0` | [Mint Glass Test Tube](https://mint.gg/free-3d-models/glass-test-tube) | CC0-1.0 |
| `alcohol_lamp.glb` | 1,286,140 B | `28033b83c67d872389fc7eb0a4080665f25d548c98f86382a79e14d240a38421` | 1.90318 × 1.61688 × 1.15898 | `Mesh` / `mesh-0` | [Mint Alcohol Spirit Lamp](https://mint.gg/free-3d-models/alcohol-spirit-lamp) | CC0-1.0 |
| `stand_tube.glb` | 1,562,556 B | `7102fd99e26f45c875c2bc0d73787cc88d0f32d63d314ac3185098c9ce6d0936` | 0.73325 × 1.90431 × 0.91335 | `Mesh` / `mesh-0` | [Mint Laboratory Ring Stand](https://mint.gg/free-3d-models/laboratory-ring-stand) | CC0-1.0 |

## 校验方式

- `node scripts/inspect-models.mjs` 会重新读取 GLB header、节点名、子网格名和 POSITION accessor 包围盒。
- 模型加载使用显式 `GLTFLoader`，并配置 `DRACOLoader`、`MeshoptDecoder` 和 `KTX2Loader`。Draco 与 Basis transcoder 使用相对路径，同时通过 `LoadingManager` 将 Basis JS/WASM 映射到构建内联资源，支持开发服务器和离线 `file://` 预览。
- 加载后的模型使用 `THREE.Box3` 按注册表目标高度等比缩放，X/Z 居中，底部对齐到局部 `y = 0`。
- 玻璃器皿保留原几何和纹理，材质转换为 `MeshPhysicalMaterial`，使用 transmission、roughness、depthWrite 与双面渲染改善浅色主题下的可见性。

## 本地 Blender 器材与运动挂点

- `lab-tools.glb` 来自 `scripts/create-bench-tools.py`，495,348 B，SHA-256 为 `cb14dff76829a3c44e4be486c7c730ac4a428a3296a4df5a79f989fcb90bb038`。69 个网格，原始包围盒 1.1600 × 0.8165 × 0.8830。包含三脚架、温度计、滴管、试剂架、玻璃棒和弯管。未连接时使用 Conduit 节点，接装后导管和输气动画共用当前端点确定的路径。
- `dose-tools.glb` 由 Blender MCP 执行 `scripts/create-dose-tools.py` 生成，89,584 B，SHA-256 为 `ae50330ead6c684a37a414ad3a1a957a522c8e78aac95f6ffec5ac0fcff27a0f`。原始包围盒 0.958 × 0.394 × 0.392，MicroSpoon 包含 Dished bowl 与 Rounded grip，DoseJar 包含 Wide mouth glass、Label 与 Band。两组模型在加载时分别归一化，药匙以匙头为转轴。
- 瓶口、灯芯等挂点采用归一化后的模型局部坐标。酒精灯和灯帽位于同一网格，灯芯位置约为 (-0.114, 0.535, 0)。换模型时应重新检查该位置及三脚架网面，避免火焰偏移或穿透容器。

## Blender 生成的实验台

- lab-bench.glb 由 Blender MCP 建模导出，含 34 个命名部件，包围盒 7.40000 × 1.09000 × 4.10000，文件大小 530,684 B。
- GLB 文件头有效，src/assets/models 与 public/models 副本 SHA-256 相同，为 61818a0fdb2ea86fafbb3fbb553062e5b7251d96ced86a77494c5133abe49ce7。
- 可编辑源文件为 scripts/lab-bench-source.blend，重新导出入口为 scripts/export-lab-bench.py。
- 建模流程参考 GitHub blender-skills 仓库的 blender-modeler 技能，MIT 许可，修订 7b6c2b12b00c9774d4e504f785db32ce9761f250。仓库地址 https://github.com/arjun988/blender-skills。

### 新增本地模型

`rubber-stopper.glb` 由 `scripts/create-rubber-stopper.mjs` 导出，两个副本均为 187,888 B，SHA-256 为 `9eb94aabd0520f89edb94c00649b09dac7c106e2243a17d59ef15b53d6bb8210`。包围盒 0.264 × 0.264 × 0.320，单位为场景单位。`Assembled` 和 `Cutaway` 共享截面定义。橡皮塞孔半径与玻璃管外半径均为 0.023，玻璃管内半径为 0.016，外端与软管套口重合 0.043。GLB +Z 从管内指向外端，装配映射到试管局部 +Y。运行 `npm exec vitest -- run tests/unit/rubber-stopper-model.test.mjs` 检查副本、轴向贯通、径向接合、瓶口和提管前后端点。旧 `.py` 脚本仅用于复现实心旧版。

## 精修实验台

当前实验台使用 `workbench-precision.glb`，421244 B，12420 个三角面，SHA-256 为 `08EEC0B641ABDD59439DC1BE92B79A807C17F6F31DD30106B519081DB0B8FA0F`。由 Blender 5.3 运行 `scripts/create-precision-bench.py` 生成，材质为本地制作的纯色 PBR 材质，不依赖外部贴图。旧版 `lab-bench.glb` 和源工程保留用于对照。

台面高度以 `TABLE_Y` 为准。抽屉锁孔与锁芯共用封闭网格，避免用独立色块叠加。修改外框后须按实际包围盒归一化，并运行 `npm exec vitest -- run tests/unit/precision-bench.test.mjs` 核对工作面落点。

## 实验台收纳区 v2（历史版本）

storage-station-refined-v2.glb 是历史模型，当前注册版为 v4。v2 与 v3 文件继续保留作对照。生成脚本为 scripts/create-storage-station.py。

## 烧杯和圆底试管

本地脚本 scripts/create-precision-glassware.py 在 Blender 5.3 中生成敞口玻璃壳体。烧杯导流嘴向一侧伸出，玻璃内腔和液面沿局部轴线对齐。刻线用于观察相对液位。试管具有独立内外壁、卷边和圆底。历史版 beaker.glb 和 test_tube.glb 仍保留。

| 文件 | 字节 | 三角面 | SHA-256 |
| --- | ---: | ---: | --- |
| precision-beaker.glb | 297784 | 16128 | 4aede8ce2c7b4d980bf86efa58b46e1c967202d8f668fddc97a25ba7e10473ee |
| precision-tube.glb | 282296 | 15616 | 3e16dc6027db40c9e193aeae61b0f376bb0b4f76ef191044d7c4888ae8424b0c |

项目 Vitest 经 Vite 解析实际液面参数。候选检查时设置 LAB_GLASS_CANDIDATE 为 Blender 导出目录，正式检查时移除该变量并核对打包与公开副本。两次均执行 npm exec vitest -- run tests/unit/precision-glassware.test.mjs。需要保存测量值时分别为 LAB_GLASS_REPORT_DIR 指定新目录，普通测试不产生报告文件，已有报告会受到独占写入保护。

## 现用器材和渲染接口

锥形瓶由 scripts/create-precision-flask.py 生成，GLB 中直接包含回折瓶口、内壁和底面。小件来自 scripts/create-instruments.py，分别使用 heat、dosing、accessories 生成独立的 studio 系列 GLB。Blender 源文件和历史模型随各批预览保留。src/assets/modelRegistry.ts 记录在用资源及装配位置。

胶帽 SqueezeBulb 和液柱 PipetteCharge 用仪器局部坐标建模。缩放时必须在 toolMotion.ts 补偿支点偏移。改名或调整高度时同步更新 tests/unit/studio-assets.test.mjs 与 tests/unit/instrument-motion.test.ts。运行 npm run verify 后执行 node scripts/review-experiments.mjs dist/高中化学虚拟实验室.html 输出新目录，逐项复查离线画面和时间记录。

## 实验台收纳区 v4（当前注册版）

`src/assets/modelRegistry.ts` 使用 `storage-station-refined-v4.glb`。建模脚本为 `scripts/create-storage-station.py`。`src/assets/models/` 和 `public/models/` 中的副本各 2,637,724 字节，SHA-256 均为 `5bd1f1ea7dff9ff65e80c75d66aa7246bd08f7c0c30ea0acd3b76feb86cdfb92`。原始版和 v1 至 v3 保留供回溯。离线 HTML 的收纳台只内嵌 v4。

导出文件含 191 个带网格的节点。部分网格含多个材质图元，Three.js 解码后得到 200 个 Mesh 实例，合计 408,244 个三角面。归一化前的包围盒按 Three.js 的 X、Y、Z 顺序为 7.325 × 0.8225 × 0.84835，Y 轴朝上。统计以导出的 GLB 及解码结果为准。当前脚本没有对 v4 逐网格验证流形性。

场景将后架分为试管架、玻璃器皿、试剂区、清洗与工具四区。上层架板与独立器材由场景组装。`ModelAsset.tsx` 按单件器皿的局部高度计算玻璃口沿、底部和高光，保留硝酸瓶与酚酞瓶的琥珀色。点击分区可查看器材名、容量或试剂名。

空台只展示后架。自由操作、自由取料和分步实验共用取用逻辑，器材从对应架位移往工作位置，取走的器材在架上隐藏。待所需模型和取用动画全部就绪后，才启动操作时间轴。调整模型原点、部件名称或架位时，同步核对 `labStore.ts` 的 `storagePositions` 和 `LabCanvas.tsx` 的分区、标签与隐藏部件。

### 分区收纳初版离线验收

2026-12-25 在同一工作区依次通过 `npm run typecheck`、`npm test`（23 个文件，145 项）、`npm run build`、`npm run verify:release`、`npm run test:e2e`（30 项）、`npm run test:e2e:experiments`（20 项）和 `npm run test:e2e:drag`（1 项）。拖拽检查在自由模式等镜头稳定后移动烧杯，同步核对锥形瓶位置与导管连接。

用桌面 Chrome 离线打开交付 HTML，逐图检查 320、360、390、768、1024、1440 像素宽度下的 35 张实拍。空台全貌可见完整后架，分区近景可辨器皿轮廓、高光和名称，取料与滴加时主要操作区域清晰。所测画面未发现标签交叠或横向溢出。手机宽度使用浏览器视口模拟，未在实体手机上验收。

## 自由实验导管承托与胶头滴管归位

- 自由装置由带单孔塞的锥形瓶 B 向敞口烧杯 A 导气。瓶口复用 `rubber-stopper.glb`，接收端用杯口夹固定直玻璃管。后架上的 `studio-conduit.glb` 是收纳模型。装配后的管壁和流动效果由 `GasConduit.tsx` 沿同一条路径生成。热分解场景仍用带塞试管 A 和接收瓶 B，其专用夹具与取管顺序独立。
- `HoseStand` 复用 `studio-retortstand.glb` 的底座和立柱，装配时隐藏原环夹，在横臂端加双托槽。两段曲线在托槽中心水平相切。移动任一容器时同步更新管线和架位，校验跨度及旋转后的底座边界。拔塞后收回软管、支架，容器保持原位。跨度、托槽高度和横臂长度在 `FREE_RIG` 中按场景单位定义，只用于教学示意。
- `studio-dropper.glb` 是胶头滴管。实验清单显示可能用到的器材，实际场景按动作取出。滴加结束时沿回程曲线对准 v4 后架，缩放匹配架上模型的 `0.52 × 0.94`。撤回、清台和切换实验应复核架位与工作区，避免出现两支滴管。

### 承托和归架的验收方法

先运行 `npm test -- tests/unit/open-lab.test.ts tests/unit/rubber-stopper-model.test.mjs tests/unit/motion.test.ts tests/unit/experiment-choices.test.ts`。核对托槽切线、最短与最长跨度、底座间隙、封口限制和撤回。构建后执行三组离线 Playwright，旋转观察杯口夹、托槽、底座和瓶塞，拔塞后拉远容器应拒绝重接。运行酸碱指示剂实验，滴加时检查架位腾空，滴加结束后检查托盘上的胶头滴管和台面剩余器材。

2026-12-25 承托版依次通过类型检查、151 项 Vitest、构建、离线资源检查、30 项主流程、20 项实验与 1 项拖拽。用同一份离线 HTML 完成六种宽度的 42 张画面复核和 5 张装置专项复核。未改动历史 GLB，未做实际软管力学或气密性测量。
