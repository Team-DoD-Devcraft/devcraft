# Stage 1: Build the React Single Page Application
FROM node:24-alpine AS builder
WORKDIR /app

# Copy dependency files
COPY package*.json ./
RUN npm ci

# Copy full frontend source code
COPY . .

# Pass Railway build-time environment variable to Vite
ARG VITE_API_URL
ARG VITE_ARENA_API_URL=/
ARG VITE_THEORY_DOJO_API_URL=/api/theory-dojo
ENV VITE_API_URL=$VITE_API_URL
ENV VITE_ARENA_API_URL=$VITE_ARENA_API_URL
ENV VITE_THEORY_DOJO_API_URL=$VITE_THEORY_DOJO_API_URL

# Build production bundle to /app/dist
RUN npm run build

# Stage 2: Serve optimized assets with high-performance Nginx
FROM nginx:alpine AS runner
WORKDIR /usr/share/nginx/html

# Clean default nginx public assets
RUN rm -rf ./*

# Copy compiled assets from build stage
COPY --from=builder /app/dist .

# Copy custom Nginx configuration for React SPA routing
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Expose HTTP port
EXPOSE 80

# Run Nginx in foreground
CMD ["nginx", "-g", "daemon off;"]
