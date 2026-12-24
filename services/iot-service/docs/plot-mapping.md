# Ánh xạ ô đất ảo-thật

Các bảng đã có trong `db/database.sql`, OSD-10 không thêm bảng hay cột nào.

```
virtual_plots.physical_plot_id ──N:1──> physical_plots.id <──N:1── iot_devices.physical_plot_id
        (NULL = ô thường)                                            (NULL = thiết bị chưa gắn ô)
```

- Nhiều ô ảo, kể cả của cùng người chơi, được chung một ô thật.
- Số đo gắn với ô thật qua thiết bị. `physical_plot_id` được chép vào từng dòng `sensor_readings`, nên chuyển thiết bị sang ô khác không làm đổi lịch sử.
- Harvest và clear giữ nguyên link. Tắt `allow_virtual_link` chỉ chặn link mới.

## Link và unlink

DB không tự chặn link sai, nên service xử lý `/game/plots/{plotId}/link-iot` phải dùng câu lệnh có đủ điều kiện dưới đây. `rowCount = 0` nghĩa là không được phép; đọc lại ô để chọn mã lỗi (`PLOT_NOT_READY`, không phải chủ ô, ô thật không cho link).

Link, tham số `virtual_plot_id, user_id, physical_plot_id`:

```sql
UPDATE cronks_core.virtual_plots v
SET physical_plot_id = p.id
FROM cronks_core.physical_plots p
WHERE v.id = $1 AND v.user_id = $2 AND v.status = 'empty'
  AND p.id = $3 AND p.status = 'active' AND p.allow_virtual_link
```

Unlink, tham số `virtual_plot_id, user_id`:

```sql
UPDATE cronks_core.virtual_plots
SET physical_plot_id = NULL
WHERE id = $1 AND user_id = $2 AND status = 'empty'
```

Khi gieo hạt, service còn phải kiểm tra giống cây khớp `crop_batches` đang `growing` của ô thật.

## Cần nhóm chốt

`GET /iot/plots/{plotId}/latest`: `contracts/openapi.yaml` ghi `plotId` là **ô ảo**, còn quyết định DEC-20261216-04 trong tài liệu phân tích yêu cầu ghi là **ô thật**.
