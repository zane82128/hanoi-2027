import { useEffect, useRef, useState } from 'react'
import { signInEditor, subscribeEditor, type Editor } from '../../services/sharedItinerary'
import { acceptEditLink } from './tripCompanions'
import { tripLink } from './tripModels'
import { readInvitePreview } from './tripSharing'

export default function TripEditLinkLanding({id,token}:{id:string;token:string}) {
  const [account,setAccount]=useState<Editor|null>(null)
  const [ready,setReady]=useState(false)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [attempt,setAttempt]=useState(0)
  const [preview,setPreview] = useState<{title:string;inviter:string} | null>(null)
  const joining = useRef<{ key: string; promise: Promise<boolean> } | null>(null)
  useEffect(() => {
    let active = true
    void readInvitePreview(id, token).then(value => { if (active) setPreview(value) }).catch(() => {})
    return () => { active = false }
  }, [id, token])
  useEffect(()=>subscribeEditor(value=>{setAccount(value);setReady(true)},()=>{setReady(true);setError('無法確認登入狀態。')}),[])
  useEffect(()=>{
    if (!account?.allowed) return
    let active=true
    const key = [account.uid, id, token, attempt].join(':')
    if (joining.current?.key !== key) joining.current = { key, promise: acceptEditLink(id, token) }
    void joining.current.promise.then(joined => {
      if (!active) return
      if (joined) {
        try { sessionStorage.setItem('trip-joined:'+account.uid+':'+id, 'edit') } catch { /* Storage may be unavailable. */ }
      }
      window.location.replace(tripLink(id))
    }).catch(error=>{if(active)setError(error?.code==='unavailable'||error?.code==='deadline-exceeded'||error?.code==='aborted'?'無法連線，請再試一次。':'連結已失效，請向旅程擁有者索取新連結')})
    return ()=>{active=false}
  },[account,id,token,attempt])
  return <main className="shell planner-main companion-landing">
    <h1>{preview ? `加入「${preview.title}」` : '加入旅程'}</h1>
    {preview && <p>{preview.inviter} 邀請你成為編輯者，可以一起編輯行程。</p>}
    {error ? <p role="alert">{error}</p> : <p>{!ready || account?.allowed ? '正在確認連結…' : '使用 Google 登入後即可加入旅程。'}</p>}
    {ready && !account?.allowed && <button className="button" disabled={busy} onClick={async()=>{setBusy(true);setError('');try{await signInEditor()}catch{setError('Google 登入未完成，請再試一次。')}finally{setBusy(false)}}}>使用 Google 登入</button>}
    {account?.allowed && error && <button className="button" onClick={()=>{setError('');setAttempt(value=>value+1)}}>重試</button>}
    <a className="map" href="#trips">我的旅程</a>
  </main>
}
