import { confirmAction } from '../../shared/confirmAction'
import { useEffect, useState } from 'react'
import { Copy } from 'lucide-react'
import { backfillInvitePreview, changeShareSettings, watchShareSettings } from './tripSharing'
import { shareUrl, type TripShareSettings } from './tripSharingModels'
import { tripShareLink, type Trip } from './tripModels'
import { TripMemberRoster } from './TripMembers'
import type { TripNicknames } from './tripCompanions'
import type { Editor } from '../../services/sharedItinerary'
import './tripSharing.css'

function LinkRow({ label, description, url, children, masked = false }: { label:string;description:string;url:string;children:React.ReactNode;masked?:boolean }) {
  const [copied,setCopied]=useState(false)
  const [revealed,setRevealed]=useState(false)
  return <section className="sharing-link-row">
    <h3>{label}</h3><p>{description}</p>
    <div className="companion-link">
      <input aria-label={label} value={masked && !revealed && url ? '••••••••••••' : url} placeholder="連結已關閉" readOnly onFocus={event=>event.target.select()}/>
      <button className="icon-button" type="button" aria-label={`複製${label}`} disabled={!url} onClick={async event=>{
        const input=event.currentTarget.parentElement?.querySelector('input')
        try { await navigator.clipboard.writeText(url);setCopied(true) } catch {
          setRevealed(true)
          requestAnimationFrame(() => { input?.focus();input?.select() })
        }
      }}><Copy size={18}/></button>
    </div>
    {masked && url && <button type="button" className="map" onClick={() => setRevealed(value => !value)}>{revealed ? '隱藏編輯連結' : '顯示編輯連結'}</button>}
    {copied && <p role="status">已複製{label}</p>}
    {children}
  </section>
}

export default function TripSharingSettings({ trip, account, nicknames }: {trip:Trip;account:Editor;nicknames:TripNicknames}) {
  const [settings,setSettings]=useState<TripShareSettings|null|undefined>()
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const owner = account.allowed && account.uid === trip.owner
  useEffect(() => {
    if (owner) return watchShareSettings(trip.id, setSettings, () => {
      setSettings(undefined)
      setError('無法讀取分享設定。')
    })
  }, [trip.id, owner])
  useEffect(() => {
    if (owner && settings?.editLinkToken) void backfillInvitePreview(trip, settings.editLinkToken).catch(() => {})
  }, [owner, settings?.editLinkToken, trip.id, trip.title])
  async function action(value:Parameters<typeof changeShareSettings>[1]) {
    if(!owner || busy)return
    setBusy(true);setError('')
    try{await changeShareSettings(trip.id,value)}catch{setError('操作未完成，請確認網路後重試。')}finally{setBusy(false)}
  }
  if (!owner) return null
  return <section className="trip-sharing-settings" aria-label="分享與權限" id="trip-sharing" tabIndex={-1}>
    <h2>分享與權限</h2>
    {settings ? <>
      {settings.migrationNoticeSeenAt === null && <div className="sharing-migration-note"><p>舊公開連結已改為唯讀。請使用新的編輯連結邀請旅伴，既有具名成員權限不變。</p><button type="button" className="map" disabled={busy} onClick={()=>void action('dismissNotice')}>我知道了</button></div>}
      <LinkRow key={'view:'+settings.viewLinkToken} label="查看連結" description="點進來直接查看，不用登入" url={settings.viewLinkToken ? (settings.viewLinkToken===trip.id ? tripShareLink(trip.id) : shareUrl(trip.id,'view',settings.viewLinkToken)) : ''}>
        <label className="sharing-toggle"><input type="checkbox" checked={!!settings.viewLinkToken} disabled={busy} onChange={event=>void action(event.target.checked?'enableView':'disableView')}/>開啟查看連結</label>
      </LinkRow>
      <LinkRow key={'edit:'+settings.editLinkToken} label="編輯連結" description="點進來登入 Google 後成為編輯者" url={shareUrl(trip.id,'edit',settings.editLinkToken)} masked>
        <button type="button" className="map" disabled={busy} onClick={async()=>{if(await confirmAction('重設後舊編輯連結將失效，已加入的成員不受影響。確定重設？'))void action('rotateEdit')}}>重設連結</button>
      </LinkRow>
    </> : <p role="status">{settings===null?'分享設定正在等候遷移。':'正在讀取分享設定…'}</p>}
    <h3>成員清單</h3>
    <TripMemberRoster trip={trip} account={account} owner nicknames={nicknames} />
    {error && <p role="alert">{error}</p>}
  </section>
}
