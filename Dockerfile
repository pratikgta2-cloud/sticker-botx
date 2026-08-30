FROM node:20-bullseye-slim

# Install system dependencies required for canvas, sharp, and ffmpeg
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    libcairo2-dev \
    libpango1.0-dev \
    libjpeg-dev \
    libgif-dev \
    librsvg2-dev \
    ffmpeg \
    python3 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Copy package definition files
COPY package*.json ./

# Install npm dependencies
RUN npm install

# Copy application source code
COPY . .

# Expose HTTP port for health checks
EXPOSE 3000

ENV PORT=3000
ENV NODE_ENV=production
ENV BOT_MODE=polling

# Start universal server
CMD ["npm", "run", "start:render"]
