---
name: facebook-like-xskill
description: >-
  Thiết kế hoặc rà soát ứng dụng mobile dùng native shell, nghiệp vụ phía server, SDUI và OTA có chữ ký. Dùng khi người dùng yêu cầu kiến trúc facebook-like hoặc muốn xác định thay đổi nào có thể đi qua Server, SDUI, OTA và thay đổi nào cần bản native mới.
---

# Kiến trúc mobile với SDUI và OTA

Ưu tiên cập nhật server, SDUI hoặc gói JS đã ký khi bản native hiện có tương thích. Giữ nghiệp vụ nhạy cảm và bí mật ở server. Khi cần thay đổi quyền, SDK hoặc native runtime, xác định cách build và phân phối bản native mới.

---

## 🏗️ 1. KIẾN TRÚC 3 TẦNG (CHỐT CHẶN TOÀN DIỆN)

Ba tầng phân chia quyền thiết bị, hành vi phía ứng dụng và nghiệp vụ phía server:

```text
┌─────────────────────────────────────────────────────────────────────────┐
│ TẦNG 3 — SERVER-ONLY BRAIN (Backend VPS · Bảo mật & Nghiệp vụ 100%)     │
│ • Toàn bộ công thức giá, chiết khấu, matching, mask SĐT, phân quyền     │
│ • Proxy toàn bộ Key thứ 3 (MapTiles, Geocoding, AI, Carrier, VietQR)    │
│ • Instant SDUI Engine (/api/v1/sdui/*) + Feature Flags (< 1s, 0 build)  │
└────────────────────────────────────┬────────────────────────────────────┘
                                     │ HTTPS + Gzip + SHA-256 + RSA Signature
┌────────────────────────────────────▼────────────────────────────────────┐
│ TẦNG 2 — SELF-HOSTED SIGNED JS/HERMES OTA (95% Code React/TS Động)      │
│ • Expo Updates Protocol v1 tự host trên VPS (/api/v1/ota/manifest)      │
│ • Đẩy màn hình mới, state, bugfix TS/React thẳng từ CLI -> VPS -> App   │
│ • Bắt buộc chữ ký RSA-2048 & Auto-Rollback nếu JS bundle lỗi lúc boot   │
└────────────────────────────────────┬────────────────────────────────────┘
                                     │ Gọi qua Registry Whitelist (Cấm eval)
┌────────────────────────────────────▼────────────────────────────────────┐
│ TẦNG 1 — GOLDEN NATIVE SHELL (Nộp App Store & Google Play 1 lần)        │
│ • Reanimated 120 FPS (SlideToConfirm), PanResponder, Safe Area Modal    │
│ • Hardware Native: GPS, TTS Speech, Audio WAV, Push, SecureStore, Haptic│
│ • Secure OTA Loader (Public Cert) + SDUIRenderer + Offline Cache 0.1s   │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## Chính sách áp dụng cho dự án

Dùng [quy tắc dự án chuẩn](templates/FACEBOOK_LIKE_PROJECT_RULE.md) cho ranh giới native, bí mật phía server, OTA đã ký, SDUI và các tiêu chí UX. Chỉ cài mẫu hoặc hook khi dự án dùng mô hình này và người dùng cho phép thay đổi hướng dẫn dự án.

## 🛠️ 3. QUY TRÌNH TRIỂN KHAI 5 GIAI ĐOẠN (CHUYỂN ĐỔI HOẶC DỰNG MỚI)

1. **Sao lưu & Cài Policy cố định:**
   Kiểm tra thay đổi hiện có và tách phạm vi theo [quy trình Git của xSkill](../xskill/references/git-professional-workflow.md). Khi đã được giao thiết lập chính sách, nhúng [FACEBOOK_LIKE_PROJECT_RULE.md](./templates/FACEBOOK_LIKE_PROJECT_RULE.md) vào **`AGENTS.md`** ở thư mục gốc repo (nơi mọi agent harness tự động nạp) và/hoặc `.agents/rules/facebook-like.md`; nếu bật hook bảo vệ Native Shell thì copy `audit-facebook-like.mjs` vào `.agents/scripts/` và gắn [native-freeze-hook.json](./templates/native-freeze-hook.json) vào `.agents/hooks.json`.
   *Điều kiện xong:* File rule nằm trong `AGENTS.md` hoặc `.agents/rules/`, `git status` sạch để sẵn sàng đối chiếu Native diff.
2. **Dọn sạch Client Secret & Chuyển Nghiệp vụ lên Server:**
   Đọc [references/security-zero-secret-audit.md](./references/security-zero-secret-audit.md). Đưa toàn bộ tính toán giá, matching, map tiles proxy, masking về Backend.
   *Điều kiện xong:* Chạy `audit-facebook-like.mjs` phần Security báo **PASS** (0 secret/math leak ở `src/`).
3. **Cấy Golden Native Shell & Self-Hosted Signed OTA:**
   Đọc [references/golden-native-shell-checklist.md](./references/golden-native-shell-checklist.md) & [references/ota-protocol-and-signing.md](./references/ota-protocol-and-signing.md). Dự phòng sẵn quyền phần cứng 12–24 tháng, dọn placeholder `Info.plist`, tạo X.509 certificate bằng `scripts/publish-ota.mjs --keygen`, cài `expo-updates` trỏ về `/api/v1/ota/manifest` kèm Public Certificate & unified `runtimeVersion` (`"native-1"`). Dựng backend OTA route từ [templates/ota-server-route.ts](./templates/ota-server-route.ts).
   *Điều kiện xong:* Endpoint `/api/v1/ota/manifest` trả manifest hợp lệ có chữ ký `expo-signature`, OTA audit **PASS**.
4. **Tích hợp SDUI Engine & Chuẩn Modal 4 Lớp:**
   Đọc [references/sdui-universal-schema.md](./references/sdui-universal-schema.md) & [references/schema-specification.json](./references/schema-specification.json). Dựng `SDUIRenderer` ([templates/SDUIRenderer.tsx](./templates/SDUIRenderer.tsx)), Offline Cache ([templates/SDUICacheManager.ts](./templates/SDUICacheManager.ts)), Action Dispatcher whitelist ([templates/SDUIActionDispatcher.ts](./templates/SDUIActionDispatcher.ts)), và Modal/Header 4 lớp thoát hiểm ([templates/UnifiedModalHeader.tsx](./templates/UnifiedModalHeader.tsx)) cho các màn hình/form biến thiên thường xuyên.
   *Điều kiện xong:* Ngắt mạng mở lại app lên giao diện từ cache < 1s; sai schema tự fallback không crash.
5. **Nghiệm thu Vật lý & Nộp Bản Golden Native Shell:**
   Chạy `npm run typecheck`, test backend, chạy `node <path_to_skill>/scripts/audit-facebook-like.mjs --strict`, test 120 FPS trên Simulator/thiết bị thật. Nếu đã được giao phát hành, chuyển [skill điều phối phát hành](../build-deploy-xskill/SKILL.md) để chọn đúng kênh. Chỉ dùng OTA khi bản thay đổi tương thích với native runtime và kênh đích.

---

## 📚 BẢN ĐỒ TÀI LIỆU & CÔNG CỤ NẠP THEO NHU CẦU

| Cần làm gì? | Đọc / Chạy file tương ứng |
| :--- | :--- |
| Dựng hoặc kiểm tra Self-Hosted OTA & Ký số RSA | [references/ota-protocol-and-signing.md](./references/ota-protocol-and-signing.md) · [scripts/publish-ota.mjs](./scripts/publish-ota.mjs) |
| Thiết kế JSON SDUI, Component Registry, Theme Tokens | [references/sdui-universal-schema.md](./references/sdui-universal-schema.md) · [schema-specification.json](./references/schema-specification.json) |
| Kiểm tra chống dịch ngược APK/IPA/Hermes & Proxy API | [references/security-zero-secret-audit.md](./references/security-zero-secret-audit.md) |
| Chốt danh sách quyền/SDK trước khi nộp Store 1 lần | [references/golden-native-shell-checklist.md](./references/golden-native-shell-checklist.md) |
| Cài Rule & Hook khóa cứng cho mọi phiên AI sau này | [templates/FACEBOOK_LIKE_PROJECT_RULE.md](./templates/FACEBOOK_LIKE_PROJECT_RULE.md) · [templates/native-freeze-hook.json](./templates/native-freeze-hook.json) |
| Code mẫu SDUI, Cache, Dispatcher, Modal 4 lớp & Server Route | [templates/SDUIRenderer.tsx](./templates/SDUIRenderer.tsx) · [templates/SDUICacheManager.ts](./templates/SDUICacheManager.ts) · [templates/SDUIActionDispatcher.ts](./templates/SDUIActionDispatcher.ts) · [templates/UnifiedModalHeader.tsx](./templates/UnifiedModalHeader.tsx) · [templates/ota-server-route.ts](./templates/ota-server-route.ts) |
| Tự động kiểm toán Native Drift, OTA & Bảo mật | `node <skill_dir>/scripts/audit-facebook-like.mjs [project_dir]` |
| Sinh khóa X.509 & Đóng gói/Ký số bản JS OTA đẩy VPS | `node <skill_dir>/scripts/publish-ota.mjs --help` |
