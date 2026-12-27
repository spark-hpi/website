FROM node:24-alpine
WORKDIR /app
COPY package.json *.ts ./
# A new volume at /data takes over this owner
RUN mkdir /data && chown node:node /data
USER node
ENV DATABASE=/data/messages.sqlite3
# compose.yaml says which of the two servers to run
ENTRYPOINT ["node", "main.ts"]
