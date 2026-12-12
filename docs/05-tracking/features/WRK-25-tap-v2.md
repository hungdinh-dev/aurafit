# WRK-25 · Tập v2: thẻ chỉ số 30 ngày mở bảng chi tiết

| | |
|---|---|
| **Mã** | `WRK-25` Tập v2. Mã mới 💡 (WRK-23, WRK-24 đã dùng trên canvas cho Lịch tháng, Đổi lịch ngày), thêm vào `FEATURES.md` khi duyệt |
| **Giai đoạn** | 8 Đã phát hành (web, 12/12/2026); chờ PO thử và trả lời câu hỏi mở |
| **Trạng thái** | 🔨 Còn việc mở (xem To-do) |
| **Ưu tiên** | Should |
| **Người quyết định (PO)** | Chủ dự án |
| **Người làm** | Claude Code |
| **Chức năng liên quan** | `WRK-03` lịch tuần · `WRK-07` 1RM, kỷ lục · `WRK-23` Lịch tập tháng · `HLT-08` Calo vận động v2 · `PRG-07` Kế hoạch chi tiết |
| **Thiết kế** | Canvas AuraFit UI Preview, trang "Tập v2": [T1 Tập v2](https://claude.ai/artifact/HAnTsEbBdyLQEkmMmydz6v#artboard-TrainV2) · [T2 chi tiết khối lượng](https://claude.ai/artifact/HAnTsEbBdyLQEkmMmydz6v#artboard-TrainV2Volume) · [T3 chi tiết kcal vận động](https://claude.ai/artifact/HAnTsEbBdyLQEkmMmydz6v#artboard-TrainV2Kcal) |
| **Mẫu tham khảo** | Video màn hình PO gửi 12/12/2026 (app tập, giao diện tối) |
| **Nhánh / PR** | Làm trên `claude/icon-ui-redesign-30d179`, đẩy thẳng lên `main` và `dev` ngày 12/12/2026 (không có PR) |
| **Cập nhật lần cuối** | 2026-12-12 |

---

## 1. BRD – Yêu cầu nghiệp vụ

### 1.1 Bối cảnh
- PO gửi video mẫu: màn Tập có buổi hôm nay, hàng thẻ số lớn, lịch 30 ngày, ô khối lượng và hiệp tuần; chạm thẻ thì bảng chi tiết trượt lên.
- Màn Tập hiện tại (`apps/mobile/app/(tabs)/train.tsx`): thẻ buổi hôm nay, chọn nơi tập, lịch tuần dạng danh sách, chip dẫn sang Hồi phục, Bản đồ cơ, Báo cáo, Thư viện, Giáo án. Không có số liệu tổng hợp ngay trên màn.

### 1.2 Câu chuyện người dùng
| ID | Là … | Tôi muốn … | Để … |
|---|---|---|---|
| US-1 | người tập đều | thấy 30 ngày qua tập bao nhiêu, so với trước | biết mình có tiến bộ không |
| US-2 | người đang cutting | thấy mức tạ có giữ được và calo vận động | biết đang giữ cơ, ăn thêm hôm nào |

### 1.3 Yêu cầu chức năng
| ID | Yêu cầu | Ưu tiên |
|---|---|---|
| FR-1 | Thẻ buổi hôm nay: tên buổi, nhóm cơ, thời lượng, số bài, nơi tập, điểm sẵn sàng, nút Bắt đầu tập | Must |
| FR-2 | Hàng 3 thẻ chỉ số 30 ngày, vuốt sang trang 2: ngày có tập, hiệp, khối lượng (tấn) / giờ tập, kcal vận động, 1RM ước tính bài chính; mỗi thẻ có % so với 30 ngày trước | Must |
| FR-3 | Chạm thẻ mở bảng chi tiết: số lớn, câu giải thích, biểu đồ, Tóm tắt 3–4 dòng, ghi chú cách tính và liên kết | Must |
| FR-4 | Lịch 30 ngày: Tạ / Cardio / Nghỉ / bỏ lỡ / hôm nay; chạm mở bảng chi tiết có lịch 5 tuần | Should |
| FR-5 | Ô Khối lượng (biểu đồ vùng 8 tuần), Hiệp tuần này (cột theo ngày), Cân nặng xu hướng (nối Kế hoạch chi tiết) | Should |
| FR-6 | Hiệu ứng: thẻ trồi lên lần lượt khi mở; số cuộn từng chữ số (lúc mở và khi đổi trang); vuốt ngang đổi trang thẻ; bảng chi tiết kính mờ trượt lên, nền tối, thanh tab ẩn; chữ trong bảng rõ dần, cột mọc, đường tự vẽ; kéo thanh trên cùng xuống để đóng (quá 110 px), chưa đủ thì bật về; ô hôm nay nhịp nhẹ | Should |
| FR-7 | Tôn trọng cài đặt Giảm chuyển động của máy: tắt hết hiệu ứng, bảng mở / đóng ngay | Must |

### 1.4 Quy tắc nghiệp vụ
| ID | Quy tắc |
|---|---|
| BR-1 | Hiệp, khối lượng chỉ tính hiệp làm việc (`isWorkingSet`, `setTonnageKg` trong `core/workout/report.ts`). |
| BR-2 | 1RM ước tính theo Epley, chỉ hiệp 1–10 lần (`core/workout/oneRm.ts`). |
| BR-3 | kcal vận động theo HLT-08 (ròng, theo nguồn); tô màu ngày được ăn thêm. |
| BR-5 | Thời lượng hiệu ứng: mở bảng 0,55 s, đóng 0,26 s, số cuộn 0,9–1,1 s; không chặn thao tác (chạm được ngay khi bảng đang trượt). |
| BR-4 | % so sánh = 30 ngày này so với 30 ngày ngay trước đó; không hiện khi chưa đủ dữ liệu 30 ngày trước. |

## 2. As-is / To-be
| Hạng mục | As-is | To-be |
|---|---|---|
| Số liệu tổng hợp | Phải vào Báo cáo sức mạnh | Ngay trên màn Tập, chạm để xem chi tiết |
| Lịch | Danh sách 7 ngày | Lịch 30 ngày dạng viên + lịch tháng |
| Calo buổi tập | Không hiện | Thẻ kcal vận động (HLT-08) |

## 3. Thiết kế giao diện
| Artboard | Nội dung | Trạng thái duyệt |
|---|---|---|
| T1 TrainV2 | Màn Tập v2, chạm thẻ để mở 7 loại bảng chi tiết | Chờ duyệt |
| T2 TrainV2Volume | Bảng chi tiết khối lượng | Chờ duyệt |
| T3 TrainV2Kcal | Trang 2, bảng chi tiết kcal vận động | Chờ duyệt |

## 4. Tiêu chí chấp nhận (ví dụ người dùng 74 kg, tạ T2, T3, T5, T7)
| ID | Cho trước | Khi | Thì |
|---|---|---|---|
| AC-1 | 14 buổi tạ, 3 buổi cardio trong 30 ngày | mở Tập | thẻ "17 ngày có tập +21 %" |
| AC-2 | Như AC-1 | chạm thẻ kcal vận động | 4.548 kcal; 3 ngày cardio tô xanh, tổng ăn thêm 790 |
| AC-3 | Hiệp nặng nhất squat 90 kg × 5 | xem trang 2 | "~105 kg squat 1RM" |

## 5. To-do
- [x] 2026-12-12 Vẽ T1–T3 trên canvas theo video mẫu
- [x] 2026-12-12 Thêm hiệu ứng theo video (FR-6, FR-7)
- [ ] PO duyệt bố cục, chọn bài chính cho thẻ 1RM (squat cố định hay bài người dùng chọn)
- [ ] Ghi `D-xxx`, thêm mã vào `FEATURES.md`
- [x] 2026-12-12 PO yêu cầu: mô hình phục hồi cơ nằm ngay đầu trang Tập (`RecoveryHero`: số ngày từ buổi cuối, số phần cơ đã hồi, lật trước / sau, mức sẵn sàng); trang Hồi phục chi tiết giữ nguyên
- [x] 2026-12-12 Hook tổng hợp 30 ngày (`src/features/workout/train`), 6 thẻ chỉ số, bảng chi tiết, lịch 30 ngày, khối lượng, hiệp, cân xu hướng, i18n; 22 test
- [x] 2026-12-12 Hiệu ứng làm bằng `Animated` của React Native (native driver) và CSS trên web, không dùng Reanimated vì bản web loại Reanimated (~430 KB). Xem [UI-02](UI-02-hieu-ung.md)
- [x] 2026-12-12 Bảng chi tiết: nút X đóng có trượt xuống; kéo nhanh xuống để đóng (sửa lỗi vuốt nhanh bị mất); kéo ngắn thì bật lại
- [x] 2026-12-12 Calo vận động và phần cộng dùng chung số với Hôm nay (HLT-08)
- [ ] Q-2: thẻ 1RM đang tự chọn bài có 1RM cao nhất
- [ ] Ngày bỏ lỡ mới tính cho giáo án theo thứ cố định; chưa có đường cân theo kế hoạch

## 6. Câu hỏi mở
| ID | Câu hỏi | Ai trả lời | Trạng thái |
|---|---|---|---|
| Q-1 | Giữ các chip dẫn sang Hồi phục, Bản đồ cơ, Thư viện, Giáo án ở đâu (mẫu không có)? Đề xuất: nút ở đầu trang + mục trong bảng chi tiết | PO | Mở |
| Q-2 | Thẻ 1RM: bài cố định hay để người dùng chọn? | PO | Mở |

## 7. Lịch sử thay đổi
| Ngày | Giai đoạn | Thay đổi | Người |
|---|---|---|---|
| 2026-12-12 | 0 Ý tưởng | PO gửi video mẫu màn Tập | PO |
| 2026-12-12 | 2 Thiết kế | Vẽ T1–T3 trên trang "Tập v2" của canvas | Claude Code |
| 2026-12-12 | 2 Thiết kế | PO yêu cầu thêm hiệu ứng; thêm 6 nhóm hiệu ứng theo video | Claude Code |
| 2026-12-12 | 5 Đang code → 6 Review | PO: đưa mô hình phục hồi ra trang Tập, hiệu ứng cho mọi trang. Code trang Tập v2 (subagent + tích hợp), chạy thử web | Claude Code |
| 2026-12-12 | 8 Đã phát hành | Commit, đẩy lên `main` + `dev`, Cloudflare Pages tự build bản web | Claude Code |
