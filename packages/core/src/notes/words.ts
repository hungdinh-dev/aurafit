/**
 * The words the note grammar knows (NOT-01): everyday Vietnamese and English, our own choice.
 *
 * Without accents many words fall together: "cho" is "cho" and "chợ", "nhat" ends "sinh nhat". The
 * second argument of `words` is the list for such lines, without the words that would mislead there.
 */
import { except, words, type Words } from './text';

// --- The day ---------------------------------------------------------------------------------------
export const TODAY = words('today');
export const TONIGHT = words('tonight');
export const TOMORROW = words('tomorrow tmr tmrw');
export const NAY = words('nay');
export const MAI = words('mai');
/** "mot" is nearly always "một" (one): "mốt" needs its accent. */
export const MOT = words('mốt', '-');
export const PLAIN_MOT = words('-', 'mot');
/** "hai mươi mốt", "hợp mốt": twenty-one, and fashion. */
export const NOT_MOT = words('mươi hăm trăm lẻ hợp đúng lỗi thời trang đời áo quần váy tóc', '-');
export const KIA = words('kia');
export const NGAY = words('ngày');
export const HOM = words('hôm');
export const BUA = words('bữa');
export const THU = words('thứ');
export const CHU = words('chủ chúa');
export const NHAT = words('nhật');
export const CUOI = words('cuối');
export const TUAN = words('tuần');
export const THANG = words('tháng');
/** 2 = Monday, as the Vietnamese names count. */
export const WEEKDAY_WORDS: readonly Words[] = ['hai', 'ba', 'tư', 'năm', 'sáu', 'bảy bẩy'].map((w) => words(w));
export const ENGLISH_WEEKDAYS: readonly Words[] = 'monday tuesday wednesday thursday friday saturday sunday'.split(' ').map((w) => words(w));
export const ENGLISH_MONTHS: readonly Words[] =
  'jan january|feb february|mar march|apr april|may|jun june|jul july|aug august|sep sept september|oct october|nov november|dec december'
    .split('|')
    .map((w) => words(w));
/** Not read, "mon" and "sat" are Vietnamese words too; next to an hour they are a day all the same. */
export const SHORT_WEEKDAYS = words('mon tue tues wed thur thurs fri sat sun');
export const ORDINAL = words('st nd rd th');
/** "thu 7 trieu": without accents "thu" is also "collect". */
export const COLLECTED = words('k nghìn ngàn triệu tr tỷ người khách lần');
export const LINK = words('và với hoặc hay đến tới and or to', 'va voi hoac hay den toi and or to');

export const THIS = words('này nay');
/** After "tuần", "tháng": the next one. */
export const NEXT = words('sau tới kế');
export const COMING = words('tới', '-');
export const LATER = words('sau');
/** After "tuần", "thứ 7": the one that is over. */
export const OVER = words('trước rồi vừa qua ngoái');
export const ENGLISH_NEXT = words('next');
export const ENGLISH_THIS = words('this');
export const OF = words('of');
export const BELONGING = words('của');
export const YEAR_WORD = words('năm');
export const ENGLISH_LAST = words('last previous');

// --- The part of the day ---------------------------------------------------------------------------
export const BUOI = words('buổi');
export const MORNING = words('sáng morning');
export const NOON = words('trưa noon');
export const AFTERNOON = words('chiều afternoon');
export const EVENING = words('tối evening');
export const IN = words('in');
/** "check in 14h", "đi in 8h": not the English "in". */
export const CHECK = words('check đi');
export const THE = words('the');
export const NIGHT = words('đêm khuya night');
/** These can stand without "nay" or "mai": "tối giặt đồ". "Morning call mom" cannot. */
export const VIETNAMESE_PART = words('sáng trưa chiều tối đêm khuya');
export const TAKES_BUOI = words('sáng trưa chiều tối');
/** "sáng sớm", "tối muộn", "đêm khuya". */
export const PART_TAIL = words('sớm muộn khuya');
/** Without its accent "toi" is also "tôi" and "tới", "dem" is also "đem". */
export const PLAIN_PART = words('toi dem');
/** "sang" is also "go over to". */
export const SANG = words('sang');
/** "tối đa", "chiều cao", "sáng tạo". */
export const NOT_EVENING = words('đa thiểu ưu giản hậu');
export const NOT_AFTERNOON = words('cao dài rộng sâu ngang lòng chuộng', 'cao dai rong ngang');
export const NOT_MORNING = words('tạo kiến tác suốt sủa chế màu');
/** "bóng tối", "ánh sáng", "đèn sáng". */
export const NOT_A_PART = words('ánh bóng đèn chiếu thắp', 'anh bong den');
/** "ăn tối 7h", "ca đêm": it tells the half of the day and keeps its name. */
export const MEAL = words('ăn bữa cơm tiệc ca trực lớp', 'an bua com tiec ca truc');
/** "mua đồ ăn tối 8h": the food is for the evening, the errand may not be. */
export const FOOD_FOR = words('đồ món thức nấu mua đặt chuẩn làm');

// --- The hour --------------------------------------------------------------------------------------
export const HOUR = words('h');
export const GIO = words('giờ');
export const HALF_PAST = words('rưỡi');
export const LESS = words('kém');
export const MINUTE = words('p ph phút');
export const AM = words('am');
export const PM = words('pm');
/** They belong to the day or the hour and leave the title with it. */
export const LEAD = words('lúc vào khoảng tầm chừng cỡ đúng từ trong ngay at on from around about by', 'luc vao khoang trong ngay at on from around about by');
/** An hour follows, not a length. */
export const AT = words('lúc vào at');
export const ABOUT = words('khoảng tầm chừng cỡ độ about around', 'khoang about around');
export const UNTIL = words('đến tới until till through', 'den until till through');
export const RANGE = words('đến tới to until till');
export const FROM = words('từ from');
/** A limit: the hour or the day is read, the words stay in the title. */
export const BEFORE = words('trước before');
export const AFTER = words('sau after');
export const DUE = words('hạn chót nhất deadline due', 'han chot deadline due');
/** "cả ngày mai", "hết tối nay". */
export const WHOLE = words('cả nguyên suốt hết trọn');
/** "muộn nhất 17h", but "ít nhất 8h". */
export const LATEST = words('muộn trễ chậm sớm');
/** "8g đón con", "họp 8g": what has an hour. */
export const PLAN = words(
  'họp đón đưa gọi khám học thi gặp nộp dậy về bay nhắc hẹn chạy tập đi ra lên xuống meeting gym call meet',
);
/** The other verbs a line starts with, for "7h sang uong thuoc" and "thứ 7 tới ăn cưới". */
export const DO = words('uống ăn mua làm nấu giặt dọn rửa tưới trả đóng gửi lấy sửa xem', 'uong an mua lam nau giat rua tuoi tra dong gui lay sua xem');
/** "thêm 8g muối". */
export const TAKE = words('ăn uống mua lấy pha thêm cho cân bỏ nêm');
/** "8 gio hoa", "5 gio cha": baskets and sausages ("giỏ", "giò"). */
export const BASKET_OF = words('hoa trái quà chả lụa');
/** "10h đi ngủ" is 22:00 for most people. */
export const SLEEP = words('ngủ bed sleep');
/** "2h học": two hours of it, or at two. */
export const MEASURED_IN_HOURS = words('học tập ngủ làm chạy đọc luyện bộ study read run walk work practice sleep');
/** What is done in the morning. */
export const WAKE = words('dậy wake alarm');
export const MORNING_PAIRS: readonly (readonly [Words, Words])[] = [
  [words('báo'), words('thức')],
  [words('đi'), words('làm')],
];
export const TO_SCHOOL: readonly (readonly [Words, Words])[] = [
  [words('đi'), words('học')],
  [words('đến tới'), words('trường lớp')],
];
/** Comes back every year. */
export const BIRTHDAY = words('birthday bday anniversary');
export const YEARLY_PAIRS: readonly (readonly [Words, Words])[] = [
  [words('sinh'), words('nhật')],
  [words('kỷ kỉ'), words('niệm')],
];

// --- How long, how much, how often -----------------------------------------------------------------
/** "mỗi 2h", "cách 8h", "every 8h": never an hour of the day. */
export const EVERY = words('mỗi cứ cách every each', 'moi cach every each');
/** "trong 2h", "hơn 6h", "in 2h". */
export const AMOUNT = words(
  'trong đây mất tốn hết đủ hơn gần thêm suốt dành cần được tổng cộng lâu nhất thiểu đa dưới quá vòng for in within over under after another only just',
  'trong ton het du hon gan suot duoc tong duoi thieu vong for in within over under after another only just',
);
/** "ngủ 8h", "làm việc 8h". */
export const LASTING = words('ngủ làm trực chờ đợi sleep slept work worked wait', 'ngu lam truc doi sleep slept work worked wait');
export const VIEC = words('việc');
/** "ngâm đậu xanh 8h", "nhịn ăn 16h": also with words in between, and for more than half a day. */
export const SOAKING = words('ngâm ủ ướp nhịn sạc hầm ninh fast fasting soak marinate charge');
/** "2h nữa", "8h liền". */
export const LASTED = words('nữa liền liên long later straight per each ago');
export const DONG = words('đồng');
export const HO = words('hồ');
/** "8h một lần", "8h/ngày", "8h a day". */
export const PER = words('lần ngày đêm tuần tháng buổi ca người day week night month km');
export const ONE = words('một mỗi a an one');
/** "8 giờ làm việc": with "giờ" written out. "2 giờ học" is too early for a class anyway. */
export const HOURS_OF = words('làm ngủ công dạy lái bay');
export const MOMENT = words('khi đó');
/** "tỉ lệ 16:10", "video 9:16". */
export const RATIO = words('lệ khung video ratio pace', 'khung video ratio pace');
/** What is counted: the number before it is no minute, and "1/2" before it is a half. */
export const MEASURE = except(
  words(
    'quả trái cái chiếc cây bó mớ nải củ bắp hộp chai lon lít ml l kg kí ký cân g gr gam gram mg tạ yến tấn lạng gói túi bịch thùng két lốc vỉ viên liều ống lọ tuýp miếng lát khoanh cuộn tấm tờ cuốn quyển bài câu trang chương phần suất đĩa bát tô chén ly cốc muỗng thìa người khách bạn đứa vé phòng bàn ghế bộ đôi cặp set rep reps hiệp lần lượt vòng bước km m cm mm phút giây tiếng giờ ngày đêm tuần năm tuổi k nghìn ngàn triệu tr tỷ tỉ đồng đ vnd usd đô kcal calo cal số điểm lớp buổi bữa cữ nhóm tầng people times hours days weeks months minutes mins min cups eggs sets',
  ),
  'hop goi qua ong',
);
/** "1/2 con gà"; but "8h 30 con đi học". */
export const ANIMAL = words('con');
/** "ngày 2 lần", "5/7 ngày". Shorter than MEASURE: "ngày 5 bạn Lan về" is a date. */
export const DOSE = except(
  words(
    'quả trái viên liều ống gói ly cốc chai lon lít ml chén bát tô hộp muỗng thìa lần lượt bữa cữ buổi tiếng giờ phút km bước hiệp set rep reps cái trang bài câu vòng điếu điểm kg k triệu ngày tuần tháng',
  ),
  'hop goi qua ong bat dieu',
);
/** "uong ngay 2 goi": without accents the verb tells a dose from "ngay 5 goi me". */
export const TAKEN = words('uống ăn dùng hút bôi nhỏ');
/** "số 12/3", "huyết áp 12/8", "đường 30/4": a place, a score. */
export const NUMBER_OF = words(
  'số ngõ ngách hẻm kiệt căn lô đường phố ở tại trên áp mắt đạt điểm tỉ tỷ lệ size level',
  'so ngo ngach hem kiet duong o tai tren ap dat diem ti ty size level',
);
/** "ti le 3/7"; but "nghi le 30/4" is a holiday. */
export const RATE = words('tỉ tỷ');
/** "trang 3/10", "tập 5/12": as likely a date as not. */
export const PIECE = words('bài buổi chương trang tập lần mũi đợt kỳ kì được tuần');
/** "mũi thứ 2", "lần thứ ba", "xếp thứ 5": the second, the third. "theo thu tu" is "theo thứ tự". */
export const COUNTED = words(
  'lần mũi liều đợt kỳ kì vòng tuần tháng năm tập chương trang phần tầng hiệp người cái chiếc đứa món cuốn quyển câu bước chai ly cốc viên set giải hạng mục chặng xếp đứng theo',
);
/** "buổi thứ 2": the second one, or the one on Monday. */
export const MAYBE_COUNTED = words('bài buổi ca tiết ngày');
/** "ga T2", "khu CN": the short name of something else. */
export const NOT_SHORT_DAY = words('ga bay toà tòa tầng block khu ở tại qua xuống lên đến size áo đh ngành cty', 'ga bay toa tang block khu o tai qua xuong len den size ao dh nganh cty');
/** "đi nhậu t7 nhé": the day is still the last word. */
export const PARTICLE = words('nhé nha nhá nhe ạ ok', 'nhe nha ok');
/** "tiền nhà T7", "báo cáo T3": July and March. */
export const MONTHLY = words('tiền lương phí cước đơn bill thuế cáo kê doanh thu hoạch', 'tien luong phi thue bill doanh hoach');

// --- Counted from now ------------------------------------------------------------------------------
export const NUMBERS: readonly Words[] = ['một a an one', 'hai two', 'ba three', 'bốn four', 'năm five', 'sáu six', 'bảy bẩy seven', 'tám eight', 'chín nine', 'mười ten'].map(
  (names) => words(names),
);
export const ARTICLE = words('a an');
export const HALF = words('nửa half');
export const AND = words('and');
export const MINUTES = words('phút p ph minute minutes min mins');
export const HOURS = words('tiếng giờ h hour hours hr hrs');
export const DAYS = words('ngày hôm bữa day days');
/** "thêm 30 phút nữa", "hơn 2 tiếng nữa": how long it still takes, or not exactly when. */
export const MORE = words('thêm hơn gần cần mất tốn đủ hết quá dưới suốt vòng nhất thiểu đa tận');
/** "còn 20 phút nữa là họp": leaves the title with it. Without accents "con" is the child. */
export const STILL = words('còn sau trong khoảng tầm chừng cỡ độ', 'sau trong khoang');

// --- Not the day of the note ------------------------------------------------------------------------
/** "chuẩn bị đồ cho ngày mai", "sau thứ 6", "mỗi thứ 2". */
export const NOT_THAT_DAY = words(
  'cho của sau hôm mỗi mọi các những cứ for of after since every each last previous black good',
  'sau hom moi cac for of after since every each last previous black good',
);
/** Typed without accents "cho" is "chợ" after these, else "cho": "chuan bi do cho ngay mai". */
export const GO = words('đi ra ghé');
/** "hoãn họp thứ 5", "chuyển lịch sang thứ 5": the day of something else. */
export const POSTPONE = words('dời hoãn lùi postpone reschedule', 'hoan lui postpone reschedule');
export const MOVE = words('chuyển đổi move', 'chuyen doi move');
/** "đổi ca thứ 7", "chuyển lịch họp thứ 5"; but "đổi tiền thứ 7". */
export const SCHEDULE = words('lịch ca giờ hẹn họp ngày');
export const OVER_TO = words('sang qua thành');
/** "mỗi ngày", "từng tuần". "hàng" is also goods: "giao hàng ngày mai". */
export const REPEAT = words('mỗi mọi từng every each');
export const HANG = words('hàng hằng');
export const REPEATED = words(
  'ngày sáng trưa chiều tối đêm hôm tuần tháng năm thứ chủ day morning afternoon evening night week month year weekday weekend monday tuesday wednesday thursday friday saturday sunday',
);
export const ALWAYS = words(
  'daily weekly monthly yearly everyday weekdays weekends weekend someday yesterday mondays tuesdays wednesdays thursdays fridays saturdays sundays',
);
export const PERIOD = words('tuần tháng năm quý');
export const EDGE = words('cuối đầu giữa');
export const ENGLISH_PERIOD = words('week month year weekend night');
/** "3 ngày nữa", "in 3 days". */
export const SPAN = words('ngày tuần tháng năm hôm bữa day days week weeks month months');
export const WITHIN = words('sau trong in within after');
export const SOME = words('vài mấy few couple');
export const NUA = words('nữa');
/** "hôm nào", "ngày trước", "bữa đó". */
export const OTHER_DAY = words('nào khác sau trước qua đó ấy');
/** "mai mốt", "mai kia", "mai sau": some day. */
export const SOME_DAY = words('mốt kia sau này kìa');

/** The lunar calendar and the feasts are not worked out here, so nothing is guessed next to them. */
export const LUNAR_DAY = words('mùng mồng');
export const FEAST = words('rằm tết noel christmas xmas easter halloween valentine', 'tet noel christmas xmas easter halloween valentine');
export const FEAST_PAIRS: readonly (readonly [Words, Words])[] = ['giao thừa', 'giáng sinh', 'trung thu'].map((pair) => {
  const [a, b] = pair.split(' ') as [string, string];
  return [words(a), words(b)];
});
export const LUNAR = words('âm âl giêng chạp');
/** The anniversary of a death follows the lunar calendar. */
export const LUNAR_EVENT = words('giỗ');

/** "gói 3 tháng", "bé 5 tháng": months of something, not a month. */
export const MONTHS_OF = words(
  'gói trong sau được khoảng mỗi cách bé thai nghỉ học đóng trả hành hơn gần thuê đồng',
  'goi trong sau duoc moi cach be thai nghi dong tra hanh hon gan thue',
);
/** Before "sep" it is the boss ("sếp"). */
export const WITH = words('với gặp cho gọi báo hỏi của nhờ mời');

// --- "Mai" -----------------------------------------------------------------------------------------
/** The flower, the snack "ô mai", second names: never tomorrow. */
export const MAI_THINGS = words(
  'hoa cây cành chậu nhánh gốc vườn lá nụ tưới tỉa sương ban ô bạch hoàng thanh ngọc tuyết phương quỳnh xuân trúc kim khuyến thương',
  'hoa cay canh chau nhanh goc vuon la nu tuoi tia suong o bach hoang thanh ngoc tuyet phuong quynh xuan truc kim khuyen thuong ga mem',
);
/** "mai vàng", "mai táng", "Mai ơi", the places and the taxis; without accents also "mài dao", "mãi mãi". */
export const AFTER_MAI = words(
  'vàng trắng tứ nở táng mối rùa mực một mai ơi châu linh',
  'vang trang no tang moi rua muc mai oi chau linh dao keo',
);
/** After these a small "mai" may be a person: "gọi mai", "chị mai". */
export const PEOPLE = words(
  'chị cô em bạn bác dì bé thím mợ bà với của cho tên gọi gặp đón hỏi nhắn rủ nhà nhật nhờ mời đưa',
  'chi co em ban bac di be thim mo ba voi cua ten goi gap hoi nhan ru nha nhat nho',
);
/** "Mai là sinh nhật mẹ". */
export const COPULA = words('là thì is', 'is');
