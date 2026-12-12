# <MÃ> · <Tên chức năng>

> Chép file này sang `docs/05-tracking/features/<MÃ>-<ten-ngan>.md`, điền từ trên xuống. Mục nào chưa có thông tin thì ghi `Chưa rõ`, không xoá mục.

| | |
|---|---|
| **Mã** | `<MÃ>` (thêm vào `docs/FEATURES.md` khi được duyệt) |
| **Giai đoạn** | 0 Ý tưởng · 1 BRD · 2 Thiết kế · 3 Duyệt · 4 Kế hoạch kỹ thuật · 5 Đang code · 6 Review · 7 Kiểm thử · 8 Đã phát hành · 9 Theo dõi (xem [WORKFLOW.md](../WORKFLOW.md)) |
| **Trạng thái** | 💡 Đề xuất · 📝 Đã đặc tả · 🔨 Đang làm · ⏸️ Tạm dừng · ✅ Xong · ❌ Bỏ |
| **Ưu tiên** | Must · Should · Later |
| **Người quyết định (PO)** | |
| **Người làm** | |
| **Mốc / giai đoạn ra mắt** | M? · Beta kín · Beta mở rộng · v1.0 |
| **Chức năng liên quan** | `NUT-..`, `PRG-..` |
| **Thiết kế** | Link artboard trên canvas AuraFit UI Preview |
| **Nhánh / PR** | |
| **Cập nhật lần cuối** | YYYY-MM-DD |

---

## 1. BRD – Yêu cầu nghiệp vụ

### 1.1 Bối cảnh và vấn đề
Người dùng đang gặp gì? Bằng chứng (phản hồi, số liệu, ảnh chụp app khác).

### 1.2 Mục tiêu và cách đo
| Mục tiêu | Chỉ số (KPI) | Hiện tại | Đích |
|---|---|---|---|
| | | | |

### 1.3 Người dùng và câu chuyện người dùng
| ID | Là … | Tôi muốn … | Để … |
|---|---|---|---|
| US-1 | | | |

### 1.4 Phạm vi
- **Trong phạm vi:**
- **Ngoài phạm vi (lần này):**

### 1.5 Yêu cầu chức năng
| ID | Yêu cầu | Ưu tiên | Câu chuyện |
|---|---|---|---|
| FR-1 | | Must | US-1 |

### 1.6 Quy tắc nghiệp vụ
| ID | Quy tắc |
|---|---|
| BR-1 | |

### 1.7 Yêu cầu phi chức năng
Hiệu năng, truy cập (WCAG 4.5:1, vùng chạm 44 px, VoiceOver), sáng / tối, ngôn ngữ vi / en, offline, riêng tư.

### 1.8 Giả định và phụ thuộc

## 2. As-is – Hiện trạng
Màn, luồng, dữ liệu, code đang có (dẫn file `path:dòng`). Điều gì chưa có hoặc sai.

## 3. To-be – Sau khi làm
Mô tả trạng thái đích. Bảng so sánh nếu có nhiều thay đổi:

| Hạng mục | As-is | To-be |
|---|---|---|
| | | |

## 4. Workflow – Luồng người dùng

```mermaid
flowchart LR
  A[Bắt đầu] --> B[Bước] --> C[Kết quả]
```

## 5. Thiết kế giao diện
| Artboard | Nội dung | Trạng thái duyệt |
|---|---|---|
| | | Chờ duyệt |

## 6. Dữ liệu, API, cấu hình
Bảng / cột mới, migration, RLS, Edge Function, query key, cờ tính năng. Đổi schema ⇒ cập nhật `docs/04-database/` và `CHANGELOG.md` trong cùng PR.

## 7. Tiêu chí chấp nhận
| ID | Cho trước | Khi | Thì |
|---|---|---|---|
| AC-1 | | | |

## 8. Kiểm thử
| Loại | Nội dung | Trạng thái |
|---|---|---|
| Unit (Jest) | | ⬜ |
| Kiểm tra tay trên web (sáng / tối, 375 px) | | ⬜ |
| Truy cập (VoiceOver, phóng chữ) | | ⬜ |

## 9. To-do
Đánh dấu khi xong; ghi ngày.

- [ ] BRD được duyệt
- [ ] Thiết kế được duyệt
- [ ] Kế hoạch kỹ thuật
- [ ] Code
- [ ] Test
- [ ] Review
- [ ] Phát hành
- [ ] Cập nhật `FEATURES.md`, `screen-map.md`, `BOARD.md`, `CHANGELOG.md`

## 10. Rủi ro và câu hỏi mở
| ID | Câu hỏi / rủi ro | Ai trả lời | Trạng thái |
|---|---|---|---|
| Q-1 | | PO | Mở |

## 11. Quyết định
Ghi quyết định đã chốt, dẫn mã `D-xxx` nếu đưa vào `docs/01-discovery/decisions.md`.

## 12. Lịch sử thay đổi
| Ngày | Giai đoạn | Thay đổi | Người |
|---|---|---|---|
| YYYY-MM-DD | 0 Ý tưởng | Tạo hồ sơ | |
