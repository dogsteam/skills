---
name: project-wiki-xskill
description: >-
  Duy trì wiki dự án gọn nhẹ gồm mục lục, nhật ký quyết định và trang theo chủ đề để các phiên chat hoặc agent mới nắm ngay bối cảnh mà không phải đọc lại toàn bộ mã nguồn.
  Dùng khi bắt đầu dự án dài hạn, chuyển sang chủ đề chat mới cho cùng dự án, hoặc sau khi chốt quyết định kiến trúc quan trọng.
---

# Wiki Dự Án Sống (Project Wiki)

`AGENTS.md` giữ các luật ngắn bắt buộc; `pitfall-memory-xskill` giữ lỗi lặp cần tránh; **Project Wiki** giữ bức tranh kiến trúc, lý do chọn giải pháp và cách vận hành để tri thức được biên soạn một lần rồi cập nhật dần, không phải khám phá lại ở mỗi chủ đề chat mới.

## 1. Vị trí lưu (tôn trọng Zero-Footprint)

- **Repo nội bộ được phép lưu tài liệu:** dùng `docs/wiki/`.
- **Repo của khách hoặc repo chưa cho phép commit tài liệu nội bộ:** dùng `output/xskill-wiki/` (đã được `xskill-apply.mjs` ẩn qua `.git/info/exclude`).

## 2. Cấu trúc 3 lớp

```text
<wiki-root>/
├── index.md       # Mỗi trang đúng 1 dòng: [Tiêu đề](topic.md) — tóm tắt 1 câu
├── log.md         # Append-only, mục mới nhất nằm cuối tệp
└── <topic>.md     # Mỗi phân hệ / quyết định / hướng dẫn vận hành 1 trang ngắn
```

Định dạng chuẩn cho từng mục trong `log.md` để `grep` tức thì:

```markdown
## [YYYY-MM-DD] decision | Tiêu đề ngắn gọn
- Bối cảnh: ...
- Quyết định & lý do: ...
- Tệp / Commit liên quan: ...
```

Nhãn loại mục cố định: `setup`, `decision`, `gotcha`, `howto`, `lint`.

## 3. Quy tắc đọc và cập nhật

1. **Khi mở phiên/chủ đề mới trên cùng dự án:** Đọc `index.md` và 10–15 dòng cuối của `log.md` trước tiên; chỉ mở các `<topic>.md` liên quan trực tiếp đến đầu việc đang làm.
2. **Khi cập nhật sau đầu việc lớn:** Cập nhật thẳng trang `<topic>.md` bị ảnh hưởng, thêm 1 mục ngắn vào cuối `log.md` và giữ `index.md` đồng bộ.
3. **Chống tài liệu chết (Stale Check):** Nếu phát hiện trang wiki lệch với mã nguồn thực tế, sửa ngay phần lệch hoặc đánh dấu lỗi thời theo bằng chứng trong mã/commit. Không chép lại toàn bộ mã nguồn vào wiki — chỉ lưu cấu trúc, luồng dữ liệu, lệnh chuẩn và quyết định "tại sao làm vậy".
