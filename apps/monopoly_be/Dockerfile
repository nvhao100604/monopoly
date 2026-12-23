# --- Stage 1: Builder ---
FROM node:22-alpine AS builder

WORKDIR /app

# Copy các file cấu hình package riêng của Backend
COPY package.json package-lock.json ./

# Cài đặt dependencies (dùng npm install thay vì npm ci để tránh lỗi out-of-sync trên một số server)
RUN npm install

# Copy toàn bộ mã nguồn Backend
COPY . .

# Tạo Prisma Client
RUN npx prisma generate

# Build dự án NestJS
RUN npm run build

# --- Stage 2: Runner ---
FROM node:22-alpine AS runner
WORKDIR /app

# Copy thư mục node_modules đã cài đặt
COPY --from=builder /app/node_modules ./node_modules
# Copy file package.json
COPY --from=builder /app/package.json ./
# Copy thư mục dist đã được build
COPY --from=builder /app/dist ./dist
# Copy thư mục Prisma (nếu cần thiết cho việc runtime)
COPY --from=builder /app/prisma ./prisma

EXPOSE 3000

# Khởi chạy server
CMD ["npm", "run", "start:prod"]
