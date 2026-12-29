# Module: Ghi chú & Lịch chung

Mã: NOT-01, NOT-02, NOT-03 (đề xuất 29/12/2026). Bản vẽ: canvas GC1–GC3, LC1. Database: [10-notes.md](../04-database/10-notes.md).

## Mục tiêu

Ghi nhanh việc cần nhớ ngay ở Hôm nay: mua gì, đi đâu, gọi ai. Có giờ thì app nhắc và hiện trên lịch, không có giờ thì nằm trong danh sách tới khi đánh dấu xong.

Ghi chú là chữ riêng của người dùng: không vào điểm ngày, XP hay chuỗi, không ai khác xem được.

## 1. Ghi chú (NOT-01)

- Thẻ **Ghi chú** ở Hôm nay: ô nhập và tối đa 3 dòng, theo thứ tự quá hạn, hôm nay (theo giờ), không hẹn ngày. Ghi chú vừa thêm mà không lọt vào ba dòng đó (hẹn ngày khác, hoặc đã đủ ba) thì hiện ở trên cùng. Dòng vừa đánh dấu xong đứng yên tại chỗ cho tới khi rời màn.
- Trang `/notes`: Quá hạn, Hôm nay, Sắp tới, Không hẹn ngày, Đã xong (gấp lại, tối đa 50).
- Gõ "gọi mẹ 18h30 mai", "đi nhậu t7" hay "15 phút nữa tắt bếp" thì app tách ngày giờ thành hai nhãn, bỏ được từng nhãn. Hiểu tiếng Việt và tiếng Anh, có dấu hoặc không dấu. Tính ngay trên máy, không gọi AI. Không chắc thì để nguyên chữ, không đoán ("mua áo T5", "tập 45 phút").
- Giờ gõ không kèm sáng, chiều (quy tắc riêng, nhãn luôn hiện giờ app đã hiểu trước khi lưu):
  - 1h đến 4h là buổi chiều: "3h họp" → 15:00.
  - 5h đến 8h mà sáng nay đã qua thì là tối nay: gõ "5h đón con" lúc 14:00 → 17:00 hôm nay. Trừ việc của buổi sáng ("5h dậy", "7h đưa con đi học") và khoảng giờ ("8h-10h họp").
  - Từ 9h, hoặc đã ghi ngày khác, thì đúng như chữ: "9h30 khám răng" gõ lúc 17:00 → 09:30 ngày mai.
- "Tối nay giặt đồ" không có giờ: ngày là hôm nay, chữ "tối" ở lại trong ghi chú.
- Sinh nhật, kỷ niệm không ghi năm luôn là lần tới.
- Dán nhiều dòng thì mỗi dòng thành một ghi chú, tối đa 30.
- Chạm vào dòng để sửa; vuốt trái để xoá, có Hoàn tác.
- Một ghi chú có giờ của hôm nay được coi là quá hạn sau 60 phút (quy tắc riêng).

Chưa có trong bản này: ghi chú lặp lại, danh sách con, tìm kiếm, nối với Google hay Apple Calendar.

## 2. Nhắc (NOT-02)

- Có giờ: mặc định nhắc đúng giờ, đổi được sang trước 10, 30, 60 phút, một ngày, hoặc không nhắc. Chỉ có ngày: mặc định không nhắc, bật thì nhắc lúc 08:00 đúng ngày hoặc 08:00 ngày hôm trước (quy tắc riêng). Mốc nhắc sớm đã qua mà ghi chú chưa tới giờ thì nhắc đúng giờ của ghi chú.
- Máy chủ tính lúc nhắc theo múi giờ của người dùng và gửi trong vòng khoảng một phút, **kể cả trong giờ yên lặng và chế độ nghỉ**, vì đây là giờ người dùng tự đặt. Tắt được riêng ở Cài đặt thông báo, chủ đề **Ghi chú**, đứng đầu trong nhóm riêng **Của bạn**.
- Nhắc tới máy cần cho phép thông báo. Chưa cho phép thì lời nhắc chỉ nằm trong hộp thư của app.

## 3. Lịch chung (NOT-03)

- `/calendar`, mở từ thẻ Ghi chú, trang `/notes`, tab Kế hoạch, tab Tôi, dòng cuối bảng chọn ngày (biểu tượng lịch ở Hôm nay) và trang Lịch tập.
- Xem 1 ngày, 3 ngày, tuần, tháng. Trên cùng một lưới giờ: buổi tập (tím chưa tập, xanh đã tập, đỏ đã lỡ), cardio, môn cố định, ghi chú (xanh dương), Buổi hẹn tuần. Ghi chú không có giờ nằm ở đầu ngày.
- Ở chế độ Tuần, hai việc trùng giờ thì cột quá hẹp để đọc chữ: hiện biểu tượng (tạ, người đi bộ, tờ ghi chú), chạm vào vẫn mở như thường.
- Chạm giờ trống hoặc dấu cộng để thêm ghi chú vào đúng giờ đó.
- **Lịch tập** (`/workout/schedule`) giữ chế độ Tuần và Tháng để xem giáo án. Đặt buổi nào vào ngày nào, mấy giờ: Lịch tập › Thiết lập. Đổi riêng một ngày: tab Tập › Đổi buổi.

## Tiêu chí chấp nhận

- [ ] Thêm, đánh dấu, sửa, xoá, hoàn tác đều hiện ngay; mất mạng thì chờ và gửi sau; máy chủ từ chối thì danh sách trở lại như cũ và có báo.
- [ ] Lời nhắc tới đúng một lần, đúng giờ theo múi giờ của người dùng.
- [ ] Ghi chú đánh dấu ở một chỗ thì đổi ở Hôm nay, `/notes` và lịch.
- [ ] Buổi tập trên lịch chung giống hệt Lịch tập.
