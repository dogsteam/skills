---
name: overnight-experiment-xskill
description: >-
  Chạy vòng lặp tối ưu tự động một chỉ số đo được bằng lệnh (tốc độ, độ chính xác, kích thước bundle, bộ nhớ) với trọng tài read-only và tự động giữ hoặc hoàn tác commit.
  Dùng khi cần cải thiện một con số cụ thể qua nhiều lượt thử (kể cả chạy dài với /goal). Không dùng cho tiêu chí cảm tính hoặc thao tác chạm production.
---

# Vòng Lặp Tối Ưu Chỉ Số (Experiment Loop)

Áp dụng khi mục tiêu rút gọn được thành **một lệnh in ra một con số đo được** và một lượt chạy chỉ tốn vài phút.

## 1. Chốt hợp đồng trước khi chạy

1. **Chỉ số mục tiêu (Metric):** Lệnh đo chính xác, dòng output trích xuất con số và chiều tốt hơn (cao hơn hay thấp hơn).
2. **Trọng tài bất biến (Read-only Judge):** Script benchmark, tập dữ liệu chấm điểm và bộ test hồi quy là **chỉ đọc**. Tuyệt đối cấm sửa trọng tài để làm đẹp chỉ số.
3. **Phạm vi tệp được sửa:** Khóa rõ danh sách tệp/thư mục được phép thay đổi; mọi tệp khác giữ nguyên.
4. **Ngân sách & điều kiện dừng:** Giới hạn thời gian mỗi lượt (mặc định 5 phút, quá 10 phút thì dừng và coi là thất bại), tổng số lượt tối đa hoặc ngưỡng chỉ số mục tiêu.
5. **Nhánh làm việc riêng:** Tạo nhánh mới từ trạng thái Git sạch (`git checkout -b exp/<ten-muc-tieu>`). Không chạy thử nghiệm trên `main`.

## 2. Quy trình mỗi vòng lặp

1. **Đo mốc chuẩn (Baseline):** Chạy lệnh đo trên mã gốc trước khi sửa bất kỳ dòng nào và ghi dòng đầu tiên vào `results.tsv` (dùng tab phân cách: `commit\tmetric\tstatus\tdescription`; không commit tệp log tạm nếu repo không yêu cầu).
2. **Đặt giả thuyết hai góc nhìn (Dual-Brain):**
   - *Góc hệ thống:* Truy đúng điểm nghẽn hoặc nguyên nhân gốc trên toàn luồng.
   - *Góc hợp đồng & biên:* Kiểm tra giả định, trường hợp biên và tính tương đương đầu ra để tránh tối ưu nhanh nhưng sai kết quả.
3. **Sửa nhỏ, một giả thuyết mỗi lượt:** Commit gọn thay đổi đó trên nhánh `exp/<ten-muc-tieu>`.
4. **Kiểm chứng kép:** Chạy cả bộ test hồi quy lẫn lệnh đo chỉ số. Ứng viên nhanh hơn nhưng sai đầu ra hoặc gãy test bị loại ngay.
5. **Giữ hoặc hoàn tác tự động:**
   - Đạt đúng hành vi và chỉ số cải thiện rõ: **giữ commit**, cập nhật mốc tốt nhất và ghi `keep` vào `results.tsv`.
   - Không cải thiện, lỗi hoặc quá giờ: hoàn tác về commit tốt nhất trước đó (`git reset --hard <best_sha>`), ghi `revert`/`timeout` và dùng thất bại đó để chọn giả thuyết tiếp theo.

## 3. Khi nào phải dừng

- Đạt ngưỡng mục tiêu đã chốt hoặc chạm giới hạn số lượt/thời gian.
- Ba lượt liên tiếp không tìm ra giả thuyết có triển vọng rõ ràng.
- Phát hiện lỗi ở dữ liệu/trọng tài hoặc cần quyết định đánh đổi kiến trúc của người dùng.

Kết thúc vòng lặp, báo bảng so sánh mốc đầu – mốc tốt nhất, tổng số lượt giữ/loại, lệnh đã chạy và các phần chưa được kiểm tra.
