FROM node:22-bookworm-slim AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build

FROM node:22-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production

COPY --from=build /app/dist ./dist
COPY --from=build /app/db/migrations ./db/migrations

USER node
EXPOSE 3000
CMD ["sh", "-c", "node dist/migrate.js && node dist/boot.js"]
