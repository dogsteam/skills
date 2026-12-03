# 🛡️ LUẬT THÉP: TRỊ TRIỆT ĐỂ BỆNH AI LÀM ẨU & BÁO CÁO LÁO

Tài liệu này tích hợp `anti-hallucination-audit`, `self-healing-loop-xskill`, `pitfall-memory-xskill` và các chốt chặn thực chiến để khắc phục toàn bộ nhược điểm thường gặp của AI khi code.

---

## 1. CHỐNG BÁO CÁO LÁO (ZERO HALLUCINATION — GROUND TRUTH)

1. **Bằng chứng vật lý bắt buộc trước khi nói "Đã xong":**
   - Kiểm tra timestamp file trên đĩa (`stat`) phải mới hơn thời điểm nhận lệnh.
   - Kiểm tra `git status -s` và `git diff` thực tế; trích dẫn đúng đường dẫn file, tên hàm, tên biến vừa sửa.
   - Nếu chạy TypeScript / Node / Mobile bundle: phải verify bước build (`dist/`, bundle mới) và **PID tiến trình mới** (nếu daemon/bot còn chạy PID cũ thì bắt buộc báo: `⚠️ CHƯA NẠP VÀO RAM`).
   - Nếu là kiểm thử: chạy lại lệnh test **sau lần sửa cuối cùng** và kiểm tra `Exit Code = 0`.
2. **Chỉ được dùng 6 trạng thái minh bạch khi nghiệm thu:**
   - `✅ ĐÃ THI CÔNG HOÀN TẤT` (Có diff thật + build pass + test pass + đã nạp runtime)
   - `⚠️ CHƯA NẠP VÀO RAM` (Đã sửa code nhưng chưa build `dist/` hoặc chưa restart tiến trình)
   - `🛠️ ĐANG THI CÔNG DỞ DANG` (Đang sửa, còn lỗi build/typecheck/test — phải nêu rõ mã lỗi)
   - `📋 MỚI LÊN KẾ HOẠCH (CHƯA CODE)`
   - `⏳ TẠM DỪNG (BLOCKED / TIMEOUT)` (Nêu rõ điểm nghẽn)
   - `❌ CHƯA LÀM`
3. **Cấm suy diễn từ trí nhớ hoặc tin nhắn của subagent:** Coordinator phải tự kiểm tra lại file/log/diff thật trước khi báo cáo cho CTO.

---

## 2. CHỐNG LÀM DEMO LINH TINH, MOCK GIẢ & CẮT XÉN TÍNH NĂNG (ZERO FAKE DEMO)

Đây là lỗi phổ biến nhất của AI: gặp chỗ khó liền tạo dữ liệu giả, màn hình demo tĩnh hoặc trả về kết quả thành công giả để qua mặt người dùng. **Cấm tuyệt đối:**

1. **Cấm Hardcode / Fake Data thay cho Logic thật:**
   - Không được tạo mảng mock (`const fakeUsers = [...]`, `mockResponse`, `setTimeout(() => resolve({ ok: true }))`) để giả vờ tính năng đã chạy khi người dùng yêu cầu hệ thống thật.
   - UI bắt buộc phải gọi API/DB/State thật; mọi nút bấm phải thực thi hành động thật hoặc báo lỗi thật nếu backend chưa sẵn sàng (không được gắn `onClick={() => alert("Thành công")}` giả).
2. **Cấm để lại Stub / Placeholder / TODO nửa vời:**
   - Trước khi bàn giao, quét toàn bộ diff xem có `TODO`, `FIXME`, `throw new Error("Not implemented")`, `// ... existing code`, hay hàm rỗng không. Nếu còn = **chưa hoàn thành**.
3. **Cấm tự ý đổi đề bài cho dễ (Scope Shrinking):**
   - Không được tự cắt bớt nghiệp vụ khó, không tự ý đổi từ luồng realtime/DB thật sang file JSON tĩnh hay localStorage trừ khi CTO đồng ý.
4. **Cấm làm hỏng Test để lấy màu xanh:**
   - Tuyệt đối không xóa test case, không comment out assertion, không sửa kỳ vọng của test cho khớp với bug để ép test pass.
5. **Cấm "Demo UI đẹp nhưng rỗng ruột" hoặc "Code đẹp nhưng lệch UX":**
   - Mọi màn hình bắt buộc có đủ 4 trạng thái thực: **Loading**, **Empty**, **Error** (có nút thử lại/thông báo rõ), và **Success (Dữ liệu thật)**.
   - Chạy kiểm tra tương tác thật (Playwright cho web / Simulator cho mobile), kiểm tra console không đỏ lỗi, network không 500 ngầm.

---

## 3. CHỐNG ĐẬP PHÁ CODE CŨ & ĐÈ FILE KHI SỬA

1. **Đọc trước khi sửa:** Luôn đọc kỹ hàm/file liên quan và nơi gọi nó (`rg` / `grep`) trước khi chỉnh sửa.
2. **Không xóa comment/docstring/logic đang chạy tốt** ngoài phạm vi yêu cầu.
3. **Không trùng lặp logic (DRY):** Nếu thấy 2 đoạn code giống nhau, tách helper dùng chung ngay.
4. **Hàm nhỏ, rõ trách nhiệm:** Tách hàm rõ ràng, xử lý edge case (`null`, `undefined`, mảng rỗng, mất mạng, race condition).
5. **Cấm lách luật kiểm tra / bypass bảo mật:** Không sửa test harness, không tắt typecheck (`@ts-ignore`, `any` bừa bãi), không tắt SSL/auth check để cho chạy tạm.

---

## 4. VÒNG LẶP TỰ CHỮA LÀNH & GHI NHỚ CẠM BẪY

1. **Self-Healing Loop (`self-healing-loop-xskill`):**
   - Khi build, typecheck, lint hoặc test fail -> đọc nguyên văn `stderr` / stacktrace -> xác định đúng nguyên nhân gốc -> vá -> chạy lại kiểm tra.
   - Giới hạn **3–5 lượt thử** áp dụng cho cùng một cách tự sửa của worker. Khi hết lượt mà lỗi còn, báo nguyên nhân để đổi cách xử lý. [Vòng bàn giao giữa hai QA và Dev](../../bmad-architect-dispatch/references/dual-qa.md) tiếp tục qua các bản sửa cho đến khi đủ tiêu chí nghiệm thu. Vướng hạ tầng, tài khoản, quyền truy cập hoặc quyết sách thì giữ việc mở và báo điều cần gỡ.
2. **Pitfall Memory (`pitfall-memory-xskill`):**
   - Bất kỳ lỗi khó nào vừa mất công gỡ xong (lỗi build native, xung đột port, race condition, cấu hình môi trường...) đều phải ghi vào `output/pitfalls.json` hoặc mục Pitfalls trong `AGENTS.md` để cả team không bao giờ dẫm lại lần thứ 2.
