---
name: pitfall-memory-xskill
description: Đọc và lưu bài học kỹ thuật theo dự án để tránh lặp lỗi đã có nguyên nhân và cách xử lý. Dùng khi tiếp nhận dự án hoặc sau khi khắc phục một lỗi có thể tái diễn.
---

# Kho cạm bẫy của dự án

Dùng kho sẵn có, thường là `output/pitfalls.json` hoặc mục Pitfalls trong `AGENTS.md`. Khi vào dự án, chỉ đọc các mục liên quan đến phạm vi đang làm và kiểm tra còn đúng với stack hiện tại.

## Ghi nhận và nâng cấp luật (Quy tắc sai 2 lần)

- Khi có bài học có thể tái sử dụng, cập nhật mục cùng nguyên nhân trong kho cạm bẫy thay vì tạo thêm bản ghi trùng. Ghi mã, dự án, dấu hiệu nhận biết, nguyên nhân đã xác minh, cách sửa và biện pháp phòng ngừa; dẫn log hoặc commit khi có.
- **Không phình `AGENTS.md` sau 1 lỗi lẻ:** Chỉ khi **cùng một lỗi lặp lại 2 lần** mới chạy hồi cứu ngắn và thêm **đúng 1 dòng luật cụ thể** vào `AGENTS.md` (ưu tiên lệnh, đường dẫn hoặc bất biến kiểm tra được; không ghi lời khuyên chung chung như "cẩn thận hơn"). Nếu lỗi thuộc 1 thư mục con, đặt ở `AGENTS.md` của thư mục đó.
- **Khóa cứng lỗi tái diễn:** Nếu đã thêm luật vào `AGENTS.md` mà lỗi nghiêm trọng vẫn tái diễn, đẩy nó xuống kiểm tra tự động (test, CI check hoặc hook chặn trước khi thực thi).
- **Gọt mỡ định kỳ:** Khi rà soát `AGENTS.md` cũ, mạnh dạn cắt bớt câu nhắc thừa viết cho model đời cũ (như nhắc format chung chung, nhắc suy nghĩ từng bước); chỉ giữ lệnh chuẩn, kiến trúc cốt lõi, bất biến nghiệp vụ và ranh giới phạm vi. Luôn tuân thủ quy tắc repo về lưu và commit tài liệu nội bộ.
