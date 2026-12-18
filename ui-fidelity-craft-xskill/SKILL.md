---
name: ui-fidelity-craft-xskill
description: >-
  Thiết kế và nghiệm thu giao diện chất lượng cao theo quy trình chốt concept trước, rút design system rồi đối chiếu từng hạng mục trên trình duyệt thật (desktop, mobile và chuyển động).
  Dùng khi xây mới trang, dashboard, màn hình sản phẩm hoặc thiết kế lại UI/animation. Không dùng cho sửa lỗi logic nhỏ trong giao diện đã ổn định.
---

# Chuẩn Thi Công & Đối Chiếu Giao Diện (UI Fidelity)

Tránh tình trạng nhảy thẳng vào code tạo ra giao diện đại trà, vỡ bố cục hoặc lệch xa ý đồ thiết kế.

## 1. Chốt Concept trước khi viết code

- Nếu màn hình chưa có thiết kế chốt từ Figma hoặc ảnh mẫu: tạo trước **concept trực quan** (dùng `image-generator` hoặc bản phác thảo HTML) cho màn hình chính / từng phần quan trọng với **nội dung thật của sản phẩm** (tránh Lorem Ipsum).
- Với trang dài nhiều section hoặc dashboard có trạng thái quan trọng, chốt concept theo từng section hoặc đủ cả bản desktop và mobile.
- Khi người dùng đã duyệt concept, coi đó là **spec thi công**: không tự ý đổi bố cục, màu chủ đạo hay nhồi thêm hiệu ứng ngoài thiết kế.

## 2. Rút Mini Design System trước khi dựng component

Trước khi code hàng loạt, chốt gọn trong tài liệu hoặc CSS tokens của dự án:
- Bảng màu (nền, bề mặt, chữ chính/phụ, màu nhấn, trạng thái lỗi/cảnh báo/đạt) đảm bảo đủ tương phản.
- Thang chữ (font, cỡ chữ, độ đậm, line-height) và nhịp khoảng cách (spacing, bo góc, độ nổi).
- Quy tắc trạng thái bắt buộc cho mọi màn hình: **đang tải (loading)**, **trống (empty)**, **lỗi (error)** và **có dữ liệu thật**.

## 3. Đối chiếu trình duyệt thật bằng Fidelity Ledger

Sau khi dựng mã nguồn trên bản chạy thật, mở trình duyệt thực (`browser` subagent hoặc Playwright) và kiểm tra lần lượt cả **desktop** lẫn **mobile**:

| Hạng mục đối chiếu | Tiêu chí đạt |
| --- | --- |
| Bố cục & căn lề | Khớp phân cấp thị giác của concept, không vỡ grid, không chồng đè phần tử, không tràn ngang. |
| Nội dung & chữ | Không bị cắt chữ vô lý, không rớt dòng xấu ở nút/thẻ, đúng tiếng Việt và dữ liệu thật. |
| Trạng thái & tương tác | Click, lọc, modal, form, hover/focus hoạt động mượt; không có lỗi console hoặc request mạng hỏng. |
| Chuyển động (nếu có) | Mô tả rõ vật gì chuyển động, quãng đường, tốc độ và thứ tự; kiểm tra ở các mốc frame cụ thể (ví dụ `0ms / 300ms / 600ms / 900ms`) và tôn trọng `prefers-reduced-motion`. |

Chỉ báo hoàn tất sau khi đã sửa hết các điểm lệch trong bảng đối chiếu và đính kèm ảnh chụp hoặc đường dẫn kiểm chứng trên bản chạy thật.
