---
name: postgres-readonly-xskill
description: >-
  Quy chuẩn soi schema, index, constraint và dữ liệu kiểm thử PostgreSQL ở chế độ chỉ đọc (Read-only).
  Dùng khi KTS trưởng, Backend Dev hoặc QA cần kiểm tra cấu trúc bảng thật, đối chiếu kết quả API/DB hoặc tìm nguyên nhân lỗi truy vấn trên môi trường dev/test.
---

# Postgres Read-Only — Soi Schema & Dữ Liệu Thật An Toàn

## Nguyên tắc bảo mật bắt buộc

1. **Chỉ đọc trên DB dev/test:** Chỉ kết nối tới cơ sở dữ liệu phát triển hoặc kiểm thử (ví dụ `baohiemoto_test`, PostgreSQL local/staging). **Tuyệt đối cấm** nối MCP hoặc chạy truy vấn kiểm tra trực tiếp lên DB Production.
2. **Không đưa bí mật lên Git:** Tuyệt đối không ghi connection string, mật khẩu hay token DB vào `SKILL.md`, `AGENTS.md`, code mẫu hoặc bất kỳ tệp nào được track bởi Git. Chuỗi kết nối chỉ nằm trong `.env` đã `.gitignore` hoặc cấu hình local `~/.gemini/config/mcp_config.json`.
3. **Chỉ đọc (Read-Only):** Chỉ chạy `SELECT`, `\d` / `information_schema`, `EXPLAIN` (không `EXPLAIN ANALYZE` lên lệnh ghi). Mọi thay đổi dữ liệu hoặc schema bắt buộc đi qua migration / test script chính thức của repo.

## Cách kích hoạt khi dự án cần soi DB

### Cách 1: Gắn MCP `@modelcontextprotocol/server-postgres` (cấu hình local trên máy)
Thêm server theo từng dự án vào `~/.gemini/config/mcp_config.json` (chỉ trỏ tới DB test/local có user quyền `SELECT`):

```json
"postgres-test": {
  "command": "npx",
  "args": ["-y", "@modelcontextprotocol/server-postgres", "postgresql://readonly_user:pass@127.0.0.1:5432/ten_db_test"]
}
```

*(Nếu dùng `nvm` trên macOS mà IDE không nhận `npx` trong `PATH`, truyền đường dẫn tuyệt đối tới `npx` hoặc `mcp-server-postgres`.)*

### Cách 2: Đối chiếu nhanh qua CLI / Script trong transaction `READ ONLY`
Khi không bật MCP riêng cho dự án, dùng biến môi trường của môi trường test (không in chuỗi kết nối ra log):

```bash
psql "$TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -c "BEGIN READ ONLY; SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename; COMMIT;"
```

## Checklist trước khi bàn giao
- Đã kiểm tra đúng tên bảng, kiểu cột, khóa ngoại, index và constraint thực tế từ DB/migration (không đoán tên cột).
- Dữ liệu kiểm chứng ghi trong báo cáo khớp với bản ghi thật trên DB test sau khi test chạy xong.
