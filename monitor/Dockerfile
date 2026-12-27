# Built from the repo's root, for the two files it shares with messages/
FROM node:24-alpine
WORKDIR /app/monitor
COPY messages/package.json messages/tailnet.ts messages/limits.ts /app/messages/
COPY monitor/package.json monitor/*.ts ./
COPY monitor/page ./page
# A new volume at /data takes over this owner
RUN mkdir /data && chown node:node /data
USER node
ENV DATABASE=/data/monitor.sqlite3
# compose.yaml says which of the two halves to run
ENTRYPOINT ["node", "main.ts"]
