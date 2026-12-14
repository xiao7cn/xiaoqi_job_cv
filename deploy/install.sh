#!/usr/bin/env bash
# Run on the target ECS as root, from the extracted payload.
set -euo pipefail
export ARK_DOMAIN="${ARK_DOMAIN:?请设置 ARK_DOMAIN 为站点域名}"
[[ "$ARK_DOMAIN" =~ ^[a-zA-Z0-9][a-zA-Z0-9.-]*[a-zA-Z0-9]$ ]] || { echo '域名格式错误'; exit 1; }
umask 077
cd "$(dirname "$0")"
test "$(id -u)" = 0 || { echo '需要在目标服务器用 root 安装'; exit 1; }
for name in nginx systemctl python3 curl flock useradd; do
  command -v "$name" >/dev/null || { echo "未安装 $name"; exit 1; }
done
exec 9>/run/resume-ark-install.lock
flock -n 9 || { echo '已有安装进程'; exit 1; }
base=/opt/resume-ark
config=/etc/resume-ark
unit=/etc/systemd/system/resume-ark.service
stamp=$(date -u +%Y%m%d%H%M%S)-$$
release="$base/releases/$stamp"
backup="$config/backups/$stamp"
if test -e "$unit" && ! grep -q '^# managed by resume-ark$' "$unit"; then echo '同名系统服务已存在，未覆盖'; exit 1; fi
if test -e "$base/current" && ! test -L "$base/current"; then echo '已有非托管目录，停止安装'; exit 1; fi
if ! ./bin/node --version >/dev/null 2>&1; then
  native=$(command -v node || true)
  test -n "$native" && "$native" -e 'if(+process.versions.node.split(".")[0]<22)process.exit(1)' || { echo '本机无法运行内置 Node，请提供兼容的 Node 22.13 或更高版本'; exit 1; }
  cp "$native" bin/node
fi
nginx -t
python3 nginx_site.py check
curl -sS --max-time 10 --resolve $ARK_DOMAIN:443:127.0.0.1 -o /dev/null https://$ARK_DOMAIN/
install -d -m 700 "$config" "$backup"
install -d -m 755 "$base" "$base/releases"
if ! id resume-ark >/dev/null 2>&1; then
  useradd --system --user-group --no-create-home --shell "$(command -v nologin)" resume-ark
fi
mkdir "$release"
cp -R bin backend src web "$release/"
chmod -R u=rwX,go=rX "$release"
chmod 755 "$release/bin/node"
if ! test -e "$config/app.env"; then
  if test -z "${ARK_DB_SOCKET:-}"; then
    for socket in /run/mysqld/mysqld.sock /var/lib/mysql/mysql.sock /tmp/mysql.sock /var/run/mysql/mysql.sock; do
      if test -S "$socket"; then export ARK_DB_SOCKET="$socket"; break; fi
    done
  fi
  read -r -s -p '请输入本机 MySQL root 密码（仅初始化使用）: ' dbpass; echo
  read -r -s -p '请为简历工作区设置新的登录密码（至少 12 个字符）: ' login; echo
  read -r -s -p '再次输入工作区登录密码: ' again; echo
  test "$login" = "$again" || { echo '两次密码不一致'; exit 1; }
  printf '%s\n%s\n' "$dbpass" "$login" | ./bin/node backend/provision.mjs "$config/app.env"
  unset dbpass login again
fi
port=$(sed -n 's/^ARK_PORT=//p' "$config/app.env")
[[ "$port" =~ ^[1-9][0-9]{3,4}$ ]] || exit 1
old=$(readlink "$base/current" || true)
if test -f "$unit"; then cp -p "$unit" "$backup/service"; fi
if test -f "$config/location.conf"; then cp -p "$config/location.conf" "$backup/location.conf"; fi
rollback(){
  trap - ERR
  set +e
  if test -f "$backup/site.path"; then cp -p "$backup/site.conf" "$(cat "$backup/site.path")"; fi
  if test -f "$backup/location.conf"; then cp -p "$backup/location.conf" "$config/location.conf"; fi
  if test -f "$backup/service"; then cp -p "$backup/service" "$unit"; fi
  systemctl daemon-reload
  if test -n "$old"; then
    ln -sfn "$old" "$base/current"
    systemctl restart resume-ark
  else
    systemctl disable --now resume-ark
  fi
  nginx -t && nginx -s reload
  echo "安装未通过检查，已尝试回滚。数据库保留，备份位于 $backup" >&2
  exit 1
}
trap rollback ERR
cat > "$unit" <<'UNIT'
# managed by resume-ark
[Unit]
Description=Resume Ark
After=network.target mysql.service mysqld.service
[Service]
Type=simple
User=resume-ark
WorkingDirectory=/opt/resume-ark/current
EnvironmentFile=/etc/resume-ark/app.env
ExecStart=/opt/resume-ark/current/bin/node --experimental-strip-types backend/server.mjs
Restart=on-failure
RestartSec=4
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
UMask=0077
[Install]
WantedBy=multi-user.target
UNIT
chmod 644 "$unit"
ln -sfn "$release" "$base/current"
systemctl daemon-reload
systemctl enable resume-ark
systemctl restart resume-ark
for n in {1..15}; do
  if curl -fsS --max-time 3 "http://127.0.0.1:$port/cv/api/health" 2>/dev/null | grep -q '"ready":true'; then break; fi
  sleep 1
done
systemctl is-active --quiet resume-ark
curl -fsS --max-time 5 "http://127.0.0.1:$port/cv/api/health" | grep -q '"ready":true'
cat > "$config/location.conf" <<NGINX
location = /cv { return 301 /cv/; }
location ^~ /cv/ {
    client_max_body_size 8m;
    proxy_pass http://127.0.0.1:$port;
    proxy_set_header Host \$host;
    proxy_set_header X-Forwarded-Proto \$scheme;
    proxy_cache off;
    proxy_intercept_errors off;
}
NGINX
python3 nginx_site.py add "$backup"
nginx -t
nginx -s reload
sleep 1
site(){ curl -sS --max-time 10 --resolve $ARK_DOMAIN:443:127.0.0.1 "$@"; }
site -f https://$ARK_DOMAIN/cv/api/health | grep -q '"ready":true'
site -f https://$ARK_DOMAIN/cv/ | grep -q 'Resume Ark'
test "$(site -w '%{http_code}' -o /dev/null https://$ARK_DOMAIN/cv/api/workspace)" = 401
trap - ERR
echo "安装完成 https://$ARK_DOMAIN/cv/  后端端口 $port"
