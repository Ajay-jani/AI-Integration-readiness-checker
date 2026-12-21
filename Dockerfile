# Encircle AI Integration Readiness Checker — production image (plan §3: runs on any host with Docker).
# The Playwright base image ships Chromium + its system libraries, so JS rendering and the audit PDF work here.
# Keep the tag in step with the playwright-core version in package.json.
FROM mcr.microsoft.com/playwright:v1.66.1-noble AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev

FROM mcr.microsoft.com/playwright:v1.66.1-noble AS run
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0 BROWSER=auto
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/.next ./.next
COPY --from=build /app/public ./public
COPY --from=build /app/drizzle ./drizzle
COPY --from=build /app/next.config.ts ./next.config.ts
# Run as the unprivileged user that the Playwright image provides.
USER pwuser
EXPOSE 3000
CMD ["npx", "next", "start"]
