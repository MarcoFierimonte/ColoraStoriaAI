# syntax=docker/dockerfile:1

FROM node:24-slim AS builder
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY tsconfig.json ./
COPY server.ts ./
COPY shared ./shared
COPY packages ./packages
COPY backend ./backend
COPY web-app ./web-app
COPY prompts ./prompts
COPY dataset ./dataset
COPY firebase-applet-config.json ./

# Vite embeds VITE_TURNSTILE_SITE_KEY at frontend build time into dist/.
# When enabling Turnstile in production, pass --build-arg VITE_TURNSTILE_SITE_KEY=...
# at container build time (Cloud Run runtime env vars do not affect the Vite bundle).
ARG VITE_TURNSTILE_SITE_KEY=""
ENV VITE_TURNSTILE_SITE_KEY=${VITE_TURNSTILE_SITE_KEY}

RUN npm run build

FROM node:24-slim AS runner
WORKDIR /app

RUN apt-get update \
  && apt-get install -y --no-install-recommends fontconfig fonts-dejavu-core \
  && fc-cache -f \
  && rm -rf /var/lib/apt/lists/*

ENV NODE_ENV=production
ENV PORT=8080

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY --from=builder /app/dist ./dist
COPY server.ts ./
COPY shared ./shared
COPY packages ./packages
COPY backend ./backend
COPY prompts ./prompts
COPY dataset ./dataset
COPY --from=builder /app/web-app/src/assets/images/examples ./web-app/src/assets/images/examples
COPY firebase-applet-config.json ./

RUN chown -R node:node /app
USER node

EXPOSE 8080
CMD ["node", "server.ts"]
