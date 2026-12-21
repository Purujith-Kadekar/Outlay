FROM node:22-bookworm-slim
WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build && npm prune --omit=dev

ENV HOST=0.0.0.0 PORT=4000 OUTLAY_DATA=/data
VOLUME /data
EXPOSE 4000
CMD ["node", "server/index.js"]
