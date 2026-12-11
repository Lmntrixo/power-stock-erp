# ============================================================
# Dockerfile pour le Frontend React (Vite)
# Multi-stage : build avec Node, sert avec Nginx
# ============================================================

# ---------- Stage 1 : Build ----------
FROM node:20-alpine AS builder

WORKDIR /app

# Copie d'abord les package.json pour profiter du cache Docker
# (si tu ne modifies que le code, npm ci n'est pas relancé)
COPY package*.json ./
RUN npm ci

# Copie le reste du code source
COPY . .

# L'URL de l'API est injectée au build (via ARG Docker)
# Le workflow GitHub Actions passera cette valeur
ARG VITE_API_URL
ENV VITE_API_URL=$VITE_API_URL
ARG VITE_SENTRY_DSN
ENV VITE_SENTRY_DSN=$VITE_SENTRY_DSN

# Build de production
RUN npm run build


# ---------- Stage 2 : Nginx ----------
FROM nginx:alpine

# Copie les fichiers buildés depuis le stage 1
COPY --from=builder /app/dist /usr/share/nginx/html

# Copie notre config Nginx (définie juste après)
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80

# Nginx en foreground (obligatoire pour Docker)
CMD ["nginx", "-g", "daemon off;"]