---
name: context7-docs-xskill
description: >-
  Tra cứu tài liệu chính chủ mới nhất qua MCP Context7 trước khi viết code hoặc cấu hình thư viện, SDK, framework.
  Dùng khi KTS trưởng, Dev hoặc QA chuẩn bị viết code mới, nâng cấp phiên bản, xử lý lỗi API hoặc không chắc chữ ký hàm hiện hành (Next.js, React, Expo, Vitest, Playwright, Prisma, Express...).
---

# Context7 Docs — Chống AI Bịa API & Cú Pháp Cũ

## Khi nào bắt buộc dùng

- Trước khi viết code tích hợp, cấu hình hoặc migrate thư viện/framework/SDK không nằm sẵn trong codebase hiện tại.
- Khi gặp lỗi phiên bản, deprecation warning hoặc khác biệt API giữa các bản major (ví dụ Next.js App Router, Vitest, Playwright, Expo SDK, Prisma).
- Khi chọn thư viện hoặc kiểm tra option/flag/default của CLI, database, runtime.

## Quy trình chuẩn

1. **Xác định đúng phiên bản trong dự án:** Đọc `package.json`, `requirements.txt` hoặc lockfile để lấy tên gói và phiên bản thực tế đang dùng.
2. **Tra cứu qua MCP `context7`:**
   - Gọi tool `resolve-library-id` với tên thư viện/framework.
   - Gọi `query-docs` (hoặc `get-library-docs`) tập trung đúng chủ đề đang làm và khớp phiên bản dự án.
3. **Đối chiếu trước khi áp dụng:** Chỉ dùng API, option và đường dẫn import vừa xác nhận từ tài liệu hoặc trong mã nguồn hiện có. Không tự suy đoán hàm theo trí nhớ cũ.
4. **Khi môi trường chưa nạp MCP `context7`:**
   - Kiểm tra `~/.gemini/config/mcp_config.json` đã có entry `"context7": { "url": "https://mcp.context7.com/mcp" }` chưa (chạy `xskill-apply.mjs` để tự bổ sung).
   - Nếu đang chạy ở môi trường không có mạng/MCP, đọc trực tiếp `node_modules/<pkg>/*.d.ts` hoặc dùng tra cứu tài liệu chính thức thay thế và ghi rõ phần nào chưa kiểm chứng qua Context7.
