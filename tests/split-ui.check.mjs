import assert from 'node:assert/strict'
import {chromium, expect} from '@playwright/test'
const base=process.env.TEST_APP_URL??'http://127.0.0.1:4187/'
const browser=await chromium.launch()
try{
 const page=await browser.newPage({viewport:{width:390,height:844}});page.setDefaultTimeout(15000);await page.goto(base)
 const fixture=await page.evaluate(async base=>{const {connection}=await import(base+'src/services/sharedItinerary.ts'),{auth,authModule}=await connection;if(!auth.emulatorConfig||!auth.app.options.projectId.startsWith('demo-'))throw Error('Demo only');const id=crypto.randomUUID(),user=(await authModule.signInWithCredential(auth,authModule.GoogleAuthProvider.credential(JSON.stringify({sub:id,email:id+'@example.com',email_verified:true,name:'永明'})))).user;const t=await import(base+'src/features/trips/trips.ts');return t.createTrip(user.uid,'HANOI 2027',{destination:'河內',startDate:new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Ho_Chi_Minh',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()),days:[{...t.emptyDay(),title:'寧平',stops:[{...t.emptyStop(),time:'14:00',title:'下龍灣船',category:'attraction'}]}]})},base)
 await page.locator(`a[href='#trip/${fixture}']`).click()
 const companion = page.getByRole('dialog', { name: '旅伴管理' })
 const nickname = companion.getByLabel('我在這趟旅程的暱稱')
 async function openCompanions() {
   await page.getByRole('button', { name: '旅伴管理' }).click()
   await nickname.waitFor()
 }
 async function saveNickname(value) {
   await nickname.fill(value)
   await companion.getByRole('button', { name: '儲存暱稱' }).click()
   await companion.getByText('已儲存暱稱。').waitFor()
 }
 await openCompanions()
 await saveNickname('  小明  ')
 await companion.locator('.companion-roster').getByText('小明', { exact: true }).waitFor()
 await companion.getByRole('button', { name: '關閉旅伴管理' }).click()
 await companion.waitFor({ state: 'hidden' })
 await page.getByRole('button',{name:'分帳',exact:true}).click();await page.getByRole('button',{name:'開始分帳'}).click();const dialog=page.getByRole('dialog',{name:'分帳設定與成員'});await dialog.getByLabel('目的地幣別').selectOption('VND');await dialog.getByLabel('1 VND 等於 NT$（選填）').fill('0.001277');await dialog.getByRole('button',{name:'儲存設定'}).click();await page.getByRole('heading',{name:'分帳總覽'}).waitFor();await page.getByRole('button',{name:'分帳設定與成員'}).click();await dialog.getByPlaceholder('旅伴姓名').fill('小安');await dialog.getByRole('button',{name:'新增虛擬成員'}).click();await dialog.getByText('小安',{exact:false}).waitFor();for(const name of ['阿哲','Mia']){await dialog.getByPlaceholder('旅伴姓名').fill(name);await dialog.getByRole('button',{name:'新增虛擬成員'}).click();await dialog.getByText(name,{exact:false}).waitFor()}await dialog.getByRole('button',{name:'關閉設定'}).click();await page.getByRole('heading',{name:'分帳總覽'}).waitFor();await dialog.waitFor({state:'hidden'});assert.equal(await page.locator('.split-overview .split-member-balance').count(),4)
 await page.locator('.split-overview').getByText('小明（我）', { exact: true }).waitFor()
 await page.getByRole('button',{name:'記一筆',exact:true}).click();const editor=page.getByRole('dialog',{name:'記一筆'});assert.equal(await editor.getByLabel('項目名稱',{exact:true}).inputValue(),'下龍灣船');await editor.getByRole('button',{name:'＋冰淇淋'}).click();await page.route('https://open.er-api.com/**',route=>route.abort());await editor.locator('details summary').click();await editor.getByRole('button',{name:'更新匯率'}).click();await editor.getByText('無法取得匯率，請手動輸入。').waitFor();await editor.getByLabel('匯率',{exact:true}).fill('0.001277');await editor.getByLabel('金額',{exact:true}).fill('100000');await editor.getByRole('button',{name:'TWD',exact:true}).click();assert.equal(await editor.getByLabel('金額',{exact:true}).inputValue(),'128');await editor.getByRole('button',{name:'VND',exact:true}).click();assert.equal(await editor.getByLabel('金額',{exact:true}).inputValue(),'100000');await editor.getByText('約 NT$128').waitFor();assert.equal(await editor.locator('.split-check[aria-pressed=true]').count(),4);assert.equal((await editor.locator('.split-member-balance').allTextContents()).filter(text=>text.includes('NT$32')).length,4)
 await editor.getByRole('button',{name:'Mia 分帳'}).click();assert.equal(await editor.locator('.split-check[aria-pressed=true]').count(),3);const split=(await editor.locator('.split-member-balance').allTextContents()).flatMap(text=>[...text.matchAll(/NT\$(\d+)/g)].map(match=>Number(match[1])));assert.equal(split.reduce((sum,value)=>sum+value,0),128);await editor.getByRole('button',{name:'Mia 分帳'}).click();await editor.getByRole('button',{name:'自訂金額'}).click();await editor.getByLabel('Mia 自訂分攤').fill('1');await editor.getByRole('button',{name:'儲存支出'}).click();await editor.getByRole('alert').waitFor();await editor.getByRole('button',{name:'改用平均填入'}).click();await editor.getByRole('button',{name:'平均分'}).click();await editor.getByLabel('上傳收據').setInputFiles({name:'test.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a7ioAAAAASUVORK5CYII=','base64')});await editor.getByAltText('收據預覽').waitFor();await editor.getByRole('button',{name:'儲存支出'}).click();await editor.waitFor({state:'hidden'});await page.getByRole('heading',{name:'支出明細'}).waitFor();await page.getByText('下龍灣船・冰淇淋',{exact:true}).waitFor();await page.getByRole('button',{name:'查看收據'}).click();await page.getByAltText('收據照片').waitFor();await page.getByRole('button',{name:'我付的',exact:true}).click();await page.getByLabel('搜尋支出').fill('冰淇淋');assert.equal(await page.locator('.split-history-item').count(),1);await page.getByRole('button',{name:'編輯 下龍灣船・冰淇淋'}).click();const edit=page.getByRole('dialog',{name:'編輯支出'});await edit.getByLabel('項目名稱',{exact:true}).fill('下龍灣船・冰淇淋');await edit.getByRole('button',{name:'儲存支出'}).click();await edit.waitFor({state:'hidden'});await page.getByRole('button',{name:'刪除 下龍灣船・冰淇淋'}).click();await page.getByRole('button',{name:'復原',exact:true}).waitFor();await page.getByRole('button',{name:'復原',exact:true}).click();await page.getByText('下龍灣船・冰淇淋',{exact:true}).waitFor();await page.getByRole('button',{name:'總覽',exact:true}).click();await page.locator('.split-hero-stats').waitFor();assert.match(await page.locator('.split-hero-stats').innerText(),/128/)
 await page.getByRole('button',{name:'結清',exact:true}).click();await page.getByRole('heading',{name:'結清建議'}).waitFor();assert.equal(await page.getByRole('button',{name:'標記已付'}).count(),3)
 for(let n=3;n>0;n--){await page.getByRole('button',{name:'標記已付'}).first().click();await page.getByRole('dialog',{name:'確認付款'}).getByRole('button',{name:'確認',exact:true}).click();await page.waitForFunction(count=>document.querySelectorAll('.split-transfer').length===count,n-1)}await page.getByRole('heading',{name:'結清完成'}).waitFor();await page.reload();await page.getByRole('button',{name:'分帳',exact:true}).click();await page.getByRole('button',{name:'結清',exact:true}).click();await page.getByRole('heading',{name:'結清完成'}).waitFor();assert.equal(await page.locator('.split-payment-history').count(),3);await page.getByRole('button',{name:'總覽',exact:true}).click();await page.getByRole('heading',{name:'分帳總覽'}).waitFor()
 for(const width of [320,390,768,1440]){await page.setViewportSize({width,height:844});await page.waitForTimeout(100);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`overflow at ${width}`)}
 await page.getByRole('button',{name:'每日行程'}).click();await page.locator('.planner-day').waitFor();await page.getByRole('button',{name:'分帳',exact:true}).click();await page.getByRole('heading',{name:'分帳總覽'}).waitFor();await openCompanions();assert.equal(await nickname.inputValue(), '小明')
 await saveNickname('')
 await companion.locator('.companion-roster').getByText('永明', { exact: true }).waitFor()
 await companion.getByRole('button', { name: '關閉旅伴管理' }).click()
 await companion.waitFor({ state: 'hidden' })
 await page.locator('.split-overview').getByText('永明（我）', { exact: true }).waitFor()
 await page.reload()
 await openCompanions()
 await expect(nickname).toBeEnabled()
 await expect(nickname).toHaveValue('')
 assert.equal(await page.locator('.trip-nickname-setup').count(), 0)
 console.log('PASS nickname persistence, clearing, split display, overview, virtual members, locked foreign rate, failed API/manual fallback, currency toggle, four/three shares, custom mismatch, itinerary suffix, receipt, history filters/edit/delete/undo, full settlement and reload, responsive navigation')
}finally{await browser.close()}
