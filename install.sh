#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
docker compose version >/dev/null
docker info >/dev/null
if [[ -f .env ]]; then
  if ! grep -Eq '^BLOG_URL=https://[a-zA-Z0-9.-]+$' .env; then
    echo '已有 .env，请检查 BLOG_URL 后重试。' >&2
    exit 1
  fi
else
  read -rp '博客域名（例如 blog.example.com）: ' domain
  domain=${domain#https://}
  domain=${domain%/}
  [[ $domain =~ ^([A-Za-z0-9-]+\.)+[A-Za-z0-9-]+$ ]] || { echo '请输入域名，不含路径。'; exit 1; }
  printf 'BLOG_URL=https://%s\n' "$domain" > .env
fi
if [[ ! -d data ]]; then
  mkdir -m 700 data
  if [[ $EUID == 0 ]]; then chown 1000:1000 data; fi
fi
if [[ $(stat -c %u data) != 1000 ]]; then
  echo 'data 目录需允许容器 UID 1000 读写。请先备份已有数据并检查权限。' >&2
  exit 1
fi
docker compose config -q
if [[ ! -s data/blog.sqlite ]]; then
  docker compose pull
  read -rsp '初始管理员密码（至少 10 个字符）: ' pw
  echo
  read -rsp '再次输入密码: ' again
  echo
  [[ "$pw" == "$again" && ${#pw} -ge 10 && ${#pw} -le 128 ]] || { echo '两次输入不同或长度不合适。'; exit 1; }
  printf '%s' "$pw" | docker compose run --rm -T --no-deps miniblog -e '
    const password=await Bun.stdin.text()
    if(password.length<10||password.length>128||!password.trim())throw Error("密码应为 10 至 128 个字符")
    const hash=await Bun.password.hash(password)
    const {get,set,db}=await import("./store.js")
    if(!get("password"))set("password",hash)
    db.close()
  '
  unset pw again
fi
docker compose up -d --wait --wait-timeout 90
echo 'MiniBlog 已启动。请在 1Panel 创建反向代理，目标为 http://127.0.0.1:3210，并启用 HTTPS。'
grep '^BLOG_URL=' .env
