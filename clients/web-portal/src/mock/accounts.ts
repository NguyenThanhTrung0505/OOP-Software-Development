import type { User } from '@/app/access'

export const accounts: User[] = [
  {
    id: 'sang',
    username: 'SangFarm',
    fullName: 'Thanh Sang',
    role: 'player',
    email: 'sangfarm@cronks.example',
    status: 'active',
  },
  {
    id: 'an',
    username: 'Minh An',
    fullName: 'Minh An',
    role: 'farmer',
    email: 'nongdan@cronks.example',
    status: 'active',
  },
  {
    id: 'qt',
    username: 'Admin Cronks',
    fullName: 'Quản trị viên',
    role: 'admin',
    email: 'admin@cronks.example',
    status: 'active',
  },
]
const sessionKey = 'cronks.demo.account'
export function restore() {
  const id = sessionStorage.getItem(sessionKey) ?? localStorage.getItem(sessionKey)
  return accounts.find((u) => u.id === id)
}
export function signIn(identifier: string, remember: boolean) {
  const account = accounts.find((u) => u.email === identifier.toLowerCase())
  if (!account) throw new Error('Hãy dùng địa chỉ tài khoản mẫu hiển thị trên thẻ đăng nhập.')
  signOut()
  const store = remember ? localStorage : sessionStorage
  store.setItem(sessionKey, account.id)
  return account
}
export function signOut() {
  sessionStorage.removeItem(sessionKey)
  localStorage.removeItem(sessionKey)
}
