# Phân vai và chọn skill

Chọn người hoặc agent theo đầu việc. Chỉ nạp skill cần cho phần việc và xem công cụ nào thực sự có sẵn.

| Vai trò | Đầu ra | Skill theo nhu cầu |
| --- | --- | --- |
| KTS trưởng | Phương án kỹ thuật, ticket, bàn giao, hàng đợi và tổng hợp | [Điều phối BMAD](../../bmad-architect-dispatch/SKILL.md); `bmad-agent-architect`, `bmad-architecture` khi thiết kế; `context7-docs-xskill`, `postgres-readonly-xskill` khi đối chiếu thư viện & schema thật |
| PM / Analyst | Vấn đề cần giải quyết và tiêu chí nghiệp vụ | `bmad-agent-pm`, `bmad-agent-analyst` hoặc `bmad-prd` |
| PO / Scrum Lead | Backlog, thứ tự và điều kiện nghiệm thu | `bmad-agent-po`; `bmad-party-mode` khi cần phản biện |
| UI/UX | Luồng, trạng thái giao diện và thiết kế | `bmad-agent-ux-designer`, `bmad-ux`, hoặc skill thiết kế phù hợp với hệ thống UI đang có |
| Backend | Logic nghiệp vụ, API, dữ liệu, migration | `bmad-agent-dev` hoặc `bmad-build`; `self-healing-loop-xskill` khi sửa lỗi; `context7-docs-xskill`, `postgres-readonly-xskill` |
| Frontend / Mobile | Giao diện nối API và luồng hoạt động | `bmad-agent-dev`; `context7-docs-xskill`; skill UI khi cần; `facebook-like-xskill` chỉ khi dự án áp dụng OTA/SDUI |
| Reviewer / Security | Rà soát diff và rủi ro độc lập | `bmad-code-review` hoặc `bmad-review`; skill bảo mật khi phạm vi cần |
| QA Vitest | Unit test và báo cáo theo SHA | [Hai QA](../../bmad-architect-dispatch/references/dual-qa.md) và [môi trường QA](qa-testing-guide.md); `context7-docs-xskill`, `postgres-readonly-xskill` khi kiểm dữ liệu DB test |
| QA Playwright | E2E UI/API và báo cáo theo SHA/mã build | Cùng quy trình hai QA; `bmad-qa-generate-e2e-tests` khi cần thêm bài test |
| Git / CI | Nhánh, commit, PR, bằng chứng CI | [Git/CI](git-professional-workflow.md); công cụ PR/CI phù hợp |
| Build / Release | Artifact, upload hoặc triển khai đã được giao | [Điều phối phát hành](../../build-deploy-xskill/SKILL.md) |
| Thư ký nghiệm thu / Pitfall Keeper | Bằng chứng bàn giao và bài học | `anti-hallucination-audit`, `pitfall-memory-xskill`; `executive-secretary-xskill` cho báo cáo nhiều dự án |

Benchmark là đầu việc đo lường riêng. Nếu được giao, dùng `evals-benchmark-xskill`.
