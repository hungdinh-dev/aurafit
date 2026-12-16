import { FOOD_DB } from '../../packages/core/src/nutrition/foodDb.ts'
import { readFileSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
process.chdir(import.meta.dirname)
const rows = FOOD_DB.map(f => ({
  id:f.id,source:'aurafit',source_code:f.id,source_id:f.id,kind:'builtin',status:'candidate',
  name:f.name,name_en:f.nameEn,name_key:f.id,category:f.category,
  basis:f.serving.unit==='g' && f.serving.qty===100?'per_100g':'per_serving',
  qty:f.serving.qty,unit:f.serving.unit,grams:f.serving.liquid?null:f.serving.grams,
  kcal:f.kcal,protein_g:f.protein_g,fat_g:f.fat_g,carb_g:f.carb_g,fiber_g:f.fiber_g,sugar_g:f.sugar_g,sodium_mg:f.sodium_mg,
  issues:[],builtin_ids:[],source_record:f
}))
const snapshot=[]
for (const kind of ['dish','ingredient']){
  for(const r of JSON.parse(readFileSync(kind+'.json'))){
    const id='vdd:'+kind+':'+r.source_code
    rows.push({id,...r})
    if(r.status==='candidate'){
      const {name,name_en,kcal,protein_g,carb_g,fat_g,sugar_g,fiber_g,sodium_mg}=r
      const suffix=r.resolution.suffix
      snapshot.push({id,kind,name:name+suffix,name_en:name_en?name_en+suffix:null,kcal,protein_g,carb_g,fat_g,sugar_g,fiber_g,sodium_mg})
    }
  }
}
assert.equal(new Set(rows.map(r=>r.id)).size,rows.length)
const batches=[]
let batch=[],size=0
for(const r of rows){
  const bytes=Buffer.byteLength(JSON.stringify(r))
  if(size+bytes>270000){batches.push(batch);batch=[];size=0}
  batch.push(r);size+=bytes
}
batches.push(batch)
if(process.argv[2]==='batch')process.stdout.write(JSON.stringify(batches[Number(process.argv[3])]))
else if(process.argv[2]==='sql'){
  for(const b of batches)console.log("insert into food_admin.food_import_staging select x->>'id',x from jsonb_array_elements('"+JSON.stringify(b).replaceAll("'","''")+"'::jsonb) x on conflict(id) do update set payload=excluded.payload;")
  console.log(readFileSync('publish.sql','utf8'))
}else{
  writeFileSync('../../apps/mobile/src/features/nutrition/catalog.snapshot.json',JSON.stringify(snapshot)+'\n')
  console.log(rows.length,batches.length,snapshot.length)
}
