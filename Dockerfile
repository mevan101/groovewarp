FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json ./
COPY src ./src
COPY public ./public
RUN mkdir data && chown node data
USER node
EXPOSE 4100
CMD ["node", "src/server.js"]
