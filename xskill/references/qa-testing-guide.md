# 🧪 HƯỚNG DẪN CÀI ĐẶT & KIỂM THỬ KÉP CHO QA AGENT (VITEST + PLAYWRIGHT)

Mỗi lớp có một QA riêng. Xem [quy trình hai QA](../../bmad-architect-dispatch/references/dual-qa.md) để phân công, đối chiếu kết quả, trả lỗi cho Dev và chạy lại đến khi đủ tiêu chí nghiệm thu. Các bài kiểm tra backend đã có trong dự án vẫn thuộc phạm vi cần chạy nếu ticket yêu cầu.

---

## 1. SO SÁNH VAI TRÒ: TẠI SAO PHẢI DÙNG CẢ 2?

| Tiêu chí | ⚡ **Vitest** (Tuyến phòng thủ nhanh) | 🎭 **Playwright** (Tuyến nghiệm thu thật) |
| :--- | :--- | :--- |
| **Mục tiêu kiểm tra** | Công thức tính toán, validate dữ liệu, parse/format, sắp xếp, state thuần | Giao diện hiển thị thật trên Chrome, click/nhập liệu, gọi API thật & lưu DB |
| **Tốc độ** | Cực nhanh (tính bằng mili-giây, `< 1s`) | Trung bình (`10s - 60s` tùy số luồng) |
| **Phụ thuộc** | Không cần mở server, không cần mạng/VPN | Cần server đang chạy (`localhost` hoặc VPS) + Chromium |
| **Khi nào chạy** | Bản ban đầu và mỗi bản sửa được giao lại | Bản ban đầu và mỗi bản sửa được giao lại, trên ứng dụng phục vụ đúng bản đó |

---

## 2. CHUẨN BỊ MÔI TRƯỜNG KIỂM THỬ

### A. Cài đặt Vitest (Frontend Unit Test)
Ưu tiên lệnh và phiên bản đã có trong repo. Nếu thiếu, QA Vitest tự chuẩn bị bằng package manager của dự án. Ví dụ khi repo dùng npm và cho phép thêm dependency:

```bash
# 1. Cài đặt Vitest vào devDependencies
npm install -D vitest

# 2. Thêm script vào package.json:
# "scripts": {
#   "test": "vitest run",
#   "test:watch": "vitest"
# }

# 3. Chạy kiểm tra
npm run test
```

- **Quy ước đặt file test:** Đặt trong `__tests__/*.test.js` (hoặc `*.test.ts`).
- **Yêu cầu chất lượng:** Phải export và test trực tiếp các hàm logic thật của dự án; **cấm** copy-paste lại logic vào file test để tự test chính mình, **cấm** mock giả làm sai lệch hành vi thật.

### B. Dùng Playwright (E2E UI và API)

Ưu tiên runner Playwright đã cài, theo cấu hình dự án hoặc file local nêu trong [quy trình hai QA](../../bmad-architect-dispatch/references/dual-qa.md). Dùng lệnh kiểm thử sẵn có và xác nhận URL, port và bản build của ứng dụng đích. Các lệnh cài bên dưới chỉ dành cho môi trường khác khi cần và được phép bổ sung:

```bash
# 1. Cài đặt Playwright (hoặc @playwright/test)
npm install -D @playwright/test
# Hoặc dùng gói playwright đã có sẵn trên máy QA nếu không muốn tải trùng

# 2. Tải trình duyệt Chromium cho Playwright (chạy 1 lần)
npx playwright install chromium

# 3. Chạy kiểm thử E2E
npx playwright test
# Hoặc chạy script E2E chuẩn của dự án (VD: node tests/e2e/ivf_e2e_suite.mjs)
```

---

## 3. CẤU HÌNH CHUẨN TRÊN SELF-HOSTED RUNNER (WINDOWS `cto-test`)

Khi chạy tự động trên GitHub Actions Self-Hosted Runner (`runs-on: [self-hosted, Windows, X64, cto-test]`):

1. **Không dùng `cache: npm` trên Windows self-hosted** (thiếu gzip); đặt cache npm vào thư mục tạm của runner:
   ```powershell
   $tmp = Join-Path $env:RUNNER_TEMP '<project>-npm-cache'
   New-Item -ItemType Directory -Force -Path $tmp | Out-Null
   "npm_config_cache=$tmp" | Out-File -FilePath $env:GITHUB_ENV -Append -Encoding utf8
   ```
2. **Tách riêng thư mục trình duyệt Playwright theo từng dự án** để không đụng nhau giữa các repo:
   ```powershell
   "PLAYWRIGHT_BROWSERS_PATH=$env:RUNNER_TOOL_CACHE\<project>-ms-playwright" | Out-File -FilePath $env:GITHUB_ENV -Append -Encoding utf8
   ```
3. **Cài đặt an toàn không chạy lifecycle script lạ:**
   ```powershell
   npm ci --ignore-scripts --no-fund
   npm run test
   ```

---

## 4. TIÊU CHÍ NGHIỆM THU CỦA QA AGENT

Mỗi QA lưu log hoặc báo cáo riêng theo ticket và bản sửa. Vitest cần chạy đạt toàn bộ unit test bắt buộc. Playwright cần chạy đạt toàn bộ bài UI và API bắt buộc. Các bài backend thuộc tiêu chí nghiệm thu cũng phải đạt. Chỉ tổng hợp **PASS** khi đủ bằng chứng của cả hai QA và không còn lỗi mở trong phạm vi nghiệm thu.
