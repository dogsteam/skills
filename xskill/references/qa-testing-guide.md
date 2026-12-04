# Chuẩn bị môi trường Vitest và Playwright

Phân công, vòng QA–Dev và điều kiện đóng ticket nằm trong [quy trình hai QA](../../bmad-architect-dispatch/references/dual-qa.md).

## Vitest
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

## Playwright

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

## Windows runner `cto-test`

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
