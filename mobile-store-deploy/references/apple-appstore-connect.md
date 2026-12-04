# App Store Connect

1. Xác nhận app record, bundle ID, team, version và build number. Nạp chứng chỉ, provisioning profile, Keychain và API key nếu cần từ cấu hình của dự án.
2. Dùng lệnh archive/export của repo. Nếu dùng [script IPA tương thích](../../node-sea-pack-and-update/scripts/build-production-ios-local.mjs), kiểm tra số bản, cách ký và đầu ra trước khi chạy. Ghi vị trí IPA thực tế.
3. Upload bằng công cụ được môi trường hỗ trợ, theo [hướng dẫn Apple](https://developer.apple.com/help/app-store-connect/manage-builds/upload-builds/). Dùng thông tin xác thực của app đích. Theo dõi quá trình xử lý để xác nhận build xuất hiện đúng nơi.
4. Nếu được giao TestFlight, gắn build vào nhóm phù hợp. Nếu được giao nộp duyệt, chọn đúng bản build rồi kiểm tra metadata, tài khoản reviewer và thông tin cần khai trước khi nộp. Báo mốc thực tế và bằng chứng từ App Store Connect.
