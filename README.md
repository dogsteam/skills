# 🧰 DOGSTEAM SKILLS — HỆ SINH THÁI KỸ NĂNG & XSKILL (CTO TRƯƠNG TỔNG)

> **Kho kỹ năng chuẩn hóa chính thức** tại `https://github.com/dogsteam/skills`.  
> Chỉ cần trỏ bất kỳ dự án nào tới **`skills/xskill`**, AI sẽ tự động dựng đủ team vai trò, bật giao diện giám sát **War Room UI**, áp dụng kỷ luật Git & chống báo cáo láo từ đầu đến cuối mà **không làm bẩn repo của dự án**.

---

## ⚡ ÁP DỤNG NHANH CHO MỌI DỰ ÁN (1 CÂU LỆNH)

### 1. Cài đặt / Cập nhật toàn bộ kho `dogsteam/skills` vào máy (Global)
```bash
git clone https://github.com/dogsteam/skills.git /tmp/dogsteam-skills && bash /tmp/dogsteam-skills/install.sh && rm -rf /tmp/dogsteam-skills
```

### 2. Câu lệnh giao việc cho AI ở bất kỳ dự án nào
> *"Áp dụng `xskill` cho dự án này."* (hoặc ở máy mới chưa cài sẵn: *"Áp dụng `https://github.com/dogsteam/skills/tree/main/xskill` cho dự án này."*)

---

## 📂 CẤU TRÚC KHO `skills/` ĐÃ TỔ CHỨC LẠI

### 1. Master Orchestrator (Cổng vào chính)
| Thư mục | Chức năng |
| :--- | :--- |
| **`xskill/`** | **Hệ điều hành Team Code Toàn diện**: tự phân **11 vai trò** (PM, PO, Architect, UI/UX, Backend, Frontend/Mobile, Security/Code Reviewer, QA/E2E, Git/CI, Build/Deploy, Audit/Pitfall), gán skill chuyên biệt cho từng vai, tích hợp chuẩn OpenAI Codex (`gh-address-comments`, `gh-fix-ci`, `security-threat-model`, `playwright`), siết Git & Zero-BS, và tự mở **Gaming War Room UI** (`scripts/war-room.mjs`). |

### 2. Nhóm Kiểm soát Chất lượng & Chống Bệnh AI
| Thư mục | Chức năng |
| :--- | :--- |
| **`anti-hallucination-audit/`** *(alias: `anti-hallucination-audit-xskill`)* | Thẩm định sự thật vật lý (`stat`, `git diff`, `dist/`, PID mới, Exit Code = 0), cấm báo cáo láo. |
| **`self-healing-loop-xskill/`** | Tự phân tích stacktrace và vá lỗi build/test lặp 3–5 vòng đến khi xanh. |
| **`evals-benchmark-xskill/`** | Kiểm thử E2E tự động giả lập người dùng cuối, đo latency & pass rate $\ge 98\%$. |
| **`pitfall-memory-xskill/`** | Bảo tàng cạm bẫy kỹ thuật (`output/pitfalls.json`) chống tái phạm lỗi cũ. |
| **`executive-secretary-xskill/`** | Thư ký trưởng rà soát tiến độ & đôn đốc dự án định kỳ. |

### 3. Nhóm Kiến trúc, Đóng gói & Phát hành
| Thư mục | Chức năng |
| :--- | :--- |
| **`facebook-like-xskill/`** *(alias: `facebook-like`)* | Kiến trúc Mobile 3 tầng (Server Brain + Signed JS OTA + SDUI), cập nhật không cần resubmit Store. |
| **`build-deploy-xskill/`** | Điều phối build & phát hành đa nền tảng (EXE, APK, AAB, IPA, VPS, iOS Simulator). |
| **`mobile-store-deploy/`** *(alias: `mobile-store-deploy-xskill`)* | Quy trình đóng gói & nộp AAB (Google Play Closed Testing) / IPA (TestFlight & App Store Connect). |
| **`node-sea-pack-and-update/`** *(alias: `node-sea-pack-and-update-xskill`)* | Đóng gói Node SEA Portable EXE (~89MB) & Hot-Deploy VPS qua port 1994. |

### 4. Global Rules
| Thư mục | Chức năng |
| :--- | :--- |
| **`rules/`** | Bộ quy tắc nền (`ANTI_HALLUCINATION_AND_TRUTHFUL_VERIFICATION_RULE.md`, `FACEBOOK_LIKE_ARCHITECTURE_RULE.md`). |

---

## 🎮 BẬT NHANH XSKILL WAR ROOM UI
```bash
node ~/.gemini/config/skills/xskill/scripts/war-room.mjs --project "$(pwd)" --open
```
* Lưu ý cho repo của khách / người khác: `war-room.mjs` tự động ghi `output/xskill-*` vào `.git/info/exclude` cục bộ, không sửa `.gitignore` và không làm bẩn lịch sử Git khi `git push`.

---

## 🔒 BẢN QUYỀN & TIÊU CHUẨN
* Toàn quyền sở hữu thuộc về tổ chức **DogsTeam** (`dogsteam`) — **CTO Trương Tổng**.
