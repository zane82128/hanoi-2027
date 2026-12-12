export const trip = {
  start: '2027-01-02T06:30:00+08:00',
  end: '2027-01-07T16:10:00+08:00',
  firstVietnamDay: '2027-01-02',
  days: 6,
  nights: 5,
  travelers: 5,
}

export const pending = '待確認'
export const areas = ['河內市區', '寧平', '下龍灣', '河內近郊']
export const attractions = [
  { id: 'old-quarter', area: areas[0], name: '河內老城區', en: 'Hanoi Old Quarter', description: '沿著三十六古街穿梭，看傳統店屋、市場和街邊小吃如何融入今日的河內。', duration: '1–2 小時', ticket: '街區可自由步行', hours: null },
  { id: 'hoan-kiem', area: areas[0], name: '還劍湖', en: 'Hoan Kiem Lake', description: '在市中心沿湖散步，遠眺湖中的龜塔與朱紅色棲旭橋。', duration: '45–60 分鐘', ticket: '湖畔步道可自由步行', hours: null },
  { id: 'train-street', area: areas[0], name: '河內火車街', en: 'Hanoi Train Street', description: '鐵道穿過狹窄街區。到訪前確認當天管制並遵守現場指示。', duration: '30–45 分鐘', ticket: null, hours: null },
  { id: 'trang-an', area: areas[1], name: '長安名勝群', en: 'Tràng An Scenic Landscape Complex', description: '搭船沿水道穿過石灰岩峰、洞穴與古寺。', duration: '2–3 小時', ticket: null, hours: null },
  { id: 'hang-mua', area: areas[1], name: '舞洞', en: 'Hang Múa', description: '沿石階登高，可俯瞰寧平的河道、稻田與山峰。', duration: '1–2 小時', ticket: null, hours: null },
  { id: 'ha-long', area: areas[2], name: '下龍灣', en: 'Hạ Long Bay', description: '石灰岩島嶼散布海灣，景觀可從遊船欣賞。洞穴及獨木舟依所選行程安排。', duration: '預留一日', ticket: null, hours: null },
  { id: 'bat-trang', area: areas[3], name: '八場陶瓷村', en: 'Bát Tràng Ceramic Village', description: '在紅河畔的陶瓷聚落拜訪店鋪和工作室，尋找手工器皿。', duration: '2–3 小時', ticket: null, hours: null },
  { id: 'west-lake', area: areas[0], name: '西湖', en: 'West Lake Hanoi', description: '沿著開闊的湖岸散步，留時間看水景和周邊街區。', duration: '1–2 小時', ticket: '湖畔步道可自由步行', hours: null },
]

export interface Stop { title: string; time?: string; place?: string; note?: string }
export interface Day { title: string; destination: string; image?: string; group: string; summary: string; notes: string; stops: Stop[]; reservation?: string }
export const days: Day[] = [
  { title: 'Hanoi Arrival & Old Quarter', destination: '初抵河內 · 老城散步', image: 'old-quarter', group: '5 人', summary: '由桃園出發，抵達河內後安排老城、湖畔與週末夜市。', notes: '飯店、入住安排及市區段時間待確認。', stops: [
    { title: '桃園國際機場第二航廈集合', time: '06:30' }, { title: '長榮航空 EVA Air BR397', time: '09:15–11:35' }, { title: '抵達河內內排國際機場', time: '11:35' }, { title: '前往飯店', time: '12:30' }, { title: '河內老城區（三十六古街）', place: 'old-quarter' }, { title: '還劍湖', place: 'hoan-kiem' }, { title: '河內週末夜市', note: '集合地點及造訪時段待確認。' },
  ] },
  { title: 'Ninh Binh Day Trip', destination: '寧平 · 山水之間', image: 'trang-an', group: '5 人', summary: '從河內往返寧平，走訪長安的水道與舞洞的山峰。', notes: '接送、船票與一日遊預訂待確認。', stops: [{ title: '出發前往寧平' }, { title: '長安名勝群', place: 'trang-an' }, { title: '舞洞', place: 'hang-mua' }, { title: '返回河內' }] },
  { title: 'Ha Long Bay Day Trip', destination: '下龍灣 · 海上巡航', image: 'ha-long', group: '5 人', summary: '搭船看海上石灰岩峰，規劃洞穴與獨木舟體驗。', notes: '船班、洞穴、接送與獨木舟方案待確認，活動依天候及業者安排。', stops: [{ title: '前往下龍灣' }, { title: '遊船巡航', place: 'ha-long' }, { title: '鐘乳石洞' }, { title: '獨木舟體驗' }, { title: '返回河內' }] },
  { title: 'Hanoi City Exploration', destination: '河內 · 城市探訪', image: 'train-street', group: '白天 5 人，晚間 1 人提前返程', summary: '探訪市區與火車街，晚上陪一位旅伴踏上返程。', notes: '市區景點、火車街通行狀況及提前返程航班待確認。', stops: [{ title: '市區景點', note: '待規劃。' }, { title: '河內火車街', place: 'train-street' }, { title: '一位旅伴提前返程', time: '晚上', note: '航班、集合及交通時間待確認。' }] },
  { title: 'Hanoi Local Experience', destination: '八場陶瓷村 · 西湖', image: 'bat-trang', group: '4 人', summary: '逛陶瓷村、走訪西湖，留一段時間在市區自由探索。', notes: '交通、集合時間與工作室安排待確認。', stops: [{ title: '八場陶瓷村', place: 'bat-trang' }, { title: '西湖', place: 'west-lake' }, { title: '河內市區自由行' }] },
  { title: 'Departure', destination: '河內 → 桃園', group: '4 人', summary: '退房後前往內排國際機場，搭乘長榮航空返台。', notes: '09:00 出發及 09:30 抵達機場為暫定安排，需依飯店位置確認車程。', stops: [{ title: '飯店退房並前往機場', time: '09:00（暫定）' }, { title: '抵達內排國際機場第二航廈', time: '09:30（暫定）' }, { title: '長榮航空 EVA Air BR398', time: '12:35–16:10' }, { title: '抵達桃園國際機場', time: '16:10' }] },
]

export const flights = [
  { label: '去程 · 01/02', airline: 'EVA Air 長榮航空', number: 'BR397', from: 'TPE', to: 'HAN', origin: '桃園國際機場', destination: '內排國際機場', departure: '09:15', arrival: '11:35', terminal: '第二航廈', arrivalTerminal: null, duration: '3 小時 20 分', meeting: '06:30 · 桃園國際機場第二航廈', transport: '台灣出發交通待確認。抵達後 12:30 前往飯店，接送方式待確認。' },
  { label: '回程 · 01/07', airline: 'EVA Air 長榮航空', number: 'BR398', from: 'HAN', to: 'TPE', origin: '內排國際機場', destination: '桃園國際機場', departure: '12:35', arrival: '16:10', terminal: '第二航廈', arrivalTerminal: null, duration: '2 小時 35 分', meeting: '09:30 · 內排國際機場第二航廈（暫定）', transport: '暫定 09:00 從飯店出發，依飯店位置確認車程。' },
]

interface Lodging {
  name: string | null; image: string | null; address: string | null
  checkIn: string | null; checkOut: string | null; room: string | null; dates: string; notes: string
}
export const lodging: Lodging = {
  name: null, image: null, address: null, checkIn: null, checkOut: null, room: null,
  dates: '2027/01/02–01/07（預計）', notes: '飯店及房型待確認，1/5 晚間有一位旅伴提前返程。',
}

export const foodCategories = ['越南河粉', '烤肉米線', '越南法國麵包', '蛋咖啡', '椰子咖啡', '餐廳', '街頭小吃', '酒吧']
export interface Restaurant {
  name: string; category: string; image?: string; dishes?: string
  price?: string; address?: string; mapQuery?: string; notes?: string
}
export const restaurants: Restaurant[] = []

export const expenseCategories = ['機票', '住宿', '交通', '一日遊', '餐飲', '景點門票', '購物', '其他']
export const checklist = [
  ['文件與預訂', ['護照', '越南簽證', '機票', '住宿預訂', '旅遊保險']],
  ['網路與付款', ['eSIM / SIM Card', '越南盾', '信用卡', 'Grab App', 'Google Maps']],
  ['隨身行李', ['行動電源', '充電器', '外套', '個人藥品']],
] as const

export const guide = [
  { title: '時差', status: '已確認', detail: '越南使用 UTC+7，比台灣慢 1 小時。航班起飛與抵達時間依各機場當地時間顯示。' },
  { title: '貨幣', status: '一般建議', detail: '使用越南盾（VND）。準備小面額現金，付款時留意鈔票面額。' },
  { title: '市區交通與 Grab', status: '一般建議', detail: '老城可步行。搭乘 Grab 可事先確認上車點、車牌、目的地與車資。' },
  { title: '機場交通', status: '待確認', detail: '抵達後預計 12:30 前往飯店。回程車程依飯店位置確認，接送方式待定。' },
  { title: '一月氣候', status: '一般建議', detail: '河內一月通常較涼，建議穿可增減的衣層，出發前查看天氣預報。' },
  { title: '緊急聯絡', status: '一般資訊', detail: '警察 113、消防 114、救護 115。', source: 'https://www.smartraveller.gov.au/destinations/asia/vietnam' },
  { title: '步行與行李', status: '一般建議', detail: '過馬路留意機車，擁擠處將包袋放在身前，備份必要旅行文件。' },
]
