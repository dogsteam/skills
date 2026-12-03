# 👥 PHÂN VAI TEAM CODE TOÀN DIỆN & BỘ SKILL CHUYÊN BIỆT

Mỗi vai trò trong team khi được triệu tập (qua `swarm`, `invoke_subagent`, hoặc tuần tự theo giai đoạn) **bắt buộc phải nạp và tuân thủ đúng bộ skill của vai trò đó**.

---

## 1. BẢNG PHÂN VAI & SKILL TƯƠNG ỨNG

| Vai trò (Role) | Trách nhiệm cốt lõi | Skill có sẵn trên máy (Bắt buộc) | Tinh hoa từ OpenAI Codex (`openai/skills` & `openai/plugins`) |
| :--- | :--- | :--- | :--- |
| **1. Product Manager (PM) & Analyst** | Chốt bài toán, đối tượng dùng, phạm vi thật, không mơ hồ | `bmad-agent-pm`, `bmad-agent-analyst`, `bmad-deep-recon`, `bmad-forge-idea`, `bmad-prd`, `bmad-product-brief` | Pattern *Research & Planning* (`notion` plugin): gom yêu cầu có trích dẫn, không bịa giả định |
| **2. Product Owner (PO) & Scrum Lead** | Chẻ PRD thành Epic/Story/Ticket độc lập, rõ Input/Output & DoD | `bmad-agent-po`, `bmad-party-mode` | Spec-driven slicing: mỗi ticket đủ nhỏ để 1 worker chạy sạch context |
| **3. System Architect (KTS Trưởng)** | Phân tích, chốt kiến trúc và hợp đồng, giao ticket, quản lý hàng đợi và tổng hợp kết quả | `bmad-agent-architect`, `bmad-architecture`, [bmad-architect-dispatch](../../bmad-architect-dispatch/SKILL.md), `facebook-like-xskill` (với Mobile OTA/SDUI) | `security-threat-model` (lập mô hình mối đe dọa ngay từ khâu kiến trúc), `openai-docs` |
| **4. UI/UX Designer** | Thiết kế giao diện đẳng cấp, chống giao diện "AI slop" đại trà, chốt Design Tokens | `bmad-agent-ux-designer`, `bmad-ux`, `ui-ux-pro-max`, `design-taste-frontend` (`taste-skill`), `impeccable`, `ui-styling`, `design-system`, `design`, `brand` | Pattern `figma` plugin (Code Connect, tuân thủ design tokens & layout nhất quán, không tự chế style rác) |
| **5. Backend / API / DB Engineer** | Code logic nghiệp vụ thật, DB migration, auth, concurrency, error handling | `bmad-agent-dev`, `bmad-build`, `bmad-build-auto`, `self-healing-loop-xskill`, `pitfall-memory-xskill` | `security-best-practices`, pattern `supabase` / `cloudflare` / `temporal` (idempotency, retry, validation nghiêm) |
| **6. Frontend / Web / Mobile Engineer** | Code UI nối API thật 100%, responsive, state management, native/web build | `bmad-agent-dev`, `bmad-build-auto`, `ui-ux-pro-max`, `ui-styling`, `facebook-like-xskill`, `self-healing-loop-xskill` | Pattern `build-web-apps`, `build-ios-apps`, `build-macos-apps`, `expo` (tối ưu bundle, xử lý đủ loading/error/empty state) |
| **7. Security & Code Reviewer** | Soi diff độc lập 2 trục: Đúng Spec chưa & Chất lượng/Bảo mật code | `bmad-code-review`, `bmad-review`, `anti-hallucination-audit` | `security-best-practices`, `security-ownership-map`, `security-threat-model` (kiểm tra XSS, SQLi, auth bypass, rò secret) |
| **8a. QA Vitest** | Kiểm thử đơn vị, trường hợp biên và hồi quy logic. Cài Vitest nếu repo chưa có | `vitest`, [qa-testing-guide.md](./qa-testing-guide.md) | Báo cáo unit test riêng cho đúng SHA |
| **8b. QA Playwright** | Kiểm thử E2E UI và API. Dùng runner Playwright đã cài theo cấu hình dự án hoặc máy local | `bmad-qa-generate-e2e-tests`, `playwright`, [qa-testing-guide.md](./qa-testing-guide.md) | Báo cáo E2E, trace hoặc bằng chứng API cho cùng bản sửa |
| **9. Git, PR & CI/CD Engineer** | Quản lý branch/worktree, commit sạch, xử lý comment PR và log CI fail | Module [git-professional-workflow.md](./git-professional-workflow.md) | `gh-address-comments` (đọc & fix review threads bằng `gh`), `gh-fix-ci` (đọc log GitHub Actions fail và tự sửa) |
| **10. Build & Release Engineer** | Đóng gói EXE/APK/AAB/IPA, hot-deploy VPS, đẩy TestFlight/Play Console | `build-deploy-xskill`, `mobile-store-deploy`, `node-sea-pack-and-update` | Pattern `vercel-deploy` / `cloudflare-deploy` / `netlify-deploy` / `sentry` (kiểm tra artifact vật lý & giám sát sau release) |
| **11. Thư ký Nghiệm thu & Pitfall Keeper** | Tổng hợp báo cáo minh bạch, kiểm tra tiến độ, ghi lại cạm bẫy tránh tái phạm | `executive-secretary-xskill`, `anti-hallucination-audit`, `pitfall-memory-xskill`, `bmad-retrospective` | Tách biệt người làm và người nghiệm thu (*Independent Verification*) |

---

## 2. QUY TẮC PHỐI HỢP TRONG SWARM (MULTI-AGENT ORCHESTRATION)

Khi dựng team bằng `swarm`:
1. **Đặt tên rõ theo vai trò:** `architect`, `ux-designer`, `be-dev`, `fe-dev`, `qa-e2e`, `reviewer`, `release`.
2. **Cách ly workspace:**
   - Các vai **đọc/review/kiểm tra** (`architect`, `reviewer`, `qa`) dùng `workspace: "inherit"`.
   - Các vai **sửa code song song** (`be-dev`, `fe-dev`, `mobile-dev`) bắt buộc dùng `workspace: "share"` (hoặc tách module/branch riêng) để tránh xung đột file.
3. **Bắt buộc chia rõ Ownership trong Brief:** Mỗi worker phải biết mình sở hữu thư mục nào, **cấm sửa chéo sang file của worker khác** trừ khi đã thống nhất API contract qua `architect`.
4. **Kiểm tra độc lập:** Reviewer và QA độc lập với Dev. Với Web/Fullstack giao hai QA riêng, `qa-vitest` và `qa-playwright`. Cả hai đối chiếu và chạy lại sau mỗi bản sửa theo [vòng kiểm thử hai QA](../../bmad-architect-dispatch/references/dual-qa.md).
5. **Chuyên môn hóa theo loại dự án:**
   - **Web App:** Kích hoạt thêm `design-taste-frontend`, `ui-ux-pro-max`, `impeccable`, `playwright`.
   - **Mobile App (Expo / React Native / iOS / Android):** Kích hoạt thêm `facebook-like-xskill`, `build-deploy-xskill`, `mobile-store-deploy`, pattern `expo` / `build-ios-apps`.
   - **Backend / Desktop / Bot / CLI:** Kích hoạt thêm `node-sea-pack-and-update`, `security-best-practices`, `evals-benchmark-xskill`.
