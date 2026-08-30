FROM node:20-bullseye-slim

# 1. Install system libraries required for canvas, sharp, svg, and ffmpeg
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    libcairo2-dev \
    libpango1.0-dev \
    libjpeg-dev \
    libgif-dev \
    librsvg2-dev \
    libpixman-1-dev \
    fonts-noto-color-emoji \
    fonts-dejavu-core \
    ffmpeg \
    python3 \
    && rm -rf /var/lib/apt/lists/*

# 2. Setup user permissions for Hugging Face Spaces (UID 1000)
RUN useradd -m -u 1000 user
ENV HOME=/home/user \
    PATH=/home/user/.local/bin:$PATH

WORKDIR /app

# 3. Copy package definitions and install npm dependencies
COPY --chown=user:user package*.json ./
RUN npm install

# 4. Copy project files and ensure correct ownership
COPY --chown=user:user . .

# 5. Switch to non-root user
USER user

# 6. Expose Hugging Face Spaces default port (7860)
EXPOSE 7860

ENV PORT=7860
ENV NODE_ENV=production
ENV BOT_MODE=polling

# 7. Start universal 24/7 server
CMD ["npm", "start"]
