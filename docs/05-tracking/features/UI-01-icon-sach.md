# UI-01 · Icon sạch: bỏ ô nền, chỉ còn nét

| | |
|---|---|
| **Mã** | `UI-01` (nhóm mới "Giao diện chung", 💡 chưa có trong `FEATURES.md`) |
| **Giai đoạn** | 8 Đã phát hành (web, 12/12/2026); chờ PO thử và trả lời câu hỏi mở |
| **Trạng thái** | 🔨 Còn việc mở (xem To-do) |
| **Ưu tiên** | Should |
| **Người quyết định (PO)** | Chủ dự án |
| **Người làm** | Claude Code |
| **Mốc** | Beta mở rộng |
| **Chức năng liên quan** | `PWA-05` Giao diện · mọi màn dùng `ListRow` |
| **Thiết kế** | Canvas AuraFit UI Preview, trang "Icon sạch": [nguyên tắc & bộ icon](https://claude.ai/artifact/HAnTsEbBdyLQEkmMmydz6v#artboard-IconGuide) · [Hôm nay](https://claude.ai/artifact/HAnTsEbBdyLQEkmMmydz6v#artboard-IconCmpToday) · [Tôi](https://claude.ai/artifact/HAnTsEbBdyLQEkmMmydz6v#artboard-IconCmpMe) · [Cài đặt](https://claude.ai/artifact/HAnTsEbBdyLQEkmMmydz6v#artboard-IconCmpSettings) · 10 màn `Clean*` |
| **Nhánh / PR** | Làm trên `claude/icon-ui-redesign-30d179`, đẩy thẳng lên `main` và `dev` ngày 12/12/2026 (không có PR) |
| **Cập nhật lần cuối** | 2026-12-12 |

---

## 1. BRD – Yêu cầu nghiệp vụ

### 1.1 Bối cảnh và vấn đề
Icon đang đặt trong ô vuông màu kiểu Cài đặt iOS. Màn Tôi có 10 ô màu xếp chồng, nhiều màu trùng nghĩa (Cardio và Bạn bè cùng hồng). PO muốn icon gọn như TikTok, Facebook: chỉ icon, không nền.

### 1.2 Mục tiêu và cách đo
| Mục tiêu | Chỉ số | Hiện tại | Đích |
|---|---|---|---|
| Giảm rối mắt | Số ô màu sau icon trong app | ≈ 60 (đếm theo `icon=` trong `ListRow`) | 0 |
| Một bộ icon thống nhất | Kiểu icon trong danh sách | SF Symbols đặc + nét lẫn lộn | 1 bộ nét 24 px, nét 1,8 |

### 1.3 Câu chuyện người dùng
| ID | Là … | Tôi muốn … | Để … |
|---|---|---|---|
| US-1 | người dùng | danh sách gọn, đọc chữ trước | tìm mục nhanh hơn |

### 1.4 Phạm vi
- **Trong phạm vi:** `ListRow` icon, `IconTile` ở Điểm (`ScoreParts.tsx`) và Đăng nhập (`auth/components.tsx`), ô icon Onboarding (`OptionCard.tsx`), viên nền sau tab đang chọn, nút kính tròn icon-only (chuông, quay lại).
- **Ngoài phạm vi:** nút chính có nền (chụp món +, nút mint), vòng trạng thái xong / chưa xong, ảnh món ăn (`FoodThumb`).

### 1.5 Yêu cầu chức năng
| ID | Yêu cầu | Ưu tiên |
|---|---|---|
| FR-1 | `ListRow` bỏ ô nền, icon 24 px màu chữ, khoảng cách 14 px, đường kẻ thụt 54 px | Must |
| FR-2 | Bộ icon nét 24 px, nét 1,8, đầu bo tròn cho mọi icon danh sách | Must |
| FR-3 | Tab đang chọn: icon đặc + mint + chữ đậm, không nền | Must |
| FR-4 | Nút icon-only ở đầu trang không có nền kính (trừ khi nằm trên ảnh) | Should |
| FR-5 | Màu chỉ cho nghĩa: đỏ nguy hiểm, cam streak, xanh khiên | Must |

### 1.6 Quy tắc nghiệp vụ
| ID | Quy tắc |
|---|---|
| BR-1 | Icon nằm trên ảnh hoặc nền không đồng nhất vẫn giữ nền kính để đủ tương phản 3:1. |

### 1.7 Yêu cầu phi chức năng
Icon ≥ 3:1 trên `surface` cả sáng / tối; tăng tương phản vẫn đúng.

## 2. As-is – Hiện trạng
- `src/ui/GroupedList.tsx`: `ListRow` vẽ ô 30 px `backgroundColor: iconColor`, glyph trắng 17 px.
- `src/ui/theme.ts`: bảng `colors.icon.*` chỉ dùng làm màu ô.
- `app/(tabs)/_layout.web.tsx`: tab chọn có `backgroundColor: glassSolid` + lớp `fill`.
- Khoảng 60 chỗ truyền `icon=` + `iconColor=` (Hôm nay, Tôi, Cài đặt, Tài khoản, Sức khoẻ, Nhiệm vụ…).

## 3. To-be – Sau khi làm
| Hạng mục | As-is | To-be |
|---|---|---|
| Icon danh sách | Ô màu 30 px + glyph trắng | Nét 24 px màu chữ |
| `iconColor` | Bắt buộc theo từng dòng | Bỏ; chỉ `tone="destructive"` |
| Tab chọn | Viên nền | Icon đặc mint |

## 4. Workflow
Không đổi luồng, chỉ đổi giao diện.

## 5. Thiết kế giao diện
| Artboard | Nội dung | Trạng thái duyệt |
|---|---|---|
| IconGuide | Nguyên tắc, tab bar, bộ 32 icon | Chờ duyệt |
| IconCmpToday / Me / Settings | Trước / sau theo code hiện tại, có tweak đơn sắc / có màu | Chờ duyệt |
| Clean* (10 màn) | Màn hiện có đã bỏ nền | Chờ duyệt |

## 6. Dữ liệu, API, cấu hình
Không đổi dữ liệu. Sửa `GroupedList.tsx`, `ScoreParts.tsx`, `auth/components.tsx`, `OptionCard.tsx`, `_layout.web.tsx`, `CaptureButton`, `theme.ts`; `symbolMap.ts` + font subset cho icon nét mới (`scripts/subset-icons.mjs`).

## 7. Tiêu chí chấp nhận
| ID | Cho trước | Khi | Thì |
|---|---|---|---|
| AC-1 | Mọi màn có `ListRow` icon | mở màn | không còn ô nền sau icon |
| AC-2 | Tab bar | chọn tab | icon đặc mint, không có viên nền |
| AC-3 | Theme sáng, tăng tương phản | xem danh sách | icon đạt ≥ 3:1 |

## 8. Kiểm thử
| Loại | Nội dung | Trạng thái |
|---|---|---|
| Unit | `symbolMap` có đủ icon mới | ⬜ |
| Tay trên web | Hôm nay, Tôi, Cài đặt, Tài khoản, Điểm; sáng / tối | ⬜ |

## 9. To-do
- [x] 2026-12-12 Vẽ trang "Icon sạch" trên canvas
- [x] 2026-12-12 Bộ icon nét `src/ui/icons/glyphs.ts` (nét 1,8 trên lưới 24, thêm `calendar`, `target`) + `LineIcon`; cắt lại font icon web
- [x] 2026-12-12 `ListRow` bỏ ô nền; màu theo nghĩa `iconTone` (danger / warning / streak / shield / tint) và `iconDataColor` cho màu dữ liệu; `iconColor` cũ bị bỏ qua
- [x] 2026-12-12 Tab bar (nhãn đang chọn đậm), `GlassButton` không nền (trừ `overMedia`), `OptionCard`, điểm, đăng nhập, skeleton danh sách
- [x] 2026-12-12 Test `lineIcons.test.ts` (icon dùng trong app phải có nét); typecheck, lint, 1.114 test app đạt
- [ ] PO thử trên máy và duyệt (đơn sắc + màu theo nghĩa là mặc định, xem mục 11)
- [ ] Còn sót: icon viên thuốc ở `me.tsx`, `TodaySupplementsRow.tsx`, `health/log.tsx`; màu trạng thái ở trang Tập; `overMedia` cho nút lật mô hình phục hồi; icon có ô nền ở thẻ "Bánh xe cân bằng" của `survey/plan.tsx`
- [ ] Ghi quy ước `ListRow` / `GlassButton` / `LineIcon` vào `CONVENTIONS.md`

## 10. Rủi ro và câu hỏi mở
| ID | Câu hỏi / rủi ro | Ai trả lời | Trạng thái |
|---|---|---|---|
| Q-1 | Đơn sắc hoàn toàn hay giữ màu cho icon (không nền)? | PO | Mở |

## 11. Quyết định
- 2026-12-12 (mặc định khi code, chờ PO xác nhận Q-1): icon đơn sắc, chỉ tô màu khi có nghĩa (cảnh báo, nguy hiểm, chuỗi, khiên, màu dữ liệu). Nhãn tab đang chọn giữ màu chữ thường + đậm thay vì màu bạc hà như canvas, để đủ tương phản.

## 12. Lịch sử thay đổi
| Ngày | Giai đoạn | Thay đổi | Người |
|---|---|---|---|
| 2026-12-12 | 0 Ý tưởng | PO yêu cầu icon gọn như TikTok / Facebook, không nền | PO |
| 2026-12-12 | 2 Thiết kế | Vẽ trang "Icon sạch" (14 artboard) | Claude Code |
| 2026-12-12 | 3 Duyệt | Tạo hồ sơ, chờ duyệt | Claude Code |
| 2026-12-12 | 5 Đang code → 6 Review | PO yêu cầu triển khai các trang v2: code bộ icon nét, ListRow không nền, tab bar, nút đầu trang (subagent + tích hợp) | Claude Code |
| 2026-12-12 | 8 Đã phát hành | Commit, đẩy lên `main` + `dev`, Cloudflare Pages tự build bản web | Claude Code |
