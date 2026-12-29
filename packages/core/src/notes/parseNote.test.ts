import { addDays, compareDates, formatTimeOfDay, isValidLocalDate } from '../time/dates';
import { NOTE_TITLE_MAX } from './noteList';
import { parseNote } from './parseNote';

/** Tuesday 29 December 2026, 14:00. */
const NOW = { today: '2026-12-29', nowMin: 14 * 60 };
const TODAY = '2026-12-29';
const TOMORROW = '2026-12-30';
const THURSDAY = '2026-12-31';
const FRIDAY = '2027-01-01';
const SATURDAY = '2027-01-02';
const SUNDAY = '2027-01-03';
const MONDAY = '2027-01-04';
const NEXT_TUESDAY = '2027-01-05';

/** What was typed, the day, the time, and the title when it is not the text itself. */
type Row = [text: string, date: string | null, time: string | null, title?: string];

function read(text: string, now = NOW): [string | null, string | null, string] {
  const note = parseNote(text, now);
  return [note.date, note.timeMin === null ? null : formatTimeOfDay(note.timeMin), note.title];
}

function table(name: string, rows: readonly Row[], now = NOW): void {
  describe(name, () => {
    it.each(rows.map(([text, date, time, title = text]) => [text, date, time, title] as const))('%s', (text, date, time, title) => {
      expect(read(text, now)).toEqual([date, time, title]);
    });
  });
}

/** Lines in which nothing may be read as a date or a time: the title stays what was typed. */
function untouched(name: string, lines: readonly string[]): void {
  describe(name, () => {
    it.each(lines)('%s', (text) => {
      expect(parseNote(text, NOW)).toEqual({ title: text, date: null, timeMin: null, dateText: null, timeText: null });
    });
  });
}

// ---------------------------------------------------------------------------------------------------
// Vietnamese
// ---------------------------------------------------------------------------------------------------

table('a day and a time', [
  ['8h mai đi chợ mua trứng', TOMORROW, '08:00', 'đi chợ mua trứng'],
  ['Mai 8h đi chợ mua trứng', TOMORROW, '08:00', 'đi chợ mua trứng'],
  ['đi chợ mua trứng 8h sáng mai', TOMORROW, '08:00', 'đi chợ mua trứng'],
  ['Họp phụ huynh 8h30 sáng thứ 7', SATURDAY, '08:30', 'Họp phụ huynh'],
  ['tối nay 8h gọi cho mẹ', TODAY, '20:00', 'gọi cho mẹ'],
  ['gọi cho mẹ lúc 8h tối nay', TODAY, '20:00', 'gọi cho mẹ'],
  ['3h chiều mai họp phòng A', TOMORROW, '15:00', 'họp phòng A'],
  ['chiều mai 3h họp phòng A', TOMORROW, '15:00', 'họp phòng A'],
  ['tối mai đi ăn với cả nhà lúc 7h', TOMORROW, '19:00', 'đi ăn với cả nhà'],
  ['ăn với Nam 7h tối thứ 6', FRIDAY, '19:00', 'ăn với Nam'],
  ['12h trưa mai ăn với sếp', TOMORROW, '12:00', 'ăn với sếp'],
  ['12h đêm nay săn vé máy bay', TOMORROW, '00:00', 'săn vé máy bay'],
  ['12h đêm mai mở bán vé', THURSDAY, '00:00', 'mở bán vé'],
  ['11h đêm mai xem chung kết', TOMORROW, '23:00', 'xem chung kết'],
  ['8 giờ 30 sáng mai khám răng', TOMORROW, '08:30', 'khám răng'],
  ['8 giờ rưỡi tối mai xem phim', TOMORROW, '20:30', 'xem phim'],
  ['7 rưỡi tối mai ăn lẩu', TOMORROW, '19:30', 'ăn lẩu'],
  ['khám răng 9 giờ sáng thứ hai', MONDAY, '09:00', 'khám răng'],
  ['8g sáng mai đưa bé đi tiêm', TOMORROW, '08:00', 'đưa bé đi tiêm'],
  ['mai 8g họp giao ban', TOMORROW, '08:00', 'họp giao ban'],
  ['họp nhóm 14:30 ngày mai', TOMORROW, '14:30', 'họp nhóm'],
  ['lịch khám: 9h30 thứ 5, phòng 203', THURSDAY, '09:30', 'lịch khám: phòng 203'],
  ['sáng thứ 2 tuần sau 9h nộp hồ sơ', MONDAY, '09:00', 'nộp hồ sơ'],
  ['19h T5 tập chân', THURSDAY, '19:00', 'tập chân'],
  ['CN 17h đón bà ở bến xe', SUNDAY, '17:00', 'đón bà ở bến xe'],
  ['20h ngày 31/12 xem pháo hoa', THURSDAY, '20:00', 'xem pháo hoa'],
  ['tất niên công ty 18h30 31/12', THURSDAY, '18:30', 'tất niên công ty'],
  ['ngày 5 lúc 9h khám tổng quát', NEXT_TUESDAY, '09:00', 'khám tổng quát'],
  ['chạy 5km 6h sáng mai', TOMORROW, '06:00', 'chạy 5km'],
  ['đặt bàn 4 người 7h tối thứ 7', SATURDAY, '19:00', 'đặt bàn 4 người'],
  ['đi chợ mai lúc 8h mua 2 bó rau', TOMORROW, '08:00', 'đi chợ mua 2 bó rau'],
  // What follows the start of a range, and a limit, say more than the reminder does: they stay.
  ['họp 8h-10h mai', TOMORROW, '08:00', 'họp 8h-10h'],
  ['họp từ 14h đến 16h thứ 5', THURSDAY, '14:00', 'họp từ 14h đến 16h'],
  ['đóng tiền điện trước 17h mai', TOMORROW, '17:00', 'đóng tiền điện trước 17h'],
  ['họp 3-4h chiều mai', TOMORROW, '15:00', 'họp 3-4h chiều'],
  ['họp từ 3 đến 4h chiều mai', TOMORROW, '15:00', 'họp từ 3 đến 4h chiều'],
  ['nộp bài muộn nhất 17h thứ 6', FRIDAY, '17:00', 'nộp bài muộn nhất 17h'],
  ['8h mai đi Đà Lạt 3 ngày 2 đêm', TOMORROW, '08:00', 'đi Đà Lạt 3 ngày 2 đêm'],
  ['8h:30 mai họp', TOMORROW, '08:30', 'họp'],
  ['mai, 8 giờ 30: họp', TOMORROW, '08:30', 'họp'],
  ['mai, 8:30: họp', TOMORROW, '08:30', 'họp'],
  ['8 giờ 30 ngày mai họp', TOMORROW, '08:30', 'họp'],
  ['8 giờ 30 ngày 5 họp', NEXT_TUESDAY, '08:30', 'họp'],
  ['đón con 31 tháng 12 8h', THURSDAY, '08:00', 'đón con'],
  ['8h30 3 ngày nữa họp', FRIDAY, '08:30', 'họp'],
  // The meal keeps its name.
  ['ăn trưa mai với sếp', TOMORROW, null, 'ăn trưa với sếp'],
  ['7h ăn tối thứ 7 với Linh', SATURDAY, '19:00', 'ăn tối với Linh'],
  ['8h sáng đến 5h chiều mai đi công trường', TOMORROW, '08:00', '8h sáng đến 5h chiều đi công trường'],
  ['check in 14h thứ 7', SATURDAY, '14:00', 'check in'],
]);

table('a day without a time: no hour is made up', [
  ['sáng mai gọi cho chị Mai', TOMORROW, null, 'sáng gọi cho chị Mai'],
  ['thứ 7 đi siêu thị', SATURDAY, null, 'đi siêu thị'],
  ['31/12 đi chơi', THURSDAY, null, 'đi chơi'],
  ['tối nay giặt đồ', TODAY, null, 'tối giặt đồ'],
  ['chiều nay ghé hiệu thuốc', TODAY, null, 'chiều ghé hiệu thuốc'],
  ['trưa nay ăn cơm nhà', TODAY, null, 'trưa ăn cơm nhà'],
  ['hôm nay mua sữa', TODAY, null, 'mua sữa'],
  ['mua sữa hôm nay', TODAY, null, 'mua sữa'],
  ['Mai đi chợ', TOMORROW, null, 'đi chợ'],
  ['ngày mai nộp báo cáo', TOMORROW, null, 'nộp báo cáo'],
  ['mốt khám thai', THURSDAY, null, 'khám thai'],
  ['ngày mốt đi Đà Lạt', THURSDAY, null, 'đi Đà Lạt'],
  ['ngày kia trả sách thư viện', THURSDAY, null, 'trả sách thư viện'],
  ['mai ngủ 8h', TOMORROW, null, 'ngủ 8h'],
  ['đi bộ 30 phút tối nay', TODAY, null, 'đi bộ 30 phút buổi tối'],
  ['mai mua 1/2 kg thịt bò', TOMORROW, null, 'mua 1/2 kg thịt bò'],
  ['tối mai 3-4 người tới ăn', TOMORROW, null, 'tối 3-4 người tới ăn'],
  ['mua hoa mai tối nay', TODAY, null, 'mua hoa mai buổi tối'],
  ['thứ 7 buổi sáng đi bơi', SATURDAY, null, 'buổi sáng đi bơi'],
  ['nửa đêm nay săn vé', TODAY, null, 'nửa đêm săn vé'],
  ['ngay chiều nay gửi báo giá', TODAY, null, 'chiều gửi báo giá'],
  ['mai Lan về', TOMORROW, null, 'Lan về'],
  ['mai Mai về', TOMORROW, null, 'Mai về'],
  // The part of the day stays, without the word that is only true today.
  ['gọi mẹ tối nay', TODAY, null, 'gọi mẹ buổi tối'],
  ['đi siêu thị sáng chủ nhật', SUNDAY, null, 'đi siêu thị buổi sáng'],
  ['đi siêu thị, sáng mai', TOMORROW, null, 'đi siêu thị, buổi sáng'],
  ['xem pháo hoa đêm nay', TODAY, null, 'xem pháo hoa đêm'],
  ['sáng mai', TOMORROW, null],
  // It says more than the day does.
  ['đầu giờ chiều mai họp', TOMORROW, null],
  ['cuối giờ chiều nay gửi báo cáo', TODAY, null],
  ['cả ngày mai bận', TOMORROW, null],
  ['nấu bữa tối nay', TODAY, null],
  ['trực đêm 31/12', THURSDAY, null, 'trực đêm'],
  ['đi Đà Lạt 3 ngày 2 đêm ngày 1/1', FRIDAY, null, 'đi Đà Lạt 3 ngày 2 đêm'],
  ['Mai là sinh nhật mẹ', TOMORROW, null, 'sinh nhật mẹ'],
  ['tối nay chuẩn bị đồ cho ngày mai', TODAY, null, 'tối chuẩn bị đồ cho ngày mai'],
  ['hôm qua quên gọi Nam, mai gọi', TOMORROW, null, 'hôm qua quên gọi Nam, gọi'],
]);

table('a time without a day: today when it is still ahead, else tomorrow', [
  ['19h30 đón con', TODAY, '19:30', 'đón con'],
  ['17:45 đón con', TODAY, '17:45', 'đón con'],
  ['uống thuốc 7h sáng', TOMORROW, '07:00', 'uống thuốc'],
  ['nhắc 9h họp', TOMORROW, '09:00', 'nhắc họp'],
  ['3h chiều gọi thợ sửa máy lạnh', TODAY, '15:00', 'gọi thợ sửa máy lạnh'],
  ['gọi khách lúc 15h', TODAY, '15:00', 'gọi khách'],
  ['sáng 8h nộp báo cáo', TOMORROW, '08:00', 'nộp báo cáo'],
  ['0h săn sale', TOMORROW, '00:00', 'săn sale'],
  ['12h đêm đặt vé', TOMORROW, '00:00', 'đặt vé'],
  ['12h ăn trưa với sếp', TOMORROW, '12:00', 'ăn trưa với sếp'],
  ['1h trưa họp', TOMORROW, '13:00', 'họp'],
  ['7h tối ăn với cả nhà', TODAY, '19:00', 'ăn với cả nhà'],
  ['11h đêm tắt máy giặt', TODAY, '23:00', 'tắt máy giặt'],
  ['2h sáng xem bóng đá', TOMORROW, '02:00', 'xem bóng đá'],
  ['5h dậy chạy bộ', TOMORROW, '05:00', 'dậy chạy bộ'],
  ['22h30 đi ngủ', TODAY, '22:30', 'đi ngủ'],
  ['Đón con 17h.', TODAY, '17:00', 'Đón con'],
  ['đúng 17h đón con', TODAY, '17:00', 'đón con'],
  ['khoảng 16h ghé tiệm hoa', TODAY, '16:00', 'ghé tiệm hoa'],
  ['8h kém 15 ra bến xe', TODAY, '19:45', 'ra bến xe'],
  ['sau 17h gọi cho Nam', TODAY, '17:00'],
  // The meal says which half of the day.
  ['ăn tối 7h với Linh', TODAY, '19:00', 'ăn tối với Linh'],
  ['7h đi ăn tối với Linh', TODAY, '19:00', 'đi ăn tối với Linh'],
  // Amounts next to a time do not confuse it.
  ['19h uống 2 viên thuốc', TODAY, '19:00', 'uống 2 viên thuốc'],
  ['đi chợ 17h mua 3-4 quả trứng, 500g thịt', TODAY, '17:00', 'đi chợ mua 3-4 quả trứng, 500g thịt'],
]);

table('half of the day left out', [
  // Nobody means the night with "3h".
  ['3h họp', TODAY, '15:00', 'họp'],
  ['4:30 đón con', TODAY, '16:30', 'đón con'],
  ['2h30 gặp khách', TODAY, '14:30', 'gặp khách'],
  ['đón con lúc 3h', TODAY, '15:00', 'đón con'],
  ['1h họp', TOMORROW, '13:00', 'họp'],
  ['3h mai họp', TOMORROW, '15:00', 'họp'],
  ['mai 2h có hẹn', TOMORROW, '14:00', 'có hẹn'],
  ['thứ 6 1h30 họp', FRIDAY, '13:30', 'họp'],
  ['2h-4h họp', TODAY, '14:00'],
  // The hour is over this morning, and this evening it is still to come.
  ['5h đón con', TODAY, '17:00', 'đón con'],
  ['5h30 đón con', TODAY, '17:30', 'đón con'],
  ['7h đi nhậu', TODAY, '19:00', 'đi nhậu'],
  ['đi nhậu 7h', TODAY, '19:00', 'đi nhậu'],
  ['8h họp nhóm', TODAY, '20:00', 'họp nhóm'],
  ['hôm nay 8h họp', TODAY, '20:00', 'họp'],
  ['hôm nay 10h gọi Nam', TODAY, '22:00', 'gọi Nam'],
  // From nine on it is as often tomorrow, and a named day is taken at its word.
  ['9h họp', TOMORROW, '09:00', 'họp'],
  ['11h ra sân bay', TOMORROW, '11:00', 'ra sân bay'],
  ['mai 5h đón con', TOMORROW, '05:00', 'đón con'],
  ['5h dậy chạy', TOMORROW, '05:00', 'dậy chạy'],
  ['wake up 6:30', TOMORROW, '06:30', 'wake up'],
  ['đặt báo thức 5h30', TOMORROW, '05:30', 'đặt báo thức'],
  ['7h đưa con đi học', TOMORROW, '07:00', 'đưa con đi học'],
  ['7h30 đi làm', TOMORROW, '07:30', 'đi làm'],
  // Evening classes, and food is no alarm.
  ['7h đi học đàn', TODAY, '19:00', 'đi học đàn'],
  ['6h mua thức ăn cho mèo', TODAY, '18:00', 'mua thức ăn cho mèo'],
  // The title keeps saying 8h.
  ['8h-10h họp', TOMORROW, '08:00'],
]);

table('half of the day left out, in the evening', [
  ['5h đón con', TOMORROW, '05:00', 'đón con'],
  ['8h họp', TOMORROW, '08:00', 'họp'],
  ['3h họp', TOMORROW, '15:00', 'họp'],
  ['hôm nay 8h họp', TODAY, null, '8h họp'],
  ['hôm nay 9h30 gọi Nam', TODAY, '21:30', 'gọi Nam'],
], { today: TODAY, nowMin: 21 * 60 });

table('half of the day left out, early in the morning', [
  ['7h họp', TODAY, '07:00', 'họp'],
  ['5h đón con', TODAY, '17:00', 'đón con'],
  ['3h họp', TODAY, '15:00', 'họp'],
], { today: TODAY, nowMin: 6 * 60 });

untouched('two hours of it, or at two?', ['2h học tiếng Anh', '1h đọc sách', '1h tập gym', '2h đi bộ', 'dọn nhà 2h', 'đón con 3h', '2h study']);

table('birthdays are always the next one', [
  ['sinh nhật mẹ 20/11', '2027-11-20', null, 'sinh nhật mẹ'],
  ['20/11 sinh nhật mẹ', '2027-11-20', null, 'sinh nhật mẹ'],
  ['kỷ niệm ngày cưới 5/12', '2027-12-05', null, 'kỷ niệm ngày cưới'],
  ['sinh nhat me 20/11', '2027-11-20', null, 'sinh nhat me'],
  ['mom birthday nov 20', '2027-11-20', null, 'mom birthday'],
  ['sinh nhật Linh 29/12', TODAY, null, 'sinh nhật Linh'],
  ['sinh nhật Linh 12/1', '2027-01-12', null, 'sinh nhật Linh'],
  // With its year it is that day.
  ['sinh nhật mẹ 20/11/2026', '2026-11-20', null, 'sinh nhật mẹ'],
]);

table('days of the week', [
  ['Thứ Bảy dọn tủ lạnh', SATURDAY, null, 'dọn tủ lạnh'],
  ['chủ nhật về quê', SUNDAY, null, 'về quê'],
  ['T7 đi đá bóng với Tú', SATURDAY, null, 'đi đá bóng với Tú'],
  ['CN rửa xe', SUNDAY, null, 'rửa xe'],
  ['thứ sáu này nộp bài', FRIDAY, null, 'nộp bài'],
  ['nộp bài vào thứ tư', TOMORROW, null, 'nộp bài'],
  ['cuối tuần dọn nhà', SATURDAY, null, 'dọn nhà'],
  ['cuối tuần này về ngoại', SATURDAY, null, 'về ngoại'],
  ['cuối tuần sau đi Vũng Tàu', '2027-01-09', null, 'đi Vũng Tàu'],
  ['thứ 2 tuần sau nộp hồ sơ', MONDAY, null, 'nộp hồ sơ'],
  ['thứ 5 tuần tới khám mắt', '2027-01-07', null, 'khám mắt'],
  ['tuần sau thứ 4 họp lớp', '2027-01-06', null, 'họp lớp'],
  ['trả Nam 500k thứ 6', FRIDAY, null, 'trả Nam 500k'],
  ['gặp Nam thứ 7', SATURDAY, null, 'gặp Nam'],
  // Today counts while the hour is still ahead.
  ['thứ 3 mua cá', TODAY, null, 'mua cá'],
  ['thứ 3 19h tập gym', TODAY, '19:00', 'tập gym'],
  ['thứ 3 8h họp', NEXT_TUESDAY, '08:00', 'họp'],
  ['nộp báo cáo trước thứ 6', FRIDAY, null],
  // With another day in the line, "Mai" is somebody.
  ['Mai sinh nhật thứ 7', SATURDAY, null, 'Mai sinh nhật'],
]);

table('short names of the days, in capitals or not', [
  // The first word, the last word.
  ['t2 nộp báo cáo', MONDAY, null, 'nộp báo cáo'],
  ['cn về quê', SUNDAY, null, 'về quê'],
  ['Cn về quê', SUNDAY, null, 'về quê'],
  ['đi nhậu t7', SATURDAY, null, 'đi nhậu'],
  ['đi nhậu t7!', SATURDAY, null, 'đi nhậu!'],
  ['đi nhậu t7 nhé', SATURDAY, null, 'đi nhậu nhé'],
  ['về quê cn', SUNDAY, null, 'về quê'],
  ['dọn nhà t7', SATURDAY, null, 'dọn nhà'],
  ['t7 này đi biển', SATURDAY, null, 'đi biển'],
  // Next to an hour or a part of the day.
  ['t7 20h đi nhậu', SATURDAY, '20:00', 'đi nhậu'],
  ['đi nhậu 20h t7 với Nam', SATURDAY, '20:00', 'đi nhậu với Nam'],
  ['đi nhậu t7 lúc 20h với Nam', SATURDAY, '20:00', 'đi nhậu với Nam'],
  ['đi nhậu t7 khoảng 20h với Nam', SATURDAY, '20:00', 'đi nhậu với Nam'],
  ['đi nhậu t7 vào lúc 20h với Nam', SATURDAY, '20:00', 'đi nhậu với Nam'],
  ['cn đá bóng 5h chiều', SUNDAY, '17:00', 'đá bóng'],
  ['đá bóng 5h chiều cn với lớp', SUNDAY, '17:00', 'đá bóng với lớp'],
  ['lấy hàng chiều t7', SATURDAY, null, 'lấy hàng buổi chiều'],
  ['lấy hàng chiều t7 ở quận 1', SATURDAY, null, 'lấy hàng buổi chiều ở quận 1'],
  ['lấy hàng t7 buổi chiều ở quận 1', SATURDAY, null, 'lấy hàng buổi chiều ở quận 1'],
  // The week or the date beside it says that it is a day.
  ['đi cắm trại t7 tuần sau với lớp', '2027-01-09', null, 'đi cắm trại với lớp'],
  ['tất niên t5 31/12 ở nhà Nam', THURSDAY, null, 'tất niên ở nhà Nam'],
  ['di nhau t7', SATURDAY, null, 'di nhau'],
  ['chieu cn di sieu thi', SUNDAY, null, 'chieu di sieu thi'],
]);

untouched('short names that may be something else', [
  // A shirt, a terminal, a branch, July.
  'mua áo t5 giảm giá',
  'mua đồ t5 giảm giá',
  'mua áo t5',
  'đón khách ga t2',
  'họp cn Hà Nội',
  'tuyển thợ khu cn',
  'đóng tiền nhà t7',
  'xem lại báo cáo t3',
  'nghỉ phép 15 t7',
  'chở 3t7',
  'đóng tiền ngày 5 t7',
  // Several of them.
  'yoga t3 t5 t7',
  'yoga t3, t5',
  't2-t6 học',
  't7 cn nghỉ',
  't7 với cn nghỉ',
  'mua vé t3 đi t7',
]);

table('counted from now', [
  ['15 phút nữa tắt bếp', TODAY, '14:15', 'tắt bếp'],
  ['30p nữa lấy đồ', TODAY, '14:30', 'lấy đồ'],
  ["10' nữa trở gà", TODAY, '14:10', 'trở gà'],
  ['trong 30 phút nữa phải ra khỏi nhà', TODAY, '14:30', 'phải ra khỏi nhà'],
  ['khoảng 20 phút nữa gọi lại', TODAY, '14:20', 'gọi lại'],
  ['gọi Nam 15 phút nữa', TODAY, '14:15', 'gọi Nam'],
  ['nửa tiếng nữa gọi lại', TODAY, '14:30', 'gọi lại'],
  ['2 tiếng nữa', TODAY, '16:00'],
  ['2h nữa gọi lại', TODAY, '16:00', 'gọi lại'],
  ['2 giờ nữa gọi lại', TODAY, '16:00', 'gọi lại'],
  ['1 tiếng rưỡi nữa vớt sữa chua', TODAY, '15:30', 'vớt sữa chua'],
  ['1h30 nữa vớt sữa chua', TODAY, '15:30', 'vớt sữa chua'],
  ['1 tiếng 30 nữa vớt sữa chua', TODAY, '15:30', 'vớt sữa chua'],
  ['1 tiếng 15 phút nữa lấy bánh', TODAY, '15:15', 'lấy bánh'],
  ['một tiếng nữa lấy bánh', TODAY, '15:00', 'lấy bánh'],
  ['còn 20 phút nữa là họp', TODAY, '14:20', 'họp'],
  ['ăn tối 5 tiếng nữa', TODAY, '19:00', 'ăn tối'],
  // Into the next day, and no further than one day.
  ['12 tiếng nữa uống thuốc', TOMORROW, '02:00', 'uống thuốc'],
  ['24h nữa tháo băng', TOMORROW, '14:00', 'tháo băng'],
  // Days give no time of their own.
  ['3 ngày nữa gia hạn sim', FRIDAY, null, 'gia hạn sim'],
  ['gia hạn sim 3 ngày nữa', FRIDAY, null, 'gia hạn sim'],
  ['trong 3 ngày nữa phải nộp', FRIDAY, null, 'phải nộp'],
  ['3 ngày nữa 8h nộp bài', FRIDAY, '08:00', 'nộp bài'],
  ['ba hôm nữa trả sách', FRIDAY, null, 'trả sách'],
  ['60 ngày nữa thay lọc nước', '2027-02-27', null, 'thay lọc nước'],
  ['15 phut nua tat bep', TODAY, '14:15', 'tat bep'],
  ['nua tieng nua goi lai', TODAY, '14:30', 'goi lai'],
  ['1 tieng ruoi nua goi lai', TODAY, '15:30', 'goi lai'],
  ['3 ngay nua gia han sim', FRIDAY, null, 'gia han sim'],
  ['15 phut nữa tắt bếp', TODAY, '14:15', 'tắt bếp'],
  ['in 20 minutes turn off oven', TODAY, '14:20', 'turn off oven'],
  ['turn off oven in 5 min', TODAY, '14:05', 'turn off oven'],
  ['in 2h call Sam', TODAY, '16:00', 'call Sam'],
  ['call Sam in an hour', TODAY, '15:00', 'call Sam'],
  ['in half an hour call Sam', TODAY, '14:30', 'call Sam'],
  ['in two hours call Sam', TODAY, '16:00', 'call Sam'],
  ['in 1 hour 30 minutes call Sam', TODAY, '15:30', 'call Sam'],
  ['in an hour', TODAY, '15:00'],
  ['in 3 days pay rent', FRIDAY, null, 'pay rent'],
]);

untouched('a length, not counted from now', [
  'tập 45 phút',
  'chạy 5km trong 30 phút',
  '2 tiếng họp',
  'họp trong 2 tiếng',
  '15 phút sau tắt bếp',
  'sau 15 phút tắt bếp',
  'ngủ thêm 30 phút nữa',
  'cần 2 tiếng nữa để xong',
  'hơn 2 tiếng nữa mới xong',
  // How many exactly?
  'vài phút nữa gọi lại',
  '5-10 phút nữa gọi lại',
  '15 - 20 phút nữa gọi lại',
  '2-3 ngày nữa trả sách',
  'hai ba ngày nữa trả sách',
  'hai mươi phút nữa gọi lại',
  'hai muoi phut nua goi lai',
  '1.5 tiếng nữa gọi lại',
  // Too far away, and weeks and months.
  '0 phút nữa',
  '25 tiếng nữa gọi lại',
  '48h nữa gọi lại',
  '61 ngày nữa gọi lại',
  '2 tuần nữa tái khám',
  'một tháng nữa tái khám',
  // Two moments, or a moment and an hour.
  '5 phút nữa đảo thịt, 10 phút nữa tắt bếp',
  '30 phút nữa họp 15h',
  'mai gọi lại 15 phút nữa',
  // English: only at the start or the end, and not how long something takes.
  'run 5k in 30 minutes',
  'read 20 pages in an hour',
  'call Sam in 2h about the rent',
  'be back in a minute',
  'in 2 weeks see the dentist',
  'in 90 days renew',
]);

table('dates', [
  ['31-12 chốt sổ', THURSDAY, null, 'chốt sổ'],
  ['31/12/2026 chốt sổ', THURSDAY, null, 'chốt sổ'],
  ['5/1/27 chốt sổ', NEXT_TUESDAY, null, 'chốt sổ'],
  ['chốt sổ ngày 31.12', THURSDAY, null, 'chốt sổ'],
  ['31.12.2026 chốt sổ', THURSDAY, null, 'chốt sổ'],
  ['chốt sổ ngày 31/12', THURSDAY, null, 'chốt sổ'],
  ['31 tháng 12 chốt sổ', THURSDAY, null, 'chốt sổ'],
  ['ngày 1 tháng 1 năm 2027 đi lễ', FRIDAY, null, 'đi lễ'],
  ['15/1 đổi bằng lái', '2027-01-15', null, 'đổi bằng lái'],
  ['05/01 họp phụ huynh', NEXT_TUESDAY, null, 'họp phụ huynh'],
  ['8/3 mua hoa cho mẹ', '2027-03-08', null, 'mua hoa cho mẹ'],
  ['tối 31/12 ăn lẩu', THURSDAY, null, 'tối ăn lẩu'],
  ['ngày 5 đóng tiền nhà', NEXT_TUESDAY, null, 'đóng tiền nhà'],
  ['đóng tiền nhà ngày 5', NEXT_TUESDAY, null, 'đóng tiền nhà'],
  ['ngày 30 gửi bảng lương', TOMORROW, null, 'gửi bảng lương'],
  ['đóng học phí ngày 5 tháng sau', NEXT_TUESDAY, null, 'đóng học phí'],
  ['bảo hiểm hết hạn 15/1', '2027-01-15', null],
  ['thi cuối kỳ 15/1', '2027-01-15', null, 'thi cuối kỳ'],
  // More than 60 days back means next year.
  ['30/10 xem lại hợp đồng', '2026-10-30', null, 'xem lại hợp đồng'],
  ['29/10 xem lại hợp đồng', '2027-10-29', null, 'xem lại hợp đồng'],
  // Two words for the same day agree.
  ['thứ 5 31/12 tất niên', THURSDAY, null, 'tất niên'],
  ['thứ 6, ngày 1/1, về quê', FRIDAY, null, 'về quê'],
  ['mai thứ 4 họp lớp', TOMORROW, null, 'họp lớp'],
  ['thứ 5 ngày 7/1 khám mắt', '2027-01-07', null, 'khám mắt'],
]);

table('without accents', [
  ['8h mai di cho mua trung', TOMORROW, '08:00', 'di cho mua trung'],
  ['mai di cho', TOMORROW, null, 'di cho'],
  ['mai di cho 8h', TOMORROW, '08:00', 'di cho'],
  ['di cho ngay mai', TOMORROW, null, 'di cho'],
  ['chieu nay don con', TODAY, null, 'chieu don con'],
  ['toi nay 8h goi cho me', TODAY, '20:00', 'goi cho me'],
  ['sang mai goi cho chi Mai', TOMORROW, null, 'sang goi cho chi Mai'],
  ['uong thuoc 7h sang', TOMORROW, '07:00', 'uong thuoc'],
  ['goi me 8h toi', TODAY, '20:00', 'goi me'],
  ['an toi 7h', TODAY, '19:00', 'an toi'],
  ['an toi t7', SATURDAY, null, 'an toi'],
  // "mai tối" or "mai tôi"?
  ['mai toi hop 8h', TOMORROW, null, 'toi hop 8h'],
  ['3 gio chieu hop', TODAY, '15:00', 'hop'],
  ['hom nay mua sua', TODAY, null, 'mua sua'],
  ['ngay mai nop bai', TOMORROW, null, 'nop bai'],
  ['ngay kia kham rang', THURSDAY, null, 'kham rang'],
  ['thu 7 di sieu thi', SATURDAY, null, 'di sieu thi'],
  ['thu hai nop ho so', MONDAY, null, 'nop ho so'],
  ['gap Nam thu 7', SATURDAY, null, 'gap Nam'],
  ['chu nhat ve que', SUNDAY, null, 've que'],
  ['cuoi tuan don nha', SATURDAY, null, 'don nha'],
  ['thu 2 tuan sau 9h hop nhom', MONDAY, '09:00', 'hop nhom'],
  ['8h30 toi thu 7 xem phim', SATURDAY, '20:30', 'xem phim'],
  ['12h dem nay san ve', TOMORROW, '00:00', 'san ve'],
  ['ngay 5 dong tien nha', NEXT_TUESDAY, null, 'dong tien nha'],
  ['31 thang 12 chot so', THURSDAY, null, 'chot so'],
  ['8h 31 thang 12 hop nhom', THURSDAY, '08:00', 'hop nhom'],
  ['8h ngay 5 hop nhom', NEXT_TUESDAY, '08:00', 'hop nhom'],
  ['ngay 5 goi me', NEXT_TUESDAY, null, 'goi me'],
  ['nghi le 30/4 ve que', '2027-04-30', null, 'nghi le ve que'],
  ['sinh nhat Nam 19h', TODAY, '19:00', 'sinh nhat Nam'],
  // "toi" after a day is "tôi" more often than "tối": it stays, and changes no hour.
  ['mai toi di hop', TOMORROW, null, 'toi di hop'],
  ['mua do khuyen mai 19h', TODAY, '19:00', 'mua do khuyen mai'],
  // One word without its accent in a line that has them.
  ['8h toi nay họp nhóm', TODAY, '20:00', 'họp nhóm'],
  ['ngay mai đi khám', TOMORROW, null, 'đi khám'],
  ['chu nhat về quê', SUNDAY, null, 'về quê'],
]);

untouched('no date and no time in the line', [
  'mua sữa',
  'mua trứng, sữa, bánh mì',
  'gọi 0912345678',
  'phòng 302',
  'đọc https://example.com/31/12/8h-mai.html',
  '🛒 mua sữa',
]);

untouched('how long, how much, how often is not a time', [
  'ngủ 8h',
  'ngủ đủ 8h',
  'ngủ 7-8h',
  'ngủ 7h30',
  'trong 2h',
  'trong 8h phải uống 2 lít nước',
  'gym 2h đồng hồ',
  'tập 1h',
  'học 2h',
  '2 giờ học',
  'đi bộ 1h30',
  '8h/ngày',
  'làm việc 8h/ngày',
  'mỗi 2h uống nước',
  'cách 8h uống 1 viên',
  'uống thuốc cách nhau 6h',
  'uống 1 viên 8h/lần',
  '8h một lần',
  '8h 1 lần',
  'nhịn ăn 16h',
  'nhịn ăn 16:8',
  'ngâm đậu 8h',
  'cần 5h để làm slide',
  'lái xe hơn 6h',
  'ngủ 7.5h',
  'chạy 5:30/km',
  'plank 1:30',
  'chạy 21km 1:50:00',
  'mở cửa 24/7',
  'mở cửa 24h',
  'quay video 9:16',
]);

untouched('amounts and scores are not a date', [
  'mua 3-4 quả trứng',
  '1/2 kg thịt bò',
  'uống 1/2 viên',
  '2/3 chén cơm',
  '500g ức gà',
  'thêm 5g muối',
  '8g muối',
  'giảm 20-30%',
  'đạt 8/10',
  'tập 5/7 ngày',
  'huyết áp 12/8',
  'uống ngày 2 lần',
  'uống ngày 2,5 lít nước',
  'uống ngày 2.5 lít nước',
  'ngày 3 viên sau ăn',
  'đi Đà Lạt 3 ngày 2 đêm',
  'di Da Lat 3 ngay 2 dem',
  'trả góp kỳ 3/12',
  'ti le 3/7 dong y',
  'mua mấy thứ 2k',
  'xếp thứ 5 toàn khối',
  'Ngày 1: ngực và tay sau',
  'ngày 2 của thử thách',
  'thu 7 trieu tien nha',
  'thi đấu thua 2-1',
]);

untouched('names, flowers and places are not a day', [
  'gọi cho chị Mai',
  'gọi Mai',
  'sinh nhật Mai',
  'Mai Anh sinh nhật',
  'Mai, Lan và Hương đi ăn',
  'Mai với Lan đi ăn',
  'Mai ơi gửi giúp chị hồ sơ',
  'lặt lá mai',
  'khuyến mai 50%',
  'gọi cho mai',
  'nhắn chị mai',
  'mua hoa mai',
  'tỉa cành mai',
  'mua ô mai',
  'uống trà sương mai',
  'đi mai châu',
  'đặt taxi mai linh',
  'bài tập thứ 2',
  'tiêm mũi thứ hai',
  'lần thứ 3',
  'ra sân bay T2',
  'họp CN Hà Nội',
  'nhà số 12/3 Lê Lợi',
  'ăn phở đường 30/4',
  'đo chiều cao cho bé',
  'tối đa 3 ly cà phê',
  'sáng tạo nội dung',
  'thu tiền nhà',
]);

untouched('a day the note is not about', [
  'tuần sau 8h họp',
  'tháng sau đóng bảo hiểm',
  'hôm nào 8h tối rảnh thì gọi',
  'mỗi ngày 8h uống thuốc',
  'uống thuốc 8h hàng ngày',
  '8h tối mỗi ngày uống thuốc',
  'thứ 2,4,6 18h đi tập',
  'T2-T6 8h học',
  'tập 3-5-7 lúc 18h',
  'mỗi thứ 2 họp nhóm',
  'cân mỗi sáng thứ 2',
  'thứ 7 hàng tuần gọi mẹ',
  'từ thứ 2 đến thứ 6 ăn chay',
  'dời lịch họp sang thứ 5',
  'đổi ca với Nam thứ 7',
  'chuyển nhà sang thứ 5',
  'nghỉ đến thứ 2',
  'chuẩn bị đồ cho ngày mai',
  'hôm qua quên uống thuốc',
  'xem ảnh tối qua',
  'thứ 7 tuần trước nợ Nam 200k',
  'mùng 1 Tết 8h về quê',
  'giỗ ông 15/3 âm lịch',
  'mai mốt rảnh học đàn',
  'sinh 12/3/1995',
]);

untouched('not sure enough: a missed time is a small loss, a wrong one is a bug', [
  '8h60 họp',
  'khám bệnh 8-11h',
  'họp 2 giờ',
  // 10:00 or 22:00.
  '10h đi ngủ',
  // Which of them?
  '8h họp, 10h gặp khách',
  'uống thuốc 8h 12h 20h',
  'mai hoặc mốt đi khám',
  'thứ 7 hay chủ nhật đi chơi',
  // 1 January 2027 is a Friday.
  'thứ 2 ngày 1/1 họp',
  // February 1st, or a half.
  '1/2 đi khám',
  // "tối" or "tôi", "mốt" or "một", "đêm" or "đem".
  '8h toi di an voi Nam',
  'mot 8h di kham',
  '8h dem do di giat',
  'tối 30 đi chợ hoa 19h',
]);

table('a day is sure, the hour is not: the day is read, the words of the hour stay', [
  ['8h mai mua đồ ăn tối', TOMORROW, null, '8h mua đồ ăn tối'],
  ['mai 8h họp, 10h gặp khách', TOMORROW, null, '8h họp, 10h gặp khách'],
  // 14:00 now, and neither 08:00 nor 20:00 fits what is over.
  ['hôm nay 1h họp', TODAY, null, '1h họp'],
  ['sáng nay 8h uống thuốc', TODAY, '08:00', 'uống thuốc'],
]);

untouched('without accents: words that only look like a day', [
  'hoa mai',
  'mua o mai',
  'goi chi mai',
  'kham o bach mai',
  'ngu 8h',
  'cach 8h uong 1 vien',
  'uong thuoc cach nhau 8h',
  'moi ngay 8h uong thuoc',
  'uong ngay 2 goi',
  'tuan sau 8h hop',
  'chuan bi do cho ngay mai',
  'gio to hung vuong 10/3',
  'sap xep do theo thu tu',
  'thu tien nha',
  'dem do di giat',
  'sang nha Nam choi',
  'toi da 3 ly ca phe',
]);

// ---------------------------------------------------------------------------------------------------
// English
// ---------------------------------------------------------------------------------------------------

table('English', [
  ['call mum tomorrow', TOMORROW, null, 'call mum'],
  ['Tomorrow 8am gym', TOMORROW, '08:00', 'gym'],
  ['gym at 8am tomorrow', TOMORROW, '08:00', 'gym'],
  ['tomorrow morning buy eggs', TOMORROW, null, 'buy eggs'],
  ['today buy milk', TODAY, null, 'buy milk'],
  ['3:30 dentist', TODAY, '15:30', 'dentist'],
  ['dinner with Sam 7', null, null],
  ['movie tonight', TODAY, null, 'movie'],
  ['movie tonight at 8:30', TODAY, '20:30', 'movie'],
  ['tonight 8pm movie', TODAY, '20:00', 'movie'],
  ['dentist on Friday at 3:30 pm', FRIDAY, '15:30', 'dentist'],
  ['dentist friday 3pm', FRIDAY, '15:00', 'dentist'],
  ['next monday team meeting', MONDAY, null, 'team meeting'],
  ['this friday pay rent', FRIDAY, null, 'pay rent'],
  ['pay rent by friday', FRIDAY, null, 'pay rent'],
  ['saturday morning clean the house', SATURDAY, null, 'clean the house'],
  ['friday evening 7:30 dinner', FRIDAY, '19:30', 'dinner'],
  ['dec 31 party', THURSDAY, null, 'party'],
  ['31 dec party', THURSDAY, null, 'party'],
  ['party on december 31st', THURSDAY, null, 'party'],
  ['jan 5 pay rent', NEXT_TUESDAY, null, 'pay rent'],
  ['5 jan 2027 pay rent', NEXT_TUESDAY, null, 'pay rent'],
  ['meet Sam at 14:30', TODAY, '14:30', 'meet Sam'],
  ['meeting from 2 to 3 pm tomorrow', TOMORROW, '14:00', 'meeting from 2 to 3 pm'],
  ['meeting 2-3pm tomorrow', TOMORROW, '14:00', 'meeting 2-3pm'],
  ['lunch with Sam 12pm', TOMORROW, '12:00', 'lunch with Sam'],
  ['12am flash sale', TOMORROW, '00:00', 'flash sale'],
  ['take pills 9 a.m.', TOMORROW, '09:00', 'take pills'],
  ['send the report before friday', FRIDAY, null],
  ['call Mai tomorrow', TOMORROW, null, 'call Mai'],
  ['9:00 in the evening call Dad', TODAY, '21:00', 'call Dad'],
]);

untouched('English: not a date or a time', [
  'buy milk',
  'sleep 8h',
  'run for 1h',
  'work 8h a day',
  'every monday 8am yoga',
  'take pills every 8h',
  'next week 8am meeting',
  'last friday photos',
  'buy 500g beef',
  '24/7 support',
  'the day after tomorrow',
  'off until monday',
  '12/31 party',
  'may 5',
  'fri 8pm dinner',
]);

// ---------------------------------------------------------------------------------------------------
// The chip and the title
// ---------------------------------------------------------------------------------------------------

describe('the words behind the chips', () => {
  it.each([
    ['8h mai đi chợ', 'mai', '8h'],
    ['đi chợ lúc 8h sáng Thứ Bảy', 'sáng Thứ Bảy', '8h'],
    ['uống thuốc 7h sáng', null, '7h sáng'],
    ['chiều nay họp', 'chiều nay', null],
    ['họp vào ngày 31/12', 'ngày 31/12', null],
    ['họp 8h - 10h mai', 'mai', '8h - 10h'],
    ['thứ 5 31/12 tất niên', 'thứ 5 31/12', null],
    ['trong 15 phút nữa tắt bếp', null, '15 phút nữa'],
    ['3 ngày nữa gia hạn sim', '3 ngày nữa', null],
    ['in 2h call Sam', null, 'in 2h'],
    ['8:30 PM movie', null, '8:30 PM'],
    ['mua sữa', null, null],
  ])('%s', (text, dateText, timeText) => {
    expect(parseNote(text, NOW)).toMatchObject({ dateText, timeText });
  });
});

describe('the title', () => {
  it.each([
    // Nothing left: the text itself, still with its day and time.
    ['8h mai', '8h mai'],
    ['Thứ 7', 'Thứ 7'],
    ['31/12 !!', '31/12 !!'],
    // Separators around the words that were read.
    ['8h mai: họp nhóm', 'họp nhóm'],
    ['họp nhóm - 8h mai', 'họp nhóm'],
    ['họp nhóm, 8h mai, phòng A', 'họp nhóm, phòng A'],
    ['họp nhóm (8h mai)', 'họp nhóm'],
    ['họp nhóm (8h mai, phòng A)', 'họp nhóm (phòng A)'],
    ['mai  đi   chợ', 'đi chợ'],
    // The rest stays as typed.
    ['8h mai Đi chợ!', 'Đi chợ!'],
    ['mai họp?', 'họp?'],
    ['MAI HỌP 8H', 'HỌP'],
    ['mai mua 1,5 lít sữa (ít đường)', 'mua 1,5 lít sữa (ít đường)'],
    ['mai đón con 👨\u200d👩\u200d👧', 'đón con 👨\u200d👩\u200d👧'],
  ])('%s', (text, title) => {
    expect(parseNote(text, NOW).title).toBe(title);
  });
});

// ---------------------------------------------------------------------------------------------------
// Other days and hours
// ---------------------------------------------------------------------------------------------------

table('on a Saturday morning', [
  ['thứ 7 đi siêu thị', '2027-01-02', null, 'đi siêu thị'],
  ['thứ 7 8h đi siêu thị', '2027-01-09', '08:00', 'đi siêu thị'],
  ['thứ 7 20h đi xem phim', '2027-01-02', '20:00', 'đi xem phim'],
  ['thứ 7 tuần sau đi cắm trại', '2027-01-09', null, 'đi cắm trại'],
  ['cuối tuần dọn nhà', '2027-01-02', null, 'dọn nhà'],
  // The year has turned: the last 31/12 is not meant.
  ['31/12 tổng kết', '2027-12-31', null, 'tổng kết'],
], { today: '2027-01-02', nowMin: 9 * 60 });

table('on a Sunday evening', [
  ['thứ 2 nộp bài', '2027-01-04', null, 'nộp bài'],
  ['thứ 2 tuần sau nộp bài', '2027-01-04', null, 'nộp bài'],
  ['chủ nhật tuần sau về quê', '2027-01-10', null, 'về quê'],
  ['cuối tuần đi biển', '2027-01-09', null, 'đi biển'],
], { today: '2027-01-03', nowMin: 20 * 60 });

table('at the end of a month', [
  ['ngày 31 chốt sổ', '2027-01-31', null, 'chốt sổ'],
  ['ngày 30 chốt sổ', '2027-01-30', null, 'chốt sổ'],
  ['ngày 5 đóng tiền nhà', '2027-02-05', null, 'đóng tiền nhà'],
  // February 2027 has neither.
  ['ngày 29 chốt sổ', null, null],
  ['29/2 chốt sổ', null, null],
  ['31/4 chốt sổ', null, null],
], { today: '2027-01-30', nowMin: 9 * 60 });

table('in a leap year', [['29/2 chốt sổ', '2028-02-29', null, 'chốt sổ']], { today: '2028-01-15', nowMin: 9 * 60 });

table('just after midnight', [
  ['8h mai họp', '2026-12-30', '08:00', 'họp'],
  ['12h đêm nay săn vé', '2026-12-30', '00:00', 'săn vé'],
  // This night, not the next one.
  ['2h đêm nay xem bóng đá', '2026-12-29', '02:00', 'xem bóng đá'],
  ['7h uống thuốc', '2026-12-29', '07:00', 'uống thuốc'],
], { today: '2026-12-29', nowMin: 30 });

it('counts from the minute it is, across midnight', () => {
  const late = { today: '2026-12-31', nowMin: 23 * 60 + 58 };
  expect(read('1 phút nữa tắt bếp', late)).toEqual(['2026-12-31', '23:59', 'tắt bếp']);
  expect(read('in 5 minutes turn off oven', late)).toEqual(['2027-01-01', '00:03', 'turn off oven']);
});

it('counts the minute of now as still ahead', () => {
  expect(read('14h họp')).toEqual([TODAY, '14:00', 'họp']);
  expect(read('13h59 họp')).toEqual([TOMORROW, '13:59', 'họp']);
});

// ---------------------------------------------------------------------------------------------------
// Whatever is typed or pasted
// ---------------------------------------------------------------------------------------------------

describe('any text', () => {
  it('reads accents that arrive as separate marks (NFD, iOS) and keeps the letters', () => {
    const typed = '8h sáng thứ bảy đưa bé đi khám ở Đồng Nai';
    expect(typed.normalize('NFD')).not.toBe(typed);
    expect(read(typed.normalize('NFD'))).toEqual([SATURDAY, '08:00', 'đưa bé đi khám ở Đồng Nai']);
    expect(read('tối nay họp nhóm'.normalize('NFD'))).toEqual([TODAY, null, 'tối họp nhóm']);
  });

  it('puts everything on one line', () => {
    expect(read('  mai\tđi\u00a0chợ\n mua   sữa\u200b ')).toEqual([TOMORROW, null, 'đi chợ mua sữa']);
    expect(read('')).toEqual([null, null, '']);
    expect(read(' \n ')).toEqual([null, null, '']);
  });

  it('keeps 300 characters and no half emoji', () => {
    expect(read(`mai ${'a'.repeat(400)}`)[2]).toHaveLength(NOTE_TITLE_MAX - 4);
    expect(parseNote(`${'a'.repeat(299)}🥚🥚`, NOW).title).toBe('a'.repeat(299));
  });

  it('stays fast on long and strange lines', () => {
    const lines = ['1/', '8h', '8h ', 'mai ', '8:', '31/12-', '(', '-', '9', 'thứ 2,', 'T2-', 'lúc ', 'từ 8h đến ', 'ngày ', '8h kém ', '.', ' '].map((s) =>
      s.repeat(Math.ceil(300 / s.length)),
    );
    lines.push('mai '.repeat(100_000), '9'.repeat(1_000_000), 'e\u0301'.repeat(200_000));
    const start = performance.now();
    for (const line of lines) expect(parseNote(line, NOW).title.length).toBeLessThanOrEqual(NOTE_TITLE_MAX);
    expect(performance.now() - start).toBeLessThan(1000);
  });

  it('never gives a time without a day, an impossible day or an empty title', () => {
    const words =
      'mai Mai mốt nay hôm ngày tuần tháng thứ T2 T7 CN chủ nhật sau tới này trước sáng trưa chiều tối đêm 8h 12h 0h 23h59 8:30 25h 3 5 12 29 31 2027 31/12 29/2 1/2 31-12 h : / - , . ( ) giờ rưỡi kém lúc vào từ đến ngủ họp mỗi today tonight tomorrow monday next dec feb pm am at hom toi dem sang thu chu nhat t7 cn phút p nữa nửa một in an hour days 15'.split(
        ' ',
      );
    let seed = 7;
    const pick = (n: number) => (seed = (seed * 48_271) % 2_147_483_647) % n;
    for (let i = 0; i < 6000; i++) {
      const text = Array.from({ length: 1 + pick(9) }, () => `${words[pick(words.length)]}${pick(5) === 0 ? '' : ' '}`).join('');
      const today = addDays('2026-01-01', pick(1200));
      const note = parseNote(text, { today, nowMin: pick(1440) });
      const label = `${today} "${text}"`;
      expect([label, note.title.trim() !== '' && note.title.length <= NOTE_TITLE_MAX]).toEqual([label, true]);
      expect([label, note.date === null || isValidLocalDate(note.date)]).toEqual([label, true]);
      expect([label, note.timeMin === null || (note.date !== null && note.timeMin >= 0 && note.timeMin < 1440)]).toEqual([label, true]);
      expect([label, note.date === null || compareDates(note.date, addDays(today, -61)) > 0]).toEqual([label, true]);
      expect([label, (note.dateText === null || note.date !== null) && (note.timeText !== null) === (note.timeMin !== null)]).toEqual([label, true]);
    }
  });
});
