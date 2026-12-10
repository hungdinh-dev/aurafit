# Ngôn ngữ thiết kế – HIG + Liquid Glass, tối giản (D-039, D-040)

Mục tiêu: AuraFit trông và cảm giác như **một app gốc của iOS**: tối giản, rõ thứ bậc, dùng Liquid Glass đúng chỗ. Cá tính thương hiệu đến từ **nhân vật Kai/Mira, một màu nhấn và số liệu** – không đến từ trang trí.

## 1. Ba nguyên tắc

1. **Nội dung là trung tâm.** Mỗi màn chỉ có **một việc chính**. Mọi thứ khác lùi xuống bằng màu chữ phụ, không bằng viền hay khung.
2. **Hai lớp rõ ràng:**
   - **Lớp nội dung**: nền hệ thống đặc (grouped background), danh sách nhóm, thẻ không viền.
   - **Lớp điều khiển** nổi phía trên, dùng **Liquid Glass**: tab bar, thanh công cụ, nút nổi, sheet.
   - **Không** dùng kính cho thẻ nội dung (đúng hướng dẫn HIG).
3. **Một màu nhấn.** Màu bạc hà thương hiệu chỉ dùng cho hành động chính và tiến độ của chính người dùng. Màu dữ liệu chỉ xuất hiện trong biểu đồ và thanh.

## 2. Chữ – SF Pro (font hệ thống)

| Kiểu (Dynamic Type) | Cỡ / độ đậm | Dùng cho |
|---|---|---|
| Large Title | 34 / Bold | Tiêu đề màn chính (Hôm nay, Nhật ký, Tập, Tôi) |
| Title 2 | 22 / Bold | Tiêu đề màn phụ, sheet |
| Headline | 17 / Semibold | Tiêu đề nhóm, tên món |
| Body | 17 / Regular | Nội dung chính |
| Subheadline | 15 / Regular | Dòng phụ |
| Footnote | 13 / Regular | Chú thích, đơn vị |
| Caption | 12 / Medium | Nhãn nhỏ |
| **Số liệu** | **SF Pro Rounded**, 28–56 / Bold | kcal, điểm, kg – nét tròn thân thiện, hợp app sức khoẻ |

- Tôn trọng **Dynamic Type**: bố cục không vỡ khi người dùng phóng to chữ.
- SF Pro hiển thị tiếng Việt đầy đủ dấu, không cần tải font ngoài.

## 3. Màu (cập nhật 12/2026 – token sáng/tối)

Nguồn số liệu: `docs/01-discovery/research/04-pwa-liquid-glass-theme.md` §4. Bảng đầy đủ và thành phần sống: artboard **36 · Design system** trên canvas. Tỉ lệ tương phản tính theo WCAG; chữ thường cần ≥ 4.5:1.

| Vai trò | Biến CSS | Tối | Sáng | Tương phản (sáng) |
|---|---|---|---|---|
| Nền | `--bg` | `#000000` | `#F2F2F7` | – |
| Bề mặt nhóm | `--surface` | `#1C1C1E` | `#FFFFFF` | – |
| Bề mặt lồng | `--surface-2` | `#2C2C2E` | `#F2F2F7` | – |
| Chữ chính | `--label` | `#FFFFFF` | `#000000` | 21 |
| Chữ phụ | `--label-2` | `#A1A1A8` | `#636366` | 6.0 trên trắng · 5.4 trên nền |
| Chữ mờ | `--label-3` | `#8E8E93` | `#6E6E73` | 5.1 · 4.5 (không dùng trên bề mặt lồng) |
| Đường kẻ | `--sep` | `#38383A` | `#D1D1D6` | – |
| **Màu nhấn (nền nút)** | `--accent` | Bạc hà `#4BE3A7` | Bạc hà đậm `#0B7A53` | chữ trắng trên nút 5.35 |
| Màu nhấn dạng chữ / link | `--accent-text` | `#4BE3A7` | `#096B49` | 6.5 · 5.9 |
| Thành công · cảnh báo · nguy hiểm | `--success` `--warning` `--danger` | `#30D158` · `#FFB340` · `#FF6961` | `#1B7F37` · `#B25000` · `#D70015` | ≥ 4.5 trên trắng |
| Protein · Carb · Fat | `--protein` `--carb` `--fat` | `#8F84FF` · `#5AB0FF` · `#FFB36B` | `#5E52E0` · `#1A6DBF` · `#A8590F` | ≥ 5.1 |
| Đường · Nước · Ngủ · Chất xơ | `--sugar` `--water` `--sleep` `--fiber` | `#F58FB4` · `#40C8E0` · `#A79FFF` · `#7BD88F` | `#B83A72` · `#08758C` · `#6F63E0` · `#2B7A3E` | ≥ 4.6 |
| Thang phục hồi (hồi phục → mỏi nặng) | `--rec-0…4` | `#4BE3A7` · `#6E6B7C` · `#A0678F` · `#D0577F` · `#FF6A8A` | `#12A272` · `#A9A6B8` · `#C27AA8` · `#D9507B` · `#E8335F` | luôn kèm % bằng chữ |
| Kính | `--glass-bg` | `rgba(28,28,30,0.72)` | `rgba(250,250,252,0.72)` | chữ trên kính chỉ dùng `--label` |
| Hào quang Aura | – | Xám → Xanh lá → Xanh dương → Tím → Vàng → Đỏ lửa | như tối | – |

Thay đổi so với bản trước:

- Màu nhấn sáng `#0F9D6B` chỉ đạt khoảng 3.5:1 nên đổi sang `#0B7A53` (nền nút) và `#096B49` (chữ).
- Nước tách khỏi Carb.
- Kính tối đổi từ `rgba(58,58,64,0.45)` sang `rgba(28,28,30,0.72)`: chữ trắng trên kính vẫn ≥ 6.7:1 khi phía dưới là ảnh trắng (bản cũ chỉ 2.4:1). Đỏ cảnh báo tối đổi sang `#FF6961` để chữ đỏ trên nền đỏ nhạt đạt 5:1.
- Màu dữ liệu ở theme sáng đậm hơn để làm chữ được.

Trong app iOS gốc dùng **màu ngữ nghĩa của iOS** (PlatformColor) khi có tương đương; trên web dùng biến CSS ở trên, đổi theo lớp `dark` / `light` trên phần tử gốc (Hệ thống / Sáng / Tối chọn trong màn Giao diện).

### 3.1 Liquid Glass trên web

1. Kính chỉ cho lớp điều khiển nổi (tab bar, nút header, thanh hành động, sheet, toast), tối đa 4 khối kính mỗi màn.
2. Trên kính chỉ đặt chữ màu chính; tab đang chọn dùng nền màu nhấn hoặc nền `--fill`, chữ `--accent-text`.
3. Safari chưa hỗ trợ `prefers-reduced-transparency`, nên app có công tắc **Giảm trong suốt** riêng: kính → nền đặc `--glass-solid`.
4. `prefers-contrast: more` → kính thành nền đặc có viền.

## 4. Liquid Glass – dùng ở đâu

| Thành phần | Cách làm |
|---|---|
| **Tab bar** | Tab bar native của Expo Router: 4 tab Hôm nay · Nhật ký · Tập · Tôi. iOS 26 tự vẽ Liquid Glass, tự thu nhỏ khi cuộn |
| **Nút chụp món** | Nút tròn kính tô màu nhấn, nổi cạnh tab bar (kiểu nút hành động riêng của iOS 26), mở sheet Thêm món |
| **Thanh công cụ / nút trên header** | Nút tròn kính 44 pt (streak, khiên, cài đặt) |
| **Sheet** | Sheet native có tay nắm, nhiều mức chiều cao (Thêm món, Xác nhận món, Ngày tự do) |
| **Thanh hành động dưới cùng** | Thanh kính chứa nút chính (Lưu bữa, Kết thúc buổi tập) |
| iOS < 26 | expo-blur làm kính mờ dự phòng |

## 5. Bố cục

- Lề 16 pt; lưới 8 pt; khoảng giữa nhóm 24–32 pt.
- Bo góc **đồng tâm**:
  - nhóm 26 pt;
  - phần tử bên trong 16–18 pt;
  - nút: dạng **viên thuốc** (bo tròn hoàn toàn).
- Danh sách theo kiểu **inset grouped** của iOS; đường kẻ mảnh thay cho viền thẻ.
- Vùng chạm tối thiểu **44 × 44 pt**.

## 6. Biểu tượng, chuyển động, phản hồi

- **SF Symbols**, độ đậm khớp chữ đi kèm.
- **Haptics**:
  - nhẹ khi đánh dấu set, ghi nước;
  - thành công khi lưu bữa;
  - mạnh khi có màn tuyên dương.
- Animation ngắn (≤ 300 ms), dùng spring; tắt hoặc giảm khi bật **Giảm chuyển động**.

## 7. Trợ năng

- Mọi nút có nhãn VoiceOver; biểu đồ có mô tả bằng chữ.
- Tương phản chữ ≥ 4.5:1.
- Không dùng màu làm tín hiệu duy nhất: có thêm số liệu hoặc biểu tượng.

## 8. Bản xem trước

Artifact **AuraFit UI Preview** đã được vẽ lại theo tài liệu này. Trình duyệt không có SF Pro nên bản xem trước dùng font hệ thống gần nhất; trên iPhone thật sẽ là SF Pro.
