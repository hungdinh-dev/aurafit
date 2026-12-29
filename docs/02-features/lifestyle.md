# Module: Health tracking (Sức khoẻ)

**Trạng thái:** 🟧 Thiết kế nháp · **Ưu tiên:** Must – làm hoàn chỉnh (D-012)

Gồm: **Giấc ngủ, Nước, Cân nặng**, cộng **Vận động** đọc từ thiết bị. Lượng nạp vào nằm ở `nutrition.md`. Đọc sách, giới hạn MXH, cardio ngoài gym để sau MVP.

## 1. Mô hình dữ liệu chuẩn (D-019)

Mọi chỉ số sức khoẻ, dù từ nguồn nào, đều đi vào **một dạng chung**:

| Trường | Ý nghĩa |
|---|---|
| `type` | `weight`, `sleep_session`, `water`, `steps`, `active_energy`, `resting_hr`… |
| `value` + `unit` | Luôn quy về đơn vị chuẩn: kg, phút, ml, kcal, bpm |
| `start_at`, `end_at` | Thời điểm (UTC); `end_at` cho dữ liệu có khoảng như giấc ngủ |
| `source` | `manual`, `apple_health`, (sau này) `garmin`, `google_fit`… |
| `source_id` | Mã bản ghi ở nguồn gốc – dùng để **không nhập trùng** |
| `metadata` | Phần riêng: chất lượng ngủ 1–5, các giai đoạn ngủ… |

- **Nhập tay làm trước**; nguồn thiết bị chỉ là thêm một "adapter" ghi vào cùng bảng.
- **Apple Watch** ghi vào Apple Health. **Garmin Forerunner** đồng bộ được sang Apple Health qua app Garmin Connect ⇒ trên iOS, **một adapter Apple Health phủ được cả hai**.
- Trùng dữ liệu (vừa nhập tay vừa có từ đồng hồ): ưu tiên **thiết bị > nhập tay**, người dùng có thể đổi.
- **Tổng theo ngày** (`daily_health_summary`) được tính sẵn từ bảng gốc để vẽ biểu đồ tuần/tháng/năm nhanh (D-018).

## 2. Cân nặng (D-020)

**Cập nhật ngắn hạn có lợi hơn không?** – Có, nhưng với **xu hướng**, không phải từng lần cân:
- Cân nặng có thể lệch **±1–2 kg chỉ trong một ngày** (nước, muối, thức ăn trong ruột).
- Nếu chỉnh TDEE theo từng lần cân, mục tiêu kcal sẽ nhảy loạn và người dùng mất niềm tin.
- Cách đúng: **cân thường xuyên**, app tính **cân nặng xu hướng** (trung bình trượt có trọng số, tính cả những ngày không cân) mỗi ngày, và **chỉ xem lại mục tiêu mỗi tuần một lần**.

**Thiết kế:**
- App gợi ý: **cân mỗi sáng** sau khi đi vệ sinh, trước khi ăn; tối thiểu **3 lần/tuần**.
- Nhắc cân theo lịch người dùng chọn (mặc định 7:00 các ngày đã chọn); không nhắc nếu đã có dữ liệu từ cân thông minh qua Apple Health.
- Biểu đồ hiện cả **điểm cân thật** (chấm mờ) và **đường xu hướng** (đường đậm).
- **Tối Chủ nhật**: app so cân nặng với phần ăn thật để ước tính lại mức tiêu hao, rồi **đề nghị**. Người dùng bấm đồng ý thì mục tiêu mới đổi (D-050). Mỗi lần xem lại được lưu, kể cả khi không đề nghị gì.
  - Điều kiện: đủ 21 ngày kể từ lần cân đầu, ≥ 4 lần cân và ≥ 10 ngày ghi ăn trong 14 ngày.
  - Đề nghị **giảm** cần chắc hơn: ≥ 12/14 ngày ghi ăn, ăn đạt ≥ 95 % mục tiêu, mục tiêu chưa ở sàn an toàn. Thiếu một điều thì giữ nguyên và nói rõ lý do.
  - Mỗi lần tối đa 150 kcal. Chênh dưới 75 kcal hoặc còn trong sai số thì không hỏi. Kết quả luôn trong 1,1–2,5 × BMR.
  - Người dùng giữ nguyên thì 14 ngày sau mới đề nghị lại cùng chiều.
  - Một lần cân lệch khoảng 3 kg trở lên so với dự đoán thì bỏ qua (gõ nhầm). Cân nặng nhảy rồi ở yên mức mới có thể do đổi cân: app tính thêm một lần theo cách hiểu đó và chỉ đề nghị điều cả hai cách cùng ủng hộ.
  - Cách tính: bộ lọc Kalman theo từng ngày với ba ẩn số (mô cơ thể, mức tiêu hao, dao động nước), `packages/core/src/health/adaptiveTdee.ts`. Các số trên là quy tắc của AuraFit, thử trên người giả lập biết trước mức tiêu hao (`adaptiveTdee.sim.test.ts`). Cách cũ dùng xu hướng 14 ngày nên đường xu hướng đi sau cân thật, và cắt nhầm 150 kcal mỗi tuần của người đang giảm đúng kế hoạch.
- Thiếu dữ liệu → **giữ nguyên** mục tiêu và nhắc người dùng cân/ghi ăn đều hơn.

## 3. Giấc ngủ

- **Nhập tay** (mỗi sáng, 1 màn): giờ đi ngủ, giờ dậy (mặc định theo hôm qua), chất lượng 1–5 sao.
- **Apple Health**: đọc phiên ngủ (Apple Watch, Garmin…) – tự điền, người dùng chỉ chấm chất lượng.
- **Mục tiêu**: thời lượng theo tuổi (người lớn 7–9 giờ, người dùng chỉnh được) và **giờ dậy đều đặn** (lệch ≤ 30 phút so với giờ mục tiêu).
- Chỉ số: thời lượng, độ đều giờ dậy (7 ngày), chất lượng trung bình.

## 4. Nước

- **Mục tiêu** mặc định ≈ **35 ml/kg** cân nặng, cộng thêm ngày tập (≈ +500 ml); người dùng chỉnh được.
- **Ghi 1 chạm**: nút ly đặt sẵn (250 ml, 500 ml, chai tự đặt). Nhấn giữ để chọn ly khác.
- **Nhắc thông minh** thay vì cố định 10–15 phút (mâu thuẫn C3):
  - Chỉ nhắc trong **giờ thức** (từ giờ dậy đến 1 tiếng trước giờ ngủ).
  - Khoảng cách nhắc tuỳ **lượng còn thiếu so với tiến độ** trong ngày: đang chậm thì nhắc dày hơn (tối thiểu 45 phút), đủ rồi thì ngừng.
  - Mức huấn luyện viên (`gamification.md`) quyết định độ dày nhắc.
- Đồ uống ghi ở Nutrition (cà phê, trà sữa) **không** tự cộng vào nước trong MVP, để tránh phức tạp.

## 5. Vận động (chỉ đọc từ thiết bị)

- Bước chân, năng lượng vận động từ Apple Health → hiển thị trên màn Hôm nay và dùng cho mục 7 trong `nutrition.md`.
- Không nhập tay trong MVP.

## 6. Theo dõi sức khoẻ v2 (12/2026)

Chỉ để theo dõi và định hướng, **không chẩn đoán**. Công thức và nguồn: trang admin "Công thức & nguồn", nhóm *Tim mạch & theo dõi thêm*.

- **Thực phẩm chức năng / thuốc** (`supplements`, `supplement_logs`): tên, liều, 1–6 lần/ngày gắn với mốc (sau ăn sáng…) và giờ nhắc, ngày trong tuần, thành phần, số còn lại. Tick "Đã uống / Bỏ qua"; mức đều đặn 7/30 ngày; báo sắp hết khi ≤ 7 ngày. **Không tính vào điểm ngày** – chỉ hiện danh sách trên Hôm nay. Nhắc giờ: chỉ app native; web chờ Web Push. App không gợi ý sản phẩm hay liều.
- **Huyết áp** (`health_samples` type `blood_pressure`, value = tâm thu, `metadata.diastolic`): phân độ ESC/ESH 2018, trung bình 7 ngày.
- **Vòng eo** (type `waist`): ngưỡng IDF 2006 cho người châu Á (nam 90, nữ 80 cm), tỉ lệ eo/chiều cao.
- **Xét nghiệm** (type `lab_result`, `metadata.test`): cholesterol toàn phần, LDL, HDL, triglycerides, đường huyết đói, HbA1c, acid uric. Lưu một đơn vị chuẩn (mmol/L, %, µmol/L), nhập được mg/dL. Khoảng trên phiếu luôn ưu tiên; nhóm chung theo ATP III (mỡ máu) và ADA (đường huyết).
- **Tâm trạng** (type `mood`, 1–5 + căng thẳng 1–5) và bài thở chậm 4–6 giây × 6 vòng (quy ước AuraFit, chưa có nguồn).
- Xuất dữ liệu (`export_my_data`) và xoá tài khoản tự bao gồm hai bảng mới (có `user_id`).

## 7. Check-in sáng (HLT-02, HLT-04; 29/12/2026)

Một bảng khoảng 15 giây cho cân nặng, giấc ngủ, cảm giác (1–5). Bản vẽ: canvas CI1. Mở từ dòng mời ở Hôm nay (4:00 đến 12:00, ẩn được) hoặc việc Check-in sáng ở tab Kế hoạch.

- Số mờ là số gợi ý (lần cân gần nhất, giờ ngủ mọi khi). **Chỉ lưu khi người dùng sửa hoặc đánh dấu**: lưu số chưa ai xác nhận thì cân nặng trông như đứng yên và mức calo bị tính sai.
- Lưu xong app trả lời một câu theo luật (`checkinReply` trong `packages/core`), kèm "Vì sao nói vậy?". 7 giờ ngủ có nguồn (National Sleep Foundation 2015), các ngưỡng khác là quy tắc riêng. Không phải chẩn đoán.
- Thấy mệt (1 hoặc 2 trên 5) mà hôm nay còn buổi tập dài hơn 20 phút: đổi được sang **bản 20 phút** (giữ bài chính, bớt hiệp, bớt nghỉ), chỉ cho hôm nay.
- Cảm giác lưu ở `health_samples`, loại `feeling`. Chưa dùng để chấm điểm.

## Câu hỏi mở

Xem `01-discovery/open-questions.md`: **LS-5**, **LS-6** (sau MVP).

## Tiêu chí chấp nhận (bản nháp)

- Ghi nước ≤ **1 chạm**; ghi giấc ngủ ≤ **3 chạm**; ghi cân nặng ≤ **3 chạm**.
- Cùng một phiên ngủ từ Apple Health không bị nhập trùng khi đồng bộ lại.
- Mục tiêu kcal **không đổi** giữa các ngày trong tuần, trừ khi người dùng tự sửa.
