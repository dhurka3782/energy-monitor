FROM node:20-alpine AS build
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
# The browser (not the container) calls the API, so this is the host-visible address
ARG VITE_API_HOST=localhost:8000
ENV VITE_API_HOST=$VITE_API_HOST
RUN pnpm build

FROM nginx:alpine
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
