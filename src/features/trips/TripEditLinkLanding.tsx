import { useEffect, useState } from 'react'
import { signInEditor, subscribeEditor, type Editor } from '../../services/sharedItinerary'
import { acceptEditLink } from './tripCompanions'
import { tripLink } from './tripModels'

export default function TripEditLinkLanding({id,token}:{id:string;token:string}) {
  const [account,setAccount]=useState<Editor|null>(null)
  const [ready,setReady]=useState(false)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [attempt,setAttempt]=useState(0)
  useEffect(()=>subscribeEditor(value=>{setAccount(value);setReady(true)},()=>{setReady(true);setError('無法確認登入狀態。')}),[])
  useEffect(()=>{
    if (!account?.allowed) return
    let active=true
    void acceptEditLink(id,token).then(()=>{if(active)window.location.replace(tripLink(id))}).catch(error=>{if(active)setError(error?.code==='unavailable'||error?.code==='deadline-exceeded'||error?.code==='aborted'?'無法連線，請再試一次。':'連結已失效，請向旅程擁有者索取新連結')})
    return ()=>{active=false}
  },[account,id,token,attempt])
  return <main className="shell planner-main"><h1>加入旅程</h1>
    {error ? <p role="alert">{error}</p> : <p>{!ready || account?.allowed ? '正在確認連結…' : '使用 Google 登入後即可加入旅程。'}</p>}
    {ready && !account?.allowed && <button className="button" disabled={busy} onClick={async()=>{setBusy(true);setError('');try{await signInEditor()}catch{setError('Google 登入未完成，請再試一次。')}finally{setBusy(false)}}}>使用 Google 登入</button>}
    {account?.allowed && error && <button className="button" onClick={()=>{setError('');setAttempt(value=>value+1)}}>重試</button>}
    <a className="map" href="#trips">我的旅程</a>
  </main>
}
