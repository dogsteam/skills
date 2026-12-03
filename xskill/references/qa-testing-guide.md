# 🧪 HƯỚNG DẪN CÀI ĐẶT & KIỂM THỬ KÉP CHO QA AGENT (VITEST + PLAYWRIGHT)

> **Quy tắc bắt buộc cho QA Agent (`qa`):**  
> Với mọi dự án Web / Fullstack, QA Agent **bắt buộc phải sử dụng kết hợp cả 2 lớp kiểm thử**:
> 1. **Vitest** — Kiểm thử đơn vị (Unit Test) cho toàn bộ logic tính toán, hàm xử lý nghiệp vụ thuần (< 1 giây).
> 2. **Playwright** — Kiểm thử đầu cuối (E2E) trên trình duyệt thật + API/DB thật (bắt lỗi UI, network 4xx/5xx, console error).
> *(Nếu dự án có Backend Go/Python/Node API, chạy kèm test backend chuẩn như `go test -race ./...`).*

---

## 1. SO SÁNH VAI TRÒ: TẠI SAO PHẢI DÙNG CẢ 2?

| Tiêu chí | ⚡ **Vitest** (Tuyến phòng thủ nhanh) | 🎭 **Playwright** (Tuyến nghiệm thu thật) |
| :--- | :--- | :--- |
| **Mục tiêu kiểm tra** | Công thức tính toán, validate dữ liệu, parse/format, sắp xếp, state thuần | Giao diện hiển thị thật trên Chrome, click/nhập liệu, gọi API thật & lưu DB |
| **Tốc độ** | Cực nhanh (tính bằng mili-giây, `< 1s`) | Trung bình (`10s - 60s` tùy số luồng) |
| **Phụ thuộc** | Không cần mở server, không cần mạng/VPN | Cần server đang chạy (`localhost` hoặc VPS) + Chromium |
| **Khi nào chạy** | Chạy ngay sau **mỗi lần sửa code** | Chạy **trước khi build/deploy** hoặc trên CI Runner |

---

## 2. CÁCH CÀI ĐẶT CẢ 2 CHO QA

### A. Cài đặt Vitest (Frontend Unit Test)
Trong thư mục ứng dụng Frontend dùng Vite (VD: `frontend/apps/web`):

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

### B. Cài đặt Playwright (E2E Browser Test)
Tại thư mục gốc dự án hoặc thư mục E2E:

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

Một task chỉ được QA đánh dấu **PASS** khi có đủ bằng chứng log chạy thực tế (`xskill-run.mjs`):
1. **Vitest:** `Exit Code = 0`, 100% test cases PASS.
2. **Backend Test (nếu có):** `go test -race ./...` (hoặc tương đương) đạt `Exit Code = 0`.
3. **Playwright E2E:** Không có `pageerror`, không có console error nghiêm trọng, tỷ lệ pass đạt ngưỡng quy định (`>= 98%` / `100%` luồng trọng yếu).
