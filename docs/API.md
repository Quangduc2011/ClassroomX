# ClassroomX — REST API

Base URL (local): `http://localhost:4000/api`

Authentication: header `Authorization: Bearer <access_token>`

Refresh token: `POST /auth/refresh` với cookie `refreshToken` **hoặc** body `{ "refreshToken": "..." }`.

---

## Auth

| Method | Path | Mô tả |
|--------|------|--------|
| POST | `/auth/register` | Body: `{ email, password, displayName, role: "teacher"\|"student" }` |
| POST | `/auth/login` | Body: `{ email, password }` |
| POST | `/auth/refresh` | Lấy access token mới |
| POST | `/auth/logout` | Xóa cookie refresh |
| GET | `/auth/me` | Profile (cần Bearer) |

---

## Users

| Method | Path | Mô tả |
|--------|------|--------|
| PATCH | `/users/me` | `{ displayName? }` |
| POST | `/users/me/avatar` | `multipart/form-data` field `file` (ảnh) — cần Cloudinary |

---

## Classes

| Method | Path | Mô tả |
|--------|------|--------|
| POST | `/classes` | Tạo lớp (teacher): `{ name }` |
| GET | `/classes` | Danh sách lớp của user |
| POST | `/classes/join` | `{ joinCode }` |
| GET | `/classes/:classId` | Chi tiết |
| POST | `/classes/:classId/leave` | Rời lớp (không phải owner) |
| GET | `/classes/:classId/members` | Thành viên |
| PATCH | `/classes/:classId/members/:userId` | Chủ lớp thăng học sinh → giáo viên: body `{ "role": "teacher" }` |
| DELETE | `/classes/:classId` | Xóa lớp (owner) |

---

## Assignments

| Method | Path | Mô tả |
|--------|------|--------|
| POST | `/classes/:classId/assignments` | `{ title, description?, deadline (ISO), attachmentUrl? }` |
| GET | `/classes/:classId/assignments` | Query: `page`, `limit` — với **giáo viên lớp**, mỗi bài có `submittedCount`, `totalStudents` (số học sinh trong lớp) |
| GET | `/assignments/:assignmentId` | Chi tiết + submissions (teacher xem hết) |
| POST | `/assignments/:assignmentId/submit` | `{ content?, fileUrl? }` (học sinh) |
| PATCH | `/submissions/:submissionId/grade` | `{ grade, comment? }` (giáo viên) |

---

## Messages (chat)

| Method | Path | Mô tả |
|--------|------|--------|
| GET | `/classes/:classId/messages` | Query: `page`, `limit` — mỗi tin có `classRole`: `teacher` \| `student` (vai trò trong lớp) |
| POST | `/classes/:classId/messages` | `{ content?, fileUrl? }` — response có `classRole` |

**WebSocket (Socket.io):** kết nối tới cùng host API, auth `{ token: "<access_token>" }`. Events: `class:join`, `class:leave`, server emit `message:new`, `notification:new`.

---

## Attendance

| Method | Path | Mô tả |
|--------|------|--------|
| POST | `/classes/:classId/attendance/sessions` | `{ sessionDate (ISO) }` |
| GET | `/classes/:classId/attendance/sessions` | Lịch sử phiên |
| POST | `/attendance/sessions/:sessionId/present` | Học sinh điểm danh |
| GET | `/attendance/sessions/:sessionId` | Phiên + danh sách đã điểm danh (`records` + `user`) |
| GET | `/classes/:classId/attendance/stats` | Thống kê % tham gia |

Socket: sau khi điểm danh, server emit `attendance:update` tới room `class:<classId>`.

---

## Notifications

| Method | Path | Mô tả |
|--------|------|--------|
| GET | `/notifications` | Query: `page`, `limit` |
| PATCH | `/notifications/:id/read` | |
| POST | `/notifications/read-all` | |

---

## Dashboard

| Method | Path | Mô tả |
|--------|------|--------|
| GET | `/dashboard/summary` | Số lớp, tỷ lệ nộp bài, điểm danh, unread |
| GET | `/dashboard/deadlines` | Query: `days` (mặc định 7) |

---

## Upload

| Method | Path | Mô tả |
|--------|------|--------|
| POST | `/upload?folder=submissions\|chat\|assignments` | `multipart/form-data` field `file` — cần Cloudinary |

---

## Health

`GET http://localhost:4000/health` — `{ ok: true }`

---

## Rate limit

Toàn cục ~500 req / 15 phút / IP; `/api/auth` ~50 req / 15 phút.
