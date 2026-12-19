import { useState, type FormEvent } from 'react'
import { Download, Plus, Trash2, Upload } from 'lucide-react'
import { expenseCategories } from '../../data/trip'
import { Heading } from '../../shared/components'
import { useStored } from '../../shared/storage'

type Currency = 'TWD' | 'VND'
interface Expense { id: string; category: string; note: string; amount: number; currency: Currency; people: number }
interface BudgetData { version: 1; rate: number | null; expenses: Expense[] }
const empty: BudgetData = { version: 1, rate: null, expenses: [] }
const positive = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0

function valid(data: unknown): data is BudgetData {
  if (!data || typeof data !== 'object') return false
  const candidate = data as BudgetData
  if (candidate.version !== 1 || (candidate.rate !== null && !positive(candidate.rate)) || !Array.isArray(candidate.expenses)) return false
  return new Set(candidate.expenses.map(item => item?.id)).size === candidate.expenses.length &&
    candidate.expenses.every(item => item && typeof item.id === 'string' && item.id.length > 0 &&
      expenseCategories.includes(item.category) && typeof item.note === 'string' && positive(item.amount) &&
      (item.currency === 'TWD' || item.currency === 'VND') && positive(item.people) && Number.isSafeInteger(item.people))
}

const money = (value: number, currency: Currency) => new Intl.NumberFormat('zh-TW', {
  style: 'currency', currency, currencyDisplay: 'code', maximumFractionDigits: 2,
}).format(value)

export default function Budget() {
  const [stored, save, storageError] = useStored('hanoi-2027-budget', empty)
  const budget = valid(stored) ? stored : empty
  const [imported, setImported] = useState<BudgetData | null>(null)
  const [message, setMessage] = useState('')
  const [display, setDisplay] = useState<Currency>('TWD')
  const amountIn = (item: Expense) => item.currency === display ? item.amount
    : budget.rate ? (display === 'TWD' ? item.amount / budget.rate : item.amount * budget.rate) : null
  const needsRate = budget.expenses.some(item => amountIn(item) === null)
  const total = budget.expenses.reduce((sum, item) => sum + (amountIn(item) ?? 0), 0)
  const share = budget.expenses.reduce((sum, item) => sum + (amountIn(item) ?? 0) / item.people, 0)

  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    const amount = Number(data.get('amount'))
    const people = Number(data.get('people'))
    if (!positive(amount) || !positive(people) || !Number.isSafeInteger(people)) return
    save({ ...budget, expenses: [...budget.expenses, {
      id: crypto.randomUUID(), category: String(data.get('category')), note: String(data.get('note')).trim(),
      amount, currency: data.get('currency') === 'VND' ? 'VND' : 'TWD', people,
    }] })
    form.reset()
  }

  function exportBudget() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(budget, null, 2)], { type: 'application/json' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'hanoi-2027-budget.json'
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  async function readImport(file?: File) {
    setImported(null)
    if (!file) return
    try {
      const data: unknown = JSON.parse(await file.text())
      if (!valid(data)) throw new Error()
      setImported(data)
      setMessage(`已讀取 ${data.expenses.length} 筆費用。`)
    } catch {
      setMessage('匯入失敗，請選擇格式正確的預算 JSON 檔。')
    }
  }

  return <section id="budget" className="section shell">
    <Heading en="Budget" title="旅遊預算">費用保存在目前裝置的瀏覽器。可匯出 JSON 備份或移轉。</Heading>
    <div className="budget-grid">
      <div className="panel">
        <h3>新增費用</h3>
        <form className="form-grid" onSubmit={add}>
          <label>分類<select name="category">{expenseCategories.map(category => <option key={category}>{category}</option>)}</select></label>
          <label>幣別<select name="currency"><option>TWD</option><option>VND</option></select></label>
          <label>金額<input name="amount" type="number" inputMode="decimal" min="0.01" step="0.01" required /></label>
          <label>分攤人數<input name="people" type="number" inputMode="numeric" min="1" step="1" required /></label>
          <label className="wide">項目備註<input name="note" maxLength={100} placeholder="例如：寧平包車" /></label>
          <button className="button wide" type="submit"><Plus size={18} /> 加入費用</button>
        </form>
      </div>
      <div className="panel totals">
        <h3>費用摘要</h3>
        <div className="form-grid">
          <label>顯示幣別<select value={display} onChange={event => setDisplay(event.target.value === 'VND' ? 'VND' : 'TWD')}><option>TWD</option><option>VND</option></select></label>
          <label>1 TWD 等於多少 VND<input type="number" inputMode="decimal" min="0" step="any" value={budget.rate ?? ''} onChange={event => {
            const value = event.target.valueAsNumber
            save({ ...budget, rate: positive(value) ? value : null })
          }} placeholder="手動設定" /></label>
        </div>
        <dl><div><dt>總費用</dt><dd>{needsRate ? '待設定匯率' : money(total, display)}</dd></div><div><dt>逐筆人均費用合計</dt><dd>{needsRate ? '待設定匯率' : money(share, display)}</dd></div></dl>
        <p>每筆金額依該筆分攤人數計算。各旅伴的實際支出取決於參與的項目。</p>
        <div className="actions"><button type="button" className="map" onClick={exportBudget}><Download size={17} /> 匯出 JSON</button><label className="map upload"><Upload size={17} /> 匯入 JSON<input aria-label="匯入 JSON" type="file" accept=".json,application/json" onChange={event => {
          void readImport(event.target.files?.[0])
          event.target.value = ''
        }} /></label></div>
        {message && <p role="status">{message}</p>}
        {imported && <div className="actions"><button className="button" type="button" onClick={() => {
          save(imported)
          setImported(null)
          setMessage('預算已匯入。')
        }}>取代目前預算</button><button className="map" type="button" onClick={() => { setImported(null); setMessage('已取消匯入。') }}>取消</button></div>}
        {storageError && <p role="alert">瀏覽器無法儲存變更。可先匯出目前資料。</p>}
      </div>
    </div>
    <div className="expense-list">{budget.expenses.length === 0 ? <p>目前沒有費用紀錄。</p> : budget.expenses.map(item => <article key={item.id} className="expense">
      <div><strong>{item.note || item.category}</strong><small>{item.category} · {item.people} 人分攤 · 每人 {money(item.amount / item.people, item.currency)}</small></div>
      <strong>{money(item.amount, item.currency)}</strong><button className="icon-button" type="button" aria-label={`刪除 ${item.note || item.category}`} onClick={() => save({ ...budget, expenses: budget.expenses.filter(expense => expense.id !== item.id) })}><Trash2 size={18} /></button>
    </article>)}</div>
  </section>
}
