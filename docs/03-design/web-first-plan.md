# Kế hoạch Web-first

> Đánh giá việc đưa AuraFit lên **web trước** iOS, kèm tech stack và lộ trình.
> Cập nhật: 09/12/2026, theo nhánh `dev` (commit `b901241` – M0 finish) · Trạng thái: **đã chốt hướng A – Expo web, host trên Cloudflare Pages** (10/12/2026). Các tài liệu ở §10 cập nhật dần.
>
> Bản nháp đầu của file này viết khi tưởng dự án chưa có code nên đề xuất một app Vite riêng. Nhánh `dev` đã có app Expo khá đầy đủ, nên **bỏ đề xuất đó**.

---

## 1. Kết luận

**Nên đưa lên web trước, nhưng không viết app web riêng.**

Bật **Expo web** (React Native Web) cho chính `apps/mobile`, xuất bản tĩnh lên **Cloudflare Pages** (gói free), cho người dùng cài ra màn hình chính như một PWA. Bản iOS vẫn nằm trong cùng codebase: khi đăng ký Apple Developer thì build TestFlight từ đúng code này. Phương án viết app Vite riêng được so sánh ở §5.1 – **không chọn**: với ≤ 10 người dùng, chênh lệch tốc độ không đáng kể còn Vite phải viết lại ~10.400 dòng giao diện.

Lý do:

| Lý do | Chi tiết |
|---|---|
| Code đã nhiều | `apps/mobile` có 130 file, khoảng 15.100 dòng, đủ màn cho mọi module. Viết app web riêng là làm giao diện hai lần |
| Phần dính native ít và đã gom gọn | Chỉ **12 file** import API riêng của iOS/Android, cộng thêm layout tab bar. Lớp `src/ui` đã có nhánh dự phòng ngoài iOS: kính → nền mờ, `haptics` bỏ qua trên web, Supabase client đã xét `Platform.OS === 'web'` |
| Web gỡ đúng chỗ đang chặn beta | Muốn bạn bè dùng app native thì cần Apple Developer 99 USD/năm + TestFlight (`m0-checklist.md`). Expo Go chỉ chạy trên máy của bạn khi máy tính đang bật dev server. Web chỉ cần một đường link |
| Backend giữ nguyên | Supabase (49 bảng, RLS), 4 Edge Function, pg_cron đã chạy thật – không phải sửa |
| Có kiểm tra build thay CI | Cloudflare Pages build mỗi nhánh (preview), thay tạm GitHub Actions đang bị khoá vì thanh toán |

Đổi lại phải chấp nhận (chi tiết ở §4):
1. Beta web **không có Apple Health**: ngủ, cân, bước chân nhập tay.
2. **Nhắc nhở và đồng hồ nghỉ kém hơn native**: trên iPhone chỉ nhận thông báo khi đã cài app ra màn hình chính.
3. Giao diện là thiết kế iOS chạy trong trình duyệt: không có Liquid Glass thật, không SF Symbols.

---

## 2. Hiện trạng nhánh `dev`

| Phần | Trạng thái |
|---|---|
| `apps/mobile` | Expo SDK 58, Expo Router, native tabs, NativeWind, TanStack Query, Zustand, i18n vi/en. Có màn cho onboarding, dinh dưỡng, sức khoẻ, tasks, huấn luyện viên, tập luyện, phục hồi, tiến độ, bạn bè, cài đặt |
| `packages/core` | Logic thuần, 417 test chạy qua |
| `packages/db` | Type sinh từ Supabase project `aurafit` |
| `supabase/` | 13 migration + seed, 4 Edge Function, cron `close-day` mỗi giờ, `weekly-review` tối Chủ nhật. 12/2026 chuyển sang project mới `benfpcvucjkcfsjvuflv` (tài khoản Supabase thứ hai, gói free); project cũ `xtqdgpwgeifjvwcudtom` đang tạm dừng |
| Đang chờ chủ dự án | Bật Google provider, mẫu email OTP, Gemini key (`m0-checklist.md`) |
| Còn tạm | A1–A11 trong `implementation-assumptions.md` (hình nhân vật, HealthKit, nhắc nhở, buổi tập chưa lưu cục bộ…) |

---

## 3. Bật web cần sửa gì

### 3.1 Kết quả chạy thử (09/12/2026)

Thêm `react-native-web`, bật `"web"` trong `app.json`, rồi build `npx expo export -p web`:

| Bước | Kết quả |
|---|---|
| Build | **Qua ngay lần đầu**, ~26 giây, không lỗi. Mỗi màn một chunk riêng; chunk khởi động 1,1 MB (≈ 300 KB sau gzip); cả thư mục `dist` 5,3 MB, trong đó có font Material Symbols 976 KB do expo-symbols kèm theo |
| Mở lần 1 | Trang trắng: `expo-secure-store` không có bản web nên Supabase không đọc được phiên → thêm `storage.web.ts`, `secureStorage.web.ts` dùng `localStorage` |
| Mở lần 2 | Trang trắng: `Symbol.for is not a function` – **lỗi chung, không riêng web**, xem bên dưới |
| Mở lần 3 (dev server) | NativeWind báo lỗi dark mode trên web → đặt `darkMode: 'class'` trong `tailwind.config.js` (NativeWind chỉ dùng cho bố cục nên không ảnh hưởng gì) |
| Sau 3 chỗ sửa | Màn Chào mừng hiện đúng thiết kế (nền tối, logo hào quang, nút VI/EN, nút dạng viên thuốc). Chế độ "xem trước không cần tài khoản" vào được onboarding, màn Mục tiêu tính đúng kcal / macro. **Icon SF Symbols hiện ô trống** (ví dụ nút −/+ của stepper), đúng như dự đoán |
| Kiểm tra lại | `tsc` qua; 71 test của app qua |

> ⚠️ **Lỗi chung cần sửa kể cả khi không làm web.** Component `Symbol` (`src/ui/Symbol.tsx`) trùng tên với `Symbol` có sẵn của JavaScript. React Compiler (đang bật trong `app.json`) sinh code `Symbol.for("react.memo_cache_sentinel")`, và trong file có `import { Symbol } from '@/ui'` thì lệnh này gọi nhầm vào component → crash. Build web có **9 chunk** dính lỗi: Chào mừng, Thêm món, Ghi sức khoẻ, Ghi set, Nhiệm vụ, Buổi tập, Chi tiết bài tập và phần UI dùng chung. React Compiler chạy giống nhau trên iOS, nên gần như chắc chắn app iOS cũng crash ở các màn đó – nên thử bằng Expo Go. Cách sửa: đổi tên component (ví dụ `SymbolIcon`), 22 file, đã thử và `tsc` + test đều qua.

### 3.2 Danh sách chỗ cần bản web

Cách làm: tạo file cùng tên đuôi `.web.ts(x)` cạnh file gốc. Metro tự chọn bản web khi build web, code iOS không đổi.

| Chỗ | Đang dùng | Bản web |
|---|---|---|
| `app/(tabs)/_layout.tsx` | `NativeTabs` (tab bar native của iOS) | `_layout.web.tsx`: `Tabs` của Expo Router + tab bar tự vẽ, nền mờ CSS, giữ `CaptureButton` |
| `src/ui/Symbol.tsx` | SF Symbols (`expo-symbols`) – trên web chỉ hiện ô trống | Đổi tên component (lỗi ở §3.1) + bảng ánh xạ ~41 tên SF → icon web. Bản build đã kèm font Material Symbols của expo-symbols, nên hướng rẻ nhất là ánh xạ sang tên Material Symbols (kiểm tra API ở W1); không được thì dùng Lucide. Bảng này dùng lại được cho Android. Giấy phép của Apple không cho dùng SF Symbols ngoài nền tảng Apple |
| `tailwind.config.js` | `darkMode` mặc định (`media`) | `darkMode: 'class'` – nếu không NativeWind báo lỗi trên web |
| `src/ui/GlassButton.tsx`, `glass.ts` | Liquid Glass / expo-blur | Đã có dự phòng nền đặc trong suốt; thêm `backdrop-blur` cho web |
| `src/lib/secureStorage.ts`, `storage.ts` | Keychain (`expo-secure-store`) | `.web.ts` dùng `localStorage` |
| `src/lib/auth.ts`, `supabase.ts` | Google qua `expo-web-browser` + deep link `aurafit://` | Web: `signInWithOAuth` chuyển trang thẳng, quay về `/auth/callback`; bật `detectSessionInUrl` trên web |
| `Alert.alert` (7 chỗ / 5 file), `ActionSheetIOS` (1 chỗ ở `app/food/add.tsx`) | Hộp thoại native | **React Native Web bỏ qua `Alert.alert`** – bấm sẽ không có gì xảy ra. Thêm helper `confirm()` / `choose()` trong `src/ui`; bản web dùng sheet tự vẽ |
| `src/features/workout/restTimer.ts`, `app/tasks/focus.tsx` | Thông báo cục bộ đặt lịch | Web: không đặt thông báo; đếm theo mốc thời gian; **Wake Lock** giữ màn hình sáng |
| `src/features/health/reminders.ts` | Thông báo cục bộ | Đã tắt trên web; giai đoạn W4 dùng Web Push |
| `src/features/workout/store.ts` (A7) | Buổi tập chỉ giữ trong bộ nhớ | **Bắt buộc lưu cục bộ** trên web (zustand `persist`): tải lại trang hoặc Safari dọn tab là mất buổi tập |
| `app/food/barcode.tsx` | `expo-camera` quét mã vạch | Kiểm tra quét mã của `expo-camera` trên web; không được thì `barcode.web.tsx` dùng polyfill `barcode-detector` |
| `src/features/nutrition/draft.ts` | `expo-image-picker`, `expo-image-manipulator` | Cả hai có bản web (input file + canvas); kiểm tra chụp bằng camera trên iPhone |
| `src/ui/theme.ts` | Font số `ui-rounded` chỉ bật trên iOS | Bật cho cả web (Safari ra SF Pro Rounded, trình duyệt khác dùng font hệ thống) |
| `app.json`, `package.json` | `platforms: ["ios", "android"]` | Thêm `"web"`, `web.output: "single"`, favicon; thêm `react-native-web`, `@expo/metro-runtime` |
| PWA | – | `public/manifest.json`, icon, thẻ meta `apple-mobile-web-app-*`, `viewport-fit=cover`. Service worker để tới W4 |

Không cần sửa: `expo-image`, `react-native-svg`, Reanimated, Gesture Handler, Safe Area, NativeWind, TanStack Query, i18next, `Share` (React Native Web dùng `navigator.share`).

---

## 4. Web mất gì so với native

| Chức năng | Trên web | Cách xử lý |
|---|---|---|
| **HLT-05** Apple Health | Trình duyệt không đọc được HealthKit | Nhập tay (màn và adapter nhập tay đã có). Thêm HealthKit khi build native |
| Nhắc nhở | Web không đặt được thông báo trên máy. Web Push chạy trên Android/desktop; **iPhone chỉ khi đã cài ra màn hình chính** (iOS 16.4+) | Beta: thẻ nhắc trong app. W4: nhắc gửi từ server (pg_cron → Edge Function `send-push`) |
| Đồng hồ nghỉ, hẹn giờ tập trung khi khoá máy | Trình duyệt dừng JavaScript khi chạy nền | Đếm theo mốc thời gian (mở lại luôn đúng) + Wake Lock trong buổi tập |
| Haptics | iPhone Safari không rung được | `haptics` đã bỏ qua trên web |
| Liquid Glass, tab bar/sheet native | Không có | Nền mờ CSS, tab bar tự vẽ |
| SF Symbols | Không được phép dùng | Icon web theo bảng ánh xạ |
| Đăng nhập Google trong PWA đã cài trên iOS | Hay lỗi chuyển hướng (mở ra Safari, không quay lại app) | Email OTP là cách chính trên PWA; thử Google trên iPhone thật ở W2 |

---

## 5. Tech stack

### 5.1 Expo web hay Vite? (đã chốt: A – Expo web)

Cả hai đều ra một web app tĩnh (HTML + JS) deploy lên host tĩnh (đã chọn Cloudflare Pages), dùng chung backend Supabase. Khác nhau ở chỗ **giao diện viết một lần hay viết lại**.

| | **A. Expo web** (khuyên, nếu iOS vẫn là đích) | **B. Vite + React DOM** |
|---|---|---|
| Là gì | Chạy chính code React Native đang có trên trình duyệt: `<View>`, `<Text>` được React Native Web đổi thành `<div>`, `<span>`. Metro (bộ đóng gói của Expo) làm việc của Vite | App web riêng viết bằng HTML + Tailwind + shadcn/Radix, giống brain-rizz |
| Code dùng lại | Gần như toàn bộ 130 file giao diện; thêm ~15 file bản `.web` | Backend, `packages/core`, `packages/db`, file dịch i18n, ~4.200 dòng hook dữ liệu + logic (chuyển vào package chung). **Viết lại ~10.400 / 14.500 dòng giao diện** (6.700 dòng màn hình + bộ UI + component) |
| Tới beta web | Ngắn: đã build và chạy được (§3.1) | Dài hơn rõ rệt: làm lại ~35 màn |
| Chất lượng trên web | Như app iOS chạy trong trình duyệt; gói JS nặng hơn (~300 KB gzip lúc mở) | Đúng chất web, nhẹ hơn, dùng được hệ sinh thái web (shadcn, Recharts…) |
| Khi làm iOS | Cùng một codebase | Hai bộ giao diện chạy song song (web Vite + iOS Expo), hoặc bọc web bằng Capacitor và bỏ giao diện native |
| Hợp khi | iOS native (Liquid Glass – D-039) vẫn là đích, web là đường tắt cho beta | Web trở thành sản phẩm chính lâu dài, chấp nhận làm lại giao diện |

Backend, auth và phân quyền **giống nhau ở cả hai hướng**: xem `backend-config-plan.md`.

### 5.2 Stack cho hướng A (Expo web)

**Giữ nguyên stack hiện tại** (`tech-stack.md`), chỉ thêm phần web:

| Thêm | Dùng cho |
|---|---|
| `react-native-web`, `@expo/metro-runtime` | Chạy app Expo trên trình duyệt (`react-dom` đã có) |
| `web.output: "single"` + `npx expo export -p web` | Xuất bản tĩnh một trang, deploy lên Cloudflare Pages (`public/_redirects`: mọi đường dẫn về `index.html`) |
| File `*.web.ts(x)` | Thay thế 12–15 chỗ dùng API native (§3.2) |
| Bộ icon web (Lucide hoặc `@expo/vector-icons`) | Thay SF Symbols |
| Manifest + meta PWA; service worker ở W4 | Cài ra màn hình chính; Web Push |
| Cloudflare Pages (free) | Hosting tĩnh + preview mỗi nhánh; băng thông và lượt tải không giới hạn, 500 build/tháng, tối đa 20.000 file, 25 MiB/file; `_headers` cho header bảo mật và cache. Hướng dẫn: `web-deploy-cloudflare.md` |
| Sentry (bản React Native, hỗ trợ cả web) | Theo dõi lỗi beta |

Nếu chọn hướng B (Vite): dùng stack của brain-rizz (pnpm + Turborepo, Vite, React 19, TanStack Router + Query, Tailwind 4, shadcn/Radix, vite-plugin-pwa, Vitest); hook dữ liệu ở `apps/mobile/src/features/*/api.ts` chuyển vào một package chung để web và iOS cùng dùng.

---

## 6. Lộ trình

| Giai đoạn | Việc | Xong khi |
|---|---|---|
| **W1 – Chạy được trên web** | Sửa lỗi trùng tên `Symbol` (cũng sửa cho iOS); thêm dependency + `app.json` + `darkMode: 'class'`; bản web cho storage, auth, tab bar, icon, hộp thoại. Ba việc đầu đã thử ở §3.1 | Mở trên trình duyệt máy tính: đăng nhập OTP, vào được 4 tab, ghi được một bữa |
| **W2 – Cloudflare Pages + PWA** | Project Cloudflare Pages, tên miền, Redirect URLs của Supabase; manifest, icon, meta; bước "Cài ra màn hình chính" trong onboarding | Trên iPhone Safari: đăng nhập Google + OTP qua link thật, cài ra màn hình chính, đổi vi/en |
| **W3 – Ổn định cho beta** | Lưu buổi tập (A7); đồng hồ nghỉ/tập trung theo mốc + Wake Lock; mã vạch web; desktop hiển thị cột giữa ≤ 480 px; Sentry; sự kiện sử dụng (chỉ tên sự kiện); trang chính sách riêng tư + miễn trừ y tế; Gemini gói trả phí (D-047) | Ghi đủ một ngày ăn và tập trọn một buổi bằng PWA trên iPhone |
| **Beta web** | Gửi link cho 5–10 bạn, 2–4 tuần, đo theo `launch-plan.md` §1 | Có số liệu giữ chân và chi phí AI thật |
| **W4 – Nhắc nhở** (sau khi beta chạy) | Service worker + Web Push: bảng `push_subscriptions`, Edge Function `send-push`, lịch pg_cron | Nhắc uống nước đến được trên Android và iPhone đã cài |
| **iOS native** | Khi đăng ký Apple Developer: EAS build → TestFlight từ cùng code, thêm HealthKit | Như M7 cũ |

Quy tắc mới từ W1: mỗi PR phải chạy được cả trên iPhone (Expo Go) lẫn web (Cloudflare Pages preview).

### 6.1 Triển khai giao diện theo đợt (10/12/2026)

Mỗi đợt chia cho nhiều subagent chạy song song. Đợt sau chỉ bắt đầu khi đợt trước đã qua kiểm tra.

| Đợt | Nội dung | Màn / mã | Chia việc |
|---|---|---|---|
| **1 – Nền web (W1)** | Icon web theo bảng ánh xạ, tab bar web, hộp thoại thay `Alert`, đăng nhập web (mã email là cách chính), lưu buổi tập, đồng hồ theo mốc + giữ màn hình sáng, mã vạch và ảnh trên web, khung PWA + file cho Cloudflare Pages | 64, phần manifest của 37 | 5 agent: icon + tab bar · hộp thoại · đăng nhập · runtime · PWA + hosting |
| **2 – Token và giao diện sáng/tối** | Đưa token cuối (design-language §3) vào `theme.ts` / `useTheme`; hệ thống / sáng / tối, giảm trong suốt, tăng tương phản; chuyển 29 màn cũ sang token | 40, 36 · PWA-05 | 1 agent làm theme + màn 40, sau đó 3–4 agent chia các màn cũ theo module |
| **3 – Lấp luồng lõi (beta kín)** | Chi tiết bữa, sửa món AI đoán, Món của tôi, tóm tắt buổi tập, cách tính điểm | 61, 62, 63, 65, 66 | 3 agent theo module: dinh dưỡng · tập luyện · huấn luyện viên |
| **4 – Tài khoản, PWA, trợ giúp (beta kín)** | Hướng dẫn cài app, mất mạng / cập nhật, tài khoản & bảo mật, phiên đăng nhập, dữ liệu & quyền riêng tư, trợ giúp, máy tính TDEE | 37, 39, 55, 56, 58, Trợ giúp, 43 | 3–4 agent; cần migration cho `consent_records`, `audit_logs` |
| **5 – Beta mở rộng** | Thông báo, cài đặt thông báo, chế độ nghỉ & ẩn số, admin bộ tối thiểu | 53, 54, 67, ADM-… | Sau khi beta kín chạy |

Quy tắc mỗi đợt:
- Mỗi agent giữ một nhóm file riêng. File dùng chung (`src/ui/index.ts`, `app/_layout.tsx`) chỉ giao cho đúng một agent.
- Agent không tự cài package; phiên chính gom yêu cầu rồi cài một lần.
- Cuối đợt: `tsc`, `jest`, `expo export -p web`, thử trên trình duyệt ở bề rộng điện thoại, cả sáng lẫn tối.
- iOS giữ nguyên: phần riêng cho web nằm trong file `*.web.ts(x)` hoặc sau `Platform.OS === 'web'`.
- Hai file của một cặp nền tảng phải cùng đuôi (`x.tsx` + `x.web.tsx`): Metro xét `x.ts` trước `x.web.tsx` nên bản web bị bỏ qua. Test `src/ui/__tests__/platformFiles.test.ts` chặn lỗi này.

#### Đợt 1 – kết quả (10/12/2026)

**Đã xong.** `tsc` sạch, 193 test app + 346 test core qua, lint sạch, `expo export -p web` qua (84 file, 12 MB). Thử trên trình duyệt ở 375 px và 1280 px, cả sáng lẫn tối: màn chào mừng → đăng nhập bằng mã email → onboarding 3 bước → 4 tab với tab bar kính mờ + nút chụp món → Cài đặt → hộp thoại đăng xuất (Esc, focus, nền `inert`). Trên máy tính, app nằm trong cột giữa 480 px.

| Phần | Kết quả |
|---|---|
| Icon | 79 tên SF → Material Symbols (`src/ui/symbolMap.ts`, `Symbol.web.tsx`); test kiểm tra không sót tên |
| Tab bar | `app/(tabs)/_layout.web.tsx`: viên thuốc kính mờ, phím mũi tên, vòng focus, tương phản ≥ 4,5:1 |
| Hộp thoại | `dialog.confirm / choose / notify`; iOS vẫn dùng `Alert` / `ActionSheetIOS`, web dùng sheet tự vẽ |
| Đăng nhập | Màn 64 (mã email 6 số) cho cả iOS lẫn web; Google chỉ hiện khi provider đã bật; `/auth/callback` có trạng thái lỗi |
| Runtime | Buổi tập lưu qua tải lại trang; đồng hồ nghỉ / tập trung theo mốc; giữ màn hình sáng; nhập mã vạch bằng tay; ảnh nén ≤ 1024 px |
| PWA + hosting | `public/index.html` (không dùng `+html.tsx` vì `web.output: "single"`), manifest, icon, `_headers` (CSP, cache), `_redirects`; hướng dẫn ở `web-deploy-cloudflare.md` |
| Header màn con | Trên web dùng header nền đặc (iOS giữ header trong suốt + blur) |

**Số đo thật** (thay cho ước tính ở §3.1): JS lúc mở 3,5 MB thô ≈ **868 KB gzip** (`entry` 300 KB + `__common` 564 KB; nặng nhất là reanimated, zod, expo-router). 6 font Material Symbols, mỗi font 1–1,5 MB, tải khi cần: màn đầu cần bản Regular + Filled ≈ 2,4 MB.

**Chuyển sang các đợt sau:**
1. Cắt font Material Symbols còn ~80 ký tự đang dùng (từ 1–1,5 MB xuống vài KB mỗi font) – việc lớn nhất cho tốc độ lần mở đầu.
2. Giảm `__common`: tách reanimated / zod khỏi gói khởi động.
3. Token sáng (đợt 2): `destructive` #FF3B30 chỉ 3,5:1, `secondaryLabel` và `tint` sáng dưới 4,5:1 → dùng giá trị trong design-language §3.
4. Trên web: công tắc nhắc nhở bị khoá nhưng vẫn hiện "bật"; ẩn dòng Apple Health; xoá bữa / xoá task chỉ bằng nhấn giữ → cần nút xoá nhìn thấy được.
5. Phiên tập trung (focus) chưa lưu qua tải lại trang; tự host file quét mã vạch (`zxing-wasm`, đang tải từ jsDelivr); thay icon app thật (đang là icon mẫu của Expo).
6. Chưa thử trên iPhone thật: Safari, PWA đã cài, giữ màn hình sáng, camera sau.

#### Đợt 2 – kết quả (10/12/2026)

**Đã xong**, gồm cả 5 mục chuyển từ đợt 1 (trừ icon app thật và thử trên iPhone). `tsc` sạch, 450 test app qua (21 bộ), lint sạch, `expo export -p web` qua. Thử bản production (qua server áp `_headers` thật) và bản dev ở 375 px, cả sáng lẫn tối: không lỗi CSP, không lỗi console.

| Phần | Kết quả |
|---|---|
| Token | Giá trị cuối theo design-language §3 cho cả hai theme; thêm `separatorStrong`, `destructiveSoft`, `warningSoft`, `data.fiber`, `aura.*`. Test `contrast.test.ts` kiểm mọi cặp chữ/nền: chữ ≥ 4,5:1, viền và icon ≥ 3:1, cả khi bật tăng tương phản. Lệch tài liệu một chỗ: `surfaceNested` sáng giữ `#E5E5EA` (nếu `#F2F2F7` thì thẻ lồng trùng màu nền trang) |
| Màn 40 – Giao diện | `app/settings/appearance.tsx`: Hệ thống / Sáng / Tối, 5 cỡ chữ (chữ thân 15–21 px) hoặc theo thiết bị, giảm trong suốt, tăng tương phản (mỗi công tắc = lựa chọn của người dùng HOẶC cài đặt hệ thống). Lưu ở `aurafit.appearance`. Trên web, script nội tuyến đọc lựa chọn trước lần vẽ đầu nên không nháy sai màu; `theme-color` và nền trang đổi theo |
| Màn cũ | Rà toàn bộ `app/` và `src/features/`: chỉ 6 file còn mã màu cứng (Me, gym, recovery, MuscleMap, BarChart, thông báo đăng nhập), đã chuyển sang token. Thêm: viền checkbox / ô OTP dùng `separatorStrong`, nút xoá đặc đạt 4,5:1, `TextField` và onboarding theo cỡ chữ, `GlassButton` trên iOS đổi sang nền đặc khi bật giảm trong suốt trong app |
| Font icon | `npm run icons:subset` cắt Material Symbols còn đúng các ký tự trong `symbolMap.ts`: 6 TTF 7,4 MB → 4 WOFF2 **17 KB**; màn đầu cần 8 KB (trước 2,4 MB). Test báo khi bảng icon đổi mà chưa cắt lại font |
| Gói JS | Bỏ gesture-handler và reanimated khỏi bản web (`GestureRoot.web.tsx`, `ProgressBar/Ring.web.tsx`); bỏ locale thừa của zod; bỏ chuỗi worklet chỉ iOS cần; chia chunk `granular`; chỉ nạp tiếng Anh khi đang dùng tiếng Anh. `z.config({ jitless: true })` để zod không gọi `new Function` (CSP chặn) |
| Sửa web | Nút xoá nhìn thấy được, đi được bằng Tab, cho bữa ăn (Nhật ký) và task; phiên tập trung lưu qua tải lại trang (`aurafit.focus-session`, gắn với user); file `.wasm` quét mã vạch tự host ở `/zxing/<phiên bản>/` (bỏ jsDelivr khỏi CSP); màn Apple Health trên web hướng sang ghi tay; công tắc nhắc nhở trên web hiện tắt và mờ; ẩn dòng Apple Health trong Cài đặt; nhãn nút quay lại không còn đọc "(tabs)" |

**Số đo** (JS tải trước lần vẽ đầu, người dùng tiếng Việt):

| | Đợt 1 | Đợt 2 |
|---|---|---|
| Màn chào (chưa đăng nhập) | 3,8 MB thô / 911 KB gzip | **2,3 MB / 603 KB gzip** |
| Hôm nay (đã đăng nhập) | chưa đo | **2,4 MB / 627 KB gzip** |
| Font icon màn đầu | 2,4 MB | **8 KB** |
| Cả bản export | 84 file, 12 MB | 133 file, 4,7 MB (gồm decoder mã vạch 0,93 MB, chỉ tải khi quét) |

**Quy tắc mới:** thêm namespace i18n thì JSON tiếng Việt nhập ở `src/i18n/languages.ts`, tiếng Anh ở `src/i18n/resources.ts`. Thêm icon thì chạy `npm run icons:subset` và commit `assets/fonts/icons/`. Thêm `resolveRequest` vào `metro.config.js` thì nối vào hàm hiện có (đang chặn locale của zod).

**Chuyển sang các đợt sau:**
1. Chia chunk `granular` chậm hơn ~55 ms trên mạng nhanh vì các chunk dùng chung của layout gốc chỉ được tải sau `entry`: thêm bước sau export chèn `<link rel="preload">` vào `dist/index.html`.
2. Màu hồi phục `workout.RECOVERY_COLORS` (`packages/core`) chỉ có bản tối; ô "sẵn sàng" gần như không thấy trên nền tối. Thiết kế đã có `--rec-*` sáng/tối, cần đưa thành token.
3. Màn Giao diện còn thiếu phần Giảm chuyển động, Icon app, Đơn vị (có trong mockup).
4. React Native Web bỏ qua `accessibilityValue`: rà các component còn dùng, chuyển sang `aria-valuenow/min/max` như `ProgressBar.web`.
5. Chữ số trong ô OTP cố định 26 pt, không theo cỡ chữ.
6. Phiên tập trung trên iOS sau khi app bị tắt chỉ hoàn tất khi mở lại màn tập trung; bấm thông báo kết thúc chưa mở màn đó.
7. Nút xoá bữa ăn chưa thử được trên trình duyệt (chế độ xem trước không lưu bữa); cần thử với tài khoản thật.
8. Còn từ đợt 1: icon app thật, thử trên iPhone thật.

#### Đợt 3 – kết quả (10/12/2026)

**Đã xong** 5 màn. `tsc` sạch, 563 test app (28 bộ) + 346 test core qua, lint sạch, `expo export -p web` qua. Màn 66 thử trên trình duyệt ở chế độ xem trước (375 px, sáng và tối). Màn 61–63 và 65 cần dữ liệu thật nên agent thử bằng backend giả lập trong trình duyệt (không gọi Supabase thật) cộng với unit test; chưa thử với tài khoản thật.

| Màn | Route | Nội dung |
|---|---|---|
| 61 Chi tiết bữa | `/diary/meal/[id]` | Ảnh, bữa, giờ (±15 phút), tổng và % mục tiêu, từng món kèm nguồn (AI / đã sửa / Món của tôi / mã vạch), thêm món, lưu thành Món của tôi, ăn lại bữa này, xoá bữa có hoàn tác 10 giây. Chạm dòng ở Nhật ký mở màn này; nút xoá ở dòng cũng có hoàn tác |
| 62 Sửa món AI đoán | `/food/edit-item` | Từ Xác nhận món, Chi tiết bữa và Món của tôi. Đổi tên món (tìm trong Món của tôi / gần đây, bỏ dấu khi tìm), đơn vị Việt (phần, tô, bát, đĩa, cốc, miếng, gram), cách chế biến (xào +5 g, chiên +10 g béo mỗi phần), món kèm, nhập tay kcal/đạm/tinh bột/béo. Lưu dấu sửa trong `meal_items.clarifications`. Chưa có "phân tích lại một món" vì backend chỉ phân tích lại cả ảnh |
| 63 Món của tôi & gần đây | `/food/my-foods` | Ba tab: Món của tôi (xếp theo số lần dùng, ưu tiên món hay ăn vào bữa này), Gần đây (14 ngày), Combo. Tìm kiếm, thêm một chạm có hoàn tác, nút "…" (×½, ×1½, ×2, sửa, xoá). Màn Thêm món có link "Xem tất cả" |
| 65 Tóm tắt buổi tập | `/workout/summary/[sessionId]` | Mở khi bấm Kết thúc. Thời gian, số set / rep, khối lượng, so với buổi tương tự trước, kỷ lục mới, set tốt nhất mỗi bài, cơ đã tập, bản đồ hồi phục, điểm ngày, RPE 1–10 và ghi chú. Xem lại được buổi cũ (từ lịch sử bài tập) |
| 66 Cách tính điểm và sẵn sàng | `/coach/score`, `/coach/readiness` | Chạm điểm ở Hôm nay hoặc mức sẵn sàng ở Hôm nay / Train. Điểm từng phần, tiêu chí con, cách lấy thêm điểm kèm nút hành động, ngày nghỉ, mức nghiêm, khiên; sẵn sàng theo từng tín hiệu và trọng số. Số lấy từ đúng hàm `@aurafit/core` app đang dùng. Màn Tiến độ có link "Cách tính điểm ngày" |

**Thay đổi hành vi cần biết:**
- Hôm nay và Train trước tính mức sẵn sàng khác nhau; giờ cả hai dùng chung `useTodayReadiness`.
- Điểm tạm tính bám theo cách server chốt điểm: "ghi đủ ngày" cần 2 bữa (trước là 3), buổi tập đã lên lịch mới được tính, ngày cân và ngày nghỉ theo đúng luật server, mục tiêu nước cộng thêm ngày tập.
- Xác nhận món bỏ ô khẩu phần chung của cả bữa; khẩu phần chỉnh theo từng món ở màn 62.
- Trên web, `Pressable` có vai trò `link` mà không có `href` không nhận phím Enter: đã đổi sang `button`. Dùng `link` chỉ khi có `href` thật.

**Số đo:** JS trước lần vẽ đầu – màn chào 610 KB gzip (đợt 2: 603), Hôm nay 657 KB (đợt 2: 627; tăng vì giờ chạy hàm tính điểm và sẵn sàng của core), Nhật ký 629 KB, Chi tiết bữa 641 KB. Font icon 4 file, tổng 17 KB.

**Migration chưa áp dụng:** `supabase/migrations/20261210050000_workout_session_reflection.sql` thêm `workout_sessions.session_rpe` (1–10) và `note` (≤ 500 ký tự). Khi chưa áp dụng, RPE và ghi chú chỉ lưu trên máy. Sau khi áp dụng: tạo lại type `@aurafit/db`, ghi hai cột khi lưu buổi tập và đọc lại trong `useWorkoutSessionDetail`.

**Chuyển sang các đợt sau:**
1. Backend lệch với app: close-day dùng mục tiêu ngủ cố định 8 giờ (`SLEEP_TARGET_MIN = 480`), app dùng theo tuổi (7 giờ với người lớn); mục tiêu nước server 35 ml/kg không giới hạn, core có giới hạn; chưa lưu nhịp tim nghỉ nền nên tín hiệu này không bao giờ được tính.
2. Mức sẵn sàng hiện "100 · Tốt" dù chỉ có 1/7 tín hiệu (đã ghi "độ tin cậy thấp"). Cân nhắc không hiện số khi có dưới 2–3 tín hiệu.
3. Màn 62: phân tích lại một món cần Edge Function mới; `saved_foods` chưa có cột khẩu phần nên Món của tôi luôn tính theo "phần".
4. Chưa có: tạo combo, xoá món ở tab Gần đây, câu hỏi "Hôm nay bạn thấy thế nào?" ở màn sẵn sàng (core chưa có đầu vào này), dòng "personal_records" do server ghi.
5. Hoàn tác xoá bữa không lấy lại được lượt thả cảm xúc của bạn bè (bị xoá theo bữa).
6. `expo export --dev` cho web lỗi vì trùng tên file chunk (`index`, `_layout`, `[sessionId]`); bản production không bị.
7. Thử với tài khoản thật: lưu bữa từ Xác nhận món sau khi sửa món, nút +250 ml ở màn điểm, chốt ngày thật.

#### Đợt 4 – kết quả (10/12/2026)

**Đã xong** 7 màn. `tsc` sạch, 703 test app (35 bộ) + 368 test core qua, lint sạch, `npm run build:web` chạy đủ chuỗi `zxing:copy` → `expo export` → `sw:build` (hash CSP khớp `index.html`, `dist` 5,4 MB). Thử trên trình duyệt ở chế độ xem trước (375 px, sáng và tối): banner cài app ở Chào mừng và Hôm nay, hướng dẫn cài, các dòng mới ở Tôi và Cài đặt, Dữ liệu & quyền riêng tư, máy tính TDEE. Service worker được agent thử bằng một Edge chạy ngầm riêng (khung trình duyệt của app không đăng ký được service worker).

| Màn | Route | Nội dung |
|---|---|---|
| 37 Cài app | `/install` (công khai) | Tab iPhone / Android / Máy tính; nút "Cài" khi trình duyệt hỗ trợ `beforeinstallprompt`; nhận ra trình duyệt trong Zalo, Messenger, Facebook, Instagram, TikTok và hướng dẫn mở bằng Safari/Chrome kèm nút sao chép link. Banner ở Chào mừng và Hôm nay, ẩn khi đã cài hoặc đã đóng. Dòng "Cài app" trong Cài đặt (chỉ web) |
| 39 Mất mạng / đồng bộ / bản mới | banner toàn app | Service worker `public/sw.js` (chỉ bản production): shell cài sẵn, file có hash lưu cache-first, trang mở network-first rồi dùng `index.html` đã lưu khi mất mạng; không bao giờ cache Supabase hay POST. Có bản mới → banner "Tải lại" (không tự tải lại khi đang gõ, đang tập hoặc còn thay đổi chưa đồng bộ). Thiếu chunk sau deploy → tự tải lại một lần. Mất mạng → banner, thay đổi chờ đồng bộ kèm trạng thái; chụp món và mô tả bằng AI bị tắt kèm lý do |
| 55 Tài khoản & bảo mật | `/settings/account` | Tên hiển thị, đổi email (xác nhận qua email), liên kết / gỡ Google, đăng xuất thiết bị khác / mọi nơi, mức bảo mật; Passkey và 2 bước hiện "sắp có" |
| 56 Phiên & lịch sử | `/settings/sessions` | Thiết bị đang đăng nhập (tên trình duyệt/hệ điều hành, lần dùng cuối, "Thiết bị này"), thu hồi từng phiên; lịch sử đăng nhập 30 ngày |
| 58 Dữ liệu & quyền riêng tư | `/settings/privacy`, `/settings/delete-account` | Đồng ý xử lý dữ liệu (lưu kèm thời điểm và phiên bản), ai thấy bữa ăn của bạn, tải toàn bộ dữ liệu (JSON + link ảnh 7 ngày), xoá tài khoản sau 30 ngày (đăng nhập lại trong 30 ngày thì huỷ) |
| 60 Trợ giúp & phản hồi | `/help` | FAQ tìm kiếm không dấu, gửi góp ý / báo lỗi / "AI đoán sai" (kèm phiên bản app và nền tảng), thông tin phiên bản |
| 43 Máy tính TDEE / BMR | `/tools`, `/tools/tdee` (công khai) | Mifflin–St Jeor, hoặc Katch–McArdle khi có % mỡ; khoảng ±10 %; tốc độ an toàn, chặn giảm cân khi dưới 18 tuổi / BMI < 18,5; lộ trình theo tuần; "Dùng làm mục tiêu" ghi giống onboarding. Test đối chiếu với `computeTargets` |

**Thay đổi hành vi cần biết:**
- Đăng xuất trong Cài đặt giờ chỉ đăng xuất thiết bị đang dùng (trước là mọi thiết bị).
- Migration `20261210060000` tạo lại luật xem bữa ăn của bạn bè: người chọn "Story: Chỉ mình tôi" thì bạn bè không thấy bữa.
- Banner cài app ghi đúng lợi ích hiện có (toàn màn hình, mở nhanh, chạy khi mất mạng); nhắc nhở ghi "sắp có" vì web chưa có thông báo đẩy.
- Ô số trong máy tính TDEE tự xuống dòng khi hẹp (ở 375 px ô Tuổi/Chiều cao từng bị chồng chữ).
- `build:web` giờ gồm `sw:build`; Cloudflare Pages phải chạy `npm run build:web`, không chạy `expo export` trần.

**Backend chưa áp dụng** (đợt 3–4, gom trong `.claude/aurafit-backend-wave3-4.md` cho phiên CLI): migration `20261210050000_workout_session_reflection`, `20261210060000_account_privacy`, `20261210070000_feedback`; Edge Function `export-data`, `delete-account`; 2 cron (`auth-events-cleanup-daily`, `delete-account-purge-daily`); tạo lại type `@aurafit/db`; bật "Manual linking" và kiểm tra mẫu email đổi địa chỉ trong Dashboard. Trước khi áp dụng, các tính năng đó hiện "chưa khả dụng trên server", không làm app lỗi.

**Số đo:** JS trước lần vẽ đầu – màn chào 642 KB gzip (đợt 3: 610), Hôm nay 688 KB (đợt 3: 657). Phần tăng: ~20 KB code PWA ở layout gốc, ~10–14 KB bốn nhóm chuỗi dịch mới (`account`, `help`, `tools`, `pwa`) đang nạp lúc khởi động. Font icon 4 file, 21 KB.

**Chuyển sang các đợt sau:**
1. Nạp nhóm chuỗi dịch `account`, `help`, `tools` khi mở màn (không nạp lúc khởi động) để lấy lại ~10 KB gzip.
2. Gắn `meta: { sync: 'meal' | 'water' | … }` cho các mutation để danh sách chờ đồng bộ ghi đúng loại; các màn đang `await mutateAsync()` trước khi chuyển màn sẽ đứng khi mất mạng – chuyển sang `mutate` + cập nhật lạc quan.
3. Điền `SUPPORT_EMAIL` và link Điều khoản / Quyền riêng tư (`src/features/help/config.ts`), đang để trống.
4. Onboarding chưa ghi đồng ý `health_data`; phân tích ảnh chưa kiểm tra đồng ý `ai_photo_analysis`.
5. Chưa có: xuất ZIP/CSV, lần đăng nhập thất bại trong lịch sử, nút "Không phải tôi", đính kèm ảnh chụp màn hình khi báo lỗi, Passkey / 2 bước (màn 57).
6. Thử trên máy thật: hộp cài app của Android, Safari iPhone, sao chép link thành công, bản cài chạy khi mất mạng.

---

## 7. Rủi ro mới

| Mã | Rủi ro | Giảm thiểu |
|---|---|---|
| W1 | React Native Web lệch với iOS (hộp thoại, cử chỉ, một số style) | Helper hộp thoại dùng chung; xem Cloudflare Pages preview mỗi nhánh |
| W2 | Người dùng iPhone không cài PWA → không nhận nhắc nhở | Bước cài app có hình hướng dẫn; đo % người cài; thẻ nhắc trong app |
| W3 | Đăng nhập Google lỗi trong PWA đã cài trên iOS | Email OTP là cách chính |
| W4 | Gói JS của Expo web khá nặng → mở lần đầu chậm trên 4G | Đo ở W2; PWA cache lại sau lần đầu |
| W5 | Đổi tên miền sau khi người dùng đã cài PWA → phải cài lại, đăng nhập lại | Chốt tên miền trước beta |
| W6 | Phình phạm vi sang giao diện desktop | Beta chỉ tối ưu điện thoại |

---

## 8. Việc của chủ dự án

Cấu hình backend đầy đủ (auth, ai được đăng ký, email, phân quyền, CORS, header bảo mật, môi trường) nằm ở **`backend-config-plan.md`**, chia việc theo bước B1–B10. Tóm tắt phần bạn làm trên Dashboard:

- [ ] Chốt / mua tên miền; tạo project Cloudflare Pages nối repo (`web-deploy-cloudflare.md`).
- [ ] Custom SMTP: máy gửi mặc định của Supabase không đủ để gửi OTP cho bạn bè beta.
- [ ] Bật Google provider, điền màn đồng ý, thêm Gmail người beta.
- [ ] URL Configuration: Site URL + Redirect URLs cho web.
- [ ] Bật hook "Before User Created" và nhập danh sách email beta.
- [ ] Chưa cần Apple Developer cho tới khi muốn TestFlight.

## 9. Câu hỏi cần chốt

1. Chấp nhận beta **không có Apple Health**?
2. Beta chỉ tối ưu **điện thoại**, desktop dùng tạm cột giữa?
3. Mua **tên miền riêng** trước beta hay dùng `*.pages.dev`? Khuyên mua sớm (W5).

## 10. Tài liệu cần sửa khi chốt

- `decisions.md`: thêm **D-049** "Beta trên web bằng Expo web, cùng codebase với iOS"; D-003 "Thay bởi D-049"; D-010 và D-040 ghi thêm phần web.
- `implementation-plan.md`, `mvp-roadmap.md`: chèn W1–W4 trước beta; M7 thành beta web, TestFlight chuyển sang giai đoạn iOS native.
- `launch-plan.md`: beta kín qua link web; Apple Developer chỉ cần khi build native.
- `m0-checklist.md`: thêm Redirect URLs cho web.
- `assumptions-risks.md`: thêm W1–W6. `TONG_HOP.md`: cập nhật nền tảng.
