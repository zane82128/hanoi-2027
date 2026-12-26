import assert from 'node:assert/strict'
import { chromium } from 'playwright'
const base=process.env.TEST_APP_URL??'http://127.0.0.1:4187/'
const browser=await chromium.launch()
try {
  for(const width of [320,390,768,1440]){
    const page=await browser.newPage({viewport:{width,height:844}})
    await page.goto(base)
    const id=await page.evaluate(async base=>{
      const {connection}=await import(base+'src/services/sharedItinerary.ts')
      const {auth,authModule}=await connection
      if(!auth.emulatorConfig||auth.app.options.projectId!=='demo-hanoi')throw Error('demo only')
      const sub=crypto.randomUUID()
      await authModule.signInWithCredential(auth,authModule.GoogleAuthProvider.credential(JSON.stringify({sub,email:sub+'@example.com',email_verified:true,name:'Owner'})))
      const {createTrip}=await import(base+'src/features/trips/trips.ts')
      return createTrip(auth.currentUser.uid,'Responsive sharing fixture')
    },base)
    await page.goto(base+'#trip/'+id+'/settings')
    const panel=page.getByRole('dialog',{name:'旅程設定'})
    await panel.getByRole('heading',{name:'分享與權限'}).waitFor()
    const enabled=panel.getByLabel('開啟查看連結')
    await enabled.click()
    const view=panel.getByLabel('查看連結',{exact:true})
    await page.waitForFunction(()=>document.querySelector('input[aria-label="查看連結"]')?.value.includes('&view='))
    const original=await view.inputValue()
    const editor=panel.getByLabel('編輯連結',{exact:true})
    assert.equal(await editor.inputValue(), '••••••••••••')
    await panel.getByRole('button',{name:'顯示編輯連結'}).click()
    const oldEdit=await editor.inputValue()
    await panel.getByRole('button',{name:'重設連結'}).click()
    const confirmDialog = page.getByRole('dialog', {name:'確認操作'})
    await confirmDialog.getByRole('button',{name:'取消'}).waitFor()
    await page.keyboard.press('Escape')
    await confirmDialog.waitFor({state:'hidden'})
    assert.equal(await panel.getByRole('button',{name:'重設連結'}).evaluate(node => document.activeElement === node), true)
    await panel.getByRole('button',{name:'重設連結'}).click()
    await confirmDialog.getByRole('button',{name:'確認',exact:true}).click()
    await page.waitForFunction(()=>document.querySelector('input[aria-label="編輯連結"]')?.value==='••••••••••••')
    await panel.getByRole('button',{name:'顯示編輯連結'}).click()
    assert.notEqual(await editor.inputValue(),oldEdit)
    await enabled.click()
    await page.waitForFunction(()=>document.querySelector('input[aria-label="查看連結"]')?.value==='')
    await enabled.click()
    await page.waitForFunction(old=>{const value=document.querySelector('input[aria-label="查看連結"]')?.value;return value&&value!==old},original)
    const size=await panel.evaluate(e=>({width:e.clientWidth,scroll:e.scrollWidth}))
    assert.ok(size.scroll<=size.width+1,JSON.stringify({width,size}))
    if(process.argv.includes('--screenshots')&&[390,1440].includes(width)){await panel.evaluate(element=>element.scrollTop=0);await page.waitForTimeout(350);await page.screenshot({path:`docs/misty-forest/sharing-settings-${width}.png`})}
    console.log('PASS sharing settings width '+width)
    await page.close()
  }
}finally{await browser.close()}

