# DogsTeam Skills

Bắt đầu bằng [xSkill](xskill/SKILL.md) để điều phối một đầu việc. Khi dùng BMAD, [KTS trưởng](bmad-architect-dispatch/SKILL.md) tiếp nhận, phân tích, giao ticket hoặc xếp hàng, rồi tổng hợp kết quả. Worker làm phần việc được giao. Nếu thiếu người thực thi, ticket vẫn ở hàng đợi.

## Chọn skill theo việc

| Cần làm | Nguồn hướng dẫn |
| --- | --- |
| Xem agent và bàn giao | [War Room](xskill/references/war-room.md) |
| Nghiệm thu Web/Fullstack | [Hai QA Vitest và Playwright](bmad-architect-dispatch/references/dual-qa.md) |
| Chuẩn bị công cụ và runner QA | [Môi trường QA](xskill/references/qa-testing-guide.md) |
| Đối soát bằng chứng, chẩn đoán lỗi, ghi bài học | [Audit](anti-hallucination-audit/SKILL.md), [tự sửa](self-healing-loop-xskill/SKILL.md), [cạm bẫy](pitfall-memory-xskill/SKILL.md) |
| Giữ bối cảnh & tri thức sống của dự án | [Project Wiki](project-wiki-xskill/SKILL.md) |
| Tối ưu lặp 1 chỉ số xuyên đêm (trọng tài read-only) | [Overnight Experiment](overnight-experiment-xskill/SKILL.md) |
| Kiểm định skill lạ & bảo mật theo Threat Model | [Security & Skill Audit](security-and-skill-audit-xskill/SKILL.md) |
| Xây mới / đại tu UI khớp concept trên trình duyệt thật | [UI Fidelity Craft](ui-fidelity-craft-xskill/SKILL.md) |
| Tra cứu docs mới & soi DB PostgreSQL | [Context7 Docs](context7-docs-xskill/SKILL.md), [Postgres Read-Only](postgres-readonly-xskill/SKILL.md) |
| Đo hiệu năng, báo cáo nhiều dự án | [Benchmark](evals-benchmark-xskill/SKILL.md), [thư ký](executive-secretary-xskill/SKILL.md) |
| Kiến trúc mobile dùng OTA/SDUI | [Kiến trúc mobile](facebook-like-xskill/SKILL.md) |
| Chọn kênh build và phát hành | [Điều phối phát hành](build-deploy-xskill/SKILL.md) chuyển đến [Mobile](mobile-store-deploy/SKILL.md) hoặc [Node SEA/VPS](node-sea-pack-and-update/SKILL.md) theo đích. |

Các thư mục có hậu tố alias dẫn đến skill gốc: `anti-hallucination-audit-xskill`, `facebook-like`, `mobile-store-deploy-xskill`, `node-sea-pack-and-update-xskill`.

## Cài và dùng

Sau khi chọn phiên bản trong repo [dogsteam/skills](https://github.com/dogsteam/skills), chạy [install.sh](install.sh) từ bản checkout để đồng bộ các skill và rules vào Gemini. Script thay các thư mục skill tương ứng với repo. Với Codex, dùng cơ chế cài skill local của host và giữ cấu trúc các skill anh em để liên kết tương đối hoạt động.

Trong chat dự án, chỉ cần gọi **“Áp dụng xskill cho dự án này”** (hoặc nêu ticket cần giao). Bước đầu tiên của `xskill` sẽ tự động chạy `xskill/scripts/xskill-apply.mjs` để:
- Đảm bảo mọi dự án đều dùng chung đúng cấu trúc trọn bộ skill trong `~/.gemini/config/skills/` (tự đồng bộ qua `install.sh` nếu thiếu).
- Giữ sạch Git dự án qua `.git/info/exclude`.
- Chạy nền (daemon) [War Room](xskill/references/war-room.md) ở cổng chung `http://127.0.0.1:4399` (ngầm định **Antigravity**) và tự bật trình duyệt Web lên để theo dõi luồng công việc, tín hiệu thực tế và hàng đợi theo dự án.
