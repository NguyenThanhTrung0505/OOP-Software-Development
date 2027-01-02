# Cronks Web · Quản trị OSD-35

Trang quản trị dành cho tài khoản Admin đang hoạt động. Người chơi và Nông dân không vào được nhóm trang quản trị bằng URL trực tiếp. Các màn nghiệp vụ dùng chung với Nông dân vẫn giữ quyền theo vườn.

## Kết nối đăng nhập OSD-71 với Admin

Dùng Node.js 24 trong `clients/web-portal`. Khởi động Gateway tương thích với OSD-71 theo [hướng dẫn Web](README.md). Giữ cùng nguồn cho cookie Google. Chạy các lệnh sau trong PowerShell.

```powershell
npm ci
$env:VITE_API_BASE_URL = '/api/v1'
$env:CRONKS_GATEWAY = 'http://localhost:3000'
npm run dev -- --mode integration --host localhost --port 5173 --strictPort
```

1. Mở http://localhost:5173/login, chọn **Quản trị** hoặc truy cập trực tiếp `/admin/users`. Dùng email và mật khẩu Cronks hoặc **Đăng nhập bằng Google**. Web lấy vai trò và trạng thái từ `GET /auth/me`. Đăng nhập thành công sẽ đưa Admin về đúng đường dẫn yêu cầu.
2. Đăng ký từ trang đăng nhập chung. Xác minh OTP để kích hoạt tài khoản người chơi. OTP cũng dùng để đặt lại mật khẩu Cronks của tài khoản đủ điều kiện. Đây không phải bước xác thực thứ hai khi đăng nhập. Đăng ký, nút Quản trị và địa chỉ Gmail đều không cấp quyền Admin.
3. Ở chế độ **Gateway**, mở **Người dùng → Tạo tài khoản**. Web kiểm tra lại người đang đăng nhập, sau đó gọi `POST /auth/admin/register` khi xác nhận. Chỉ tạo tài khoản trên hệ thống được phép. Bảng hiển thị những tài khoản vừa tạo trong lần mở trang này. Đăng xuất sẽ hủy phiên trên Web và gọi API đăng xuất của loại phiên tương ứng.
4. Khi phát triển với `--mode integration`, Admin đã đăng nhập có thể chọn **Dữ liệu mẫu** để thử các chức năng bên dưới. Thay đổi chỉ ở bộ nhớ của phiên quản trị, tách khỏi Gateway. Chọn lại **Gateway** để tiếp tục với máy chủ. Tải lại trang hoặc đăng xuất sẽ bỏ dữ liệu thử và cần đăng nhập lại.

Trên `develop` tại `038c083`, Gateway chưa có hai API `POST /auth/web/refresh` và `POST /auth/web/logout` của phiên Google. Cần Gateway tương thích và dịch vụ gửi thư để kiểm tra Google và nhận OTP. Web hỗ trợ đọc `GET /catalog/crops` theo OpenAPI, nhưng Gateway ở phiên bản này trả 404 cho đường dẫn đó. Các chức năng chưa có API hiển thị trạng thái chờ. Web không tự đổi nguồn khi API lỗi. Bản build production loại phần mô phỏng. Máy chủ phải kiểm tra quyền từng thao tác, số dư, tính duy nhất và nhật ký.

## Chạy độc lập với tài khoản mẫu

Khi không có Gateway, chạy `npm ci` nếu chưa cài thư viện, sau đó chạy lệnh sau.

```powershell
npm run dev -- --mode demo --host localhost --port 5275 --strictPort
```

Mở http://localhost:5275/login, chọn **Admin → Đăng nhập thử**. Không cần Docker, Gmail hoặc tài khoản thật. Mỗi thẻ có dữ liệu mẫu riêng. Chỉ dùng thông tin giả lập. Thử đổi vai trò đăng nhập trong cùng thẻ ở chế độ này.

## Chức năng trên dữ liệu mẫu

- **Tổng quan** có số liệu theo trạng thái hiện tại của bản thử, lịch sử hoạt động game dùng chuỗi ví dụ của báo cáo nhóm.
- **Người dùng** cho phép tìm, lọc, sửa vai trò, giao vườn và khóa tài khoản. Tài khoản đang đăng nhập không thể tự đổi quyền. Ba tài khoản đăng nhập mẫu nhận thay đổi khi đăng nhập lại. Thêm dòng mẫu chỉ tạo hồ sơ để quản lý.
- **Ví Cronks** yêu cầu lý do và xác nhận số dư trước và sau. Thử cộng 50 cho SangFarm. Trong chế độ demo độc lập, đăng xuất rồi vào Người chơi trong cùng thẻ để kiểm tra số dư. Chợ, giỏ và kho ảo mẫu gắn với SangFarm.
- **Cây trồng** quản lý mã, loại, chu kỳ, giá, sản lượng, cấp mở và trạng thái. Mục Danh mục khác giữ các biểu mẫu cũ của nhóm. Các biểu mẫu cũ chỉ lưu trong lần mở trang.
- **Luật đổi thưởng** áp dụng cho ba nông sản có kho mẫu. Mỗi nông sản có tối đa một luật hoạt động. Kiểm tra điểm, nông sản ảo, cấp tối thiểu, số phần mỗi đơn và số lượt mỗi tháng theo giờ Việt Nam. Hủy hoặc từ chối đơn trả lại đúng tài sản đã giữ. Chỉ đơn có ngày tạo tham gia đếm lượt trong tháng.
- **Cấu hình game** áp dụng phí sàn cho lần bán mới, điểm khởi tạo cho hồ sơ mới và tuổi số đo cho dữ liệu mô phỏng. Tùy chọn đồng bộ vườn chỉ được lưu trong bản thử. Chọn đặt lại và xác nhận để khôi phục dữ liệu quản trị, chợ và đơn mẫu của thẻ.
- **Ngưỡng cảm biến** hỗ trợ sáu chỉ số theo cây. Với nhiệt độ mặc định của cà chua, 25 °C là bình thường, 33 °C là cảnh báo và 39 °C là nguy hiểm. Kiểm tra số đo trực tiếp trong biểu mẫu. Trang Cảm biến mẫu dùng bốn chỉ số có chuỗi mô phỏng.
- **Thiết bị** gán tối đa một thiết bị cho mỗi khu. Bỏ liên kết hoặc tắt thiết bị để kiểm tra màn hình không có dữ liệu. Không phát lệnh tới thiết bị vật lý.
- **Nhật ký** lưu người thực hiện, thời điểm, thay đổi và lý do. Tìm theo từ khóa, nhóm, thời gian hoặc người thực hiện và xuất kết quả ra CSV. Đây là nhật ký thử trong thẻ trình duyệt.

## Kiểm tra

```powershell
npm run lint
npm test
npm run build
```

Lệnh build gồm kiểm tra TypeScript. Thử cả hai kích thước máy tính và điện thoại, đăng xuất rồi đổi tài khoản trong cùng thẻ, đối chiếu log sau khi xác nhận. Hủy ở bước xem trước phải giữ nguyên dữ liệu. Thử mở `/admin/wallets` bằng Người chơi để kiểm tra trang 403.
