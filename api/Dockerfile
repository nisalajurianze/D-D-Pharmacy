FROM node:20-bookworm-slim
ARG MONGODB_DATABASE_TOOLS_VERSION=100.17.0
WORKDIR /app
RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates curl \
  && curl -fsSL "https://fastdl.mongodb.org/tools/db/mongodb-database-tools-debian12-x86_64-${MONGODB_DATABASE_TOOLS_VERSION}.tgz" -o /tmp/mongodb-tools.tgz \
  && mkdir -p /tmp/mongodb-tools \
  && tar -xzf /tmp/mongodb-tools.tgz --strip-components=1 -C /tmp/mongodb-tools \
  && cp /tmp/mongodb-tools/bin/mongodump /tmp/mongodb-tools/bin/mongorestore /usr/local/bin/ \
  && rm -rf /var/lib/apt/lists/* /tmp/mongodb-tools /tmp/mongodb-tools.tgz
COPY . .
RUN if [ -f package-lock.json ]; then npm ci --omit=dev; else npm install --omit=dev; fi && npm cache clean --force
RUN groupadd --gid 1001 appgroup && useradd --uid 1001 --gid appgroup --create-home appuser
RUN mkdir -p /app/.cache && chown -R appuser:appgroup /app/.cache
USER appuser
EXPOSE 5000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://localhost:5000/api/health').then(r => r.ok ? process.exit(0) : process.exit(1)).catch(() => process.exit(1))"
CMD ["sh", "-c", "if [ -f api/src/server.js ]; then node api/src/server.js; else node src/server.js; fi"]
