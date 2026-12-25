import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/api/client'
import { accounts } from '@/mock/accounts'
import { demoSource } from '@/mock/sensors'
import { gatewaySource, parseHistory, parseLatest, scope } from './gateway'
import { seriesFor, timeWindow, type Garden, type Query, type Sample } from './model'
import { report } from './report'

const [player, farmer, admin] = accounts
const garden: Garden = {
  id: 'physical-1',
  virtualPlotId: 'virtual-7',
  code: 'A-01',
  farmerId: farmer.id,
  name: 'Đồi chè, "Cầu Đất"',
  deviceStatus: 'offline',
}
const other = { ...garden, id: 'physical-2', farmerId: 'someone-else' }
const query: Query = { metric: 'light', period: 'hour', plot: garden.id }
const time = Date.parse('2026-12-13T16:52:00Z')
const window = timeWindow('hour', time)
const first = { value: 3, measuredAt: window.from, unit: 'lux' }
const last = { value: 0, measuredAt: window.to, unit: 'lux' }
const data = {
  physicalPlotId: garden.id,
  virtualPlotId: garden.virtualPlotId,
  metric: 'light',
  readings: [first, last],
}
const live = { ...data, readings: [{ ...last, metric: 'light', availability: 'live' }] }
const signal = new AbortController().signal
afterEach(() => {
  vi.restoreAllMocks()
})

describe('Danh sách vườn và API từ Gateway', () => {
  it('lọc theo tài khoản trước khi tải dữ liệu', async () => {
    const list = { plots: [garden, other] }
    expect(scope(list, farmer)).toEqual([garden])
    expect(scope(list, admin)).toHaveLength(2)
    const get = vi.fn().mockResolvedValue(list)
    const source = gatewaySource({ get })
    await expect(source(player, query, signal)).rejects.toMatchObject({ status: 403 })
    expect(get).not.toHaveBeenCalled()
    const result = await source(farmer, { ...query, plot: other.id }, signal)
    expect(result.sample).toBeUndefined()
    expect(get).toHaveBeenCalledTimes(1)
  })
  it('không đoán ID khi vườn chưa được ánh xạ', async () => {
    const get = vi.fn().mockResolvedValue({ plots: [{ ...garden, virtualPlotId: null }] })
    const result = await gatewaySource({ get })(farmer, query, signal)
    expect(result.sample?.historyError).toContain('mã liên kết')
    expect(result.gardens).toHaveLength(1)
    expect(get).toHaveBeenCalledTimes(1)
  })
  it('truyền đúng bộ lọc UTC, dùng ID ô ảo và giữ 0 lux', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(time)
    const get = vi
      .fn()
      .mockResolvedValueOnce({ plots: [garden] })
      .mockResolvedValueOnce(live)
      .mockResolvedValueOnce(data)
    const result = await gatewaySource({ get })(farmer, query, signal)
    expect(get).toHaveBeenNthCalledWith(1, '/dashboard/farm', signal)
    expect(get).toHaveBeenNthCalledWith(2, '/iot/plots/virtual-7/latest', signal)
    const url = new URL(get.mock.calls[2][0], 'https://test.invalid')
    expect(url.pathname).toBe('/iot/plots/virtual-7/readings')
    expect(Object.fromEntries(url.searchParams)).toEqual({ ...window, metric: 'light', bucket: '1m' })
    expect(result.sample?.points.at(-1)?.value).toBe(0)
    expect(result.sample?.latest[0]).toMatchObject({ availability: 'live', value: 0 })
  })
  it('sắp xếp, loại trùng và loại mẫu ngoài khoảng', () => {
    const points = parseHistory(
      {
        ...data,
        readings: [last, first, { ...first, value: 4 }, { ...last, measuredAt: '2026-12-13T16:53:00Z' }],
      },
      garden,
      'light',
      window,
    )
    expect(points.map((p) => p.value)).toEqual([3, 0])
  })
  it.each(['plot', 'latest', 'history', 'reading'])(
    'giữ nhãn mô phỏng khi Gateway đánh dấu ở %s',
    async (level) => {
      vi.spyOn(Date, 'now').mockReturnValue(time)
      const get = vi
        .fn()
        .mockResolvedValueOnce({ plots: [{ ...garden, simulated: level === 'plot' }] })
        .mockResolvedValueOnce({ ...live, simulated: level === 'latest' })
        .mockResolvedValueOnce({
          ...data,
          simulated: level === 'history',
          readings: [first, { ...last, simulated: level === 'reading' }],
        })
      const { sample } = await gatewaySource({ get })(farmer, query, signal)
      expect(sample?.source).toBe('gateway_simulated')
      const file = report(farmer, sample!, 'json')
      expect(JSON.parse(file.text).source).toBe('gateway_simulated')
      expect(file.filename).toContain('gateway_simulated')
      expect(report(farmer, sample!, 'csv').text).toContain('"gateway_simulated"')
    },
  )
  it('phân biệt thiết bị online với số đo cũ, chấp nhận đơn vị C theo OSD-10', () => {
    const online = { ...garden, deviceStatus: 'online' as const }
    const values = parseLatest(
      {
        ...live,
        readings: [{ ...first, metric: 'temperature', availability: 'stale', unit: 'C', value: -10 }],
      },
      online,
    )
    expect(values[0]).toMatchObject({ availability: 'stale', value: -10 })
  })
  it.each([
    ['light', -1, 'lux'],
    ['humidity', 101, '%'],
    ['ph', 14.1, 'pH'],
    ['temperature', 61, 'C'],
    ['ec', 21, 'mS/cm'],
    ['soil_moisture', -1, '%'],
  ])('từ chối số đo %s ngoài khoảng MQTT v1', (metric, value, unit) => {
    expect(() =>
      parseLatest(
        { ...live, readings: [{ ...first, metric, availability: 'live', value, unit }] },
        garden,
      ),
    ).toThrow()
  })
  it('từ chối kết quả trả nhầm vườn hay đơn vị', () => {
    expect(() => parseLatest(live, other)).toThrow(ApiError)
    expect(() => parseHistory({ ...data, metric: 'temperature' }, garden, 'light', window)).toThrow()
    expect(() =>
      parseHistory({ ...data, readings: [{ ...last, unit: 'C' }] }, garden, 'light', window),
    ).toThrow()
    expect(() => parseHistory({ ...data, nextCursor: 'next' }, garden, 'light', window)).toThrow()
  })
  it('giữ trạng thái từng chỉ số khi chưa có lịch sử', async () => {
    const mixed = {
      ...live,
      readings: [
        ...live.readings,
        { metric: 'ph', availability: 'no_data' },
        { metric: 'ec', availability: 'stale', measuredAt: window.from, value: 1, unit: 'mS/cm' },
      ],
    }
    const get = vi
      .fn()
      .mockResolvedValueOnce({ plots: [garden] })
      .mockResolvedValueOnce(mixed)
      .mockRejectedValueOnce(new ApiError(404))
    const { sample } = await gatewaySource({ get })(farmer, query, signal)
    expect(sample?.latest.map((s) => s.availability)).toEqual(['live', 'no_data', 'stale'])
    expect(sample?.historyError).toContain('lịch sử')
    expect(sample?.points).toHaveLength(0)
  })
  it.each([401, 403, 429])('không thay thế lỗi HTTP %s bằng số liệu mẫu', async (status) => {
    const get = vi
      .fn()
      .mockResolvedValueOnce({ plots: [garden] })
      .mockResolvedValueOnce(live)
      .mockRejectedValueOnce(new ApiError(status))
    await expect(gatewaySource({ get })(farmer, query, signal)).rejects.toMatchObject({ status })
  })
})
describe('Biểu đồ theo thời gian và tệp xuất', () => {
  const sample: Sample = {
    source: 'gateway',
    ...query,
    ...window,
    garden,
    latest: parseLatest(live, garden),
    points: parseHistory(data, garden, 'light', window),
  }
  it('biểu đồ 1 điểm và đường bằng 0 không chia cho 0', () => {
    const s = seriesFor('light', 'hour', [last])!
    expect(s.limits[1]).toBeGreaterThan(s.limits[0])
    expect(s.summary).toEqual([0, 0, 0])
    expect(s.label(0)).toContain('23:52:00')
    expect(seriesFor('light', 'hour', [])).toBeUndefined()
  })
  it('xuất JSON đúng số và UTC, loại thông tin phân công và định danh riêng', () => {
    const file = report(farmer, sample, 'json')
    const result = JSON.parse(file.text)
    expect(result.readings).toEqual(sample.points)
    expect(result.timezone).toBe('UTC')
    expect(result.source).toBe('gateway')
    expect(result.garden).not.toHaveProperty('farmerId')
    expect(file.filename).toContain('A-01-light-hour')
  })
  it('CSV có BOM, dấu nháy kép, giá trị 0, chống công thức bảng tính', () => {
    const file = report(
      farmer,
      { ...sample, source: 'demo', garden: { ...garden, code: ' =SUM(1,2)' } },
      'csv',
    )
    expect(file.text.charCodeAt(0)).toBe(0xfeff)
    expect(file.text).toContain('"Đồi chè, ""Cầu Đất"""')
    expect(file.text).toContain("' =SUM(1,2)")
    expect(file.text).toContain(',0\r\n')
  })
  it('không xuất chuỗi rỗng hoặc dữ liệu ngoài phạm vi', () => {
    expect(() => report(farmer, { ...sample, points: [] }, 'csv')).toThrow()
    expect(() => report(player, sample, 'json')).toThrow()
    expect(() => report(farmer, { ...sample, garden: other }, 'csv')).toThrow()
  })
  it('mô phỏng thay đổi số đo trực tuyến, giữ nguyên lần đo cũ, ô chưa có dữ liệu vẫn trống', async () => {
    const now = Date.now()
    const clock = vi.spyOn(Date, 'now').mockReturnValue(now)
    const read = async (plot: string) =>
      (await demoSource(farmer, { ...query, plot, metric: 'temperature' }, signal)).sample!
    const a = await read('A-01'),
      b = await read('B-02')
    clock.mockReturnValue(now + 15000)
    expect((await read('A-01')).latest[0]).not.toEqual(a.latest[0])
    expect((await read('B-02')).latest[0]).toEqual(b.latest[0])
    expect((await read('C-03')).points).toHaveLength(0)
  })
})
