# 时间账本 TimeLedger · 生产镜像
# 构建：docker build -t timeledger .
# 运行：docker run -d -p 3100:3100 -v timeledger-data:/app/.data --name timeledger timeledger
# 注意：/app/.data 必须挂卷，否则容器重建后账本会丢

FROM node:20-alpine AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

FROM node:20-alpine AS run
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3100
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/package-lock.json ./package-lock.json
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/.next ./.next
COPY --from=build /app/public ./public
COPY --from=build /app/next.config.ts ./next.config.ts
EXPOSE 3100
VOLUME ["/app/.data"]
CMD ["npm", "start"]
