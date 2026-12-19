# ===========================================
# Dockerfile Multi-stage para Produção
# Pesagem Expedição Backend
# ===========================================

# ---------- STAGE 1: Builder ----------
FROM node:20-alpine AS builder

# Instala dependências de build (para better-sqlite3)
RUN apk add --no-cache python3 make g++ sqlite-dev

WORKDIR /app

# Copia apenas package files primeiro (cache de layers)
COPY package*.json ./

# Instala dependências de produção
RUN npm ci --only=production && npm cache clean --force

# Copia código fonte
COPY src/ ./src/
COPY .env.example ./

# ---------- STAGE 2: Runtime ----------
FROM node:20-alpine AS runtime

# Instala runtime dependencies para better-sqlite3
RUN apk add --no-cache sqlite-libs

# Cria usuário não-root para segurança
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nodejs -u 1001 -G nodejs

WORKDIR /app

# Copia dependências do builder
COPY --from=builder --chown=nodejs:nodejs /app/node_modules ./node_modules
COPY --from=builder --chown=nodejs:nodejs /app/src ./src
COPY --from=builder --chown=nodejs:nodejs /app/.env.example ./

# Cria diretórios necessários
RUN mkdir -p /app/data /app/logs && \
    chown -R nodejs:nodejs /app/data /app/logs

# Muda para usuário não-root
USER nodejs

# Variáveis de ambiente padrão (podem ser sobrescritas)
ENV NODE_ENV=production \
    PORT=3000 \
    HOST=0.0.0.0 \
    SQLITE_PATH=/app/data/local.db \
    LOG_LEVEL=info \
    LOG_FILE=/app/logs/app.log \
    AUTO_SYNC_INTERVAL_MINUTES=30

# Expõe porta
EXPOSE 3000

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://localhost:3000/health').then(r => { if (!r.ok) process.exit(1); }).catch(() => process.exit(1))"

# Entry point
CMD ["node", "src/server.js"]

# ===========================================
# Build: docker build -t pesagem-backend .
# Run:   docker run -d \
#   -p 3000:3000 \
#   -v $(pwd)/data:/app/data \
#   -v $(pwd)/logs:/app/logs \
#   -v /caminho/do/firebird:/data/firebird:ro \
#   -e FB_HOST=host.docker.internal \
#   -e FB_DATABASE=/data/firebird/frigorifico.fdb \
#   -e FB_USER=SYSDBA \
#   -e FB_PASSWORD=masterkey \
#   pesagem-backend
# ===========================================