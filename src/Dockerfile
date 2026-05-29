FROM node:18-alpine

WORKDIR /app

# نسخ ملفات المشروع
COPY package*.json ./
RUN npm install

COPY limit.js .

EXPOSE 8080

CMD ["node", "limit.js"]
