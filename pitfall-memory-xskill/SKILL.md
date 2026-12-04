---
name: pitfall-memory-xskill
description: Đọc và lưu bài học kỹ thuật theo dự án để tránh lặp lỗi đã có nguyên nhân và cách xử lý. Dùng khi tiếp nhận dự án hoặc sau khi khắc phục một lỗi có thể tái diễn.
---

# Kho cạm bẫy của dự án

Dùng kho sẵn có, thường là `output/pitfalls.json` hoặc mục Pitfalls trong `AGENTS.md`. Khi vào dự án, chỉ đọc các mục liên quan đến phạm vi đang làm và kiểm tra còn đúng với stack hiện tại.

Khi có bài học có thể tái sử dụng, cập nhật mục cùng nguyên nhân thay vì tạo thêm bản ghi. Ghi mã, dự án, dấu hiệu nhận biết, nguyên nhân đã xác minh, cách sửa và biện pháp phòng ngừa. Dẫn log hoặc commit khi có. Tuân thủ quy tắc repo về lưu và commit tài liệu nội bộ.
