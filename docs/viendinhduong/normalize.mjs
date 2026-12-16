import {FOOD_DB} from '../../packages/core/src/nutrition/foodDb.ts'
import {readFileSync, writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {chdir} from 'node:process'
chdir(import.meta.dirname)
const save=(file,obj)=>writeFileSync(file, JSON.stringify(obj,null,2)+'\n')
const norm=s=>s.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()
const fold=s=>norm(s).normalize('NFD').replace(/\p{M}/gu,'').replaceAll('đ','d')
const index=new Map()
for(const f of FOOD_DB) for(const name of [f.name,...f.aliases,f.nameEn]){
  const key=fold(name)
  if(key) index.set(key,new Set([...(index.get(key)||[]),f.id]))
}
const all=[]
for(const dish of [true,false]){
  const file=dish?'mon-an':'thuc-pham'
  const {data,meta,regions}=JSON.parse(readFileSync(file+'.json'))
  assert.equal(data.length,meta.total)
  for(const r of data){
    const issues=[]
    const ns=dish?r.nutritional_components:r.nutrition
    function get(keys,unit='g'){
      const matches=ns.filter(n=>keys.includes(n.key))
      if(matches.length>1) issues.push('multiple:'+keys[0])
      const n=matches[0]
      if(!n)return null
      const value=dish?n.amount:n.value
      if(value===''||value==null)return null
      if((dish?n.unit_name:n.unit)?.toLowerCase()!==unit || !Number.isFinite(value)||value<0){
        issues.push('check:'+n.key)
        return null
      }
      return value
    }
    const energy=dish?r.total_energy:r.energy
    const component=get(['nang-luong'],'kcal')
    if(component!=null && energy!=null && component!==energy) issues.push('energy_conflict')
    const kcal=energy??component
    const values={
      kcal:Number.isFinite(kcal)&&kcal>=0?kcal:null,
      protein_g:get(['chat-dam','protein']),
      carb_g:get(['carbohydrate','chat-bot-duong','carbglucid','carbohydrate-by-difference']),
      fat_g:get(['chat-beo','lipid','total-lipid-fat']),
      fiber_g:get(['chat-xo','xo','fibre-total-dietary']),
      sugar_g:get(['sugars-total']),
      sodium_mg:get(['natri','na'],'mg')
    }
    const {protein_g:p,carb_g:c,fat_g:f}=values
    if([values.kcal,p,c,f].includes(null))issues.push('missing_core')
    else if(Math.abs(kcal-4*p-4*c-9*f)>Math.max(20,kcal*.3))issues.push('check_energy')
    if(!dish && (p+c+f>101||kcal>910))issues.push('check_100g')
    const key=fold(r.name_vi)
    assert(key && r.code && r._id)
    const ids=[...new Set([key,fold(r.name_en||''),...Array.from(r.name_vi.matchAll(/\(([^()]+)\)/g),m=>fold(m[1])),fold(r.name_vi.replace(/\([^()]+\)/g,''))].flatMap(k=>[...(index.get(k)||[])]))]
    if(ids.length)issues.push('builtin')
    all.push({source:'vdd',source_id:r._id,source_code:String(r.code),kind:dish?'dish':'ingredient',
      basis:dish?'per_serving':'per_100g',qty:dish?1:100,unit:dish?'serving':'g',grams:dish?null:100,
      name:r.name_vi.trim(),name_en:r.name_en||null,name_key:key,category:r.category_name??r.category??null,
      region:regions?.find(x=>x.id===r.food_area_id)?.name_vi??null,...values,
      builtin_ids:ids,issues,source_record:r})
  }
}
// Decide on the identity of a food separately from nutritional completeness.
const exactName = s => s.normalize('NFC').toLowerCase().replace(/\s+/g,' ').trim()
const groups = Object.groupBy(all, r=>r.basis+'|'+r.name_key)
const byName = Object.groupBy(all,r=>r.name_key)
const signature = r => {
  const ns = r.source_record.nutritional_components ?? r.source_record.nutrition
  const keys = new Map([['lipid','chat-beo'],['xo','chat-xo'],['magnesium','magie']])
  return JSON.stringify([r.basis,exactName(r.name),r.region,r.kcal,
    ns.map(n=>[keys.get(n.key)??n.key,n.amount??n.value,n.unit_name??n.unit])
      .filter(([,v])=>v!=null && v!=='').map(n=>JSON.stringify(n)).sort()])
}
const seen = new Map()
const oldReview = []
const idOf = r=>'vdd:'+r.kind+':'+r.source_code
for (const r of all) {
  if(groups[r.basis+'|'+r.name_key].length>1) r.issues.push('same_basis_name')
  const legacy = !r.issues.length
  const reason = []
  if (r.kcal==null || (r.kcal===1 && !r.source_record.nutrition?.length)) reason.push('no_reliable_energy')
  if (r.issues.includes('check_energy') || r.issues.includes('check_100g') || r.issues.includes('energy_conflict')) reason.push('energy_conflict')
  if (r.kcal!=null && !reason.length && 4*(r.protein_g??0)+4*(r.carb_g??0)+9*(r.fat_g??0)>r.kcal+Math.max(20,r.kcal*.3)) reason.push('energy_conflict')
  const sig = signature(r)
  const target = seen.get(sig)
  const status = reason.length ? 'review' : target ? 'merged' : 'published'
  if(status==='published') seen.set(sig,idOf(r))
  const variant = r.issues.includes('same_basis_name') || r.builtin_ids.length>0
  // A disambiguator is part of the display name, never part of the source name.
  const area = r.region?.replace(/\s*\([A-Z]+\)$/,'')
  const sameArea = groups[r.basis+'|'+r.name_key].filter(x=>x.region===r.region)
  const label = !area || sameArea.length>1 ? r.source_code : area
  const suffix = !variant ? '' : ' · '+label
  r.resolution={status,reason,legacy,suffix,merged_into:target??null}
  r.status=status==='published'?'candidate':status
  if(!legacy) oldReview.push({id:idOf(r),name:r.name,region:r.region,issues:r.issues,...r.resolution})
}
const counts=rows=>Object.fromEntries(Object.entries(Object.groupBy(rows,r=>r.status)).map(([k,v])=>[k,v.length]))
save('review.json',{before:oldReview.length,after:counts(oldReview),rows:oldReview})
console.log(counts(oldReview),oldReview.filter(x=>x.status==='merged'))
const report={builtin_count:FOOD_DB.length,counts:{},matches:[],cross_basis:[],review:[]}
for(const [kind,rows] of Object.entries(Object.groupBy(all,r=>r.kind))){
  for(const key of ['source_id','source_code'])assert.equal(new Set(rows.map(r=>r[key])).size,rows.length)
  save(kind+'.json',rows)
  const tally=arr=>Object.fromEntries(Object.entries(Object.groupBy(arr,x=>x)).map(([k,v])=>[k,v.length]))
  report.counts[kind]={total:rows.length,...tally(rows.map(r=>r.status)),issues:tally(rows.flatMap(r=>r.issues))}
}
for(const f of FOOD_DB){
  const hits=all.filter(r=>r.builtin_ids.includes(f.id))
  report.matches.push({builtin:f,hits:hits.map(({kind,source_code,name,region,kcal,basis})=>({kind,source_code,name,region,kcal,basis,exact:norm(name)===norm(f.name)}))})
}
for(const rows of Object.values(byName))if(new Set(rows.map(r=>r.kind)).size>1)report.cross_basis.push(rows.map(r=>[r.kind,r.source_code,r.name]))
report.review=all.filter(r=>r.issues.length).map(({source_code,name,kind,region,issues,builtin_ids})=>({source_code,name,kind,region,issues,builtin_ids}))
save('comparison.json',report)
console.log(report.counts,report.matches.filter(x=>x.hits.length).length,report.cross_basis.length)
