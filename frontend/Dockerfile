# Production image for the storefront. Product pages are prerendered from the API,
# so `next build` runs when the container starts, once the API is up.
FROM node:24-slim

ENV NEXT_TELEMETRY_DISABLED=1
WORKDIR /app
RUN chown node:node /app
USER node

COPY --chown=node:node package.json package-lock.json ./
RUN npm ci
COPY --chown=node:node . .

EXPOSE 3000
CMD ["sh", "-c", "npm run build && exec npm start"]
