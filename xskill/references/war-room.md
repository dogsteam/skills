# Vận hành War Room

## Khởi chạy nền tự động & Chuẩn hóa theo dự án

Mọi dự án áp dụng `xskill` đều gọi `xskill-apply.mjs` ngay bước đầu tiên:

```bash
node ~/.gemini/config/skills/xskill/scripts/xskill-apply.mjs --project "<PROJECT_DIR>" --mission "<MỤC_TIÊU_DỰ_ÁN>"
```

Script này tự động thực hiện đồng bộ cho mọi dự án:
1. Kiểm tra đủ trọn bộ 11 skill chuẩn trong `~/.gemini/config/skills/` (nếu thiếu tự đồng bộ từ `https://github.com/dogsteam/skills` qua `install.sh`).
2. Tạo `output/xskill-war-room/events/` và ghi vào `.git/info/exclude` để giữ sạch tuyệt đối Git dự án.
3. Chạy nền (detached daemon) War Room tại cổng chung `http://127.0.0.1:4399` (nếu đã chạy thì tự đăng ký thêm dự án mới vào cổng `4399`, không sinh cổng thừa) và **tự động mở trình duyệt Web** để CTO theo dõi.

## Chọn nguồn và phiên

War Room ngầm định mở nguồn **Antigravity** (sắp xếp dự án hoạt động gần nhất lên đầu; nguồn Codex cũ nằm gọn trong menu chuyển nguồn góc phải). Danh sách và nội dung hoạt động được đọc trực tiếp từ `conversation_summaries.db`, phần đuôi `transcript.jsonl` của Antigravity (không sao chép chuỗi lệnh bí mật), bảng `queue.md` của KTS trưởng và trạng thái Git. Các chỉ đạo CTO gửi từ ô **Chỉ đạo nhanh** trên Web được lưu tại `output/xskill-war-room/cto-inbox.md` để KTS trưởng đọc ở lượt tiếp theo.

Khi ghi bàn giao, tiến trình hoặc kiểm chứng bằng `xskill-emit.mjs` và `xskill-run.mjs`, truyền cùng cặp `--platform codex|antigravity --session <ID-phiên-gốc>` bên cạnh repo, ticket và mã lượt chạy. War Room dùng cặp này để ghép nhật ký với phiên đã chọn. Khi chưa có ID thật, vẫn ghi nhật ký như trước và để trống cặp này.

Nếu dùng bộ theo dõi JSONL tùy chọn cho Codex, mở War Room với `--codex-session <đường-dẫn-JSONL-của-đúng-chat-hiện-tại>`. Nguồn phải thuộc chính cuộc hội thoại đang làm; không tự đọc log chat khác. Server lưu lựa chọn **local** và tự bật lại bộ theo dõi khi khởi động lần sau. Bộ theo dõi chỉ đọc loại sự kiện, thời gian và vòng đời công cụ; không sao chép prompt, nội dung reasoning, tham số hoặc kết quả công cụ. Tín hiệu này không tự chứng minh role/team độc lập hoặc kết quả kiểm thử đạt.

Giao diện phân biệt kết nối War Room, hoạt động của phiên nguồn và trạng thái ticket trong nhật ký. Dấu hiệu hoạt động phải đến từ lifecycle thật; heartbeat chỉ báo nguồn còn cập nhật.

## Chạy War Room và ghi sự kiện

Ghi `intake`, `analysis`, `summary` với vai `architect`. Ghi `assignment` khi có bàn giao từ KTS, `execution` và `verification` theo kết quả thực tế của worker. Khi xếp hàng, ghi `waiting` và lý do. Lượt cũ thiếu dữ liệu giữ nguyên.

Trong **Luồng XSkill**, bản đồ văn phòng đặt bong bóng trên bàn của người gửi. Mục **Hội thoại bàn giao** cho phép xem lại từng lần giao việc. Để hiện đường CTO → KTS, ghi yêu cầu CTO đã gửi bằng `--phase intake --role architect --from cto --to architect --actor "<người gửi>" --actor-kind human --handoff "<nội dung thật>"`, kèm repo, ticket, lượt chạy và phiên nguồn nếu có. KTS ghi phân tích rồi dùng `--phase assignment --from architect` khi thật sự giao cho worker. QA có thể trả lỗi về Dev qua bàn giao và dùng riêng hai mã vai `qa-vitest` và `qa-playwright`.

```bash
node ~/.gemini/config/skills/xskill/scripts/war-room.mjs --project "<PROJECT_DIR>" --mission "<MỤC_TIÊU_DỰ_ÁN>" --open
```
Ghi sự kiện theo repo, ticket và phiên chạy. Lệnh ghi nhật ký vẫn hoạt động khi giao diện đang tắt. Khi có SHA mới, dùng một phiên mới để bằng chứng cũ không đi theo bản mới.

```bash
# Ghi phân công và kỹ năng đã nạp thật
node ~/.gemini/config/skills/xskill/scripts/xskill-emit.mjs --project "<PROJECT_DIR>" --repo "<repo>" --ticket "<ticket>" --sha "<SHA40>" --role git-ci --actor "<id>" --actor-kind agent --responsibility owner --required-roles git-ci,reviewer,qa --status working --task "<việc đang làm>" --loaded-skills "<skill đã nạp>"
# Ghi bàn giao trong cùng một phiên
node ~/.gemini/config/skills/xskill/scripts/xskill-emit.mjs --project "<PROJECT_DIR>" --repo "<repo>" --ticket "<ticket>" --sha "<SHA40>" --from git-ci --to qa --handoff "<bàn giao>"
# Ghi kết quả đã quan sát ở nguồn chỉ định
node ~/.gemini/config/skills/xskill/scripts/xskill-emit.mjs --project "<PROJECT_DIR>" --repo "<repo>" --ticket "<ticket>" --sha "<SHA40>" --gate test --gateStatus pass --source "GitHub Actions" --evidence "<URL lượt chạy>" --note "<kết quả>"
```

Sau khi chọn dự án, giao diện mặc định mở phiên nguồn mới nhất. Có thể chọn một phiên khác trong danh sách. Khi đổi đầu việc, ghi sự kiện vào đúng repo/ticket để nhật ký hiển thị đúng phạm vi.

**Khi chạy lệnh thật:** dùng `scripts/xskill-run.mjs` thay vì chỉ khai `working` một lần. Bộ chạy ghi lúc bắt đầu, tín hiệu tiến trình mỗi 3 giây, mã thoát, thời lượng và log local. Dùng `--from` khi có bước bàn giao thật. UI dừng chuyển động nếu quá 15 giây không nhận tín hiệu mới; không bật mô phỏng để thay công việc thật.

```bash
node <XSKILL_DIR>/scripts/xskill-run.mjs --project "<THƯ_MỤC_NHẬT_KÝ_LOCAL>" --cwd "<REPO>" --repo "<repo>" --ticket "<ticket>" --run "<phiên>" --sha "<SHA40>" --from be-dev --role qa --task "Kiểm tra cú pháp CRM" -- node scripts/check-syntax.cjs
```

`--progress-json` chỉ dành cho lệnh có đầu ra JSONL kỹ thuật đã kiểm soát gồm `feature`, `request`, `of`, `elapsedMs`, `status`. Không chuyển log chứa bí mật vào sự kiện. `--gate test` chỉ ghi đạt/không đạt cho đúng lệnh đã chạy, không đại diện toàn bộ CI. Công cụ này chưa tự bắt mọi lệnh của Codex/Antigravity: agent phải dùng bộ chạy khi thực thi.

- Dùng `--run` nếu muốn đặt tên cho các lần chạy riêng cùng SHA. Nếu không đặt tên, SHA là mã phiên. Khi chưa có SHA, cập nhật vào phiên `work`.
- `--responsibility owner|reviewer|approver` gắn trách nhiệm với `--actor` và `--actor-kind human|agent|ci`. Chỉ ghi `--approval approved|changes-requested` khi có quyết định thật của người đã được phân công duyệt, SHA đúng và nguồn bằng chứng. Định danh CLI là bản ghi khai báo. War Room không cấp quyền duyệt trên GitHub.
- Trạng thái cũ vẫn xem trong **Lịch sử trước cập nhật**. Nhật ký mới nằm trong `output/xskill-war-room/events/`. Mô phỏng không ghi vào nhật ký này.
- Khi cài trên VPS, giữ War Room trên loopback. Mở bằng trình duyệt trong phiên RDP đã đăng nhập. Giữ thư mục code phát hành và thư mục chứa nhật ký riêng để cập nhật có thể quay lui.

