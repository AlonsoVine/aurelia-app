# Aurelia en Docker: una instancia para ti (o tu casa) en tu propio equipo, accesible por tu red privada o VPN.
# Imagen multiarquitectura (amd64 + arm64: vale para un PC o una Raspberry Pi).
#   Normal:        docker build -t aurelia .
#   Con Claude:    docker build --build-arg CON_CLAUDE=1 -t aurelia:claude .   (análisis de fotos con tu plan de Claude)
# Los DATOS nunca van en la imagen: viven en el volumen /datos.

# ── 1. Compilar la web ──
FROM node:22-bookworm-slim AS web
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY web/ ./web/
RUN npm run build

# ── 2. Imagen final: solo dependencias de producción ──
FROM node:22-bookworm-slim
ARG CON_CLAUDE=0
ENV NODE_ENV=production \
    AURELIA_DATOS=/datos \
    AURELIA_ESCUCHA=0.0.0.0 \
    PORT=4340 \
    AURELIA_BRIAN="" \
    AURELIA_IA=auto \
    TZ=Europe/Madrid \
    HOME=/home/node
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force \
    && if [ "$CON_CLAUDE" = "1" ]; then npm install -g @anthropic-ai/claude-code --no-audit --no-fund && npm cache clean --force; fi
COPY servidor/ ./servidor/
COPY datos-base/ ./datos-base/
COPY --from=web /app/web/dist ./web/dist
RUN mkdir -p /datos && chown node:node /datos
USER node
EXPOSE 4340
VOLUME ["/datos"]
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.PORT||4340)+'/api/version').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "--disable-warning=ExperimentalWarning", "servidor/index.mjs"]
