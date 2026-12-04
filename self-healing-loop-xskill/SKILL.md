---
name: self-healing-loop-xskill
description: Chẩn đoán và sửa lỗi kỹ thuật có bằng chứng trong phần việc được giao. Dùng cho lỗi build, lint, typecheck, kiểm thử hoặc môi trường có thể tái hiện.
---

# Vòng tự sửa của worker

1. Lưu lệnh, mã thoát, lỗi đầu tiên có ý nghĩa, môi trường và bản sửa. Tái hiện bằng lệnh nhỏ nhất còn thể hiện lỗi.
2. Phân loại lỗi thuộc mã, bài test, dependency hay môi trường. Với ví dụ như xung đột cổng hoặc DB không kết nối, xác nhận tiến trình và cấu hình thực tế trước khi sửa. Nếu cần thay runtime, CSDL hoặc dịch vụ dùng chung, báo KTS để xác định phạm vi.
3. Sửa một giả thuyết có căn cứ rồi chạy lại lệnh đã lỗi. Sau tối đa **3 lượt với cùng cách xử lý**, đánh giá lại nguyên nhân hoặc giao về KTS nếu đang kẹt. Ghi thay đổi, kết quả và bước tiếp theo.
4. Khi sửa xong, trả lại bản sửa và lệnh tái kiểm cho người nhận. Với Web/Fullstack, [hai QA và Dev tiếp tục vòng nghiệm thu](../bmad-architect-dispatch/references/dual-qa.md) qua các bản sửa cho tới khi đạt. Nếu có bài học tái sử dụng, ghi vào [kho cạm bẫy](../pitfall-memory-xskill/SKILL.md).
