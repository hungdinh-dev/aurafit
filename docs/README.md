# AuraFit – Tài liệu dự án (bản xây lại)

AuraFit được xây lại từ đầu. Thư mục này là **nguồn sự thật duy nhất** về chức năng, database, thiết kế và quyết định.

> **Mới vào dự án hoặc là PM?** Đọc [DOC-PM.md](DOC-PM.md) trước: đọc gì, theo thứ tự nào, file nào bỏ qua.

## Bắt đầu từ đây

| Muốn xem | Mở file |
|---|---|
| ⭐ **Đọc tài liệu theo thứ tự nào** (lộ trình cho PM) | [DOC-PM.md](DOC-PM.md) |
| **NUT-15 · Danh mục 2.145 mục, dữ liệu trống và quyết định gộp** | [Danh mục AuraFit và VDD](viendinhduong/README.md) |
| ⭐ **Tổng hợp toàn bộ dự án trong một file** (mục 0: hiện trạng; còn lại: kế hoạch gốc) | [TONG_HOP.md](TONG_HOP.md) |
| ⭐ **Theo dõi phát triển**: chức năng đang làm, giai đoạn, BRD, as-is / to-be, to-do, lịch sử | [05-tracking/README.md](05-tracking/README.md) |
| **Toàn bộ chức năng** dạng bảng (mã, ưu tiên, mốc, bảng DB) | [FEATURES.md](FEATURES.md) |
| **Ghi chú và lịch chung** (đề xuất 29/12) | [02-features/notes-calendar.md](02-features/notes-calendar.md) |
| **Tính năng mở rộng có nguồn khoa học** (rút từ SmartWorkout & openGym) | [02-features/feature-backlog.md](02-features/feature-backlog.md) |
| **Màn hình ↔ mã chức năng** (màn nào có, mã nào, route nào, đã chạy chưa) | Canvas [AuraFit UI Preview](https://claude.ai/artifact/HAnTsEbBdyLQEkmMmydz6v), trang "0 · Theo dõi" ([03-design/screen-map.md](03-design/screen-map.md) dừng ở 10/12/2026) |
| Mã nguồn mockup (bản sao trong repo, dừng ở 11/12/2026) | [03-design/ui-preview/](03-design/ui-preview/) |
| Mở rộng 12/2026 (rà soát, khảo sát, mã đề xuất; đã đưa vào `FEATURES.md` mục 10) | [03-design/expansion-2026-12.md](03-design/expansion-2026-12.md) |
| Khảo sát app & web cùng loại (dinh dưỡng, tập luyện, admin, PWA) | [01-discovery/research/](01-discovery/research/) |
| **Thiết kế database** theo từng chức năng, có phiên bản | [04-database/README.md](04-database/README.md) |
| ⭐ **Web app trước** (Expo web + Cloudflare Pages, lộ trình W1–W4, các đợt giao diện) | [03-design/web-first-plan.md](03-design/web-first-plan.md) |
| Cấu hình backend cho web (auth, email, phân quyền, CSP, môi trường) | [03-design/backend-config-plan.md](03-design/backend-config-plan.md) |
| Deploy web lên Cloudflare Pages (build, env, header, URL Supabase) | [03-design/web-deploy-cloudflare.md](03-design/web-deploy-cloudflare.md) |
| **Kế hoạch triển khai** (repo, việc từng mốc) | [03-design/implementation-plan.md](03-design/implementation-plan.md) |
| Lộ trình M0 → M7 | [03-design/mvp-roadmap.md](03-design/mvp-roadmap.md) |
| **Kế hoạch ra mắt công khai**, gói Premium, chi phí AI / MCP | [03-design/launch-plan.md](03-design/launch-plan.md) |
| Ngôn ngữ thiết kế (HIG + Liquid Glass) | [03-design/design-language.md](03-design/design-language.md) |
| Mọi quyết định đã chốt | [01-discovery/decisions.md](01-discovery/decisions.md) |
| Xem trước giao diện | Canvas [AuraFit UI Preview](https://claude.ai/artifact/HAnTsEbBdyLQEkmMmydz6v), chia trang theo nhóm mã chức năng |

## Giai đoạn hiện tại

Cập nhật 14/12/2026. App đang chạy trên web: https://aurafit-cxp.pages.dev.

| Giai đoạn | Trạng thái |
|---|---|
| 0. Vision | 🟩 Xong – trọng tâm dinh dưỡng & sức khoẻ hằng ngày |
| 1. Discovery | 🟩 Xong 4 vòng hỏi đáp (D-001 → D-048) |
| 2. Features | 🟩 Đặc tả cho mọi module MVP + danh mục `FEATURES.md` |
| 3. Design | 🟩 Canvas AuraFit UI Preview; màn mới vẽ thêm theo từng chức năng |
| 4. Database | 🟩 Đã migrate lên Supabase (26 migration), lịch sử ở `04-database/CHANGELOG.md` |
| 5. Build | 🟨 Đang làm, web trước: 93 mã đã chạy, 12 mã một phần, 42 mã đề xuất chưa code. Việc đang làm: `05-tracking/BOARD.md` |
| 6. Beta iOS | ⬜ Chưa bắt đầu (cần Apple Developer, TestFlight) |

## Cấu trúc

```text
docs/
├── README.md                     # File này – mục lục
├── DOC-PM.md                     # ⭐ Đọc theo thứ tự nào (cho PM)
├── TONG_HOP.md                   # Tổng hợp: hiện trạng + kế hoạch gốc
├── FEATURES.md                   # ⭐ Danh mục TOÀN BỘ chức năng
├── 00-vision/
│   ├── product-vision.md         # Tầm nhìn, người dùng, vòng lặp cốt lõi
│   └── glossary.md               # Từ điển thuật ngữ
├── 01-discovery/
│   ├── open-questions.md         # Câu hỏi 4 vòng + câu trả lời
│   ├── decisions.md              # Nhật ký quyết định D-001 → D-048
│   └── assumptions-risks.md      # Giả định & rủi ro
├── 02-features/                  # Đặc tả chi tiết từng module
│   ├── feature-map.md            # Bản đồ module, phụ thuộc
│   ├── signature-features.md     # Tính năng chữ ký – điểm khác biệt
│   ├── onboarding-profile.md
│   ├── nutrition.md              # ⭐ Lõi
│   ├── lifestyle.md              # Sức khoẻ: ngủ, nước, cân nặng, vận động
│   ├── daily-tasks.md
│   ├── workout.md
│   ├── muscle-recovery.md        # Bản đồ hồi phục cơ 2D
│   ├── gamification.md           # Huấn luyện viên
│   ├── progress-insights.md
│   ├── anatomy-3d.md
│   └── social.md
├── 03-design/
│   ├── tech-stack.md
│   ├── design-language.md        # HIG + Liquid Glass
│   ├── mvp-roadmap.md
│   ├── implementation-plan.md
│   ├── screen-map.md             # màn ↔ mã chức năng (dừng ở 10/12; xem canvas "0 · Theo dõi")
│   ├── ui-preview/               # bản sao mã nguồn mockup (dừng ở 11/12; canvas là bản chính)
│   ├── expansion-2026-12.md      # Mở rộng 12/2026 – đã đưa vào FEATURES.md mục 10
│   ├── web-first-plan.md         # Web trước: Expo web + Cloudflare Pages, W1–W4
│   ├── backend-config-plan.md    # Cấu hình Supabase cho web
│   ├── web-deploy-cloudflare.md  # Deploy lên Cloudflare Pages
│   ├── audit/                    # Rà soát ý tưởng và các màn đã vẽ
│   └── launch-plan.md            # Ra mắt công khai, Premium, chi phí AI / MCP
├── 04-database/                  # ⭐ Thiết kế DB theo module, có phiên bản
│   ├── README.md                 # Quy ước, RLS, quy trình phiên bản, sơ đồ quan hệ
│   ├── 01-profile.md … 07-friends.md
│   ├── seed/exercises_v1.csv     # 90 bài tập khởi tạo
│   └── CHANGELOG.md              # Lịch sử mọi phiên bản schema
├── 05-tracking/                  # ⭐ Theo dõi phát triển từng chức năng
│   ├── README.md                 # Cách dùng
│   ├── BOARD.md                  # Đang làm gì, giai đoạn nào, chờ ai
│   ├── WORKFLOW.md               # 10 giai đoạn, cổng duyệt, Ready / Done
│   ├── CHANGELOG.md              # Lịch sử phát triển theo ngày
│   ├── templates/FEATURE.md      # Mẫu hồ sơ: BRD, as-is, to-be, luồng, AC, to-do, lịch sử
│   ├── features/                 # Một hồ sơ cho mỗi chức năng
│   ├── plans/                    # Kế hoạch cho một đợt nhiều chức năng
│   └── reports/                  # Báo cáo theo ngày, rà soát hiện trạng
└── legacy/                       # Tài liệu bản cũ – chỉ tham khảo
```

## Quy ước

- **Chức năng** có mã `NUT-02`, `COA-01`… (trong `FEATURES.md`). Commit, PR và migration ghi mã chức năng liên quan.
- **Câu hỏi** có mã `Q1.3`; **quyết định** có mã `D-007`.
- **Đổi schema database** ⇒ migration mới + cập nhật file module trong `04-database/` + một dòng `CHANGELOG.md`, trong cùng PR.
- **Trạng thái tính năng:** 📝 Đã đặc tả · 🔨 Đang làm · ✅ Xong · ⏸️ Sau MVP · 💡 Đề xuất, chưa chốt.
