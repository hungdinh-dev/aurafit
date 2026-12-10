# Trang quản trị (admin web) – nghiên cứu & đề xuất

> Cập nhật: 10/12/2026 · Trạng thái: **đề xuất – chờ xác nhận**.
> Đi kèm `03-design/backend-config-plan.md` (auth, RLS đã có), `03-design/launch-plan.md` (các giai đoạn ra mắt), `04-database/README.md` (quy ước bảng).
> Phần pháp lý là tóm tắt từ nguồn công khai, **không phải tư vấn pháp lý**. Trước beta mở rộng cần luật sư / đơn vị DPO xác nhận.

---

## 0. Tóm tắt

### 0.1 Kết luận

| # | Kết luận | Vì sao |
|---|---|---|
| 1 | **Nghị định 13/2023 đã hết hiệu lực.** Từ 01/01/2026 áp dụng **Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15** + **Nghị định 356/2025/NĐ-CP** (hướng dẫn); xử phạt theo **Nghị định 330/2026/NĐ-CP** (hiệu lực 19/8/2026) | Thiết kế admin phải theo bộ văn bản mới (§0.2) |
| 2 | App xử lý **dữ liệu sức khoẻ = dữ liệu nhạy cảm** → **không được hưởng miễn trừ 5 năm** dành cho doanh nghiệp nhỏ / khởi nghiệp về đánh giá tác động và nhân sự bảo vệ dữ liệu | Cần hồ sơ đánh giá tác động, người/đơn vị phụ trách bảo vệ dữ liệu (DPO) ngay khi có người dùng thật. Admin cần vai trò **DPO** và màn **Yêu cầu quyền riêng tư** có đồng hồ đếm hạn |
| 3 | **Mặc định không ai trong đội đọc được dữ liệu sức khoẻ và ảnh bữa ăn.** Xem dữ liệu của một người phải "mở khoá" có lý do, MFA lại, có hạn, ghi log | Giảm rủi ro rò rỉ nội bộ; đáp ứng yêu cầu kiểm soát chia sẻ nội bộ dữ liệu nhạy cảm |
| 4 | **Không thêm policy RLS cho admin trên bảng sức khoẻ.** Mọi thao tác đụng dữ liệu người dùng đi qua Edge Function `admin-api` (kiểm quyền + ghi audit + che dữ liệu), dùng service role chỉ ở server | Tài khoản admin bị lộ cũng không đọc thẳng được bảng qua PostgREST |
| 5 | Admin dùng **tài khoản riêng + MFA bắt buộc (aal2)**, chạy ở tên miền riêng `admin.<tên-miền>`. Thời hạn phiên admin phải tự làm trong `admin-api`, vì cài đặt phiên của Supabase áp cho **cả project** | Supabase chưa có passkey làm MFA ở bản chính thức (passkey đăng nhập đang beta từ 28/5/2026) |
| 6 | "Giả lập người dùng" làm dạng **"Xem như" chỉ đọc**, cần **mã đồng ý** người dùng tạo trong app, hết hạn 30 phút, có banner và log. Không tự ký JWT thay người dùng | Supabase không có impersonation sẵn; ký JWT hộ cần JWT secret, rủi ro cao |
| 7 | **Story bữa ăn là nội dung do người dùng tạo** → khi lên App Store phải có lọc, báo cáo, chặn người dùng, thông tin liên hệ (Guideline 1.2). Màn **Kiểm duyệt** là bắt buộc trước beta mở rộng | R16 trong `assumptions-risks.md` mới ghi "báo cáo ảnh (sau beta)" |
| 8 | Phân khúc gửi thông báo **không dùng thuộc tính sức khoẻ** (cân nặng, BMI, mục tiêu) cho mục đích marketing | Đồng ý phải tách theo từng mục đích; Apple cấm dùng dữ liệu sức khoẻ cho marketing (5.1.3) |

### 0.2 Căn cứ pháp lý ảnh hưởng trực tiếp tới admin

| Yêu cầu | Nội dung (tóm tắt) | Ảnh hưởng tới admin |
|---|---|---|
| **Văn bản áp dụng (VN)** | Luật 91/2025/QH15 thông qua 26/6/2025, hiệu lực 01/01/2026. NĐ 356/2025/NĐ-CP ban hành 31/12/2025, hiệu lực 01/01/2026, **thay NĐ 13/2023** | Mọi tham chiếu "NĐ 13" trong tài liệu dự án nên đổi sang bộ văn bản mới |
| **Dữ liệu nhạy cảm** | NĐ 356 mở rộng thông tin sức khoẻ thành "tình trạng sức khoẻ", không chỉ hồ sơ bệnh án. Xử lý dữ liệu nhạy cảm cần đồng ý rõ ràng, tách theo mục đích; im lặng không phải là đồng ý | Bảng `consent_records`; màn Người dùng che dữ liệu sức khoẻ mặc định |
| **Miễn trừ DN nhỏ / khởi nghiệp** | Được chọn không làm đánh giá tác động + DPO trong 5 năm, **trừ** khi trực tiếp xử lý dữ liệu nhạy cảm, xử lý dữ liệu của số lượng lớn chủ thể, hoặc kinh doanh dịch vụ xử lý dữ liệu | App này **không** được miễn → cần DPO (nội bộ hoặc thuê ngoài) + hồ sơ đánh giá tác động |
| **Thời hạn yêu cầu của chủ thể** (NĐ 356, theo tóm tắt của EY) | Phản hồi trong **2 ngày làm việc**. Xem / cung cấp / chỉnh sửa: **10 ngày** (15 nếu có bên xử lý). Xoá: **20 ngày** (30). Rút đồng ý / hạn chế / phản đối: **15 ngày** (20). Gia hạn 1 lần | Màn Yêu cầu quyền riêng tư tính hạn tự động, cảnh báo trước hạn |
| **Vi phạm / sự cố** | Thông báo cơ quan chuyên trách (A05 – Bộ Công an) trong **72 giờ** kể từ khi phát hiện; một số loại dữ liệu phải báo cả chủ thể trong 72 giờ; lưu hồ sơ vi phạm **≥ 5 năm** | Sổ sự cố có đồng hồ 72 giờ (§3.14) |
| **Chuyển dữ liệu ra nước ngoài** | Cần hồ sơ đánh giá tác động chuyển dữ liệu xuyên biên giới, gửi A05 | Supabase, Gemini, nhà cung cấp email / push nằm ngoài VN → cần luật sư xác nhận phạm vi |
| **Xử phạt** | Luật: tối đa 3 tỷ đồng (chuyển dữ liệu xuyên biên giới sai: tới 5 % doanh thu năm trước). NĐ 330/2026: ví dụ 30–50 triệu cho xử lý khi chưa có đồng ý, **không lưu nhật ký đồng ý**; 50–70 triệu cho coi im lặng là đồng ý | Nhật ký đồng ý và audit log là bằng chứng tuân thủ |
| **GDPR** (nếu phục vụ người ở EU) | Sức khoẻ là "special category" (Điều 9). Trả lời yêu cầu trong 1 tháng, gia hạn thêm 2 tháng (Điều 12(3)). Quyền xoá (Điều 17), mang dữ liệu đi (Điều 20). Báo cơ quan giám sát trong 72 giờ (Điều 33) | Cùng một quy trình; hạn VN ngắn hơn nên lấy hạn VN làm chuẩn |
| **App Store 5.1.1(v)** | App cho tạo tài khoản phải cho **bắt đầu xoá tài khoản ngay trong app**; không bắt gọi điện / gửi email; nếu xoá cần thời gian thì phải báo người dùng; nhắc rằng gói đăng ký Apple vẫn tính phí tới khi huỷ | Luồng xoá tự phục vụ; admin chỉ theo dõi |
| **App Store 1.2** (nội dung người dùng tạo) | Có cơ chế lọc, báo cáo + phản hồi kịp thời, chặn người dùng, thông tin liên hệ | Màn Kiểm duyệt + bảng `user_blocks` |
| **App Store 5.1.3** | Dữ liệu sức khoẻ (HealthKit, Motion & Fitness…) không được dùng / chia sẻ cho quảng cáo, marketing | Danh sách thuộc tính được phép trong bộ phân khúc |

### 0.3 Phân kỳ – làm gì, khi nào

| Giai đoạn (`launch-plan.md`) | Admin | Lý do |
|---|---|---|
| **Beta kín** (5–10 người) | **Chưa làm admin web.** Dùng Supabase Dashboard + vài SQL view lưu sẵn (KPI, chi phí AI, cron). Làm trước phần nền: `consent_records`, `audit_logs`, `delete-account` (P2), `user_activity_days` | Ít người, chủ dự án tự xử lý; nhưng nhật ký đồng ý phải có từ người dùng thật đầu tiên |
| **Beta mở rộng** (link công khai, 50–200 người) | **A1 – tối thiểu:** đăng nhập admin + MFA, Tổng quan, Người dùng (đã che), Lịch sử đăng nhập, Audit log, Kiểm duyệt, Yêu cầu quyền riêng tư, Theo dõi AI, Sức khoẻ hệ thống | Có người lạ, có story, có yêu cầu quyền riêng tư thật |
| **v1.0 App Store** | **A2:** Thông báo & chiến dịch, Nội dung, Feature flag, Hỗ trợ & phản hồi, Vai trò & quyền đầy đủ | Có đội nhỏ, cần phân quyền thật |
| **v1.x Premium** | **A3:** Gói & thanh toán, A/B, phân tích nâng cao | Lúc đó mới có doanh thu |

---

## 1. Vai trò quản trị & ma trận quyền

### 1.1 Nguyên tắc

- **Ít quyền nhất.** Mỗi vai trò chỉ đủ làm việc của nó. Một người có thể giữ nhiều vai trò; quyền là **hợp** của các vai trò (giống Stripe) → cẩn thận khi cộng dồn.
- **Tách quản lý quyền khỏi quản lý dữ liệu.** Chỉ Owner cấp / thu vai trò, chỉ Owner cấp được vai trò Owner (Stripe tách riêng vai trò "IAM Administrator" và chỉ Super Administrator gán được Super Administrator).
- **Quyền theo thời hạn (JIT).** Vai trò hoặc quyền nhạy cảm có thể có `expires_at`, ví dụ cấp quyền xem dữ liệu sức khoẻ cho 1 ticket trong 30 phút.
- **Đội một người vẫn tách tài khoản.** Chủ dự án dùng tài khoản Owner chỉ để cấp quyền và việc nguy hiểm; việc hằng ngày dùng tài khoản Admin. Tài khoản admin **không phải** tài khoản dùng app của chính mình.
- **Kiểm tra quyền ở server.** Giao diện chỉ ẩn / hiện nút; quyết định cuối cùng nằm ở `admin-api` và RLS.

### 1.2 Vai trò đề xuất

| Mã | Vai trò | Làm gì | Không được làm |
|---|---|---|---|
| `owner` | **Super admin / Chủ sở hữu** | Cấp / thu vai trò, cài đặt xác thực, cài đặt chung, duyệt hành động 2 người | Xem ảnh bữa ăn riêng tư (không ai được) |
| `admin` | **Quản trị vận hành** | Hầu hết thao tác vận hành: người dùng, nội dung, chiến dịch, flag | Cấp vai trò, đổi cài đặt xác thực, xoá tài khoản thay người dùng khi chưa có người thứ hai duyệt |
| `support` | **Hỗ trợ khách hàng** | Xem hồ sơ đã che, phiên & thiết bị, lịch sử đăng nhập; đăng xuất phiên; ticket, ghi chú; "Xem như" khi có mã đồng ý; mở xem dữ liệu sức khoẻ **theo ticket** | Sửa dữ liệu sức khoẻ, xuất dữ liệu, xoá tài khoản |
| `moderator` | **Kiểm duyệt** | Hàng chờ báo cáo; xem ảnh / nội dung **bị báo cáo**; ẩn, gỡ, cảnh cáo, tắt chia sẻ, khoá tạm | Xem nội dung không bị báo cáo |
| `content_editor` | **Biên tập nội dung** | Catalog: bài tập, media (kèm giấy phép – D-041), giáo án mẫu, nhiệm vụ, huy hiệu, lời thoại coach, mẫu thông báo | Mọi dữ liệu người dùng |
| `nutritionist` | **Chuyên gia dinh dưỡng** | Duyệt món & mã vạch người dùng gửi; quản lý dữ liệu món Việt; xem số liệu độ chính xác AI (đã ẩn danh) | Nhật ký ăn của một người cụ thể |
| `analyst` | **Phân tích** | Dashboard tổng hợp, phễu, giữ chân; xuất số liệu **tổng hợp** | Dữ liệu định danh; nhóm < 10 người bị ẩn khi tổng người dùng ≥ 100 |
| `marketer` | **Marketing / CRM** | Mẫu thông báo, phân khúc (thuộc tính được phép), chiến dịch, thống kê | Gửi tới > 1.000 người hoặc toàn bộ khi chưa được duyệt; thuộc tính sức khoẻ |
| `engineer` | **Kỹ sư trực** | Sức khoẻ hệ thống, theo dõi AI, feature flag, chạy lại job | Dữ liệu người dùng (IP bị che một phần) |
| `dpo` | **Phụ trách bảo vệ dữ liệu (DPO)** | Yêu cầu quyền riêng tư, sổ sự cố, xem / xuất audit log, rà soát quyền | Nội dung, chiến dịch |

### 1.3 Ma trận quyền

Ký hiệu: `R` xem · `C` tạo · `U` sửa / thao tác · `D` xoá · `E` xuất · `–` không có quyền.
`r` = chỉ xem bản **đã che** · `!` = phải ghi **lý do** + log, mở trong thời hạn ngắn · `²` = **MFA lại** (step-up) · `⁴` = cần **người thứ hai duyệt**.
Cột: OW owner · AD admin · SP support · MO moderator · CT content · NU nutritionist · AN analyst · MK marketer · EN engineer · DP dpo.

| # | Tài nguyên | OW | AD | SP | MO | CT | NU | AN | MK | EN | DP |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Tổng quan & KPI (tổng hợp) | R E | R E | R | R | – | R | R E | R | R | R |
| 2 | Danh sách & hồ sơ cơ bản người dùng | r R!² U² | r R! U | r R! | r | – | – | – | – | r | r R! |
| 3 | Dữ liệu sức khoẻ của một người (bữa, món, cân nặng, ngủ, tập, mục tiêu) | R!² | R!² | R!² (theo ticket) | – | – | – | – | – | – | R!² E²⁴ |
| 4 | **Ảnh bữa ăn / ảnh task riêng tư** | – | – | – | – | – | – | – | – | – | – |
| 5 | Phiên, thiết bị, lịch sử đăng nhập của một người | R | R | R | – | – | – | – | – | r | R |
| 6 | Đăng xuất mọi thiết bị | U | U | U | – | – | – | – | – | – | – |
| 7 | Khoá / mở khoá tài khoản | U² | U² (> 7 ngày: ⁴) | – | U (khoá tạm ≤ 7 ngày theo báo cáo) | – | – | – | – | – | – |
| 8 | Đổi email đăng nhập, gỡ MFA của người dùng | U²⁴ | U²⁴ | – | – | – | – | – | – | – | – |
| 9 | Xoá tài khoản thay người dùng | D²⁴ | D²⁴ | – | – | – | – | – | – | – | D²⁴ |
| 10 | "Xem như" người dùng (chỉ đọc, cần mã đồng ý) | R!² | R!² | R!² | – | – | – | – | – | R!² | – |
| 11 | Ghi chú hỗ trợ | R C U | R C U | R C U | R | – | – | – | – | – | R |
| 12 | Quản trị viên, vai trò & quyền | R C U D²(⁴ khi cấp owner) | R | – | – | – | – | – | – | – | R |
| 13 | Cài đặt xác thực & bảo mật | R U² | R | – | – | – | – | – | – | R | R |
| 14 | Audit log | R E² | R | R (của mình) | R (của mình) | R (của mình) | R (của mình) | – | R (của mình) | R (của mình) | R E² |
| 15 | Lịch sử đăng nhập toàn hệ thống & cảnh báo | R E² | R | R (theo người) | – | – | – | – | – | r | R |
| 16 | Mẫu thông báo | R C U D | R C U D | R | – | R C U | – | R | R C U D | R | R |
| 17 | Chiến dịch & phân khúc | R C U D | R C U D | R | – | – | – | R | R C U; gửi lớn ⁴ | R | R |
| 18 | Báo cáo & kiểm duyệt (gồm ảnh **bị báo cáo**) | R U | R U | R | R U | – | – | – | – | – | R |
| 19 | Catalog: bài tập, media, giáo án mẫu, nhiệm vụ, huy hiệu, lời thoại | R C U D² | R C U D | R | – | R C U D | R | R | R | R | – |
| 20 | Món & mã vạch người dùng gửi | R U D | R U D | R | R | R | R U D | R | – | R | – |
| 21 | Theo dõi AI | R E | R E | R (theo người) | – | – | R (độ chính xác) | R E | – | R E | – |
| 22 | Feature flag & cấu hình từ xa | R C U D² | R C U | R | – | – | – | R | R | R C U (prod: ²) | – |
| 23 | Gói Premium & thanh toán | R U² E | R U (cấp khuyến mại) | R | – | – | – | R (tổng hợp) | R (tổng hợp) | – | – |
| 24 | Yêu cầu quyền riêng tư | R U | R | R C (tạo thay khi nhận qua email) | – | – | – | – | – | – | R C U E² |
| 25 | Sổ sự cố / vi phạm dữ liệu | R C U | R C | – | – | – | – | – | – | R C | R C U E |
| 26 | Hỗ trợ & phản hồi (ticket) | R U | R U | R C U | R | – | R (phản hồi AI) | R (tổng hợp) | – | R | R |
| 27 | Sức khoẻ hệ thống | R | R | – | – | – | – | – | – | R U² | – |
| 28 | Cài đặt chung | R U² | R | – | – | – | – | – | – | R | R |

### 1.4 Hành động nhạy cảm

| Hành động | Điều kiện | Ghi chú |
|---|---|---|
| Mở xem dữ liệu sức khoẻ của 1 người | Lý do + mã liên kết (ticket / yêu cầu quyền riêng tư / báo cáo); MFA trong 5 phút; hiệu lực 30 phút, chỉ 1 người, chỉ nhóm dữ liệu đã chọn | Mỗi màn được mở ghi 1 dòng audit |
| "Xem như" người dùng | Mã đồng ý 6 số người dùng tạo trong app (§2.4) | Chỉ đọc; banner đỏ; tự hết hạn |
| Khoá tài khoản | Lý do + thời hạn; > 7 ngày hoặc vĩnh viễn cần người thứ hai | Báo người dùng qua email, trừ khi lộ thông tin điều tra |
| Đổi email đăng nhập / gỡ MFA | Xác minh danh tính (OTP tới email cũ hoặc giấy tờ theo quy trình), người thứ hai duyệt | Đây là đường chiếm tài khoản phổ biến; gửi thông báo tới email **cũ** |
| Xoá tài khoản thay người dùng | Chỉ khi có `privacy_request` đã xác minh; người thứ hai duyệt; gõ lại username | Người dùng tự xoá trong app thì không cần admin |
| Xuất dữ liệu cá nhân | Chỉ trả cho chính chủ thể qua `privacy_request`; file chỉ ở Storage, link ký hạn 7 ngày | Admin không tải về máy |
| Xuất CSV | Chỉ số liệu tổng hợp; tối đa 10.000 dòng; ghi `export.requested` / `export.downloaded` (giống Vercel) | Không có cột định danh |
| Cấp / thu vai trò | Chỉ Owner, MFA lại; cấp vai trò `owner` cần Owner thứ hai | Gửi email cho người được cấp |
| Chiến dịch tới > 1.000 người hoặc "tất cả" | Gửi thử nhóm nội bộ trước; người thứ hai duyệt | |
| Flag trên prod lên 100 %, đổi hạn mức / model AI | MFA lại + lý do | Có nút quay lại bản trước |
| Chạy lại cron / job | Engineer, MFA lại, lý do | `close-day` chạy lại có thể cộng điểm 2 lần → job phải idempotent |

**Khi đội chỉ có một người** (chưa có "người thứ hai"): thay bằng **thời gian chờ 24 giờ** + email cảnh báo tới hộp thư dự phòng của chủ dự án, có nút huỷ. Không bỏ hẳn bước này.

---

## 2. Xác thực cho admin

### 2.1 Đề xuất

| Mục | Đề xuất | Ghi chú |
|---|---|---|
| **Tài khoản** | Email công việc riêng (`ten@<tên-miền>`), tách khỏi tài khoản dùng app | Nếu dùng chung, JWT trong app người dùng sẽ mang claim admin → lỗi XSS ở app thường thành lỗi chiếm quyền admin |
| **Ai là admin** | Bảng `admin_users` + `admin_user_roles` là nguồn sự thật. Có tài khoản trong `auth.users` mà không có dòng ở đây thì không vào được admin | Không có trang "đăng ký admin". Owner mời bằng email |
| **Cách đăng nhập** | Google (nếu dùng Google Workspace cho tên miền) hoặc email OTP như app | Hook "Before User Created" đã lên kế hoạch (P5) vẫn chặn người lạ |
| **MFA** | **Bắt buộc aal2** (TOTP) trước khi bất kỳ quyền nào có hiệu lực. RLS dùng policy `as restrictive` kiểm `aal = 'aal2'`; `admin-api` kiểm lại | Supabase hỗ trợ MFA bằng TOTP và điện thoại. Lần đầu đăng nhập phải đăng ký MFA |
| **Passkey / khoá cứng** | Theo dõi: Supabase mở **passkey đăng nhập (beta, 28/5/2026)**; WebAuthn làm yếu tố thứ hai mới ở dạng thử nghiệm trong SDK. Khi lên bản chính thức → bắt buộc cho Owner | NIST SP 800-63B-4: ở AAL2 phải **cung cấp** ít nhất một lựa chọn chống phishing |
| **Thời hạn phiên admin** | Không thao tác **30 phút** → khoá màn, yêu cầu MFA lại; tối đa **12 giờ** → đăng nhập lại | NIST 800-63B-4: AAL2 ≤ 24 giờ / không thao tác ≤ 1 giờ; AAL3 ≤ 12 giờ / ≤ 15 phút. Chọn mức giữa vì admin có quyền cao |
| **Làm thời hạn ở đâu** | Trong `admin-api` + bảng `admin_sessions` (`last_seen_at`). **Không** dùng "Time-box / Inactivity timeout" của Supabase | Hai cài đặt đó (gói Pro) áp cho **mọi người dùng** của project; đặt 30 phút sẽ làm người dùng app bị đăng xuất liên tục |
| **MFA lại (step-up)** | Hành động `²` yêu cầu lần xác minh MFA gần nhất ≤ 5 phút. Đọc thời điểm trong claim `amr` của JWT | `amr` ghi cách và lúc xác thực |
| **Giới hạn IP (tuỳ chọn)** | Cách 1: **Cloudflare Access** đứng trước `admin.<tên-miền>` (gói miễn phí tới 50 người, kiểm tra lúc làm). Cách 2: `admin_users.allowed_ips` kiểm trong `admin-api` | Không bật ở beta: IP mạng di động hay đổi. Bật khi có người ngoài đội lõi |
| **Cảnh báo** | Email cho Owner khi: admin đăng nhập từ thiết bị / quốc gia mới, MFA thất bại ≥ 3 lần, có vai trò mới, có người dùng tài khoản break-glass | |
| **Thu hồi quyền** | Gỡ vai trò → `admin-api` từ chối **ngay** vì đọc bảng sống; đồng thời đăng xuất mọi phiên của admin đó | Claim trong JWT chỉ cập nhật khi làm mới token (tối đa 1 giờ) → **không tin claim** cho quyết định cuối |
| **Break-glass** | 1 tài khoản Owner dự phòng, MFA riêng, cất kỹ; mỗi lần dùng gửi cảnh báo | Dùng khi mất quyền truy cập tài khoản chính |
| **Rà soát** | Mỗi quý: Owner + DPO xác nhận từng admin còn cần quyền; nghỉ việc → thu hồi trong ngày | Ghi kết quả rà soát vào audit |

### 2.2 Bảo vệ ứng dụng admin

- Tên miền riêng `admin.<tên-miền>`, project Vercel riêng. `noindex`, không có link từ app / web công khai.
- CSP chặt như app (§4 `backend-config-plan.md`), thêm `frame-ancestors 'none'`. Không nhúng script bên thứ ba (chat, analytics) trong admin.
- `ALLOWED_ORIGINS` của `admin-api` **chỉ** chứa origin admin (và localhost khi phát triển). Edge Function của app không nhận origin admin.
- Thanh trên cùng luôn hiện **môi trường** (`PROD` màu đỏ / `DEV`) – tránh thao tác nhầm khi đã có project `aurafit-dev`.

### 2.3 Chống tấn công đăng nhập (cho cả người dùng)

Tham khảo 4 lớp của Auth0: phát hiện bot, chặn IP thử nhiều tài khoản, chặn thử nhiều lần vào một tài khoản, chặn mật khẩu đã lộ. App dùng OTP nên chỉ cần 3 lớp đầu:

| Lớp | Cách làm với Supabase |
|---|---|
| Bot | CAPTCHA Turnstile cho đăng ký và gửi OTP (đã có trong kế hoạch beta mở rộng) |
| Rate limit | Authentication → Rate Limits (email/giờ, xác minh OTP, làm mới token) |
| Phát hiện bất thường | Quy tắc trên `auth_events` (§3.6) → cảnh báo + thao tác tay. Hook "MFA / Password Verification Attempt" chỉ có ở gói Teams / Enterprise |

### 2.4 "Xem như" người dùng (impersonation an toàn)

Mẫu tham khảo: Clerk tạo "actor token", phiên giả lập mang claim `act` (ai đang giả lập), mặc định hết hạn sau 10 phút không thao tác và tối đa 30 phút; app phải tự chặn hành động khi thấy `act`.

Đề xuất cho app này – **chỉ đọc, không đăng nhập thay**:

1. Người dùng mở **Tài khoản & bảo mật → Hỗ trợ → Tạo mã hỗ trợ**: app gọi `create_support_code()` → mã 6 số, hiệu lực 15 phút, ghi rõ "Đội hỗ trợ sẽ xem được: … trong 30 phút".
2. Support nhập mã ở màn chi tiết người dùng + lý do + MFA lại.
3. `admin-api` mở phiên "Xem như" 30 phút (không thao tác 10 phút thì đóng). Server dựng lại các màn **chỉ đọc** từ dữ liệu thật bằng service role; mọi nút ghi bị tắt.
4. Banner đỏ cố định: "Đang xem như @username – chỉ đọc – còn 24:10 – Thoát".
5. Mỗi màn được mở ghi 1 dòng `audit_logs` (`impersonation.view`, tên màn).
6. Kết thúc → gửi thông báo trong app cho người dùng: "Đội hỗ trợ đã xem tài khoản của bạn từ 10:02 đến 10:20". Người dùng xem lại trong **Lịch sử truy cập của đội hỗ trợ**.
7. Ảnh bữa ăn **vẫn không hiện** trong chế độ này, trừ khi người dùng tick riêng "Cho xem ảnh" khi tạo mã.

Không làm: tự ký JWT cho người dùng (cần JWT secret, phá vỡ giả định "chỉ chính chủ có token").

---

## 3. Danh sách màn admin (IA)

### 3.0 Khung chung

**Thanh bên (nhóm theo việc):**

| Nhóm | Màn |
|---|---|
| — | Tổng quan |
| Người dùng | Người dùng · Lịch sử đăng nhập · Hỗ trợ & phản hồi |
| An toàn | Kiểm duyệt · Yêu cầu quyền riêng tư (+ Sổ sự cố) · Audit log |
| Nội dung | Bài tập & media · Giáo án mẫu · Nhiệm vụ & huy hiệu · Lời thoại coach · Món & mã vạch gửi lên · (sau) Công thức & thực đơn mẫu |
| Tăng trưởng | Thông báo & chiến dịch · Feature flag & cấu hình · Gói Premium & thanh toán |
| Vận hành | Theo dõi AI · Sức khoẻ hệ thống |
| Quản trị | Vai trò & quyền · Cài đặt xác thực · Cài đặt chung |

Menu chỉ hiện màn người đó có quyền `R`.

**Quy ước dùng chung:**

| Thành phần | Quy ước |
|---|---|
| Tìm kiếm toàn cục (`⌘K`) | Tìm người dùng theo **user id, email đầy đủ hoặc username chính xác** – không tìm theo một phần email (tránh dò danh sách). Mỗi lần tìm ghi audit |
| Bảng | Phân trang ở server, bộ lọc lưu được, chọn cột, sắp xếp, mật độ dòng gọn. Cột thời gian hiện giờ VN + tooltip UTC |
| Trang chi tiết | Kiểu Stripe: đầu trang (tên, trạng thái, nút hành động) → các tab → **dòng thời gian** bên phải (sự kiện + hành động admin theo thứ tự) |
| Hộp xác nhận | Nói rõ hậu quả; hành động `⁴`/xoá: gõ lại tên đối tượng; ô **lý do** bắt buộc khi có `!` |
| Trạng thái chung | Đang tải: khung xương. Lỗi mạng: thông báo + "Thử lại" + mã `request_id`. 403: "Bạn chưa có quyền X – liên hệ Owner", không lộ dữ liệu. Dữ liệu cũ: "Cập nhật lúc 10:05" |
| Ngôn ngữ, giao diện | Tiếng Việt / Anh. Ưu tiên máy tính ≥ 1280 px, giao diện phẳng, nhiều thông tin; giữ màu nhấn bạc hà cho đồng bộ thương hiệu (không cần Liquid Glass) |

### 3.1 Tổng quan – `/`

**Mục đích:** nhìn một trang biết app có khoẻ không: người dùng, thói quen ghi bữa, chi phí AI, việc đang chờ.

| Phần | Nội dung |
|---|---|
| Bộ lọc | Khoảng thời gian (7 / 30 / 90 ngày, tuỳ chọn), nền tảng (web, PWA, iOS), ngôn ngữ, nhóm đăng ký (tuần) |
| Thẻ KPI | DAU / WAU / MAU, DAU÷MAU (độ "dính"); người dùng mới; **bữa ghi / người hoạt động / ngày**; **% người hoạt động ghi ≥ 2 bữa/ngày** (điều kiện qua beta kín: ≥ 70 %); số ngày dùng / tuần; chi phí AI hôm nay / 30 ngày / mỗi người hoạt động; % gọi AI lỗi; số lần chạm hạn mức |
| Biểu đồ | Đường DAU; bảng **giữ chân theo nhóm** D1 / D7 / D30 (kiểu PostHog: sự kiện bắt đầu = đăng ký, sự kiện quay lại = có hoạt động); cột chồng **cách ghi món** (ảnh AI, chữ AI, Món của tôi, Gần đây, mã vạch) – theo dõi tỷ lệ 0 AI; phễu onboarding (mở app → OTP → hồ sơ → mục tiêu → bữa đầu tiên) |
| Việc đang chờ | Báo cáo mở (quá hạn tô đỏ), yêu cầu quyền riêng tư sắp hạn, ticket chưa trả lời, cảnh báo đăng nhập, job lỗi |
| Hành động | Xuất CSV số liệu tổng hợp; bấm vào thẻ để đi tới màn chi tiết |
| Rỗng / lỗi | < 7 ngày dữ liệu: "Chưa đủ dữ liệu để tính giữ chân". View tổng hợp lỗi: hiện số liệu lần trước + nhãn "cũ" |
| Định nghĩa | **Người hoạt động** = có ít nhất 1 dòng `user_activity_days` trong ngày (mở app hoặc ghi bất kỳ). Ngày theo `local_date` của người dùng. Số liệu tính từ DB, **không gửi giá trị sức khoẻ sang công cụ phân tích bên ngoài** |

### 3.2 Người dùng – `/users`

**Mục đích:** tìm và xử lý một tài khoản; nhìn tổng thể không cần thấy dữ liệu sức khoẻ.

| Phần | Nội dung |
|---|---|
| Bộ lọc | Trạng thái (hoạt động, khoá tạm, khoá, chờ xoá), gói, nền tảng, ngày đăng ký, hoạt động gần nhất, có cờ (báo cáo, gian lận AI, chạm hạn mức nhiều), đã xong onboarding, ngôn ngữ |
| Bảng | Avatar chữ cái · username · email **đã che** (`h***@gmail.com`) · ngày đăng ký · hoạt động gần nhất · nền tảng · gói · trạng thái · cờ · lượt AI hôm nay / hạn mức. **Không** có cân nặng, mục tiêu, bữa ăn |
| Hàng loạt | Gắn / gỡ cờ; thêm vào phân khúc thử nghiệm (ví dụ nhóm beta tính năng). Không có xoá / khoá hàng loạt |
| Rỗng / lỗi | Không tìm thấy: gợi ý tìm bằng email đầy đủ hoặc user id |

### 3.3 Chi tiết người dùng – `/users/:id`

| Tab | Nội dung |
|---|---|
| **Tổng quan** | Hồ sơ cơ bản đã che (username, tên hiển thị, ngôn ngữ, múi giờ, ngày tạo, nhân vật Kai/Mira); gói & hạn; trạng thái; cờ; hạn mức AI; nút "Hiện email đầy đủ" (`!`) |
| **Hoạt động** | Lịch dạng heatmap: ngày có hoạt động; **số** bữa ghi / ngày, số buổi tập, số lần ghi sức khoẻ – chỉ đếm, không giá trị; streak hiện tại |
| **Dữ liệu sức khoẻ** | Mặc định khoá. Nút "Mở xem có lý do" (§5.3) → chọn nhóm (bữa ăn, cân nặng, giấc ngủ, buổi tập, mục tiêu), nhập mã ticket, MFA lại → xem 30 phút, có watermark tên admin + giờ |
| **Phiên & thiết bị** | Từ `auth.sessions`: trình duyệt / hệ điều hành, IP (che một phần), vị trí ước lượng, tạo lúc, làm mới gần nhất, mức aal. Nút **Đăng xuất phiên này / mọi thiết bị** |
| **Lịch sử đăng nhập** | 90 ngày `auth_events` của người này; thành công / thất bại; cờ rủi ro |
| **AI** | Lượt gọi theo ngày, loại, lỗi, chạm hạn mức, chi phí; **không** hiện ảnh hay nội dung prompt |
| **Thông báo** | Đã gửi / mở / bị chặn (giờ yên lặng, giới hạn tần suất, đã tắt); cài đặt nhận thông báo |
| **Bạn bè & an toàn** | Số bạn; báo cáo **nhận** và **gửi**; danh sách chặn (chỉ đếm); hành động kiểm duyệt đã áp |
| **Hỗ trợ** | Ticket; **ghi chú hỗ trợ** (không ghi dữ liệu sức khoẻ vào ghi chú – có cảnh báo khi gõ số kg, kcal) |
| **Quyền riêng tư** | Lịch sử đồng ý theo mục đích + phiên bản chính sách; yêu cầu quyền riêng tư; lịch sử truy cập của admin vào tài khoản này |
| **Audit** | Mọi hành động admin trên người này |
| Hành động | Đăng xuất mọi thiết bị · Khoá tạm (thời hạn + lý do; dùng `ban_duration` của Supabase Admin API) / Mở khoá · Tắt chia sẻ story · Đặt lại hạn mức AI hôm nay / cấp thêm tạm thời · Gỡ MFA (`²⁴`) · Đổi email (`²⁴`) · Cấp Premium khuyến mại · "Xem như" (cần mã) · Tạo yêu cầu quyền riêng tư thay · Xoá tài khoản (`²⁴`, chỉ khi có yêu cầu đã xác minh) |
| Rỗng / lỗi | Người dùng đã xoá: chỉ còn dòng trong audit với `subject_user_id`, trang hiện "Tài khoản đã xoá ngày …" |

### 3.4 Vai trò & quyền – `/roles`

| Phần | Nội dung |
|---|---|
| Danh sách admin | Tên · email · vai trò (nhãn) · MFA (đã bật / chưa) · đăng nhập gần nhất · IP / quốc gia gần nhất · chính sách IP · trạng thái · hạn vai trò |
| Hành động | Mời admin (email + vai trò + hạn); sửa vai trò; tạm khoá; thu hồi + đăng xuất mọi phiên. Tất cả `²`; cấp `owner` cần `⁴` |
| Danh mục vai trò | Lưới vai trò × quyền (chỉ đọc với vai trò hệ thống). Vai trò tuỳ chỉnh để sau v1 |
| Hàng chờ duyệt | Các yêu cầu `⁴` đang chờ: ai xin, hành động gì, lý do, hết hạn sau 24 giờ |
| Rà soát quý | Danh sách cần xác nhận "vẫn cần quyền"; quá hạn 14 ngày → tự tạm khoá |
| Rỗng / lỗi | Chỉ có 1 Owner: cảnh báo "Nên có tài khoản break-glass" |

### 3.5 Cài đặt xác thực – `/settings/auth`

**Nguyên tắc:** cấu hình Supabase Auth đổi ở Dashboard hoặc `supabase/config.toml` qua PR. Admin **không giữ token Management API** của Supabase (token này quyền quá rộng).

| Phần | Nội dung |
|---|---|
| Chỉ xem (từ `config.toml` bản đã deploy) | Nhà cung cấp bật (email OTP, Google, Apple sau); độ dài & hạn OTP (6 số, 10 phút); JWT 1 giờ; xoay refresh token; rate limit; CAPTCHA; người gửi SMTP; Site URL / Redirect URLs. Nút "Mở Supabase Dashboard" |
| Sửa được trong admin (dữ liệu của app) | Chế độ đăng ký: danh sách cho phép / mã mời / mở; quản lý `beta_allowlist` (nhập CSV); tên miền email bị chặn (email dùng một lần); chính sách phiên admin (không thao tác, tối đa, cửa sổ step-up); bật / tắt kiểm IP admin; cho người dùng tự bật MFA |
| Kiểm tra lệch | So sánh cấu hình thực tế với `config.toml` khi deploy; lệch → cảnh báo ở Sức khoẻ hệ thống |
| Rỗng / lỗi | Không đọc được bản cấu hình: "Chưa có bản ghi cấu hình từ lần deploy gần nhất" |

### 3.6 Lịch sử đăng nhập toàn hệ thống – `/auth-events`

**Nguồn dữ liệu (lưu ý):** audit log của Supabase Auth ghi đăng ký, đăng nhập, đăng xuất, làm mới token, MFA…, nhưng **cột IP thường trống** với đăng nhập / đăng xuất; IP của phiên nằm ở `auth.sessions`. Vì vậy cần bảng riêng `auth_events` gom từ: (1) `auth.audit_log_entries` (bật "ghi audit log vào database"); (2) `auth.sessions` (IP, user agent); (3) sự kiện thất bại do client báo qua Edge Function `auth-event` (lấy IP từ header của request, có rate limit). Thất bại OTP có thể **không đầy đủ** – kiểm tra Log Explorer của Supabase lúc làm.

| Phần | Nội dung |
|---|---|
| Bộ lọc | Thời gian, kết quả (thành công / thất bại), loại (gửi OTP, nhập OTP, Google, đăng xuất, làm mới token bị dùng lại, MFA, đăng nhập admin), quốc gia, IP / dải IP, người dùng, cờ rủi ro |
| Bảng | Thời gian · người dùng (đã che) · sự kiện · kết quả + lý do lỗi · IP (che octet cuối với người không phải Owner/DPO) · quốc gia / thành phố **ước lượng** · thiết bị (trình duyệt + hệ điều hành) · cờ |
| Biểu đồ | Thất bại theo giờ; top IP thất bại; số OTP gửi / giờ so với hạn mức SMTP |
| Cảnh báo bất thường (khởi điểm, chỉnh sau) | ≥ 5 OTP sai / email / 15 phút · ≥ 20 yêu cầu OTP / IP / giờ · ≥ 3 tài khoản mới / IP / giờ · quốc gia mới so với 30 ngày trước · "di chuyển bất khả thi" (> 900 km/h giữa hai lần đăng nhập) · refresh token bị dùng lại (Supabase tự thu hồi phiên – vẫn ghi lại) · admin đăng nhập từ thiết bị mới |
| Hành động | Đăng xuất người dùng; khoá tạm; thêm IP vào danh sách chặn (Cloudflare / ứng dụng); đánh dấu "đã xem" cảnh báo |
| Vị trí | Tra GeoIP (ví dụ GeoLite2). Chỉ chính xác mức quốc gia / thành phố, sai số có thể tới hàng trăm km; giấy phép GeoLite có điều kiện (cập nhật, ghi nguồn) – kiểm tra trước khi dùng thương mại |
| Rỗng / lỗi | "Không có sự kiện trong khoảng này"; nếu job gom dữ liệu trễ > 15 phút: nhãn cảnh báo |

### 3.7 Nhật ký hoạt động / Audit log – `/audit`

Mẫu tham khảo: Vercel ghi người làm, hành động, IP, user agent, request id, **trạng thái trước / sau**, và ghi cả việc xuất audit log; Linear ghi IP + quốc gia, giữ 90 ngày, lọc ẩn sự kiện tạo phiên.

| Phần | Nội dung |
|---|---|
| Bộ lọc | Thời gian, người làm (admin / hệ thống / người dùng), vai trò, hành động (`user.ban`, `health.reveal`, `flag.update`, `campaign.send`…), loại đối tượng, người dùng liên quan, kết quả (thành công / bị từ chối / lỗi), "chỉ truy cập dữ liệu nhạy cảm" |
| Bảng | Thời gian · người làm · vai trò · hành động · đối tượng · người dùng liên quan · lý do · kết quả · IP |
| Chi tiết | Diff trước / sau (trường nhạy cảm đã che), `request_id`, ticket liên kết, phiên "Xem như" liên quan |
| Toàn vẹn | Nhãn "Chuỗi băm hợp lệ đến 10/12 09:00" (§4.3); lỗi → cảnh báo đỏ cho Owner + DPO |
| Hành động | Xuất CSV (Owner, DPO, `²`) – chính việc xuất cũng được ghi. Bản tin tuần gửi Owner + DPO: số lần mở dữ liệu nhạy cảm, hành động `⁴`, quyền bị từ chối |
| Rỗng / lỗi | Vai trò thường chỉ thấy hành động của chính mình |

### 3.8 Thông báo & chiến dịch – `/notifications`

| Phần | Nội dung |
|---|---|
| Kênh | **Push**: Web Push cho PWA (iPhone cần iOS 16.4+ và đã "Thêm vào màn hình chính"; xin quyền phải từ thao tác của người dùng) – W4 trong kế hoạch; APNs khi có app native. **Trong app**: thẻ / hộp thư trong app. **Email**: qua SMTP riêng |
| Mẫu | Mã mẫu · kênh · vi / en · tiêu đề, nội dung, biến (`{{name}}`, `{{streak}}`) · xem trước theo thiết bị · phiên bản · trạng thái (nháp / đã duyệt). Giọng văn theo `coach_settings.voice` khi là nhắc của coach |
| Phân khúc | Trình dựng quy tắc trên **thuộc tính được phép**: ngôn ngữ, múi giờ, nền tảng, gói, ngày đăng ký, hoạt động gần nhất, đã xong onboarding, đã bật push, đã đồng ý nhận marketing. **Không** có cân nặng, BMI, mục tiêu giảm cân, dữ liệu bữa ăn. Hiện số người ước tính |
| Lịch | Gửi ngay · đặt giờ · **theo giờ địa phương** của người dùng · lặp · theo sự kiện (ví dụ 3 ngày không mở app). Theo `coach_settings.quiet_start/end` (**giờ yên lặng**) và `work_start/end` (D-034) – đã có cột |
| Giới hạn tần suất | Ví dụ ≤ 1 chiến dịch / ngày, ≤ 3 / tuần / người, **tính chung với nhắc của coach**. Vượt giới hạn → bỏ, không xếp hàng (giống OneSignal); có cờ "bỏ qua giới hạn" cho thông báo bảo mật |
| A/B | 2–4 biến thể + **nhóm đối chứng** (không gửi, ví dụ 10 %); chỉ số: mở / bấm, quay lại D1 / D7, ghi bữa trong 24 giờ |
| Bảng chiến dịch | Tên · kênh · phân khúc · lịch · trạng thái (nháp, chờ duyệt, đã lên lịch, đang gửi, xong, huỷ) · đã gửi · bị chặn (giờ yên lặng / giới hạn / tắt) · mở % · người tạo / duyệt |
| Hành động | Gửi thử cho nhóm nội bộ; xin duyệt (`⁴` khi > 1.000 người hoặc "tất cả"); tạm dừng; huỷ; nhân bản |
| Rỗng / lỗi | Phân khúc 0 người: chặn gửi. Push lỗi khoá VAPID / subscription hết hạn: đếm riêng, tự dọn subscription hỏng |
| Quy tắc | Marketing chỉ gửi người đã đồng ý; thông báo hệ thống (bảo mật, quyền riêng tư) luôn gửi nhưng không chứa dữ liệu sức khoẻ trong nội dung push (hiện trên màn khoá) |

### 3.9 Nội dung – `/content/*`

| Màn | Bảng & trường chính | Quy tắc |
|---|---|---|
| **Bài tập & media** | Tên vi / en, nhóm cơ, phần cơ + hệ số, dụng cụ, loại, nghỉ mặc định, hướng dẫn; media: file, `source`, `license` | **Không xuất bản** khi thiếu `source` + `license` (D-041). Media tải về Storage của mình |
| **Giáo án mẫu** | 7 mẫu (WRK-20): buổi, bài, set / rep / RIR, lịch xoay vòng | Sửa mẫu không ảnh hưởng giáo án người dùng đã tạo; hiện "đang dùng bởi N người" |
| **Nhiệm vụ & huy hiệu** | `task_templates`, mẫu quest, `badges`: điều kiện (JSON), phần thưởng XP, ảnh | Đổi điều kiện huy hiệu không thu hồi huy hiệu đã trao |
| **Lời thoại coach** | Nhân vật (Kai / Mira / cả hai), giọng (`bestie`, `coach`, `drama`), ngôn ngữ, ngữ cảnh kích hoạt, điều kiện, trọng số | Xem trước trong khung chat giả; bản nháp → duyệt → xuất bản, có phiên bản để quay lại |
| **Món & mã vạch gửi lên** | Hàng chờ: tên, thương hiệu, mã vạch, dinh dưỡng / 100 g, ảnh nhãn dinh dưỡng (người dùng chủ động gửi), người gửi (đã che), trùng với sản phẩm nào | Nutritionist duyệt / sửa / gộp / từ chối; khi duyệt ghi vào `barcode_products` với `source = 'user'` |
| **Công thức & thực đơn mẫu** | Chưa có trong schema / FEATURES | Để sau, khi có tính năng |

Chung: bộ lọc theo trạng thái (nháp, chờ duyệt, đã xuất bản, đã ẩn), người sửa cuối; hàng loạt: xuất bản, ẩn, gắn thẻ; rỗng: "Chưa có mục nào – Tạo mới"; lỗi validate hiện ngay dưới trường.

### 3.10 Kiểm duyệt – `/moderation`

| Phần | Nội dung |
|---|---|
| Nguồn báo cáo | Story bữa ăn, ảnh trong story, username / tên hiển thị, (sau) bình luận. Người dùng bấm "Báo cáo" → chọn lý do → `reports` |
| Ảnh bị báo cáo | Khi có báo cáo, server **chụp một bản** ảnh sang bucket riêng `reported-content` (chỉ server ghi). Moderator xem qua signed URL ngắn hạn. Ảnh gốc ở `meal-photos` vẫn không mở cho admin |
| Lọc trước khi đăng (Guideline 1.2) | Tận dụng lượt gọi AI đã có khi phân tích bữa: trả thêm cờ "không phải đồ ăn / không phù hợp" → app không cho chia sẻ ảnh đó lên story. Không tốn thêm lượt AI (đề xuất – cần thử) |
| Hàng chờ | Ưu tiên · loại · lý do · số người báo cáo · chủ nội dung (đã che) · tuổi báo cáo · SLA (đề xuất: nghiêm trọng ≤ 24 giờ, thường ≤ 72 giờ) · người nhận |
| Chi tiết | Nội dung bị báo cáo, ngữ cảnh tối thiểu (thời điểm đăng, đã chia sẻ cho bao nhiêu bạn), lịch sử vi phạm của chủ nội dung |
| Hành động | Bỏ qua · ẩn khỏi story · gỡ · cảnh cáo · tắt chia sẻ N ngày · khoá tạm ≤ 7 ngày · chuyển Admin (khoá lâu hơn). Báo kết quả cho người báo cáo và chủ nội dung; cho khiếu nại 1 lần |
| Tự động | ≥ 3 báo cáo được xác nhận trong 30 ngày → tự tắt chia sẻ 7 ngày, chờ người xem lại |
| Rỗng / lỗi | "Không có báo cáo nào đang chờ"; bản chụp ảnh lỗi → vẫn hiện báo cáo, ghi "không có bản chụp" |

### 3.11 Theo dõi AI – `/ai`

| Phần | Nội dung |
|---|---|
| Biểu đồ | Lượt gọi theo loại (`meal_image`, `meal_text`, `reanalyze`); chi phí / ngày + dự báo cuối tháng; chi phí / người hoạt động; token vào / ra; độ trễ p50 / p95; tỷ lệ `error`, `quota_exceeded`; theo model / nhà cung cấp |
| Bảng lượt gọi | Thời gian · người dùng (đã che) · loại · model · token · chi phí · độ trễ · trạng thái · mã lỗi. **Không** lưu / hiện ảnh hay nội dung prompt |
| Độ chính xác | % món AI bị người dùng sửa; mức sửa kcal trung bình `|cuối − AI| / AI`; số câu hỏi làm rõ / bữa; phản hồi "AI ước tính sai"; điểm trên **bộ ảnh mẫu cố định** (30–50 ảnh thử nghiệm của spike AI) mỗi khi đổi model / prompt. Cần lưu ước tính gốc của AI (đề xuất cột `meal_items.ai_original`) |
| Cảnh báo | Chi phí / ngày > ngưỡng; lỗi > 5 % trong 1 giờ; một người chạm hạn mức nhiều ngày liền (nghi lạm dụng) |
| Điều khiển | Liên kết sang Cấu hình từ xa: hạn mức theo gói, model, công tắc tắt AI khẩn cấp |
| Rỗng / lỗi | "Chưa có lượt gọi trong khoảng này" |

### 3.12 Feature flag & cấu hình từ xa – `/flags`

Mẫu tham khảo: LaunchDarkly (quy tắc nhắm, phần trăm, yêu cầu duyệt theo môi trường), PostHog (flag gắn với phân tích).

| Phần | Nội dung |
|---|---|
| Bảng flag | Mã · mô tả · loại (bật/tắt, nhiều biến thể, JSON) · môi trường (dev / prod) · trạng thái · % phát hành · người sở hữu · hạn dọn dẹp · sửa lần cuối |
| Quy tắc nhắm | Danh sách user id; % theo băm user id (ổn định); nền tảng (web / PWA / iOS); phiên bản app tối thiểu; ngôn ngữ; phân khúc |
| Cấu hình từ xa | Hạn mức AI (15 ảnh, 50 lần chữ), model AI, phiên bản app tối thiểu / bắt cập nhật, banner bảo trì, giờ yên lặng mặc định |
| Công tắc khẩn cấp | `ai_photo_enabled`, `story_sharing_enabled`, `signup_enabled` – tắt nhanh khi có sự cố |
| Lịch sử | Mỗi thay đổi lưu bản trước / sau; nút quay lại bản trước |
| Client đọc | Một RPC `get_client_config()` trả flag + cấu hình đã tính cho người đó; app lưu đệm vài phút |
| Rỗng / lỗi | Flag quá hạn dọn dẹp: nhãn vàng "nên gỡ khỏi code" |

### 3.13 Gói Premium & thanh toán – `/billing` (v1.x)

| Phần | Nội dung |
|---|---|
| Tổng hợp | Người trả phí đang hoạt động, MRR, tỷ lệ huỷ, chuyển đổi từ dùng thử, hoàn tiền |
| Bảng thuê bao | Người dùng (đã che) · sản phẩm · nền tảng (Apple / web) · trạng thái (đang dùng, gia hạn lỗi, thời gian ân hạn, hết hạn, hoàn tiền) · hạn kỳ hiện tại · môi trường (sandbox / production) |
| Chi tiết | Lịch sử quyền lợi; sự kiện thô từ App Store Server Notifications V2 (`billing_events`) |
| Hành động | Cấp Premium khuyến mại có hạn + lý do; thu hồi khuyến mại. Hoàn tiền mua trong app do Apple xử lý – admin chỉ ghi nhận |
| Chưa chốt | Thanh toán trên web (cổng nào) – chốt ở v1.x, theo `launch-plan.md` §3 |

### 3.14 Yêu cầu quyền riêng tư – `/privacy`

| Phần | Nội dung |
|---|---|
| Nguồn | Tự phục vụ trong app (xuất / xoá – tự xử lý, admin chỉ theo dõi); email tới địa chỉ DPO (support tạo thay) |
| Loại | Xem / cung cấp bản sao, chỉnh sửa, xoá, rút đồng ý, hạn chế xử lý, phản đối, mang dữ liệu đi |
| Bảng | Mã · loại · người dùng (đã che) · kênh · nhận lúc · **hạn phản hồi** (2 ngày làm việc) · **hạn hoàn thành** (10 / 15 / 20 ngày theo loại; +5–10 nếu có bên xử lý) · trạng thái (đã nhận, đang xác minh, đang làm, chờ bên thứ ba, xong, từ chối) · người xử lý. Đếm ngược màu: xanh > 50 %, vàng, đỏ < 2 ngày |
| Chi tiết | Xác minh danh tính (trong app = đã xác minh; email = OTP tới email tài khoản); danh sách kiểm: bảng DB, ảnh Storage, nhà cung cấp email / push, bản sao lưu (ghi rõ thời gian bản sao lưu tự hết hạn); file kết quả; nhật ký trao đổi; gia hạn (1 lần, có lý do, báo người dùng) |
| Hành động | Tạo; nhận xử lý; gia hạn; chạy xuất tự động (zip JSON + CSV + ảnh của chính người đó, link 7 ngày); chạy xoá (`²⁴`); đóng |
| **Sổ sự cố** (tab) | Thời điểm phát hiện · **đồng hồ 72 giờ** · loại dữ liệu bị ảnh hưởng · số người · đã báo A05 (mẫu theo NĐ 356) · đã báo người dùng · biện pháp khắc phục · lưu ≥ 5 năm |
| Rỗng / lỗi | "Không có yêu cầu đang mở"; job xuất lỗi → giữ trạng thái "đang làm", cảnh báo DPO |

### 3.15 Hỗ trợ & phản hồi – `/support`

| Phần | Nội dung |
|---|---|
| Nguồn | Form trong app ("Báo lỗi", "Góp ý", "AI ước tính sai", "Đăng nhập", "Thanh toán", "Quyền riêng tư"); email hỗ trợ |
| Hộp thư | Trạng thái · ưu tiên · loại · người dùng (đã che) · tiêu đề · cập nhật cuối · hạn SLA · người nhận |
| Chi tiết | Hội thoại; thông tin kỹ thuật tự đính (phiên bản app, nền tảng, trình duyệt) – **không** tự đính dữ liệu sức khoẻ, trừ khi người dùng tick "Đính kèm bữa này"; tóm tắt người dùng đã che; câu trả lời mẫu vi / en; ghi chú nội bộ |
| Hành động | Trả lời; chuyển thành yêu cầu quyền riêng tư; tạo báo cáo kiểm duyệt; gộp ticket; đóng |
| Phản hồi AI | Gom về màn Theo dõi AI (độ chính xác) |
| Rỗng / lỗi | "Hộp thư trống" |

### 3.16 Sức khoẻ hệ thống – `/system`

| Phần | Nội dung |
|---|---|
| Cron | `close-day` (mỗi giờ), `weekly-review` (tối Chủ nhật), các job sau này: lần chạy cuối, lần tới, trạng thái, thời gian chạy – đọc `cron.job_run_details` |
| Edge Functions | Lượt gọi, % lỗi, p95 độ trễ theo function. Function tự ghi lỗi (không PII) vào `function_errors` → không cần token Management API |
| Hàng đợi | Gửi push, xuất dữ liệu, xoá tài khoản, chụp ảnh bị báo cáo: đang chờ, đang chạy, lỗi, cũ nhất |
| Hạ tầng | Dung lượng DB, Storage so với hạn mức gói; số kết nối; cảnh báo của Security Advisor (liên kết Dashboard) |
| Bên ngoài | Gemini (lỗi, hạn mức), SMTP (tỷ lệ bị trả về / bị báo spam), Sentry (tỷ lệ phiên không lỗi) |
| Hành động | Chạy lại job (`²`, job phải idempotent); tạm dừng hàng đợi; bật banner bảo trì |
| Rỗng / lỗi | Job chưa chạy lần nào: "Chưa có lịch sử" |

### 3.17 Cài đặt chung – `/settings`

| Nhóm | Nội dung |
|---|---|
| Thông tin | Tên app, email hỗ trợ, **liên hệ DPO**, đường link chính sách riêng tư / điều khoản |
| Phiên bản văn bản pháp lý | Phiên bản chính sách riêng tư, điều khoản; đổi phiên bản lớn → app hỏi đồng ý lại (ghi `consent_records`) |
| Mặc định sản phẩm | Hạn mức AI, giờ yên lặng mặc định, giới hạn tần suất thông báo |
| Lưu giữ dữ liệu | Thời hạn giữ từng loại (§5.6) – chỉ Owner sửa, `²` |
| Bảo trì | Chế độ bảo trì, phiên bản app tối thiểu |

---

## 4. Mô hình dữ liệu & cách làm với Supabase

### 4.1 Các bảng đề xuất

Theo quy ước `04-database/README.md` (snake_case, `uuid`, `timestamptz`, `text + check` thay enum). Bảng nhạy cảm đặt ở schema **`admin`**; bảng nội dung / cấu hình giữ ở `public`.

**a) Quản trị & phân quyền** (schema `admin`)

| Bảng | Cột chính |
|---|---|
| `admin_users` | `user_id` PK → `auth.users`, `email`, `display_name`, `status` (`active` \| `suspended`), `allowed_ips cidr[]` null, `invited_by`, `created_at`, `last_login_at` |
| `admin_roles` | `key` PK (`owner`, `admin`, `support`…), `name_vi`, `name_en`, `description`, `is_system` |
| `admin_permissions` | `key` PK (`users.read_masked`, `health.reveal`, `users.ban`, `campaign.send_large`…), `sensitivity` (`normal` \| `sensitive` \| `critical`), `requires_reason`, `requires_step_up`, `requires_approval` |
| `admin_role_permissions` | `role_key`, `permission_key` (PK kép) |
| `admin_user_roles` | `user_id`, `role_key`, `granted_by`, `granted_at`, `expires_at` null |
| `admin_access_grants` | Quyền tạm (JIT): `id`, `admin_id`, `permission_key`, `subject_user_id`, `scope` (nhóm dữ liệu), `reason`, `ref_type` + `ref_id` (ticket / yêu cầu / báo cáo), `approved_by`, `expires_at`, `revoked_at` |
| `admin_approvals` | Yêu cầu `⁴`: `id`, `action`, `payload jsonb`, `requested_by`, `reason`, `status`, `decided_by`, `decided_at`, `expires_at` |
| `admin_sessions` | `session_id` (khớp claim `session_id`), `admin_id`, `started_at`, `last_seen_at`, `last_step_up_at`, `ip`, `user_agent` |
| `support_codes` | Mã đồng ý "Xem như": `code_hash`, `user_id`, `scopes`, `allow_photos`, `expires_at`, `used_by`, `used_at` |

**b) Nhật ký** (schema `admin`)

| Bảng | Cột chính |
|---|---|
| `audit_logs` | `id bigint identity`, `occurred_at`, `actor_type` (`admin` \| `user` \| `system`), `actor_id`, `actor_roles text[]`, `impersonation_id` null, `action`, `resource_type`, `resource_id`, `subject_user_id`, `reason`, `ref_type`, `ref_id`, `before jsonb`, `after jsonb` (đã lọc trường nhạy cảm), `result` (`success` \| `denied` \| `error`), `ip inet`, `user_agent`, `request_id`, `prev_hash`, `hash`. Chia partition theo tháng |
| `auth_events` | `id`, `occurred_at`, `user_id` null, `email_hash` null (khi chưa có user), `event` (`otp_requested`, `otp_verified`, `otp_failed`, `oauth_login`, `logout`, `token_reuse`, `mfa_challenge`, `mfa_failed`, `admin_login`…), `success`, `failure_reason`, `ip inet`, `ip_country`, `ip_city`, `user_agent`, `device_label`, `session_id`, `source` (`auth_audit` \| `session` \| `client`), `risk_flags text[]`. Partition theo tháng |
| `security_alerts` | `id`, `rule`, `severity`, `user_id` / `ip`, `details jsonb`, `status` (`open` \| `ack` \| `closed`), `handled_by` |
| `function_errors` | `id`, `function`, `occurred_at`, `error_code`, `message` (không PII), `request_id` |

**c) Người dùng, hỗ trợ, quyền riêng tư**

| Bảng | Schema | Cột chính |
|---|---|---|
| `user_activity_days` | `public` | `user_id`, `local_date`, `first_seen_at`, `platform` – PK kép. App upsert 1 lần / ngày khi mở. Nguồn cho DAU / giữ chân |
| `account_status` | `admin` | `user_id` PK, `status` (`active` \| `limited` \| `suspended` \| `pending_deletion`), `sharing_disabled_until`, `reason`, `set_by`, `expires_at` |
| `user_flags` | `admin` | `user_id`, `flag` (`reported`, `ai_abuse`, `vip_beta`…), `note`, `created_by` |
| `support_notes` | `admin` | `id`, `user_id`, `author_id`, `body`, `created_at` |
| `support_tickets` | `admin` | `id`, `user_id`, `channel`, `category`, `status`, `priority`, `assignee_id`, `subject`, `sla_due_at`, `last_message_at` |
| `support_messages` | `admin` | `id`, `ticket_id`, `sender_type` (`user` \| `admin`), `body`, `attachments`, `created_at` |
| `feedback` | `public` | `id`, `user_id`, `kind` (`bug` \| `idea` \| `ai_wrong`), `meal_entry_id` null, `body`, `app_version`, `platform`, `created_at` – người dùng chỉ được `insert` |
| `consent_records` | `public` | `id`, `user_id`, `purpose` (`terms`, `privacy_policy`, `health_data`, `ai_photo_analysis`, `story_sharing`, `marketing`, `ai_quality_research`), `policy_version`, `granted bool`, `method` (`onboarding` \| `settings` \| `prompt`), `ip`, `user_agent`, `created_at`. **Chỉ thêm, không sửa** – mỗi lần đổi là một dòng mới |
| `privacy_requests` | `admin` | `id`, `user_id`, `type`, `channel`, `status`, `received_at`, `ack_due_at`, `due_at`, `extended_until`, `extension_reason`, `verified_at`, `completed_at`, `handled_by`, `artifact_path`, `notes` |
| `data_incidents` | `admin` | `id`, `detected_at`, `notify_due_at` (+72 giờ), `category`, `data_types`, `affected_count`, `authority_notified_at`, `users_notified_at`, `remediation`, `status` |
| `user_blocks` | `public` | `blocker_id`, `blocked_id`, `created_at` – chủ dữ liệu đọc / ghi phần của mình; dùng khi lọc story / tìm bạn |

**d) Thông báo**

| Bảng | Schema | Cột chính |
|---|---|---|
| `notification_templates` | `public` | `id`, `key`, `channel` (`push` \| `in_app` \| `email`), `locale`, `title`, `body`, `variables`, `version`, `status` |
| `segments` | `admin` | `id`, `name`, `definition jsonb` (chỉ thuộc tính được phép), `estimated_count`, `computed_at` |
| `notification_campaigns` | `admin` | `id`, `name`, `kind` (`marketing` \| `product` \| `system`), `template_ids` (biến thể A/B), `segment_id`, `schedule_type` (`now` \| `at` \| `local_time` \| `recurring` \| `trigger`), `send_at`, `rrule`, `trigger_event`, `respect_quiet_hours`, `frequency_cap jsonb`, `control_pct`, `status`, `created_by`, `approved_by`, `stats jsonb` |
| `notifications` | `public` | `id`, `user_id`, `campaign_id` null, `variant`, `channel`, `title`, `body`, `data`, `status` (`queued` \| `sent` \| `failed` \| `suppressed` \| `opened`), `suppressed_reason` (`quiet_hours` \| `cap` \| `opt_out`), `sent_at`, `opened_at`. Người dùng đọc thư của mình (hộp thư trong app) |
| `notification_preferences` | `public` | `user_id` PK, `marketing_push`, `marketing_email`, `coach_push`, `weekly_email`, `updated_at` |
| `push_subscriptions` | `public` | Đã có trong kế hoạch (P6) |

**e) Nội dung, kiểm duyệt, cấu hình, thanh toán**

| Bảng | Schema | Cột chính |
|---|---|---|
| `food_submissions` | `public` | `id`, `user_id`, `barcode` null, `name`, `brand`, `per_100g jsonb`, `serving_g`, `label_photo_path`, `status` (`pending` \| `approved` \| `rejected` \| `merged`), `reviewer_id`, `reviewed_at`, `merged_into` |
| `coach_lines` | `public` | `id`, `character`, `voice`, `locale`, `trigger`, `conditions jsonb`, `text`, `weight`, `status`, `version` |
| `reports` | `admin` (người dùng tạo qua RPC) | `id`, `reporter_id`, `target_type` (`meal_story` \| `meal_photo` \| `profile` \| `username`), `target_id`, `target_owner_id`, `reason` (`nudity` \| `harassment` \| `spam` \| `self_harm` \| `not_food` \| `other`), `details`, `snapshot_path`, `status`, `priority`, `assigned_to`, `resolution`, `resolved_at` |
| `moderation_actions` | `admin` | `id`, `report_id` null, `user_id`, `action` (`hide` \| `remove` \| `warn` \| `disable_sharing` \| `suspend`), `reason`, `admin_id`, `expires_at`, `appeal_status` |
| `feature_flags` | `public` (chỉ admin ghi; client đọc qua RPC) | `key` PK, `description`, `type`, `environment`, `enabled`, `default_value jsonb`, `rules jsonb`, `rollout_pct`, `owner_id`, `cleanup_by`, `updated_by`, `updated_at` |
| `remote_config` | `public` (như trên) | `key` PK, `value jsonb`, `schema jsonb`, `environment`, `updated_by`, `updated_at` |
| `app_settings` | `admin` | `key` PK, `value jsonb` – cài đặt chung, thời hạn lưu giữ |
| `subscriptions` | `public` (chủ dữ liệu đọc) | `user_id`, `product_id`, `platform`, `status`, `current_period_end`, `original_transaction_id`, `environment`, `is_comp`, `comp_reason` |
| `billing_events` | `admin` | `id`, `platform`, `notification_type`, `payload jsonb`, `received_at`, `processed_at` |
| `meal_items.ai_original` | `public` (cột mới) | Ước tính gốc của AI (kcal + macro) để đo mức người dùng sửa |

### 4.2 Cách làm với Supabase

| # | Việc | Cách làm |
|---|---|---|
| 1 | **Claim vai trò** | Hook **Custom Access Token** thêm claim `admin_roles` (chỉ mã vai trò) vào JWT khi người đó có dòng `admin_user_roles` còn hạn – theo mẫu RBAC chính thức của Supabase (`user_roles`, `role_permissions`, `authorize()`). Claim chỉ dùng để **ẩn / hiện giao diện** |
| 2 | **Hàm kiểm quyền** | `admin.has_perm(perm text)` `security definer`, `search_path = ''`: đọc **bảng sống** `admin_user_roles` + `admin_role_permissions` theo `auth.uid()`, kiểm `aal2`, kiểm `admin_users.status`. Không dựa vào claim (claim cũ tới 1 giờ) |
| 3 | **RLS cho bảng nội dung / cấu hình** | Bảng `public` như `exercises`, `coach_lines`, `feature_flags`, `notification_templates`: thêm policy ghi `using ((select admin.has_perm('catalog.write')))` + policy `as restrictive` yêu cầu `aal2` cho thao tác ghi. Người dùng thường vẫn chỉ đọc như hiện nay |
| 4 | **Không có policy admin trên bảng người dùng** | `meal_entries`, `meal_items`, `health_samples`, `set_logs`… **giữ nguyên** RLS chủ dữ liệu. Admin đọc qua `admin-api` |
| 5 | **Edge Function `admin-api`** | `verify_jwt = true`; CORS chỉ origin admin. Mỗi request: (a) kiểm `aal2` + `admin_sessions` (thời hạn, không thao tác); (b) `has_perm`; (c) nếu cần: lý do, step-up ≤ 5 phút, `admin_access_grants` còn hạn, `admin_approvals` đã duyệt; (d) **ghi `audit_logs` trước**, rồi mới thực hiện; (e) đọc / ghi bằng service role; (f) **che dữ liệu** trước khi trả về |
| 6 | **Schema `admin`** | `revoke all` khỏi `anon`, `authenticated`; chỉ `service_role` dùng. Nếu gọi bằng supabase-js thì phải thêm `admin` vào "Exposed schemas" (không có grant thì client vẫn không đọc được); hoặc dùng kết nối Postgres trực tiếp trong Edge Function. **Kiểm tra lúc làm** |
| 7 | **Service role chỉ ở server** | Key chỉ nằm trong secret của Edge Function. Admin web vẫn là app trình duyệt → chỉ có publishable key, như app người dùng |
| 8 | **Thao tác auth** | Khoá: `auth.admin.updateUserById(id, { ban_duration })`; đăng xuất: `auth.admin.signOut` / xoá phiên; gỡ MFA: `auth.admin.mfa.deleteFactor`; xoá: luồng `delete-account` (P2). Tất cả trong `admin-api` |
| 9 | **Gom `auth_events`** | Bật "ghi audit log vào database" của Supabase Auth; cron 5 phút đọc `auth.audit_log_entries` + `auth.sessions` → chuẩn hoá vào `auth_events`, tra GeoIP, chạy quy tắc cảnh báo. Client gửi sự kiện thất bại qua `auth-event` |
| 10 | **Tổng hợp KPI** | Materialized view làm mới mỗi giờ (`pg_cron`): DAU / WAU / MAU từ `user_activity_days`, bữa / ngày từ `meal_entries` (chỉ đếm), chi phí từ `ai_requests` |
| 11 | **Kiểm thử** | Thêm vào bộ kiểm tra PGlite hiện có: người dùng thường không đọc được schema `admin`; admin `aal1` bị từ chối; admin không đọc thẳng được `meal_entries` của người khác; `audit_logs` không `update` / `delete` được |
| 12 | **Khung giao diện** | Chưa chốt. Lựa chọn: **Refine** + `@refinedev/supabase` (headless, có `accessControlProvider.can()`), **React-admin** + `ra-supabase` (Material UI, đoán màn từ schema), hoặc tự làm Vite + bảng dữ liệu. Admin là web máy tính riêng nên **không phụ thuộc** việc app chính chọn Expo web hay Vite; dùng chung `packages/db` (kiểu) và `packages/core`. Công cụ dựng sẵn chạy trên cloud của bên thứ ba (kiểu Retool) cần cân nhắc vì dữ liệu sức khoẻ đi qua họ – chưa tìm hiểu kỹ |

### 4.3 Audit log chỉ ghi thêm

```sql
-- Phác thảo, chưa chạy thử
revoke update, delete, truncate on admin.audit_logs from public, anon, authenticated, service_role;

create function admin.log_action(p jsonb) returns bigint
language plpgsql security definer set search_path = '' as $$
declare v_prev text; v_id bigint;
begin
  select hash into v_prev from admin.audit_logs order by id desc limit 1 for update;
  insert into admin.audit_logs (/* … các cột … */ prev_hash, hash)
  values (/* … */ v_prev, encode(extensions.digest(coalesce(v_prev,'') || p::text, 'sha256'), 'hex'))
  returning id into v_id;
  return v_id;
end $$;
```

- Chuỗi băm: mỗi dòng chứa băm của dòng trước → sửa / xoá lén một dòng sẽ làm đứt chuỗi. Cron hằng ngày kiểm chuỗi và ghi băm cuối ngày ra nơi khác (email cho DPO hoặc kho lưu trữ ngoài).
- Khoá `for update` trên dòng cuối làm ghi tuần tự; với lưu lượng admin nhỏ là chấp nhận được. Kiểm tra lại khi lưu lượng lớn.
- Theo OWASP: không ghi token, mã phiên, dữ liệu sức khoẻ vào log; hạn chế người đọc log và ghi lại cả việc đọc log.

---

## 5. Quy tắc an toàn

### 5.1 Phân loại dữ liệu

| Mức | Ví dụ | Mặc định trong admin |
|---|---|---|
| **Công khai** | Catalog bài tập, huy hiệu, lời thoại | Hiện đầy đủ |
| **Nội bộ** | Số liệu tổng hợp, chi phí AI, trạng thái job | Hiện đầy đủ cho người có quyền |
| **Cá nhân** | Email, username, tên hiển thị, IP, thiết bị, ngày sinh | **Che**; mở từng trường có lý do |
| **Nhạy cảm** | Bữa ăn, món, ảnh bữa ăn, cân nặng, % mỡ, giấc ngủ, buổi tập, mục tiêu, giới tính, chiều cao, điểm ngày tính từ đó | **Khoá**; mở theo phiên có lý do + MFA + thời hạn |
| **Cấm xem** | Ảnh bữa ăn / ảnh task không bị báo cáo | Không ai xem, kể cả Owner |

### 5.2 Che dữ liệu mặc định

| Trường | Hiển thị mặc định |
|---|---|
| Email | `h***@gmail.com` |
| IP | `113.161.42.***` (Owner / DPO thấy đủ khi mở) |
| Ngày sinh | Nhóm tuổi `25–34` |
| Chiều cao, cân nặng, % mỡ, mục tiêu | Ẩn |
| Bữa ăn | Chỉ số lượng / ngày |
| Ghi chú hỗ trợ | Cảnh báo khi gõ số đo cơ thể / kcal |
| Ảnh chụp màn hình admin | Watermark tên admin + giờ trên vùng dữ liệu đã mở |

### 5.3 Mở xem dữ liệu nhạy cảm

1. Chọn người dùng → tab "Dữ liệu sức khoẻ" → "Mở xem".
2. Chọn **nhóm dữ liệu** (không có "tất cả"), **lý do** (danh sách: hỗ trợ theo ticket, xử lý yêu cầu quyền riêng tư, điều tra báo cáo, sửa lỗi dữ liệu) + **mã tham chiếu bắt buộc**.
3. MFA lại → tạo `admin_access_grants` 30 phút.
4. Mỗi lần xem ghi `audit_logs` (`health.view`, nhóm, khoảng ngày).
5. Hết hạn → khoá lại. Bản tin tuần cho DPO liệt kê mọi lần mở.
6. (Tuỳ chọn, tăng niềm tin) Người dùng thấy trong app: "Đội hỗ trợ đã xem *Bữa ăn 1–7/12* ngày 10/12 vì ticket #123".

### 5.4 Ảnh bữa ăn

- Không cấp quyền đọc bucket `meal-photos`, `task-photos` cho bất kỳ vai trò admin nào; `admin-api` cũng **không có** endpoint đọc ảnh gốc.
- Chỉ khi có báo cáo: server chụp bản sao sang `reported-content`; moderator xem qua signed URL ≤ 5 phút; xoá bản sao 30 ngày sau khi đóng báo cáo (trừ khi bị giữ vì điều tra).
- Xuất dữ liệu cho chính người dùng: hệ thống tự đóng gói ảnh, **không người nào mở**.
- Cải thiện độ chính xác AI bằng ảnh thật: chỉ với ảnh người dùng **đồng ý riêng** (`ai_quality_research`, mặc định tắt); còn lại chỉ dùng số liệu chênh lệch.

### 5.5 Xuất dữ liệu

| Loại | Ai | Giới hạn |
|---|---|---|
| Số liệu tổng hợp | Analyst, Admin, Owner | ≤ 10.000 dòng; không cột định danh; nhóm < 10 người bị ẩn (khi tổng ≥ 100 người) |
| Danh sách người dùng có định danh | Không ai qua giao diện | Cần thì làm qua yêu cầu có `⁴` và lý do |
| Dữ liệu của một người | Chỉ cho chính người đó, qua `privacy_request` | Link ký 7 ngày; ghi tải xuống |
| Audit log | Owner, DPO (`²`) | Việc xuất được ghi vào audit |

### 5.6 Thời hạn lưu giữ (đề xuất – cần DPO / luật sư duyệt)

| Dữ liệu | Giữ | Ghi chú |
|---|---|---|
| `auth_events` | 180 ngày; IP đầy đủ 90 ngày rồi cắt còn `/24` | Đủ điều tra đăng nhập lạ |
| `audit_logs` | 2 năm | Chưa thấy quy định cụ thể; nhật ký truy cập dữ liệu nhạy cảm là bằng chứng tuân thủ |
| `data_incidents` | ≥ 5 năm sau khắc phục | Theo NĐ 356 (tóm tắt của EY) |
| `consent_records` | Suốt thời gian có tài khoản + thời hạn khiếu nại | Bằng chứng đồng ý (NĐ 330 phạt khi không lưu) |
| `notifications` | 90 ngày | |
| Bản chụp ảnh bị báo cáo | 30 ngày sau khi đóng | |
| File xuất dữ liệu | 7 ngày | |
| Ticket hỗ trợ | 24 tháng sau khi đóng | |

Xoá tài khoản: các bảng `admin` có `subject_user_id` **không cascade** – giữ audit nhưng xoá trường định danh (email, IP) khỏi dòng cũ, chỉ để lại `user_id` đã bị xoá.

### 5.7 Bên thứ ba

- Công cụ phân tích, push, email, theo dõi lỗi: **không gửi giá trị sức khoẻ** (kcal, cân nặng, món). Chỉ tên sự kiện + id ẩn danh.
- Sentry: bật lọc dữ liệu (scrub) trường nhạy cảm trước khi gửi.
- Gemini: gói trả phí trước khi có người dùng thật (D-047) – đã có.
- Mỗi nhà cung cấp ngoài VN ghi vào hồ sơ đánh giá tác động chuyển dữ liệu xuyên biên giới.

### 5.8 Quy trình con người

- Mỗi admin ký cam kết bảo mật trước khi được cấp quyền; đọc quy tắc này.
- Cấp quyền theo vai trò, có hạn; rà soát mỗi quý; nghỉ việc thu hồi trong ngày.
- Không chụp màn hình / chép dữ liệu người dùng ra chat, email, tài liệu.
- Sự cố: phát hiện → mở `data_incidents` ngay → DPO đánh giá → báo A05 trong 72 giờ khi thuộc diện phải báo.

---

## 6. Phía người dùng: màn **Tài khoản & bảo mật**

| Mục | Nội dung | Khi nào |
|---|---|---|
| **Cách đăng nhập** | Email hiện tại; Google đã liên kết (liên kết / gỡ); Sign in with Apple (khi lên App Store); passkey (khi Supabase ổn định) | Beta: email + Google |
| **Bảo mật thêm** | Bật MFA bằng ứng dụng xác thực (tuỳ chọn, không bắt buộc) | v1 |
| **Phiên đang đăng nhập** | Mỗi phiên: trình duyệt / thiết bị, vị trí ước lượng, hoạt động gần nhất, nhãn "Thiết bị này". Nút "Đăng xuất phiên này", "Đăng xuất các thiết bị khác" (`signOut({ scope: 'others' })`), "Đăng xuất mọi nơi" (`scope: 'global'`, đã có trong kế hoạch). Đăng xuất **một** phiên cụ thể cần RPC phía server – kiểm tra lúc làm | Beta mở rộng |
| **Lịch sử đăng nhập** | 90 ngày gần nhất: thời gian, cách đăng nhập, thiết bị, vị trí ước lượng, thành công / thất bại. Nút **"Không phải tôi"** → đăng xuất mọi nơi + mở ticket bảo mật | Beta mở rộng |
| **Cảnh báo** | Email khi đăng nhập từ thiết bị mới, khi đổi email, khi gỡ MFA | Beta mở rộng |
| **Quyền riêng tư & đồng ý** | Bật / tắt theo mục đích: phân tích ảnh bằng AI, chia sẻ story, nhận marketing, dùng ảnh để cải thiện AI (mặc định tắt). Hiện phiên bản chính sách đã đồng ý, ngày đồng ý; giải thích hệ quả khi tắt | Ngay từ beta kín (bắt buộc nhật ký đồng ý) |
| **Ai thấy gì** | Hồ sơ công khai (username, tên, nhân vật); story chỉ bạn bè thấy trong ngày; **danh sách đã chặn** (chặn / bỏ chặn) | Cùng FRD-01/02 |
| **Tải dữ liệu của tôi** | Yêu cầu xuất → trạng thái → link tải 7 ngày (JSON + CSV + ảnh) | Beta mở rộng |
| **Xoá tài khoản** | Ngay trong app; liệt kê dữ liệu bị xoá (bữa ăn, ảnh, sức khoẻ, tập luyện, bạn bè); nhắc huỷ gói Apple nếu có; xác nhận bằng OTP; báo rõ thời gian hoàn tất (đề xuất xoá ngay như P2; nếu có thời gian chờ thì ≤ 7 ngày, trong hạn 20 ngày của NĐ 356, và báo người dùng) | Trước beta mở rộng (P2) |
| **Hỗ trợ** | Tạo **mã hỗ trợ** cho "Xem như" (§2.4); **Lịch sử truy cập của đội hỗ trợ**; liên hệ hỗ trợ / DPO | v1 |
| **Thông báo** | Bật / tắt từng loại: nhắc của coach, marketing, email tổng kết tuần; giờ yên lặng (đã có trong cài đặt coach) | Beta (W4 cho push web) |

---

## Điều chưa kiểm chứng & câu hỏi mở

| # | Điều | Cần làm |
|---|---|---|
| 1 | Thời hạn yêu cầu của chủ thể và số hiệu mẫu biểu lấy từ **bản tóm tắt** NĐ 356 (EY, LuatVietAn); hai bản tóm tắt đánh số mẫu khác nhau | Đối chiếu văn bản gốc trên vbpl.moj.gov.vn |
| 2 | Hồ sơ đánh giá tác động: EY ghi A05 thẩm định **trước khi** xử lý; DLA Piper ghi nộp trong 60 ngày **sau khi** bắt đầu | Hỏi luật sư; ảnh hưởng thời điểm mở beta |
| 3 | Ngưỡng "số lượng lớn chủ thể dữ liệu" chưa rõ | Không quan trọng vì app đã xử lý dữ liệu nhạy cảm |
| 4 | Lưu trữ trên Supabase / gọi Gemini ngoài VN có cần hồ sơ chuyển dữ liệu xuyên biên giới không | Luật sư xác nhận |
| 5 | GDPR chỉ áp dụng nếu nhắm tới người ở EU | Chốt thị trường |
| 6 | Supabase: thất bại OTP có ghi vào audit log / Log Explorer không; cách đăng xuất một phiên cụ thể; dùng schema riêng với supabase-js | Thử trên project dev |
| 7 | Passkey / WebAuthn MFA của Supabase khi nào ra bản chính thức | Theo dõi changelog |
| 8 | Giấy phép GeoLite2 cho dùng thương mại | Đọc EULA hoặc dùng dịch vụ trả phí |
| 9 | Ngưỡng cảnh báo, SLA kiểm duyệt, giới hạn tần suất, thời hạn lưu giữ trong tài liệu này là **đề xuất**, chưa có số liệu thật | Chỉnh sau beta mở rộng |
| 10 | Cờ "không phải đồ ăn" từ cùng lượt gọi Gemini | Thử trong spike AI |

---

## 7. Nguồn

**Pháp lý Việt Nam**
- Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15 (bản tiếng Anh): https://english.luatvietnam.vn/dan-su/law-on-personal-data-protection-law-no-91-2025-qh15-405135-d1.html
- Luật 91/2025/QH15 – hiệu lực: https://luatvietnam.vn/dan-su/luat-bao-ve-du-lieu-ca-nhan-2025-co-hieu-luc-khi-nao-568-103652-article.html
- KPMG – tóm tắt luật mới (miễn trừ DN nhỏ): https://kpmg.com/vn/vi/home/phan-tich-chuyen-sau/2025/06/vietnam-new-personal-data-protection-law.html
- Nghị định 356/2025/NĐ-CP – văn bản: https://thuvienphapluat.vn/van-ban/Quyen-dan-su/Nghi-dinh-356-2025-ND-CP-huong-dan-Luat-Bao-ve-du-lieu-ca-nhan-687428.aspx · https://vbpl.moj.gov.vn/TW/Lists/vbpq/Attachments/187276/ND.356.2025.doc
- EY – tóm tắt NĐ 356 (thời hạn, DPO, đánh giá tác động, sự cố): https://www.ey.com/vi_vn/technical/tax/tax-and-law-updates/nghi-dinh-so-356-2025-nd-cp-quy-dinh-chi-tiet-mot-so-dieu-va-bien-phap-thi-hanh-luat-bao-ve-du-lieu-ca-nhan
- LuatVietAn – điểm mới NĐ 356 so với NĐ 13: https://luatvietan.vn/diem-moi-cua-nghi-dinh-356-2025-so-voi-nghi-dinh-13-2023-ve-huong-dan-bao-ve-du-lieu-ca-nhan.html
- DLA Piper – Data Protection in Vietnam: https://www.dlapiperdataprotection.com/?c=VN&t=law
- Nghị định 330/2026/NĐ-CP – xử phạt: https://vov.vn/chinh-tri/tu-1982026-tu-y-thu-thap-xu-ly-du-lieu-ca-nhan-bi-phat-toi-70-trieu-dong-post1326424.vov · https://lsvn.vn/phat-den-70-trieu-dong-voi-cac-vi-pham-ve-xu-ly-du-lieu-ca-nhan-a178276.html

**GDPR**
- Văn bản GDPR (EUR-Lex): https://eur-lex.europa.eu/eli/reg/2016/679/oj
- EDPB – quyền của chủ thể, thời hạn 1 tháng: https://www.edpb.europa.eu/node/5272_da
- ICO – quyền xoá: https://ico.org.uk/for-organisations/guide-to-dp/guide-to-the-uk-gdpr/individual-rights/right-to-erasure

**Apple**
- App Review Guidelines (1.2, 5.1.1, 5.1.3): https://developer.apple.com/app-store/review/guidelines/
- Xoá tài khoản trong app: https://developer.apple.com/support/offering-account-deletion-in-your-app
- 5.1.1(v) Account deletion: https://developer.apple.com/help/app-review/guideline-reference/5-1-1-account-deletion
- App Store Server Notifications: https://developer.apple.com/documentation/appstoreservernotifications
- Web Push cho web app trên iOS / iPadOS (WebKit): https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/

**Supabase**
- RBAC bằng custom claims: https://supabase.com/docs/guides/database/postgres/custom-claims-and-role-based-access-control-rbac
- MFA (aal, policy restrictive, `amr`): https://supabase.com/docs/guides/auth/auth-mfa
- Phiên đăng nhập (time-box, inactivity, refresh token): https://supabase.com/docs/guides/auth/sessions
- Audit log của Auth: https://supabase.com/docs/guides/auth/audit-logs
- Auth Hooks: https://supabase.com/docs/guides/auth/auth-hooks · Before User Created: https://supabase.com/docs/guides/auth/auth-hooks/before-user-created-hook
- Passkeys (beta): https://supabase.com/changelog/46458-passkeys-for-supabase-auth-beta · https://supabase.com/docs/guides/auth/passkeys
- Admin API `updateUserById` (`ban_duration`): https://supabase.com/docs/reference/javascript/auth-admin-updateuserbyid
- Supabase Cron (`cron.job_run_details`): https://supabase.com/docs/guides/cron

**Mẫu sản phẩm**
- Clerk – impersonation: https://clerk.com/docs/guides/users/impersonation
- Auth0 – Attack Protection: https://auth0.com/docs/secure/attack-protection
- Firebase – quản lý phiên, thu hồi token: https://firebase.google.com/docs/auth/admin/manage-sessions
- Stripe – vai trò người dùng Dashboard: https://docs.stripe.com/get-started/account/teams/roles
- Vercel – Audit Logs: https://vercel.com/docs/audit-log
- Linear – Audit log: https://linear.app/docs/audit-log
- Refine – Access Control Provider: https://refine.dev/docs/authorization/access-control-provider/ · Supabase data provider: https://refine.dev/docs/data/packages/supabase
- React-admin – ra-supabase: https://github.com/marmelab/ra-supabase
- OneSignal – Frequency capping: https://documentation.onesignal.com/docs/en/frequency-capping
- Braze – Scheduled delivery: https://www.braze.com/docs/user_guide/engagement_tools/campaigns/building_campaigns/delivery_types/scheduled_delivery/
- LaunchDarkly – Approvals: https://launchdarkly.com/docs/home/releases/approvals
- PostHog – Retention: https://posthog.com/docs/product-analytics/retention
- Cloudflare Access (gói miễn phí tới 50 người): https://www.cloudflare.com/en-gb/products/zero-trust/access · https://www.cloudflare.com/plans/sase-zero-trust.md
- MaxMind GeoLite2: https://dev.maxmind.com/geoip/geolite2-free-geolocation-data/

**Chuẩn bảo mật**
- NIST SP 800-63B-4 (thời hạn phiên theo AAL, xác thực chống phishing): https://pages.nist.gov/800-63-4/sp800-63b.html
- OWASP Logging Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html
