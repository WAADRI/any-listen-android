FROM node:22-alpine

WORKDIR /opt/any-listen-relay

# 零依赖：只需要源码本身。
COPY package.json relay.mjs ./
COPY lib ./lib

# 设备凭据（token）要跨容器重建保存，否则每次重建都会在 any-listen
# 生成一个新的设备 ID。命名卷会继承这个目录的属主。
RUN mkdir -p /data && chown node:node /data

ENV HOST=0.0.0.0 \
    PORT=8099 \
    LOG_LEVEL=info \
    STATE_FILE=/data/relay-state.json

EXPOSE 8099

VOLUME ["/data"]

USER node

CMD ["node", "relay.mjs"]
