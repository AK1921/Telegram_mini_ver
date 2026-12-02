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

CMD ["sh", "-c", "npx prisma db push --skip-generate && node -e \"const {PrismaClient}=require('@prisma/client');const p=new PrismaClient();p.user.count().then(c=>{if(c===0){return require('./prisma/seed.js')}else{console.log('DB already seeded');process.exit(0)}}).catch(e=>{console.error(e);process.exit(0)})\" && pnpm start"]

