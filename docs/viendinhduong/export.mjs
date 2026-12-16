import fs from 'node:fs'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
const base='https://viendinhduong.vn'
function get(path,cache){
  const bytes=process.argv.includes('--cached') ? fs.readFileSync(cache) :
    execFileSync('curl',['-fsSL','--retry','3','--max-time','90',base+path],{maxBuffer:64000000})
  return JSON.parse(bytes)
}
const regions=get('/api/fe/food/regions','regions.tmp')
const write=(file,data)=>fs.writeFileSync(new URL(file,import.meta.url),data)
const esc=x=>String(x??'').replaceAll('|','&#124;').replace(/\s+/g,' ').trim()
for(const dish of [true,false]){
  const slug=dish?'mon-an':'thuc-pham'
  const source=base+'/vi/cong-cu-va-tien-ich/gia-tri-dinh-duong-'+slug
  const api='/api/fe/'+(dish?'tool':'foodNatunal')+'/getPageFoodData'
  const size=dish?1092:853
  let {data,total}=get(api+'?page=1&pageSize='+size,dish?'dish.raw':'vdd.raw')
  assert(total>0 && data.length>0)
  const per=data.length
  for(let page=2;data.length<total;page++){
    const next=get(api+'?page='+page+'&pageSize='+per)
    assert(next.total===total && next.data.length)
    data.push(...next.data)
  }
  assert.equal(data.length,total)
  for(const k of ['code','_id'])assert.equal(new Set(data.map(r=>{assert(r[k]);return r[k]})).size,total)
  const nutrients=r=>dish?r.nutritional_components:r.nutrition
  const counts={}
  const keys=new Set()
  for(const r of data){
    const a=nutrients(r)
    counts[a.length]=(counts[a.length]||0)+1
    for(const n of a)keys.add(n.key)
  }
  const meta={source,api:base+api,date:new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Bangkok'}),basis:dish?'Mỗi phần ăn theo mô tả của người dùng. API không có trường khối lượng khẩu phần.':'100 g phần ăn được',grams:dish?null:100,total,distinctNames:new Set(data.map(r=>r.name_vi)).size,distinctNamesIgnoreCase:new Set(data.map(r=>r.name_vi.trim().toLowerCase())).size,distinctNutrientKeys:keys.size,nutrientCountHistogram:counts}
  console.log(meta)
  const file=slug+'.json'
  write(file,JSON.stringify({meta,regions:dish?regions:undefined,data},null,2)+'\n')
  assert.deepEqual(JSON.parse(fs.readFileSync(new URL(file,import.meta.url))).data,data)
  let md='# Giá trị dinh dưỡng '+(dish?'món ăn':'thực phẩm')+'\n\n[Nguồn Viện Dinh dưỡng]('+source+') · '+meta.date+' · '+total+' bản ghi\n\n'+meta.basis+'\n\nChỉ liệt kê các chỉ số có trong dữ liệu. Dấu — biểu thị giá trị chưa có. Giữ riêng từng mã dù trùng tên.\n\n'
  for(const [i,r] of data.entries()){
    const region=dish?regions.find(x=>x.id===r.food_area_id)?.name_vi:null
    md+='## '+(i+1)+'. '+esc(r.name_vi)+' ('+r.code+')\n\n'+[r.category_name??r.category,region].filter(Boolean).map(esc).join(' · ')+'\n\n'
    if(!dish)md+='Năng lượng theo trường energy (kcal) — '+(r.energy??'—')+'\n\n'
    const a=nutrients(r)
    md+=a.length?'| Thành phần | Hàm lượng | Đơn vị |\n|---|---:|---|\n':'Nguồn không liệt kê chỉ số chi tiết.\n'
    for(const n of a)md+='| '+[n.name,(dish?n.amount:n.value)??'—',dish?n.unit_name:n.unit].map(esc).join(' | ')+' |\n'
    md+='\n'
  }
  assert.equal(md.match(/^## /gm).length,total)
  write(slug+'.md',md)
}
