---
name: node-sea-pack-and-update
description: Đóng gói backend Node.js thành Windows EXE bằng Node SEA hoặc cập nhật VPS có updater tương thích. Dùng khi dự án yêu cầu đúng đường build và triển khai này.
---

# Node SEA và cập nhật VPS

- **Build EXE.** Đọc lệnh build, entrypoint và cấu hình Node SEA của repo. Dùng script sẵn có, hoặc đọc [script tham khảo](scripts/build-windows-exe.mjs) để so với cấu trúc dự án trước khi áp dụng. Ghi phiên bản, nền tảng và vị trí artifact. Tách cấu hình runtime và bí mật khỏi artifact.
- **Cập nhật VPS.** Xác nhận VPS, cổng, phiên bản updater, bản EXE và cơ chế cấp thông tin xác thực của dự án. Chỉ chạy khi đích được phép và có cách quay lui. Ưu tiên lệnh deploy của repo; [client updater](scripts/deploy-to-vps.mjs) chỉ phù hợp với hệ thống tương thích. Kiểm tra dịch vụ và phiên bản sau cập nhật; khi lỗi, ghi trạng thái thực tế và thực hiện phương án quay lui đã có.
- **Mobile.** [Phát hành mobile](../mobile-store-deploy/SKILL.md) sở hữu quy trình APK và IPA. Các script tương thích vẫn nằm trong thư mục này: [APK](scripts/build-and-publish-apk.mjs) và [IPA](scripts/build-production-ios-local.mjs). Xem tác động của script trước khi chọn chạy.
