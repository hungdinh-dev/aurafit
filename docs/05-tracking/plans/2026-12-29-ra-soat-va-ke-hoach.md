# Rà soát toàn bộ dự án và kế hoạch cải thiện · 29/12/2026

Nguồn: yêu cầu của PO ngày 29/12/2026: (1) rà soát mọi chức năng đã và chưa phát triển, (2) tự nghĩ và lập kế hoạch cải thiện cả chức năng lẫn giao diện, mục đích vẫn là một app giúp người dùng phát triển bản thân.

Trạng thái: PO chọn **sửa số và vẽ song song** (29/12). Việc 0 đã khoá trên máy chủ cùng ngày; giai đoạn 0 đã code, chờ phát hành. PO chọn làm ba trong bốn màn đã vẽ (Kế hoạch, check-in sáng, Buổi hẹn tuần), thêm Ghi chú và lịch chung; ba màn và hai phần đó đã code 29/12, chờ phát hành. Màn Hôm nay giữ nguyên, PO sẽ có kế hoạch riêng. Bản được rà: `921cac5`, đang chạy ở https://aurafit-cxp.pages.dev.

Kho mã đang để công khai, nên tài liệu này không ghi số liệu sức khoẻ của cá nhân nào.

## 1. Kết luận

1. AuraFit làm tốt hai việc: **ghi món từ kho món Việt** và **ghi buổi tập theo lịch**. Gần như mọi lần dùng thật nằm ở hai chỗ này.
2. Phần còn lại rộng nhưng không nối với nhau. Danh mục tăng từ 71 lên 197 mã trong 19 ngày (10/12 đến 28/12). Chưa mã nào được rút, 35 dòng đang chờ PO thử.
3. App đang **chấm điểm** người dùng, chưa **phát triển** người dùng. Nó ghi và cho điểm rất kỹ, nhưng không nói tuần này nên làm gì, đã khá hơn ở đâu, tuần sau đổi gì.
4. Lời giải đã có sẵn trong app: trang Kế hoạch ở cuối khảo sát hứa 12 tuần, 3 việc nhỏ, mỗi tuần thêm một việc, xem lại hằng tuần. Sau khi đăng nhập thì không còn gì của lời hứa đó.
5. Có một lỗi phải sửa trước mọi việc khác: bộ **tự chỉnh calo hằng tuần** sẽ cắt nhầm calo của người đang giảm cân (mục 4.3). Nó chưa gây hại vì chưa đủ dữ liệu để chạy lần nào.
6. Đề xuất: **giữ lời hứa 12 tuần và lấy nó làm xương sống**. Chức năng nào phục vụ nó thì làm tiếp, còn lại thì gộp hoặc ẩn. Kế hoạch này không cần thêm mã chức năng nào mới.

```text
Kế hoạch tuần (3 việc) → Hôm nay (làm gì bây giờ) → Ghi nhanh → Buổi hẹn tuần (khá hơn chưa, đổi gì) → Kế hoạch tuần sau
```

## 2. Đã rà những gì

| Nguồn | Cách kiểm tra |
|---|---|
| Code | Đối chiếu từng mã trong `FEATURES.md` với mã nguồn. Kiểm tra kiểu, lint và 2.952 bài kiểm thử đều đạt |
| Bản đang chạy | Đi như người mới: trang chào, 10 câu khảo sát, trang Kế hoạch. Dừng trước bước đăng nhập |
| Bản dựng tại máy | Hơn 60 màn với dữ liệu mẫu, đo độ dài và số lượng con số của từng màn; thêm một lượt với tài khoản trống |
| Cơ sở dữ liệu | Chỉ đọc: chức năng nào có dữ liệu, chốt ngày, thông báo, lỗi |
| Bằng chứng bên ngoài | 5 nghiên cứu và tài liệu của MacroFactor, xem Phụ lục C |

Nền kỹ thuật vững. Nhưng kiểm thử chỉ chứng minh code làm đúng điều đã viết, không chứng minh điều đó đúng với người dùng: lỗi ở mục 4.3 vẫn đạt mọi bài kiểm thử.

## 3. Rà soát chức năng

### 3.1 Con số tổng

| | Số mã | Ghi chú |
|---|---|---|
| Đã có trong app | 116 | Gồm NUT-19, NUT-20 mà danh mục vẫn ghi là ý tưởng |
| Có một phần | 40 | Phần lớn đã phát hành, chờ PO thử |
| Chưa làm hoặc tạm dừng | 41 | 16 mã là trang quản trị |
| **Tổng** | **197** | |

Trong 156 mã đã có hoặc có một phần: 29 mã được dùng đều, 23 mã dùng vài lần, 24 mã chưa ai dùng, và **80 mã không biết**, vì app chưa ghi lại chức năng nào được mở.

### 3.2 Phán quyết

| Phán quyết | Số mã | Nghĩa là |
|---|---|---|
| **Đầu tư** | 13 | Xương sống của kế hoạch: khảo sát, tuần đầu, 3 việc tuần, Hôm nay, Kế hoạch, check-in sáng, buổi hẹn tuần, Tiến độ |
| **Sửa** | 15 | Đang chạy nhưng ra số sai, tự mâu thuẫn hoặc thiếu bước |
| **Giữ** | 92 | Tốt, để nguyên, không mở rộng thêm |
| **Gộp** | 22 | Nội dung còn, trang riêng thì bỏ |
| **Ẩn** | 16 | Cất lối vào, giữ nguyên code và dữ liệu, mở lại được |
| **Để sau** | 39 | Chưa làm, có điều kiện mở rõ ràng |

Bảng đầy đủ từng mã ở Phụ lục A.

### 3.3 Chỗ app nói một đằng, làm một nẻo

| App nói | Thực tế |
|---|---|
| "Trang chủ và việc mỗi ngày xếp theo thứ tự ưu tiên này" | Ba ưu tiên trong khảo sát được lưu rồi không dùng tới |
| "Dòng nhỏ là cách AuraFit điều chỉnh cho bạn" (câu hỏi về trở ngại) | Câu trả lời chỉ đổi nội dung trang Kế hoạch, sau đó không đổi gì |
| "Tuần 1: 3 việc nhỏ. Làm đủ thì tuần sau thêm một việc" | Ba việc này không được tạo. Tài khoản mới thấy "Chưa có nhiệm vụ nào" |
| "Hụt 2 ngày vẫn giữ được chuỗi" | Chuỗi tính từng ngày: lỡ một ngày là đứt nếu không còn khiên |
| "Mỗi tuần AuraFit tính lại theo cân nặng thật" | Chưa chạy được lần nào vì thiếu dữ liệu, và app không nói thiếu gì. Nếu chạy thì tính sai (mục 4.3) |
| "Chụp ảnh bữa ăn, biết ngay bao nhiêu calo" (câu đầu tiên ở trang chào) | Nút chụp bằng Gemini chỉ mở cho Owner. Trang Thêm món lại ghi "Phân tích AI có thể chưa sẵn sàng" |

## 4. Chẩn đoán

**4.1 Vòng phát triển bị đứt.** Muốn khá lên, người ta cần bốn bước: có kế hoạch, làm, nhận phản hồi, điều chỉnh. App mạnh ở bước "làm" (ghi) và chấm điểm, gần như trống ở "kế hoạch" và "điều chỉnh". Nghiên cứu gộp 122 can thiệp về ăn uống và vận động cho thấy tự theo dõi đi kèm ít nhất một trong các việc đặt mục tiêu, nhận phản hồi, xem lại mục tiêu thì hiệu quả là 0,42, còn lại là 0,26 (Michie 2009).

**4.2 Điểm ngày đo sự chăm nhập liệu.** Ăn đúng và tập đủ mà không ghi ngủ, nước, cân thì tối đa 61 điểm (67 nếu hôm đó chưa tới hạn cân), vẫn trượt ở mức Tiêu chuẩn (70). Ngày nghỉ tập không ghi gì lại được 26 điểm.

**4.3 Con số chưa đủ tin.** Bữa ghi bù sau giờ chốt không được tính lại, nên trung bình tuần ở Tiến độ thấp hơn thật. Buổi tập quên bấm kết thúc thì không được cộng điểm. Kỷ lục chưa từng được lưu.

Nặng nhất là bộ tự chỉnh calo hằng tuần. Đường cân xu hướng mỗi lần cân chỉ nhích 10 % về số cân mới, nên hai tuần đầu nó mới thấy khoảng một nửa mức giảm thật. App hiểu thành "người này tiêu hao ít hơn mình tưởng" rồi hạ calo. Mô phỏng 400 người có mức tiêu hao đúng y như app đã tính, ăn hụt 500 kcal, cân 3 lần mỗi tuần: **96 % bị hạ nhầm ít nhất 150 kcal trong 5 tuần đầu** (72 % nếu cân mỗi ngày). Tính cả nước mất nhanh ở tuần đầu thì vẫn 63 %. Một app khuyên người ta thay đổi thì số phải đúng trước đã.

**4.4 Ngày đầu tiên là một bức tường.** Người mới vừa xem một kế hoạch đẹp, đăng nhập xong thì gặp 41 con số mà chưa số nào là của họ: đã nạp 0, đã đốt 0, còn lại là mục tiêu. Không thấy kế hoạch, không thấy 3 việc. Cùng một trang vừa ghi "Ngày tập tạ" vừa ghi "Ngày nghỉ".

**4.5 App chỉ nhắc, chưa bao giờ kể.** 39 trên 47 thông báo đã gửi là nhắc ghi nước, ăn, cân, tập. Còn lại là boss và lên cấp. Chưa câu nào nói cho người dùng một điều về chính họ.

**4.6 Vì sao lan man.** Làm một chức năng giờ rất nhanh (85 mục phát hành trong 19 ngày), nên chỗ nghẽn không còn là làm mà là **chọn** và **học**. Dự án có cửa vào cho ý tưởng nhưng không có cửa ra, không có câu hỏi để từ chối, và dấu ✅ nghĩa là "đã phát hành" chứ không phải "có ích". Đợt rà ngày 10/12 đã khuyên khoá phạm vi vào vòng "ăn → điểm → chuỗi", nhưng lời khuyên không kèm cơ chế nào, và 19 ngày sau danh mục gần gấp ba. Vì vậy mục 8 của bản này quan trọng ngang với mục 6.

## 5. Các hướng có thể đi

| Hướng | Được | Mất |
|---|---|---|
| **A. Giữ lời hứa 12 tuần** (đề xuất) | Nối những thứ đã có thành một vòng. Đúng mục đích phát triển người dùng. Không thêm mã mới | Phải ẩn hoặc gộp 38 mã, vẽ lại Hôm nay |
| B. Lấy Tập làm lõi | Phần tập đang mạnh nhất | Bỏ phí kho món, thứ được dùng nhiều nhất; ăn là nơi quyết định cân nặng |
| C. Tiếp tục mở rộng, lên App Store sớm | Cảm giác tiến nhanh | Mang theo số sai và ngày đầu trống; Apple thu 99 USD/năm; chưa biết ai cần gì |
| D. Chỉ sửa số rồi dừng xây | Rẻ nhất | App đúng hơn nhưng vẫn không dẫn dắt ai |

Giai đoạn 0 cần cho cả bốn hướng, nên bắt đầu được ngay trong lúc cân nhắc.

## 6. Kế hoạch

### Giai đoạn 0 · Số đúng (sửa lỗi, không có màn mới)

| # | Việc | Mã | Người dùng thấy |
|---|---|---|---|
| **0** | **Khoá việc tự hạ calo, rồi sửa công thức.** Khoá trước 20:00 Chủ nhật 3/1, giờ chạy kế tiếp | HLT-03, HLT-02 | Calo không tự giảm. Khi công thức mới xong, app đề nghị và người dùng bấm đồng ý |
| 1 | Mỗi đêm tính lại 7 ngày gần nhất | OPS-01, COA-01, COA-02, HLT-06 | Ghi bù bữa hôm qua thì sáng hôm sau điểm và chuỗi được sửa. XP, khiên chỉ cộng thêm, không trừ |
| 2 | Tiến độ và Thống kê đọc cùng một nguồn | PRG-02 | Hai trang ra cùng một số |
| 3 | Tự kết thúc buổi tập bị quên | WRK-26 | Tập xong quên bấm vẫn được cộng điểm |
| 4 | "Chưa ghi" khác "bằng 0" | COA-01 | Chỉ chấm phần có dữ liệu. Ngày không ghi ăn là "chưa đủ dữ liệu", không đạt cũng không trượt |
| 5 | Lưu kỷ lục, tính cả buổi cũ | WRK-07 | Có danh sách kỷ lục và lời khen đúng lúc |
| 6 | Hết mâu thuẫn ngày đầu | HLT-08, WRK-06 | Hôm nay và Tập nói giống nhau. Chưa có dữ liệu thì không khuyên thử kỷ lục |
| 7 | Hiện lời nhắc khi hai ngày liền ăn dưới mức tối thiểu | NUT-01, NTF-04 | Một câu hỏi nhẹ nhàng: bạn ghi thiếu hay ăn thiếu? Làm sau việc 1 và 4 để không báo sai |
| 8 | Lời hứa đúng với thực tế | NUT-02 | Trang chào nói điều app làm được hôm nay |
| 9 | Ghi nhận lỗi và đếm chức năng được mở | ADM-02 | Một công tắc ở Quyền riêng tư, mặc định tắt. Bật thì app lưu tên màn, giờ và lỗi, không lưu nội dung |

**Qua cửa khi:** 7 ngày dùng thật liên tiếp, hai trang không lệch nhau, không buổi tập nào mất điểm, ghi bù được cập nhật sáng hôm sau; công thức calo mới lệch trung bình dưới 50 kcal sau 8 tuần trong mô phỏng.

### Giai đoạn 1 · Kế hoạch sống (vẽ trước)

1. **Khảo sát sinh ra kế hoạch thật** (ONB-03, PRG-07): mục tiêu, 3 ưu tiên, trở ngại, 3 chặng 12 tuần đúng như trang Kế hoạch đã hứa.
2. **3 việc mỗi tuần** (TSK-01, gộp COA-04, COA-05, TSK-03): một việc từ ưu tiên số 1, một việc từ lịch tập hoặc ưu tiên số 2, một việc lấp chỗ dữ liệu đang thiếu. Trở ngại quyết định dạng của việc, theo đúng các dòng nhỏ đã có trong khảo sát:

   | Hay vướng | Việc được đổi thế nào |
   |---|---|
   | Không có thời gian | Việc dưới 20 phút, tập tại chỗ |
   | Hăng vài ngày rồi bỏ | Bắt đầu 3 việc nhỏ, mỗi tuần thêm một |
   | Không biết bắt đầu từ đâu | Việc nào cũng có hướng dẫn từng bước |
   | Ăn theo cảm xúc, tiệc tùng | Ngày tự do đặt sẵn |
   | Giờ giấc thất thường | Việc không gắn giờ, dời buổi tập một chạm |

3. **Hôm nay mới** (PRG-01, PRG-05, NUT-06, NUT-10; PO dừng ngày 29/12, giữ màn đang chạy): trên cùng là tối đa 3 việc cần làm bây giờ, xếp theo ưu tiên và giờ trong ngày. Món hay ăn ghi bằng một chạm.
4. **Check-in sáng, khoảng 15 giây** (HLT-02, HLT-04): cân, giờ ngủ, cảm giác, điền sẵn số hôm trước. Nhập xong nhận lại ngay một câu có ích. Bỏ qua được.
5. **7 ngày đầu tiên** (ONB-06): mỗi ngày một việc, không có con số 0 nào.
6. Hai việc nhỏ ở Tập (WRK-38, WRK-41): ngày mang tên buổi đã tập, mức tạ điền sẵn theo từng hiệp.

**Qua cửa khi:** 14 ngày dùng thật có ít nhất 10 ngày ghi ăn, ít nhất 3 lần cân mỗi tuần, và mỗi tuần xong ít nhất 2 trong 3 việc.

### Giai đoạn 2 · Buổi hẹn tuần (vẽ trước)

Mỗi tuần một lần, tối đa 2 phút, 4 bước (HLT-07, HLT-03, PRG-10, gộp PRG-04, WRK-44):

1. **Dữ liệu đủ chưa?** App chỉ ra ngày ghi thiếu và hỏi: bổ sung, bỏ khỏi tính toán, hay đúng là ăn ít.
2. **Khá hơn ở đâu?** Tối đa 4 con số: sức mạnh, cân nặng hoặc vòng eo, ăn, ngủ.
3. **Một điều đáng chú ý.** Một câu theo luật, kèm lý do và mức chắc chắn.
4. **Tuần tới đổi gì?** Một quyết định: giữ, thêm một việc, hoặc làm nhẹ lại. Calo có đổi thì nói vì sao. Chưa đổi được thì nói đang thiếu gì.

Kèm theo: tab Tiến độ mở ra là câu trả lời "khá hơn chưa" (PRG-11), chuỗi tính theo tuần thay cho theo ngày (COA-02, COA-11), mốc tuần 2, 6, 12 so với ngày đầu, có vòng eo (HLT-17).

**Qua cửa khi:** hai tuần liền làm xong buổi hẹn trong 2 phút, và ít nhất một lần kế hoạch thật sự đổi theo dữ liệu.

### Dọn nhà · làm xen kẽ giai đoạn 1 và 2

- **Tab Kế hoạch thay tab Cẩm nang.** Bài viết vẫn còn, mở từ Tôi và ngay tại chỗ cần hiểu. PO duyệt trên canvas trước khi đổi.
- **Ẩn lối vào:** bạn bè, thực đơn và đi chợ, hẹn giờ tập trung, thực phẩm chức năng, tâm trạng, xét nghiệm, báo cáo tim mạch, phòng gym chi tiết. Không xoá code, không xoá dữ liệu.
- **Gộp:** trang Công cụ và 4 máy tính vào Kế hoạch (mục "Vì sao ra số này"), Thống kê và bản đồ nhiệt vào Tiến độ, hình cơ thể về một chỗ ở Tập.
- **Sửa danh mục:** NUT-19, NUT-20 đã chạy mà còn ghi là ý tưởng; HLT-03, WRK-07 ghi ✅ mà chưa chạy được lần nào.
- **Đóng 35 dòng đang chờ.** Claude tự kiểm tra những dòng kiểm tra được, PO chỉ còn danh sách ngắn các việc cần iPhone hoặc cần quyết định, làm một lần.

### Giai đoạn 3 · Beta kín, 5 đến 10 người, 4 tuần

Trước khi mời: hỏi đồng ý xử lý dữ liệu sức khoẻ ngay lúc lưu kế hoạch (ACC-07 hiện chỉ nằm trong Cài đặt), thử thật Tải dữ liệu và Xoá tài khoản (ACC-05, ACC-06), đưa đăng nhập Google ra khỏi chế độ thử nghiệm hoặc thêm Gmail từng người.

**Qua cửa khi** (hai điều đầu lấy từ tầm nhìn sản phẩm): ít nhất 70 % người thử ghi từ 2 bữa mỗi ngày trong 2 tuần đầu; dùng từ 5 ngày mỗi tuần sau 4 tuần; ít nhất một nửa còn làm buổi hẹn ở tuần thứ 4.

### Giai đoạn 4 · Quyết định bằng số liệu

| Việc | Mở khi | Chi phí đã ghi trong kế hoạch ra mắt |
|---|---|---|
| Mâm chung (NUT-14) | Người thử than khó ghi bữa cơm nhà | 0 |
| AI đọc ảnh món (NUT-02) | Ghi món là lý do người thử bỏ | 0,5 đến 1,2 USD mỗi người mỗi tháng |
| App iOS, Apple Health (HLT-05) | Beta giữ được người dùng | 99 USD mỗi năm |
| Bạn bè (FRD) | Ít nhất 3 người thử tự hỏi | 0 |
| Gói trả phí (PRM) | Có nhóm dùng đều | – |

**Thời gian.** Cộng các chặng dùng thật: 7 + 14 + 14 + 28 ngày, khoảng 9 tuần, chưa tính thời gian PO duyệt bản vẽ. Giai đoạn 0 đến 2 không tốn thêm tiền.

## 7. Giao diện: từng màn đổi gì

Bốn nguyên tắc: mỗi màn trả lời một câu hỏi; mỗi con số chỉ có một nhà; nhập gì cũng nhận lại một câu; chưa có dữ liệu thì chỉ việc cần làm, không hiện số 0.

| Màn | Hiện nay (đo với dữ liệu mẫu) | Đổi thành |
|---|---|---|
| **Hôm nay** | Dài 3,1 màn hình, 56 con số, 44 chỗ bấm. Cùng một phép tính calo kể ở 4 thẻ. Buổi tập và nhiệm vụ nằm dưới đáy | "Giờ làm gì?" Tối đa 1,5 màn hình, 20 con số. 3 việc ở trên cùng, một thẻ ăn duy nhất, còn lại gấp lại |
| **Kế hoạch** | Giấu trong tab Tôi. Dài 6,2 màn hình, 971 chữ, 113 con số | Thành tab riêng. "Đang ở đâu trong 12 tuần?" Tuần này ở trên, 3 chặng ở giữa, phép tính gấp lại |
| **Tập** | Gọn, tốt | Giữ. Là nơi duy nhất có hình cơ thể và phục hồi |
| **Tiến độ** | Mở ra là phục hồi cơ, không trả lời được "khá hơn chưa". Báo cáo tuần chỉ có tập | "Khá hơn chưa?" Tối đa 4 con số so với ngày đầu, chi tiết ở dưới |
| **Tôi** | 8 mục còn lại xếp chung | Hồ sơ, huấn luyện viên, cài đặt, trợ giúp, bài viết |
| **Calo vận động** | 4,8 màn hình, 914 chữ | Một dòng ở Hôm nay, phần giải thích gấp lại |
| **Ngày đầu** | 41 con số, chưa số nào là của người dùng | Lời chào, 3 việc, một nút làm ngay |
| **Từ ngữ** | Khảo sát ghi Đạm, Tinh bột, Béo; Hôm nay ghi Protein, Carb, Fat | Một bộ từ trong toàn app |

## 8. Cách làm việc để không lan man lại

1. **Một câu hỏi ở cửa vào.** Ý tưởng mới phải giúp người dùng: biết hôm nay làm gì, làm nhanh hơn, hiểu tuần vừa rồi, hoặc đổi kế hoạch tuần sau. Không trúng câu nào thì vào danh sách chờ, không vào việc.
2. **Tối đa 3 việc đang làm.** Hiện là 35 dòng.
3. **Một vào, một ra** cho đến hết beta: thêm một mã thì gộp hoặc ẩn một mã.
4. **Hai mức xong:** "Đã phát hành" và "Dùng thật" (có người dùng ít nhất 2 tuần). Chỉ mức sau mới tính là xong.
5. **Mỗi tuần Claude mang tới một trang:** cái gì được dùng, cái gì không, một việc nên làm, một thứ nên bỏ. PO quyết. Ý tưởng không còn chỉ đến từ PO.

## 9. Đo bằng gì

| Chỉ số | Mức nhắm tới |
|---|---|
| **Chính:** số người làm xong buổi hẹn tuần với ít nhất 5 ngày có ghi ăn | Tăng mỗi tuần |
| Ngày có ghi ăn | 5 trên 7 |
| Lần cân mỗi tuần | 3 |
| Đêm có ghi ngủ | 4 trên 7 |
| Buổi tập xong so với lịch | 80 % |
| Việc tuần làm xong | 2 trên 3 |

Các mức này là quy tắc của AuraFit để theo dõi sản phẩm, không phải ngưỡng khoa học. Để so sánh: MacroFactor cần ghi ăn từ 4 ngày và cân từ 1 lần mỗi tuần để tính lại calo.

## 10. Giới hạn của bản rà soát này

- Dữ liệu thật mới có 19 ngày và một người dùng thường xuyên. Nó đủ để thấy số sai và chỗ đứt, chưa đủ để biết người khác thích gì. Vì vậy các phần không dùng được **ẩn, không xoá**, và có giai đoạn 3.
- Chưa tự thử được: đăng nhập Google, app đã cài trên iPhone, đọc ảnh bằng Gemini.
- Con số về bộ tự chỉnh calo đến từ mô phỏng chạy bằng chính công thức của app, chưa phải người thật.
- "Không ai dùng" suy ra từ dữ liệu đã lưu. Trang chỉ để xem thì chưa đo được (80 mã).
- Buổi hẹn tuần có thể cũng bị bỏ qua như boss tuần. Cửa của giai đoạn 2 để phát hiện sớm điều đó.

## 11. PO cần chốt gì, lúc nào

| Khi | Câu hỏi | Đề xuất |
|---|---|---|
| Bây giờ | Đi hướng nào, bắt đầu từ đâu | Hướng A; sửa số và vẽ song song |
| Giai đoạn 0, việc 0 | Calo mới tự áp dụng hay phải bấm đồng ý | Bấm đồng ý, vì đây là con số ảnh hưởng sức khoẻ |
| Giai đoạn 0, việc 1 | Ghi bù được tính lại trong bao lâu | 7 ngày |
| Giai đoạn 0, việc 4 | Ngày không ghi ăn tính thế nào | Chưa đủ dữ liệu: không đạt, không trượt, không đứt chuỗi trong 7 ngày còn ghi bù được |
| Giai đoạn 1 | Cẩm nang nhường chỗ cho Kế hoạch trên thanh tab | Có, xem trên canvas trước. **PO cho làm 29/12** |
| Giai đoạn 1 | Dùng "Đạm" hay "Protein" | Đạm, Tinh bột, Béo trong bản tiếng Việt |
| Giai đoạn 2 | Chuỗi tính theo tuần thay cho ngày | Có. Lỡ một ngày không làm hỏng thói quen (Lally 2010) |

## Phụ lục A. Phán quyết cho 197 mã

**Dùng thật** lấy từ dữ liệu đã lưu tới 28/12/2026: *Có* là dùng đều, *Ít* là vài lần, *Không* là chưa có dữ liệu nào, *?* là app chưa đo được, *–* là chưa có trong app. **Có trong app** ghi theo code, có thể khác `FEATURES.md`.

### ONB · Bắt đầu (7)

| Mã | Chức năng | Có trong app | Dùng thật | Phán quyết | Ghi chú |
|---|---|---|---|---|---|
| ONB-01 | Đăng nhập Google | Có | Có | **Giữ** | Thử nốt bước xác nhận của admin trên iPhone |
| ONB-02 | Tiếng Việt, tiếng Anh | Có | ? | **Giữ** |  |
| ONB-03 | Khảo sát đầu vào | Có | Có | **Đầu tư** | Câu trả lời phải sinh ra kế hoạch; hiện chỉ lịch tập được dùng lại |
| ONB-04 | Chọn huấn luyện viên | Có | Có | **Giữ** |  |
| ONB-05 | Nhân vật Kai, Mira | Một phần | ? | **Để sau** | Phần đã chạy giữ nguyên |
| ONB-06 | Hỏi dần trong tuần đầu | Chưa | – | **Đầu tư** | Chính là 7 ngày đầu tiên (GĐ 1) |
| ONB-07 | Đăng nhập Apple | Tạm dừng | – | **Để sau** | Mở khi lên App Store |

### NUT · Ăn uống (25)

| Mã | Chức năng | Có trong app | Dùng thật | Phán quyết | Ghi chú |
|---|---|---|---|---|---|
| NUT-01 | Mục tiêu calo, đạm, mức tối thiểu an toàn | Có | Có | **Sửa** | Cảnh báo ăn dưới mức tối thiểu được tính nhưng không hiện ra |
| NUT-02 | Chụp ảnh món, AI ước tính | Một phần | Ít | **Để sau** | Nút chụp mới chạy cho Owner; sửa lời hứa ở trang chào ngay trong GĐ 0 |
| NUT-03 | Câu hỏi làm rõ của AI | Một phần | Không | **Để sau** | Đi theo NUT-02 |
| NUT-04 | Ghi món bằng mô tả chữ | Một phần | Không | **Để sau** | Đi theo NUT-02 |
| NUT-05 | Món của tôi | Có | Ít | **Giữ** |  |
| NUT-06 | Gần đây, lặp lại bữa trước | Có | ? | **Đầu tư** | Một nửa số món là món lặp lại: đưa thành 1 chạm ở Hôm nay |
| NUT-07 | Quét mã vạch | Có | Không | **Giữ** |  |
| NUT-08 | Nhật ký ngày | Có | Có | **Giữ** |  |
| NUT-09 | Ngày tự do | Có | Ít | **Giữ** |  |
| NUT-10 | Ăn gì bây giờ? | Có | ? | **Gộp** | Vào việc ăn ở Hôm nay |
| NUT-11 | Ngân sách tuần | Có | ? | **Gộp** | Vào tab Kế hoạch |
| NUT-12 | Chất xơ, natri | Có | ? | **Giữ** |  |
| NUT-13 | Khẩu phần kiểu Việt | Có | ? | **Giữ** |  |
| NUT-14 | Mâm chung, đĩa chung | Chưa | – | **Để sau** | Khác biệt thật của bữa ăn Việt: ứng viên số 1 sau beta |
| NUT-15 | Kho món Việt | Một phần | Có | **Giữ** | Thứ được dùng nhiều nhất của app |
| NUT-16 | Cách chế biến, dầu mỡ ẩn | Có | ? | **Giữ** |  |
| NUT-17 | Mục tiêu có thời hạn | Có | ? | **Giữ** | Số liệu nền của tab Kế hoạch |
| NUT-18 | Mục tiêu giảm mỡ, tăng cơ | Có | ? | **Giữ** |  |
| NUT-19 | Ảnh món của bạn | Có | Ít | **Giữ** | Danh mục còn ghi là ý tưởng, thật ra đã chạy |
| NUT-20 | Điểm món, điểm bữa | Có | ? | **Giữ** | Đã chạy; chỉ để trong trang món, không đưa thêm chỗ khác |
| NUT-21 | Bảng vi chất đầy đủ | Một phần | ? | **Giữ** |  |
| NUT-22 | Chuyển món sang bữa khác | Có | ? | **Giữ** |  |
| NUT-23 | Ảnh hệ thống cho món | Một phần | Có | **Giữ** | Đủ dùng, ngừng làm thêm ảnh |
| NUT-24 | Ảnh bữa ăn | Một phần | Ít | **Giữ** |  |
| NUT-25 | Trang cả buổi | Một phần | ? | **Giữ** |  |

### HLT · Sức khoẻ (17)

| Mã | Chức năng | Có trong app | Dùng thật | Phán quyết | Ghi chú |
|---|---|---|---|---|---|
| HLT-01 | Nước | Có | Ít | **Giữ** | Ghi đều rồi ngừng; chỉ tính điểm khi người dùng bật |
| HLT-02 | Cân nặng | Có | Ít | **Đầu tư** | Ghi đều rồi ngừng; đưa vào check-in sáng. Đường xu hướng bám chậm, sửa cùng HLT-03 |
| HLT-03 | Tự chỉnh calo theo cân nặng | Có | Không | **Sửa** | Chưa chạy lần nào; nếu chạy sẽ cắt nhầm calo của người đang giảm cân. Khoá trước, sửa ở GĐ 0, dùng ở GĐ 2 |
| HLT-04 | Giấc ngủ | Có | Ít | **Đầu tư** | Đưa vào check-in sáng |
| HLT-05 | Apple Health | Một phần | Không | **Để sau** | Web không đọc được Apple Health; mở khi làm app iOS |
| HLT-06 | Tổng hợp theo ngày | Có | Có | **Sửa** | Ghi bù không được tính lại; hai trang ra hai số |
| HLT-07 | Buổi hẹn tuần | Chưa | – | **Đầu tư** | Phần quan trọng nhất của kế hoạch (GĐ 2) |
| HLT-08 | Calo vận động | Có | ? | **Sửa** | Hôm nay báo "Ngày tập tạ", trang Tập báo "Nghỉ" trong cùng một ngày |
| HLT-09 | Cardio | Có | Ít | **Giữ** |  |
| HLT-10 | Thực phẩm chức năng, thuốc | Có | Không | **Ẩn** |  |
| HLT-11 | Tim mạch và chất béo | Có | ? | **Ẩn** |  |
| HLT-12 | Huyết áp, mỡ máu, đường huyết | Có | Không | **Ẩn** |  |
| HLT-13 | Tâm trạng, bài thở | Có | Không | **Ẩn** | Câu hỏi cảm giác chuyển vào check-in sáng |
| HLT-14 | Báo cáo cardio | Có | ? | **Ẩn** |  |
| HLT-15 | Nhập phiếu InBody | Một phần | Ít | **Giữ** |  |
| HLT-16 | Chụp phiếu InBody, đọc trên máy | Một phần | Ít | **Giữ** |  |
| HLT-17 | Số đo vòng | Chưa | – | **Gộp** | Chỉ làm vòng eo, vào mốc tuần 2, 6, 12 |

### TSK · Nhiệm vụ (3)

| Mã | Chức năng | Có trong app | Dùng thật | Phán quyết | Ghi chú |
|---|---|---|---|---|---|
| TSK-01 | Nhiệm vụ 4 loại | Có | Không | **Đầu tư** | Bộ máy có sẵn cho 3 việc của tuần |
| TSK-02 | Hẹn giờ tập trung | Có | Không | **Ẩn** |  |
| TSK-03 | Mẫu nhiệm vụ | Có | Không | **Gộp** | Thành danh sách gợi ý việc tuần |

### COA · Huấn luyện viên (11)

| Mã | Chức năng | Có trong app | Dùng thật | Phán quyết | Ghi chú |
|---|---|---|---|---|---|
| COA-01 | Điểm ngày | Có | Có | **Sửa** | Thiếu dữ liệu bị chấm như làm sai; ngày trống vẫn có 26 điểm |
| COA-02 | Chuỗi ngày, khiên | Có | Có | **Sửa** | GĐ 0 tính lại khi ghi bù; GĐ 2 chuyển sang chuỗi tuần |
| COA-03 | Cấp độ, XP, Aura | Có | ? | **Gộp** | Về một trang Huấn luyện viên, bớt khỏi Hôm nay |
| COA-04 | Nhiệm vụ hằng ngày của huấn luyện viên | Có | Ít | **Gộp** | Vào 3 việc của tuần |
| COA-05 | Boss tuần | Có | Không | **Gộp** | Chưa thắng lần nào; thành thử thách tự chọn trong buổi hẹn tuần |
| COA-06 | Nhân vật đổi theo dữ liệu | Một phần | ? | **Để sau** |  |
| COA-07 | Giọng văn, nhắc theo ngữ cảnh | Có | Có | **Giữ** |  |
| COA-08 | Tuyên dương, huy hiệu | Có | Ít | **Giữ** |  |
| COA-09 | Chế độ nghỉ (ốm, đi xa) | Một phần | Không | **Giữ** | Van an toàn, cần có |
| COA-10 | Ẩn số | Một phần | ? | **Giữ** |  |
| COA-11 | Kỷ lục chuỗi, khởi đầu mới | Chưa | – | **Gộp** | Vào chuỗi tuần (GĐ 2) |

### WRK · Tập (45)

| Mã | Chức năng | Có trong app | Dùng thật | Phán quyết | Ghi chú |
|---|---|---|---|---|---|
| WRK-01 | Thư viện bài tập | Có | Có | **Giữ** |  |
| WRK-02 | Hồ sơ dụng cụ | Có | Không | **Giữ** |  |
| WRK-03 | Sinh giáo án | Có | Có | **Giữ** |  |
| WRK-04 | Buổi tập: ghi hiệp, nghỉ, đổi bài | Có | Có | **Giữ** | Mạnh nhất của app cùng với kho món |
| WRK-05 | Tự tăng tạ | Có | ? | **Giữ** |  |
| WRK-06 | Độ sẵn sàng | Có | ? | **Sửa** | Không có dữ liệu vẫn báo 100 và khuyên thử kỷ lục |
| WRK-07 | Kỷ lục, 1RM ước tính | Có | Không | **Sửa** | Chưa lưu kỷ lục nào vì không có chỗ nào ghi |
| WRK-08 | Cây kỹ năng calisthenics | Tạm dừng | – | **Để sau** |  |
| WRK-09 | Thư viện theo nhóm cơ, hình hướng dẫn | Có | Có | **Giữ** |  |
| WRK-10 | Bản đồ phục hồi | Có | ? | **Giữ** | Chỉ để ở trang Tập |
| WRK-11 | Chi tiết phần cơ | Có | ? | **Giữ** |  |
| WRK-12 | Bản đồ cơ chi tiết | Có | ? | **Gộp** | Một hình cơ thể, một chỗ: trang Tập |
| WRK-13 | Ngưỡng khối lượng nhóm cơ | Có | ? | **Giữ** |  |
| WRK-14 | Ghi RIR, RPE | Có | Không | **Giữ** | Để là tuỳ chọn |
| WRK-15 | Lịch xoay vòng A/B/C | Có | ? | **Giữ** |  |
| WRK-16 | Thời gian nghỉ mặc định | Có | ? | **Giữ** |  |
| WRK-17 | Bài thay thế | Có | ? | **Giữ** |  |
| WRK-18 | Phòng gym chi tiết, lắp bánh tạ | Có | Không | **Ẩn** | Vào phần nâng cao |
| WRK-19 | Tạ đeo, số lần từng bên, dây | Có | ? | **Ẩn** | Vào phần nâng cao |
| WRK-20 | Giáo án mẫu | Có | ? | **Giữ** |  |
| WRK-21 | Cột Lần trước | Có | Có | **Giữ** |  |
| WRK-22 | Đồng hồ nghỉ | Một phần | ? | **Giữ** |  |
| WRK-23 | Lịch tập tuần, tháng | Có | ? | **Giữ** |  |
| WRK-24 | Đổi lịch ngày | Một phần | Ít | **Giữ** |  |
| WRK-25 | Trang Tập v2 | Có | ? | **Giữ** |  |
| WRK-26 | Ghi bù buổi tập | Có | Ít | **Sửa** | Buổi quên bấm kết thúc không được cộng điểm |
| WRK-27 | 30 ngày theo khối lượng | Có | ? | **Giữ** |  |
| WRK-28 | Báo cáo sức mạnh | Có | ? | **Gộp** | Một đường vào, ở Tiến độ |
| WRK-29 | Lịch tuần ở đầu trang Tập | Có | ? | **Giữ** |  |
| WRK-30 | Lịch tập cố định | Một phần | Có | **Giữ** |  |
| WRK-31 | Thêm bài từ thư viện vào buổi | Một phần | ? | **Giữ** |  |
| WRK-32 | Thư viện 915 bài | Một phần | Có | **Giữ** |  |
| WRK-33 | Lịch gợi ý từ khảo sát | Một phần | ? | **Giữ** |  |
| WRK-34 | Buổi tập dạng danh sách | Một phần | Có | **Giữ** |  |
| WRK-35 | Lịch giờ | Có | ? | **Giữ** |  |
| WRK-36 | Đổi buổi hôm nay | Có | ? | **Giữ** |  |
| WRK-37 | Lịch giờ tuần, tháng, lịch sử | Có | ? | **Giữ** |  |
| WRK-38 | Ngày mang tên buổi đã tập | Chưa | – | **Sửa** | GĐ 1 |
| WRK-39 | Sửa buổi đã lưu | Một phần | ? | **Giữ** |  |
| WRK-40 | Thiết lập lịch tập 3 bước | Một phần | ? | **Giữ** |  |
| WRK-41 | Mức tạ điền sẵn theo từng hiệp | Chưa | – | **Sửa** | GĐ 1, bớt thao tác khi tập |
| WRK-42 | Trang Tập gọn | Có | ? | **Giữ** |  |
| WRK-43 | Biểu đồ tiến bộ từng bài | Có | ? | **Giữ** |  |
| WRK-44 | Báo cáo tuần (phần tập) | Có | ? | **Gộp** | Thành một phần của buổi hẹn tuần |
| WRK-45 | Sự phát triển nhóm cơ | Có | ? | **Giữ** |  |

### PRG · Hôm nay, Tiến độ, Kế hoạch (11)

| Mã | Chức năng | Có trong app | Dùng thật | Phán quyết | Ghi chú |
|---|---|---|---|---|---|
| PRG-01 | Hôm nay | Có | Có | **Đầu tư** | Trên cùng là 3 việc cần làm; từ 3 màn hình xuống 1,5 |
| PRG-02 | Biểu đồ ngày đến năm | Có | ? | **Sửa** | Đọc cùng một nguồn với Thống kê |
| PRG-03 | Bản đồ nhiệt điểm ngày | Có | ? | **Gộp** | Vào Tiến độ |
| PRG-04 | Tổng kết tuần, ngày về đích | Có | ? | **Gộp** | Vào buổi hẹn tuần |
| PRG-05 | Hôm nay v2 | Có | Có | **Đầu tư** | Làm cùng PRG-01 |
| PRG-06 | Thống kê theo kỳ | Có | ? | **Gộp** | Vào Tiến độ |
| PRG-07 | Kế hoạch chi tiết | Có | ? | **Đầu tư** | Thành tab Kế hoạch |
| PRG-08 | Xu hướng cân nặng | Có | ? | **Giữ** |  |
| PRG-09 | Cơ thể, so hai lần đo | Một phần | Ít | **Giữ** |  |
| PRG-10 | Vì sao cơ thể thay đổi | Chưa | – | **Đầu tư** | Câu nhận xét trong buổi hẹn tuần |
| PRG-11 | Tab Tiến độ | Có | ? | **Đầu tư** | Mở ra phải trả lời ngay: khá hơn chưa? |

### FRD · Bạn bè (3)

| Mã | Chức năng | Có trong app | Dùng thật | Phán quyết | Ghi chú |
|---|---|---|---|---|---|
| FRD-01 | Kết bạn | Một phần | Không | **Ẩn** | Mở lại sau beta kín nếu người thử hỏi |
| FRD-02 | Story bữa ăn | Một phần | Không | **Ẩn** | Như trên |
| FRD-03 | Chuỗi đôi | Một phần | Không | **Ẩn** | Như trên |

### PWA · App trên điện thoại (6)

| Mã | Chức năng | Có trong app | Dùng thật | Phán quyết | Ghi chú |
|---|---|---|---|---|---|
| PWA-01 | Cài app vào màn hình chính | Có | Có | **Giữ** |  |
| PWA-02 | Dùng khi mất mạng | Một phần | ? | **Giữ** | Không làm thêm phần ảnh chờ AI |
| PWA-03 | Xin quyền đúng lúc | Một phần | ? | **Giữ** |  |
| PWA-04 | Báo có bản mới | Có | ? | **Giữ** |  |
| PWA-05 | Giao diện, cỡ chữ, đơn vị | Có | ? | **Giữ** |  |
| PWA-06 | Trạng thái trống, đang tải, lỗi | Có | ? | **Giữ** |  |

### CAL · Công cụ tính (5)

| Mã | Chức năng | Có trong app | Dùng thật | Phán quyết | Ghi chú |
|---|---|---|---|---|---|
| CAL-01 | Trang Công cụ | Có | ? | **Gộp** | Vào tab Kế hoạch, mục "Vì sao ra số này" |
| CAL-02 | TDEE, BMR | Có | ? | **Gộp** | Như trên |
| CAL-03 | Chia đạm, tinh bột, béo | Có | ? | **Gộp** | Như trên |
| CAL-04 | Chỉ số cơ thể | Có | ? | **Gộp** | Như trên |
| CAL-05 | Nước, đạm, chất xơ | Có | ? | **Gộp** | Như trên |

### PLN · Thực đơn (5)

| Mã | Chức năng | Có trong app | Dùng thật | Phán quyết | Ghi chú |
|---|---|---|---|---|---|
| PLN-01 | Tạo thực đơn | Có | Ít | **Ẩn** |  |
| PLN-02 | Thực đơn tuần | Có | Ít | **Ẩn** | Đã lên 52 món, chưa món nào được ăn theo |
| PLN-03 | Đổi món tương đương | Có | ? | **Ẩn** |  |
| PLN-04 | Công thức | Có | ? | **Ẩn** |  |
| PLN-05 | Danh sách đi chợ | Có | Ít | **Ẩn** |  |

### NTF · Thông báo (4)

| Mã | Chức năng | Có trong app | Dùng thật | Phán quyết | Ghi chú |
|---|---|---|---|---|---|
| NTF-01 | Hộp thư thông báo | Có | Có | **Giữ** |  |
| NTF-02 | Cài đặt thông báo | Có | Ít | **Giữ** |  |
| NTF-03 | Thông báo đẩy | Một phần | Ít | **Giữ** |  |
| NTF-04 | Nhắc thông minh | Một phần | Có | **Sửa** | 39 trên 47 thông báo là nhắc nhập liệu, chưa câu nào nói về người dùng |

### ACC · Tài khoản (7)

| Mã | Chức năng | Có trong app | Dùng thật | Phán quyết | Ghi chú |
|---|---|---|---|---|---|
| ACC-01 | Tài khoản, bảo mật | Có | ? | **Giữ** |  |
| ACC-02 | Phiên, thiết bị | Có | ? | **Giữ** |  |
| ACC-03 | Lịch sử đăng nhập | Có | ? | **Giữ** |  |
| ACC-04 | Passkey, xác minh 2 bước | Chưa | – | **Để sau** |  |
| ACC-05 | Tải dữ liệu của tôi | Một phần | ? | **Giữ** | Thử nốt trước beta |
| ACC-06 | Xoá tài khoản | Một phần | Không | **Giữ** | Thử nốt trước beta |
| ACC-07 | Đồng ý xử lý dữ liệu | Có | Ít | **Sửa** | Chỉ nằm trong Cài đặt; phải hỏi ngay khi lưu kế hoạch, trước beta |

### PRM · Trả phí (2)

| Mã | Chức năng | Có trong app | Dùng thật | Phán quyết | Ghi chú |
|---|---|---|---|---|---|
| PRM-01 | Trang mua gói | Chưa | – | **Để sau** |  |
| PRM-02 | Quản lý gói | Chưa | – | **Để sau** |  |

### HLP · Trợ giúp (1)

| Mã | Chức năng | Có trong app | Dùng thật | Phán quyết | Ghi chú |
|---|---|---|---|---|---|
| HLP-01 | Trợ giúp, góp ý | Có | Không | **Giữ** | Kênh góp ý của beta |

### WEB · Web công khai (3)

| Mã | Chức năng | Có trong app | Dùng thật | Phán quyết | Ghi chú |
|---|---|---|---|---|---|
| WEB-01 | Trang giới thiệu | Chưa | – | **Để sau** |  |
| WEB-02 | Công cụ TDEE công khai | Chưa | – | **Để sau** |  |
| WEB-03 | Bố cục máy tính | Chưa | – | **Để sau** |  |

### ADM · Quản trị (21)

| Mã | Chức năng | Có trong app | Dùng thật | Phán quyết | Ghi chú |
|---|---|---|---|---|---|
| ADM-01 | Đăng nhập quản trị riêng | Chưa | – | **Để sau** |  |
| ADM-02 | Tổng quan sử dụng | Chưa | – | **Đầu tư** | Chỉ phần tối thiểu: chức năng nào được dùng, lỗi gì (GĐ 0) |
| ADM-03 | Quản lý người dùng | Chưa | – | **Để sau** |  |
| ADM-04 | Vai trò, phân quyền | Một phần | Ít | **Giữ** |  |
| ADM-05 | Cài đặt xác thực | Chưa | – | **Để sau** |  |
| ADM-06 | Lịch sử đăng nhập toàn hệ thống | Chưa | – | **Để sau** |  |
| ADM-07 | Nhật ký hoạt động | Một phần | Không | **Giữ** |  |
| ADM-08 | Chiến dịch thông báo | Chưa | – | **Để sau** |  |
| ADM-09 | Duyệt món người dùng gửi | Chưa | – | **Để sau** |  |
| ADM-10 | Quản lý nội dung | Chưa | – | **Để sau** |  |
| ADM-11 | Kiểm duyệt | Chưa | – | **Để sau** |  |
| ADM-12 | Theo dõi AI | Chưa | – | **Để sau** |  |
| ADM-13 | Bật tắt chức năng từ xa | Chưa | – | **Để sau** |  |
| ADM-14 | Gói, thanh toán | Chưa | – | **Để sau** |  |
| ADM-15 | Yêu cầu quyền riêng tư | Chưa | – | **Để sau** |  |
| ADM-16 | Hỗ trợ | Chưa | – | **Để sau** |  |
| ADM-17 | Sức khoẻ hệ thống | Chưa | – | **Để sau** |  |
| ADM-18 | Cài đặt chung | Chưa | – | **Để sau** |  |
| ADM-19 | Sửa khảo sát | Có | Không | **Giữ** |  |
| ADM-20 | Màu, giao diện | Có | ? | **Giữ** |  |
| ADM-21 | Công thức và nguồn | Có | ? | **Giữ** | Điểm mạnh về độ tin cậy |

### UI · Giao diện chung (8)

| Mã | Chức năng | Có trong app | Dùng thật | Phán quyết | Ghi chú |
|---|---|---|---|---|---|
| UI-01 | Icon sạch | Có | Có | **Giữ** |  |
| UI-02 | Hiệu ứng chuyển động | Có | Có | **Giữ** |  |
| UI-03 | Âm thanh | Có | ? | **Giữ** |  |
| UI-04 | Bộ chọn cuộn | Một phần | ? | **Giữ** | Dùng lại cho check-in sáng |
| UI-05 | Màu riêng từng tài khoản | Một phần | ? | **Giữ** |  |
| UI-06 | Thanh tab dạng viên | Có | Có | **Giữ** | Đổi một tab: Cẩm nang thành Kế hoạch |
| UI-07 | Sửa giao diện sau đợt rà 14 điểm | Một phần | Có | **Giữ** |  |
| UI-08 | Tuỳ chỉnh nhanh | Một phần | ? | **Giữ** |  |

### OPS · Vận hành (2)

| Mã | Chức năng | Có trong app | Dùng thật | Phán quyết | Ghi chú |
|---|---|---|---|---|---|
| OPS-01 | Chốt ngày mỗi đêm | Có | Có | **Sửa** | Thêm việc tính lại 7 ngày gần nhất |
| OPS-02 | Nút báo lỗi bản dev | Chưa | – | **Để sau** | GĐ 0 làm ghi nhận lỗi tự động trước |

### KNW · Cẩm nang (3)

| Mã | Chức năng | Có trong app | Dùng thật | Phán quyết | Ghi chú |
|---|---|---|---|---|---|
| KNW-01 | Tab Cẩm nang | Có | ? | **Gộp** | Nhường chỗ trên thanh tab cho Kế hoạch |
| KNW-02 | Bài viết | Có | ? | **Gộp** | Mở từ Tôi và ngay tại chỗ người dùng cần hiểu |
| KNW-03 | Ô "Với bạn" trong bài | Có | ? | **Gộp** | Đi theo KNW-02 |

### LAT · Sau MVP (8)

| Mã | Chức năng | Có trong app | Dùng thật | Phán quyết | Ghi chú |
|---|---|---|---|---|---|
| LAT-01 | Widget, Live Activity | Chưa | – | **Để sau** |  |
| LAT-02 | Nhân vật hoạt hình | Chưa | – | **Để sau** |  |
| LAT-03 | Wrapped tháng, năm | Chưa | – | **Để sau** |  |
| LAT-04 | Ảnh tiến độ | Chưa | – | **Để sau** |  |
| LAT-05 | Tuổi tim mạch | Chưa | – | **Để sau** |  |
| LAT-06 | Bản đồ cơ 3D | Chưa | – | **Để sau** |  |
| LAT-07 | Android | Chưa | – | **Để sau** |  |
| LAT-08 | Cộng đồng mở rộng | Chưa | – | **Để sau** |  |

## Phụ lục B. Nguyên nhân và cách sửa của giai đoạn 0

Phần kỹ thuật, để bắt tay vào làm không phải tìm lại.

| # | Nguyên nhân gốc | Cách sửa | Hạn chế, cách khác đã cân nhắc |
|---|---|---|---|
| 0 | `weightTrend` là trung bình trượt hệ số 0,1 cho mỗi **lần** cân, không tính số ngày đã trôi qua. `adaptTdee` lấy chênh lệch của đường này trong 14 ngày làm mức giảm cân thật, nên luôn thấy thiếu: hai tuần đầu chỉ khoảng 50 % khi cân mỗi ngày, ít hơn nữa khi cân thưa. Tiêu hao bị tính thấp, bị chặn ở −150 kcal mỗi tuần, và `weekly-review` ghi thẳng mục tiêu mới mà không hỏi. Người tăng cân bị sai theo chiều ngược lại | Khoá: hàm chạy ở chế độ chỉ đề nghị. Sửa: ước lượng cân nặng và mức tiêu hao cùng lúc theo từng ngày (bộ lọc Kalman ba trạng thái: mô, nước, mức tiêu hao), chỉ đề nghị khi chênh lệch lớn hơn độ bất định, và không bao giờ đề nghị giảm khi người dùng đang ăn dưới mục tiêu hoặc dữ liệu thiếu. Cân gõ nhầm thì bỏ qua; cân nhảy rồi ở yên (đổi cân) thì chỉ đề nghị điều vẫn đúng khi tính cả khả năng đó. Kết quả ở bảng cuối phụ lục | Ngày không ghi ăn vẫn làm số kém chính xác hơn. Đổi sang cân lệch khoảng 1 kg vẫn có thể gây hiểu nhầm; muốn chặn hẳn thì phải hỏi "Bạn vừa đổi cân?" khi số nhảy, việc này hợp với check-in sáng ở giai đoạn 1. Cách khác: hồi quy thẳng 28 ngày, đơn giản hơn nhưng phải chờ 4 tuần. Bài kiểm thử cũ vẫn đạt với công thức sai vì nó ghi nhận đúng cách tính cũ; nay có thêm bài kiểm thử trên người mô phỏng biết trước mức tiêu hao |
| 1 | `close-day` chốt mỗi ngày đúng một lần lúc 03:05 (giờ người dùng) và bỏ qua ngày đã có điểm. Bữa, cân, giấc ngủ, buổi tập ghi sau đó không vào `daily_summaries`, `daily_scores` | Mỗi đêm tính lại 7 ngày gần nhất từ dữ liệu gốc. Chuỗi tính lại từ lịch sử điểm thay vì cộng dồn. XP và khiên chỉ cộng phần chênh | Điểm đổi vào sáng hôm sau, không đổi ngay. Cách khác: đánh dấu ngày bị sửa rồi tính lại trong giờ đó, nhanh hơn nhưng phải thêm cột và trigger cho 4 bảng |
| 2 | Biểu đồ Tiến độ đọc `daily_summaries` (số đã chốt), `/progress/stats` đọc thẳng bữa ăn | Cả hai đọc thẳng bữa ăn qua một hàm chung. Số đã chốt chỉ dùng cho điểm | Xem theo năm phải đọc nhiều dòng hơn; khi có nhiều người dùng thì chuyển thành view tổng hợp |
| 3 | Chốt ngày chỉ đếm buổi `completed`. Buổi còn mở lúc 03:05 bị bỏ qua, người dùng kết thúc sau thì không được tính lại | Trước khi chốt: buổi có ít nhất 1 hiệp và 3 giờ không có hiệp mới thì tự kết thúc ở hiệp cuối; buổi không có hiệp nào thì huỷ | Người tập rất muộn, nghỉ quá 3 giờ giữa buổi sẽ bị cắt; vẫn sửa lại được ở Sửa buổi |
| 4 | `computeDailyScore` coi ngủ, nước, cân không ghi là 0 điểm, trong khi nhiệm vụ không có thì được chia lại (×100/90). Ngày nghỉ không ghi gì vẫn có 15 + 5 + 3 = 23, nhân lên thành 26. Tiêu chí đường đạt khi 0 g, nên ngày trống vẫn đánh trúng boss "Quỷ Đường" | Trụ không có dữ liệu được chia lại như nhiệm vụ. Không ghi ăn thì ngày đó là "chưa đủ dữ liệu", 0 điểm cho sẵn. Boss và cảnh báo mức tối thiểu bỏ qua ngày không ghi ăn | Có thể lách bằng cách không ghi ngủ xấu. Chấp nhận: đây là app để tự khá lên. Kèm "độ đầy đủ" cạnh điểm |
| 5 | Không có nơi nào ghi vào `personal_records`; app và `close-day` chỉ đọc. Huy hiệu dựa vào kỷ lục vì thế chưa từng được trao | `close-day` ghi kỷ lục khi chốt buổi tập, chạy một lần cho toàn bộ lịch sử | Kỷ lục hiện chính thức vào sáng hôm sau; tóm tắt buổi vẫn báo ngay như hiện nay |
| 6 | Độ sẵn sàng bỏ qua yếu tố thiếu rồi chia lại trọng số, nên không có gì vẫn ra 100. Mục tiêu vận động dùng ngày tập trong khảo sát khi chưa có giáo án, trang Tập thì không | Cần ít nhất 2 yếu tố có dữ liệu mới chấm độ sẵn sàng. Hai trang hỏi cùng một hàm "hôm nay có tập không" | – |
| 7 | `closeDay` phát sự kiện `below_floor_two_days` nhưng `close-day/notify.ts` không có nhánh xử lý | Thêm loại thông báo và một thẻ ở Hôm nay, có nút "Tôi ghi thiếu" và "Xem mục tiêu" | Phải làm sau việc 1 và 4, nếu không sẽ báo sai cho ngày ghi muộn |
| 8 | Chữ ở trang chào và trang Kế hoạch viết theo tầm nhìn cũ | Sửa chữ hai ngôn ngữ. Lời hứa 12 tuần giữ nguyên vì giai đoạn 1 làm cho nó thành thật | – |
| 9 | Chưa có ghi nhận lỗi, chưa đo chức năng nào được mở | Một bảng riêng trong Supabase: tên màn, giờ, bản app, lỗi. Không lưu món, cân hay chữ người dùng gõ. Chỉ ghi khi người dùng đã bật đồng ý ở Cài đặt → Quyền riêng tư; mặc định tắt | Cách khác: Sentry gói miễn phí, tốt hơn cho lỗi nhưng dữ liệu đi ra ngoài và PO phải tạo tài khoản |

Thay đổi cơ sở dữ liệu của giai đoạn 0 (4 migration, chưa áp): kết quả ngày "chưa đủ dữ liệu" và hàm ghi lại các ngày đã tính lại (việc 1, 4, 7), kỷ lục cho phép dựng lại từ lịch sử (việc 5), bảng đề nghị calo hằng tuần (việc 0), bảng ghi màn được mở và lỗi (việc 9). Giai đoạn 1 và 2 cần bảng cho kế hoạch tuần và buổi hẹn tuần, thiết kế khi làm tới.

**Kết quả mô phỏng công thức calo mới** (300 người giả lập mỗi trường hợp, sai số trung bình so với mức tiêu hao thật):

| Trường hợp | Sau 8 tuần | Sau 12 tuần | Có lúc thấp hơn thật từ 150 kcal, trong 12 tuần |
|---|---|---|---|
| Con số khởi đầu đúng | 24 đến 25 kcal | 24 đến 25 kcal | 2 đến 4 % số người |
| Một lần cân gõ nhầm 10 kg | 26 | 25 đến 26 | 2 đến 3 % |
| Tuần đầu mất 1 kg nước | 46 đến 51 | 40 đến 41 | 1 % |
| Cân dao động 0,5 kg theo chu kỳ tháng | 26 đến 30 | 28 đến 34 | 4 đến 5 % |
| Cân dao động 1 kg theo chu kỳ tháng | 42 | 39 đến 44 | 8 % |
| Bỏ ghi ăn 20 % số ngày | 34 đến 37 | 49 đến 58 | 0 đến 1 % |
| Đổi sang cân nặng hơn 2 kg từ ngày 30 | 23 đến 43 | 32 đến 49 | 13 đến 23 % |
| Đổi sang cân nặng hơn 1 kg từ ngày 30 | 57 đến 64 | 78 đến 86 | 53 đến 59 % |
| Khởi đầu cao hơn thật 300 kcal | 163 đến 170 | 71 đến 75 | 1 % |
| Khởi đầu thấp hơn thật 300 kcal | 117 đến 124 | 51 đến 58 | thấp sẵn từ đầu |

Cửa "dưới 50 kcal sau 8 tuần" qua khi con số khởi đầu đúng. Khi khởi đầu lệch 300 kcal thì sau 12 tuần còn lệch khoảng 50 đến 75 kcal: mỗi lần chỉ đổi tối đa 150 kcal, phải đủ bằng chứng, và mỗi lần cân nhảy còn phải xét khả năng đổi cân. Đây là đánh đổi có chủ ý: sửa chậm hơn để ít hạ nhầm hơn. Công thức cũ hạ thấp hơn thật từ 150 kcal cho 76 đến 97 % số người ngay từ tuần 5.

## Phụ lục C. Nguồn

- Michie và cộng sự 2009, 122 can thiệp, 44.747 người: tự theo dõi đi cùng đặt mục tiêu, phản hồi, xem lại mục tiêu cho hiệu quả 0,42 so với 0,26. https://pubmed.ncbi.nlm.nih.gov/19916637/
- Sherrington và cộng sự 2016, 12 nghiên cứu: phản hồi theo từng người giúp giảm thêm 2,13 kg; còn thấy ở tháng 3 và 6, không còn rõ sau 12 tháng. https://pubmed.ncbi.nlm.nih.gov/26948257/
- Harvey và cộng sự 2019, 142 người, 24 tuần: số lần ghi mỗi ngày, không phải thời gian ghi, đi cùng mức giảm cân. https://pubmed.ncbi.nlm.nih.gov/30801989/
- Lally và cộng sự 2010: hình thành thói quen mất 18 đến 254 ngày; lỡ một lần không ảnh hưởng đáng kể. https://doi.org/10.1002/ejsp.674
- Silverman và Barasch 2023: nhấn mạnh chuỗi bị đứt làm người dùng bớt gắn bó; tác động yếu hơn khi sửa lại được. https://www.colorado.edu/business/faculty-research/2023/04/19/or-track-how-broken-streaks-affect-consumer-decisions
- MacroFactor, cách xử lý ngày ghi thiếu: https://help.macrofactorapp.com/en/articles/29-how-do-macrofactors-coaching-algorithms-deal-with-partially-logged-days
- MacroFactor, cần ghi bao nhiêu để tính lại calo: https://help.macrofactorapp.com/en/articles/110-how-frequently-do-i-need-to-log-my-nutrition-for-the-expenditure-algorithm-and-weekly-coaching-updates
- Trong dự án: [tầm nhìn](../../00-vision/product-vision.md), [kế hoạch ra mắt](../../03-design/launch-plan.md), [rủi ro](../../01-discovery/assumptions-risks.md), [đợt rà 10/12](../../03-design/audit/2026-12-10-ra-soat-du-an.md), [danh mục chức năng](../../FEATURES.md), [bảng theo dõi](../BOARD.md).
