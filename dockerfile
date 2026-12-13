
FROM node:26.15.0-bookworm-slim

WORKDIR /app

RUN npm install -g pnpm@10.34.10

COPY package.json pnpm-lock.yaml ./

RUN pnpm install --frozen-lockfile

COPY . .

EXPOSE 5173

CMD ["pnpm", "dev", "--host", "0.0.0.0"]
