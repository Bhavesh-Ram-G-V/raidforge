FROM node:22-alpine AS builder
ARG REACT_APP_BACKEND_URL=http://localhost:3001
ARG REACT_APP_API_URL=http://localhost:3001/api
ARG REACT_APP_GAME_URL=http://localhost:3001/game/
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm install --no-audit --no-fund
COPY public/ ./public/
COPY src/ ./src/
ENV REACT_APP_BACKEND_URL=$REACT_APP_BACKEND_URL
ENV REACT_APP_API_URL=$REACT_APP_API_URL
ENV REACT_APP_GAME_URL=$REACT_APP_GAME_URL
RUN npm run build

FROM node:22-alpine
RUN npm install -g serve
COPY --from=builder /app/build /app/build
EXPOSE 3000
CMD ["serve", "-s", "/app/build", "-l", "3000"]
