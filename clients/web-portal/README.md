# Cronks · Web Portal

OSD-5 · OSD-13 (W1–W2), OSD-19 (W3–W4) và OSD-26 (W5–W6). React, TypeScript, Vite, React Router, Tailwind CSS, shadcn/ui (Button, Dialog và Sheet), biểu đồ SVG dùng d3-shape và phông Be Vietnam Pro đóng gói cục bộ.

## Kiến trúc và phạm vi Web

Cronks kết hợp trò chơi nông trại Unity, quản lý vườn thật và sàn web mua bán, trao đổi nông sản. Web Portal dùng React để hiển thị dữ liệu theo quyền, hỗ trợ đổi thưởng và theo dõi vườn. Chức năng được nối API trong phiên bản này được nêu ở phần Gateway bên dưới.

- Web và Unity gọi API Gateway Express qua HTTP. Web giữ riêng tiến độ cây trong game và số đo của thiết bị tại vườn.
- Theo [thiết kế IoT của nhóm](../../services/iot-service/docs/mqtt-contract.md), thiết bị gửi gói tin MQTT cho Mosquitto. Worker IoT cần kiểm tra và ghi số đo vào PostgreSQL/TimescaleDB. Dashboard lấy kết quả qua Gateway. Web không đăng ký topic MQTT hoặc giữ thông tin truy cập thiết bị.
- Redis và cơ sở dữ liệu phục vụ các dịch vụ phía máy chủ. Web không cần cài driver DB, Redis, MQTT hoặc gọi trực tiếp dịch vụ AI. Bản thử Web chạy độc lập.

## Chạy bản thử

Dùng Node.js 22.13+ hoặc 24 LTS và npm. Các lệnh đầu tiên chạy từ gốc repository.

```sh
cd clients/web-portal
npm ci
VITE_ENABLE_MOCK=true npm run dev
```

Với shell không hỗ trợ gán biến như trên, sao chép `.env.example` thành `.env.local`, đặt `VITE_ENABLE_MOCK=true` rồi chạy `npm run dev`. Khởi động lại Vite sau khi đổi biến. Mở URL Vite in ra trong terminal. Bản thử chạy độc lập với Docker và Backend.

Chọn thẻ tương ứng và bấm **Đăng nhập thử**. Không nhập mật khẩu hay mã xác thực thật. Thẻ chỉ đổi biểu mẫu và điền gợi ý, quyền đến từ tài khoản khớp email.

| Thẻ | Tài khoản mẫu | Trang đầu |
| --- | --- | --- |
| Người chơi | `sangfarm@cronks.example` | Nông trại của tôi |
| Nông dân | `nongdan@cronks.example` | Cảm biến |
| Admin | `admin@cronks.example` | Tổng quan |

Đăng xuất bằng biểu tượng ở góc trên bên phải. Mã tài khoản demo được ghi trong sessionStorage, hoặc localStorage khi chọn ghi nhớ. Đăng xuất xóa cả hai. Giỏ, kho, số dư, tin bán, đề nghị, giao dịch và đơn hư cấu được giữ riêng trong sessionStorage của thẻ trình duyệt để thử chuyển vai trò. Các dòng thêm bằng biểu mẫu danh mục, người dùng, lô và kho chỉ tồn tại trên trang hiện tại. Tạo dòng người dùng không cấp tài khoản thật.

### Kịch bản hai phút

1. Dùng Người chơi xem nông trại, đổi nông sản và mở chi tiết CR-025. Nhập `/admin/users` để kiểm tra 403, trở về trang chủ và đăng xuất.
2. Trong cùng thẻ trình duyệt, dùng Admin vào Đơn đổi thưởng, chọn CR-025 rồi bấm Duyệt đơn.
3. Đổi sang Nông dân, tìm CR-025. Thử đóng gói và giao với mã vận đơn mẫu. Trong Cảm biến, chọn Độ ẩm đất, 1 giờ qua, phóng to và bấm Escape. Đăng xuất và thử nút Quay lại của trình duyệt.
4. Để chạy lại từ đầu, dùng Admin → Cấu hình → Đặt lại chợ và đơn mẫu.

## Bản đồ trang và quyền

| Phạm vi | Trang |
| --- | --- |
| Chung | `/` về trang đầu theo phiên hoặc `/login`. Khách mở trang riêng sẽ quay lại đích nội bộ sau xác thực nếu có quyền. |
| Người chơi | `/market`, `/market/rewards`, `/market/orders`, `/market/listings`, `/market/cart`, `/market/offers`, `/market/trades`, `/market/sensors`, `/market/help` |
| Nông dân và Admin | `/dashboard` chuyển sang `/dashboard/sensors`. Các trang chung khác là `/admin/physical-plots`, `/admin/products`, `/admin/redemptions`. |
| Riêng Nông dân | `/dashboard/help` |
| Riêng Admin | `/admin`, `/admin/users`, `/admin/catalog`, `/admin/settings`, `/admin/help` |

Quyền ở `src/app/access.ts` áp dụng cho trang và menu. Tài khoản chỉ hợp lệ với status active và role player, farmer hoặc admin. Ngoài quyền trả 403, thiếu trang trả 404. Các tham số như `?plot=A-01` và `?order=CR-022` chỉ chọn trong dữ liệu đã lọc. Backend vẫn phải kiểm tra quyền từng API và từng đối tượng. Với BrowserRouter, máy chủ tệp tĩnh cần trả index.html cho URL giao diện khi truy cập trực tiếp hoặc F5. Giữ nguyên đường dẫn tài nguyên và API.

## Chế độ Gateway và giới hạn

Đặt `VITE_ENABLE_MOCK=false` hoặc bỏ biến để tắt bản thử. Production loại tài khoản mẫu và các màn dùng dữ liệu giả ngay cả khi biến này là true. Ở chế độ thật, Web cung cấp đăng nhập, xác minh hồ sơ, điều hướng, trang hướng dẫn và đăng xuất. Trang Cảm biến của Nông dân và Admin gọi Gateway theo các giả định của OSD-19 bên dưới. Các trang nghiệp vụ khác thông báo chờ kết nối. Không có cơ chế chuyển sang mock nếu API lỗi.

| Biến | Giá trị và ý nghĩa |
| --- | --- |
| `VITE_ENABLE_MOCK` | Chỉ `true` ở môi trường phát triển hoặc kiểm thử mới cho phép dùng dữ liệu mẫu. |
| `VITE_API_BASE_URL` | Mặc định `/api/v1` cùng origin. OpenAPI dùng `http://localhost:8000/api/v1`. Đặt cổng trùng `PORT` của Gateway. Nếu nhóm dùng bản `.env.example` của Gateway với `PORT=3000` thì đặt `http://localhost:3000/api/v1`. Prism dùng `http://localhost:4010`. |

Nếu nâng cấp từ OSD-13, bỏ `VITE_API_PROFILE` trong `.env.local`. Web dùng chung hợp đồng xác thực cho Gateway và Prism. Đổi URL cũ có cổng 8080 nếu cổng thực tế đã khác. Khi chạy Vite riêng, hãy đối chiếu địa chỉ Web với `CORS_ORIGINS` của Gateway (ví dụ `http://localhost:5173`).

- Biến VITE được công khai cho trình duyệt. Không đặt bí mật trong đó. Cần Gateway hoặc proxy cấu hình CORS và đường dẫn phù hợp. Prism chỉ kiểm tra cấu trúc.
- `src/api/client.ts` gửi `identifier` và `password` qua `POST /auth/login`. Web dùng Bearer gọi `GET /auth/me`, lấy hồ sơ trực tiếp trong `data` để xác minh trạng thái và vai trò. Token chỉ giữ trong bộ nhớ nên F5 ở chế độ thật cần đăng nhập lại. Khi 401, các request cùng dùng một lần refresh và thử lại tối đa một lần. Lần thử lại giữ Idempotency-Key của thao tác ghi. Đăng xuất hủy yêu cầu, xóa phiên và gửi refresh token để thu hồi. Không dò endpoint khác khi bị từ chối.
- Web dùng mã HTTP để hiển thị thông báo tiếng Việt khi Gateway trả `status`, `statusCode`, `message`. Web nhận thêm `error.code` và mã yêu cầu nếu có. Đăng ký, quên mật khẩu mới có giải thích, chưa nối quy trình email.
- `src/mock` chứa bộ mẫu có kiểm soát. Các API kho, danh mục, phân công, cấu hình, báo cáo quản trị, chợ và đơn chưa được tích hợp. Các schema listing, sản phẩm và đổi thưởng còn TBD. Dữ liệu hiện có của IoT chưa đủ cho chuỗi lịch sử và phạm vi nông dân. Cần xác nhận ID ô ảo và ô thật.
- Giá, điểm, giữ hàng, hạn mức, tiến độ và trạng thái dữ liệu cũ do máy chủ quyết định. Phản hồi P07 giữ nguyên shipping. Chỉ farmer hoặc admin mới xác nhận delivered. Đóng gói là chi tiết mô phỏng trên approved. Không thêm enum mới vào OpenAPI.
- Báo cáo cảm biến CSV/JSON lấy số đo của nguồn đang dùng. CSV ở Tổng quan quản trị vẫn chỉ xuất mẫu. Ảnh ô thật chỉ xem trước bằng URL tạm tại trình duyệt, chưa tải lên Cloudinary. Logo SVG tự dựng và ảnh WebP minh họa tạo mới có thể thay bằng tài sản chính thức của nhóm ở public.

## OSD-19 · Giám sát vườn và xuất báo cáo

Đăng nhập Nông dân → Cảm biến hoặc mở `/dashboard/sensors`. Admin truy cập từ menu Cảm biến. Nông dân chỉ xem vườn được phân công. Người chơi dùng trang riêng `/market/sensors`.

1. Bấm tên vườn để tìm theo tên hoặc mã. Chọn A-01 để thử dữ liệu thay đổi, B-02 để xem số đo cũ và C-03 để thử khi chưa có dữ liệu. Mã trên URL `?plot=` chọn ID ô thật trong danh sách đã được lọc.
2. Chọn nhiệt độ, độ ẩm không khí, độ ẩm đất hoặc ánh sáng. Chỉ số pH và EC xuất hiện nếu Gateway trả về. Đổi giữa 1 giờ, 24 giờ và 7 ngày. Dùng chuột, chạm hoặc phím mũi tên để đọc từng mốc. Có thể phóng to, thoát bằng Escape.
3. Xem thấp nhất, trung bình cộng và cao nhất của các điểm hiển thị. Mốc đo dùng giờ Việt Nam. Trạng thái kết nối thiết bị và độ mới của từng chỉ số được hiển thị riêng. Giá trị 0 vẫn là một số đo.
4. Bấm **Xuất báo cáo** rồi chọn CSV (UTF-8 có BOM) hoặc JSON. Tệp chứa một vườn, một chỉ số và khoảng thời gian đang xem tại lúc mở hộp thoại. Mốc đo trong tệp dùng UTC. Cột Nguồn trong CSV, trường `source` trong JSON và tên tệp đều phân biệt `demo` (Web mô phỏng), `gateway_simulated` (Gateway có đánh dấu dữ liệu mô phỏng) và `gateway` (nhận từ Gateway, chưa xác nhận nguồn thiết bị). Web không xuất khi chuỗi trống, tải lỗi hoặc vườn ngoài quyền.
5. Mặc định Web tải lại sau 15 giây kể từ khi nhận xong phản hồi. Có nút tạm dừng, tiếp tục và làm mới thủ công. Web dừng hẹn giờ khi ẩn thẻ và hủy truy vấn cũ khi đổi bộ lọc. Đây là cơ chế lấy mẫu định kỳ. Nhóm chưa thống nhất kênh đẩy sự kiện trực tiếp.

### Tình trạng tích hợp sau OSD-10

OSD-10 đã có [bộ giả lập MQTT](../../services/iot-service/README.md) với chu kỳ phát mặc định 10 giây. Chạy bộ giả lập chỉ gửi tin lên broker. Web có chu kỳ tải riêng 15 giây và cần worker ghi số đo, API đọc số đo cùng quyền truy cập. Các vườn A-01, B-02, C-03 là dữ liệu cục bộ của Web. Các ô PLOT-A1, PLOT-A2, PLOT-B1 của bộ giả lập cần được gán cho tài khoản thử phía Backend.

Giả định đang đề nghị với nhóm là Gateway chỉ trả cờ công khai `simulated` kiểu boolean từ thông tin thiết bị. Web nhận cờ trên vườn, dữ liệu mới nhất, chuỗi lịch sử hoặc từng số đo. Nếu có cờ bật, Web gắn nhãn mô phỏng cho cả báo cáo. Không có cờ thì Web chỉ ghi nhận nguồn Gateway. Các trường này đang chờ xác nhận trong OpenAPI.

### Cần xác nhận với Gateway và IoT

Trong chế độ Gateway, `src/features/sensors/gateway.ts` tách các giả định tạm thời khỏi giao diện. Mọi URL dưới đây tính từ `VITE_API_BASE_URL`, dùng Bearer và nhận JSON có trường `data`. Cần xác nhận trên dịch vụ chạy thật trước khi đánh dấu hoàn tất tích hợp.

| GET | Dữ liệu Web dự kiến | Tình trạng ở mốc phát triển OSD-19 |
| --- | --- | --- |
| `/dashboard/farm` | `data.plots[]` có `id` ô thật, `code`, `name`, `farmerId`, `deviceStatus`, `virtualPlotId` | Đề xuất trong tài liệu nhóm. Chưa có schema. Danh sách ô có thể liên kết của người chơi không đại diện cho vườn được giao. |
| `/iot/plots/{plotId}/latest` | `data.physicalPlotId`, `data.virtualPlotId`, `data.readings[]` theo SensorReading | OpenAPI nháp 0.2.0 dùng ID ô ảo. [Tài liệu ánh xạ](../../services/iot-service/docs/plot-mapping.md) ghi nhận quyết định nghiệp vụ dùng ID ô thật. Cần xác nhận cách tra cứu cho nông dân khi ô thật chưa liên kết hoặc có nhiều ô ảo. |
| `/iot/plots/{plotId}/readings` | Bộ lọc `metric`, `from`, `to` ISO UTC và `bucket` lần lượt `1m`, `15m`, `1h`. Dữ liệu gồm hai ID như trên, `metric`, `readings[]` chứa `measuredAt`, `value`, `unit`. | Đề xuất, chờ chốt cấu trúc và cách tổng hợp. Web cần trọn chuỗi trong một phản hồi (tối đa 10.000 điểm). Có `nextCursor` sẽ chặn xuất một phần. |

- BE xác thực và kiểm tra quyền trên từng vườn. Xác nhận `deviceStatus` gồm `online`, `offline`, `error`, `disabled` và trạng thái chỉ số `live`, `stale`, `no_data` do máy chủ xác định. Web kiểm tra đơn vị, ID trả về, sắp xếp theo thời gian, giữ bản đầu khi trùng mốc trong một chuỗi và loại mốc ngoài phạm vi. Web kiểm tra giới hạn đo theo MQTT v1 trước khi hiển thị và xuất. Gateway cần trả một chuỗi đã xử lý theo từng vườn và chỉ số nếu có nhiều thiết bị cùng đo.
- Cần IoT ghi số đo vào TimescaleDB và Gateway trả dữ liệu cho tài khoản được phân công. Web không kết nối trực tiếp cơ sở dữ liệu hay thiết bị. Không dùng dữ liệu mô phỏng thay cho API bị lỗi. Nếu chỉ lịch sử chưa có, vẫn xem được số đo mới nhất.
- Để kiểm tra tích hợp, tắt mock, cấu hình URL Gateway, khởi động lại Vite và đăng nhập tài khoản thử do nhóm cấp. Đối chiếu một mốc thời gian và giá trị giữa phản hồi, biểu đồ và tệp. Thử thêm một vườn ngoài phạm vi để kiểm tra quyền phía máy chủ.

## OSD-26 · Chợ, giỏ hàng và đổi quà

### Thử nghiệm trong cùng một thẻ trình duyệt

1. Đăng nhập thử **Người chơi → Chợ nông sản**. Tìm theo tên cây hoặc người bán, chọn giá từ danh sách trên thẻ và thêm vào giỏ. Có thể mua từ nhiều người bán. Chỉnh số lượng, xóa dòng hoặc xác nhận thanh toán. Xem số dư, giao dịch và kho ảo trong **Đăng bán**.
2. Đăng một tin từ kho rồi mở **Tin của tôi** để gỡ. Chỉ số lượng chưa bán được hoàn kho. Mở **Đề nghị** để thử chấp nhận hoặc từ chối đề nghị có sẵn của MoonFarm. Từ gian hàng, gửi đề nghị cho người khác rồi rút khi còn chờ. Bản thử không có người mua thứ hai trực tuyến.
3. Chọn **Đổi nông sản → Đổi quà**, chọn số phần và bấm **Dùng thông tin mẫu**. Không nhập thông tin cá nhân thật. Số điện thoại, tên, địa chỉ và ghi chú chỉ ở bộ nhớ trang để kiểm tra luồng đổi vai trò. Tải lại trang xóa các trường này. Mã vận đơn và lý do từ chối cũng cần dùng dữ liệu giả.
4. Ghi lại mã đơn. Đăng xuất rồi đổi sang **Admin** hoặc **Nông dân → Đơn đổi thưởng**. Tìm đơn để duyệt, nhập mã vận đơn khi bàn giao hoặc từ chối kèm lý do. Nông dân chỉ được thao tác trên lô được phân công. Theo dõi trạng thái ở tài khoản Người chơi. Phản hồi đã nhận của người chơi không thay đổi trạng thái giao. Nông dân hoặc Admin xác nhận giao xong.
5. Thử hủy một đơn đang chờ hoặc từ chối một đơn khác. Kiểm tra điểm và số phần khả dụng đã được hoàn đúng một lần. **Admin → Cấu hình → Đặt lại chợ và đơn mẫu** khôi phục kịch bản ban đầu.

### Dữ liệu mẫu và phần tích hợp

- `src/features/market/model.ts` mô tả dữ liệu hiển thị và ý định từ người dùng. `src/mock/market.ts` mô phỏng xử lý một người chơi, áp dụng toàn bộ giỏ hoặc giữ nguyên khi có dòng lỗi. `src/mock/marketSession.ts` chỉ lưu bản mới sau khi kiểm tra phiên bản. Không dùng cơ chế đó để thay thế khóa, giao dịch cơ sở dữ liệu hay kiểm tra quyền trên máy chủ.
- Mẫu dùng mức phí bán 5%, tối đa 5 phần mỗi lần đổi và các sản phẩm đổi bằng Cronks. Cần nhận phí, giá, số dư, tồn, cấp, hạn mức theo tháng và chi phí vật phẩm từ Backend. Điểm, kho, mốc đơn hiển thị trong demo chỉ có giá trị trong thẻ thử.
- OpenAPI trên `develop` còn để `GET /market/listings`, `GET /products` và `GET /redemptions/me` ở trạng thái `tbd`. Gateway chưa có hợp đồng ghi tương ứng. Bản production giữ thông báo chờ kết nối. Khi nhóm chốt schema, sinh lại kiểu và ánh xạ phản hồi qua Gateway, không gửi số dư hoặc kết quả tính giá từ Web. Lệnh ghi cần khóa idempotency riêng cho mỗi ý định, giữ nguyên khi thử lại.
- Nhóm cần chốt cách thanh toán giỏ nhiều người bán, đề nghị giá hai chiều, phí, hết hạn, lịch sử, thông tin giao nhận, thẩm quyền theo lô và dữ liệu hoàn điểm. Mốc đóng gói đang là chi tiết của đơn đã duyệt trong demo. SQL có `packing` nhưng API chưa xác nhận enum này. Không tự gửi trạng thái lên máy chủ.
- Hình ảnh và tên người bán sử dụng lại dữ liệu mẫu. Màn chợ là thiết kế bổ sung theo phong cách Portal. Các màn đổi quà, theo dõi và duyệt đơn kế thừa giao diện P02–P08, A04, F10.

## Kiểm tra

Chạy trong thư mục Web.

```sh
npm run lint
npm run typecheck
npm test
VITE_ENABLE_MOCK=true npm run build
npm run preview
```

Vitest kiểm tra router trên jsdom, quy tắc truy cập, chuyển trạng thái đơn, dữ liệu biểu đồ, biểu mẫu, chu kỳ tải lại, phân quyền vườn, CSV/JSON và Gateway với phản hồi mô phỏng. Khi xem bản build hãy kiểm tra đăng nhập thử luôn bị tắt. Lệnh `npm run api:types` sinh lại `src/api/schema.d.ts` từ `../../contracts/openapi.yaml` khi hợp đồng trong repository thay đổi. Không sửa thủ công tệp sinh.
