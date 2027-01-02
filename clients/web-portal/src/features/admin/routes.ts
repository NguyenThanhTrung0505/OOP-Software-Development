export const adminPages = {
  '/admin': 'Tổng quan',
  '/admin/users': 'Người dùng',
  '/admin/wallets': 'Ví Cronks',
  '/admin/catalog': 'Cây trồng',
  '/admin/rewards': 'Luật đổi thưởng',
  '/admin/thresholds': 'Ngưỡng cảm biến',
  '/admin/devices': 'Thiết bị',
  '/admin/logs': 'Nhật ký',
  '/admin/settings': 'Cấu hình game',
  '/admin/reports': 'Báo cáo',
  '/admin/resources': 'Danh mục khác',
} as const
export type AdminPath = keyof typeof adminPages
export function isAdminPage(path: string): path is AdminPath {
  return Object.hasOwn(adminPages, path)
}
