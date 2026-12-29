# Module: Today & Progress

**Trạng thái:** 🟧 Thiết kế nháp · **Ưu tiên:** Must (màn Hôm nay), Should (thống kê dài hạn)

## Mục tiêu

Cho người dùng thấy **hôm nay cần làm gì** và **mình đang tiến bộ ra sao** – lý do quan trọng nhất để họ quay lại.

## 1. Màn "Hôm nay" (màn chính của app)

Từ trên xuống:
1. **Lời chào của huấn luyện viên** + điểm ngày tạm tính + streak 🔥 + số khiên 🛡️.
2. **Dinh dưỡng**: vòng kcal còn lại, thanh macro, nút **+ Thêm món** lớn.
3. **Nước**: thanh tiến độ + nút ly 1 chạm.
4. **Giấc ngủ đêm qua**: thời lượng, chất lượng (nếu chưa ghi → nút ghi nhanh).
5. **Buổi tập hôm nay**: tên buổi, số bài, nút Bắt đầu – hoặc "Ngày nghỉ".
6. **Cân nặng**: nếu hôm nay là ngày cần cân → ô nhập nhanh.

## 2. Thống kê theo ngày / tuần / tháng / năm (D-018)

- Dữ liệu gốc lưu theo ngày; tuần/tháng/năm là **tổng hợp** (trung bình, tổng, % ngày đạt).
- Mỗi chỉ số có biểu đồ với bộ chọn **T · Th · N** (tuần, tháng, năm):
  - kcal so với mục tiêu
  - protein
  - cân nặng (điểm cân thật + đường xu hướng)
  - giấc ngủ
  - nước
  - khối lượng tập
- **Một nguồn số**: kcal, đạm, tinh bột, béo của mọi biểu đồ và trang Thống kê đọc thẳng từ bữa ăn (`intake_series`), nên ghi bù là thấy ngay. Trung bình chia cho số ngày **có ghi**; ngày chưa ghi là khoảng trống, không phải 0.
- **Heatmap kiểu GitHub** theo **điểm ngày**: ô càng đậm điểm càng cao; ô ⭐ có viền vàng. Bấm vào ô → xem chi tiết ngày đó (bữa ăn, ngủ, buổi tập).
- **Tổng kết tuần** (mỗi Chủ nhật): điểm trung bình, ngày tốt nhất, chỉ số tăng/giảm nhiều nhất, đề nghị đổi mức calo (nếu có).

## 3. Kỷ lục & sức khoẻ tim mạch

- **PR và 1RM ước tính** cho từng bài tập (xem `workout.md`). Server ghi kỷ lục mỗi đêm từ các set đã lưu; lần đầu của một bài là mốc xuất phát, không tính là kỷ lục. Danh sách ở Sức mạnh → Kỷ lục.
- **Tuổi tim mạch** (Nes et al. 2014): để **sau MVP**. Chỉ hiển thị kèm ghi chú "ước tính, không phải chẩn đoán" (PI-2).

## 4. Kế hoạch tuần (PRG-07, HLT-07, ONB-06; 29/12/2026)

Vòng lặp của app: tab Kế hoạch (ba việc tuần này) → Hôm nay (làm và ghi) → Buổi hẹn tuần (khá hơn chưa, đổi gì) → ba việc tuần sau. Bản vẽ: canvas P6, HT1–HT6. Database: [11-weekly-rhythm.md](../04-database/11-weekly-rhythm.md). Mọi ngưỡng ở trang Công thức & nguồn (`/admin/sources`).

**Tab Kế hoạch `/plan`**

- Tuần mấy trên 12, chặng nào, cân nặng so với kế hoạch bằng một câu. Tuần đếm từ ngày đặt mục tiêu; đặt từ thứ Sáu thì tuần 1 bắt đầu thứ Hai sau.
- Đề nghị mức calo (HLT-03): từ bao nhiêu thành bao nhiêu, vì sao, dựa trên bao nhiêu ngày. Đồng ý thì có hiệu lực từ ngày mai, hoàn tác được trong 24 giờ. Chưa đủ dữ liệu thì nói còn thiếu gì.
- Ba việc tuần này: một việc ăn, một việc vận động, một việc cơ thể. App tự đếm từ nhật ký, đổi việc lúc nào cũng được. Không cộng, không trừ điểm và XP.
- Ba chặng, ăn mỗi ngày kèm "Vì sao ra số này", sửa kế hoạch. Phần tính chi tiết ở `/plan/details`.
- Tuần đầu tiên thay ba việc bằng 7 ngày đầu (ONB-06), app tự đánh dấu khi thấy đã làm, theo thứ tự nào cũng được.

**Buổi hẹn tuần `/plan/meeting`**, mở từ 17:00 Chủ nhật đến hết thứ Tư, khoảng 2 phút

1. Dữ liệu đủ chưa: hỏi những ngày chưa ghi hoặc ghi rất ít, chọn Ghi bù, Không tính, hay Đúng là ăn ít. Từ 3 ngày trở lên thì có thêm một nút bỏ hết ra khỏi phép tính. Câu trả lời chỉ đổi phép tính calo và trung bình, không đổi điểm.
2. Khá hơn ở đâu: mức tạ, cân nặng theo xu hướng, ngày đủ đạm, giấc ngủ, số ngày tập, so với tuần trước và tuần đầu.
3. Một điều đáng chú ý: hai thói quen đi cùng nhau trong 8 tuần gần nhất, kèm mức chắc chắn. App hỏi "Bạn thấy có đúng không?" chứ không nói cái này gây ra cái kia. Trả lời "Không hẳn" thì điều đó không được nêu lại nữa; điều đã nêu thì ít nhất 4 tuần sau mới nêu lại.
4. Tuần tới đổi gì: giữ, thêm một việc, hoặc làm nhẹ lại; có đề nghị calo thì trả lời luôn ở đây, trả lời xong mới chốt được.

Làm vào Chủ nhật thì app nói "tuần này" và "tuần tới"; làm từ thứ Hai đến thứ Tư thì nói "tuần trước" và "tuần này". Chỉ lưu khi bấm chốt: rời màn rồi quay lại thì tiếp đúng bước đang dở, tắt hẳn app thì làm lại từ đầu, riêng câu trả lời về ngày chưa ghi đã được lưu ngay.

Dưới 4 ngày ghi ăn thì không kết luận gì, chỉ chọn một việc nhỏ cho tuần tới. Làm vào thứ Ba hoặc thứ Tư thì "mỗi ngày" chỉ tính những ngày còn lại của tuần. Dưới 3 lần cân thì phần ăn, tập và ngủ vẫn so như thường; app chỉ nói rõ là cân ít nên chưa nói được nhiều về cân nặng.

## Câu hỏi mở

**PI-3** (ảnh body theo thời gian).

## Tiêu chí chấp nhận (bản nháp)

- Màn Hôm nay mở ra là thấy ngay việc còn thiếu, không cần cuộn với nội dung 1–4.
- Biểu đồ năm tải trong < 1 giây (dùng bảng tổng hợp theo ngày).
