import { useId, useState } from 'react'
import { compressImage } from '../../shared/compressImage'
import { tripCoverSource, type Trip } from './tripModels'

export type TripSettingsValues = Pick<Trip, 'title' | 'destination' | 'startDate' | 'endDate' | 'coverImage' | 'coverUrl'>

export function TripSettingsFields({ value, change, preparingCover, setPreparingCover, creating = false, disabled = false }: {
  value: TripSettingsValues
  change: (changes: Partial<TripSettingsValues>) => void
  preparingCover: boolean
  setPreparingCover: (preparing: boolean) => void
  creating?: boolean
  disabled?: boolean
}) {
  const coverHeading = useId()
  const [coverError, setCoverError] = useState('')
  const coverPreview = tripCoverSource(value)

  async function prepareCover(file: File) {
    setPreparingCover(true)
    setCoverError('')
    try {
      const { mimeType, imageBase64 } = await compressImage(file, 96 * 1024)
      change({ coverImage: `data:${mimeType};base64,${imageBase64}`, coverUrl: undefined })
    } catch {
      setCoverError('無法處理這張圖片。請試試小於 25 MB 的 JPEG、PNG 或 WebP。')
    } finally {
      setPreparingCover(false)
    }
  }

  return <>
    <div className="form-grid">
      <label>旅程名稱 <small>（必填）</small>
        <input maxLength={100} value={value.title} onChange={event => change({ title: event.target.value })}
          required={creating} disabled={disabled} />
      </label>
      <label>目的地 <small>（選填）</small>
        <input maxLength={100} value={value.destination} onChange={event => change({ destination: event.target.value })} disabled={disabled} />
      </label>
      <label>出發日期 <small>（選填）</small>
        <input type="date" value={value.startDate} onChange={event => change({ startDate: event.target.value })} disabled={disabled} />
      </label>
      <label>結束日期 <small>（選填）</small>
        <input type="date" min={value.startDate || undefined} value={value.endDate ?? ''}
          onChange={event => change({ endDate: event.target.value || undefined })} disabled={disabled} />
      </label>
    </div>
    <section className="trip-cover-settings" aria-labelledby={coverHeading}>
      <h3 id={coverHeading}>旅程封面</h3>
      {coverPreview && <img src={coverPreview} alt="旅程封面預覽" referrerPolicy="no-referrer" />}
      <label>上傳封面圖片 <small>（選填）</small>
        <input type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif"
          disabled={disabled || preparingCover} onChange={event => {
            const file = event.currentTarget.files?.[0]
            event.currentTarget.value = ''
            if (file) void prepareCover(file)
          }} />
      </label>
      {coverPreview && <button className="map" type="button" disabled={disabled || preparingCover} onClick={() => {
        setCoverError('')
        change({ coverImage: undefined, coverUrl: undefined })
      }}>移除封面</button>}
      <small>未設定封面時，首頁會自動選圖。</small>
      {preparingCover && <p role="status">正在壓縮圖片…</p>}
      {coverError && <p role="alert">{coverError}</p>}
    </section>
  </>
}
