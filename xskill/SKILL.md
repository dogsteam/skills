---
name: xskill
description: Điều phối đội kỹ thuật từ yêu cầu đến nghiệm thu với BMAD và War Room. Dùng khi người dùng yêu cầu áp dụng xSkill, giao việc cho đội, hoặc họp team để tìm nguyên nhân và phân công xử lý.
---

# xSkill

## Luồng chính

1. **Chuẩn hóa bộ skill & Bật nền War Room (Bắt buộc với mọi dự án).** Ngay khi áp dụng `xskill`, chạy lệnh khởi tạo chuẩn bên dưới để mọi dự án đều dùng chung đúng một cấu trúc skill trong `~/.gemini/config/skills/`, tự ẩn dữ liệu local qua `.git/info/exclude`, **chạy nền (daemon) War Room ở cổng `4399` và tự bật trình duyệt Web lên theo dõi**:
   ```bash
   node ~/.gemini/config/skills/xskill/scripts/xskill-apply.mjs --project "<PROJECT_DIR>" --mission "<MỤC_TIÊU>"
   ```
   Sau đó KTS trưởng đọc hướng dẫn của repo, trạng thái Git, `output/xskill-war-room/cto-inbox.md` (chỉ đạo từ CTO trên War Room nếu có), các lệnh chuẩn, [Wiki dự án](../project-wiki-xskill/SKILL.md) (nếu có) và [cạm bẫy đã ghi](../pitfall-memory-xskill/SKILL.md). Dùng [mẫu bootstrap](references/project-bootstrap-template.md) nếu cần ghi lại thông tin dự án. Với repo của khách, chỉ ghi hoặc commit tài liệu nội bộ khi được phép.
2. **Phân tích và phân công.** Dùng [điều phối BMAD](../bmad-architect-dispatch/SKILL.md) cho việc chia ticket, giao thật, xếp hàng, chờ lệnh và tổng hợp. Chọn vai và skill theo [bảng phân vai](references/team-roles-and-skills.md). Thiếu người thực thi thì xếp hàng; KTS giữ vai điều phối. Khi người dùng yêu cầu họp team hoặc vấn đề cần phản biện, dùng `bmad-party-mode` nếu có để phân tích trước khi giao.
3. **Thực hiện.** Worker đọc [quy tắc triển khai](references/ai-guardrails-no-bs.md) và [quy trình Git/CI](references/git-professional-workflow.md) theo phần việc. Mỗi lượt sửa song song có phạm vi tệp hoặc worktree riêng. Nếu cần chẩn đoán lỗi, dùng `self-healing-loop-xskill`; cần tối ưu lặp một chỉ số định lượng, dùng [vòng tối ưu chỉ số](../overnight-experiment-xskill/SKILL.md); xây mới hoặc thiết kế lại UI quan trọng, dùng [chuẩn UI Fidelity](../ui-fidelity-craft-xskill/SKILL.md).
4. **Kiểm chứng.** Reviewer rà soát độc lập; với thay đổi nhạy cảm về quyền, đầu vào, bí mật hoặc khi cài skill lạ, dùng [kiểm định bảo mật](../security-and-skill-audit-xskill/SKILL.md). Với Web/Fullstack, giao riêng QA Vitest và QA Playwright theo [vòng kiểm thử hai QA](../bmad-architect-dispatch/references/dual-qa.md), dùng [hướng dẫn môi trường QA](references/qa-testing-guide.md) khi cần cài hoặc chạy runner. Cả hai kiểm lại sau mỗi bản sửa. Chỉ dùng `evals-benchmark-xskill` khi có mục tiêu đo hiệu năng hoặc đánh giá kịch bản.
5. **Bàn giao và nghiệm thu.** KTS dùng [quy trình đối soát bằng chứng](../anti-hallucination-audit/SKILL.md) để tổng hợp (kèm dòng nêu rõ điểm chưa kiểm tra). Ghi cạm bẫy mới khi có bài học tái sử dụng và cập nhật [Wiki dự án](../project-wiki-xskill/SKILL.md) sau các quyết định kiến trúc lớn. Người được giao quyền mới quyết định nghiệm thu. Khi người dùng yêu cầu đóng gói phát hành hoặc triển khai, chuyển cho [skill phát hành](../build-deploy-xskill/SKILL.md).

## War Room

Mọi dự án áp dụng `xskill` đều chạy nền chung một cổng War Room (`http://127.0.0.1:4399`, ngầm định nguồn **Antigravity**) và tự mở Web khi kích hoạt qua `xskill-apply.mjs`. Dùng [hướng dẫn War Room](references/war-room.md) để ghi nhật ký bàn giao, kiểm chứng và theo dõi hàng đợi. Ghép sự kiện với đúng repo, ticket, bản sửa và phiên nguồn (`--platform antigravity --session <ID>`). Ghi bàn giao, kết quả kiểm tra và phê duyệt theo việc đã thực sự xảy ra.
