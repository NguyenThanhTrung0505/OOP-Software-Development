import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'

export function ImageDraft({ id }: { id: string }) {
  const [url, setUrl] = useState('')
  const [error, setError] = useState('')
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url)
    },
    [url],
  )
  return (
    <div className="space-y-2">
      <input
        type="file"
        id={id}
        accept="image/png,image/jpeg,image/webp"
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (!file) return
          const valid = ['image/png', 'image/jpeg', 'image/webp'].includes(file.type)
          setError(valid ? '' : 'Chọn ảnh PNG, JPEG hoặc WebP.')
          setUrl(valid ? URL.createObjectURL(file) : '')
        }}
      />
      {error && <p role="alert">{error}</p>}
      {url && (
        <>
          <img
            className="rounded-xl max-h-56"
            src={url}
            alt="Ảnh xem trước"
            onError={() => setError('Không đọc được ảnh.')}
          />
          <Button
            variant="outline"
            type="button"
            onClick={() => {
              setUrl('')
              setError('')
              ;(document.getElementById(id) as HTMLInputElement).value = ''
            }}
          >
            Xóa ảnh nháp
          </Button>
        </>
      )}
      <p className="text-xs">Chỉ xem trước trong trình duyệt. Ảnh sẽ không được tải lên.</p>
    </div>
  )
}
