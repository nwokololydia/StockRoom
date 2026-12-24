FROM node:22-alpine AS build

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .

ARG DATABASE_URL=postgresql://stockroom:stockroom_dev@localhost:5432/stockroom_db?schema=public
ENV DATABASE_URL=$DATABASE_URL

RUN npm run prisma:generate && npm run build

FROM node:22-alpine

WORKDIR /app

ENV NODE_ENV=production

COPY package.json package-lock.json ./
COPY prisma.config.ts ./
COPY prisma ./prisma
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist

EXPOSE 4000

CMD ["sh", "-c", "npm run prisma:migrate:deploy && npm run prisma:seed && npm start"]
