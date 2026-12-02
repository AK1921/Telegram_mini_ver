FROM node:20-alpine AS base

RUN apk add --no-cache openssl

WORKDIR /app

COPY package.json pnpm-lock.yaml* .npmrc* ./
RUN npm install -g pnpm@9 && pnpm install --frozen-lockfile

COPY . .

RUN npx prisma generate
RUN pnpm build

EXPOSE 3000

ENV PORT 3000
ENV NODE_ENV production

CMD ["pnpm", "start"]

