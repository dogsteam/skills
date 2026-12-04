---
name: mobile-store-deploy
description: Đóng gói, ký và phân phối APK/AAB/IPA theo kênh đã được giao. Dùng cho GitHub Releases, Google Play, TestFlight hoặc App Store Connect.
---

# Phát hành mobile

Xác nhận ứng dụng, định danh bundle/package, phiên bản, kênh đích và hành động được giao. Ưu tiên lệnh build và ký của repo. Khi bàn giao, ghi đúng mốc đã đạt: có artifact, đã upload, đang xử lý, đã nộp duyệt hoặc đã phát hành.

| Kênh | Hướng dẫn |
| --- | --- |
| APK chia sẻ trực tiếp hoặc GitHub Releases | Dùng bản release đã ký. Chỉ upload khi đúng repo và kênh đã được duyệt. [Script APK tương thích](../node-sea-pack-and-update/scripts/build-and-publish-apk.mjs) gộp build và publish. |
| Google Play | Chuẩn bị AAB và metadata; dùng [checklist nội dung và quyền](references/google-play-rejection-checklist.md) và [hướng dẫn closed testing](references/google-play-closed-testing.md) nếu app dùng kênh đó. |
| TestFlight hoặc App Store | Dùng [hướng dẫn App Store Connect](references/apple-appstore-connect.md) cho build IPA, upload và nộp duyệt. |

Lấy khóa ký, thông tin API và tài khoản thử nghiệm từ nơi lưu đã được cấp quyền. Dùng tài khoản thử nghiệm giới hạn quyền, tách khỏi dữ liệu thật.
