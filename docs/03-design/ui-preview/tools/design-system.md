# Design system cho artboard mới – token sáng/tối + Liquid Glass

Mọi artboard mới chép **nguyên khối CSS dưới đây** vào `<helmet><style>` (có thể thêm class riêng của màn bên dưới). Phần tử gốc mang `class="{{ themeClass }}"` với `themeClass = 'af dark'` hoặc `'af light'`.

Màn app mặc định `dark` (đồng bộ 37 màn cũ). Trang admin desktop mặc định `light`. Cả hai theme đều phải dùng được.

```css
body{margin:0}
.af{--font:-apple-system,BlinkMacSystemFont,'SF Pro Text','Helvetica Neue','Segoe UI',Roboto,sans-serif;--num:ui-rounded,'SF Pro Rounded',-apple-system,BlinkMacSystemFont,sans-serif;font-family:var(--font);color:var(--label);background:var(--bg);-webkit-font-smoothing:antialiased;box-sizing:border-box}
.af *{box-sizing:border-box}
.af.dark{--bg:#000000;--bg-elev:#0E0E10;--surface:#1C1C1E;--surface-2:#2C2C2E;--surface-3:#3A3A3C;--label:#FFFFFF;--label-2:#A1A1A8;--label-3:#8E8E93;--sep:#38383A;--fill:rgba(120,120,128,0.32);--fill-2:rgba(120,120,128,0.20);--accent:#4BE3A7;--accent-text:#4BE3A7;--on-accent:#00140C;--accent-soft:rgba(75,227,167,0.16);--success:#30D158;--warning:#FFB340;--danger:#FF6961;--danger-soft:rgba(255,69,58,0.16);--info:#5AB0FF;--protein:#8F84FF;--carb:#5AB0FF;--fat:#FFB36B;--sugar:#F58FB4;--water:#40C8E0;--sleep:#A79FFF;--fiber:#7BD88F;--rec-0:#4BE3A7;--rec-1:#6E6B7C;--rec-2:#A0678F;--rec-3:#D0577F;--rec-4:#FF6A8A;--glass-bg:rgba(28,28,30,0.72);--glass-solid:#2C2C2E;--glass-border:rgba(255,255,255,0.22);--glass-shadow:inset 0 1px 0 rgba(255,255,255,0.16),0 10px 30px rgba(0,0,0,0.5);--accent-glass:rgba(75,227,167,0.88);--scrim:rgba(0,0,0,0.55);--shadow-card:none}
.af.light{--bg:#F2F2F7;--bg-elev:#FFFFFF;--surface:#FFFFFF;--surface-2:#F2F2F7;--surface-3:#E5E5EA;--label:#000000;--label-2:#636366;--label-3:#6E6E73;--sep:#D1D1D6;--fill:rgba(120,120,128,0.16);--fill-2:rgba(120,120,128,0.10);--accent:#0B7A53;--accent-text:#096B49;--on-accent:#FFFFFF;--accent-soft:rgba(11,122,83,0.10);--success:#1B7F37;--warning:#B25000;--danger:#D70015;--danger-soft:rgba(215,0,21,0.08);--info:#0062CC;--protein:#5E52E0;--carb:#1A6DBF;--fat:#A8590F;--sugar:#B83A72;--water:#08758C;--sleep:#6F63E0;--fiber:#2B7A3E;--rec-0:#12A272;--rec-1:#A9A6B8;--rec-2:#C27AA8;--rec-3:#D9507B;--rec-4:#E8335F;--glass-bg:rgba(250,250,252,0.72);--glass-solid:#FFFFFF;--glass-border:rgba(0,0,0,0.08);--glass-shadow:inset 0 1px 0 rgba(255,255,255,0.9),0 8px 24px rgba(0,0,0,0.10);--accent-glass:rgba(11,122,83,0.92);--scrim:rgba(0,0,0,0.28);--shadow-card:0 1px 2px rgba(0,0,0,0.04)}
.af .glass{background:var(--glass-bg);backdrop-filter:blur(28px) saturate(180%);-webkit-backdrop-filter:blur(28px) saturate(180%);border:0.5px solid var(--glass-border);box-shadow:var(--glass-shadow)}
.af .glass-accent{background:var(--accent-glass);color:var(--on-accent);backdrop-filter:blur(20px);-webkit-backdrop-filter:blur(20px);border:0.5px solid rgba(255,255,255,0.45);box-shadow:inset 0 1px 0 rgba(255,255,255,0.5),0 10px 26px rgba(75,227,167,0.28)}
@media (prefers-reduced-transparency: reduce){.af .glass{background:var(--glass-solid);backdrop-filter:none;-webkit-backdrop-filter:none}}
@media (prefers-contrast: more){.af .glass{background:var(--glass-solid);border:1px solid var(--label-3)}}
.af .num{font-family:var(--num);font-weight:700;font-variant-numeric:tabular-nums}
.af a{color:var(--accent-text);text-decoration:none}
.af .scroll{overflow-y:auto;scrollbar-width:none}
.af .scroll::-webkit-scrollbar{display:none}
.af .scroll>*{flex-shrink:0}
.af button{font-family:inherit;cursor:pointer}
.af :focus-visible{outline:2px solid var(--accent);outline-offset:2px}
```

## Tỉ lệ tương phản đã kiểm (chữ thường cần ≥ 4.5:1)

Nguồn số liệu và lý do chọn: `docs/01-discovery/research/04-pwa-liquid-glass-theme.md`. Trên kính chỉ đặt chữ `--label` (chữ xám trên kính không bảo đảm 4.5:1 khi nền dưới là ảnh). Safari chưa hỗ trợ `prefers-reduced-transparency`, nên app cần công tắc "Giảm trong suốt" riêng (màn Giao diện).

| Cặp | Tối | Sáng |
|---|---|---|
| `--label` trên `--surface` | 17.0 | 21.0 |
| `--label-2` trên `--surface` | 6.6 | 5.2 (trên `--bg` 4.7) |
| `--accent-text` trên `--bg` | 12.8 | 4.8 (trên `--surface` 5.35) |
| `--danger` trên `--surface` | 5.0 | 5.4 |
| `--success` trên `--surface` (chữ) | – | 5.0 |
| `--on-accent` trên `--accent` | 11.6 | 5.35 |
| `--label-2` trên `--bg` | 8.2 | 5.4 |
| `--label-3` trên `--surface` / `--bg` | 5.2 / 6.0 (trên `--surface-2` chỉ 4.3: tránh) | 5.1 / 4.5 |
| Màu dữ liệu làm chữ trên `--surface` | ≥ 5.6 | ≥ 4.6 |

## Thành phần dùng chung (mô tả để vẽ thống nhất)

| Thành phần | Quy cách |
|---|---|
| Nút tròn header | 44×44, bo 22, class `glass`, icon 16–18 màu `--label` |
| Tab bar dưới | `nav.glass` cao 62, bo 31, cách đáy 26, trái/phải 16; tab đang chọn nền `--fill`, chữ `--accent-text`; nút "Chụp món" 62×62 class `glass-accent` |
| Nút chính | viên thuốc cao 50, nền `--accent`, chữ `--on-accent` 17/600 |
| Nút phụ | viên thuốc cao 50, nền `--fill`, chữ `--label` hoặc `--accent-text` |
| Nút nguy hiểm | chữ `--danger`, nền `--danger-soft` |
| Thanh hành động dưới | `div.glass` bo 30, chứa nút chính, cách đáy 26 |
| Nhóm danh sách | nền `--surface`, bo 26, hàng cao ≥ 50, đường kẻ 0.5px `--sep` (bỏ hàng đầu), chú thích nhóm 13 px `--label-2` |
| Công tắc | 51×31, bật nền `--success`, tắt `--fill`, núm trắng 27 |
| Segmented | nền `--fill-2`, bo 10, mục chọn nền `--surface` (sáng) / `--surface-3` (tối) |
| Chip lọc | cao 32–36, bo 18, chọn: nền `--accent-soft` chữ `--accent-text`; không chọn: nền `--fill-2` |
| Ô nhập | cao 50, bo 14, nền `--surface-2` (tối) / `--surface` (sáng, viền `--sep`), nhãn trên 13 px |
| Sheet | phủ `--scrim`, khối nền `--bg-elev` bo trên 34, tay nắm 36×5 `--label-3` |
| Toast / banner | `div.glass` bo 18, icon trạng thái + chữ 15 |
| Skeleton | khối `--fill-2` bo 8–12, không spinner |
| Trạng thái rỗng | icon nét 48 `--label-3`, tiêu đề 17/600, mô tả 15 `--label-2`, một nút chính |
| Huy hiệu số | tròn 18, nền `--danger`, chữ trắng 12/700 |

### Admin desktop (PAGE)

| Thành phần | Quy cách |
|---|---|
| Side menu | rộng 240–264, nền `--surface`, nhóm mục có tiêu đề 11–12 px chữ hoa `--label-2`; mục cao 36, bo 10, mục hiện tại nền `--accent-soft` chữ `--accent-text`; logo + tên môi trường (Production / Staging) ở đầu; thẻ admin đang đăng nhập ở cuối |
| Thanh trên | breadcrumb 13 px, tiêu đề trang 24/700, ô tìm kiếm toàn cục (⌘K), nút chính góc phải |
| Thẻ KPI | nền `--surface`, bo 16, số `.num` 28, biến động ▲▼ màu `--success`/`--danger` kèm chữ |
| Bảng | trong hộp `overflow-x:auto`, đầu bảng 12/600 `--label-2` nền `--surface-2`, hàng cao 44–52, chữ 13–14, hàng hover `--fill-2`, ô chọn đầu hàng, cột trạng thái dạng pill |
| Pill trạng thái | cao 22, bo 11, chữ 12/600: xanh = hoạt động, vàng = chờ, đỏ = khoá/lỗi, xám = nháp |
| Bộ lọc | hàng chip + ô tìm kiếm + chọn khoảng ngày, xuống dòng được |
| Drawer chi tiết | khối bên phải rộng 420 trên nền phủ, hoặc trang chi tiết riêng |
| Hộp xác nhận nhạy cảm | tiêu đề, hậu quả, ô "lý do" bắt buộc, gõ lại tên để xác nhận với hành động xoá |
| Dữ liệu nhạy cảm | che `••••` mặc định, nút "Hiện" có chú thích "sẽ ghi vào nhật ký" |
