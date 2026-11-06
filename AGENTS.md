# hlink 项目规则

- 使用 `package.json` 指定的 Node.js 和 pnpm，沿用 pnpm workspace。`packages/core` 维护硬链接核心行为，`packages/cli` 和 `packages/app` 复用核心能力。
- 修改扫描、过滤或链接行为时，用临时目录验证源文件与目标文件，重点检查已有链接、重复执行和错误报告。
- 核心或跨包行为运行 `pnpm test`，Web 界面可用 `pnpm app:dev`，按范围运行 `pnpm build:app`、`pnpm build:cli` 或 `pnpm build`。仓库的 `pnpm lint` 会自动改写文件。
