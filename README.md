# MiniBlog

原生 HTML、CSS 和 JavaScript 单管理员博客，无需安装依赖。默认主题 Cactus White 不兼容 Hexo。

## Docker 镜像更新

镜像将 Bun 和系统文件、后端、管理后台、默认主题分层打包。在 1Panel 更新时，保留旧镜像直到新镜像拉取完成，Docker 会复用本机已有的相同层。首次切换到这个版本、清理本地镜像后或升级运行时后，可能需要重新下载约 84 MB。镜像列表显示的是完整大小，实际更新流量取决于缺少的层。

构建使用固定摘要的 Bun 基础镜像。维护时请定期检查上游更新，升级 Bun 或系统依赖时同步更新 Dockerfile 的版本和摘要。GitHub Actions 会无缓存重建运行时层，核对其内容与发布镜像一致。

## 启动

安装 Bun 1.5.0 后进入解压目录。

```sh
bun app.js
```

Windows 可运行 `pwsh -File .\start.ps1`。

首页 http://127.0.0.1:3210/ 。本机首次启动后立即访问 http://127.0.0.1:3210/admin/ 设置至少 10 字符的密码，无需用户名。上线前替换示例资料和五篇公开文章。

Markdown 草稿自动保存，点击「更新文章」后才公开修改。保存失败时可导出草稿，重新导入会生成新链接。标签用空格或逗号分隔。独立页面在「页面管理」中维护。上传图片立即公开，切勿上传私密文件。评论默认审核。统计默认关闭，启用后按日估算访客并遵循 DNT。反向代理可能影响统计与限流。

## 评论和邮件通知

- 在「插件 → 评论 → 配置」可设置审核和默认勾选随机头像。读者填写昵称、评论即可提交，邮箱选填。随机头像在提交时从本地线稿中选择并保存，不会把邮箱发送给头像服务。
- 「站点设置 → 邮件通知」中开启通知，填写发件邮箱、SMTP 服务器和授权码。默认使用发件邮箱作为账号和站长收件邮箱，也可分别指定。TLS 通常使用 465，STARTTLS 通常使用 587。需要有效的服务器证书。保存后可以给站长发测试邮件。请把「站点资料」中的站点根地址改为实际访问地址。
- 包括待审核评论在内的新留言都会通知站长，邮件含文章标题、昵称、正文和链接。「评论 → 通过 → 回复」公开展示站长回复。留过邮箱且开启了通知时，读者会收到原评论和站长回复。服务器异步发送，失败约 30 秒、5 分钟后各重试一次，关闭通知会清空未发队列。站长邮箱和发件邮箱可分开，读者能看到发件地址。
- GET /api/v1/settings/mail 查询，PATCH 同一路径保存，POST /api/v1/settings/mail/test 测试。POST /api/v1/plugins/comments 支持 email 和 randomAvatar，管理员 POST /api/v1/plugins/comments/{id}/reply 发送 text。queued 表示通知进入发送队列。
- 读者邮箱只在管理端可见，评论导出和内容快照也包含它。SMTP 授权码保存在 SQLite 中，不通过 API 返回，完整离线备份中包含它。请保护备份，使用专用授权码。

## 图片存储

进入「站点设置 → 图片存储」，选择本地、S3 兼容服务、阿里云 OSS、Cloudflare R2、七牛云或又拍云。保存后在 Markdown 正文粘贴截图或点击图片按钮，可一次上传多张。支持 PNG、JPEG、GIF、WebP，单张原图上限 20 MiB。图片按钮、粘贴和 API 共用服务器压缩。超过 1,000,000 字节的静态图片会自动转为 WebP，按需调整尺寸和质量，保存前确保不超过 1 MB。小图原样保留。需压缩的图片上限 5200 万像素，超过 1 MB 的动图提示缩小后重试，避免丢失动画。已上传的旧图不变。1Panel 的反向代理请求体上限请设为 20m。上传由服务器完成，云端失败会提示且不改存本地。

选择 **S3** 或 **Cloudflare R2** 后，粘贴控制台的 Endpoint、Access Key ID 和 Secret Access Key，点击「保存图片设置」。不需要拼图片地址，也不需要开放整个桶。

- **S3** 支持 AWS 的桶地址、区域服务端点和 S3 兼容服务的 HTTPS 端点。AWS 区域从地址识别，全局端点会尝试查询桶所在的区域。兼容服务默认使用 `us-east-1`，其他区域或桶名子域名可在「高级设置」指定。
- **R2** 支持控制台的 S3 API 端点（可含桶名）或默认辖区的 32 位账户 ID。区域自动设为 `auto`，欧盟等辖区请直接粘贴控制台端点。
- 地址包含桶名时直接使用，剩余路径作为上传目录。只有服务端点时，后台尝试列桶。只有一个桶会自动选中，有多个时选择一个再保存。若没有列桶权限，直接填写桶名即可，无需扩大权限。保存配置不会试写对象，建议用一张图片检查读写权限。
- **七牛云** 在空间概览复制 S3 空间域名，粘贴后填写 Access Key 和 Secret Key。使用 S3 空间名，自动从域名识别区域。
- **又拍云** 填存储服务名、已授权的操作员名称和操作员密码。自动使用又拍云智能选路接口，不能用控制台登录密码代替。
- **阿里云 OSS** 在高级设置中填桶名和区域（如 `cn-hangzhou`），端点可留空自动生成。
- 默认用本站链接读取本博客上传的图片，密钥需要目标目录的对象读写权限，读图流量经过博客服务器。若已有公开域名或 CDN，可在高级设置填写桶根地址（如 `https://img.example.com`），之后自动插入直链。上传目录会自动加到链接中。
- 更换上传目标需要重新填写两项密钥。保存本地模式会清除当前云配置。换桶、换端点或切回本地后，旧的本站云图片链接暂停访问，恢复原端点、桶及相应读取权限后可用。切换不迁移旧图，不改已有直链。
- 两项密钥只写，保存在 SQLite 中。妥善保管完整离线备份，它包含密钥及本站云图片索引。在线内容快照不含这些信息，云端对象需单独备份。
- 查询用 GET /api/v1/settings/storage，更新用 PATCH 同一路径。预设传 provider（s3 或 r2）、endpoint、accessKeyId、secretAccessKey。七牛云 provider 为 qiniu，endpoint 填 S3 空间域名。又拍云 provider 为 upyun，bucket 填服务名，accessKeyId 和 secretAccessKey 填操作员名称和密码，无需 endpoint。其他可选字段有 bucket、region、publicUrl、prefix、virtualHostedStyle。当 409 响应中有 error.buckets 时，选择返回的桶或手动填桶名，带上 bucket 重新提交。POST /api/v1/media 发送图片原始字节，返回 url。

## 持久化与部署

- `BLOG_DATA` 默认指向工作目录的 data。请固定工作目录，使用单进程和可写的持久卷。数据库、密码摘要、令牌摘要、图片和扩展保存在这里。恢复时停止服务后整体还原目录。运行中不要直接复制 WAL 模式下的主文件作为备份。
- 后台 JSON 导出包含文章、设置和评论。导入只追加文章，保留发布状态，单次最多 500 篇。导入保留日期和暂存副本。发布标志必须为布尔值，字段错误或固定链接冲突则整批回滚。导出文件可能含草稿。它不能替代完整备份。
- `PORT` 默认 3210，`BLOG_HOST` 默认 127.0.0.1，`BLOG_TZ` 默认 Asia/Shanghai。外部部署先在本地初始化或在首次启动通过环境变量 BLOG_PASSWORD 设置密码并随后移除。配置 BLOG_URL 为浏览器实际访问的完整站点来源，使用 HTTPS 反向代理，保留 Host。后台站点根地址也要同步更新，用于 RSS、SEO。不要把 data 或源代码目录直接作为静态站点发布。
- HTML、ETag 和 gzip 常驻内存，启动时从 SQLite 重建。修改文章时复用无关文章和分类页，审核留言只刷新对应文章。后台按页加载摘要。
- 浏览器 Session 有效期七天，API 令牌具有完整管理权限。修改密码会注销全部会话与令牌。除图片上传外，请求体上限 5 MiB。

### 备份与恢复

- 站点设置中的内容快照包含文章、未发布副本、评论、本地图片及站点文案。GET /api/v1/snapshot 下载，POST /api/v1/restore 发送快照并在根对象添加 `"confirm":"REPLACE"`。恢复会事务性替换这些内容，重新分配文章和评论 ID，保留原主题选择、账户、插件和统计。只使用自己信任的快照。上传总大小限制 5 MiB。
- 整站备份请停服，运行 `bun backup.js backup data backup-01`，另存 .env。恢复时运行 `bun backup.js restore backup-01 data-new`。程序只创建新目录，核对文件摘要和数据库完整性。验证后调整 BLOG_DATA 指向新目录或停服切换目录，保留原目录以备回滚。备份含账户、令牌摘要和本地插件，只离线保管和恢复可信备份。切勿将备份暴露在网站公开目录。

## HTTP API

运行后打开 [/api/v1/openapi.json](http://127.0.0.1:3210/api/v1/openapi.json) 获取 OpenAPI 3.1 描述。后台通过同一组接口操作。正文使用 JSON，错误读取 error.message。可以调用 POST /api/v1/auth/login 传 password 并保留响应 Cookie，也可以在「API 访问」创建令牌，使用 Authorization 请求头。令牌只展示一次。下面示例使用环境变量 BLOG_TOKEN。

```sh
curl http://127.0.0.1:3210/api/v1/posts \
  -H "Authorization: Bearer $BLOG_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"title":"First post","slug":"first","body":"Hello **MiniBlog**","tags":"Bun SQLite","live":true}'
```

- GET /posts 支持 q、offset、limit，默认 100 条，最多 500 条。view=summary 省略正文和副本，可用 cat、tag、live=1/0 和 order=asc/desc 筛选排序。返回 total、offset、limit、items 和未筛选的 counts。GET /taxonomy 返回分类、标签统计。POST /posts 默认新建草稿。PATCH /posts/{id} 传 draft=true 只暂存。传 live=true 发布，live=false 撤回。存在暂存修改时，分类、标签、置顶等变更同步至副本，直接改写正文会返回 409。带 revision 可防止覆盖别的编辑窗口。所有路径均相对 /api/v1。
- POST /preview 传 body。POST /media 发送原始 PNG、JPEG、GIF 或 WebP 字节。POST /rebuild 强制重建。
- GET /plugins/comments 无参数兼容旧数组，使用 limit、offset、q、pending=1/0 按页查询留言，POST 同路径提交 post、author、text，PATCH /plugins/comments/{id} 传 pending=false 通过，DELETE 删除。
- POST /themes 或 /extensions 安装 JSON 或发送 application/zip 二进制。POST /themes/{id}/activate 切换主题。POST /extensions/{id}/enable 或 disable 启停。PATCH /themes/{id}/settings 或 /extensions/{id}/settings 修改配置。DELETE 对应清单路径卸载已停用的非内置扩展。

## 扩展

在后台上传 examples/paper.json 试用另一套主题，上传 examples/signature.json 试用文章署名插件。只安装可信的主题。ZIP 使用普通存储或 Deflate，根目录放 theme.json 或 plugin.json，可搭配 layout.html 和 style.css。只接受无加密、无数据描述符且解压总计不超过 128 KiB 的扁平包。上传不会执行服务器端代码。

主题清单包含 id、name、settings、css 和 layout。省略布局则复用默认结构。模板槽位为 {{title}}、{{author}}、{{year}}、{{nav}}、{{content}} 与设置字段，内容和导航由核心渲染。主题色使用 accent，正文宽度使用 width。插件声明 hook 为 render.head、render.content 或 render.footer，通过 text 和可选 url 添加元信息、文末提示或页脚链接。GET 和 PATCH /plugins/{id} 读取和调整已启用插件配置。

上传插件可通过 endpoints 数组声明最多 12 个受登录保护的接口。见 examples/signature.json。启用后 GET /plugins/signature/byline 读取声明的 fields，write 为 true 时允许 PATCH 同一组字段。停用后接口和文档条目一并撤销。可信本地模块可用 api.on 注册同步 enable、disable、configure 回调，失败会回滚数据库变更。

如需自定义后端逻辑，将经过审查的 examples/notes.js 放到 BLOG_DATA 下的 plugins/notes.js，重启后在后台启用。示例注册 GET、POST /api/v1/plugins/notes/message，声明 render.content 事件，并使用独立键名前缀保存配置外的数据。api.get、post、patch、delete 默认需要登录。模块直接运行在 Bun 进程，具有完整服务器权限，没有沙箱，不接受网页上传。请先禁用再移除本地模块文件。内置插件只能停用。

## 界面与升级

升级前停服备份。内置 Cactus White 2.0 将旧默认色 #00885c 和宽度 680 更新为 #161616 和 760，保留自定义值和已选第三方主题。

侧栏和文章设置均可折叠，列表右上角切换密度。全选仅限当前页，批量删除逐条执行，不可撤销。

## 开发与验收

源码目录执行 `bun test.js`。设置 TEST_SCALE=1 追加千篇文章测试。执行 `bun build.js` 或 `bun build.js --1panel` 生成精简发行包。文档和示例计入 100000 字节目标，超出只提示。


## 2.0 使用说明

- 「文章」页提供公开全文搜索，查询已发布标题、标签和正文，最多显示 100 条。文章有两个以上二、三级标题时自动提供目录。上一篇、下一篇按文章列表顺序，相关推荐按分类和标签生成。评论每页 20 条。默认主题跟随设备深色模式，支持 JSON-LD、摘要和分享卡片。图标、分享封面及 404 文案在站点资料设置。站点根地址请确保正确，建议填写不带尾斜杠的 HTTPS 域名。
- 编辑器「文章设置」提供定时发布、实时预览、沉浸写作、版本对比、恢复和 Markdown 导出。Esc 退出专注模式。可拖入图片。每篇保留最近 30 个保存前的版本，恢复旧版写入草稿。断网时已打开的编辑器会把未同步修改保存在当前浏览器的本地存储，重新登录后打开原文或新建文章可恢复。共享电脑请注意隐私。定时发布按浏览器时间选择，服务端每 10 秒检查，发布当时最新的稿件，服务重启后补发。删除文章移入回收站，恢复为草稿，固定链接冲突时需先处理占用者。批量 Markdown 导入和导出在站点资料底部，导入取文件名作为标题，导出 ZIP 包含最新正文，不打包图片。
- 媒体库支持压缩目标、原图、引用检查和替换。默认仍为 1000 KB。API 可设 50 到 1000 KB，0 表示原图。原图模式仍限制 20 MiB。响应式尺寸只为本站链接按需生成，动图保留原始内容。早期未登记的 CDN 直链无法自动发现，同内容在同一上传目标去重。跨桶先选旧图片「暂存至本地」，切换配置后选原记录「迁移到当前存储」。保留原桶直到确认新图可访问。站内原链接会跳转，外部 CDN 原地址由原服务管理。清理前先备份，引用检查不覆盖站外链接和浏览器未同步草稿。移除云记录不删除远端对象。
- 评论插件支持拦截词、相同评论去重和可疑内容送审。取消邮件通知时不保存读者邮箱。邮件通知页可以修改模板，查看最近 100 次通知记录和重试最终失败的邮件。系统状态页提供指标和读写探测。云探测会创建临时测试对象并尝试删除，缺少删除权限时可能留下测试文件。流量为进程启动后已知 Content-Length 累计值，含 HTML 和压缩资源，不等同于运营商计费。浏览量需启用统计插件。
- 本地插件新增同步事件 post.saved 和 comment.created，分别传入文章编号与发布状态、评论编号与文章编号及审核状态。不传读者邮箱。GET /api/v1/openapi.json 查阅具体参数，新增媒体、版本、计划、回收站、邮件记录、状态和备份接口与后台共用。

### 加密备份

1. 在「备份」保存至少 11 位的独立密码，妥善离线保管。默认关闭定时和云端同步。启用后服务按 BLOG_TZ 每分钟检查，每个自然日执行一次。同步到当前存储桶的 miniblog-backups/ 目录，支持现有 S3、R2、七牛、又拍和 OSS 配置，需额外授权该目录。失败通过已配置的 SMTP 提醒。保留 7 或 30 天仅对本机生效，云端请单独设置生命周期。配置后先点立即备份，下载一份验证。
2. .mbak 使用独立随机盐、scrypt 和 AES-256-GCM，包含 SQLite 副本及可在线恢复的内容。云图片原件默认不包含，勾选后需要当前桶可读或已暂存。备份期间要在内存处理数据和压缩，图片较多时选择离线备份或错峰执行。不要公开目录和密码。完整备份仍需另存本地插件文件、.env 和 .vault。SMTP、存储及备份配置在库中加密，默认密钥为 data/.vault。可在首次部署设置独立 BLOG_KEY。已经启用后不能直接切换密钥。
3. 在「备份」选择校验与恢复，先核对条数再确认。云端下载的 .mbak 请保持原文件名放回 data/archives/。后台只恢复内容、版本、回收站、定时任务、统计和媒体等，保留当前账户、密钥和扩展，先自动生成恢复前副本。需要整库恢复时，设置临时环境变量 ARCHIVE_PASSWORD，执行 `bun recover.js 文件.mbak 全新目录`，验证完成后移除变量。恢复原 .vault 或 BLOG_KEY 并复制可信插件，停服后再切换数据目录。离线恢复会清空登录会话、API 令牌和待发邮件。恢复前核对过期的定时发布任务。
4. 普通 JSON 内容快照仍保留 5 MiB 限制，历史版本、回收站和媒体迁移信息请使用加密备份保留。


### 内容管理与操作日志

- 「页面管理」沿用文章的草稿、Markdown 编辑和发布功能。升级会将原项目与关于内容迁移至 /projects 和 /about，已有 /page/ 路径不变。站点设置可单独填写首页项目摘要，留空跟随项目正文。
- 「导航管理」支持拖动、上移下移、隐藏及编辑。关联内容时使用 ID，修改固定链接后自动跟随，草稿不会显示在前台。GET /navigation/targets 获取目标，PATCH /navigation 提交有序 items，每项包含 name、visible，以及 post、cat 或 url 三者之一。
- GET /posts?page=0 获取文章，page=1 获取页面。新页面提交 page=true 和 root=true。可选 cover 字段接受站内图片路径或 HTTPS 地址。历史版本只在标题或正文变化时生成。
- POST、PATCH、DELETE /taxonomy/category 和 /taxonomy/tag 使用 JSON 字段 name，重命名另传 next。删除只移除关联，保留文章与草稿。
- GET /logs 每页 10 条，支持 q、method、source、offset 和 before（第一页最大记录 ID）。后台、API、登录、定时发布和前台页面请求按请求记录，不存请求正文、认证信息或查询串。前台页面与统计像素最多缓冲 500 毫秒，异常断电可能丢失缓冲记录。日志持续保存在 SQLite，需关注磁盘空间。普通静态资源请求不记录。
