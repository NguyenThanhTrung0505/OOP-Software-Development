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
