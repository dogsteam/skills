---
name: anti-hallucination-audit
description: Đối soát mã, kiểm thử, bản build, runtime và hình ảnh theo bằng chứng thật. Dùng khi cần xác nhận tiến độ, bàn giao hoặc kiểm tra kết quả được báo cáo.
---

# Đối soát kết quả

Xác định yêu cầu cần kiểm chứng, repo, ticket, SHA/mã build và môi trường trước khi đối chiếu. Tiến độ từ agent hoặc War Room là đầu mối để tìm bằng chứng.

| Kết luận cần xác nhận | Bằng chứng |
| --- | --- |
| Đã sửa mã hoặc cấu hình | Đọc diff hoặc commit, đối chiếu tệp và hành vi đã thay đổi với yêu cầu. Timestamp chỉ giúp xác định tệp nào mới được ghi. |
| Đã kiểm thử | Lệnh, đúng bản sửa và môi trường, kết quả và log hoặc báo cáo. Ghi riêng các bài lỗi, bỏ qua hoặc chưa chạy. Với Web/Fullstack, dùng tiêu chí tại [vòng kiểm thử hai QA](../bmad-architect-dispatch/references/dual-qa.md). |
| Đã đóng gói | Artifact đúng nền tảng, phiên bản và bản sửa, kèm kết quả lệnh build. |
| Đã triển khai hoặc nạp bản mới | Xác nhận môi trường, URL/cổng, phiên bản thực tế và health check nếu có. PID hoặc timestamp là dữ kiện phụ; hot reload có thể giữ nguyên PID. |
| Hình ảnh phản ánh bản chạy | Đối chiếu URL/cổng hoặc thiết bị và app mục tiêu trước khi chụp. Ghi nguồn ảnh, màn hình và phiên bản khi cần. |
| Đã nghiệm thu | Quyết định của người được giao quyền gắn với bản đã bàn giao. |

Đọc báo cáo sẵn có trước. Chỉ chạy lại phép kiểm thuộc phạm vi đã được phép. Dùng [script thăm dò](scripts/verify-ground-truth.mjs) khi phù hợp với dự án; script có thể chạy `npm test`, và kết quả của nó cần được đối chiếu với yêu cầu và bản sửa.

## Bảng trạng thái

| Trạng thái | Khi dùng |
| --- | --- |
| **Đã thi công hoàn tất** | Toàn bộ đầu ra trong phạm vi giao đã được chứng minh. Nêu riêng đã kiểm thử, triển khai hoặc nghiệm thu đến đâu. |
| **Chưa nạp bản mới** | Đã sửa hoặc đã build, nhưng môi trường cần cập nhật vẫn chạy bản cũ hoặc chưa xác minh được. |
| **Đang thi công dở dang** | Đã bắt đầu nhưng còn thiếu đầu ra hoặc chưa đạt tiêu chí. |
| **Mới lên kế hoạch** | Đã có phân tích hoặc kế hoạch; thực hiện còn chờ. |
| **Tạm dừng** | Đang kẹt hoặc hết thời gian. Ghi rõ lý do và điều kiện tiếp tục. |
| **Chưa làm** | Chưa bắt đầu phần việc đang được hỏi. |

Mỗi mục báo cáo cần có yêu cầu, trạng thái, bằng chứng và việc còn mở nếu có.

## Chốt kiểm chứng cuối lượt

- **Khai báo điểm mù kiểm thử (Bắt buộc):** Cuối mỗi báo cáo hoàn tất phải có 1 dòng nêu rõ những gì các phép kiểm **chưa phủ tới** (ví dụ: chưa chạy trên trình duyệt thật, chưa kiểm tra trên Windows, chưa đo tải thực tế).
- **Phản biện chẩn đoán cho lỗi nghiêm trọng (Adversarial Disproof):** Với lỗi hồi quy lớn hoặc sự cố ảnh hưởng production, giao 1 agent/phiên độc lập đóng vai phản biện chỉ tập trung tìm cách **bác bỏ chẩn đoán hoặc bản sửa** trước khi chốt phát hành.
- **Không sửa theo phỏng đoán:** Khi công cụ hoặc bản review báo một lỗi, phải tự tái hiện hoặc xác minh trên mã/log thật trước khi hành động.
