import { UserCircle } from 'lucide-react'
import { useState } from 'react'
import type { Participant } from './splitModels'
export function MemberAvatar({member}: {member?:Participant}) {
  const [failed,setFailed]=useState(false)
  return <span className="split-avatar">{member?.photo&&!failed?<img src={member.photo} alt="" referrerPolicy="no-referrer" onError={()=>setFailed(true)}/>:member?.name?<span>{[...member.name][0]}</span>:<UserCircle size={23}/>}</span>
}
export function balanceLabel(amount:number){return amount>0?'應收':amount<0?'應付':'已平衡'}
