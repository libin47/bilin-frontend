
# 概述
这里是一个个人空间网站，采用**前端、管理端、API端**分离架构，并集成图床功能，支持图片上传、缩略图生成等操作。

已实现：常规首页与图片首页、说说、随笔（博客）、相册、足迹、游戏等展示模块，并为每个模块设计了不同的风格。

此处为前端，请配合[API端](https://github.com/libin47/bilin-server)与[管理后台](https://github.com/libin47/bilin-admin)进行使用。



## 展示图
![展示图](./pic/图片首页.png)
![展示图](./pic/常规首页.png)
![展示图](./pic/说说.png)
![展示图](./pic/随笔.png)
![展示图](./pic/相册.png)
![展示图](./pic/足迹.png)
![展示图](./pic/游戏.png)

# 博客前台（bilin-frontend）

基于 React 19 + React Router 8（SPA 模式）+ Vite 8 + Tailwind CSS 4 + openapi-fetch 构建的公开站点前端，生产环境为纯静态资源，由宿主机 Caddy 托管。

## 已完成功能清单

### 首页

- 静态首页：随机背景图（主色调 + LQIP 渐进加载）、书籍纹理玻璃卡片、最近随笔 / 说说 / 相册 / 游戏 / 足迹行程 / 收藏站点 / 关于等模块；行程卡片采用票根样式。
- 图片首页：主题切换、交互点展示；交互点按中心点 `x/y` + `scale` 等比渲染，支持默认 / 悬停 / 点击图片同位覆盖。
- 交互点 alpha 命中检测：基于离屏 canvas 读取透明度，仅非透明区域触发点击和悬停；图片跨域不可读时自动降级为矩形命中。
- 静态首页足迹地图：汇总全部已到访省份并按 `/footprints` 风格染色，显示最近行程足迹与路线。
- 首屏加载动画：旧站太阳标识、暖纸色圆形背景，退出时背景淡出并沿 Z 轴放大淡出。

### 随笔与评论

- 随笔书架总览、分类筛选、时间线、随笔详情、上下篇翻页、关联足迹筛选。
- 随笔详情：标题与时间居中，按「日期 · 天气 · 心情」展示；正文图片 LQIP 占位淡入；正文链接暖棕色下划线、表格居中横向滚动、段落首行缩进、列表嵌套样式及按 `<li>` 边界分页。
- 翻阅体验：触摸左右滑动翻篇、篇次显示、书签栏；书架翻页书脊阴影与最后一页空白补齐。
- 权限控制：hidden 内容对游客返回 404；受限内容支持登录 / 权限解锁提示。
- 评论：嵌套回复、评论状态 / 归属地 / 时间展示、提交限流提示、评论目标覆盖随笔分类、游戏、足迹等模块。

### 相册、游戏、足迹与行程

- 相册总览 `/albums`、相册页 `/albums/[num]`、卷页 `/albums/[num]/[num]`：暖色纸纹背景、拍立得卡片、封面与预览图主色调 / LQIP、卷访问量、受限卷答题解锁。
- 卷页支持长描述自动换行、日期与 EXIF 信息展示（EXIF 气泡含焦距等效换算）；移动端至少两列瀑布流，仅极窄屏回退单列。
- 游戏模块：浅色赛博朋克主题、跟随鼠标光晕、透视网格、扫描光束、故障层叠文字、霓虹切角卡片；标签筛选；「正在游玩 / 游戏列表」分区，支持「想玩」等状态展示。
- 游戏详情：PC 端前后 3 款 + 当前款顶部导航，移动端前 1 后 1；综合评分环与维度评分雷达图，维度说明跟随鼠标浮动显示；封面 / 横幅 LQIP 渐进加载。
- 足迹：国家 → 省 → 市三级下钻地图、面包屑返回、涂色规则、图钉与标签样式、纸纹背景；足迹详情自动定位对应地图层级并适配直辖市。
- 行程：票根风格行程卡片与详情页、行程封面 LQIP；被随笔引用或含有足迹的行程按后端规则限制操作。

### 其他页面与通用能力

- 时光机：说说、随笔、相册、游戏、足迹与行程按日聚合时间线。
- 说说、友链（申请弹窗）、收藏 / 站点画廊、全站搜索弹窗（毛玻璃效果）、关于页与自定义页面、404 页面。
- 登录、注册、邮箱验证码、两步重置密码、个人中心 `/me`（资料 / 头像 / 密码 / 退出）；登录注册页与重置密码页背景 LQIP。
- 全站图片预览（Lightbox）：PC 滚轮以鼠标位置为中心缩放、拖拽平移、双击缩放还原；移动端双指缩放、左右滑动切换图片、放大后单指平移；预览打开时锁定背景滚动。
- 主色调 + LQIP 渐进加载覆盖静态首页背景、游戏、随笔 / 分类、相册、足迹 / 行程、收藏站点、时光机、登录注册背景、页面正文图片、图片首页交互点与弹窗图片。
- 动态 SEO：标题、描述、关键词、favicon 来自站点配置，受限页面输出 `noindex`；`sitemap.xml`、`robots.txt` 由后端生成并由 Caddy 反代。
- 版本展示：顶部导航「更多」下拉菜单最下方与移动端抽屉「更多」分组下方展示「前端 v版本 · API v版本」；前端版本来自 `package.json`，API 版本来自 `/api/v1/site/config` 的 `api_version`。

## 目录结构

```text
bilin-frontend/
├─ app/
│  ├─ routes.ts             # 路由表
│  ├─ root.tsx              # 根布局、主题、首屏加载动画与动态 favicon
│  ├─ app.css               # 全站样式与响应式样式
│  ├─ routes/               # 页面路由（首页、随笔、相册、游戏、足迹、账号等）
│  ├─ components/           # 评论、Lightbox、地图、搜索、SmartImage 等
│  └─ lib/                  # api、markdown、seo、theme、schema.d.ts（生成类型）
├─ public/                  # favicon、首屏加载标识等静态资源
├─ build/                   # 构建产物（client 静态资源、server 入口）
├─ .env.development         # 开发环境变量（/api 走 Vite 代理）
├─ .env.production          # 生产 API 与图床域名
├─ react-router.config.ts   # SPA 模式与首页预渲染配置
├─ vite.config.ts           # 端口 5173 与 /api 代理
├─ Dockerfile               # 可选容器运行方式（生产推荐静态部署）
└─ package.json
```

## 快速部署方案

生产环境不运行 Node 服务，只部署静态构建产物：

1. 准备目录与 Node 环境（推荐 Node 22+ / 24 LTS）：

```bash
mkdir -p /home/bilin/BilinSpace/bilin-frontend
```

2. 基于 `.env.production` 构建（默认已配置 `VITE_API_BASE_URL=https://server.wind-watcher.cn` 与 `VITE_IMAGE_BASE_URL=https://image.wind-watcher.cn`）：

```bash
cd bilin-frontend
npm ci
npm run build
```

也可以在构建前临时覆盖环境变量：

```bash
VITE_API_BASE_URL=https://server.wind-watcher.cn \
VITE_IMAGE_BASE_URL=https://image.wind-watcher.cn \
npm run build
```

3. 同步静态文件：

```bash
rsync -av --delete build/client/ /home/bilin/BilinSpace/bilin-frontend/
```

4. 由宿主机 Caddy 托管 `wind-watcher.cn` / `www.wind-watcher.cn`，静态根目录指向 `/home/bilin/BilinSpace/bilin-frontend`，并配置：

- `try_files {path} /index.html` 支持 SPA 路由回退；
- `/api/*`、`/sitemap.xml`、`/robots.txt` 反代到 `127.0.0.1:5000`；
- 图床域名保留 `Access-Control-Allow-Origin: *`，确保交互点 alpha 命中检测正常。

Caddy 配置与重载步骤见 [caddy/README.md](../caddy/README.md)。后端部署见 [bilin-server/README.md](../bilin-server/README.md)。

## 开发调试步骤

### 1. 启动后端与图片服务

- 后端：在 `bilin-server` 启动 Waitress / Flask，监听 `127.0.0.1:5000`；
- 图片：需要验证图片、缩略图和交互点 alpha 检测时，可在 `caddy` 目录运行：

```bash
./caddy.exe run --config Caddyfile.dev
```

`:8081` 提供图片服务；在管理后台「设定 → 图床」将图床基础 URL 设为 `http://localhost:8081`。

### 2. 启动前端开发服务器

```bash
cd bilin-frontend
npm install
npm run dev
```

访问 `http://localhost:5173`。`.env.development` 中 `VITE_API_BASE_URL=` 为空，`/api` 由 [vite.config.ts](vite.config.ts) 代理到 `http://127.0.0.1:5000`，保证开发环境同源携带 Session Cookie。

### 3. 常用命令

```bash
npm run dev        # 启动开发服务器（5173）
npm run build      # React Router 生产构建，输出 build/client 与 build/server
npm run typecheck  # React Router typegen + TypeScript 类型检查
npm run api:gen    # 根据 ../bilin-server/openapi.json 生成 app/lib/schema.d.ts
npm run start      # 可选：运行 build/server（生产静态部署不需要）
```

### 4. 接口变更流程

1. 修改后端接口 / schema；
2. 在 `bilin-server` 执行 `python scripts/export_openapi.py`；
3. 在本目录执行 `npm run api:gen`；
4. 执行 `npm run typecheck` 与 `npm run build` 验证。

## 开发须知与注意事项

- **API 地址是构建时变量**：`VITE_API_BASE_URL`、`VITE_IMAGE_BASE_URL` 会被 Vite 编译进静态文件，修改后需要重新构建；不要误以为修改服务器环境变量即可生效。
- **前端版本注入**：前台版本取自 `bilin-frontend/package.json` 的 `version`，由 `vite.config.ts` 通过 `__APP_VERSION__` 编译进构建产物；修改版本号后需重新 `npm run build` 并部署。API 版本由后端独立配置，无需重新构建前台即可更新显示。
- **避免跨站 Cookie 问题**：开发期必须通过 Vite 同源代理访问 `/api`，不要直接把 `VITE_API_BASE_URL` 指向不同域名或 IP 调用后端，否则可能出现登录态丢失或 Cookie 不携带。
- **生产构建入口**：发布以 `npm run build` 为准；`npm run typecheck` 仅做类型检查。`build/server` 只在自行运行 `npm run start` 或使用容器内 React Router 服务时需要，当前生产由 Caddy 托管 `build/client`。
- **交互点数据**：交互点已改为 `x/y` 中心点 + `scale`，旧版 `x/y/w/h` 数据未迁移，需要在管理后台删除旧交互点或重新配置。
- **交互点图片**：透明底交互点不再显示 `SmartImage` 的主色调 / LQIP 占位背景；alpha 检测依赖图床 CORS，图床未返回 `Access-Control-Allow-Origin` 时会降级为整矩形命中。
- **图片 LQIP 与缓存加载**：图片首页背景在浏览器缓存命中时会主动检查 `img.complete && naturalWidth > 0`，避免返回首页后 `onLoad` 不触发导致持续模糊；修改相关逻辑时需保留该处理。
- **移动端**：移动端首页仅展示静态首页，不加载图片首页主题；相册总览、相册页、卷页在 300px 以上保持两列；Lightbox 支持双指缩放和左右滑动切换，切换图片时不再渲染全屏占位层。
- **受限内容**：后台可见性与权限字段由后端控制，隐藏内容对游客返回 404；不要在前端绕过权限直接请求受限接口。
- **样式约定**：正文列表符号依赖显式 `list-style-type`（Tailwind 预重置会清空默认列表样式）；首屏加载动画使用 `animation-fill-mode: both` 并通过动画结束事件卸载，避免结束闪现。
