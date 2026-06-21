# Icon Maker - GitHub 开源发布计划

## 概述

将 Icon Maker 发布为 GitHub 开源项目，同时实现 GitHub Pages 在线访问 + GitHub Releases 离线下载。

---

## 步骤

### 1. 添加开源必备文件

| 文件 | 说明 |
|------|------|
| `README.md` | 中文文档：标题、截图、功能列表、在线地址、使用说明、构建方法、许可证 |
| `LICENSE` | MIT 许可证 |
| `.gitignore` | 忽略 `icon-maker.html`（构建产物） |

### 2. 当前目录结构（发布后）

```
icon-maker/
├── index.html              # GitHub Pages 入口
├── css/style.css
├── js/
│   ├── ico-encoder.js
│   ├── ico-decoder.js
│   ├── canvas-engine.js
│   ├── image-cropper.js
│   ├── image-importer.js
│   ├── ico-exporter.js
│   └── main.js
├── build.js                # 构建脚本（打包单文件）
├── icon-maker.html         # 构建产物（已加入 .gitignore）
├── README.md
├── LICENSE
└── .gitignore
```

### 3. GitHub Pages 部署

- `index.html` 在仓库根目录 → GitHub Pages 设为 `main` 分支 `/ (root)`
- 在线地址：`https://<用户名>.github.io/icon-maker/`
- 零配置，推送即生效

### 4. Releases 发布

- 每次版本更新后，运行 `node build.js` 生成 `icon-maker.html`
- 在 GitHub Releases 页面发布新版本，上传 `icon-maker.html` 作为附件
- 用户可以从 Releases 直接下载离线单文件

### 5. 用户指南（README 中说明）

| 使用方式 | 适合人群 |
|----------|----------|
| 直接访问 GitHub Pages 链接 | 有网络的人 |
| 下载 Releases 中的单文件 | 想离线使用的人（B站网盘用户） |

---

## 所需操作

1. 创建 `README.md`、`LICENSE`、`.gitignore` 三个文件
2. 初始化 Git 仓库
3. 用户在 GitHub 上创建 `icon-maker` 仓库
4. 推送到 GitHub
5. 开启 GitHub Pages（Settings → Pages → 选择 main 分支 / root）
6. 创建第一个 Release

---

## 验证方式

- 推送后等待 1-2 分钟，访问 `https://<用户名>.github.io/icon-maker/` 确认页面正常
- 下载 Release 中的 `icon-maker.html`，双击确认离线可用