# 🧰 BỘ KỸ NĂNG & QUY TẮC CỐT LÕI HỆ SINH THÁI TRƯƠNG TỔNG (DOGSTEAM SKILLS)

> **Kho lưu trữ kỹ năng chuẩn hóa (Standardized Skills Hub)** dành riêng cho toàn bộ các dự án trong hệ sinh thái của **CTO Trương Tổng** (`XeChung`, `AnNhanh`, `ShipTuDo`, `VnCheap.com`, `ITDeM`, `Thailab`...).  
> Mọi dự án mới khi khởi tạo bắt buộc phải nạp bộ kỹ năng và quy tắc này để đảm bảo kỷ luật kỹ thuật và tốc độ triển khai vượt trội!

---

## 📂 DANH MỤC SKILLS & RULES

```
skills/
├── README.md                                                 ★ Hướng dẫn tổng thể
│
├── rules/
│   ├── ANTI_HALLUCINATION_AND_TRUTHFUL_VERIFICATION_RULE.md  ★ Quy tắc cấm báo cáo láo & đối soát bằng chứng
│   └── FACEBOOK_LIKE_ARCHITECTURE_RULE.md (facebook-like.md) ★ Quy tắc kiến trúc 3 tầng (Server Brain + Signed JS OTA + SDUI)
│
├── anti-hallucination-audit/ (anti-hallucination-audit-xskill)★ SKILL 1: Thẩm định sự thật & chống báo cáo láo
│   ├── SKILL.md
│   └── scripts/
│       └── verify-ground-truth.mjs                           Script kiểm tra chéo 5 bước tự động
│
├── node-sea-pack-and-update/ (node-sea-pack-and-update-xskill)★ SKILL 2: Đóng gói Node SEA & Hot-Deploy VPS
│   ├── SKILL.md
│   └── scripts/
│       ├── build-windows-exe.mjs                             Đóng gói Windows EXE độc lập (~89MB)
│       ├── deploy-to-vps.mjs                                 Stream chunked 64KB hot-update qua port VPS
│       ├── build-and-publish-apk.mjs                         Build Android APK đẩy lên GitHub Downloads
│       └── build-production-ios-local.mjs                    Build iOS IPA cục bộ bằng Xcode
│
├── mobile-store-deploy/ (mobile-store-deploy-xskill)          ★ SKILL 3: Phát hành AAB/IPA lên Google Play & Apple ASC
│   ├── SKILL.md
│   └── references/
│       ├── google-play-closed-testing.md                     Vượt ải 20 tester 14 ngày & khảo sát mở Production
│       ├── google-play-rejection-checklist.md                Checklist 10 lỗi bị từ chối phổ biến trên Play Console
│       └── apple-appstore-connect.md                         Fast-track nộp IPA trực tiếp lên App Store Connect
│
├── facebook-like-xskill/ (facebook-like)                     ★ SKILL 4: Kiến trúc Facebook-like 3 Tầng (Server Brain + Signed JS OTA + SDUI)
│   ├── SKILL.md                                              Policy Khóa Native Shell, 0-Secret Client, Modal 4 lớp & Quy trình 5 bước
│   ├── references/                                           Spec Expo Updates RSA, SDUI v2, Anti-Decompile Audit, Golden Shell Checklist
│   ├── templates/                                            Rule mẫu AGENTS.md, Hook Guard, SDUIRenderer, Cache, Dispatcher, Modal 4 lớp, OTA Route
│   └── scripts/
│       ├── audit-facebook-like.mjs                           Tool audit Native Drift, OTA Readiness, Zero-Secret Leak & PreToolUse Hook guard
│       └── publish-ota.mjs                                   Sinh chứng chỉ X.509 CodeSigning & đóng gói/ký số JS OTA bundle đẩy VPS
│
├── build-deploy-xskill/                                      ★ MASTER SKILL: Đệ chuyên trách Build & Deploy đa nền tảng
│   └── SKILL.md                                              Điều hành tổng lực EXE, APK, AAB, IPA, VPS, Stores, Simulator
│
├── evals-benchmark-xskill/                                   ★ SKILL 5: Đánh giá tự động E2E Evals & Benchmark
│   └── SKILL.md                                              Giả lập hành vi người dùng cuối kiểm thử tự động toàn diện >= 98% pass
│
├── executive-secretary-xskill/                               ★ SKILL 6: Thư ký trưởng tác chiến & đôn đốc 10 phút
│   └── SKILL.md                                              Quét lịch sử Telegram topic, đôn đốc luồng trễ, tư vấn chiến lược cho CTO
│
├── pitfall-memory-xskill/                                    ★ SKILL 7: Bảo tàng cạm bẫy & tích lũy tri thức sống
│   └── SKILL.md                                              Ghi nhớ lỗi lầm kỹ thuật và bài học thực chiến ngăn chặn tái phạm
│
├── self-healing-loop-xskill/                                 ★ SKILL 8: Vòng lặp tự chẩn đoán & tự chữa lành khép kín
│   └── SKILL.md                                              Tự vá lỗi build (Gradle, Xcode, SEA, syntax) và chạy lại đến khi thành công
│
└── xskill/                                                   ★ MASTER ORCHESTRATOR: Hệ điều hành Team Code & War Room UI
    ├── SKILL.md                                              Dựng team full 11 vai trò, nạp skill riêng, siết Git & Zero-BS
    ├── references/                                           Phân vai, Anti-BS/Fake-Demo, Git Workflow, Project Bootstrap
    ├── scripts/                                              war-room.mjs (Web server + SSE) & xskill-emit.mjs (CLI cập nhật)
    └── ui/index.html                                         Giao diện Gaming War Room HTML5 Canvas giám sát real-time
```

---

## ⚡ HƯỚNG DẪN TÍCH HỢP VÀO DỰ ÁN MỚI

### Cách 1: Nạp trực tiếp vào thư mục dự án
Trong bất kỳ thư mục dự án nào (ví dụ `XeChung`, `ShipTuDo`), chạy lệnh:
```bash
# Tạo thư mục skills và clone bộ công cụ về:
mkdir -p .agents/skills
git clone https://github.com/dogsteam/skills.git .agents/skills/dogsteam
```

### Cách 2: Chạy kiểm tra chống báo cáo láo tức thì
Để nghiệm thu bất kỳ tính năng nào trước khi bàn giao cho CTO:
```bash
node /Users/macs/Desktop/Dev/skills/anti-hallucination-audit/scripts/verify-ground-truth.mjs
```

### Cách 3: Đóng gói và đẩy máy chủ trong nháy mắt
```bash
# 1. Đóng gói Windows Portable EXE:
node /Users/macs/Desktop/Dev/skills/node-sea-pack-and-update/scripts/build-windows-exe.mjs

# 2. Hot-deploy lên VPS:
node /Users/macs/Desktop/Dev/skills/node-sea-pack-and-update/scripts/deploy-to-vps.mjs 180.93.120.217 1994 <SECRET>
```

---

## 🔒 BẢN QUYỀN & TIÊU CHUẨN
* Phát triển bởi **Kiến trúc sư trưởng Antigravity** theo sự chỉ đạo trực tiếp của **CTO Trương Tổng**.
* Toàn quyền sở hữu thuộc về tổ chức **DogsTeam** (`dogsteam`).
