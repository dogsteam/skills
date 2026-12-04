---
name: evals-benchmark-xskill
description: Đo độ trễ, tỷ lệ thành công hoặc hồi quy hiệu năng theo kịch bản trên ứng dụng chạy thật. Dùng khi cần benchmark hoặc xác minh mục tiêu hiệu năng đã được giao.
---

# Benchmark và đánh giá kịch bản

1. Chốt luồng, tiêu chí đo và ngưỡng của dự án trước khi chạy. Chọn chỉ số phù hợp, ví dụ tỷ lệ hoàn thành, p50/p95 độ trễ hoặc FPS. Nếu chưa có ngưỡng, báo số đo và điều kiện chạy.
2. Dùng harness có sẵn của dự án. Với Web/Fullstack, [hướng dẫn môi trường QA](../xskill/references/qa-testing-guide.md) là nguồn cho lệnh và runner; chọn kịch bản theo yêu cầu đang đo.
3. Cố định SHA hoặc build, môi trường, dữ liệu, số lượt, tải và điều kiện làm nóng. Khi so trước/sau, giữ điều kiện tương đương và ghi các khác biệt.
4. Báo mẫu đo, kết quả, lỗi hoặc lượt bỏ qua, log và biến động đáng kể. Đánh giá đạt theo ngưỡng đã chốt. [Nghiệm thu hai QA](../bmad-architect-dispatch/references/dual-qa.md) vẫn yêu cầu các bài bắt buộc đạt và lỗi trong phạm vi đã đóng.
