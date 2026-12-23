import { useState, type FormEvent } from 'react'
import { Modal } from '@/components/common'
import { Button } from '@/components/ui/button'
import { ImageDraft } from './ImageDraft'

export type Values = Record<string, string>
export type Field = {
  key: string
  label: string
  hint?: string
  options?: string[]
  optional?: boolean
  type?: 'number' | 'date' | 'email' | 'file'
  min?: number
  decimal?: boolean
}
export type FormSpec = {
  title: string
  sub: string
  fields: Field[]
  initial?: Values
  validate?: (v: Values) => Values
}
export function validateFields(spec: FormSpec, values: Values) {
  const errors: Values = {}
  for (const f of spec.fields) {
    const value = values[f.key]?.trim()
    if (!value) {
      if (!f.optional) errors[f.key] = 'Vui lòng điền trường này.'
      continue
    }
    if (f.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value))
      errors[f.key] = 'Email không hợp lệ.'
    if (
      f.type === 'number' &&
      (!Number.isFinite(Number(value)) ||
        Number(value) < (f.min ?? 1) ||
        (!f.decimal && !Number.isSafeInteger(Number(value))))
    )
      errors[f.key] = 'Nhập ' + (f.decimal ? 'số' : 'số nguyên') + ' từ ' + (f.min ?? 1) + '.'
    if (f.options && !f.options.includes(value)) errors[f.key] = 'Hãy chọn một giá trị trong danh sách.'
  }
  return { ...errors, ...spec.validate?.(values) }
}
export function DataForm({
  spec,
  onSave,
  onClose,
}: {
  spec: FormSpec
  onSave: (v: Values) => void
  onClose: () => void
}) {
  const [data, setData] = useState<Values>(spec.initial ?? {})
  const [errors, setErrors] = useState<Values>({})
  const [saving, setSaving] = useState(false)
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (saving) return
    const clean = Object.fromEntries(Object.entries(data).map(([k, v]) => [k, v.trim()]))
    const problems = validateFields(spec, clean)
    setErrors(problems)
    if (Object.keys(problems).length) {
      e.currentTarget.querySelector<HTMLElement>('[name="' + Object.keys(problems)[0] + '"]')?.focus()
      return
    }
    setSaving(true)
    onSave(clean)
    onClose()
  }
  function change(key: string, value: string) {
    const next = { ...data, [key]: value }
    if (key === 'role' && value !== 'Nông dân') delete next.assigned
    setData(next)
    setErrors({ ...errors, [key]: '' })
  }
  return (
    <Modal title={spec.title} sub={spec.sub} onClose={onClose}>
      <form noValidate onSubmit={submit}>
        <div className="form-grid">
          {spec.fields.map((f) => {
            const disabled = f.key === 'assigned' && data.role !== 'Nông dân'
            const props = {
              name: f.key,
              id: f.key,
              disabled,
              required: !f.optional,
              value: data[f.key] ?? '',
              'aria-invalid': !!errors[f.key],
              'aria-describedby': errors[f.key] ? f.key + '-error' : undefined,
            }
            return (
              <div key={f.key}>
                <label htmlFor={f.key}>
                  {f.label}
                  {!f.optional && ' *'}
                </label>
                {f.options ? (
                  <select {...props} onChange={(e) => change(f.key, e.target.value)}>
                    <option value="">{f.hint ?? 'Chọn thông tin'}</option>
                    {f.options.map((o) => (
                      <option key={o}>{o}</option>
                    ))}
                  </select>
                ) : f.type === 'file' ? (
                  <ImageDraft id={f.key} />
                ) : (
                  <input
                    {...props}
                    type={f.type ?? 'text'}
                    maxLength={160}
                    min={f.type === 'number' ? (f.min ?? 1) : undefined}
                    step={f.decimal ? '0.01' : undefined}
                    placeholder={f.hint ?? 'Nhập ' + f.label.toLowerCase()}
                    onChange={(e) => change(f.key, e.target.value)}
                  />
                )}
                {errors[f.key] && (
                  <small role="alert" id={f.key + '-error'}>
                    {errors[f.key]}
                  </small>
                )}
              </div>
            )
          })}
        </div>
        <footer className="actions">
          <p className="mr-auto text-sm">* Trường bắt buộc</p>
          <Button type="button" variant="outline" onClick={onClose}>
            Hủy
          </Button>
          <Button type="submit" disabled={saving}>
            Lưu thông tin
          </Button>
        </footer>
      </form>
    </Modal>
  )
}
