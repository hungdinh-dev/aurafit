# Nghiên cứu 04 – PWA trên điện thoại, Liquid Glass trên web, theme sáng/tối

> Phục vụ hướng **web-first** (`docs/03-design/web-first-plan.md`). Ưu tiên iPhone (Safari, "Thêm vào màn hình chính"), sau đó Android Chrome.
> Cập nhật: 10/12/2026. Bản Safari lớn mới nhất đã đọc release notes: **Safari 27.0** (iOS 27, phát hành 14/09/2026). Các bản 26.2 → 26.5 và tin WWDC26 cũng đã đọc.
> Ký hiệu: ✅ hỗ trợ · 🟡 một phần / có điều kiện · ❌ không có · ❓ chưa kiểm chứng được.
> Đây là tài liệu nghiên cứu, **không chốt** Expo web hay Vite. Chỗ nào hai hướng khác nhau thì ghi rõ.

---

## 0. Tóm tắt nhanh

1. **iOS 26 đổi luật cài đặt:** mọi trang thêm ra màn hình chính đều mở như web app, kể cả không có manifest. Vẫn **không có lời nhắc cài** (`beforeinstallprompt`): phải tự vẽ màn hướng dẫn.
2. **Thông báo trên iPhone chỉ có khi đã cài** (iOS 16.4+), và phải xin quyền từ một cú chạm. Từ iOS 18.4 có **Declarative Web Push**. **Không** có cách hẹn giờ thông báo cục bộ → đồng hồ nghỉ khi khoá máy phải nhờ server push.
3. **Quét mã vạch:** `BarcodeDetector` **vẫn tắt mặc định** trên Safari iOS tới 27.2 → dùng thư viện WebAssembly (ZXing).
4. **Không có trên iOS:** Background Sync, Share Target, Vibration, Apple Health, widget/Live Activity. Có: Wake Lock (ổn định cho app đã cài từ iOS 18.4), Web Share, Badging, camera.
5. **`prefers-reduced-transparency` không có trên Safari** (tới iOS 27.2). Muốn tôn trọng "Giảm độ trong suốt" phải có **công tắc trong app**. `prefers-contrast` thì có.
6. **Safari 26+ bỏ qua thẻ `theme-color`** để tô thanh trình duyệt; màu lấy từ nền `body` và phần tử `fixed` sát mép.
7. **Màu hiện tại trượt chuẩn tương phản ở theme sáng:** chữ phụ (`secondaryLabel` 60 %) chỉ đạt 3.3–3.4:1, màu nhấn `#0F9D6B` 3.1–3.5:1, màu Fat 2.6–2.9:1. `tertiaryLabel` (30 %) trượt ở cả hai theme nhưng được dùng ở khoảng 16 chỗ trong code. Bộ token đề xuất ở §4 sửa các chỗ này.

---

## 1. Bảng khả năng PWA

**Bối cảnh phiên bản (đã kiểm):**

| Mốc | Thay đổi liên quan PWA | Nguồn |
|---|---|---|
| iOS 16.4 (03/2023) | Web Push, Badging cho web app đã cài; Wake Lock trong Safari | [S1], [S2] |
| iOS 17 / Safari 17 (09/2023) | Chính sách quota lưu trữ mới | [S6] |
| iOS 18.4 / Safari 18.4 (31/03/2025) | Declarative Web Push; sửa Wake Lock cho web app đã cài | [S3], [S4] |
| iOS 26 / Safari 26.0 (15/09/2025) | Mọi trang thêm ra màn hình chính đều mở như web app; không còn điều kiện "installable" | [S5] |
| Safari 26.2 – 26.5 (12/2025 – 05/2026) | Không có thay đổi lớn cho PWA (chỉ sửa lỗi) | [S7], [S8], [S9] |
| iOS 27 / Safari 27.0 (14/09/2026) | Service worker **static routing**; còn lại chủ yếu sửa lỗi | [S10], [S11] |

**Bảng chính.** Cột iOS = Safari iOS bản đã cài ra màn hình chính (standalone), trừ khi ghi khác.

| Khả năng | iOS (web app đã cài) | Android Chrome | Ghi chú cho AuraFit | Nguồn |
|---|---|---|---|---|
| **Cài đặt** | 🟡 Thủ công: menu trang → Chia sẻ → "Thêm vào MH chính", bật "Mở dưới dạng web app" (iOS 26+ bật sẵn). Không cần manifest từ 26.0 | ✅ Menu "Cài đặt ứng dụng"; WebAPK | Phải có màn hướng dẫn riêng cho iOS | [S5], [S12], [S13] |
| **Lời nhắc cài** (`beforeinstallprompt`) | ❌ | ✅ Lưu sự kiện, gọi `prompt()` từ nút của mình (dùng 1 lần) | – | [S13], [S14] |
| **Phát hiện đang chạy bản cài** | ✅ `navigator.standalone` + `(display-mode: standalone)` | ✅ `(display-mode: standalone)` | Dùng để ẩn/hiện màn hướng dẫn cài | [S15] |
| **Web Push** | 🟡 iOS 16.4+, **chỉ khi đã cài**; xin quyền phải từ cú chạm. Safari tab thường không xin được | ✅ Cả tab thường lẫn bản cài | Nhắc uống nước, nhắc bữa → chỉ tới người iPhone đã cài | [S1], [S16] |
| **Declarative Web Push** | ✅ iOS 18.4+ (chỉ bản cài): gửi JSON, không cần chạy JS trong service worker | ❓ Chưa thấy Chrome hỗ trợ | Đáng tin hơn trên iOS; vẫn giữ push thường làm dự phòng. Báo lỗi: `tag` chưa gộp thông báo trên iOS 18.4 | [S3], [S17] |
| **Badge số trên icon** | ✅ iOS 16.4+, chỉ bản cài; đi theo quyền thông báo | 🟡 Không có số, Android tự hiện chấm khi có thông báo chưa đọc | Badge = số việc chưa xong hôm nay | [S2], [S18] |
| **Camera trực tiếp** (`getUserMedia`) | 🟡 Có. Bản cài có lỗi **hỏi lại quyền** khi đổi route/mở lại app (WebKit bug 215884, chưa thấy sửa) | ✅ | Quét mã vạch dùng luồng video | [S12], [S19] |
| **Chụp ảnh qua `<input capture>`** | ✅ Mở camera hệ thống, không cần quyền camera của web | ✅ | **Cách chính để chụp món ăn** | [S20] |
| **Quét mã vạch** (`BarcodeDetector`) | ❌ Tắt mặc định từ 17.0 tới 27.2 (chỉ bật bằng cờ thử nghiệm) | ✅ | iOS: thư viện WASM (ZXing) hoặc polyfill `barcode-detector` | [S21], [S22] |
| **Offline + service worker** | ✅ Từ 11.3; static routing từ 27.0 | ✅ | App shell + cache dữ liệu đọc | [S12], [S10] |
| **Background Sync / Periodic Sync** | ❌ | ✅ Background Sync; Periodic Sync chỉ khi đã cài + điểm tương tác đủ | iOS: đồng bộ lại khi mở app / có mạng | [S12], [S23] |
| **Quota lưu trữ** | 🟡 Từ Safari 17: mỗi origin tối đa ~60 % dung lượng đĩa (trình duyệt); bản cài dùng **cùng quota** với Safari | ✅ Tương tự (~60 % đĩa / origin) | Dư cho dữ liệu chữ; ảnh không lưu cục bộ lâu | [S6], [S24] |
| **Bị xoá dữ liệu** | 🟡 Xoá theo LRU khi đầy quota / máy thiếu chỗ / lâu không dùng. Luật 7 ngày của Safari: bản cài có **bộ đếm ngày dùng riêng**. `persist()` được xét theo heuristic, có tính việc đã cài | 🟡 Best-effort; `persist()` thường được cấp cho app đã cài | Server là nguồn thật; cục bộ chỉ là cache + hàng đợi | [S6], [S25] |
| **Lưu trữ tách khỏi Safari** | 🟡 Bản cài có kho riêng → **phải đăng nhập lại** sau khi cài | ✅ Dùng chung với Chrome | Hướng dẫn cài **trước** khi đăng nhập, hoặc báo trước | [S12] |
| **Web Share** (gửi đi) | ✅ 12.1+, chia sẻ file từ 15 | ✅ | Chia sẻ ảnh tổng kết tuần, story | [S12] |
| **Share Target** (nhận vào) | ❌ | ✅ Bản cài, khai báo `share_target` | iOS không nhận ảnh từ app Ảnh vào AuraFit | [S12], [S26] |
| **Rung** (Vibration API) | ❌ | ✅ | iOS: thay bằng phản hồi hình ảnh. Mẹo `<input type=checkbox switch>` tạo rung (Safari 18) không ổn định, **đừng dựa vào** | [S12], [S27] |
| **Giữ màn hình sáng** (Wake Lock) | ✅ Safari 16.4+; bản cài chạy đúng từ **18.4** | ✅ | Bật trong buổi tập, đồng hồ tập trung | [S4], [S28] |
| **Thông báo hẹn giờ khi app ở nền** | ❌ Không có lịch thông báo cục bộ; JS bị dừng khi ra nền | ❌ Notification Triggers chưa phát hành (chỉ từng thử nghiệm) | Đếm theo mốc thời gian + server push nếu cần báo khi khoá máy | [S29] |
| **Đăng nhập Google / Apple (OAuth chuyển trang)** | 🟡 Link ra ngoài phạm vi app mở trong trình duyệt nhúng; nhiều báo cáo lỗi không quay lại app. **Chưa thấy tài liệu chính thức cho iOS 26/27** | ✅ | Email OTP là cách chính trên iPhone; thử Google trên máy thật | [S12], [S30] |
| **Passkey** (WebAuthn) | 🟡 WebAuthn có từ iOS 14.5 (theo firt.dev), passkey từ iOS 16; trong bản cài có báo cáo lỗi lẻ tẻ. ❓ Chưa có xác nhận chính thức | ✅ | Để sau beta; cần backend hỗ trợ | [S12], [S31] |
| **Apple Health / Health Connect** | ❌ Không có API web | ❌ | Nhập tay; tuỳ chọn Phím tắt (Shortcuts) gửi dữ liệu lên API (xem dưới) | [S32] |
| **Widget, Live Activity, Dynamic Island** | ❌ | ❌ | Thay bằng badge + push + thẻ "Hôm nay" mở đầu app | – |
| **Shortcuts trong manifest** | ❌ (chỉ macOS) | ✅ | Bỏ qua trên iOS | [S12] |
| **Màn khởi động (splash)** | 🟡 Chỉ qua `apple-touch-startup-image` (theo kích thước máy) | ✅ Tự dựng từ manifest (`background_color`, icon) | Tránh nháy trắng (§4.4) | [S12] |

**Phương án thay thế cho chỗ "không có":**

| Thiếu | Thay bằng |
|---|---|
| Apple Health | (1) Nhập tay nhanh: cân, ngủ, bước. (2) Người dùng thích công nghệ: app Phím tắt có tác vụ đọc mẫu Health rồi gửi POST tới một Edge Function có token riêng. Đây là đường vòng, tự người dùng cài, **không** làm mặc định. (3) HealthKit khi có bản iOS native |
| Widget / Live Activity | Badge số việc còn lại; push đúng lúc; thẻ "Hôm nay" là màn đầu tiên khi mở |
| Hẹn giờ thông báo cục bộ | Đồng hồ tính theo **mốc thời gian** (`endsAt`), không đếm bằng `setInterval`. Cần báo khi khoá máy (đồng hồ tập trung 25 phút): app gửi `endsAt` lên server, server gửi push. Nghỉ giữa set (60–180 s): giữ màn hình sáng bằng Wake Lock là đủ |
| Background Sync | Hàng đợi trong IndexedDB; đẩy lại khi `online`, khi `visibilitychange` sang hiện, khi mở app |
| Share Target | Nút "Chọn ảnh" trong app (input file) |
| Quét mã bằng API gốc | ZXing WASM; cho **gõ số mã vạch** làm dự phòng |

---

## 2. Hệ quả cho thiết kế UI

### 2.1 Màn hướng dẫn cài app

| | iOS | Android |
|---|---|---|
| Cách cài | Hướng dẫn 3 bước có hình: nút menu trang (•••) → **Chia sẻ** → **Thêm vào MH chính** → giữ bật **Mở dưới dạng web app** → **Thêm**. Nếu thanh tab đặt Trên/Dưới thì nút Chia sẻ nằm sẵn trên thanh [S13] | Nút "Cài app" gọi `prompt()`; nếu không có sự kiện thì hướng dẫn qua menu Chrome |
| Mở trong app khác | **Zalo, Messenger, Facebook** mở link bằng trình duyệt nhúng, không cài được. Phát hiện và hiện "Mở bằng Safari/Chrome" + nút sao chép link | Như iOS |
| Khi nào hiện | **Sau khoảnh khắc có giá trị đầu tiên** (ghi xong bữa đầu, xem xong mục tiêu kcal), không phải lúc vừa mở. Cho đóng; hiện lại sau vài ngày; luôn có mục "Cài app" trong Cài đặt | Như iOS |
| Lời giải thích | Một câu lợi ích: nhận nhắc nhở, mở nhanh, toàn màn hình | – |
| Lưu ý | Cài xong phải **đăng nhập lại** (kho lưu trữ riêng). Nói trước điều này, hoặc đặt bước cài trước bước đăng nhập | Không cần |

- Ảnh minh hoạ phải tự vẽ, cập nhật theo iOS 26/27. Không chụp lại màn của Apple.
- Đo % người dùng iPhone đã cài (rủi ro W2 trong `web-first-plan.md`).

### 2.2 Xin quyền thông báo đúng lúc (priming)

- **Không bao giờ hỏi khi vừa mở app.** Hỏi khi người dùng vừa làm việc có liên quan, ví dụ đặt mục tiêu nước xong, tạo nhắc bữa [S33].
- **Thẻ mồi trước** hộp thoại hệ thống: lợi ích cụ thể ("Nhắc uống nước 4 lần/ngày, tắt lúc nào cũng được") + nút "Bật nhắc nhở" + "Để sau". Chỉ khi bấm "Bật" mới gọi `Notification.requestPermission()`, **ngay trong hàm xử lý cú chạm** (iOS bắt buộc) [S1], [S16].
- **Trên iPhone chưa cài:** không hiện nút bật. Thay bằng "Cài app để nhận nhắc nhở" → màn hướng dẫn cài.
- **Bốn trạng thái phải vẽ:** chưa hỏi · đã bật · đã từ chối (hướng dẫn mở lại trong Cài đặt của máy) · không hỗ trợ.
- Có công tắc từng loại nhắc trong Cài đặt app.

### 2.3 Offline, đồng bộ, có bản cập nhật

| Trạng thái | UI | Ghi chú |
|---|---|---|
| **Mất mạng** | Dải nhỏ dưới header: "Đang ngoại tuyến · Sẽ đồng bộ khi có mạng". Không chặn màn | Ghi nước, set, việc vẫn chạy (lưu vào hàng đợi) |
| Bản ghi chờ đồng bộ | Icon đồng hồ nhỏ cạnh dòng; hết khi đã lên server | Không dùng màu làm tín hiệu duy nhất |
| Việc cần mạng | Chụp món → AI: nút vẫn bấm được, ảnh được giữ, báo "Sẽ phân tích khi có mạng" | Hoặc chuyển sang nhập chữ/tay |
| **Đồng bộ lại** | Khi mở lại app / có mạng: chỉ báo "Đã đồng bộ 3 mục" nếu có mục chờ. Không hiện spinner toàn màn | Xung đột: bản ghi mới nhất thắng; bản ghi là sự kiện (log) nên ít xung đột |
| Lỗi đồng bộ | Toast "Không lưu được · Thử lại", mục vẫn ở hàng đợi | Không mất dữ liệu người dùng |
| **Có bản cập nhật** | Toast "Có bản mới · Tải lại". **Không tự tải lại** khi đang tập hay đang nhập | Service worker mới ở trạng thái `waiting`; bấm mới `skipWaiting` [S34] |

### 2.4 Lỗi camera

| Lỗi (`getUserMedia`) | Hiện gì | Lối thoát |
|---|---|---|
| `NotAllowedError` (bị từ chối) | "Chưa có quyền camera" + cách bật lại | Chụp bằng camera hệ thống (input file) · chọn ảnh · gõ mã vạch |
| `NotFoundError` | "Máy không có camera" | Chọn ảnh / gõ mã |
| `NotReadableError` | "Camera đang bị app khác dùng" | Thử lại |
| `OverconstrainedError` | Tự hạ yêu cầu độ phân giải rồi thử lại, không báo người dùng | – |
| Quét mã quá 10 s không ra | Gợi ý bật đèn / đưa gần hơn | Nút "Gõ số mã vạch" |

- Chụp món ăn nên dùng `<input type="file" accept="image/*" capture="environment">`: camera hệ thống chất lượng tốt, **không** dính lỗi hỏi lại quyền của bản cài.
- Chỉ quét mã vạch mới cần luồng video trực tiếp.

### 2.5 Safe area, thanh địa chỉ, chiều cao màn

- Thẻ viewport: `width=device-width, initial-scale=1, viewport-fit=cover`. Thiếu `viewport-fit=cover` thì `env(safe-area-inset-*)` luôn bằng 0.
- Tab bar: `padding-bottom: max(8px, env(safe-area-inset-bottom))`. Header: `padding-top: env(safe-area-inset-top)`. Xoay ngang: thêm inset trái/phải.
- **Hai môi trường phải thiết kế:** (1) trong Safari, có thanh địa chỉ nổi kiểu Liquid Glass ở dưới; (2) bản cài, toàn màn hình. Tab bar tự vẽ không được trùng thanh của Safari → kiểm tra cả hai.
- **Chiều cao:** dùng `min-height: 100dvh` cho khung màn; `100svh` cho phần tử không được nhảy khi thanh trình duyệt co giãn. Không dùng `100vh`.
- Safari 26+ tô màu vùng thanh trình duyệt theo **nền `body`** và phần tử `position: fixed` sát mép, **không** theo `theme-color` [S35]. Vì vậy: `html, body { background: var(--bg) }`; sheet/dialog mở lên có thể làm đổi màu vùng này (đã có báo lỗi WebKit).
- iOS 26 có nhiều báo lỗi về phần tử `fixed` và safe area trong bản cài (lệch sau khi đóng bàn phím, dải màu sau thanh trạng thái) [S36]. **Bắt buộc thử trên iPhone thật** mỗi bản iOS mới.

### 2.6 Bàn phím che ô nhập

- Safari iOS **không** co layout viewport khi bàn phím mở, chỉ co visual viewport. `interactive-widget` và VirtualKeyboard API **không có** trên Safari [S37].
- Cách làm: nghe `visualViewport` `resize`/`scroll`, đẩy thanh hành động dưới cùng và sheet lên theo chiều cao bàn phím; gọi `scrollIntoView({block:'center'})` khi ô được focus.
- Cỡ chữ ô nhập **≥ 16 px** để Safari không tự phóng to trang khi focus (hành vi đã biết, chưa tìm thấy tài liệu chính thức).
- Bàn phím phù hợp: `inputmode="decimal"` (kg, ml), `"numeric"` (rep), `enterkeyhint="next"/"done"`, `autocomplete="one-time-code"` cho OTP.
- Thiết kế: nút chính của form nằm **ngay dưới ô cuối**, không chỉ ở đáy màn.

### 2.7 Sheet kéo trên web

- Dựng bằng `<dialog>` (Safari 15.4+) hoặc portal + lớp phủ. Có tay nắm, 2 mức (vừa / gần đầy), kéo xuống để đóng, chạm nền để đóng, phím Esc.
- Tay nắm: `touch-action: none`; nội dung trong sheet: `overscroll-behavior: contain` để không kéo cả trang.
- Giữ focus trong sheet; nền phía sau đặt `inert`.
- Bàn phím mở → sheet bám theo `visualViewport` (§2.6).
- Giảm chuyển động → mở/đóng bằng mờ dần, không trượt.
- Expo web: kiểm tra `src/ui/Sheet.tsx` chạy đúng trên web; Vite: có sẵn thư viện sheet cho React DOM. Không chốt ở đây.

### 2.8 View Transitions

- Same-document (`document.startViewTransition`): Safari **18.0+**. Cross-document: Safari **18.2+** [S38], [S39].
- App một trang (cả Expo web lẫn Vite) dùng same-document: đổi tab, danh sách → chi tiết món, mở ảnh món.
- Luôn kiểm tra `if (document.startViewTransition)`; tắt khi `prefers-reduced-motion: reduce`.
- Giữ ≤ 300 ms như `design-language.md` §6. Không dùng cho mọi cú chạm.

---

## 3. Liquid Glass trên web

### 3.1 Nguyên tắc của Apple (tóm tắt, diễn đạt lại)

Nguồn: HIG Materials (cập nhật 09/09/2025), HIG Color (16/12/2025), "Adopting Liquid Glass" [S40], [S41], [S42].

| Nguyên tắc | Nghĩa với AuraFit |
|---|---|
| Liquid Glass là **lớp điều khiển và điều hướng** nổi trên nội dung | Tab bar, nút chụp món, nút tròn trên header, thanh hành động dưới, sheet |
| **Không dùng kính trong lớp nội dung** | Thẻ, danh sách, biểu đồ dùng nền đặc. Ngoại lệ: điều khiển tạm thời (thanh kéo đang kéo) |
| **Dùng ít** | Tối đa vài phần tử kính trên một màn; không chồng kính lên kính |
| Hai biến thể: **regular** (mờ + chỉnh độ sáng, đọc chữ tốt) và **clear** (rất trong, chỉ trên nền ảnh/video) | Mặc định regular. Clear chỉ trên màn camera/ảnh món |
| Clear trên nền sáng → thêm **lớp tối ~35 %** | Đủ cho icon; **không đủ cho chữ** (tính ra chỉ 2.4:1 trên nền trắng) |
| Kính **không có màu riêng**, lấy màu từ nội dung phía dưới. Tô màu chỉ để nhấn **một** hành động chính; tô nền, không tô chữ | Chỉ nút chụp món được tô màu nhấn |
| Chữ/biểu tượng trên thanh nhỏ (tab bar) mặc định **đơn sắc** | Tab chưa chọn dùng `text` chính, không dùng xám |
| **Hiệu ứng mép cuộn** che bớt nội dung cuộn dưới thanh để giữ độ đọc | Thêm dải mờ dần dưới tab bar / trên header |
| Bo góc **đồng tâm** với máy và khung chứa | Khớp bán kính 26 / 16 / viên thuốc đã có |
| Mỗi màu tự chọn cần bản sáng, tối và bản **tăng tương phản** | Có trong §4 |
| Tôn trọng **Giảm độ trong suốt**, **Tăng tương phản**, **Giảm chuyển động** | Có phương án dự phòng §3.4 |

### 3.2 Dựng bằng CSS

Lớp kính = **nền bán trong (tint)** + **`backdrop-filter`** (mờ + tăng bão hoà) + **viền sáng** + **vệt sáng mép trên** + **bóng mềm**. Khúc xạ thật (méo hình) dùng SVG `feDisplacementMap` trong `backdrop-filter: url()` **chỉ chạy trên Chromium**; Safari nhận cú pháp nhưng không vẽ gì, `@supports` cũng không phát hiện được [S43]. → Bỏ khúc xạ, chỉ làm "kính mờ có viền sáng".

```css
/* Token (giá trị ở §4) */
:root {
  --glass-fill: rgba(250, 250, 252, .72);
  --glass-fill-thin: rgba(250, 250, 252, .60);
  --glass-stroke: rgba(0, 0, 0, .08);
  --glass-highlight: rgba(255, 255, 255, .90);
  --glass-shadow: 0 8px 24px rgba(0, 0, 0, .12);
  --glass-solid: #FFFFFF;
}
:root[data-theme="dark"] {
  --glass-fill: rgba(28, 28, 30, .72);
  --glass-fill-thin: rgba(28, 28, 30, .55);
  --glass-stroke: rgba(255, 255, 255, .22);
  --glass-highlight: rgba(255, 255, 255, .18);
  --glass-shadow: 0 8px 24px rgba(0, 0, 0, .45);
  --glass-solid: #1C1C1E;
}

.glass {
  position: relative;
  background: var(--glass-fill);
  -webkit-backdrop-filter: blur(20px) saturate(180%);
  backdrop-filter: blur(20px) saturate(180%);
  border: .5px solid var(--glass-stroke);
  box-shadow: inset 0 1px 0 var(--glass-highlight), var(--glass-shadow);
  border-radius: 999px;
}
```

Viền sáng chuyển dần (mép trên sáng hơn mép dưới), không cần ảnh:

```css
.glass::before {
  content: "";
  position: absolute;
  inset: 0;
  padding: 1px;
  border-radius: inherit;
  background: linear-gradient(180deg,
    rgba(255, 255, 255, .55), rgba(255, 255, 255, .06) 45%, rgba(255, 255, 255, .16));
  -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
  -webkit-mask-composite: xor;
  mask-composite: exclude;
  pointer-events: none;
}
```

Hiệu ứng mép cuộn dưới tab bar:

```css
.scroll-edge-bottom {
  position: fixed;
  inset: auto 0 0 0;
  height: calc(env(safe-area-inset-bottom) + 96px);
  background: linear-gradient(to top, var(--bg) 35%, transparent);
  pointer-events: none;
}
```

Nút chụp món (kính tô màu nhấn – phần tử duy nhất được tô):

```css
.glass--tinted {
  background: color-mix(in srgb, var(--accent) 88%, transparent);
  color: var(--on-accent);
}
```

Tab đang chọn: **viên thuốc màu nhấn đặc** với chữ `--on-accent`, không viết chữ màu nhấn trực tiếp lên kính. Lý do: độ tương phản không phụ thuộc nội dung phía dưới (§4.3).

### 3.3 Giới hạn hiệu năng trên Safari di động

Số đo hiệu năng riêng cho Safari iOS **chưa tìm được nguồn đáng tin**. Các khuyến nghị dưới đây rút từ báo lỗi trình duyệt và cơ chế của `backdrop-filter`; cần đo trên máy thật.

- Mỗi lớp `backdrop-filter` phải vẽ lại vùng phía sau mỗi khung hình khi nội dung cuộn. Nhiều lớp cùng lúc làm cuộn giật (đã có báo lỗi trên trình duyệt khác) [S44].
- **Giới hạn ≤ 4 lớp kính** trên một màn: tab bar, nút chụp, 1–2 nút header, hoặc 1 sheet.
- **Không** đặt kính lên phần tử nằm trong danh sách cuộn, không lên từng thẻ.
- **Không animate** bán kính blur hay giá trị `backdrop-filter`. Chỉ animate `transform` và `opacity`.
- Blur 16–24 px là đủ; blur rất lớn từng gây lỗi vẽ trên Safari.
- "Backdrop root": phần tử cha có `opacity < 1`, `filter`, `mask`, `will-change` sẽ chặn kính làm mờ nội dung ngoài nó → kính trông như nền đặc [S45].
- Viết cả `-webkit-backdrop-filter` lẫn `backdrop-filter`. Bản không tiền tố được ghi là có từ Safari 18, nhưng một báo lỗi WebKit cho rằng nó từng nằm sau cờ → giữ cả hai cho chắc [S46].
- Tab bar thu nhỏ khi cuộn (như iOS 26) chỉ dùng `transform: scale()`.

### 3.4 Phương án dự phòng

| Điều kiện | Cách phát hiện | Xử lý |
|---|---|---|
| Trình duyệt không có `backdrop-filter` | `@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px)))` | Nền đặc `--glass-solid` |
| **Giảm độ trong suốt** | `@media (prefers-reduced-transparency: reduce)` – **Safari không hỗ trợ** (tới iOS 27.2); Chrome 118+ có [S47] | Thêm công tắc **"Giảm trong suốt"** trong Cài đặt app → `html[data-transparency="reduced"]`. Mặc định theo media query nếu trình duyệt có |
| **Tăng tương phản** | `@media (prefers-contrast: more)` – Safari có (14.1+) | Nền đặc + viền 1 px `--separator-strong`; chữ phụ dùng bản HC (§4.2) |
| **Giảm chuyển động** | `@media (prefers-reduced-motion: reduce)` | Tắt thu nhỏ tab bar, view transition, lò xo; dùng mờ dần |
| Máy yếu / pin yếu | Không có API đáng tin | Công tắc "Giảm trong suốt" dùng chung |

```css
@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
  .glass { background: var(--glass-solid); }
}
@media (prefers-reduced-transparency: reduce) {
  .glass { background: var(--glass-solid); -webkit-backdrop-filter: none; backdrop-filter: none; }
}
:root[data-transparency="reduced"] .glass {
  background: var(--glass-solid); -webkit-backdrop-filter: none; backdrop-filter: none;
}
@media (prefers-contrast: more) {
  .glass {
    background: var(--glass-solid);
    -webkit-backdrop-filter: none; backdrop-filter: none;
    border: 1px solid var(--separator-strong);
  }
  .glass::before { display: none; }
}
```

- Expo web: React Native Web nhận style qua `StyleSheet`; `backdropFilter` có thể cần đặt qua `style` web riêng hoặc class CSS. `GlassButton.tsx` đã có nhánh nền đặc → thêm nhánh web dùng các class trên. Cần thử, chưa kiểm.

---

## 4. Hệ màu sáng/tối

### 4.1 Hiện trạng: đo tương phản bộ màu đang dùng

Tính theo công thức WCAG 2.x; màu có alpha được trộn lên nền trước khi tính. Ba nền: **bg · surface · nested** (tối: `#000000 · #1C1C1E · #2C2C2E`; sáng: `#F2F2F7 · #FFFFFF · #E5E5EA`). Script tính nằm ngoài repo; có thể tính lại bằng bất kỳ công cụ đo tương phản nào.

| Màu hiện tại (`theme.ts`) | Tối | Sáng | Kết luận |
|---|---|---|---|
| `secondaryLabel` (60 %) | 6.36 · 5.95 · 5.27 ✅ | **3.30 · 3.44 · 3.14** ❌ | Sáng trượt 4.5:1 – được dùng ở khoảng **150 chỗ** |
| `tertiaryLabel` (30 %) | **2.25 · 2.48 · 2.41** ❌ | **1.71 · 1.73 · 1.68** ❌ | Chỉ hợp cho placeholder/disabled, nhưng `tertiary` được dùng làm màu chữ ở khoảng **16 chỗ** |
| `tint` | `#4BE3A7`: 12.84 · 10.41 · 8.52 ✅ | `#0F9D6B`: **3.11 · 3.47 · 2.76** ❌ | Sáng: chữ màu nhấn trượt; chữ trắng trên nút `#0F9D6B` chỉ 3.47 |
| `destructive` | `#FF453A`: 6.16 · 4.99 · **4.09** | `#FF3B30`: **3.18 · 3.55 · 2.83** ❌ | – |
| `warning` / `success` | ✅ | `#FF9500` 1.97–2.2 · `#34C759` 1.99–2.22 ❌ | Sáng trượt cả ngưỡng 3:1 cho icon |
| Fat (sáng) `#D9822B` | – | **2.62 · 2.93** ❌ | Trượt cả 3:1 cho biểu đồ |
| Carb = Nước `#5AB0FF` | Trùng màu | Trùng màu | Một biểu đồ có cả hai sẽ lẫn |

### 4.2 Bộ token đề xuất

Quy ước: **chữ** cần ≥ 4.5:1 (chữ ≤ 17 pt theo HIG; WCAG 1.4.3). **Biểu đồ, icon, viền điều khiển** cần ≥ 3:1 (WCAG 1.4.11). Cột tương phản ghi theo thứ tự **bg · surface · nested**.

**Nền và chữ**

| Token | Dùng cho | Tối | Sáng | Tương phản tối | Tương phản sáng |
|---|---|---|---|---|---|
| `bg` | Nền màn | `#000000` | `#F2F2F7` | – | – |
| `surface` | Thẻ, nhóm, sheet | `#1C1C1E` | `#FFFFFF` | – | – |
| `surface-nested` | Ô nhập, track, phần tử trong thẻ | `#2C2C2E` | `#E5E5EA` | – | – |
| `text` | Chữ chính | `#FFFFFF` | `#000000` | 21 · 17.01 · 13.94 | 18.82 · 21 · 16.73 |
| `text-secondary` | Dòng phụ, đơn vị | `#98989F` | **`#636366`** (đổi) | 7.33 · 5.94 · 4.86 | 5.37 · 5.99 · 4.77 |
| `text-tertiary` | Chú thích, thời gian, placeholder | **`#8E8E93`** (đổi) | **`#6E6E73`** (đổi) | 6.44 · 5.22 · *4.27* | 4.54 · 5.07 · *4.04* |
| `text-disabled` | Chỉ nút/ô bị vô hiệu | `rgba(235,235,245,.30)` | `rgba(60,60,67,.30)` | không yêu cầu | không yêu cầu |
| `separator` | Đường kẻ trang trí | `#38383A` | `#C6C6C8` | – | – |
| `separator-strong` | Viền ô nhập, viền kính khi tăng tương phản | `#8E8E93` | `#8E8E93` | 5.22 (surface) | 3.26 (surface) |

*Chữ nghiêng* = trượt 4.5:1 → `text-tertiary` **không đặt trên `surface-nested`**.

**Màu nhấn và trạng thái**

| Token | Tối | Sáng | Tương phản tối | Tương phản sáng |
|---|---|---|---|---|
| `accent` (chữ, nút, vòng tiến độ, focus) | `#4BE3A7` | **`#0A7D55`** (đổi từ `#0F9D6B`) | 12.84 · 10.41 · 8.52 | 4.62 · 5.15 · *4.10* |
| `on-accent` (chữ trên nền accent) | `#00140C` | `#FFFFFF` | 11.62 | 5.15 |
| `accent-soft` (nền chip chọn) | `rgba(75,227,167,.16)` | `rgba(10,125,85,.12)` | `text` trên nó: 11.89 | `text` trên nó: 17.81 |
| `success` | `#30D158` | **`#1B6E30`** | 10.39 · 8.42 · 6.89 | 5.67 · 6.33 · 5.04 |
| `warning` | `#FF9F0A` | **`#9C4A00`** | 10.22 · 8.28 · 6.78 | 5.55 · 6.19 · 4.93 |
| `danger` (chữ, icon) | **`#FF6961`** | **`#C81E1E`** | 7.45 · 6.03 · 4.94 | 5.14 · 5.74 · 4.57 |
| `danger-fill` (nền nút xoá, hồi phục mức nặng) | `#FF453A` | `#D70015` | 6.16 · 4.99 · 4.09 | 4.83 · 5.38 · 4.29 |

- Trên `accent-soft` dùng chữ `text`, không dùng chữ `accent` (sáng chỉ đạt 4.37).
- `#0A7D55` là xanh bạc hà **đậm hơn** bản cũ. Muốn giữ `#0F9D6B` thì chỉ dùng nó cho vòng tiến độ lớn trên `surface` (3.47 ≥ 3:1), không dùng cho chữ và nút. Chủ dự án chốt.

**Màu dữ liệu** (vạch, thanh, chấm chú thích; nhãn chữ vẫn dùng `text`)

| Token | Tối | Sáng | Trên surface tối | Trên surface sáng |
|---|---|---|---|---|
| `data-protein` | `#8F84FF` | `#5E52E0` | 5.60 | 5.59 |
| `data-carb` | `#5AB0FF` | **`#1A6DBF`** | 7.36 | 5.27 |
| `data-fat` | `#FFB36B` | **`#A8590F`** | 9.65 | 5.12 |
| `data-sugar` | `#F58FB4` | **`#B83A72`** | 7.67 | 5.40 |
| `data-water` | **`#40C8E0`** (tách khỏi Carb) | **`#08758C`** | 8.55 | 5.34 |
| `data-sleep` | `#A79FFF` | `#6F63E0` | 7.33 | 4.63 |

- Sáng: mọi màu dữ liệu mới đều ≥ 4.5 trên `surface`, nên dùng được làm chữ số khi cần.
- Protein và Ngủ cùng tông tím: chấp nhận vì không bao giờ chung một biểu đồ.

**Mức hồi phục cơ** (tô khối cơ; luôn kèm số %, nên không cần 3:1 giữa các mức)

| Token | % hồi phục | Tối (giữ như `muscle-recovery.md`) | Sáng (đề xuất) | Trên surface tối / sáng |
|---|---|---|---|---|
| `recovery-severe` | < 40 % | `#FF453A` | `#D70015` | 4.99 / 5.38 |
| `recovery-moderate` | 40–64 % | `#C9504A` | `#E0605A` | 3.83 / 3.51 |
| `recovery-mild` | 65–79 % | `#8E4B48` | `#EFA29C` | 2.63 / 2.04 |
| `recovery-ready` | ≥ 80 % | `#48484A` | `#C7C7CC` | 1.86 / 1.68 |

- Tối: mỏi càng nặng càng **sáng/đỏ**; sáng: mỏi càng nặng càng **đậm**. Hai mức liền kề chỉ chênh 1.2–1.7:1 → bắt buộc giữ số % và chip chữ như đặc tả.

**Kính**

| Token | Tối | Sáng | Kiểm tra trường hợp xấu nhất |
|---|---|---|---|
| `glass-fill` (thanh có chữ) | `rgba(28,28,30,.72)` | `rgba(250,250,252,.72)` | Chữ `text` khi phía dưới là ảnh trắng tinh / đen tuyền: **6.72 / 10.14** ✅ |
| `glass-fill-thin` (nút tròn chỉ có icon) | `rgba(28,28,30,.55)` | `rgba(250,250,252,.60)` | Icon: **3.83 / 7.11** ✅ (≥ 3:1) |
| `glass-stroke` | `rgba(255,255,255,.22)` | `rgba(0,0,0,.08)` | – |
| `glass-highlight` (vệt sáng mép trên) | `rgba(255,255,255,.18)` | `rgba(255,255,255,.90)` | – |
| `glass-shadow` | `0 8px 24px rgba(0,0,0,.45)` | `0 8px 24px rgba(0,0,0,.12)` | – |
| `glass-solid` (dự phòng) | `#1C1C1E` | `#FFFFFF` | như `surface` |
| `scrim` (lớp phủ sau sheet) | `rgba(0,0,0,.50)` | `rgba(0,0,0,.30)` | – |

- Với kính tối alpha 0.55, chữ trắng trên ảnh trắng chỉ còn **3.83:1** → không đặt chữ lên kính mỏng. (`glassFallback` hiện tại `rgba(58,58,64,.45)` còn trong hơn.)
- Chữ xám (`text-secondary`) trên kính **không bao giờ** đạt 4.5:1 ở trường hợp xấu nhất (1.3–3.0:1) → trên kính chỉ dùng `text` hoặc viên thuốc `accent`.

**Bản tăng tương phản** (khi `prefers-contrast: more`)

| Token | Tối | Sáng | Tương phản |
|---|---|---|---|
| `text-secondary` | `#C7C7CC` | `#3C3C43` | 10.1 (surface tối) / 9.8 (bg sáng) |
| `text-tertiary` | `#98989F` | `#636366` | ≥ 4.77 trên mọi nền |
| Kính | `glass-solid` + viền `separator-strong` | như tối | – |

### 4.3 Đổi theme

- **Ba lựa chọn** trong Cài đặt: Hệ thống (mặc định) · Sáng · Tối. Lưu cục bộ (và vào hồ sơ nếu muốn đồng bộ giữa máy).
- **Web:** đặt `data-theme="light|dark"` và `color-scheme` lên `<html>`; nghe `matchMedia('(prefers-color-scheme: dark)')` khi đang ở chế độ Hệ thống.
- **Code hiện tại:** `useTheme()` chỉ đọc `useColorScheme()` → cần thêm lớp ưu tiên người dùng chọn. NativeWind đã đặt `darkMode: 'class'` → bật/tắt class `dark` trên `<html>`. Cách ghi đè theme của React Native trên web (`Appearance`) cần kiểm tra theo docs Expo đang dùng.
- **`theme-color`:**
  - Android Chrome vẫn dùng. Khai hai thẻ có `media`: `(prefers-color-scheme: light)` → `#F2F2F7`, `dark` → `#000000`. Khi người dùng chọn tay, sửa nội dung thẻ bằng JS.
  - Safari 26+ trên iPhone **bỏ qua** thẻ này cho thanh trình duyệt; màu lấy từ nền `body` và phần tử `fixed` sát mép [S35]. Vẫn khai thẻ (vô hại, dùng cho Android).
  - Bản cài trên iOS: thanh trạng thái theo `apple-mobile-web-app-status-bar-style` (`black-translucent` để nội dung tràn dưới thanh) [S12].
  - Manifest: `theme_color`, `background_color` = màu `bg` tối (màn splash Android).

### 4.4 Tránh nháy trắng khi tải

1. Trong `<head>`, **trước** mọi CSS và JS bundle: `<meta name="color-scheme" content="light dark">` + CSS nhỏ nội tuyến:
   ```css
   :root { color-scheme: light dark; }
   html, body { background: #F2F2F7; }
   @media (prefers-color-scheme: dark) { html, body { background: #000; } }
   html[data-theme="dark"], html[data-theme="dark"] body { background: #000; }
   html[data-theme="light"], html[data-theme="light"] body { background: #F2F2F7; }
   ```
2. Ngay sau đó, một script nội tuyến chặn render đọc lựa chọn đã lưu, đặt `data-theme` và sửa thẻ `theme-color`:
   ```html
   <script>
     try {
       var t = localStorage.getItem('theme') || 'system';
       if (t === 'system') t = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
       document.documentElement.dataset.theme = t;
     } catch (e) {}
   </script>
   ```
3. Bundle JS lớn (Expo web ~300 KB gzip): để sẵn trong HTML một khung tĩnh cùng màu nền (logo hào quang) cho tới khi app chạy.
4. iOS bản cài: màn khởi động chỉ đổi được bằng `apple-touch-startup-image`. ❓ Chưa kiểm được ảnh splash có theo sáng/tối hay không → mặc định ảnh nền tối (đúng nhận diện).
5. Nơi đặt `<head>`: Expo web `output: "single"` dùng `public/index.html`; `output: "static"` dùng `app/+html.tsx` [S48]. Vite: `index.html`. Kiểm tra theo docs SDK 58 trước khi làm.

---

## 5. UX di động trên web

### 5.1 Vùng chạm

- Tối thiểu **44 × 44 px** cho mọi điều khiển (HIG [S49]); WCAG 2.2 đặt mức tối thiểu 24 × 24 (AA), 44 × 44 (AAA).
- Icon nhỏ (−/+ của stepper, nút đóng) giữ hình nhỏ nhưng mở rộng vùng chạm bằng padding hoặc `::after`.
- Khoảng cách giữa hai vùng chạm ≥ 8 px.
- `touch-action: manipulation` trên nút để bỏ trễ chạm-đúp-phóng-to; `-webkit-tap-highlight-color: transparent` rồi tự vẽ trạng thái nhấn.

### 5.2 Cử chỉ

- Mọi cử chỉ (vuốt xoá, vuốt đổi ngày) phải có **nút tương đương** nhìn thấy được.
- Tránh **mép trái ~20 px** (cử chỉ quay lại của hệ thống) và **mép dưới** (thanh Home).
- Kéo-để-làm-mới: bản cài trên iOS không có sẵn (❓ chưa kiểm trên iOS 26/27) → tự làm ở màn danh sách, hoặc tự tải lại khi app quay lại foreground.
- `overscroll-behavior` trên vùng cuộn con để không kéo cả trang.

### 5.3 Cỡ chữ động (tương đương Dynamic Type)

- Safari iOS cho trang theo cỡ chữ hệ thống qua `font: -apple-system-body` [S50]. `rem` **không** tự theo cài đặt cỡ chữ nếu thiếu dòng này (WebKit bug 260880) [S51].
- Cách làm đề xuất:
  ```css
  html { font-size: 106.25%; } /* 17px – Body iOS */
  @supports (font: -apple-system-body) {
    @media (pointer: coarse) { html { font: -apple-system-body; } }
  }
  body { font-family: system-ui, -apple-system, sans-serif; }
  .t-large-title { font-size: 2rem; }      /* 34 */
  .t-title2      { font-size: 1.294rem; }  /* 22 */
  .t-headline    { font-size: 1rem; font-weight: 600; }
  .t-body        { font-size: 1rem; }
  .t-subhead     { font-size: .882rem; }   /* 15 */
  .t-footnote    { font-size: .765rem; }   /* 13 */
  .t-caption     { font-size: .706rem; }   /* 12 */
  .t-metric      { font-family: ui-rounded, system-ui; font-variant-numeric: tabular-nums;
                   font-size: clamp(1.65rem, 1.2rem + 3vw, 3.25rem); }
  ```
- Số lớn (kcal, điểm) dùng `clamp()` để có trần, tránh tràn khi phóng to chữ. Chữ thường không đặt trần.
- Kiểm tra: phóng to 200 % (WCAG 1.4.4) và cỡ chữ lớn nhất của iOS; dòng được xuống hàng, không cắt chữ tiếng Việt có dấu.
- Expo web: kiểu chữ đang ở `typography` dạng px cố định → cần quyết định có hỗ trợ cỡ chữ động trên web hay không. Ghi vào việc cần làm.

### 5.4 Giảm chuyển động

- `@media (prefers-reduced-motion: reduce)`: tắt view transition, lò xo, tab bar thu nhỏ, hiệu ứng hào quang chuyển động, pháo giấy ở màn tuyên dương; thay bằng mờ dần ≤ 150 ms.
- Không truyền thông tin chỉ bằng chuyển động (ví dụ streak tăng → vẫn có số).
- Reanimated trên web có đọc cài đặt này không: ❓ cần kiểm.

### 5.5 Skeleton thay spinner

- Màn có bố cục biết trước (Hôm nay, Nhật ký, Thư viện bài): **skeleton** đúng hình thẻ/dòng, không nhảy bố cục khi dữ liệu về.
- Chờ < 300 ms: không hiện gì. Tránh nháy skeleton.
- **Phân tích ảnh bằng AI** (vài giây): không phải skeleton. Hiện ảnh món + các bước có chữ ("Đang nhận diện món…", "Đang ước tính khẩu phần…") + nút Huỷ / Nhập tay.
- Spinner chỉ trong nút (đang lưu) hoặc kéo-để-làm-mới.
- Skeleton tôn trọng giảm chuyển động: bỏ hiệu ứng ánh sáng chạy.

### 5.6 Phản hồi tức thì (optimistic UI)

| Hành động | Lạc quan? | Khi lỗi |
|---|---|---|
| +250 ml nước, đánh dấu việc xong, tick set | ✅ Cập nhật ngay | Hoàn tác + toast "Không lưu được · Thử lại" |
| Lưu bữa đã xác nhận | ✅ Hiện trong nhật ký ngay, icon chờ đồng bộ | Giữ trong hàng đợi |
| Kết quả AI, điểm ngày, Aura, level | ❌ Chờ server (logic tính ở server/cron) | – |
| Xoá | ✅ Ẩn ngay + "Hoàn tác" 5 s | – |

- TanStack Query (đã có trong stack) hỗ trợ cập nhật lạc quan qua `onMutate`/`onError`/`onSettled`, và giữ mutation khi offline để chạy lại [S52].
- Trên iPhone không có rung → **phản hồi hình ảnh** thay haptics: nút co 0.97 khi nhấn, dấu tick nảy nhẹ, số đếm lên.

---

## 6. Khuyến nghị

### 6.1 Cho thiết kế

1. Vẽ **màn hướng dẫn cài** iOS (3 bước, hình tự vẽ theo iOS 26/27) và Android; biến thể "đang mở trong Zalo/Messenger → mở bằng Safari".
2. Vẽ **thẻ mồi xin quyền thông báo** + 4 trạng thái (chưa hỏi, bật, từ chối, chưa cài app trên iPhone).
3. Vẽ trạng thái **offline, chờ đồng bộ, lỗi đồng bộ, có bản mới** (dải, icon, toast).
4. Vẽ **lỗi camera** và lối thoát: chọn ảnh, gõ mã vạch, nhập chữ.
5. Áp **bộ token §4.2** vào mockup; xem lại toàn bộ chữ phụ ở theme sáng; đổi màu nhấn sáng sang `#0A7D55` (hoặc chốt giữ `#0F9D6B` với giới hạn đã nêu).
6. Tách màu **Nước** khỏi **Carb**.
7. Vẽ bản **sáng** cho bản đồ phục hồi cơ (thang đỏ đảo chiều).
8. Tab bar: tab chọn = viên thuốc màu nhấn đặc; tab chưa chọn = icon + chữ `text` đơn sắc; thêm dải mờ mép cuộn.
9. Giới hạn **≤ 4 phần tử kính / màn**; không đặt chữ xám lên kính.
10. Kiểm mockup ở: cỡ chữ lớn, tăng tương phản, giảm trong suốt (nền đặc), giảm chuyển động.

### 6.2 Cho code

| Ưu tiên | Việc | Giai đoạn (`web-first-plan.md`) |
|---|---|---|
| Cao | Thay giá trị `theme.ts` theo §4.2 (đổi `secondaryLabel` sáng, `tertiaryLabel` → `text-tertiary` mới, thêm `text-disabled`, `accent` sáng, `success/warning/danger`, `data-water`, `recovery-*`, `glass-*`). Lợi cả cho iOS native | W1 |
| Cao | `viewport-fit=cover`, safe area cho tab bar/header, `100dvh`, nền `html/body` = `bg`, script theme trong `<head>` | W1–W2 |
| Cao | `ThemeProvider` có lựa chọn Hệ thống/Sáng/Tối; class `dark` cho NativeWind; công tắc **Giảm trong suốt** | W2 |
| Cao | Đồng hồ nghỉ/tập trung theo `endsAt` + **Wake Lock** (xin lại khi `visibilitychange`) | W3 |
| Cao | Lưu buổi tập cục bộ (A7) + hàng đợi mutation offline (TanStack Query persist) | W3 |
| Cao | Chụp món bằng `<input capture>`; quét mã vạch bằng ZXing WASM + ô gõ mã | W3 |
| Vừa | Màn cài app: phát hiện iOS/Android/standalone/trình duyệt nhúng; `beforeinstallprompt` cho Android | W2 |
| Vừa | Lớp `.glass` CSS + dự phòng (§3.4) cho `GlassButton`, tab bar web | W1–W2 |
| Vừa | `visualViewport` cho sheet và thanh hành động khi bàn phím mở; ô nhập ≥ 16 px; `inputmode` | W3 |
| Vừa | Service worker: app shell, toast "có bản mới", không tự reload giữa buổi tập | W4 |
| Vừa | Web Push: xin quyền sau thẻ mồi; payload theo **Declarative Web Push** cho iOS 18.4+; mọi push phải hiện thông báo; badge số việc còn lại | W4 |
| Thấp | View Transitions cho đổi tab / chi tiết (kiểm tra hỗ trợ, tắt khi giảm chuyển động) | Sau beta |
| Thấp | Cỡ chữ động trên web (`-apple-system-body` + rem) | Sau beta |
| Thấp | Passkey; Phím tắt Apple Health cho người dùng nâng cao | Sau beta |

**Phiên bản hỗ trợ đề xuất:** chính thức **iOS 18.4+** (Wake Lock bản cài, Declarative Web Push); tối ưu và kiểm thử chính trên **iOS 26–27**. Android: Chrome bản hiện hành.

**Kiểm thử bắt buộc trên iPhone thật** (không có giả lập thay được): cài ra màn hình chính, đăng nhập lại sau cài, Google OAuth trong bản cài, push + badge, camera hỏi lại quyền, Wake Lock, bàn phím + phần tử `fixed`, safe area, splash.

### 6.3 Điều chưa kiểm chứng được

| Điều | Vì sao chưa chắc | Cách xác minh |
|---|---|---|
| Google/Apple OAuth trong bản cài iOS 26/27 | Chỉ có báo cáo cộng đồng, nhiều năm, không có tài liệu Apple mới | Thử trên iPhone thật ở W2 |
| Passkey trong bản cài | Chỉ có báo lỗi lẻ trên diễn đàn | Thử khi backend hỗ trợ |
| Camera có còn hỏi lại quyền trong bản cài (bug 215884) | Bug chưa đóng, không rõ trạng thái iOS 27 | Thử khi làm quét mã |
| Hiệu năng `backdrop-filter` trên iPhone cũ | Không có số đo chính thức | Đo FPS khi cuộn trên máy cũ nhất hỗ trợ |
| `backdrop-filter` không tiền tố trên Safari | Nguồn mâu thuẫn | Viết cả hai dạng |
| Splash iOS theo sáng/tối; kéo-để-làm-mới trong bản cài | Không tìm thấy nguồn | Thử máy thật |
| Ô nhập < 16 px làm Safari phóng to | Hành vi phổ biến, không có tài liệu chính thức | Thử máy thật |
| Mẹo rung bằng `switch` | Một nguồn bên thứ ba nói bị tắt từ iOS 26.5 | Không dùng |
| Safari 27.x sau 27.0 | Chỉ đọc được một phần release notes 27.2/27.3 | Đọc lại khi bắt đầu W2 |

---

## 7. Nguồn

Ngày trong ngoặc là ngày đăng/cập nhật của nguồn (nếu có).

**WebKit / Apple – PWA**
- [S1] WebKit – Web Push for Web Apps on iOS and iPadOS (02/2023): https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/
- [S2] WebKit – Badging for Home Screen Web Apps (2023): https://webkit.org/blog/14112/badging-for-home-screen-web-apps/
- [S3] WebKit – Meet Declarative Web Push (2025): https://webkit.org/?p=16535
- [S4] WebKit Features in Safari 18.4 (31/03/2025) và Safari 18.4 release notes: https://webkit.org/?p=16574 · https://developer.apple.com/documentation/safari-release-notes/safari-18_4-release-notes
- [S5] WebKit Features in Safari 26.0 (15/09/2025): https://webkit.org/blog/17333/webkit-features-in-safari-26-0/
- [S6] WebKit – Updates to Storage Policy (10/08/2023): https://webkit.org/blog/14403/updates-to-storage-policy/
- [S7] WebKit Features for Safari 26.2 (12/12/2025): https://webkit.org/?p=17640
- [S8] WebKit Features for Safari 26.4 (24/03/2026): https://webkit.org/?p=17862
- [S9] WebKit Features for Safari 26.5 (11/05/2026): https://webkit.org/?p=17938
- [S10] Safari 27 release notes (14/09/2026): https://developer.apple.com/documentation/safari-release-notes/safari-27-release-notes
- [S11] WebKit – News from WWDC26: WebKit in Safari 27 beta (08/06/2026): https://webkit.org/blog/17967/news-from-wwdc26-webkit-in-safari-27-beta/
- [S13] Apple – Turn a website into an app in Safari on iPhone (hướng dẫn iOS 26/27): https://support.apple.com/guide/iphone/open-as-web-app-iphea86e5236/ios
- [S16] Apple – Sending web push notifications in web apps and browsers: https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers
- [S17] WebKit bug 319860 – `tag` không gộp thông báo trên iOS 18.4: https://bugs.webkit.org/show_bug.cgi?id=319860
- [S19] WebKit bug 215884 – getUserMedia hỏi lại quyền trong bản standalone: https://bugs.webkit.org/show_bug.cgi?id=215884
- [S25] WebKit – Full Third-Party Cookie Blocking and More (24/03/2020, luật 7 ngày; web app màn hình chính có bộ đếm riêng): https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/
- [S27] Safari 18 release notes (rung cho `switch`): https://developer.apple.com/documentation/safari-release-notes/safari-18-release-notes · WebKit – An HTML Switch Control: https://webkit.org/blog/15054/an-html-switch-control/
- [S36] Apple Developer Forums – lỗi `fixed`/bàn phím trên iOS 26: https://developer.apple.com/forums/thread/800125 · WebKit bug 297779: https://bugs.webkit.org/show_bug.cgi?id=297779
- [S38] Safari 18 release notes (View Transitions, `backdrop-filter`): https://developer.apple.com/documentation/safari-release-notes/safari-18-release-notes
- [S50] WebKit – Using the System Font in Web Content: https://webkit.org/?p=3709
- [S51] WebKit bug 260880 – rem không theo cỡ chữ hệ thống: https://bugs.webkit.org/show_bug.cgi?id=260880

**Apple – Liquid Glass, màu, trợ năng**
- [S40] HIG – Materials (cập nhật 09/09/2025): https://developer.apple.com/design/human-interface-guidelines/materials
- [S41] HIG – Color (cập nhật 16/12/2025): https://developer.apple.com/design/human-interface-guidelines/color
- [S42] Apple – Adopting Liquid Glass: https://developer.apple.com/documentation/technologyoverviews/adopting-liquid-glass
- [S49] HIG – Accessibility: https://developer.apple.com/design/human-interface-guidelines/accessibility · HIG – Dark Mode: https://developer.apple.com/design/human-interface-guidelines/dark-mode

**Tổng hợp khả năng, MDN, web.dev, Chrome**
- [S12] Maximiliano Firtman – iOS PWA Compatibility (cập nhật 13/10/2026): https://firt.dev/notes/pwa-ios/
- [S14] web.dev – Learn PWA: Installation: https://web.dev/learn/pwa/installation
- [S15] web.dev – Learn PWA: Enhancements (display-mode, `navigator.standalone`): https://web.dev/learn/pwa/enhancements
- [S18] Chrome – Badging API: https://developer.chrome.com/docs/capabilities/web-apis/badging-api
- [S20] MDN – thuộc tính `capture`: https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Attributes/capture
- [S21] caniuse – BarcodeDetector: https://caniuse.com/mdn-api_barcodedetector
- [S22] WebKit bug 281848 – BarcodeDetector trên iOS 18: https://bugs.webkit.org/show_bug.cgi?id=281848
- [S23] Chrome – Periodic Background Sync: https://developer.chrome.com/docs/capabilities/periodic-background-sync
- [S24] MDN – Storage quotas and eviction criteria: https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria
- [S26] Chrome – Web Share Target API: https://developer.chrome.com/docs/capabilities/web-apis/web-share-target
- [S28] web.dev – Screen Wake Lock supported in all browsers: https://web.dev/blog/screen-wake-lock-supported-in-all-browsers · caniuse: https://caniuse.com/wake-lock
- [S29] Chrome – Notification Triggers (trạng thái: chưa phát hành): https://developer.chrome.com/docs/web-platform/notification-triggers
- [S30] Apple Developer Forums – OAuth trong web app màn hình chính: https://developer.apple.com/forums/thread/100407 · https://developer.apple.com/forums/thread/649699
- [S31] Apple Developer Forums – passkey khi mở từ màn hình chính: https://developer.apple.com/forums/thread/815784
- [S32] Apple – Shortcuts: Get Contents of URL / tác vụ Health: https://support.apple.com/guide/shortcuts/apd58d46713f/ios
- [S33] web.dev – Permission UX: https://web.dev/articles/push-notifications-permissions-ux · Web permissions best practices: https://web.dev/articles/permissions-best-practices
- [S34] Chrome – Workbox: Handling service worker updates: https://developer.chrome.com/docs/workbox/handling-service-worker-updates
- [S35] Ben Frain – iOS 26 Safari theme-color và phần tử fixed: https://benfrain.com/ios26-safari-theme-color-tab-tinting-with-fixed-position-elements/ · caniuse meta theme-color: https://caniuse.com/meta-theme-color · WebKit bug 301756: https://bugs.webkit.org/show_bug.cgi?id=301756
- [S37] caniuse – `interactive-widget`: https://caniuse.com/mdn-html_elements_meta_name_viewport_interactive-widget · WebKit bug 230225 (VirtualKeyboard): https://bugs.webkit.org/show_bug.cgi?id=230225
- [S39] caniuse – Cross-document View Transitions: https://caniuse.com/cross-document-view-transitions
- [S43] WebKit bug 245510 – `backdrop-filter: url()` không vẽ trên Safari: https://bugs.webkit.org/show_bug.cgi?id=245510
- [S44] Mozilla bug 1732817 – cuộn giật do `backdrop-filter`: https://bugzilla.mozilla.org/show_bug.cgi?id=1732817 · web.dev – backdrop-filter: https://web.dev/articles/backdrop-filter
- [S45] MDN – `backdrop-filter` (Backdrop root; cập nhật 10/11/2026): https://developer.mozilla.org/en-US/docs/Web/CSS/backdrop-filter
- [S46] WebKit bug 224899 – Unprefix `-webkit-backdrop-filter`: https://bugs.webkit.org/show_bug.cgi?id=224899 · caniuse: https://caniuse.com/css-backdrop-filter
- [S47] caniuse – `prefers-reduced-transparency`: https://caniuse.com/mdn-css_at-rules_media_prefers-reduced-transparency · Chrome blog: https://developer.chrome.com/blog/css-prefers-reduced-transparency
- [S48] Expo – Static rendering / migrate from Webpack (`public/index.html`, `+html.tsx`): https://docs.expo.dev/router/web/static-rendering/ · https://docs.expo.dev/router/migrate/from-expo-webpack/
- [S52] TanStack Query – Optimistic Updates: https://tanstack.com/query/latest/docs/framework/react/guides/optimistic-updates

**Chuẩn tương phản**
- WCAG 2.2 – 1.4.3 Contrast (Minimum), 1.4.11 Non-text Contrast, 2.5.8 Target Size: https://www.w3.org/TR/WCAG22/
