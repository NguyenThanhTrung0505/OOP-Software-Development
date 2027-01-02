-- OSD-18: tài khoản thử nghiệm cho máy dev, chạy lại nhiều lần được. KHÔNG dùng cho production.
-- Đăng nhập: player_dev / Cronks@123. Chạy sau database_data.sql và npm run seed:mock.
BEGIN;

INSERT INTO cronks_core.users (username, email, email_verified_at, password_hash, role, status, full_name)
VALUES ('player_dev', 'player_dev@cronks.local', now(), '$2b$10$4WouAVzFXc/YDEREAJVzfeTHAOWYvjGSWwrAEPvGXATLi8IG30VDK', 'player', 'active', 'Nông Dân Dev')
ON CONFLICT DO NOTHING;

INSERT INTO cronks_core.player_profiles (user_id, display_name, level)
SELECT id, 'Nông Dân Dev', 3 FROM cronks_core.users WHERE username = 'player_dev'
ON CONFLICT DO NOTHING;

-- Ba ô đầu nối với ba ô thật của bộ giả lập cảm biến.
INSERT INTO cronks_core.virtual_plots (user_id, slot_index, physical_plot_id)
SELECT u.id, s.slot, p.id
FROM cronks_core.users u
CROSS JOIN (VALUES (0, 'PLOT-A1'), (1, 'PLOT-A2'), (2, 'PLOT-B1'), (3, NULL), (4, NULL), (5, NULL)) AS s(slot, code)
LEFT JOIN cronks_core.physical_plots p ON p.code = s.code
WHERE u.username = 'player_dev'
ON CONFLICT (user_id, slot_index) DO NOTHING;

-- Lô đang trồng ở hai ô thật để có ngưỡng cảnh báo. PLOT-B1 để trống để thử trường hợp chưa đánh giá.
INSERT INTO cronks_core.crop_batches (physical_plot_id, crop_id, batch_code, planting_date, status)
SELECT p.id, b.crop_id, b.code, current_date, 'growing'
FROM (VALUES ('PLOT-A1', 1, 'DEV-A1'), ('PLOT-A2', 2, 'DEV-A2')) AS b(plot, crop_id, code)
JOIN cronks_core.physical_plots p ON p.code = b.plot
ON CONFLICT DO NOTHING;

INSERT INTO cronks_core.player_inventory (user_id, kind, crop_id, quantity)
SELECT u.id, 'seed', c.id, 10
FROM cronks_core.users u CROSS JOIN cronks_core.crop_catalog c
WHERE u.username = 'player_dev' AND c.unlock_level = 1
ON CONFLICT DO NOTHING;

COMMIT;
