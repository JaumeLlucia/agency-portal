FROM node:20-alpine
RUN apk add --no-cache ffmpeg curl
WORKDIR /app
COPY server.js .
EXPOSE 3000
CMD ["node", "server.js"]
