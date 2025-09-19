# Multi-purpose HTTP wrapper for a Java signer JAR
# Exposes POST /sign -> returns signed XML
FROM node:20-bookworm-slim

# Install Java Runtime for running the signer
RUN apt-get update && apt-get install -y --no-install-recommends openjdk-17-jre-headless curl ca-certificates  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Install server dependencies
COPY package.json .
RUN npm install --only=production

# Copy server
COPY server.js .

# Copy the signer distribution. 
# 👉 IMPORTANT: Before building, put your signer's 'dist/' folder here (same level as Dockerfile).
# It must contain 'QuijoteLuiFirmador.jar' (or similar) and its 'lib/' deps.
COPY dist/ ./dist/

# Directory for mounting the .p12 certificate in production (Easypanel volume)
RUN mkdir -p /certs && chmod 700 /certs

ENV PORT=8080
EXPOSE 8080

# Basic healthcheck
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3   CMD curl -fsS http://127.0.0.1:${PORT}/health || exit 1

CMD ["node", "server.js"]
