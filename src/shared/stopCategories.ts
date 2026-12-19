export const stopCategories = {
  transport: '交通通勤',
  restaurant: '餐廳美食',
  cafe: '咖啡甜點',
  attraction: '景點觀光',
  lodging: '住宿',
  shopping: '購物',
  leisure: '自由活動',
  other: '其他',
} as const

export type StopCategory = keyof typeof stopCategories

export function isStopCategory(value: unknown): value is StopCategory {
  return typeof value === 'string' && Object.hasOwn(stopCategories, value)
}

export function stopCategory(stop: { title: string; category?: StopCategory }, place?: { name: string; category: string }): StopCategory {
  if (isStopCategory(stop.category)) return stop.category
  const name = stop.title + ' ' + (place?.name || '')
  if (/^(?:抵達|前往|返回)?[^，、]{0,22}(?:機場|航廈|airport)|^(?:搭乘|搭機|搭車|乘車|包車|轉乘|接機|送機|分流交通|返回|返程)|\b(?:flight|train|bus|taxi|transfer|airport|BR\d+|EVA\s*BR\d+)\b/iu.test(name) && !/火車街|train street/iu.test(name)) return 'transport'
  if (/飯店入住|寄放行李|退房|入住|住宿|check[ -]?(?:in|out)|hotel|hostel/iu.test(name) || place?.category === 'lodging') return 'lodging'
  if (/蛋咖啡|咖啡|甜點|下午茶|café|cafe|coffee|cà phê|dessert/iu.test(name)) return 'cafe'
  if (/餐廳|早餐|午餐|晚餐|宵夜|美食|河粉|烤肉米[線线]|麵包|餐館|restaurant|phở|bún chả|bánh mì|bánh cuốn|quán|nhà hàng|ốc nóng/iu.test(name) || place?.category === 'restaurant') return 'restaurant'
  if (/購物|購買|伴手禮|逛街|市集|夜市|shopping|market/iu.test(name)) return 'shopping'
  if (/自由活動|自由行|休息|整理行李|按摩|酒吧|free time|leisure/iu.test(name)) return 'leisure'
  if (/景點|教堂|博物館|寺|祠|古街|老城|還劍湖|下龍灣|名勝|舞洞|火車街|陶瓷村|西湖|巡航|鐘乳石洞|cathedral|museum|pagoda|temple|old quarter|hang múa|tràng an/iu.test(name) || place?.category === 'attraction') return 'attraction'
  return 'other'
}
