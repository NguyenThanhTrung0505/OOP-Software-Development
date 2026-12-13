## Mô tả thay đổi

- **Jira Ticket:** CRONKS-XXX
- **Phạm vi:** `api-gateway` / `core-market-service` / `iot-service` / `ai-merchant-service` / `clients` / `docs-latex`
- **Nội dung chính:**

## Checklist trước khi Merge

- [ ] Code đã chạy ổn định trên môi trường local (`docker compose up -d`).
- [ ] Nếu có sửa bảng/cột DB: đã cập nhật `db/database.sql` và kiểm tra khởi tạo sạch không lỗi.
- [ ] Nếu có thêm/sửa endpoint: đã cập nhật `contracts/openapi.yaml` và báo cho team Unity/Web.
- [ ] Tất cả pipeline trên GitHub Actions CI đều xanh.
