FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json tsconfig.base.json ./
COPY packages ./packages
COPY apps ./apps
RUN npm ci
RUN npm run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8787 TRACKER_FEEDS=auto TRACKER_DATA_DIR=/data
COPY --from=build /app/node_modules/@ip-location-db ./node_modules/@ip-location-db
COPY --from=build /app/apps/server/dist ./apps/server/dist
COPY --from=build /app/apps/web/dist ./apps/web/dist
COPY --from=build /app/apps/cli/dist ./apps/cli/dist
VOLUME /data
EXPOSE 8787
CMD ["node", "apps/server/dist/main.js"]
