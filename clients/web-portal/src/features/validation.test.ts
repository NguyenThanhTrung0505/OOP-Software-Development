import { describe, it, expect } from 'vitest'
import { getSeries } from '@/mock/series'
import { validateFields, type FormSpec } from './DataForm'

describe('Dữ liệu biểu đồ', () => {
  it('giữ số 0, đơn vị và mốc UTC+7 khi đổi khoảng', () => {
    const day = getSeries('day')
    const hour = getSeries('hour')
    expect(day.map((s) => s.latest)).toEqual([20, 81.6, 65.5, 0])
    expect(hour.map((s) => s.latest)).toEqual(day.map((s) => s.latest))
    expect(hour[3].summary).toEqual([0, 0, 0])
    expect(day[0].updated).toBe('23:52:00 · 13/12')
    expect(getSeries('day', true)[0].updated).toBe('18:52:00 · 12/12')
    expect(getSeries('fortnight')[2].latest).toBe(43)
  })
  it.each(['hour', 'day', 'week', 'fortnight'] as const)(
    'mốc tăng dần và không cắt dữ liệu %s',
    (range) => {
      for (const s of getSeries(range)) {
        expect(s.times).toHaveLength(s.values.length)
        expect(s.times.every((date, i) => !i || date > s.times[i - 1])).toBe(true)
        expect(s.summary[0]).toBeGreaterThanOrEqual(s.limits[0])
        expect(s.summary[2]).toBeLessThanOrEqual(s.limits[1])
        expect(s.label(s.cursor)).toBeTruthy()
      }
    },
  )
})
describe('Biểu mẫu', () => {
  const spec: FormSpec = {
    title: 'Phiếu',
    sub: '',
    fields: [
      { key: 'name', label: 'Tên' },
      { key: 'qty', label: 'Số lượng', type: 'number' },
      { key: 'email', label: 'Email', type: 'email' },
      { key: 'plot', label: 'Lô', options: ['A-01'] },
      { key: 'note', label: 'Ghi chú', optional: true },
    ],
  }
  it('báo lỗi đúng trường', () => {
    expect(Object.keys(validateFields(spec, { name: ' ', qty: '1.2', email: 'a@', plot: 'X' }))).toEqual(
      ['name', 'qty', 'email', 'plot'],
    )
    expect(
      validateFields(spec, { name: 'Hạt giống', qty: '10', email: 'a@b.vn', plot: 'A-01' }),
    ).toEqual({})
  })
})
