---
name: build-deploy-xskill
description: Điều phối đóng gói, ký và phát hành theo nền tảng và môi trường đã được giao. Dùng khi người dùng yêu cầu build bản phát hành, triển khai hoặc chạy iOS Simulator.
---

# Điều phối phát hành

Xác định hành động được giao: build, upload, nộp duyệt, rollout hoặc triển khai. Chốt phiên bản, nền tảng, tài khoản và môi trường đích. Nếu lệnh bao gồm nhiều nền tảng, chỉ dùng các đích đã được khai báo cho dự án và nằm trong phạm vi được giao.

| Đầu việc | Quy trình |
| --- | --- |
| Windows EXE hoặc cập nhật VPS bằng Node SEA | [Đóng gói và cập nhật Node SEA](../node-sea-pack-and-update/SKILL.md). |
| APK phân phối trực tiếp hoặc GitHub Releases | [Phát hành mobile](../mobile-store-deploy/SKILL.md), mục APK. |
| AAB lên Google Play hoặc IPA lên App Store Connect | [Phát hành mobile](../mobile-store-deploy/SKILL.md). |
| iOS Simulator | Dùng scheme, simulator và lệnh build của repo. Kiểm tra app đã cài và mở đúng bundle ID. Khi dự án cần nhúng JS, dùng quy trình bundle của repo. |
| Cập nhật JS/SDUI của app dùng kiến trúc OTA | [Kiến trúc mobile và OTA](../facebook-like-xskill/SKILL.md), sau khi xác nhận runtime tương thích và kênh phát hành được giao. |

Ưu tiên script được duy trì trong repo đích. Nếu một script gộp build và publish, kiểm tra phạm vi trước khi chạy. Trước khi publish hoặc deploy, đối chiếu các kiểm tra bắt buộc của bản phát hành. Báo rõ artifact đã tạo, bản đã upload, tình trạng duyệt hoặc phiên bản đang phục vụ, tùy hành động đã hoàn thành. Dùng [đối soát bằng chứng](../anti-hallucination-audit/SKILL.md) khi bàn giao.
