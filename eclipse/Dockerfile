FROM node:22-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY . .
# Cloud Run sets PORT; the bot opens it for health checks. Secrets come from environment variables, never this file.
ENV DATA_DIR=/tmp/data AUTO_REGISTER_COMMANDS=1
CMD ["node", "index.js"]
