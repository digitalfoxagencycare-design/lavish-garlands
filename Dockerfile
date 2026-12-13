FROM nginxinc/nginx-unprivileged:stable-alpine
COPY security-headers.snippet /etc/nginx/conf.d/security-headers.snippet
COPY checkout-headers.snippet /etc/nginx/conf.d/checkout-headers.snippet
COPY --chmod=755 40-lavish-api.sh /docker-entrypoint.d/40-lavish-api.sh
COPY default.conf /etc/nginx/conf.d/default.conf
COPY dist/ /usr/share/nginx/html/
USER 101
EXPOSE 8080
