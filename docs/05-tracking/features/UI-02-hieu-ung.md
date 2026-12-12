# UI-02 · Hiệu ứng chuyển động chung cho mọi trang

| | |
|---|---|
| **Mã** | `UI-02` (nhóm "Giao diện chung", 💡 chưa có trong `FEATURES.md`) |
| **Giai đoạn** | 8 Đã phát hành (web, 12/12/2026); chờ PO thử và trả lời câu hỏi mở |
| **Trạng thái** | 🔨 Còn việc mở (xem To-do) |
| **Ưu tiên** | Should |
| **Người quyết định (PO)** | Chủ dự án |
| **Người làm** | Claude Code |
| **Mốc / giai đoạn ra mắt** | Beta mở rộng |
| **Chức năng liên quan** | `WRK-25` FR-6, FR-7 (hiệu ứng vẽ trên canvas) · `UI-01` Icon sạch · `PWA-06` Skeleton |
| **Thiết kế** | Canvas AuraFit UI Preview, trang "Tập v2" (6 nhóm hiệu ứng) |
| **Nhánh / PR** | Làm trên `claude/icon-ui-redesign-30d179`, đẩy thẳng lên `main` và `dev` ngày 12/12/2026 (không có PR) |
| **Cập nhật lần cuối** | 2026-12-12 |

---

## 1. BRD – Yêu cầu nghiệp vụ

### 1.1 Bối cảnh và vấn đề
PO gửi video app mẫu và yêu cầu "thêm hiệu ứng", sau đó nói rõ: hiệu ứng phải có ở **tất cả các trang**, không chỉ màn Tập, và phải kiểm tra hiệu năng.

### 1.2 Mục tiêu và cách đo
| Mục tiêu | Chỉ số | Đích | Đo được (12/12) |
|---|---|---|---|
| Chuyển trang mượt | Long task (> 50 ms) khi chuyển trang, bản production | 0 | 0 |
| Không làm chậm trang | Thuộc tính được animate | Chỉ `transform`, `opacity` (chạy trên GPU) | Đúng (thêm `stroke-dashoffset` cho đường biểu đồ) |
| Tôn trọng người nhạy cảm chuyển động | Tắt khi bật Giảm chuyển động | 100 % thành phần | Đúng (test + `prefers-reduced-motion`) |

### 1.3 Yêu cầu chức năng
| ID | Yêu cầu |
|---|---|
| FR-1 | Nội dung mỗi trang hiện ra mờ → rõ và nâng 10 pt (420 ms), các khối lần lượt cách nhau 45 ms, tối đa 360 ms |
| FR-2 | Số lớn cuộn như đồng hồ đếm (`RollingNumber`, 900 ms, mỗi cột chữ số trễ 40 ms) |
| FR-3 | Cột, thanh mọc từ gốc (`GrowIn`, 600 ms) |
| FR-4 | Đường biểu đồ tự vẽ (`DrawLine`, 900 ms, một lần khi mở) |
| FR-5 | Nút co nhẹ khi bấm (`PressScale` 0,97, có trong `Button`) |
| FR-6 | Bảng trượt lên (550 ms), nút X đóng có trượt xuống, kéo xuống quá 110 px hoặc vuốt nhanh để đóng, kéo ngắn thì bật lại |
| FR-7 | Tắt mọi hiệu ứng khi bật Giảm chuyển động (iOS / Android / `prefers-reduced-motion` trên web) |

### 1.4 Quy tắc
- Mọi thời lượng, độ trễ, đường cong nằm ở một chỗ: `src/ui/motionTokens.ts`.
- Bản web không dùng Reanimated (bị loại khỏi bản web). Native dùng `Animated` của React Native với native driver; web dùng CSS animation.
- Trong `animationKeyframes` của react-native-web, `transform` phải viết dạng chuỗi (`'translateY(100%)'`). Dạng mảng `[{ translateY: … }]` bị bỏ, khung hình rỗng. Có test chặn (`motion.test.ts`).

## 2. As-is – Hiện trạng (trước 12/12)
Chỉ có `FadeIn` và `Pulse` (skeleton). Trang hiện ra ngay, số và biểu đồ không chuyển động, bảng chi tiết hiện / tắt tức thì.

## 3. To-be – Sau khi làm
- `Screen` (dùng ở hầu hết các trang) tự có hiệu ứng vào trang. Khảo sát (`SurveyFrame`) cũng vậy.
- Thành phần mới trong `src/ui`: `RollingNumber`, `GrowIn`, `DrawLine`, `PressScale`, `BottomSheet`, `EnterScrollView` / `EnterView`; mỗi cái có bản `.web.tsx`.
- Dùng ở Hôm nay, Thống kê, Tập, Kế hoạch chi tiết, Calo vận động, khảo sát (số tốc độ, thanh 4 vùng), `LineChart`, `TrendSparkline`.
- Cố ý không có hiệu ứng vào trang: `/food/add` (nội dung đổi liên tục khi gõ, là bảng modal).

## 4. Workflow
Mở trang → nội dung mờ dần lên theo thứ tự → số cuộn, cột mọc, đường vẽ một lần → bấm thẻ → bảng trượt lên → X hoặc kéo xuống để đóng.

## 5. Thiết kế giao diện
Theo 6 nhóm hiệu ứng trên trang "Tập v2" của canvas.

## 6. Dữ liệu, API, cấu hình
Không có dữ liệu, không có cấu hình người dùng (theo cài đặt Giảm chuyển động của máy).

## 7. Tiêu chí chấp nhận
- [x] Chuyển trang, đổi bước khảo sát ở bản production: 0 long task
- [x] Chỉ animate `transform` / `opacity` / `stroke-dashoffset`
- [x] Bảng trên web: khung hình có `translateY(100%) → 0`, sheet trượt thật (đo `transform` 591 px → 354 px giữa chừng → `none`)
- [x] Kéo nhanh xuống đóng bảng, kéo ngắn bật lại, X đóng có trượt
- [ ] Đo FPS khi cuộn và mở bảng trên máy thật (iPhone, Android tầm trung)
- [ ] PO duyệt cảm giác (tốc độ, độ nảy)

## 8. Kiểm thử
| Loại | Kết quả |
|---|---|
| Unit | `motion.test.ts`: chia độ trễ, cuộn số, đường vẽ, CSS vào trang, chặn khung hình `transform` dạng mảng |
| Toàn bộ | typecheck 0 lỗi, lint chỉ 3 lỗi cũ (`Buffer` trong `scripts/build-sounds.mjs`), 1.114 test app + 1.010 test lõi đạt, build web production thành công |
| Hiệu năng web (production, cổng 8092) | Chào mừng → khảo sát và đổi bước: 0 long task, khung hình dài nhất 8 ms, tối đa 3 animation cùng lúc. `/tools/tdee`: 0 long task |
| Hiệu năng web (dev, cổng 8091) | Mở Tập lần đầu: 1 long task 73 ms (React dev dựng ~900 phần tử; bản production nhanh hơn nhiều), tối đa 64 animation cùng lúc. Đổi tab đã mở, mở / đóng bảng: 0 long task |
| Chưa đo được | FPS: khung trình duyệt bị ẩn nên `requestAnimationFrame` dừng. Chưa chạy app iOS / Android |

## 9. To-do
- [x] 2026-12-12 Token chuyển động, 6 thành phần + bản web, gắn vào `Screen`, `Button`, biểu đồ
- [x] 2026-12-12 Gắn vào các trang v2 (Hôm nay, Thống kê, Tập, Kế hoạch, Calo vận động, khảo sát)
- [x] 2026-12-12 Đo hiệu năng web; sửa bảng web không trượt (khung hình rỗng) ở `BottomSheet`, `GrowIn`, `FadeIn`; thêm test chặn
- [x] 2026-12-12 Sửa kéo nhanh để đóng bảng bị mất
- [ ] Đo FPS trên máy thật; `DrawLine` native chạy bằng JS (không native driver được với `strokeDashoffset`), 900 ms một lần khi mở: xem có giật trên máy yếu không
- [ ] Ghi quy ước dùng hiệu ứng vào `CONVENTIONS.md`

## 10. Rủi ro và câu hỏi mở
| ID | Câu hỏi / rủi ro | Ai trả lời | Trạng thái |
|---|---|---|---|
| R-1 | Trang dài nhiều biểu đồ (Tập) chạy nhiều animation cùng lúc trên máy yếu | – | Theo dõi khi đo máy thật |

## 11. Quyết định
- 2026-12-12: Không dùng Reanimated cho hiệu ứng mới vì bản web loại Reanimated; dùng `Animated` (native driver) + CSS.

## 12. Lịch sử thay đổi
| Ngày | Giai đoạn | Thay đổi | Người |
|---|---|---|---|
| 2026-12-12 | 0 Ý tưởng | PO: "tôi cần thêm hiệu ứng", sau đó "hiệu ứng ở tất cả các trang, check performance" | PO |
| 2026-12-12 | 5 Đang code → 6 Review | Code hệ hiệu ứng chung, đo hiệu năng, sửa khung hình rỗng trên web | Claude Code |
| 2026-12-12 | 8 Đã phát hành | Commit, đẩy lên `main` + `dev`, Cloudflare Pages tự build bản web | Claude Code |
