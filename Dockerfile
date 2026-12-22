FROM node:22-bookworm-slim
WORKDIR /app
COPY package.json ./
RUN npm install --include=dev --no-audit --no-fund
COPY . .
RUN npm run build
ENV NODE_ENV=production
ENV PORT=3000
ENV GAME_DATA_DIR=/var/data/district
EXPOSE 3000
CMD ["npm", "run", "start"]
