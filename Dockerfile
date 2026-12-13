FROM nginxinc/nginx-unprivileged:stable-alpine
COPY security-headers.snippet /etc/nginx/conf.d/security-headers.snippet
COPY default.conf /etc/nginx/conf.d/default.conf
COPY dist/ /usr/share/nginx/html/
USER 101
EXPOSE 8080
