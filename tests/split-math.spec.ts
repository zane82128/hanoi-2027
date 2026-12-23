import {test,expect} from '@playwright/test'
import {convertToTwd,equalShares,validateShares,suggestTransfers,computeBalances} from '../src/features/split/splitMath'
import {parseRate,parseAmount,type Expense,type Payment} from '../src/features/split/splitModels'
import {findCurrentItinerary,itineraryTitle} from '../src/features/split/splitItinerary'
import {emptyDay,emptyStop,type Trip} from '../src/features/trips/tripModels'
test('integer conversion, exact tails and custom validation',()=>{
 expect(convertToTwd(100000,parseRate('0.001277')!,0)).toBe(128)
 expect(equalShares(101,['a','b','c','d'])).toEqual([26,25,25,25])
 expect(equalShares(101,['a','b','c'])).toEqual([34,34,33])
 expect(equalShares(101,['x'])).toEqual([101]);expect(validateShares(101,['a','b'],[50,49])).toBe(false)
 expect(validateShares(101,['a','b'],[50,51])).toBe(true);expect(parseAmount('0',0)).toBeNull();expect(parseAmount('1.23',2)).toBe(123)
})
test('minimum settlement and payment balance',()=>{
 const balances=new Map([['a',-8],['b',-7],['c',-6],['d',9],['e',8],['f',4]])
 const result=suggestTransfers(balances);expect(result.exact).toBe(true);expect(result.transfers).toHaveLength(4)
 for(const t of result.transfers){balances.set(t.fromMemberId,balances.get(t.fromMemberId)!+t.amountTwd);balances.set(t.toMemberId,balances.get(t.toMemberId)!-t.amountTwd)}
 expect([...balances.values()]).toEqual([0,0,0,0,0,0]);expect(()=>suggestTransfers(new Map([['a',1]]))).toThrow('UNBALANCED')
 const expense={payerId:'a',amountTwd:100,participantIds:['b'],sharesTwd:[100],deletedAt:null} as Expense
 const payment={fromMemberId:'b',toMemberId:'a',amountTwd:100,voidedAt:null} as Payment
 expect([...computeBalances([expense],[payment],['a','b']).values()]).toEqual([0,0])
})
test('local time today, before first stop, suffix and outside dates',()=>{
 const trip={id:'test',owner:'a',title:'Hanoi',destination:'Hanoi',startDate:'2027-01-03',sharing:'private',revision:1,places:[],days:[{...emptyDay(),stops:[{...emptyStop(),time:'12:30',title:'Cafe'},{...emptyStop(),time:'14:00–15:00',title:'下龍灣船'}]}]} as Trip
 expect(findCurrentItinerary(trip,new Date('2027-01-03T07:20:00Z'),'Asia/Ho_Chi_Minh')?.title).toBe('下龍灣船')
 expect(findCurrentItinerary(trip,new Date('2027-01-03T01:00:00Z'),'Asia/Ho_Chi_Minh')?.title).toBe('Cafe')
 expect(findCurrentItinerary(trip,new Date('2027-01-04T07:20:00Z'),'Asia/Ho_Chi_Minh')).toBeNull()
 expect(itineraryTitle('下龍灣船・冰淇淋','下龍灣船','Cafe')).toBe('Cafe・冰淇淋')
})
