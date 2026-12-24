# Cronks · Web Portal

OSD-13 thuộc OSD-5, W1–W2. React, TypeScript, Vite, React Router, Tailwind CSS, shadcn/ui (Button, Dialog và Sheet), biểu đồ SVG dùng d3-shape và phông Be Vietnam Pro đóng gói cục bộ.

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

Đăng xuất bằng biểu tượng ở góc trên bên phải. Chỉ mã tài khoản demo được ghi trong sessionStorage, hoặc localStorage khi chọn ghi nhớ. Đăng xuất xóa cả hai. Bộ đơn hư cấu giữ riêng trong sessionStorage của thẻ trình duyệt để thử chuyển vai trò. Các dòng thêm bằng biểu mẫu danh mục, người dùng, lô và kho chỉ tồn tại trên trang hiện tại. Tạo dòng người dùng không cấp tài khoản thật.

### Kịch bản hai phút

1. Dùng Người chơi xem nông trại, đổi nông sản và mở chi tiết CR-025. Nhập `/admin/users` để kiểm tra 403, trở về trang chủ và đăng xuất.
2. Trong cùng thẻ trình duyệt, dùng Admin vào Đơn đổi thưởng, chọn CR-025 rồi bấm Duyệt đơn.
3. Đổi sang Nông dân, tìm CR-025. Thử đóng gói và giao với mã vận đơn mẫu. Trong Cảm biến, chọn Độ ẩm đất, 1 giờ qua, phóng to và bấm Escape. Đăng xuất và thử nút Quay lại của trình duyệt.
4. Để chạy lại từ đầu, dùng Admin → Cấu hình → Đặt lại đơn mẫu.

## Bản đồ trang và quyền

| Phạm vi | Trang |
| --- | --- |
| Chung | `/` về trang đầu theo phiên hoặc `/login`. Khách mở trang riêng sẽ quay lại đích nội bộ sau xác thực nếu có quyền. |
| Người chơi | `/market`, `/market/rewards`, `/market/orders`, `/market/listings`, `/market/sensors`, `/market/help` |
| Nông dân và Admin | `/dashboard` chuyển sang `/dashboard/sensors`. Các trang chung khác là `/admin/physical-plots`, `/admin/products`, `/admin/redemptions`. |
| Riêng Nông dân | `/dashboard/help` |
| Riêng Admin | `/admin`, `/admin/users`, `/admin/catalog`, `/admin/settings`, `/admin/help` |

Quyền ở `src/app/access.ts` áp dụng cho trang và menu. Tài khoản chỉ hợp lệ với status active và role player, farmer hoặc admin. Ngoài quyền trả 403, thiếu trang trả 404. Các tham số như `?plot=A-01` và `?order=CR-022` chỉ chọn trong dữ liệu đã lọc. Backend vẫn phải kiểm tra quyền từng API và từng đối tượng. Với BrowserRouter, máy chủ tệp tĩnh cần trả index.html cho URL giao diện khi truy cập trực tiếp hoặc F5. Giữ nguyên đường dẫn tài nguyên và API.

## Chế độ Gateway và giới hạn

Đặt `VITE_ENABLE_MOCK=false` hoặc bỏ biến để tắt bản thử. Production loại tài khoản mẫu và các màn dùng dữ liệu giả ngay cả khi biến này là true. Ở chế độ thật, Web cung cấp đăng nhập, xác minh hồ sơ, điều hướng, trang hướng dẫn và đăng xuất. Các trang nghiệp vụ thông báo chờ kết nối. Không có cơ chế chuyển sang mock nếu API lỗi.

| Biến | Giá trị và ý nghĩa |
| --- | --- |
| `VITE_ENABLE_MOCK` | Chỉ `true` ở môi trường phát triển hoặc kiểm thử mới cho phép dùng dữ liệu mẫu. |
| `VITE_API_BASE_URL` | Mặc định `/api/v1` cùng origin. Ví dụ Gateway `http://localhost:8080/api/v1`, Prism `http://localhost:4010`. Không thêm tiền tố lần nữa. |
| `VITE_API_PROFILE` | `gateway` dùng `identifier` và `GET /auth/me` trả hồ sơ trong data. `openapi` dùng `login` và `GET /me` trả data.user theo bản nháp 0.2.0. |

- Biến VITE được công khai cho trình duyệt. Không đặt bí mật trong đó. Cần Gateway hoặc proxy cấu hình CORS và đường dẫn phù hợp. Prism chỉ kiểm tra cấu trúc.
- `src/api/client.ts` gọi `POST /auth/login`, xác minh phiên bằng hồ sơ và dùng Bearer. Token chỉ giữ trong bộ nhớ nên F5 ở chế độ thật cần đăng nhập lại. Khi 401, các request cùng dùng một lần refresh và thử lại tối đa một lần. Lần thử lại giữ Idempotency-Key của thao tác ghi. Đăng xuất hủy yêu cầu, xóa phiên và gửi refresh token để thu hồi. Không dò endpoint khác khi bị từ chối.
- Web đọc lỗi theo error.code, requestId hoặc request_id, header X-Request-Id và mã HTTP. Gateway hiện có thể chỉ trả statusCode, message. Cần thống nhất cấu trúc lỗi, hồ sơ, chính sách lưu phiên và xác thực hai lớp. Đăng ký, quên mật khẩu mới có giải thích, chưa nối quy trình email.
- `src/mock` chứa bộ mẫu có kiểm soát. Chưa tích hợp API vườn, cảm biến theo thời gian, phân công, kho, danh mục, cấu hình, báo cáo, chợ và đơn. Các schema listing, sản phẩm và đổi thưởng còn TBD. Dữ liệu hiện có của IoT chưa đủ cho chuỗi lịch sử và phạm vi nông dân. Cần xác nhận ID ô ảo và ô thật.
- Giá, điểm, giữ hàng, hạn mức, tiến độ và trạng thái dữ liệu cũ do máy chủ quyết định. Phản hồi P07 giữ nguyên shipping. Chỉ farmer hoặc admin mới xác nhận delivered. Đóng gói là chi tiết mô phỏng trên approved. Không thêm enum mới vào OpenAPI.
- CSV chỉ xuất dữ liệu mẫu theo phạm vi. Ảnh ô thật chỉ xem trước bằng URL tạm tại trình duyệt, chưa tải lên Cloudinary. Logo SVG tự dựng và ảnh WebP minh họa tạo mới có thể thay bằng tài sản chính thức của nhóm ở public.

## Kiểm tra

Chạy trong thư mục Web.

```sh
npm run lint
npm run typecheck
npm test
VITE_ENABLE_MOCK=true npm run build
npm run preview
```

Vitest kiểm tra router trên jsdom, quy tắc truy cập, chuyển trạng thái đơn, dữ liệu biểu đồ, biểu mẫu và Gateway với fetch mô phỏng. Khi xem bản build hãy kiểm tra đăng nhập thử luôn bị tắt. Lệnh `npm run api:types` sinh lại `src/api/schema.d.ts` từ `../../contracts/openapi.yaml` khi hợp đồng trong repository thay đổi. Không sửa thủ công tệp sinh.
