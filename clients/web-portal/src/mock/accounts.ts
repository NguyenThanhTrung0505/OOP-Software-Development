import { accounts } from './identities'
import { readMarket } from './marketSession'
import type { Role, User } from '@/app/access'
export { accounts }
function current(account?: User) {
  if (!account) return
  let record
  try {
    record = readMarket().admin.users.find((u) => u.id === account.id)
  } catch {
    // Only the original demo administrator may enter to reset a damaged snapshot.
    if (account.role === 'admin') return account
    throw new Error('Dữ liệu mẫu bị lỗi. Hãy vào bằng Admin để đặt lại.')
  }
  if (!record || record.status !== 'active') return
  return {
    ...account,
    role: record.role as Role,
    fullName: record.name,
    assignedGarden: record.garden,
  }
}
const sessionKey = 'cronks.demo.account'
export function restore() {
  const id = sessionStorage.getItem(sessionKey) ?? localStorage.getItem(sessionKey)
  try {
    return current(accounts.find((u) => u.id === id))
  } catch {
    return undefined
  }
}
export function signIn(identifier: string, remember: boolean) {
  const account = accounts.find((u) => u.email === identifier.toLowerCase())
  if (!account) throw new Error('Hãy dùng địa chỉ tài khoản mẫu hiển thị trên thẻ đăng nhập.')
  const updated = current(account)
  if (!updated) throw new Error('Tài khoản mẫu đã bị khóa.')
  signOut()
  const store = remember ? localStorage : sessionStorage
  store.setItem(sessionKey, account.id)
  return updated
}
export function signOut() {
  sessionStorage.removeItem(sessionKey)
  localStorage.removeItem(sessionKey)
}
