# NUT-17 · NUT-18 · PRG-07 · Mục tiêu có thời hạn, Giảm mỡ + tăng cơ, Kế hoạch chi tiết

| | |
|---|---|
| **Mã** | `NUT-17` Thời hạn, tốc độ theo % cân nặng, chế độ Cấp tốc · `NUT-18` Mục tiêu "Giảm mỡ, tăng cơ" · `PRG-07` Trang Kế hoạch chi tiết. Mã mới 💡, thêm vào `FEATURES.md` khi duyệt |
| **Giai đoạn** | 8 Đã phát hành (web, 12/12/2026); chờ PO thử và trả lời câu hỏi mở |
| **Trạng thái** | 🔨 Còn việc mở (xem To-do) |
| **Ưu tiên** | Must |
| **Người quyết định (PO)** | Chủ dự án |
| **Người làm** | Claude Code |
| **Mốc** | Beta mở rộng (đề xuất) |
| **Chức năng liên quan** | `ONB-03` Khảo sát vào app · `NUT-01` Mục tiêu từ TDEE · `HLT-03` TDEE thích ứng · `HLT-07` Check-in tuần · `PRG-04` Về đích · `PRG-05/06` Hôm nay v2 |
| **Thiết kế** | Canvas AuraFit UI Preview, trang "Mục tiêu & Kế hoạch chi tiết v2": [P1 Mục tiêu](https://claude.ai/artifact/HAnTsEbBdyLQEkmMmydz6v#artboard-GoalV2) · [P2 Cân + hạn](https://claude.ai/artifact/HAnTsEbBdyLQEkmMmydz6v#artboard-TargetV2) · [P3 Tốc độ](https://claude.ai/artifact/HAnTsEbBdyLQEkmMmydz6v#artboard-PaceV2) · [P4 Kế hoạch – Cấp tốc](https://claude.ai/artifact/HAnTsEbBdyLQEkmMmydz6v#artboard-PlanV2) · [P5 Kế hoạch – Vừa](https://claude.ai/artifact/HAnTsEbBdyLQEkmMmydz6v#artboard-PlanV2Steady) |
| **Nghiên cứu** | [05-tdee-tham-hut-van-dong.md](../../01-discovery/research/05-tdee-tham-hut-van-dong.md), [01-dinh-duong-va-may-tinh.md](../../01-discovery/research/01-dinh-duong-va-may-tinh.md) mục 3.4 |
| **Nhánh / PR** | Làm trên `claude/icon-ui-redesign-30d179`, đẩy thẳng lên `main` và `dev` ngày 12/12/2026 (không có PR) |
| **Cập nhật lần cuối** | 2026-12-12 |

---

## 1. BRD – Yêu cầu nghiệp vụ

### 1.1 Bối cảnh và vấn đề
- PO muốn giảm 74 → 67 kg trong 2 tháng **và vẫn tăng cơ**. Khảo sát hiện tại không làm được:
  - Chỉ chọn một trong Giảm mỡ / Giữ cân / Tăng cơ; không có "giảm mỡ, tăng cơ".
  - Cân mục tiêu bỏ qua được và chỉ dùng để hiện ngày về đích; **không có câu hỏi thời hạn**.
  - Tốc độ là kg cố định (Nhanh −0,75 kg/tuần), không theo cân nặng; không có mức "giảm sâu" có điều kiện.
  - Kết quả khảo sát không có trang giải thích từng con số được tính thế nào.

### 1.2 Mục tiêu và cách đo
| Mục tiêu | Chỉ số | Đích |
|---|---|---|
| Người dùng hiểu kế hoạch | % mở trang Kế hoạch chi tiết sau khảo sát | ≥ 40 % |
| Kỳ vọng thực tế | % người đặt hạn quá 1 %/tuần chấp nhận ngày app đề xuất | ≥ 70 % |
| Giữ cơ khi giảm nhanh | % người Cấp tốc có mức tạ không tụt sau 8 tuần | ≥ 80 % |

### 1.3 Câu chuyện người dùng
| ID | Là … | Tôi muốn … | Để … |
|---|---|---|---|
| US-1 | người muốn siết dáng | chọn "giảm mỡ, tăng cơ" | app đặt calo và kỳ vọng đúng với mục tiêu đó |
| US-2 | người có hạn (đám cưới, du lịch) | nhập cân đích và thời hạn | biết có kịp không và cần ăn bao nhiêu |
| US-3 | người muốn giảm sâu | chọn mức nhanh nhất an toàn | đi nhanh mà không mất cơ |
| US-4 | người tò mò | xem từng con số được tính ra sao, nguồn ở đâu | tin và làm theo kế hoạch |

### 1.4 Phạm vi
- **Trong phạm vi:** mục tiêu thứ 4 "Giảm mỡ, tăng cơ" + câu kinh nghiệm tập tạ; câu thời hạn (Không vội, 1, 2, 3, 6 tháng, chọn ngày); tốc độ theo % cân nặng; chế độ Cấp tốc; trang Kế hoạch chi tiết có giải thích + nguồn, so sánh tốc độ ngay trên trang.
- **Ngoài phạm vi (lần này):** calo ngày vận động nhiều (đang chốt ở PRG-06, hướng C); lịch tập tự sinh theo mục tiêu; % mỡ đo bằng ảnh.

### 1.5 Yêu cầu chức năng
| ID | Yêu cầu | Ưu tiên | Câu chuyện |
|---|---|---|---|
| FR-1 | Câu Mục tiêu có 4 lựa chọn: Giảm mỡ · **Giảm mỡ, tăng cơ** · Giữ cân · Tăng cơ | Must | US-1 |
| FR-2 | Chọn "Giảm mỡ, tăng cơ" thì hỏi thêm: Mới tập · Tập lại · Trên 1 năm; câu trả lời đổi lời giải thích và mức "App quyết" | Must | US-1 |
| FR-3 | Câu Cân mục tiêu có thêm "Muốn đạt trước khi nào?" (tuỳ chọn); hiện ngay tốc độ cần (kg và % mỗi tuần), thanh 4 vùng (Thoải mái ≤ 0,5 · Nhanh ≤ 0,75 · Cấp tốc ≤ 1 · Quá giới hạn) và lời khuyên | Must | US-2 |
| FR-4 | Tốc độ theo % cân nặng: Nhẹ 0,25 · Vừa 0,5 · Nhanh 0,75 · **Cấp tốc 1 %/tuần** · App quyết. Mỗi mức hiện kg/tuần, kcal/ngày, ngày về đích, nhãn "Kịp hạn" / "Trễ N ngày" | Must | US-2, US-3 |
| FR-5 | Hạn cần nhanh hơn 1 %/tuần ⇒ thông báo đỏ, đề xuất Cấp tốc và ngày về đích thật; không cho đặt nhanh hơn | Must | US-2 |
| FR-6 | Cấp tốc hiện điều kiện: tập tạ ≥ 3 buổi/tuần, đạm theo kế hoạch, cân ≥ 4 lần/tuần, tối đa 12 tuần rồi 2 tuần ăn mức giữ cân | Must | US-3 |
| FR-7 | Trang Kế hoạch chi tiết gồm: dữ liệu đầu vào · tóm tắt (đích, ngày về, kcal, kg/tuần, đạm) · trạng thái hạn · so sánh 4 tốc độ · biểu đồ cân dự kiến có khoảng dao động và vạch hạn · cách tính kcal 4 bước · đạm / carb / béo · kỳ vọng về cơ · việc cần làm để giữ cơ · ngày vận động (đang chốt) · nhịp theo dõi + khi nào nên xem lại kế hoạch · lộ trình · giới hạn an toàn · nguồn | Must | US-4 |
| FR-8 | Mỗi con số trên trang có một dòng "vì sao" và số nguồn [n] bấm được | Must | US-4 |
| FR-9 | Mở lại trang từ Hồ sơ → Kế hoạch; có đề nghị đổi calo thì hiện ngay trên trang, người dùng bấm Áp dụng hoặc Giữ nguyên (HLT-03, D-050) | Should | US-4 |

### 1.6 Quy tắc nghiệp vụ
| ID | Quy tắc |
|---|---|
| BR-1 | BMR Mifflin-St Jeor; TDEE = BMR × hệ số (1,2 / 1,375 / 1,55 / 1,725); khi đủ dữ liệu (từ 21 ngày), app đề nghị TDEE đo từ cân nặng và nhật ký ăn, người dùng đồng ý thì mới thay (D-050). |
| BR-2 | Thâm hụt kế hoạch = % tốc độ × cân hiện tại × 7.700 ÷ 7. |
| BR-3 | Trần: thâm hụt ≤ 1.000 kcal/ngày; ≤ 25 % TDEE ở Nhẹ / Vừa / Nhanh; Cấp tốc được vượt 25 % nhưng tốc độ ≤ 1 %/tuần. |
| BR-4 | Sàn: mục tiêu ≥ max(BMR, 1.200 nữ / 1.500 nam). Chạm sàn ⇒ nói rõ về đích chậm hơn. |
| BR-5 | Cấp tốc chỉ mở khi BMI ≥ 23; tối đa 12 tuần liền, sau đó 2 tuần ăn mức giữ cân rồi tiếp tục ở mức Vừa. |
| BR-6 | "Giảm mỡ, tăng cơ": đạm 2,2 g/kg cân tham chiếu; tốc độ > 0,5 %/tuần ⇒ kỳ vọng ghi "Giữ cơ (khó tăng cơ)". App quyết: Mới tập / Tập lại ⇒ Vừa; Trên 1 năm ⇒ Nhẹ. |
| BR-7 | Thời hạn: tốc độ cần = (cân hiện tại − cân đích) ÷ số tuần. Phân loại ≤ 0,5 / ≤ 0,75 / ≤ 1 / > 1 %. |
| BR-8 | Ngày về đích hiện khoảng (×0,9 đến ×1,25 thời gian tính) vì cân dao động và mức theo kịp khác nhau. |
| BR-9 | Trang nêu khi nào nên xem lại: giảm > 1 %/tuần 2 tuần liền ⇒ ăn thêm; mức tạ tụt 2 tuần ⇒ chọn chậm hơn một mức; ghi ăn < 60 % số ngày ⇒ chọn tốc độ nhẹ hơn. App không tự đổi (D-050; trước 29/12 chữ trên trang hứa tự đổi nhưng chưa có code). |
| BR-10 | Trang luôn có câu miễn trừ: ước tính, không thay bác sĩ; mang thai, bệnh mạn tính, từng rối loạn ăn uống ⇒ hỏi bác sĩ. |

### 1.7 Yêu cầu phi chức năng
Sáng / tối, vi / en, VoiceOver đọc biểu đồ bằng `aria-label` tóm tắt, vùng chạm ≥ 44 px, số dùng dấu chấm nghìn và dấu phẩy thập phân kiểu Việt.

## 2. As-is – Hiện trạng
- `apps/mobile/src/features/appConfig/survey.ts`: câu `goal` (3 lựa chọn), `target` (bỏ qua được, admin tắt được), `pace` (Nhẹ / Vừa / Nhanh / App quyết).
- `apps/mobile/src/features/onboarding/draft.ts`: `checkTargetWeight` chỉ kiểm cân đích hợp lệ; cân đích lưu `goals.target_weight_kg`, không vào phép tính.
- `packages/core/src/nutrition/targets.ts`: tốc độ kg cố định (0,25 / 0,5 / 0,75), chỉ có sàn, **chưa có trần 25 % TDEE / 1.000 kcal**; `GoalType` = `lose_fat | maintain | gain_muscle`.
- Màn kết quả hiện có (`OnbPlan` trên canvas) là "Vòng cân bằng" lối sống; chưa có trang giải thích dinh dưỡng chi tiết.

## 3. To-be – Sau khi làm
| Hạng mục | As-is | To-be |
|---|---|---|
| Mục tiêu | 3 lựa chọn | 4, thêm Giảm mỡ, tăng cơ + kinh nghiệm tập tạ |
| Thời hạn | Không có | Tuỳ chọn, báo tốc độ cần và có kịp không |
| Tốc độ | kg cố định | % cân nặng, thêm Cấp tốc có điều kiện |
| Giới hạn | Sàn | Sàn + trần 1.000 kcal + 25 % TDEE + 1 %/tuần + 12 tuần |
| Giải thích | Không | Trang Kế hoạch chi tiết, mỗi số có cách tính và nguồn |

## 4. Workflow

```mermaid
flowchart LR
  G[P1 Mục tiêu] -->|Giảm mỡ, tăng cơ| E[Hỏi kinh nghiệm tập tạ] --> T
  G --> T[P2 Cân đích + thời hạn]
  T --> P[P3 Tốc độ]
  P -->|hạn quá 1 %/tuần| W[Cảnh báo + ngày thật] --> P
  P --> K[P4 Kế hoạch chi tiết]
  K -->|đổi tốc độ trên trang| K
  K --> S[Lưu kế hoạch]
```

## 5. Thiết kế giao diện
| Artboard | Nội dung | Trạng thái duyệt |
|---|---|---|
| P1 GoalV2 | 4 mục tiêu, câu kinh nghiệm tập tạ | Chờ duyệt |
| P2 TargetV2 | Cân đích, thời hạn, thanh 4 vùng | Chờ duyệt |
| P3 PaceV2 | 5 tốc độ, nhãn kịp / trễ, điều kiện Cấp tốc | Chờ duyệt |
| P4 PlanV2 | Kế hoạch chi tiết, ví dụ 74 → 67 kg hạn 2 tháng Cấp tốc; Tweaks để nhập số khác | Chờ duyệt |
| P5 PlanV2Steady | Cùng người, mức Vừa, không hạn | Chờ duyệt |

Chưa vẽ: bản sáng (có tweak `theme`), bản tiếng Anh, trạng thái chạm sàn ở màn tốc độ.

## 6. Dữ liệu, API, cấu hình
- `GoalType` thêm `recomp`; `goals` thêm `target_date date null`, `experience` (đã có câu `training`, cân nhắc dùng lại).
- `Pace` thêm `hard`; `PACE_*` đổi sang % cân nặng (đổi D-013, cần `D-xxx`).
- `computeTargets`: trần 25 % TDEE (trừ `hard`), 1.000 kcal; hàm mới `requiredRate(target, date)`, `planSummary()` trả mọi số cho trang Kế hoạch (dùng lại cho check-in tuần).
- `survey.ts`: câu `goal` thêm lựa chọn, câu `target` thêm thời hạn, câu `pace` thêm Cấp tốc.
- Màn mới `app/plan/index.tsx` (Kế hoạch chi tiết), mở từ cuối khảo sát và Hồ sơ.
- Bản mẫu công thức chạy trên canvas: `engine.js` trong thư mục nháp, chuyển sang `@aurafit/core` khi code.

## 7. Tiêu chí chấp nhận
| ID | Cho trước | Khi | Thì |
|---|---|---|---|
| AC-1 | Nam 28 tuổi, 172 cm, 74 kg, vận động vừa | chọn Giảm mỡ, tăng cơ, đích 67 kg, hạn 2 tháng | P2 báo cần 0,79 kg/tuần (1,07 %), "Nhanh hơn giới hạn an toàn" |
| AC-2 | Như AC-1 | chọn Cấp tốc | 1.790 kcal/ngày, −0,74 kg/tuần, về đích ~16/2/2027, "Trễ 4 ngày", kỳ vọng "Giữ cơ (khó tăng cơ)" |
| AC-3 | Như AC-1 | chọn Vừa | 2.200 kcal, ~24/4/2027, kỳ vọng "Giảm mỡ, tăng cơ" |
| AC-4 | Nữ 30 tuổi, 158 cm, 60 kg, vận động nhẹ | chọn Cấp tốc | mục tiêu 1.280 kcal (chạm sàn BMR), báo về đích chậm hơn tốc độ chọn |
| AC-5 | BMI < 23 | mở P3 | Cấp tốc mờ, ghi "Chưa mở: BMI dưới 23" |
| AC-6 | Cấp tốc cần > 12 tuần | xem lộ trình | có 2 tuần nghỉ ăn kiêng ở tuần 13–14 |
| AC-7 | Bất kỳ | bấm [n] ở trang Kế hoạch | mở nguồn tương ứng |

## 8. Kiểm thử
| Loại | Nội dung | Trạng thái |
|---|---|---|
| Unit | Tốc độ %, trần, sàn, Cấp tốc, thời hạn, kỳ vọng cơ (dùng số AC-1 → AC-6) | ⬜ |
| Tay trên web | Đi hết khảo sát 3 mục tiêu × có / không hạn | ⬜ |
| Truy cập | VoiceOver biểu đồ, phóng chữ 200 % | ⬜ |

## 9. To-do
- [x] 2026-12-12 Vẽ P1–P5 trên canvas, công thức chạy trực tiếp
- [x] 2026-12-12 Viết hồ sơ
- [ ] PO duyệt thiết kế và BR-3, BR-5, BR-6
- [x] 2026-12-12 Thẻ "Ngày vận động nhiều" ở P4–P5 cập nhật theo [HLT-08](HLT-08-calo-van-dong.md) (chạy 10 km +300, đạp 20 km +190, tạ 0); chờ PO chốt hướng C
- [ ] Ghi `D-xxx`: tốc độ theo %, Cấp tốc, trần thâm hụt, mục tiêu recomp
- [x] 2026-12-12 Migration `20261214000000_goal_plan_v2.sql` (`recomp`, `hard`, `goals.target_date`) + type `@aurafit/db`. Đã áp lên Supabase 12/12 (version `20261212152635`)
- [x] 2026-12-12 Lõi: tốc độ theo % cân nặng, trần 25 % TDEE / 1.000 kcal (trừ Cấp tốc), protein recomp 2,2 g/kg, `planSummary`, `comparePaces`, `deadlineStatus`, `planWeightPath` + test (1.010 test lõi đạt)
- [x] 2026-12-12 Khảo sát: mục tiêu "Giảm mỡ, tăng cơ", kinh nghiệm tập, hạn chót (chip 1/2/3/6 tháng, tự chọn tuần), thanh 4 vùng, chọn tốc độ có "Kịp hạn / Trễ N ngày", khoá Cấp tốc khi BMI < 23
- [x] 2026-12-12 Trang `/plan` (từ khảo sát và từ tài khoản, "Áp dụng kế hoạch này"), hàng "Kế hoạch chi tiết" ở Tôi; mục công thức trong `methodology.ts`
- [x] 2026-12-12 Chỗ nối: công cụ TDEE chỉ 3 mục tiêu / 3 tốc độ cổ điển; ngày tự do tính "về đích muộn" cho cả recomp; giáo án cho recomp tạo như tăng cơ
- [x] 2026-12-12 Sửa sau khi chạy thử web: thẻ "Ngày vận động nhiều" đọc lịch tập thật (khảo sát hoặc giáo án) thay vì tuần mẫu 4 buổi; dòng thâm hụt hiện số thực đã áp (402) + ghi chú làm tròn, khớp "TDEE − thâm hụt = mục tiêu" và khớp trang khảo sát
- [x] 2026-12-12 i18n vi / en; chạy web ví dụ 74 → 67 kg trong 2 tháng: cần 1,07 %/tuần, báo vượt giới hạn, Cấp tốc về đích 16/2 (trễ 4 ngày)
- [ ] Kiểm thử mục 8 trên máy thật; cập nhật `FEATURES.md`
- [ ] Bước "cân đích" ước ngày theo tốc độ danh nghĩa (chưa hỏi mức vận động nên chưa có kcal), bước "chọn tốc độ" theo kcal đã làm tròn: có thể lệch 1 ngày (17/2 so với 16/2). Chấp nhận, hoặc đổi chữ ở bước cân đích thành "khoảng tuần …"
- [ ] Công cụ TDEE chưa gửi `target_date` khi lưu mục tiêu
- [ ] Cấp tốc dài hơn 12 tuần: 12 tuần Cấp tốc + 2 tuần nghỉ ăn kiêng + tốc độ Vừa (khác `engine.js` của canvas)

## 10. Rủi ro và câu hỏi mở
| ID | Câu hỏi / rủi ro | Ai trả lời | Trạng thái |
|---|---|---|---|
| Q-1 | Ngưỡng mở Cấp tốc: BMI ≥ 23 (chuẩn châu Á) có hợp lý? | PO | Mở |
| Q-2 | Cấp tốc có cần xác nhận thêm (đã đọc điều kiện) trước khi bật? | PO | Mở |
| Q-3 | Người dùng cũ: tự chuyển tốc độ kg sang % hay giữ nguyên tới lần khảo sát lại? | PO | Mở |
| R-1 | Hạn chót tạo áp lực, dễ ăn quá ít ⇒ không cho nhanh hơn 1 %/tuần, không khen thâm hụt > 1.000 kcal | – | Đã xử lý trong BR-3 |

## 11. Quyết định
- 2026-12-12 (mặc định khi code, chờ PO trả lời Q-1 → Q-3): Cấp tốc mở cho giảm mỡ và giảm mỡ + tăng cơ khi BMI ≥ 23; người dùng cũ giữ giá trị `pace` đã lưu, con số kcal tính lại theo % cân nặng ở lần tính mục tiêu tiếp theo.

## 12. Lịch sử thay đổi
| Ngày | Giai đoạn | Thay đổi | Người |
|---|---|---|---|
| 2026-12-12 | 0 Ý tưởng | PO muốn 74 → 67 kg trong 2 tháng, vẫn tăng cơ; khảo sát chưa có mục tiêu và thời hạn | PO |
| 2026-12-12 | 2 Thiết kế | Vẽ P1–P5, trang Kế hoạch chi tiết có giải thích và 14 nguồn | Claude Code |
| 2026-12-12 | 3 Duyệt | Tạo hồ sơ, chờ PO duyệt | Claude Code |
| 2026-12-12 | 2 Thiết kế | Thẻ "Ngày vận động nhiều" có số cụ thể theo HLT-08; sửa thẻ không co khi nội dung dài | Claude Code |
| 2026-12-12 | 5 Đang code → 6 Review | Code lõi, migration, khảo sát v2, trang Kế hoạch chi tiết (subagent + tích hợp); chạy thử web, sửa 2 chỗ lệch số | Claude Code |
| 2026-12-12 | 8 Đã phát hành | Áp migration lên Supabase; commit, đẩy lên `main` + `dev`, Cloudflare Pages tự build bản web | Claude Code |
| 2026-12-29 | 8 Phát hành | Giai đoạn 0 "Số đúng": thẻ đề nghị đổi calo trên trang Kế hoạch (HLT-03, D-050), bỏ các câu hứa app tự đổi. Đã phát hành 29/12 (`420343a`) | Claude Code |
