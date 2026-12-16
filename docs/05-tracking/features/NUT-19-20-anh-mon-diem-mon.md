# NUT-19 · NUT-20 · Ảnh món của bạn, Điểm món và màn Chi tiết món

| | |
|---|---|
| **Mã** | `NUT-19` Ảnh món của bạn (thêm, đổi, xoá) · `NUT-20` Điểm món / điểm bữa 0–100. Mã đề xuất 💡 (16/12/2026), đã ghi vào `FEATURES.md` §10.1 |
| **Giai đoạn** | 2 Code: màn 90 và 91 xong 16/12; điểm bữa và ảnh bữa ở 61b chưa làm |
| **Trạng thái** | 🟡 Một phần. Câu hỏi mở theo đề xuất: chấm cả đồ uống, ảnh riêng tư, trọng số 60/20/10/10, chạm thẻ mở 90 còn "+" thêm nhanh |
| **Ưu tiên** | Should (NUT-19) · Must (NUT-20) – đề xuất |
| **Người quyết định (PO)** | Chủ dự án |
| **Người làm** | Claude Code |
| **Chức năng liên quan** | `NUT-02` Ảnh + AI · `NUT-05` Món của tôi · `NUT-08` Nhật ký · `NUT-12` Chất xơ, natri · `NUT-13` Khẩu phần kiểu Việt · `NUT-15` Thư viện món Việt |
| **Thiết kế** | Canvas AuraFit UI Preview: [61b Chi tiết bữa ăn v2](https://claude.ai/artifact/HAnTsEbBdyLQEkmMmydz6v#artboard-MealDetailV2) (trang NUT, bên phải màn 61) · [90 Chi tiết món](https://claude.ai/artifact/HAnTsEbBdyLQEkmMmydz6v#artboard-FoodDetail) · [91 Vì sao điểm món](https://claude.ai/artifact/HAnTsEbBdyLQEkmMmydz6v#artboard-FoodScore) (cả hai ở trang NUT) |
| **Tham khảo** | Tiêu chí chấm món PO gửi 16/12 (calo + macro so mục tiêu, mật độ dinh dưỡng, mức chế biến, cách nấu, độ no, lưu ý món Việt). Ảnh chụp quảng cáo một app đếm calo khác do PO gửi 16/12 (điểm dinh dưỡng, bảng thành phần đầy đủ, ô khẩu phần + đơn vị). Chỉ lấy ý tưởng chức năng, không chép giao diện hay tên |
| **Cập nhật lần cuối** | 2026-12-16 |

## Đã làm (16/12/2026)

- **Core:** `packages/core/src/nutrition/foodScore.ts`: `guessFoodProfile` (mức chế biến, cách nấu đoán từ tên, nhóm món, loại VDD), `scoreFood`, `goalFit`; 22 test.
- **Quy tắc thiếu số:** phải có đạm và natri mới chấm. Thiếu chất xơ, đường hay béo bão hoà thì phần đó 0 điểm, thẻ ghi "Ước lượng" và "Chưa tính …". Lý do: món VDD không bao giờ ghi đường và béo bão hoà. Kết quả: 953/1.071 món VDD, 403/834 nguyên liệu có điểm.
- **Màn 90** (`components/FoodDetail.tsx`) thay `PortionEditor`: ảnh lớn, nút quay lại, tim lưu Món của tôi, "Thêm ảnh của bạn", kcal và % ngày, thẻ điểm + hợp mục tiêu, số lượng + đơn vị (phần / gam), bảng dinh dưỡng có Nước, béo bão hoà, cholesterol, thanh dưới chọn bữa + Thêm.
- **Màn 91** (`components/FoodScoreView.tsx`): 4 nhóm điểm với từng tiêu chí, hợp mục tiêu, cách tính và nguồn.
- **NUT-19:** bảng `food_photos` (RLS theo chủ, ảnh trong `<uid>/foods/`), hook `useFoodPhoto`, `useSetFoodPhoto`, `useRemoveFoodPhoto`.
- **Dữ liệu kho:** migration `20261216080000` thêm béo bão hoà, cholesterol, nước từ bảng gốc VDD (bỏ số sai: béo bão hoà lớn hơn chất béo, cholesterol của 7 món lỗi); RPC `food_catalog_v3`. Migration `20261216090000` sửa 16 món ghi chất xơ bằng mg / μg (thực ra là gam).


---

## 1. Hiện trạng trong code (16/12/2026)

| Phần | Đã có | Còn thiếu |
|---|---|---|
| Ảnh bữa | Chụp hoặc chọn ảnh → Storage `meal-photos/<user_id>/…` → AI phân tích (`/food/confirm`). Ảnh hiện ở Nhật ký và màn 61 | Bữa ghi tay, mã vạch, Món của tôi **không thêm được ảnh**. Không đổi hoặc xoá ảnh sau khi ghi |
| Món trong kho (`foodDb.ts`, 240 món) | kcal, đạm, carb, béo, xơ, đường, natri; béo bão hoà, cholesterol, caffeine qua `foodExtras.ts` có nguồn USDA | Không có màn chi tiết riêng: chạm món là thêm vào khay. Chưa hiện nguồn số liệu cho người dùng |
| Món AI đoán | Gemini trả `sodium_mg`, `sat_fat_g` (có thể null) | – |
| Điểm | Điểm **ngày** 0–100 (`COA-01`) | Chưa có điểm cho **món / bữa** |

## 2. NUT-19 · Ảnh món của bạn

**Câu chuyện:** Tôi ghi bữa bằng tay hoặc mã vạch nhưng vẫn muốn có ảnh để nhớ và để chia sẻ story. Tôi chụp nhầm và muốn đổi ảnh mà không làm hỏng số liệu.

Luồng (màn 61b, 90):
1. Bữa chưa có ảnh: khung nét đứt "Thêm ảnh bữa này" với hai nút Chụp ảnh / Chọn ảnh.
2. Bữa có ảnh: ảnh lớn đầu trang (300 px), nút "Đổi ảnh" mở bảng: Chụp ảnh mới · Chọn từ thư viện · Phân tích lại bằng AI · Xoá ảnh.
3. Đổi / thêm / xoá ảnh **không gọi AI, không đổi số liệu**. Chỉ "Phân tích lại" mới tốn 1 lượt AI và thay các món.
4. Xoá ảnh có Hoàn tác 10 giây; file trong Storage xoá thật sau khi hết hoàn tác.
5. Món trong kho (màn 90): "Thêm ảnh của bạn" thay hình minh hoạ cho riêng người đó; số liệu USDA giữ nguyên.

Kỹ thuật:
- Bữa: dùng lại cột `meal_entries.photo_path` và bucket `meal-photos` (đã có RLS theo thư mục người dùng). Thêm hàm `replaceMealPhoto` / `removeMealPhoto` trong `apps/mobile/src/features/nutrition/api.ts`; xoá file cũ sau khi lưu file mới.
- Món của tôi: thêm cột `saved_foods.photo_path` (migration mới, cùng ràng buộc thư mục).
- Món trong kho: bảng mới `food_photos(user_id, builtin_id, photo_path, created_at)`, khoá `(user_id, builtin_id)`. `FoodThumb` ưu tiên ảnh này trước hình minh hoạ.
- Nén ảnh trên máy (cạnh dài 1280 px, JPEG 0,8) trước khi tải, giống luồng NUT-02.

## 3. NUT-20 · Điểm món / điểm bữa

**Câu chuyện:** Trước khi thêm món, tôi muốn biết nhanh món đó lành tới đâu, có hợp mục tiêu của tôi không, và vì sao.

Công thức **của AuraFit** (PO duyệt hướng 16/12: tự tính nhưng theo các tiêu chí phổ biến của app chấm món). Ngưỡng lấy từ nguồn công khai, còn cách cộng trừ là của AuraFit và **chưa được nghiên cứu kiểm chứng**. Màn 91 phải ghi rõ điều này. Tính trên máy, không AI.

Hai kết quả tách riêng:
- **Điểm chất lượng 0–100:** giống nhau với mọi người, để so món với món.
- **Hợp mục tiêu:** Hợp / Cân nhắc / Vượt, theo kế hoạch của từng người. Không gộp vào điểm để điểm không đổi khi đổi mục tiêu.

### 3.1 Điểm chất lượng = 4 nhóm

| Nhóm | Tối đa | Cách tính | Nguồn ngưỡng |
|---|---|---|---|
| Dinh dưỡng | 60 | Gốc 30. Đạm (4·g/kcal) ≥ 25 %: +12, 15–25 %: +6. Chất xơ mỗi 100 kcal ≥ 3 g: +10, ≥ 1,5 g: +5. Béo bão hoà (9·g/kcal) 10–15 %: −5, > 15 %: −10. Đường (4·g/kcal) > 10 %: −4, > 25 %: −10. Natri mỗi 100 kcal > 150 mg: −4, > 300 mg: −10. Kẹp 0–60 | WHO: béo bão hoà < 10 % năng lượng (2023), đường tự do < 10 % (2015), natri < 2.000 mg/ngày (2012). Chất xơ 14 g/1.000 kcal (Dietary Guidelines for Americans). Kho chỉ có đường **tổng** nên trừ nhẹ |
| Mức chế biến | 20 | Nguyên bản (NOVA 1) 20 · món tự nấu từ đồ tươi 16 · đồ chế biến (giò, chả, đồ hộp; NOVA 3) 10 · siêu chế biến (mì gói, xúc xích, nước ngọt, bánh kẹo; NOVA 4) 0 | Thang NOVA (Monteiro và cộng sự, Đại học São Paulo) |
| Cách nấu | 10 | Hấp, luộc, sống, nướng không dầu 10 · xào, kho, nướng có dầu 6 · chiên ngập dầu 0 · chưa rõ 5. Bữa nhiều món: bình quân theo kcal | Lượng dầu thêm vào, dùng lại `COOKING_METHODS` của NUT-16 |
| Độ no | 10 | Mật độ năng lượng: < 1,5 kcal/g 10 · 1,5–4 kcal/g 5 · > 4 kcal/g 0 | Các mức mật độ năng lượng thấp / vừa / cao trong nghiên cứu về độ no (Rolls) |

Mức: 80–100 Tốt · 60–79 Khá · 40–59 Trung bình · 0–39 Nên hạn chế.

**Cố ý chưa chấm:** chỉ số đường huyết (GI) và vi chất, vì kho chưa có số đáng tin. Cholesterol không trừ điểm (hướng dẫn hiện hành không đặt mức trần chung) nhưng vẫn hiện số mg.

**Thiếu dữ liệu:** một chỉ số dinh dưỡng null thì tiêu chí đó tính 0 và ghi "chưa đủ dữ liệu"; thiếu từ 2 chỉ số trở lên thì không hiện điểm. Chưa rõ mức chế biến hay cách nấu thì lấy mức giữa (10 và 5).

### 3.2 Hợp mục tiêu

So món / bữa với phần còn lại của **bữa đó** hôm nay. Phần của bữa lấy theo `mealSplit()` của Thực đơn (mặc định sáng 25 %, trưa 35 %, tối 30 %, phụ 10 %):
- kcal ≤ phần bữa: ✓ · ≤ 115 %: Cân nhắc · hơn nữa: Vượt.
- Đạm (giảm mỡ, recomp, tăng cơ): đủ phần đạm của bữa thì ✓; thiếu thì gợi ý món thêm, không hạ nhãn.
- Chất béo / carb: món làm cả ngày vượt mục tiêu hơn 10 % thì Cân nhắc.
- Tăng cơ: món chính dưới 60 % phần kcal của bữa thì nhắc "hơi ít năng lượng".

### 3.3 Món Việt và bức tranh cả ngày

- Món AI đoán hoặc món hỗn hợp ăn ngoài hiện nhãn **Ước lượng**. Màn 91 giải thích dầu, nước sốt, topping lệch nhiều giữa các quán và chỉ chỗ sửa cách nấu, khẩu phần (màn 62).
- Câu cố định ở màn 91: một món điểm thấp vẫn ổn nếu các bữa khác cân lại, kèm liên kết tới điểm ngày (COA-01).

### 3.4 Dữ liệu cần thêm

- `foodDb.ts`: thêm `processing` (1 / 2 / 3 / 4) và `cooking` mặc định cho 240 món, test bắt buộc mọi món có hai trường này.
- Prompt `meal-analysis.ts`: thêm `processing` và `cooking_method` cho từng món AI đoán.
- Mật độ năng lượng cần khối lượng: món kho có `serving.grams`, món AI có `grams` ước lượng.

### 3.5 Ví dụ đã tính (khớp canvas)

- Trứng vịt luộc, 1 quả 70 g (USDA #172189): dinh dưỡng 30 + 12 − 10 = 32; chế biến 20; luộc 10; 1,9 kcal/g nên độ no 5. **67 – Khá.** Bữa sáng giảm mỡ: hợp, còn thiếu 22 g đạm.
- Bữa trưa cơm gà xối mỡ (640 kcal, 44 g đạm, natri 1.450 mg, khoảng 660 g): dinh dưỡng 30 + 12 − 4 = 38; món tự nấu 16; cách nấu bình quân 1 (gà chiên chiếm 88 % kcal); 0,97 kcal/g nên độ no 10. **65 – Khá, ước lượng.** Hợp: vừa 752 kcal của bữa trưa.

Hiển thị: thẻ điểm + nhãn hợp mục tiêu ở 90 (món) và 61b (bữa) → chạm mở 91 "Vì sao".

## 4. Cải thiện màn món sẵn có (màn 90)

Lấy từ 2 ảnh cuối PO gửi:
- **Bảng thành phần đầy đủ** theo khẩu phần đang chọn: năng lượng, nước, carb (đường tổng, chất xơ), đạm, béo (bão hoà), cholesterol, natri. Hàng con thụt lề như nhãn dinh dưỡng.
- **Ô khẩu phần + đơn vị** (quả / gam; tô, chén… theo NUT-13) và chip ½ · 1 · 1½ · 2; mọi số tính lại ngay.
- **Nguồn số liệu** ngay dưới tên món ("USDA FoodData Central #…", "Viện Dinh dưỡng"), để người dùng biết số đã kiểm duyệt.
- **Nút Thêm cố định** dưới đáy, chọn bữa ngay tại đó.
- Vitamin và khoáng chất: **chưa có trong kho**. Màn 90 ghi rõ "chưa có", không bịa số. Giai đoạn 2: thêm canxi, kali, sắt, magie, vitamin A/C/D từ cùng mã USDA cho món đơn (trứng, thịt, rau, trái cây); món hỗn hợp để trống.

## 5. Thứ tự làm đề xuất

| Bước | Việc | Ước lượng |
|---|---|---|
| 1 | Gắn `processing`, `cooking` cho 240 món + thêm vào prompt AI | 1 ngày |
| 1b | `foodScore.ts` (điểm chất lượng) + `goalFit.ts` (hợp mục tiêu) + test | 1 ngày |
| 2 | Màn 90 `/food/[id]`: bảng thành phần, khẩu phần, nguồn, thẻ điểm; chạm món ở Thêm món mở màn này (giữ nút "+" thêm nhanh) | 1,5 ngày |
| 3 | Màn 91 Vì sao điểm | 0,5 ngày |
| 4 | Màn 61b: ảnh đầu trang + thẻ điểm bữa | 1 ngày |
| 5 | NUT-19: đổi / thêm / xoá ảnh bữa; migration `saved_foods.photo_path`, `food_photos` | 1,5 ngày |
| 6 | Giai đoạn 2: vi chất USDA cho món đơn | 1–2 ngày |

## 6. Câu hỏi mở cho PO

1. Chạm một món ở Thêm món: mở màn 90 (chậm hơn một chạm) hay giữ thêm thẳng vào khay, màn 90 chỉ mở bằng nút "i"? Đề xuất: chạm tên mở 90, nút "+" vẫn thêm thẳng.
2. ~~Điểm có cá nhân hoá theo mục tiêu không?~~ Đã chốt 16/12: điểm chất lượng chung, độ hợp mục tiêu là thẻ riêng.
3. Hiện điểm cho cả đồ uống (trà sữa, bia)? Đề xuất: có, vì đây là chỗ điểm giúp nhiều nhất.
4. Ảnh món trong kho có cho chia sẻ cho người khác không? Đề xuất: không, chỉ riêng mình.
5. Trọng số 60 / 20 / 10 / 10 có hợp ý không, hay muốn cách nấu nặng hơn (món Việt chiên rán nhiều)?
