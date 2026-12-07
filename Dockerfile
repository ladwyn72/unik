FROM node:22-alpine AS web
WORKDIR /app
COPY client/package*.json ./
RUN npm ci
COPY client/ .
RUN npm run build

FROM node:22-alpine
WORKDIR /app
COPY server/package*.json ./
RUN npm ci --omit=dev
COPY server/ .
COPY --from=web /app/dist ./public
ENV STATIC_DIR=/app/public PORT=3000 NODE_ENV=production
USER node
EXPOSE 3000
CMD ["node","index.js"]
