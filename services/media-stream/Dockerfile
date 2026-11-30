# ForgePipeline Media Stream Service — plain Node.js (no build step)
FROM node:20-alpine AS runner

# Security: run as non-root
RUN addgroup -g 1001 -S appgroup && \
    adduser  -u 1001 -S appuser -G appgroup

WORKDIR /app

# Install prod dependencies
COPY --chown=appuser:appgroup package.json package-lock.json* ./
RUN npm ci --ignore-scripts --omit=dev

# Copy app source
COPY --chown=appuser:appgroup server.js ./
COPY --chown=appuser:appgroup lib ./lib

USER appuser

ENV PORT=8080
EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://localhost:${PORT}/health || exit 1

CMD ["node", "server.js"]
