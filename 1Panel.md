# 1Panel 部署

要求 Linux、Docker Compose v2.17+ 和同机 OpenResty。域名解析到服务器，仅开放 80、443 端口。

1. 将 MiniBlog-1Panel.zip 解压至 /opt/miniblog，确保 app.js、install.sh 和 docker-compose.yml 同级。
2. 在 1Panel 终端用具备 Docker 权限的 root 或 UID 1000 账户执行 `cd /opt/miniblog && bash install.sh`。按提示输入域名和密码，初始密码不写入环境文件。
3. 在网站管理中创建反向代理网站，域名填刚才输入的域名，目标填 http://127.0.0.1:3210，保留原 Host，申请并启用 HTTPS。上传图片时建议设置客户端请求体上限 20m（旧站升级也请同步调整）。不要把项目目录作为静态站点根目录。
4. 访问 https://你的域名/admin/ 登录。正式发布前修改站点资料和五篇示例文章。
5. 如需检查，请在 /opt/miniblog 执行 `docker compose ps` 和 `docker compose logs --tail=80`。若网页返回 502，先运行 `curl -I http://127.0.0.1:3210/`。若本机能访问，检查 OpenResty 是否使用宿主机网络。独立桥接网络中的 127.0.0.1 指向代理容器本身。
6. 升级前停服并完整备份，保留 data 和 .env。解压覆盖程序后运行 `docker compose up -d --force-recreate`。更换域名同步修改 .env 和后台站点根地址。


## 完整备份

在 /opt/miniblog 下执行，使用新备份名并另存 .env。不要公开备份目录。

```bash
docker compose stop
mkdir -p backups
chown 1000:1000 backups
chmod 700 backups
docker compose run --rm --no-deps -v "$PWD/backups:/archive" miniblog backup.js backup /data /archive/site-01
docker compose start
```

恢复时先停服，运行 `docker compose run --rm --no-deps -v "$PWD/backups:/archive" miniblog backup.js restore /archive/site-01 /archive/restored`。成功后将当前 data 目录改名保留，将 backups/restored 改为项目根目录的 data，检查所有者为 UID 1000，并运行 `docker compose up -d --force-recreate`。


## 1.5 升级至 2.0 与回滚

1. 在 1Panel 停止旧编排，保留旧程序、.env 和完整 data 目录的独立副本，核对备份成功再升级。不要解压到可公开访问的网站根目录。建议解压到全新目录，复制旧 .env 和数据副本到新目录，确保容器用户能写 data。旧目录保持停止状态，不要让两套程序同时打开同一份数据。
2. 在新目录执行 `docker compose up -d`，访问后台并检查文章、媒体和邮件。首次启动自动迁移设置，data/.vault 是新生成的密钥文件，务必备份。含已有密钥的数据目录请勿随意修改 BLOG_KEY。开启云备份前先读 README 的加密备份说明。旧目录含旧凭据，按私密备份保管。
3. 需要回滚时停止新版，保留新版数据副本，在旧目录用升级前原数据和原程序重新执行 `docker compose up -d`。不要用旧程序直接读新版加密设置。变更后发布的新内容需先单独导出。
4. 通过 OpenResty 部署时，可将 .env 中 BLOG_PROXY 设为容器实际看到的受信代理地址，并在该代理覆盖写入 `proxy_set_header X-Real-IP $remote_addr;`，重建容器后生效。未配置时按连接来源限流。开启 HTTPS 和 HTTP/2，HTTP/3 随服务器支持情况选择。回源请传递 Accept-Encoding。
