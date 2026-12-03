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

### Nối hoạt động thật của Codex

Trong War Room, chọn **Codex** hoặc **Antigravity**, rồi chọn dự án và phiên cần xem. Danh sách lấy từ dữ liệu local của hai ứng dụng. War Room gọi agent chính là **Kiến trúc sư trưởng** và hiện bản đồ đội khi nguồn ghi nhận các phiên con. Với Antigravity, nếu nguồn chỉ có tiêu đề phiên và trạng thái, giao diện hiện các thông tin đó. Danh sách thay đổi Git bao gồm thay đổi từ mọi nguồn trong thư mục.

Khi ghi bàn giao, tiến trình hoặc kiểm chứng bằng `xskill-emit.mjs` và `xskill-run.mjs`, truyền cùng cặp `--platform codex|antigravity --session <ID-phiên-gốc>` bên cạnh repo, ticket và mã lượt chạy. War Room dùng cặp này để ghép nhật ký với phiên đã chọn. Khi chưa có ID thật, vẫn ghi nhật ký như trước và để trống cặp này.

Khi dùng Codex, mở War Room với `--codex-session <đường-dẫn-JSONL-của-đúng-chat-hiện-tại>`. Nguồn phải thuộc chính cuộc hội thoại đang làm; không tự đọc log chat khác. Server lưu lựa chọn **local** và tự bật lại bộ theo dõi khi khởi động lần sau. Bộ theo dõi chỉ đọc loại sự kiện, thời gian và vòng đời công cụ; không sao chép prompt, nội dung reasoning, tham số hoặc kết quả công cụ. Tín hiệu này không tự chứng minh role/team độc lập hoặc kết quả kiểm thử đạt.

Giao diện phân biệt **War Room kết nối** với **Codex đang xử lý / chạy công cụ / chờ / kết thúc / mất tín hiệu**. Quá 6,5 giây không nhận heartbeat thì báo mất nguồn và dừng chuyển động; không coi heartbeat là tiến độ hoàn thành. Server giám sát và khởi động lại bộ theo dõi nếu nó thoát. Trạng thái agent hoạt động phải theo lifecycle thật; không dùng vòng mô phỏng hoặc spam sự kiện `working` để làm UI có vẻ chạy.

Khi tiếp nhận công việc mới, ghi `--phase intake` vào đúng repo/ticket để chuyển ngữ cảnh theo dõi. Trong cùng công việc, vẫn ghi phân công và nội dung bàn giao thật. Nhật ký chỉ lưu sự kiện công việc; heartbeat dùng luồng riêng để không làm nhật ký phình to.

### Đầu mối nhận việc và luồng bắt buộc trên War Room

Mọi yêu cầu mới đi qua **Kiến trúc sư trưởng (`architect`)**: nhận yêu cầu → phân tích → phân công đúng vai → thực hiện → rà soát/kiểm thử → kiến trúc sư tổng hợp → chủ dự án nghiệm thu. PM/PO chỉ tham gia khi cần làm rõ nghiệp vụ/phạm vi; UX/Frontend cho giao diện, Backend cho API/dữ liệu/hiệu năng, Git/CI cho pipeline, Deploy cho phát hành đã được yêu cầu. Kiểm thử lỗi phải bàn giao ngược về người sửa.

Ghi `--phase intake|analysis|assignment|execution|verification|summary` đúng công việc đang diễn ra. `intake`, `analysis`, `summary` thuộc kiến trúc sư; `assignment` có sự kiện bàn giao từ kiến trúc sư kèm phạm vi, kết quả cần giao, tiêu chí kiểm tra. `execution` và `verification` được bộ chạy lệnh cập nhật theo vai trò. Mỗi bước chỉ ghi `done` sau khi có kết quả thật. Nghiệm thu cuối chỉ hiện hoàn tất khi có bản ghi phê duyệt của người đã được phân công; không tự đại diện CTO duyệt. Nếu một agent đóng nhiều vai thì phải hiển thị kiêm nhiệm, không gọi là kiểm tra độc lập. Không tạo lại lịch sử tiếp nhận/phân công giả cho những phiên cũ chưa ghi nhận.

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

   Giao diện mặc định tự theo dõi phiên đang chạy. Khi chuyển từ sửa công cụ sang việc CRM, ghi sự kiện vào đúng repo/ticket; không để người dùng ở phiên công cụ cũ. Khi người dùng chọn lịch sử, hiển thị rõ chế độ đó cùng nút quay về công việc hiện tại.

   **Khi chạy lệnh thật:** dùng `scripts/xskill-run.mjs` thay vì chỉ khai `working` một lần. Bộ chạy ghi lúc bắt đầu, tín hiệu tiến trình mỗi 3 giây, mã thoát, thời lượng và log local. Dùng `--from` khi có bước bàn giao thật. UI dừng chuyển động nếu quá 15 giây không nhận tín hiệu mới; không bật mô phỏng để thay công việc thật.

   ```bash
   node <XSKILL_DIR>/scripts/xskill-run.mjs --project "<THƯ_MỤC_NHẬT_KÝ_LOCAL>" --cwd "<REPO>" --repo "<repo>" --ticket "<ticket>" --run "<phiên>" --sha "<SHA40>" --from be-dev --role qa --task "Kiểm tra cú pháp CRM" -- node scripts/check-syntax.cjs
   ```

   `--progress-json` chỉ dành cho lệnh có đầu ra JSONL kỹ thuật đã kiểm soát gồm `feature`, `request`, `of`, `elapsedMs`, `status`. Không chuyển log chứa bí mật vào sự kiện. `--gate test` chỉ ghi đạt/không đạt cho đúng lệnh đã chạy, không đại diện toàn bộ CI. Công cụ này chưa tự bắt mọi lệnh của Codex/Antigravity: agent phải dùng bộ chạy khi thực thi.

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
| [qa-testing-guide.md](./references/qa-testing-guide.md) | Hướng dẫn cài đặt & kiểm thử kép cho QA Agent (Vitest + Playwright) | Khi QA thiết lập test, chạy kiểm thử hoặc cấu hình CI Runner |
| [project-bootstrap-template.md](./references/project-bootstrap-template.md) | Mẫu `AGENTS.md` và checklist áp dụng `xskill` cho dự án mới/cũ | Khi lần đầu áp dụng `xskill` vào một repo |
