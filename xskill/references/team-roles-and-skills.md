# Phân vai và chọn skill

Chọn người hoặc agent theo đầu việc. Chỉ nạp skill cần cho phần việc và xem công cụ nào thực sự có sẵn.

| Vai trò | Đầu ra | Skill theo nhu cầu |
| --- | --- | --- |
| KTS trưởng | Phương án kỹ thuật, ticket, bàn giao, hàng đợi và tổng hợp | [Điều phối BMAD](../../bmad-architect-dispatch/SKILL.md); `bmad-agent-architect`, `bmad-architecture` khi thiết kế; `project-wiki-xskill` giữ bối cảnh dự án; `context7-docs-xskill`, `postgres-readonly-xskill` khi đối chiếu thư viện & schema thật |
| PM / Analyst | Vấn đề cần giải quyết và tiêu chí nghiệp vụ | `bmad-agent-pm`, `bmad-agent-analyst` hoặc `bmad-prd` |
| PO / Scrum Lead | Backlog, thứ tự và điều kiện nghiệm thu | `bmad-agent-po`; `bmad-party-mode` khi cần phản biện |
| UI/UX | Luồng, trạng thái giao diện và thiết kế | `ui-fidelity-craft-xskill`; `bmad-agent-ux-designer`, `bmad-ux`, hoặc skill thiết kế phù hợp với hệ thống UI đang có |
| Backend | Logic nghiệp vụ, API, dữ liệu, migration | `bmad-agent-dev` hoặc `bmad-build`; `self-healing-loop-xskill` khi sửa lỗi; `overnight-experiment-xskill` khi tối ưu lặp 1 chỉ số; `context7-docs-xskill`, `postgres-readonly-xskill` |
| Frontend / Mobile | Giao diện nối API và luồng hoạt động | `bmad-agent-dev`; `ui-fidelity-craft-xskill` khi xây mới/đại tu UI; `context7-docs-xskill`; `facebook-like-xskill` chỉ khi dự án áp dụng OTA/SDUI |
| Reviewer / Security | Rà soát diff, phản biện và rủi ro bảo mật độc lập | `bmad-code-review` hoặc `bmad-review`; `security-and-skill-audit-xskill` cho Threat Model, diff bảo mật & soi skill lạ |
| QA Vitest | Unit test và báo cáo theo SHA | [Hai QA](../../bmad-architect-dispatch/references/dual-qa.md) và [môi trường QA](qa-testing-guide.md); `context7-docs-xskill`, `postgres-readonly-xskill` khi kiểm dữ liệu DB test |
| QA Playwright | E2E UI/API và báo cáo theo SHA/mã build | Cùng quy trình hai QA; `ui-fidelity-craft-xskill` khi đối chiếu ảnh chụp desktop/mobile; `bmad-qa-generate-e2e-tests` khi cần thêm bài test |
| Git / CI | Nhánh, commit, PR, bằng chứng CI | [Git/CI](git-professional-workflow.md); công cụ PR/CI phù hợp |
| Build / Release | Artifact, upload hoặc triển khai đã được giao | [Điều phối phát hành](../../build-deploy-xskill/SKILL.md) |
| Thư ký nghiệm thu / Pitfall Keeper | Bằng chứng bàn giao, wiki và bài học | `anti-hallucination-audit`, `pitfall-memory-xskill`, `project-wiki-xskill`; `executive-secretary-xskill` cho báo cáo nhiều dự án |

Benchmark đo lường riêng dùng `evals-benchmark-xskill`; tối ưu lặp tự động một chỉ số có trọng tài read-only dùng `overnight-experiment-xskill`.
