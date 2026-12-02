# 🌿 QUY TRÌNH LÀM VIỆC VỚI GIT & GITHUB CHUYÊN NGHIỆP

Tài liệu này quy định chuẩn mực Git cho toàn bộ team AI & Developer khi vận hành dưới `xskill`, kết hợp thực tiễn chuẩn hóa từ `gh-address-comments` và `gh-fix-ci` của OpenAI Codex.

---

## 1. CHIẾN LƯỢC NHÁNH & CÔ LẬP WORKSPACE

1. **Bảo vệ nhánh chính (`main` / `master`):**
   - Tuyệt đối không code trực tiếp tính năng lớn lên `main` nếu dự án đang chạy production hoặc có nhiều người/agent cùng làm.
   - Quy ước đặt tên nhánh:
     - Tính năng mới: `feat/<ticket-hoac-module>-<mo-ta-ngan>` (vd: `feat/auth-jwt-refresh`)
     - Sửa lỗi: `fix/<mo-ta-ngan>` (vd: `fix/booking-race-condition`)
     - Vá khẩn production: `hotfix/<mo-ta-ngan>`
     - Tái cấu trúc / Dọn dẹp: `refactor/<mo-ta-ngan>`, `chore/<mo-ta-ngan>`
2. **Song song hóa an toàn bằng Worktree / Share Workspace:**
   - Khi nhiều agent cùng sửa code trên một repo, mỗi agent phải làm trên workspace riêng (`swarm` `workspace: "share"` hoặc `git worktree add ../wt-<role> -b feat/<role>`).
   - Luôn chạy `git status -sb` và `git branch --show-current` trước khi sửa file hoặc commit để chắc chắn đang đứng đúng nhánh.

---

## 2. CHUẨN ATOMIC COMMIT & CONVENTIONAL COMMITS

1. **Mỗi commit là một đơn vị logic trọn vẹn (Atomic):**
   - Không gom hàng chục thay đổi không liên quan (vừa sửa UI, vừa đổi schema DB, vừa format toàn repo) vào 1 cục commit khổng lồ.
   - Không commit file rác (`.DS_Store`, `node_modules/`, log tạm, file build không theo dõi).
2. **Định dạng message theo Conventional Commits:**
   ```text
   <type>(<scope>): <mô tả ngắn gọn bằng tiếng Anh hoặc tiếng Việt thống nhất theo repo>
   ```
   Các `type` chuẩn:
   - `feat`: Thêm tính năng mới
   - `fix`: Sửa bug
   - `refactor`: Tái cấu trúc code không đổi hành vi
   - `perf`: Tối ưu hiệu năng
   - `test`: Thêm hoặc sửa test
   - `docs`: Cập nhật tài liệu / `AGENTS.md`
   - `ci` / `build`: Cấu hình CI/CD, script đóng gói
   - `chore`: Công việc bảo trì khác
3. **Ví dụ tốt:**
   - `feat(wallet): enforce balance check before trip claim`
   - `fix(ios): embed main.jsbundle in simulator release build`

---

## 3. CỔNG KIỂM SOÁT TRƯỚC KHI COMMIT / PUSH (PRE-FLIGHT GATE)

Trước khi chạy `git commit` hoặc `git push`, bắt buộc chạy đủ 4 kiểm tra:
1. **Soi diff toàn bộ:** `git diff --staged` (hoặc `git diff`) để chắc chắn không có code thừa, `console.log` debug rác, hoặc code demo giả.
2. **Quét rò rỉ bí mật (Zero-Secret Check):**
   - Tuyệt đối không stage/commit `.env`, key `.p8`, `.pem`, `.keystore`, `.jks`, token, mật khẩu thật, file `google-services.json` chứa secret nhạy cảm nếu repo đặt ở chế độ public.
   - Đảm bảo `.gitignore` che đúng các file nhạy cảm và artifact build tạm.
3. **Chạy kiểm tra kỹ thuật:** `typecheck`, `lint`, và `test` phải pass (`Exit Code = 0`).
4. **Không ghi đè lịch sử phá hoại:**
   - Tuyệt đối **CẤM** `git push --force`, `git reset --hard`, hay `git checkout -- .` xóa công sức người khác nếu chưa có sự đồng ý rõ ràng từ CTO. Nếu cần cập nhật lại PR branch, dùng `git push --force-with-lease` sau khi kiểm tra kỹ.

---

## 4. XỬ LÝ PULL REQUEST & CI CHUYÊN NGHIỆP (HỌC TỪ OPENAI CODEX)

### A. Quy trình giải quyết Review Comments (`gh-address-comments` pattern)
1. Kiểm tra PR của nhánh hiện tại: `gh pr view --json number,url,state`.
2. Lấy toàn bộ review threads/comments chưa resolve qua `gh api` hoặc `gh pr view --comments`.
3. Phân loại từng comment: **Cần sửa code** vs **Cần giải thích kỹ thuật** vs **Out-of-scope**.
4. Sửa code từng điểm sạch sẽ, chạy lại test verify, commit rõ ràng rồi mới trả lời từng thread kèm commit hash/giải thích cụ thể.

### B. Quy trình tự bắt & sửa lỗi CI (`gh-fix-ci` pattern)
1. Khi CI trên GitHub Actions bị đỏ: chạy `gh pr checks` để liệt kê job fail.
2. Lấy log lỗi thật của job fail: `gh run view <run-id> --log-failed`.
3. Đối chiếu log lỗi với code local, tái hiện lỗi ở local trước, sửa tận gốc + chạy test local pass, rồi mới push lại. Tuyệt đối không "đẩy bừa lên GitHub để thử xem CI có xanh không".

### C. Merge & Dọn dẹp sau Release
- Ưu tiên **Squash and Merge** hoặc **Rebase** gọn gàng tùy quy chuẩn repo.
- Sau khi merge xong vào `main`: gắn tag version nếu phát hành (`git tag -a vX.Y.Z -m "..."`), xóa nhánh feature đã merge để giữ repo sạch sẽ.
