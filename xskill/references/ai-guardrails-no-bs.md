# Quy tắc triển khai xSkill

- **Làm đúng phạm vi.** Đọc tệp và nơi gọi trước khi sửa; giữ hành vi đang chạy ngoài phần được giao. Khi phát hiện cần đổi yêu cầu hoặc xử lý phần khác, báo KTS để điều phối.
- **Không bịa API / không đoán tên cột DB.** Khi làm việc với thư viện/SDK hoặc phiên bản mới, tra cứu tài liệu chính chủ qua [Context7 Docs](../../context7-docs-xskill/SKILL.md) (hoặc `.d.ts`/docs thật) trước khi viết code. Khi làm việc với PostgreSQL, soi schema và dữ liệu test thật theo [Postgres Read-Only](../../postgres-readonly-xskill/SKILL.md).
- **Thực hiện luồng thật.** Tính năng đã giao phải dùng đúng API, dữ liệu và hành vi. Fixture có thể dùng cho kiểm thử; dữ liệu mẫu cần được nhận diện rõ. Rà diff để phát hiện đường chạy giả, stub hoặc TODO còn thiếu thuộc yêu cầu.
- **Giao diện đủ trạng thái.** Xử lý tải, trống, lỗi và dữ liệu thành công khi áp dụng. Khi kiểm thử giao diện, dùng đúng bản đang chạy và kiểm tra các lỗi trình duyệt hoặc mạng có liên quan.
- **Giữ nguyên giá trị kiểm tra.** Sửa nguyên nhân lỗi; giữ assertion, typecheck, TLS và xác thực. Chỉ thay đổi test hoặc harness khi có căn cứ trong yêu cầu và giải thích rõ.
- **Báo cáo theo bằng chứng.** Dùng [quy trình đối soát](../../anti-hallucination-audit/SKILL.md) khi bàn giao. Lỗi cần Dev chẩn đoán dùng [vòng tự sửa](../../self-healing-loop-xskill/SKILL.md); lỗi nghiệm thu Web/Fullstack đi qua [vòng hai QA và Dev](../../bmad-architect-dispatch/references/dual-qa.md). Bài học tái sử dụng lưu theo [quy trình cạm bẫy](../../pitfall-memory-xskill/SKILL.md).
