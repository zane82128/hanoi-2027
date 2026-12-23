import { integer, maxMoney, maxParticipants, validRate, type Expense, type Payment, type Rate, type Transfer } from './splitModels'

function rounded(numerator: bigint, denominator: bigint) {
  const result = Number((2n * numerator + denominator) / (2n * denominator))
  if (!integer(result,0,maxMoney)) throw new Error('INVALID_AMOUNT')
  return result
}
export function convertToTwd(amount: number, rate: Rate, scale: number) {
  if (!integer(amount,1) || !validRate(rate) || !integer(scale,0,3)) throw new Error('INVALID_AMOUNT')
  return rounded(BigInt(amount)*BigInt(rate.numerator), BigInt(rate.denominator)*10n**BigInt(scale))
}
export function convertFromTwd(amount: number, rate: Rate, scale: number) {
  if (!integer(amount) || !validRate(rate) || !integer(scale,0,3)) throw new Error('INVALID_AMOUNT')
  return rounded(BigInt(amount)*BigInt(rate.denominator)*10n**BigInt(scale), BigInt(rate.numerator))
}
export function equalShares(total: number, memberIds: string[]) {
  if (!integer(total) || memberIds.length < 1 || memberIds.length > maxParticipants || new Set(memberIds).size!==memberIds.length) throw new Error('INVALID_SHARES')
  const sorted = [...memberIds].sort(), base = Math.floor(total / memberIds.length), remainder = total % memberIds.length
  return memberIds.map(id => base + (sorted.indexOf(id) < remainder ? 1 : 0))
}
export function validateShares(total: number, ids: string[], shares: number[]) {
  return integer(total,1) && ids.length>0 && ids.length<=maxParticipants && ids.length===shares.length && new Set(ids).size===ids.length && shares.every(value=>integer(value)) && shares.reduce((sum,value)=>sum+value,0)===total
}
export function computeBalances(expenses: Expense[], payments: Payment[], members: string[]) {
  const balances = new Map(members.map(id=>[id,0]))
  const add = (id: string, amount: number) => {
    const next = (balances.get(id)??0)+amount
    if (!Number.isSafeInteger(next)) throw new Error('BALANCE_OVERFLOW')
    balances.set(id,next)
  }
  for (const expense of expenses) {
    if (expense.deletedAt) continue
    if (!validateShares(expense.amountTwd,expense.participantIds,expense.sharesTwd)) throw new Error('INVALID_SHARES')
    add(expense.payerId,expense.amountTwd)
    expense.participantIds.forEach((id,index)=>add(id,-expense.sharesTwd[index]))
  }
  for (const payment of payments) {
    if (payment.voidedAt) continue
    add(payment.fromMemberId,payment.amountTwd);add(payment.toMemberId,-payment.amountTwd)
  }
  return balances
}
function pair(entries: [string,number][]): Transfer[] {
  const debtors=entries.filter(([,value])=>value<0).map(([id,value])=>({id,amount:-value}))
  const creditors=entries.filter(([,value])=>value>0).map(([id,value])=>({id,amount:value}))
  const order=(a:{id:string;amount:number},b:{id:string;amount:number})=>b.amount-a.amount||a.id.localeCompare(b.id)
  debtors.sort(order);creditors.sort(order)
  const transfers: Transfer[]=[]
  let i=0,j=0
  while(i<debtors.length&&j<creditors.length){
    const from=debtors[i],to=creditors[j],amount=Math.min(from.amount,to.amount)
    transfers.push({fromMemberId:from.id,toMemberId:to.id,amountTwd:amount})
    from.amount-=amount;to.amount-=amount
    if(!from.amount)i++
    if(!to.amount)j++
  }
  return transfers
}
export function suggestTransfers(balances: Map<string,number>): {transfers:Transfer[];exact:boolean} {
  const entries=[...balances].filter(([,value])=>value!==0).sort(([a],[b])=>a.localeCompare(b))
  if(entries.some(([,v])=>!Number.isSafeInteger(v))||entries.reduce((sum,[,v])=>sum+v,0)!==0)throw new Error('UNBALANCED')
  if(!Number.isSafeInteger(entries.reduce((sum,[,value])=>sum+Math.max(0,value),0)))throw new Error('BALANCE_OVERFLOW')
  if(entries.length>16)return {transfers:pair(entries),exact:false}
  const size=1<<entries.length, sums=new Float64Array(size), groups=new Int8Array(size), previous=new Uint8Array(size)
  // A maximum partition into zero-sum groups minimizes the number of edges in a settlement.
  for(let mask=1;mask<size;mask++){
    const bit=mask&-mask,index=31-Math.clz32(bit)
    sums[mask]=sums[mask^bit]+entries[index][1]
    let best=-1
    for(let remaining=mask;remaining;remaining&=remaining-1){
      const candidate=remaining&-remaining,score=groups[mask^candidate]
      if(score>best){best=score;previous[mask]=31-Math.clz32(candidate)}
    }
    groups[mask]=best+(sums[mask]===0?1:0)
  }
  const transfers:Transfer[]=[];let group:[string,number][]=[]
  for(let mask=size-1;mask;){
    const index=previous[mask];group.push(entries[index]);mask^=1<<index
    if(sums[mask]===0){transfers.push(...pair(group));group=[]}
  }
  return {transfers,exact:true}
}
