#!/bin/sh
set -eu
# nginx-unprivileged can write /tmp. No upstream until explicitly configured.
target=/tmp/lavish-api.inc
if [ -z "${VITE_API_URL:-}" ]; then
  printf '%s\n' 'try_files $uri =404;' > "$target"
  exit 0
fi
origin=${VITE_API_URL%/}
case "$origin" in
  *[!a-z0-9:./-]*) echo "Invalid API origin" >&2; exit 1 ;;
esac
echo "$origin" | grep -Eq '^https://[a-z0-9-]+(\.[a-z0-9-]+)*\.run\.app$' || exit 1
printf 'proxy_pass %s;\n' "$origin" > "$target"
cat >> "$target" <<'EOF'
proxy_ssl_server_name on;
proxy_ssl_verify on;
proxy_ssl_trusted_certificate /etc/ssl/certs/ca-certificates.crt;
proxy_ssl_verify_depth 4;
proxy_set_header Host $proxy_host;
proxy_set_header X-Forwarded-Proto https;
proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
proxy_next_upstream off;
proxy_connect_timeout 5s;
proxy_read_timeout 40s;
client_max_body_size 250k;
EOF
