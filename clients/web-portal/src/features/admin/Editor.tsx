import { useState, useRef } from 'react'
import { ArrowRight } from 'lucide-react'
import { Modal } from '@/components/common'
import { Button } from '@/components/ui/button'
import {
  areas,
  balanceOf,
  changeAdmin,
  defaultBand,
  FieldError,
  fields,
  metrics,
  newValues,
  severity,
  type Area,
  type Metric,
  type Row,
  type Values,
} from '@/mock/admin'
import { type MarketState, coins } from '../market/model'
import type { User } from '@/app/access'
import { Changes } from './Audit'

export type Edit = { area: Area; row?: Row }
export function Editor({
  edit: { area, row },
  actor,
  state,
  close,
  save,
}: {
  edit: Edit
  actor: User
  state: MarketState
  close: () => void
  save: (next: MarketState) => void
}) {
  const [draft, setDraft] = useState<Values>(() =>
    row && area !== 'wallets' ? row : newValues(area, state.admin),
  )
  const [key] = useState(() => crypto.randomUUID())
  const [preview, review] = useState<MarketState>()
  const [error, report] = useState({ field: '', message: '' })
  const [sample, measure] = useState('')
  const done = useRef(false)
  const wallet = area === 'wallets' && row
  const band = area === 'thresholds'
  const [metric, unit] = band ? metrics[draft.metric as Metric] : metrics.temperature
  const sensor =
    band &&
    sample !== '' &&
    Number.isFinite(+sample) &&
    [draft.warnMin, draft.warnMax, draft.okMin, draft.okMax].every(Boolean) &&
    +draft.warnMin <= +draft.okMin &&
    +draft.okMin < +draft.okMax &&
    +draft.okMax <= +draft.warnMax
      ? severity({ ...draft, id: 'preview' }, +sample)
      : undefined
  const title = wallet
    ? 'Điều chỉnh điểm · ' + wallet.username
    : area === 'users'
      ? !row
        ? 'Thêm người dùng'
        : 'Chi tiết người dùng'
      : (row ? 'Chỉnh sửa · ' : 'Thêm mới · ') + areas[area]
  function submit() {
    if (done.current) return
    try {
      const next = changeAdmin(state, actor, { key, area, id: row?.id, values: draft })
      if (!preview) {
        review(next)
        report({ field: '', message: '' })
        return
      }
      done.current = true
      save(next)
      close()
    } catch (e) {
      done.current = false
      report({
        field: e instanceof FieldError ? e.field : '',
        message: e instanceof Error ? e.message : 'Không thể lưu dữ liệu mẫu.',
      })
    }
  }
  return (
    <Modal
      title={preview ? 'Xác nhận thay đổi' : title}
      sub={
        preview
          ? 'Thao tác sẽ được ghi vào nhật ký quản trị.'
          : 'Dữ liệu mẫu trong thẻ này. Chỉ dùng thông tin giả lập.'
      }
      onClose={close}
    >
      <form
        className="ad-editor"
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
        noValidate
      >
        {preview ? (
          <Changes entry={preview.admin.logs[0]} />
        ) : (
          <>
            <div className="ad-fields">
              {fields(area, state.admin, draft).map((f) => {
                const props = {
                  id: 'ad-' + f.key,
                  value: draft[f.key] ?? '',
                  disabled: !!row && f.fixed,
                  'aria-invalid': f.key === error.field,
                  'aria-describedby': error.field === f.key ? 'ad-error' : undefined,
                  onChange: (e: { target: { value: string } }) => {
                    const value = e.target.value
                    setDraft({
                      ...draft,
                      [f.key]: value,
                      ...(f.key === 'metric' ? defaultBand(value as Metric) : {}),
                      ...(f.key === 'role' && value === 'farmer' && !draft.garden
                        ? { garden: 'all' }
                        : {}),
                    })
                    report({ field: '', message: '' })
                  },
                }
                return (
                  <div key={f.key} className={['note', 'reason'].includes(f.key) ? 'ad-wide' : ''}>
                    <label htmlFor={props.id}>
                      {f.label}
                      {f.optional ? ' (tùy chọn)' : ''}
                    </label>
                    {f.options ? (
                      <select {...props}>
                        <option disabled value="">
                          Chọn {f.label.toLowerCase()}
                        </option>
                        {Object.entries(f.options).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        {...props}
                        type={f.min !== undefined ? 'number' : f.key === 'email' ? 'email' : 'text'}
                        min={f.min}
                        max={f.max}
                        step={f.decimal ? '0.01' : '1'}
                        maxLength={f.limit}
                        autoComplete="off"
                      />
                    )}
                    {error.field === f.key && (
                      <p role="alert" id="ad-error">
                        {error.message}
                      </p>
                    )}
                  </div>
                )
              })}
            </div>
            {wallet && (
              <div className="ad-balance">
                <span>
                  Trước điều chỉnh<b>{coins(balanceOf(state, wallet))}</b>
                </span>
                <ArrowRight />
                <span>
                  Sau điều chỉnh
                  <b>
                    {coins(
                      balanceOf(state, wallet) +
                        (draft.direction === 'add' ? 1 : -1) * Number(draft.amount || 0),
                    )}
                  </b>
                </span>
              </div>
            )}
            {band && (
              <div className="ad-hint">
                <label htmlFor="ad-sample">
                  Thử số đo · {metric} ({unit})
                </label>
                <input
                  id="ad-sample"
                  type="number"
                  step="any"
                  value={sample}
                  placeholder="Nhập số đo để kiểm tra"
                  onChange={(e) => measure(e.target.value)}
                />
                <p>
                  {sensor
                    ? { ok: 'Bình thường', warn: 'Cảnh báo', critical: 'Nguy hiểm' }[sensor]
                    : 'Ngoài hai cận cảnh báo là mức nguy hiểm.'}
                </p>
              </div>
            )}
            {area === 'users' && !row && (
              <p>Tài khoản tạo trong bản thử chỉ dùng để quản lý dữ liệu mẫu.</p>
            )}
          </>
        )}
        {error.message && !error.field && <p role="alert">{error.message}</p>}
        <div className="ad-actions">
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              if (preview) {
                review(undefined)
                report({ field: '', message: '' })
              } else close()
            }}
          >
            {preview ? 'Quay lại' : 'Hủy'}
          </Button>
          <Button type="submit">
            {preview ? (wallet ? 'Xác nhận điều chỉnh' : 'Xác nhận lưu') : 'Xem thay đổi'}
            {!preview && <ArrowRight />}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
