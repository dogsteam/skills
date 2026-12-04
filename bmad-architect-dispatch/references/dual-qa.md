# Vòng kiểm thử hai QA

Áp dụng khi BMAD/XSkill nghiệm thu thay đổi Web/Fullstack bằng Vitest và Playwright hoặc khi người dùng yêu cầu hai QA. Kiến trúc sư trưởng điều phối và tổng hợp bằng chứng; Dev sửa lỗi sản phẩm.

## Phân công

| Người phụ trách | Công cụ và phạm vi |
| --- | --- |
| `qa-vitest` | **Vitest** cho unit test, gồm logic nghiệp vụ, các trường hợp biên và bài kiểm hồi quy ở lớp đơn vị. Dùng suite và lệnh của dự án; nếu thiếu Vitest, QA tự cài bản tương thích bằng package manager của repo. Dùng devDependency và lockfile khi dự án cho phép thay đổi dependency; nếu chưa được phép, dùng môi trường QA riêng khi khả thi và ghi phiên bản. |
| `qa-playwright` | **Playwright** cho E2E UI trên trình duyệt và kiểm thử API. Ưu tiên runner đã cấu hình cho dự án. Nếu dự án chưa ghi runner, đọc địa chỉ từ `~/.local/state/bmad-architect-dispatch/playwright-runner` nếu có. Xác nhận đường chạy, phiên bản ứng dụng đích và dữ liệu test trước khi chạy. Địa chỉ runner có thể khác với URL ứng dụng; dùng URL và port đúng với dự án. |

Giao hai QA cho hai người hoặc agent thực tế khác nhau và tách khỏi người sửa. Cả hai nhận cùng mã ticket, tiêu chí nghiệm thu và SHA hoặc mã build xác minh được. QA chạy song song khi dữ liệu và môi trường cho phép. Nếu thiếu QA, runner, quyền hoặc bản build đúng, ghi phần đó đang chờ hoặc bị chặn và báo lý do; các phần còn chạy được vẫn tiếp tục. Một lần chạy kiêm nhiệm có thể cung cấp bằng chứng cho một phần việc nhưng chưa đáp ứng nghiệm thu hai QA độc lập.

## So sánh, gửi lỗi và chạy lại

1. **Kiểm thử riêng.** Mỗi QA lưu kết quả theo ticket, vòng kiểm thử, SHA/mã build, môi trường, lệnh và log hoặc report. Ghi số bài đạt, lỗi, bỏ qua và bài chưa chạy. Với lỗi UI/API, đính trace, ảnh hoặc chi tiết request đã loại dữ liệu nhạy cảm khi có ích.
2. **Đối chiếu theo tiêu chí nghiệm thu.** Hai QA so khớp kết quả theo hành vi cần bảo đảm, ghi phần chỉ một suite bao phủ và các lỗi trùng hoặc khác lớp. Suite này đạt không ghi đè lỗi của suite kia. Khi kết quả mâu thuẫn, xác minh lại bản build, dữ liệu, môi trường và điều kiện tái hiện.
3. **Bàn giao cho Dev.** Gộp lỗi trùng thành một mục, gồm mã lỗi, tiêu chí bị vi phạm, cách tái hiện, mong đợi/thực tế, suite, SHA/mã build và bằng chứng. Tách sự cố runner, dữ liệu test hoặc lỗi bài test khỏi lỗi sản phẩm và giao đúng người xử lý. Dev trả lại bản sửa có SHA/mã build cùng danh sách lỗi đã xử lý.
4. **Cả hai QA chạy lại.** Trên mỗi bản sửa, chạy lại bài từng lỗi và toàn bộ suite bắt buộc trong phạm vi ticket. Playwright phải kiểm trên ứng dụng đang phục vụ đúng bản sửa; kết quả của bản cũ không đi theo SHA/mã build mới. Nếu còn lỗi hoặc có hồi quy, cập nhật bản đối chiếu rồi giao lại Dev. Lặp cho đến khi đủ điều kiện đóng; giới hạn thử lại của một thao tác tự sửa không thay thế vòng QA–Dev.

## Điều kiện đóng

Chỉ ghi `done` khi cả hai QA báo đạt trên cùng bản sửa, toàn bộ bài bắt buộc đã chạy và mọi lỗi trong phạm vi nghiệm thu đã được xác nhận sửa. Các bài kiểm tra backend thuộc tiêu chí của dự án cũng phải đạt. Bài bị bỏ qua, runner không truy cập được, kết quả thiếu bằng chứng và lỗi chập chờn chưa giải thích được đều để mở. Không gỡ bài, nới assertion, đổi ngưỡng hay dùng kết quả retry để che lỗi. Nếu vướng điều kiện bên ngoài, ghi `kẹt`, nêu việc cần gỡ và tiếp tục khi điều kiện được đáp ứng.

Khi dùng War Room, ghi hai vai `qa-vitest` và `qa-playwright` trên cùng ticket, bản sửa và phiên nguồn. Nếu dùng bản cũ chỉ có vai `qa`, tách hai mã lượt cho mỗi bản sửa, ví dụ `<short-sha>-vitest` và `<short-sha>-playwright`. Ghi danh tính thật của từng QA bằng `xskill-emit.mjs --actor` và dẫn về báo cáo của lượt đó. Bản tổng hợp dẫn cả hai báo cáo.
