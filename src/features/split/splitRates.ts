import { parseRate, type Rate } from './splitModels'
export async function fetchRate(currency:string, signal:AbortSignal):Promise<Rate>{
  if(!/^[A-Z]{3}$/.test(currency))throw new Error('INVALID_CURRENCY')
  const response=await fetch(`https://open.er-api.com/v6/latest/${currency}`,{signal})
  if(!response.ok)throw new Error('RATE_UNAVAILABLE')
  const result=await response.json() as {result?:string;rates?:Record<string,number>;time_last_update_unix?:number}
  const value=result.rates?.TWD
  if(result.result!=='success'||typeof value!=='number'||!Number.isFinite(value)||value<=0)throw new Error('RATE_UNAVAILABLE')
  const rate=parseRate(value.toFixed(8),'ExchangeRate-API',(result.time_last_update_unix??Math.floor(Date.now()/1000))*1000)
  if(!rate)throw new Error('RATE_UNAVAILABLE')
  return rate
}
