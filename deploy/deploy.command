#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
domain="${ARK_DOMAIN:?请设置 ARK_DOMAIN 为站点域名}"
[[ "$domain" =~ ^[a-zA-Z0-9][a-zA-Z0-9.-]*[a-zA-Z0-9]$ ]] || { echo '域名格式错误'; exit 1; }
key="${ARK_KEY:?请设置 ARK_KEY 为本机 PEM 的完整路径}"
test -r "$key" || { echo '找不到密钥文件'; exit 1; }
target="root@${ARK_HOST:-$domain}"
opts=(-o IdentitiesOnly=yes -o ConnectTimeout=15 -i "$key")
echo "目标 $target  https://$domain/cv/"
if command -v shasum >/dev/null; then shasum -a 256 -c SHA256SUMS; else sha256sum -c SHA256SUMS; fi
remote=$(ssh "${opts[@]}" "$target" 'umask 077; mktemp -d /root/resume-ark.XXXXXXXX')
[[ "$remote" =~ ^/root/resume-ark\.[a-zA-Z0-9]+$ ]] || exit 1
ssh "${opts[@]}" "$target" "cd '$remote' && tar xzf -" < resume-ark.tgz
ssh -t "${opts[@]}" "$target" "cd '$remote' && ARK_DOMAIN='$domain' bash install.sh"
curl -fsS --max-time 12 "https://$domain/cv/api/health" | grep -q '"ready":true' && echo '外网访问已验证' || echo '服务器本机检查通过，外网尚未验证，请检查域名和 HTTPS。'
