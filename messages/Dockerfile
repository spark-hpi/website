FROM node:24-alpine
WORKDIR /app
COPY package.json *.ts ./
# A new volume at /data takes over this owner
RUN mkdir /data && chown node:node /data
USER node
ENV HOST=0.0.0.0 DATABASE=/data/messages.sqlite3
HEALTHCHECK --interval=10s --timeout=3s \
  CMD wget -qO /dev/null http://127.0.0.1:8080/healthz
CMD ["node", "main.ts"]
