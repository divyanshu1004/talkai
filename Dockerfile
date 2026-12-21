# syntax=docker/dockerfile:1
FROM node:22-slim

# Install CA certificates for @livekit/rtc-node TLS and patch OS packages (stay on glibc)
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates \
    && apt-get upgrade -y --no-install-recommends \
    && rm -rf /var/lib/apt/lists/*

# Create a non-privileged runtime user
ARG UID=10001
RUN adduser \
    --disabled-password \
    --gecos "" \
    --home "/home/appuser" \
    --shell "/sbin/nologin" \
    --uid "${UID}" \
    appuser

WORKDIR /home/appuser

# Install dependencies (includes tsx; --legacy-peer-deps matches React 19 peer deps)
COPY package.json package-lock.json ./
RUN npm ci --legacy-peer-deps --no-audit --no-fund

# Copy only the files needed by the LiveKit Gemini Live worker
COPY tsconfig.json ./
COPY src/agent ./src/agent
COPY src/db ./src/db

# Ensure appuser owns its working directory
RUN chown -R appuser:appuser /home/appuser
USER appuser

# Pre-download any runtime assets if available
RUN mkdir -p /home/appuser/.cache && npx tsx src/agent/worker.ts download-files || true

CMD ["npm", "run", "start:agent"]
