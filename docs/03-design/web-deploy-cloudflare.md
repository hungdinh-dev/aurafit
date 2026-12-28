# Deploy bản web lên Cloudflare Pages (gói Free)

> Cập nhật: 10/12/2026 · Thay phần "Vercel" trong `web-first-plan.md` và `backend-config-plan.md` §4. Giới hạn và giao diện Dashboard có thể đổi – kiểm tra lại lúc làm.

## 0. Kế hoạch deploy – theo mẫu brain-rizz

Cách làm giống brain-rizz:
- Web tĩnh trên **Cloudflare Pages**, dùng luồng "legacy Pages" nối GitHub. Pages tự build và deploy mỗi lần push `main`.
- Dùng địa chỉ miễn phí `*.pages.dev`, chưa mua tên miền.
- Dữ liệu ở Supabase.
- Đăng nhập Google để chế độ **Testing**.

Khác brain-rizz: AuraFit **không có game server**, nên không cần Render, Fly hay UptimeRobot. Phần chạy nền là Edge Function và pg_cron, nằm luôn trong Supabase.

### Bản đang chạy

| Thành phần | Địa chỉ | Ghi chú |
|---|---|---|
| Web | `https://aurafit-cxp.pages.dev` (deploy đầu 10/12/2026) | Cloudflare Pages Free, project tên `aurafit`. `aurafit.pages.dev` đã có người khác dùng nên Cloudflare thêm hậu tố `-cxp`. Đổi tên project **không** đổi được địa chỉ này. Tự build khi push `main`; các nhánh khác có bản preview riêng |
| Dữ liệu, API | Supabase `benfpcvucjkcfsjvuflv` (Singapore, gói Free) | Edge Function `analyze-meal`, `analyze-text`, `close-day`, `weekly-review`, `export-data`, `delete-account`. Cron `close-day` chạy mỗi giờ, `weekly-review` chạy tối Chủ nhật |
| Đăng nhập | Chỉ Google (Testing) từ 28/12/2026. Trước đó có thêm mã OTP qua email | Máy gửi mail mặc định của Supabase chỉ gửi tới email thành viên team project, nên người beta khác đăng nhập bằng Google (xem bước 6) |
| AI | Gemini, key đặt trong Edge Function secrets | Hạn mức 15 ảnh và 50 lần mô tả mỗi ngày cho mỗi tài khoản |
| Chi phí | 0 USD (Cloudflare Free, Supabase Free) + tiền gọi Gemini nếu dùng key trả phí | |

### Thứ tự deploy

| # | Việc | Ai | Hướng dẫn |
|---|---|---|---|
| 1 | Áp backend đợt 3–4: 3 migration, Edge Function `export-data` và `delete-account`, 2 cron, tạo lại type `@aurafit/db` | Phiên Claude Code CLI (tab c3) | `.claude/aurafit-backend-wave3-4.md` |
| 2 | Đặt các secret mà phiên CLI đang chờ (cron, `GEMINI_API_KEY`) trong Supabase Dashboard, rồi trả lời "xong" ở tab c3 | Bạn | Hướng dẫn trong tab c3; `m0-checklist.md` §4 |
| 3 | ✅ Tạo project Cloudflare Pages và nhập biến môi trường. Build đầu tiên ra `https://aurafit-cxp.pages.dev` | Bạn | §2 |
| 4 | Supabase → Authentication → URL Configuration: Site URL và Redirect URLs theo địa chỉ ở bước 3 | Bạn | §7 |
| 5 | Google: bật provider trong Supabase. Thêm địa chỉ Pages vào **Authorized JavaScript origins** của client Web. Bật **Manual linking** để nút "Liên kết Google" chạy | Bạn | `m0-checklist.md` §1 |
| 6 | (Chỉ khi bật lại mã email) Email: mẫu Magic Link có `{{ .Token }}`. Muốn người ngoài team nhận được mã OTP thì cần Custom SMTP (Resend, Brevo…), mà SMTP lại cần tên miền | Bạn | `m0-checklist.md` §2, `backend-config-plan.md` §1.5 |
| 7 | Kiểm tra sau deploy | Claude + bạn | §8 |

Ghi chú:
- **Google ở chế độ Testing:** brain-rizz đã thử thực tế: app chỉ xin `openid`, `email`, `profile` nên **mọi tài khoản Google đều đăng nhập được**, không cần thêm Test users. Điểm trừ: màn chọn tài khoản của Google hiện domain `benfpcvucjkcfsjvuflv.supabase.co` thay vì tên app. Muốn hiện tên và logo phải Publish app, xác minh thương hiệu và có trang chính sách quyền riêng tư.
- **Ai cũng đăng ký được:** link công khai thì ai cũng tạo được tài khoản và dùng hạn mức AI. Hiện chưa có allowlist (`backend-config-plan.md` §1.4). Với beta nhỏ, chỉ gửi link cho người quen; `robots.txt` đã chặn Google index trang.
- **Chưa có tên miền riêng:** phiên đăng nhập và bản PWA đã cài gắn với địa chỉ `aurafit-cxp.pages.dev`. Sau này chuyển sang tên miền riêng thì người dùng phải đăng nhập lại và cài lại app.
- **Có thể đổi tên app:** "AuraFit" trùng tên một hãng đồng hồ nên có thể sẽ đổi. Lúc đó không cần tạo lại project Pages: mua tên miền theo tên mới, gắn vào project (Custom domains, §4), rồi thêm tên miền mới vào Supabase (§7) và Google (Authorized JavaScript origins).
- **CI không chặn deploy:** brain-rizz chỉ deploy server khi CI xanh (`checksPass` trên Render). Cloudflare Pages ở đây build mọi commit lên `main` bất kể CI. GitHub Actions của tài khoản từng bị khoá vì thanh toán (`m0-checklist.md`), nên trước khi push `main` hãy chạy `npm run typecheck && npm run lint && npm test`.
- **Supabase Free** có thể tạm dừng project nếu lâu không có hoạt động (Supabase gửi email báo trước). Khi đã có người dùng hằng ngày thì không đáng lo.

## 1. Repo đã có gì

| File | Vai trò |
|---|---|
| `apps/mobile/public/index.html` | Khung HTML của web (`web.output: "single"` dùng file này; `app/+html.tsx` chỉ dùng cho `static`/`server` nên **không tạo**). Có `viewport-fit=cover`, `theme-color` sáng/tối, thẻ `apple-mobile-web-app-*`, manifest, CSS nền + cột giữa ≤ 480 px trên desktop, chữ "AuraFit" chờ JS tải |
| `apps/mobile/public/manifest.json`, `icons/`, `apple-touch-icon.png` | PWA: `standalone`, nền/theme `#000000`, icon 192/512 + maskable, icon iOS 180 |
| `apps/mobile/public/_headers` | CSP, HSTS, `nosniff`, `Referrer-Policy`, `Permissions-Policy` (camera=self); cache 1 năm `immutable` cho `/_expo/static/*`, `/assets/*`; `no-cache` cho `/` và `/sw.js` |
| `apps/mobile/public/sw.js` + `scripts/build-sw.mjs` | Service worker (offline, bản cập nhật) – xem §10 |
| `apps/mobile/public/_redirects` | Chỉ có ghi chú – xem §5 |
| `apps/mobile/public/robots.txt` | Chặn index (beta kín) |
| `app.json` → `web` | `name`, `shortName`, `lang: "vi"`, `favicon` (Expo tự sinh `favicon.ico`) |
| Script | `npm run build:web` ở gốc repo → trong `apps/mobile`: `zxing:copy` → `expo export -p web` → `sw:build` (gắn phiên bản cho `dist/sw.js`, §10) → `apps/mobile/dist` |

Mọi file trong `public/` được chép nguyên vào `dist/` khi build.

## 2. Tạo project (Git)

Làm giống brain-rizz:

1. Cloudflare Dashboard → **Workers & Pages** → **Create application**.
2. Kéo xuống cuối trang, chọn **"Need to use the legacy Pages workflow? Continue to Pages"**.
3. **Import an existing Git repository** → GitHub → cho Cloudflare đọc repo `aurafit` → chọn repo.

Không chọn "Continue with GitHub" ở đầu trang: đó là luồng Workers chạy `npx wrangler deploy`. Repo không có cấu hình wrangler, và tài liệu này (SPA fallback §5, `_headers` §6) viết cho Pages.

| Mục | Giá trị |
|---|---|
| Project name | `aurafit` → địa chỉ thực tế `aurafit-cxp.pages.dev` (tên đã có người dùng nên Cloudflare thêm hậu tố, chốt lúc tạo project) |
| Production branch | `main` |
| Framework preset | None |
| Build command | `npm run build:web` |
| Build output directory | `apps/mobile/dist` |
| Root directory | **để trống** (gốc repo – để cài đúng npm workspaces từ `package-lock.json` ở gốc) |

**Biến môi trường** (Settings → Variables and Secrets, đặt cho cả Production và Preview):

| Biến | Giá trị |
|---|---|
| `NODE_VERSION` | `22.23.4` (hoặc bản 22.x/24.x mới hơn). Expo SDK 58 cần Node `^22.13` hoặc `^24.3`; CI đang chạy Node 22 |
| `EXPO_PUBLIC_SUPABASE_URL` | `https://benfpcvucjkcfsjvuflv.supabase.co` |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | Khoá **publishable / anon** |
| `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` | Nếu dùng |
| `EXPO_PUBLIC_VAPID_PUBLIC_KEY` | Khoá **công khai** VAPID của thông báo đẩy (87 ký tự, từ `node supabase/scripts/generate-vapid-keys.mjs`). Bỏ trống = bản build không có thông báo đẩy, hộp thư trong app vẫn chạy. Khoá riêng chỉ đặt ở secret của Supabase, không đặt ở đây |

- `EXPO_PUBLIC_*` được **ghép thẳng vào file JS lúc build** → ai cũng đọc được. Chỉ đặt khoá publishable. **Không bao giờ** đặt `service_role` / `sb_secret_…` hay `GEMINI_API_KEY` ở đây.
- Đổi biến xong phải build lại (Deployments → Retry deployment).
- File `apps/mobile/.env` không có trên Cloudflare (đã gitignore) – thiếu biến thì app vẫn mở nhưng báo chưa cấu hình Supabase.

**Tiết kiệm lượt build** (Settings → Build → Build watch paths): Include `apps/mobile/*`, `packages/*`, `package.json`, `package-lock.json`; Exclude `docs/*`, `supabase/*`. Commit chỉ sửa tài liệu sẽ không build.

## 3. Giới hạn gói Free

| Giới hạn | Gói Free | Bản build hiện tại (10/12/2026) |
|---|---|---|
| Lượt build | **500 / tháng**, 1 build một lúc, tối đa 20 phút | ~30 giây trên máy dev |
| Số file mỗi site | **20.000** | 78 file |
| Dung lượng mỗi file | **25 MiB** | Lớn nhất 2,4 MB (`__common-*.js`) |
| Tên miền riêng | 100 / project | – |

Tổng `dist` ~5,5 MB. JS lúc mở trang ~3,6 MB thô ≈ 870 KB gzip / 700 KB brotli (Cloudflare tự nén brotli). Nặng nhất: Reanimated, zod, app code, Supabase – xem rủi ro W4 trong `web-first-plan.md`.

## 4. Preview và tên miền

- **Preview:** mỗi lần push nhánh khác `main` → `https://<hash>.aurafit-cxp.pages.dev` + bí danh theo nhánh `https://<tên-nhánh>.aurafit-cxp.pages.dev` (`feat/abc` → `feat-abc`). Preview tự có `X-Robots-Tag: noindex`. Muốn chỉ mình xem được: Settings → General → bật Cloudflare Access cho preview. Chọn nhánh nào được build preview ở Settings → Build → Branch control.
- Preview dùng **chung project Supabase thật** (hiện chỉ có một) → chỉ thử bằng tài khoản thử.
- **Tên miền riêng:** project → Custom domains → Set up a domain. Tên miền quản lý DNS ở Cloudflare thì tự cấu hình; subdomain ở nơi khác thì thêm CNAME trỏ `aurafit-cxp.pages.dev`; tên miền gốc (apex) cần chuyển DNS về Cloudflare.
- **Chốt tên miền trước beta (rủi ro W5):** phiên đăng nhập nằm trong `localStorage` theo từng origin → đổi tên miền thì người dùng phải cài lại PWA và đăng nhập lại.

## 5. Điều hướng SPA – không cần rule

Pages tự trả `index.html` cho mọi đường dẫn không phải file **khi `dist` không có `404.html` ở gốc**. Vì vậy:

- **Không** thêm `/* /index.html 200` vào `_redirects`: Cloudflare coi là vòng lặp vô hạn (lỗi 10021) và bỏ qua/chặn.
- **Không** đặt `public/404.html` – sẽ tắt chế độ SPA.
- Chunk JS cũ bị thiếu sau khi deploy mới sẽ nhận `index.html`; nhờ `X-Content-Type-Options: nosniff` trình duyệt từ chối chạy nên lỗi rõ ràng (`AsyncRequireError`). App tự tải lại một lần khi gặp lỗi này (§10).

## 6. Header bảo mật – khi nào phải sửa `_headers`

CSP đã kiểm với bản build thật (không cần `unsafe-eval`; React Native Web cần `style-src 'unsafe-inline'`). Phải sửa khi:

| Thay đổi | Sửa |
|---|---|
| Sửa script nội tuyến trong `public/index.html` | Tính lại `sha256-…` trong `script-src` (lệnh ở cuối file) – sai hash thì script bị chặn. Test `src/features/pwa/__tests__/serviceWorker.test.ts` báo lỗi nếu quên. `<meta name="aurafit-build">` do `sw:build` chèn không ảnh hưởng hash |
| Nâng `barcode-detector` / `zxing-wasm` | Không cần sửa CSP: file `.wasm` đã tự host ở `/zxing/<phiên bản>/` (`npm run zxing:copy`, chạy trong `build:web`; thư mục bị git bỏ qua), cache 1 năm theo rule `/zxing/*`. Giữ `'wasm-unsafe-eval'`: trình duyệt cần nó để biên dịch `.wasm` kể cả khi file đến từ chính site. Với `expo start --web` chạy `npm run zxing:copy` một lần |
| Thêm Sentry, analytics, ảnh từ host khác | Thêm đúng host đó vào `connect-src` / `img-src` |
| Preview dùng project Supabase riêng (`aurafit-dev`) | Thêm URL `https://` và `wss://` của project đó |

`HSTS` có `includeSubDomains`: mọi subdomain của tên miền chính phải chạy HTTPS. Header không áp cho Pages Functions (hiện không dùng).

Tính hash script nội tuyến (chạy ở `apps/mobile` sau `npm run build:web`):

```bash
node -e "const h=require('fs').readFileSync('dist/index.html','utf8');for(const m of h.matchAll(/<script>([\s\S]*?)<\/script>/g))console.log('sha256-'+require('crypto').createHash('sha256').update(m[1]).digest('base64'))"
```

## 7. Supabase Auth – URL Configuration

Dashboard → Authentication → URL Configuration (và sửa `supabase/config.toml` cho khớp):

| Mục | Giá trị |
|---|---|
| **Site URL** | `https://aurafit-cxp.pages.dev` (khi có tên miền riêng thì đổi thành `https://<tên-miền>`) |
| **Redirect URLs** | `https://aurafit-cxp.pages.dev/auth/callback` |
| | `https://*.aurafit-cxp.pages.dev/auth/callback` – mọi preview (hash + bí danh nhánh). Chỉ khớp project của mình; **không** dùng `https://*.pages.dev/**` |
| | `http://localhost:8091/**` – máy phát triển (`expo start --web`) |
| | `http://localhost:8092/**` – bản build chạy ở máy (`preview:web`, §10) |
| | Khi có tên miền riêng: thêm `https://<tên-miền>/auth/callback` |
| | Giữ cho native: `aurafit://auth/callback`, `exp://**` |

Thêm các origin trên (không có `/auth/callback`) vào secret `ALLOWED_ORIGINS` khi khoá CORS Edge Function (`backend-config-plan.md` §3).

## 8. Kiểm tra sau deploy

1. `curl -sI https://<tên-miền>/today` → `200`, có `content-security-policy`, `strict-transport-security`; file trong `/_expo/static/` có `cache-control: … immutable`.
2. Mở DevTools → Console: không có lỗi CSP khi đăng nhập OTP, mở Nhật ký, chụp/tải ảnh món, quét mã vạch. (Nếu thấy cảnh báo CSP về `new Function`: đó là zod tự thử xem có được sinh code không, lỗi đã được bắt nên vô hại; tắt hẳn bằng `z.config({ jitless: true })`.)
3. Chrome desktop/Android: biểu tượng "Cài đặt" xuất hiện; Application → Manifest không báo lỗi.
4. iPhone Safari: Chia sẻ → Thêm vào MH chính → mở bản cài: icon, tên "AuraFit", nội dung tràn dưới thanh trạng thái đúng safe area. `black-translucent` cho chữ thanh trạng thái màu trắng – **kiểm tra ở giao diện Sáng** trên máy thật. Một số bản iOS 26 trả `env(safe-area-inset-top)` = 0 trong app cài từ màn hình chính, làm nội dung nằm dưới đồng hồ và pin. App tự bù bằng chiều cao thanh trạng thái theo cỡ máy (`src/features/pwa/safeArea.ts`, gắn ở `app/_layout.tsx`): nút VI/EN ở màn chào mừng phải nằm hẳn dưới pin.
5. `curl -sI https://<tên-miền>/sw.js` → `cache-control: no-cache`, `content-type: application/javascript`; trong file có `const BUILD = "<16 ký tự>"` (không phải `'unversioned'` – nếu thấy thì `sw:build` chưa chạy). DevTools → Application → Service workers: `activated`; Network → Offline → tải lại vẫn mở app (§10).

## 9. Icon

Icon hiện sinh từ `apps/mobile/assets/images/icon.png` – **đây vẫn là icon mẫu của Expo**. Khi có logo thật (PNG vuông 1024, không trong suốt, nội dung chính nằm trong vòng tròn 80 % ở giữa để dùng làm maskable), sinh lại 5 file (chạy ở gốc repo, dùng `jimp-compact` có sẵn trong `node_modules`):

```bash
node -e "const J=require('jimp-compact');J.read('apps/mobile/assets/images/icon.png').then(async i=>{for(const[f,s]of[['icons/icon-192.png',192],['icons/icon-512.png',512],['icons/icon-maskable-192.png',192],['icons/icon-maskable-512.png',512],['apple-touch-icon.png',180]])await i.clone().resize(s,s).writeAsync('apps/mobile/public/'+f)})"
```

Logo bản "any" có góc trong suốt thì làm riêng `icon-192/512`; bản maskable và `apple-touch-icon` phải phủ kín nền.

## 10. Service worker – offline và bản cập nhật (màn 37, 39 · PWA-02/04)

Chỉ chạy ở bản **production web** (`src/features/pwa/serviceWorker.web.ts`). `expo start --web` không đăng ký, và gỡ service worker còn sót từ lần thử bản build trên cùng origin. iOS native không dùng.

**Gắn phiên bản.** `public/sw.js` là khuôn (ES2019, không thư viện). Sau `expo export`, `npm run sw:build` (`scripts/build-sw.mjs [dist]`) ghi vào **`dist/sw.js`** khối giữa `// @inject:start` và `// @inject:end`:

- `BUILD` = 16 ký tự đầu SHA-256 của `index.html` (đã chứa tên có hash của mọi file khởi động) + phần khuôn của `sw.js` → đổi code hay đổi worker là đổi `BUILD`, `sw.js` khác byte → trình duyệt cài worker mới.
- `SHELL` = `/` + script, stylesheet trong `index.html` + font icon `/assets/**/icons/*.woff2` (~1,2 MB, tải lúc cài worker).
- Chèn `<meta name="aurafit-build" content="…">` vào `dist/index.html` – trang so với `BUILD` của worker đang chờ.

Chạy lại nhiều lần cho kết quả như nhau. Thiếu file hay thiếu marker thì script dừng với lỗi (build Cloudflare fail – đúng ý).

**Cache.**

| Request | Cách xử lý |
|---|---|
| Không phải GET, khác origin (Supabase, Google…), `Range` | Không đụng – đi thẳng mạng, không bao giờ cache API |
| Điều hướng (mở / tải lại trang) | Mạng trước (navigation preload). Mất mạng, lỗi 5xx hoặc chậm quá 4 giây → `index.html` của build này từ cache `aurafit-shell-<BUILD>`; Expo Router tự dựng đúng route |
| `/_expo/static/*`, `/assets/*`, `/zxing/*` (tên có hash, bất biến) | Cache trước; chưa có thì tải và lưu vào `aurafit-static` (tối đa 300 file, bỏ file cũ nhất). Không bao giờ lưu `index.html` (fallback SPA), lỗi, redirect, `.map` |
| Còn lại (`manifest.json`, icon, `sw.js`) | Trình duyệt tự xử lý |

- **install:** tải shell vào `aurafit-shell-<BUILD>`, thiếu một file là hỏng cả (trình duyệt thử lại lần sau). Không `skipWaiting`.
- **activate:** xoá `aurafit-shell-*` của build khác, cắt `aurafit-static`, `clients.claim()`. Chunk cũ vẫn ở `aurafit-static` cho tab cũ đến khi bị đẩy ra.
- Lần đầu vào trang, trang gửi `CACHE_URLS` (các chunk đã tải trước khi worker điều khiển) để lần mở offline sau có đủ layout gốc. Màn chưa từng mở thì offline không mở được (chunk chưa có) – banner offline đã nói "xem được những gì đã tải".

**Bản cập nhật (PWA-04).** Trang kiểm tra `sw.js` khi quay lại app (tối đa 30 phút/lần) – PWA đã cài thường được "đánh thức" chứ không tải lại, nên không thể chờ trình duyệt tự kiểm. Worker mới cài xong:

- trang đang chạy đúng build đó (vd. vừa tải lại) → kích hoạt im lặng;
- ngược lại → banner "Có bản cập nhật mới · Để sau / Tải lại". **Tải lại** → `SKIP_WAITING` → `controllerchange` → tab này tải lại **một lần**. Nút bị khoá khi còn thay đổi chưa đồng bộ (hàng đợi nằm trong bộ nhớ, tải lại là mất). Không bao giờ tự tải lại tab khác.

**Chunk mất sau deploy.** Lỗi `AsyncRequireError` (bọc `__loadBundleAsync` của Metro + `unhandledrejection`) → tải lại đúng URL chunk đó (`no-store`): 404 hoặc nhận HTML = trang thuộc deploy cũ → **tự tải lại một lần**, trừ khi đang gõ chữ, đang tập (`useWorkoutStore.active`), còn thay đổi chưa gửi, hoặc đã tự tải lại trong 60 giây qua (`sessionStorage aurafit.pwa.autoReloadAt`, chống vòng lặp) → khi đó banner "Tải lại để mở màn này". Lỗi mạng → bỏ qua (banner offline lo).

**Offline + hàng đợi (PWA-02).** `onlineManager` của TanStack theo sự kiện `online`/`offline`; khi trình duyệt báo có mạng, app thử `HEAD /manifest.json` trước khi tin (wifi "ảo"); request lỗi mạng cũng kích hoạt kiểm tra lại (`src/features/pwa/network.web.ts`). Mutation gọi lúc offline bị TanStack tạm dừng và tự chạy lại khi có mạng; banner đếm "N thay đổi chờ đồng bộ" → "Đang đồng bộ k/N" → "Đã đồng bộ" / "N mục chưa gửi được". Nhãn từng mục lấy từ `meta: { sync: 'meal' | 'water' | 'workout' | 'task' | 'weight' | 'settings' }` trên mutation (không có → "Thay đổi"). Đóng tab khi còn mục chờ → trình duyệt hỏi xác nhận.

**`_headers`:** `/sw.js` có `Cache-Control: no-cache` (luôn kiểm tra lại; đăng ký với `updateViaCache: 'none'`), không nằm trong rule `immutable`. Pages trả `application/javascript` cho `.js`. `worker-src 'self'` đã có trong CSP.

**Thử ở máy.** Pane trình duyệt trong app Claude không đăng ký được service worker (lỗi "unknown error when fetching the script") – thử bằng Chrome/Edge thật:

```bash
npm run build:web                      # ở gốc repo → apps/mobile/dist
npm run preview:web -w @aurafit/mobile # phục vụ dist giống Pages → http://localhost:8092
```

`preview:web` (`apps/mobile/scripts/serve-dist.mjs [dist] [cổng]`) áp `_headers` và trả `index.html` cho mọi đường dẫn không phải file, giống Pages (§5). Server chỉ nghe ở localhost. Bản build dùng `apps/mobile/.env`, nên nó nói chuyện với project Supabase thật. Trong app Claude có sẵn cấu hình `aurafit-web-prod` (`.claude/launch.json`).

DevTools → Application → Service workers / Cache storage; Network → Offline rồi tải lại trang (app vẫn mở). Giả lập deploy mới: build lại (hoặc sửa một dòng chú thích trong `dist/sw.js` rồi chạy lại `node scripts/build-sw.mjs`) → quay lại tab → banner cập nhật. Xoá: Application → Storage → Clear site data.

**Giới hạn:** hàng đợi chỉ trong bộ nhớ (tải lại / đóng tab là mất mục chưa gửi); không có Background Sync (Safari không hỗ trợ); ảnh món và AI cần mạng.
