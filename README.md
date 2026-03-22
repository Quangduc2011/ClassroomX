# ClassroomX

Web app full-stack mô phỏng quản lý lớp học (tương tự Google Classroom): **Next.js** (frontend), **Express + Prisma + PostgreSQL** (backend), **Redis** (cache tùy chọn), **Socket.io** (chat & thông báo realtime), **JWT** (access + refresh), upload file qua **Cloudinary** (URL lưu DB).

## Cấu trúc thư mục

- `backend/` — API REST + Socket.io
- `frontend/` — Next.js 14 (App Router), Tailwind, Zustand, dark mode (`next-themes`)
- `docs/API.md` — tài liệu endpoint
- `docker-compose.yml` — PostgreSQL + Redis cho môi trường dev

## Yêu cầu

- Node.js 20+
- PostgreSQL 14+ (hoặc Docker)
- Redis (tùy chọn — bỏ trống `REDIS_URL` thì cache Redis bị bỏ qua)
- Cloudinary (tùy chọn — không cấu hình thì upload file/avatar trả 503)

## Chạy nhanh (local)

### 1. Database & Redis (Docker)

```bash
docker compose up -d
```

### 2. Backend

```bash
cd backend
copy .env.example .env
```

Sửa `backend/.env`:

- `DATABASE_URL=postgresql://classroomx:classroomx@localhost:5432/classroomx`
- `REDIS_URL=redis://localhost:6379` *(hoặc để trống)*
- `JWT_ACCESS_SECRET` và `JWT_REFRESH_SECRET` — chuỗi dài, ngẫu nhiên
- `CORS_ORIGIN=http://localhost:3000`

Tạo bảng và seed dữ liệu mẫu:

```bash
npm install
npx prisma db push
npm run db:seed
```

Chạy API:

```bash
npm run dev
```

API: `http://localhost:4000` · Health: `GET /health`

### 3. Frontend

```bash
cd frontend
copy .env.local.example .env.local
```

`BACKEND_URL=http://localhost:4000` dùng cho **rewrite** Next.js (proxy `/api/*` → backend) để cookie / cùng origin ổn định hơn. WebSocket chat dùng trực tiếp `NEXT_PUBLIC_WS_URL=http://localhost:4000`.

```bash
npm install
npm run dev
```

Mở `http://localhost:3000` — đăng nhập tài khoản seed:

- `teacher@demo.local` / `Password123!`
- `student@demo.local` / `Password123!`

Mã lớp demo in ra trong console khi chạy `npm run db:seed`.

## Deploy (gợi ý)

| Thành phần | Gợi ý |
|------------|--------|
| Frontend | Vercel — đặt `BACKEND_URL` trỏ tới URL API production |
| Backend | Railway / Render — biến môi trường giống `backend/.env.example` |
| PostgreSQL | Supabase / Neon |
| Redis | Upstash Redis |
| File | Cloudinary |

Cập nhật `CORS_ORIGIN` theo domain frontend production.

## Tài liệu API

Xem [`docs/API.md`](docs/API.md).

## Bảo mật & mở rộng

- Mật khẩu: bcrypt
- Helmet, CORS, rate limit, validate Zod (backend)
- File không lưu trong DB — chỉ URL
- Index Prisma trên `class_id`, `user_id`, `created_at` (tin nhắn)
- Redis: cache danh sách tin nhắn theo trang (TTL ngắn)

## Optional (yêu cầu nâng cao)

PWA / offline / AI / export PDF có thể bổ sung sau trên nền codebase hiện tại.

## License

MIT (tuỳ chỉnh theo dự án của bạn).
