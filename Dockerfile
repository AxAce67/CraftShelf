FROM node:24-alpine
WORKDIR /app
COPY package.json ./
COPY src ./src
COPY public ./public
COPY scripts ./scripts
RUN mkdir /data && chown node:node /data
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8200 DATA_DIR=/data
USER node
VOLUME /data
EXPOSE 8200
HEALTHCHECK CMD wget -qO- http://127.0.0.1:8200/health || exit 1
CMD ["node", "src/server.js"]
