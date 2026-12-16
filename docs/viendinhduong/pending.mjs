import { readFileSync, writeFileSync } from 'node:fs'
process.chdir(import.meta.dirname)
const rows = ['dish', 'ingredient'].flatMap(kind => JSON.parse(readFileSync(kind+'.json')))
  .filter(r => r.resolution.status === 'review')
const lines = ['# '+rows.length+' mục cần xác minh', '',
  'Nguồn ngày 16/12/2026. Các mục này chưa xuất hiện trên app. Kiểm tra lại số liệu và khẩu phần trên nguồn trước khi thay đổi. Dấu — là ô trống.', '',
  '| Mã | Tên | Đơn vị | kcal nguồn | Đạm (g) | Carb (g) | Béo (g) | Lý do |',
  '|---|---|---|---:|---:|---:|---:|---|']
for (const r of rows) {
  const why = r.resolution.reason.includes('no_reliable_energy') ? 'Thiếu dữ liệu năng lượng đáng tin cậy' : 'Năng lượng và chỉ số không khớp'
  lines.push('| '+[r.source_code,r.name,r.kind==='dish'?'1 phần':'100 g',r.kcal,r.protein_g,r.carb_g,r.fat_g,why].map(v=>v??'—').join(' | ')+' |')
}
writeFileSync('pending.md',lines.join('\n')+'\n')
