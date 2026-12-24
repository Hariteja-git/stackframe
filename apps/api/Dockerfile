# Stackframe API — production image. Build from the repository root:
#   docker build -f apps/api/Dockerfile -t stackframe-api .
# Configure with environment variables at runtime (see .env.example); no
# secrets are baked into the image. Apply migrations separately:
#   docker run --rm --env DATABASE_URL=… stackframe-api npm run migrate:deploy -w @stackframe/database

FROM node:22-alpine AS build
WORKDIR /repo
COPY package.json package-lock.json ./
COPY packages/config/package.json packages/config/
COPY packages/shared/package.json packages/shared/
COPY packages/database/package.json packages/database/
COPY apps/api/package.json apps/api/
RUN npm ci --ignore-scripts -w @stackframe/api -w @stackframe/shared -w @stackframe/database -w @stackframe/config --include-workspace-root=false
COPY packages packages
COPY apps/api apps/api
RUN npm run build -w @stackframe/shared \
 && npm run generate -w @stackframe/database \
 && npm run build -w @stackframe/database \
 && npm run build -w @stackframe/api

FROM node:22-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /repo
COPY --from=build /repo/package.json /repo/package-lock.json ./
COPY --from=build /repo/node_modules node_modules
COPY --from=build /repo/packages packages
COPY --from=build /repo/apps/api/package.json apps/api/package.json
COPY --from=build /repo/apps/api/dist apps/api/dist
USER node
EXPOSE 4000
CMD ["node", "apps/api/dist/main.js"]
