# 🧩 MẪU BOOTSTRAP DỰ ÁN KHI ÁP DỤNG XSKILL

Khi Trương Tổng nói *"Áp dụng xskill vào dự án X"*, kiểm tra nhanh 5 mục dưới đây và tạo/cập nhật file `AGENTS.md` tại gốc dự án (nếu chưa có hoặc còn thiếu chuẩn) để cả team AI dùng chung:

---

## 1. CHECKLIST KHỞI TẠO DỰ ÁN (30 GIÂY)

1. Kiểm tra repo Git (`git status -sb`, nhánh hiện tại, `.gitignore`).
2. Kiểm tra lệnh chạy, build, typecheck, test thực tế trong `package.json` / `Makefile` / `pyproject.toml` / `ios/` / `android/`.
3. Đọc `AGENTS.md` và `output/pitfalls.json` (nếu có). Nếu chưa có `AGENTS.md`, đề xuất hoặc khởi tạo bằng mẫu bên dưới.
4. Xác định loại dự án (**Web**, **Mobile**, **Backend/Bot**, hoặc **Fullstack**) để nạp đúng nhánh skill chuyên biệt trong [team-roles-and-skills.md](./team-roles-and-skills.md).
5. Chia task thành từng ticket nhỏ, gán vai trò thực thi + vai trò review độc lập.

---

## 2. MẪU `AGENTS.md` CHUẨN XSKILL CHO MỌI DỰ ÁN

```markdown
# AGENTS.md — QUY CHUẨN KỸ THUẬT & TEAM XSKILL

## 1. Kiến trúc & Lệnh chuẩn của dự án
- Stack: <Điền stack thực tế: Node/TS, Next.js, Expo/RN, Python...>
- Install: `<lệnh cài>`
- Dev: `<lệnh dev>`
- Typecheck / Lint: `<lệnh kiểm tra>`
- Test / E2E: `<lệnh test>`
- Build / Deploy: `<lệnh build/deploy>`

## 2. Phân vai & Quy chuẩn Team (`xskill`)
- **PM / PO**: Chốt rõ input/output, edge case và tiêu chí nghiệm thu trước khi code.
- **Architect**: Chốt schema DB, API contract, bảo mật (`security-threat-model`) trước khi chia dev làm song song.
- **UI/UX**: Tuân thủ Design System, đủ 4 trạng thái (Loading / Empty / Error / Data thật), chống UI đại trà.
- **Dev**: Code thật 100%, nối DB/API thật, tự chạy `self-healing-loop-xskill` sửa lỗi đến khi pass.
- **Reviewer & QA**: Review độc lập, chạy test & E2E thật (`playwright` / simulator / benchmark).

## 3. Luật Cấm Tuyệt Đối (Zero-BS Policy)
1. **Cấm báo cáo láo**: Mọi kết luận "Đã xong" phải có bằng chứng vật lý (`stat`, `git diff`, build `dist/`, PID mới, test Exit Code = 0).
2. **Cấm làm demo giả / stub / TODO**: Không hardcode dữ liệu giả thay logic thật, không để hàm rỗng, không xóa test để ép xanh.
3. **Kỷ luật Git**: Làm trên nhánh `feat/` hoặc `fix/`, commit theo Conventional Commits, quét lộ secret trước khi push, không `push --force` bừa bãi.
4. **Build & Deploy**: Chỉ đóng gói phát hành khi test pass hoặc khi có lệnh của CTO (`build-deploy-xskill`).

## 4. Kho Cạm bẫy Đã Gặp (Pitfalls)
- Ghi lại mọi lỗi môi trường, lỗi build, lỗi logic nghiêm trọng vào đây hoặc `output/pitfalls.json` để tránh tái phạm.
```
