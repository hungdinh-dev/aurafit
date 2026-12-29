# HLT-08 · Calo buổi tập và phần ăn thêm ngày tập nhiều

| | |
|---|---|
| **Mã** | `HLT-08` Calo buổi tập (ròng) và phần ăn thêm ngày tập nhiều. Mã mới 💡, thêm vào `FEATURES.md` khi duyệt |
| **Giai đoạn** | 8 Đã phát hành (web, 12/12/2026); chờ PO thử và trả lời câu hỏi mở |
| **Trạng thái** | 🔨 Còn việc mở (xem To-do) |
| **Ưu tiên** | Must |
| **Người quyết định (PO)** | Chủ dự án |
| **Người làm** | Claude Code |
| **Mốc** | Beta mở rộng (đề xuất) |
| **Chức năng liên quan** | `HLT-03` TDEE thích ứng · `HLT-05` Apple Health · `PRG-05/06` Hôm nay v2, thâm hụt · `PRG-07` Kế hoạch chi tiết · `NUT-01` Mục tiêu từ TDEE · module Tập (cardio, buổi tạ) |
| **Thiết kế** | Canvas AuraFit UI Preview, trang "Calo vận động v2": [C1 Cách tính](https://claude.ai/artifact/HAnTsEbBdyLQEkmMmydz6v#artboard-BurnHowV2) · [C2 Ghi buổi tập](https://claude.ai/artifact/HAnTsEbBdyLQEkmMmydz6v#artboard-BurnLogV2) · [C3 Hôm nay ngày chạy 10 km](https://claude.ai/artifact/HAnTsEbBdyLQEkmMmydz6v#artboard-BurnDayV2). Đã sửa theo: H1–H5 (Hôm nay v2, Thống kê), P4–P5 (Kế hoạch chi tiết) |
| **Nghiên cứu** | [06-calo-buoi-tap.md](../../01-discovery/research/06-calo-buoi-tap.md), [05-tdee-tham-hut-van-dong.md](../../01-discovery/research/05-tdee-tham-hut-van-dong.md) |
| **Nhánh / PR** | Làm trên `claude/icon-ui-redesign-30d179`, đẩy thẳng lên `main` và `dev` ngày 12/12/2026 (không có PR) |
| **Cập nhật lần cuối** | 2026-12-12 |

---

## 1. BRD – Yêu cầu nghiệp vụ

### 1.1 Bối cảnh và vấn đề
- PO hỏi: cutting với mục tiêu cố định, hôm chạy hoặc đạp xe 10–20 km thì nên ăn như cũ hay ăn thêm, có bị thiếu năng lượng không.
- App hiện tại: calo buổi cardio là tổng (chưa trừ phần nghỉ), buổi tạ không có calo, hàm cộng thêm ngày tập nhiều có nhưng không dùng. Canvas Hôm nay v2 bản trước còn cộng trùng vận động vào thâm hụt.

### 1.2 Mục tiêu và cách đo
| Mục tiêu | Chỉ số | Đích |
|---|---|---|
| Đủ năng lượng ngày tập nhiều | % ngày có phần cộng mà người dùng ăn trong ±150 kcal mục tiêu mới | ≥ 60 % |
| Thâm hụt vẫn đúng | Chênh thâm hụt tuần theo ghi chép và theo cân | ≤ 150 kcal/ngày sau 4 tuần |
| Tin con số | % buổi tập có số calo hiện kèm nguồn | 100 % |

### 1.3 Câu chuyện người dùng
| ID | Là … | Tôi muốn … | Để … |
|---|---|---|---|
| US-1 | người đang cutting | biết hôm chạy dài được ăn thêm bao nhiêu | không đuối mà vẫn giảm mỡ |
| US-2 | người không đeo đồng hồ | ghi buổi tập và thấy số calo hợp lý ngay | không phải tự tra bảng |
| US-3 | người đeo đồng hồ | app dùng số đồng hồ nhưng không cộng hết | tránh ăn lố vì đồng hồ ước cao |

### 1.4 Phạm vi
- **Trong:** ước tính calo ròng mỗi buổi (cardio, tạ), gộp theo ngày và chống trùng, "ngày bình thường", phần ăn thêm, mục tiêu và carb theo ngày, thẻ thâm hụt, trang Cách tính, cài đặt bật / tắt.
- **Ngoài:** phần cộng chuyển sang hôm sau khi tập tối; tự học hệ số riêng từ đồng hồ; EPOC.

### 1.5 Yêu cầu chức năng
| ID | Yêu cầu | Ưu tiên | Câu chuyện |
|---|---|---|---|
| FR-1 | Mỗi buổi hiện "calo vận động" (ròng), khoảng sai số và nguồn (đồng hồ / tốc độ / nhịp tim / bảng MET 2024) | Must | US-2 |
| FR-2 | Ghi buổi: chọn môn, thời gian, quãng đường; tuỳ chọn nhịp tim TB; tuỳ chọn số từ đồng hồ kèm loại "calo vận động / tổng calo" | Must | US-2, US-3 |
| FR-3 | Buổi tạ có calo theo thời lượng: "nhiều bài 8–15 lần" 3,5 MET, "bài lớn, nặng" 5,0 MET | Must | US-2 |
| FR-4 | Ngay khi ghi, hiện ảnh hưởng tới hôm nay: "+300 kcal ăn thêm" hoặc "Không cộng thêm" kèm lý do | Must | US-1 |
| FR-5 | Hôm nay: mục tiêu + phần cộng, carb + phần cộng ÷ 4, dòng "Ngày tập nhiều"; thẻ thâm hụt 3 dòng (số, so kế hoạch, công thức) | Must | US-1 |
| FR-6 | Trang "Calo vận động được tính thế nào": ví dụ theo dữ liệu người dùng, so với cách khác, thứ tự nguồn, vì sao 50 %, nguồn | Should | US-3 |
| FR-7 | Cài đặt "Cộng calo ngày vận động nhiều" (mặc định bật) | Must | US-1 |

### 1.6 Quy tắc nghiệp vụ
| ID | Quy tắc |
|---|---|
| BR-1 | Ròng = tổng − BMR ÷ 24 × giờ tập (BMR Mifflin của người dùng), không âm. |
| BR-2 | Thứ tự nguồn: thiết bị → tốc độ (chạy 6,5–25, đi bộ 3–7,5 km/h: ACSM; đạp xe: bảng 2024) → nhịp tim dự trữ (cardio, nhịp ≥ nghỉ + 20) → bảng MET 2024. Chạy, đi bộ: tốc độ trước nhịp tim; đạp xe, bơi: nhịp tim trước tốc độ. Tạ: chỉ bảng. |
| BR-3 | Số thiết bị loại "tổng" ⇒ trừ phần nghỉ; loại "calo vận động" ⇒ dùng nguyên. |
| BR-4 | Calo vận động ngày A(d): có thiết bị ⇒ active_kcal cả ngày + buổi ghi tay không trùng giờ buổi thiết bị; không ⇒ tổng ròng các buổi. |
| BR-5 | Bình thường = TB A 28 ngày cùng nguồn (khi ≥ 14 ngày số liệu); trước đó: thiết bị ⇒ (hệ số − 1,1) × BMR, ghi tay ⇒ lịch tập khảo sát ÷ 7. |
| BR-6 | Phần cộng = làm tròn 10 (50 % × max(0, A − bình thường)); < 50 ⇒ 0; trần 500; tắt ⇒ 0. |
| BR-7 | Mục tiêu ngày = mục tiêu kế hoạch + phần cộng; carb + phần cộng ÷ 4; đạm, béo giữ nguyên. |
| BR-8 | Thâm hụt ngày = nạp − (TDEE ngày đó + phần cộng). Không cộng vận động thường ngày lần nữa. |

## 2. As-is – Hiện trạng
- `packages/core/src/health/cardio.ts`: `estimateMet` (ACSM, bảng đạp xe), `estimateCardioKcal` = MET × kg × giờ (tổng), `sessionKcal` dùng nguyên số nhập.
- `packages/core/src/nutrition/energy.ts`: `activityBonusKcal` (50 %, trần 500, nền theo hệ số) **chưa được gọi**.
- `daily_summaries.active_kcal` lấy từ mẫu `active_energy` (Apple Health / Health Connect).
- Buổi tạ (`workout_sessions`) có giờ bắt đầu / kết thúc, không có calo.

## 3. To-be – Sau khi làm
| Hạng mục | As-is | To-be |
|---|---|---|
| Calo buổi cardio | Tổng | Ròng + khoảng + nguồn |
| Buổi tạ | Không có | 3,5 / 5,0 MET theo thời lượng |
| Nhịp tim | Không dùng cho calo | Nhịp tim dự trữ khi có nhịp nghỉ |
| Ngày tập nhiều | Không cộng | +50 % phần vượt ngày thường, 50–500 kcal |
| Thâm hụt | (canvas cũ) cộng trùng vận động | Nạp − (TDEE + phần cộng) |

## 4. Workflow

```mermaid
flowchart LR
  L[Ghi buổi tập / đồng bộ thiết bị] --> S[Ước tính ròng theo nguồn]
  S --> A[Calo vận động ngày A]
  A --> B{A − bình thường}
  B -->|vượt, cộng ≥ 50| P[+ phần cộng, carb +]
  B -->|không| N[Giữ mục tiêu]
  P --> T[Hôm nay: mục tiêu mới, thẻ thâm hụt]
  N --> T
```

## 5. Thiết kế giao diện
| Artboard | Nội dung | Trạng thái duyệt |
|---|---|---|
| C1 BurnHowV2 | 5 ngày ví dụ, có / không đồng hồ, so với cách khác, thứ tự nguồn, cài đặt, nguồn | Chờ duyệt |
| C2 BurnLogV2 | Ghi buổi tập, ước tính tại chỗ, ảnh hưởng tới hôm nay | Chờ duyệt |
| C3 BurnDayV2 | Hôm nay ngày chạy 10 km: 1.790 + 300, thâm hụt −954 tạm tính, kế hoạch −814 | Chờ duyệt |
| H1–H5 (sửa) | Thẻ thâm hụt bỏ cộng trùng, dòng "Ngày tập nhiều", vạch kế hoạch −550 | Chờ duyệt |

## 6. Dữ liệu, API, cấu hình
- Không cần bảng mới. `health_samples` (cardio_session) metadata thêm `kcal_kind: 'active' | 'total'`, `kcal_method`.
- Cài đặt người dùng: `activity_bonus_enabled boolean default true` (bảng cài đặt hiện có).
- Core: `sessionEnergy`, `hrReserveMet`, `dayActive`, `usualActive`, `targetForDay`; sửa `activityBonusKcal` nhận `usual`.

## 7. Tiêu chí chấp nhận
| ID | Cho trước | Khi | Thì |
|---|---|---|---|
| AC-1 | Nam 28 tuổi, 74 kg, BMR 1.680 | ghi chạy 10 km trong 60 phút | 709 kcal vận động, khoảng 640–780, "Theo tốc độ"; ghi chú app cũ 779 |
| AC-2 | Như AC-1, lịch tạ 4 buổi/tuần, Cấp tốc 1.790 | lưu buổi chạy | Hôm nay +300, mục tiêu 2.090, carb +75 g |
| AC-3 | Như AC-2 | ghi tạ 60 phút | 189 kcal, không cộng (vượt 79 ⇒ 40 < 50) |
| AC-4 | Như AC-2 | ghi đạp 60 km trong 3 giờ | 1.566 kcal, cộng 500 (trần) |
| AC-5 | Đồng hồ ghi 1.330 cả ngày, bình thường 650 | xem Hôm nay | +340 |
| AC-6 | Nạp 1.950 ngày chạy 10 km | xem thẻ thâm hụt | −954 tạm tính, "Kế hoạch −814 · sâu hơn 140", công thức có "TDEE 2.604 + ngày tập nhiều 300" |
| AC-7 | Tắt cài đặt | ngày chạy 10 km | mục tiêu 1.790, không có dòng phần cộng |

## 8. Kiểm thử
| Loại | Nội dung | Trạng thái |
|---|---|---|
| Unit | Bảng mục 5 của nghiên cứu 06, cả hai nguồn; biên 50 / 500; nhịp tim ngoài khoảng | ⬜ |
| Tay | Ghi buổi tay + đồng bộ đồng hồ cùng giờ: chỉ tính một lần | ⬜ |

## 9. To-do
- [x] 2026-12-12 Nghiên cứu, công thức chạy thử, vẽ C1–C3, sửa H1–H5 và P4–P5 trên canvas
- [ ] PO chốt mục 8 của nghiên cứu 06 (hướng C, tập tối, Cấp tốc, hiện khoảng sai số)
- [ ] Ghi `D-xxx` (calo ròng, thứ tự nguồn, 50 % / 50 / 500)
- [x] 2026-12-12 Lõi: calo ròng theo nguồn (đồng hồ → tốc độ → nhịp tim → bảng MET 2024), trừ BMR ÷ 24 × giờ, khoảng sai số; `activityBonus` 50 % / 50 / 500 + test
- [x] 2026-12-12 Hook `useDayEnergy` / `useEnergyRange` / `useEnergyBody` / `useActivityBonusSetting` (`src/features/energy`)
- [x] 2026-12-12 Ghi cardio: công tắc "số từ đồng hồ" (Calo vận động / Tổng calo), thẻ ước tính, thẻ ảnh hưởng tới ngày; trang Cardio và danh sách buổi hiện calo ròng
- [x] 2026-12-12 Trang `/health/activity-kcal` (giải thích + 10 nguồn), công tắc trong Cài đặt (mặc định bật), dòng calo ở tổng kết buổi tạ
- [x] 2026-12-12 Migration `20261214010000_activity_bonus_setting.sql`. Đã áp lên Supabase 12/12 (version `20261212152641`)
- [x] 2026-12-12 Trang Tập và Kế hoạch chi tiết dùng chung phần cộng / lịch tập với Hôm nay (cùng một nguồn số)
- [ ] Kiểm thử trên máy thật với đồng hồ (bộ đọc Apple Health vẫn là bản giả, đường đồng hồ mới có unit test)
- [ ] Mức tạ luôn "nhẹ" 3,5 MET vì chưa lưu mức nặng; số BMR / cân / nhịp nghỉ hôm nay áp cho cả ngày cũ
- [ ] Chưa có ô "Tập tạ" trong màn ghi cardio; chưa có quy đổi "≈ 1 bát cơm"
- [ ] Buổi nhập tay có thể bị tính 2 lần nếu số cả ngày của đồng hồ đã gồm buổi đó mà không có bản ghi buổi tập (giới hạn BR-4)
- [ ] Dọn khoá i18n không còn dùng: `health:cardioLog.kcal`, `kcalEstimate`, `kcalNoWeight`

## 10. Rủi ro và câu hỏi mở
| ID | Câu hỏi / rủi ro | Ai trả lời | Trạng thái |
|---|---|---|---|
| Q-1 | Tập tối sau bữa cuối: có chuyển phần cộng sang sáng hôm sau? | PO | Mở (đề xuất: chưa) |
| Q-2 | Cấp tốc dùng cùng 50 %? | PO | Mở (đề xuất: có) |
| R-1 | Người ghi tay không đều làm "bình thường" thấp, phần cộng cao ⇒ trần 500 và TDEE thích ứng tuần sẽ kéo lại | – | Theo dõi |

## 11. Quyết định
- 2026-12-12 (mặc định khi code, chờ PO chốt mục 8 nghiên cứu 06): hướng C bật sẵn, 50 % phần vượt, 50–500 kcal, hiện khoảng sai số. Q-1 tập tối: chưa chuyển sang sáng hôm sau. Q-2: Cấp tốc dùng cùng 50 %.

## 12. Lịch sử thay đổi
| Ngày | Giai đoạn | Thay đổi | Người |
|---|---|---|---|
| 2026-12-12 | 0 Ý tưởng | PO hỏi ăn như cũ hay ăn thêm ngày chạy / đạp xe dài; chọn tính lại calo tập | PO |
| 2026-12-12 | 2 Thiết kế | Nghiên cứu 06, vẽ C1–C3, sửa thâm hụt ở Hôm nay v2, Thống kê, Kế hoạch chi tiết | Claude Code |
| 2026-12-12 | 3 Duyệt | Tạo hồ sơ, chờ PO | Claude Code |
| 2026-12-12 | 5 Đang code → 6 Review | Code lõi, hook năng lượng, ghi cardio, trang Calo vận động, cài đặt, migration (subagent + tích hợp) | Claude Code |
| 2026-12-12 | 8 Đã phát hành | Áp migration lên Supabase; commit, đẩy lên `main` + `dev`, Cloudflare Pages tự build bản web | Claude Code |
| 2026-12-29 | 8 Phát hành | Giai đoạn 0 "Số đúng": Hôm nay, Tập và máy chủ hỏi cùng một quy tắc "hôm nay có tập không"; chưa có giáo án thì theo ngày tập đã chọn trong khảo sát. Đã phát hành 29/12 (`420343a`) | Claude Code |
