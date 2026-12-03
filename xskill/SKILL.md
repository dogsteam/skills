---
name: xskill
description: >-
  Hệ điều hành Tổng lực Xây dựng Team Code & Triển khai Toàn diện (Trương Tổng Spec):
  Khi người dùng yêu cầu "áp dụng xskill" hoặc "họp team để giải quyết vấn đề ... triệt để",
  Kiến trúc sư trưởng trực tiếp nhận lệnh, tự động khởi tạo team đầy đủ vai trò
  (PM/PO, Architect, UI/UX Designer, Dev Backend/Frontend/Mobile, Security/Code Reviewer, QA/E2E, Git/CI, Build/Deploy),
  chủ trì họp phản biện tìm nguyên nhân gốc (bmad-party-mode) khi gặp vấn đề khó,
  nạp đúng bộ skill chuyên biệt cho từng vai trò (BMad, UI/UX Pro Max, Taste, Impeccable, OpenAI Codex skills/plugins patterns),
  siết kỷ luật Git chuyên nghiệp, chặn triệt để báo cáo láo / làm demo giả / cắt xén tính năng,
  và chuẩn hóa quy trình build & deploy đầu cuối.
---

# 🚀 XSKILL — HỆ ĐIỀU HÀNH TEAM CODE TOÀN DIỆN (FULL-STACK AI ENGINEERING OS)

> **Tuyên ngôn vận hành:**  
> Khi nhận lệnh **"Áp dụng xskill"** (hoặc *"dùng xskill cho dự án này"*), Agent lập tức chuyển sang chế độ **Tổng chỉ huy Kỹ thuật (Tech Lead / Orchestrator)**: dựng đủ vai trò, cấp đúng skill cho từng vai, làm thật 100% từ thiết kế → code → git → test → build/deploy, **tuyệt đối cấm báo cáo láo và cấm làm demo giả tạo**.

---

## ⚡ QUY TRÌNH KHỞI CHẠY KHI NHẬN LỆNH "ÁP DỤNG XSKILL"

Khi CTO chỉ cần nhắn ngắn gọn **"Áp dụng xskill"** (kèm yêu cầu hoặc không), Agent tự hiểu phải làm đủ toàn bộ quy trình dưới đây mà không cần nhắc lại:

### Bước 0: Tự đồng bộ kho `dogsteam/skills` (nếu máy chưa cài hoặc thiếu skill phụ)
Nếu `~/.gemini/config/skills/xskill` chưa có trên máy đang chạy, tự động đồng bộ 1 lệnh từ kho chính thức:
```bash
git clone https://github.com/dogsteam/skills.git /tmp/dogsteam-skills && bash /tmp/dogsteam-skills/install.sh && rm -rf /tmp/dogsteam-skills
```

---

## 🏛️ CHẾ ĐỘ HỌP TEAM GIẢI QUYẾT TRIỆT ĐỂ (CHỦ TRÌ: KIẾN TRÚC SƯ TRƯỞNG)

Khi CTO chỉ cần nhắn: **"Họp team để giải quyết vấn đề [ABC] này triệt để"** (hoặc tương đương), **Kiến trúc sư trưởng (`architect`) là người trực tiếp nhận lệnh và chủ trì**, tự động chạy quy trình 3 bước khép kín:

1. **Bật War Room & Triệu tập họp (`bmad-party-mode`):**
   - Khởi động War Room UI (Bước 1 bên dưới) và cập nhật `architect` sang `working` với nội dung: `"Chủ trì họp team mổ xẻ: [ABC]"`.
   - Mời đúng các vai trò liên quan vào bàn họp (`PM/PO`, `Backend/Frontend Dev`, `Security Reviewer`, `QA/E2E`, `Audit/Pitfall`).
2. **Phản biện tìm Nguyên nhân gốc (Root Cause) & Chốt phương án:**
   - Các vai trò phản biện thẳng thắn theo đúng chuyên môn (Architect soi luồng/kiến trúc, Dev soi code & log thật, QA soi edge-case, Security soi lỗ hổng) — cấm nịnh nhau hay kết luận qua loa.
   - Nếu là lỗi kỹ thuật thuần túy: **Kiến trúc sư trưởng tự chốt phương án triệt để nhất** và báo ngắn gọn cho CTO. Nếu liên quan định hướng sản phẩm/nghiệp vụ: tóm tắt tối đa 2–3 phương án để CTO chốt ngay tại bàn họp.
3. **Chuyển thẳng sang thi công & nghiệm thu (`Bước 2 -> Bước 5`):**
   - Chia ticket & bắn tia `handoff` từ `architect` sang các `dev`, `reviewer`, `qa` trên War Room UI.
   - Thi công sửa tận gốc (`self-healing-loop-xskill`) → Review & E2E độc lập → Đối soát bằng chứng vật lý (`anti-hallucination-audit`) → Khóa bài học vào `pitfall-memory-xskill` để không bao giờ tái phạm.

---

### Bước 1: Khởi tạo Ngữ cảnh, Bảo tàng Cạm bẫy & Bật Giao diện Giám sát War Room
1. Kiểm tra thư mục dự án, đọc `AGENTS.md` / `package.json` / `git status` và `output/pitfalls.json` (nếu có).
2. **Bảo vệ repo của khách / người khác (Zero-Footprint):** Nếu là dự án nhận sửa hộ cho người khác, **không tự ý commit `AGENTS.md`, `output/` hay bất kỳ file skill nào lên Git của họ**. Dùng [project-bootstrap-template.md](./references/project-bootstrap-template.md) chỉ để đọc nội bộ hoặc ghi vào `.git/info/exclude` (file ignore cục bộ, không đụng `.gitignore`).
3. Nạp tri thức từ `pitfall-memory-xskill` để cảnh báo sớm các lỗi từng gặp của dự án.
4. **Tự động bật giao diện Gaming War Room trực quan** (`IsDaemon: true`) để CTO theo dõi luồng phối hợp, bàn giao và radar thiếu sót vai trò theo thời gian thực:
   ```bash
   node ~/.gemini/config/skills/xskill/scripts/war-room.mjs --project "<PROJECT_DIR>" --mission "<MỤC_TIÊU_DỰ_ÁN>" --open
   ```
   Ghi sự kiện theo repo, ticket và phiên chạy. Lệnh ghi nhật ký vẫn hoạt động khi giao diện đang tắt. Khi có SHA mới, dùng một phiên mới để bằng chứng cũ không đi theo bản mới.

   ```bash
   # Ghi phân công và kỹ năng đã nạp thật
   node ~/.gemini/config/skills/xskill/scripts/xskill-emit.mjs --project "<PROJECT_DIR>" --repo "<repo>" --ticket "<ticket>" --sha "<SHA40>" --role git-ci --actor "<id>" --actor-kind agent --responsibility owner --required-roles git-ci,reviewer,qa --status working --task "<việc đang làm>" --loaded-skills "<skill đã nạp>"
   # Ghi bàn giao trong cùng một phiên
   node ~/.gemini/config/skills/xskill/scripts/xskill-emit.mjs --project "<PROJECT_DIR>" --repo "<repo>" --ticket "<ticket>" --sha "<SHA40>" --from git-ci --to qa --handoff "<bàn giao>"
   # Ghi kết quả đã quan sát ở nguồn chỉ định
   node ~/.gemini/config/skills/xskill/scripts/xskill-emit.mjs --project "<PROJECT_DIR>" --repo "<repo>" --ticket "<ticket>" --sha "<SHA40>" --gate test --gateStatus pass --source "GitHub Actions" --evidence "<URL lượt chạy>" --note "<kết quả>"
   ```

   - Dùng `--run` nếu muốn đặt tên cho các lần chạy riêng cùng SHA. Nếu không đặt tên, SHA là mã phiên. Khi chưa có SHA, cập nhật vào phiên `work`.
   - `--responsibility owner|reviewer|approver` gắn trách nhiệm với `--actor` và `--actor-kind human|agent|ci`. Chỉ ghi `--approval approved|changes-requested` khi có quyết định thật của người đã được phân công duyệt, SHA đúng và nguồn bằng chứng. Định danh CLI là bản ghi khai báo. War Room không cấp quyền duyệt trên GitHub.
   - Trạng thái cũ vẫn xem trong **Lịch sử trước cập nhật**. Nhật ký mới nằm trong `output/xskill-war-room/events/`. Mô phỏng không ghi vào nhật ký này.
   - Khi cài trên VPS, giữ War Room trên loopback. Mở bằng trình duyệt trong phiên RDP đã đăng nhập. Giữ thư mục code phát hành và thư mục chứa nhật ký riêng để cập nhật có thể quay lui.

### Bước 2: Triệu tập Team Full Vai Trò & Gán Skill Riêng Từng Vai
Đọc chi tiết bảng phân vai và bộ skill đính kèm tại:
👉 **[team-roles-and-skills.md](./references/team-roles-and-skills.md)**

Nguyên tắc triển khai team:
- **Dùng `swarm` (hoặc `/teamwork` / `invoke_subagent`)** để tách các vai trò độc lập chạy song song khi tác vụ lớn; mỗi worker code trên code base bắt buộc chạy trong workspace cô lập (`workspace: "share"` hoặc `git worktree`) để không giẫm chân nhau.
- **Mỗi vai trò khi khởi tạo phải được truyền rõ:** phạm vi sở hữu file/module, danh sách skill chuyên môn phải đọc/tuân theo, và điều kiện nghiệm thu (Definition of Done).
- Với tác vụ vừa/nhỏ chưa cần mở nhiều agent, một agent vẫn phải **đóng lần lượt từng mũ vai trò** (PM → Architect → UX → Dev → Reviewer → QA → Git → Build/Deploy) theo đúng checklist của vai trò đó, không được nhảy cóc.

### Bước 3: Áp Kỷ luật Thép Chống Bệnh Kinh Niên của AI
Đọc và cưỡng chế toàn bộ các luật tại:
👉 **[ai-guardrails-no-bs.md](./references/ai-guardrails-no-bs.md)**

Tóm tắt 4 luật bất khả xâm phạm:
1. **Zero Hallucination (`anti-hallucination-audit`)**: Không bằng chứng vật lý (`stat`, `git diff`, build `dist/`, PID mới, exit code 0) = **CHƯA LÀM**.
2. **Zero Fake Demo / Zero Stub / Zero Mock Slop**: Cấm hardcode data giả, cấm để `TODO` / hàm rỗng trả `true` giả, cấm làm trang demo minh họa thay cho tính năng thật nối DB/API.
3. **Self-Healing Loop (`self-healing-loop-xskill`)**: Gặp lỗi build/typecheck/test phải tự phân tích stacktrace và tự vá lặp 3–5 vòng đến khi xanh mới dừng.
4. **Học chuẩn OpenAI Codex (`openai/skills` & `openai/plugins`)**: Làm việc theo Spec + Security Threat Model (`security-threat-model`, `security-best-practices`), dùng Playwright tương tác thật (`playwright`), và giữ code sạch theo progressive disclosure.

### Bước 4: Vận hành Git & CI/CD Chuyên nghiệp
Đọc và tuân thủ chuẩn Git tại:
👉 **[git-professional-workflow.md](./references/git-professional-workflow.md)**

- Tách nhánh rõ ràng (`feat/...`, `fix/...`, `hotfix/...`), tuyệt đối không code bừa trực tiếp lên `main` khi làm tính năng mới.
- Atomic commit theo chuẩn **Conventional Commits** (`feat:`, `fix:`, `refactor:`, `test:`, `chore:`).
- Quét rò rỉ secret (`.env`, `.p8`, `.keystore`, API key) trước mọi lần `git commit` / `git push`.
- Xử lý PR comment & lỗi CI theo pattern `gh-address-comments` và `gh-fix-ci` của OpenAI Codex.

### Bước 5: Nghiệm thu QA, Đóng gói Build & Deploy
- **QA & E2E**: Chạy `bmad-code-review`, `bmad-qa-generate-e2e-tests` và `evals-benchmark-xskill` (đạt tỷ lệ pass thật, không tự nới assertion).
- **Build & Deploy**: Chỉ kích hoạt `build-deploy-xskill`, `mobile-store-deploy`, `node-sea-pack-and-update` (và kiến trúc OTA `facebook-like-xskill` nếu là mobile app) khi hoàn tất kiểm thử hoặc theo lệnh phát hành của CTO.
- **Báo cáo cuối phiên**: Xuất **Bảng Trạng thái Minh bạch 6 mức** từ `anti-hallucination-audit` kèm link file, commit hash, và log test/build thực tế.

---

## 📂 CẤU TRÚC TÀI LIỆU THAM CHIẾU TRONG XSKILL

| File | Mục đích | Khi nào đọc |
| :--- | :--- | :--- |
| [team-roles-and-skills.md](./references/team-roles-and-skills.md) | Bảng phân vai đầy đủ + skill riêng từng vai (Local + OpenAI Codex patterns) | Ngay khi khởi tạo team / giao việc cho từng vai |
| [ai-guardrails-no-bs.md](./references/ai-guardrails-no-bs.md) | Luật trị bệnh AI: cấm báo cáo láo, cấm demo giả, cấm cắt xén, self-healing | Bắt buộc áp dụng suốt quá trình code & nghiệm thu |
| [git-professional-workflow.md](./references/git-professional-workflow.md) | Quy trình Git, branch, worktree, Conventional Commits, PR & CI (`gh`) | Trước khi tạo nhánh, commit, merge hoặc xử lý PR/CI |
| [project-bootstrap-template.md](./references/project-bootstrap-template.md) | Mẫu `AGENTS.md` và checklist áp dụng `xskill` cho dự án mới/cũ | Khi lần đầu áp dụng `xskill` vào một repo |
