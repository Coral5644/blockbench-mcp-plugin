# 这个 fork 改了什么

上游：[jasonjgardner/blockbench-mcp-plugin](https://github.com/jasonjgardner/blockbench-mcp-plugin)，GPL-3.0-only，从主分支 `97a8a80`（1.10.1 之后）分出。每处改动单独提交，方便合并上游更新，也方便给上游提 PR。

| 改动 | 位置 |
| ---- | ---- |
| `delete_offscreen_view` 能删掉视图：绕过 Blockbench `OrbitControls#dispose` 引用不存在的 `onContextMenu` | `lib/views.ts` |
| 新工具 `sample_animation`：一次调用按多个时刻摆姿势，返回各骨骼的世界坐标和旋转，窗口被挡住也准 | `server/tools/animation/sample.ts` |
| 关键帧数值不写成科学计数法（Blockbench 把 `-8e-05` 算成 −5）；`bbmodel_validate_animations` 新增 `number_notation` 检查 | `server/tools/animation/shared.ts`、`headless/edit/operations.ts`、`headless/gates/animation.ts` |
| 穿插检查对旋转方块按实际朝向计算，不再只看外包围盒 | `headless/geometry/obb.ts`、`headless/gates/geometry.ts` |
| 动画检查的 `summary` 带 `unchecked_channels`：有多少通道含 Molang、没查到 | `headless/tools/validate.ts` |
| `blockbench_launch` 按 `.bbmodel` 文件关联找装在别处的 Blockbench | `headless/app/desktop.ts` |

## 构建与测试

```sh
bun install
bun x tsc --noEmit
bun test        # 子进程类测试要求 PATH 里有 bun；Windows 上 CLI agent 有一项在上游就失败
bun run build   # 产出 dist/mcp.js
```

## 合并上游更新

```sh
git fetch upstream
git merge upstream/main
```

上游已经采纳或用别的办法修好的，合并时以上游为准，并从上表删掉。
