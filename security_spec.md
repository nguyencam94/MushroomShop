# Phân tích Bảo mật Firestore - VibeCart

## 1. Các Invariant (Bất biến) Của Dữ liệu
- Một sản phẩm phải có `sellerId` khớp với UID của người tạo.
- Giỏ hàng của người dùng chỉ có thể được truy cập (đọc/ghi) bởi chính người dùng đó.
- Thông tin hồ sơ người dùng (`users/{userId}`) chỉ có thể được cập nhật bởi chủ sở hữu.
- Các trường `createdAt` không được thay đổi sau khi tạo.

## 2. "Dirty Dozen" Payloads (Payloads Độc hại)
1. **Mạo danh người bán**: Tạo sản phẩm với `sellerId` của người khác.
2. **Thay đổi giá**: Cố gắng sửa giá sản phẩm của người khác.
3. **Đọc trộm giỏ hàng**: Truy cập `/users/victim_uid/cart/item_id`.
4. **Ghi đè giỏ hàng**: Thêm item vào giỏ hàng người khác.
5. **Short-circuit trạng thái**: Xóa sản phẩm của người bán khác.
6. **Thay đổi người sở hữu sản phẩm**: Gửi update payload thay đổi `sellerId`.
7. **Bỏ qua xác thực email**: Ghi dữ liệu khi `email_verified` là false (nếu áp dụng).
8. **Resource Exhaustion**: Document ID cực dài (>128 chars).
9. **Spam dữ liệu**: Gửi string cực lớn cho trường `description`.
10. **Thay đổi thời gian tạo**: Gửi `createdAt` lùi về quá khứ.
11. **Mạo danh Admin**: Thêm field `isAdmin: true` vào profile.
12. **Xóa toàn bộ collection**: Thực hiện list xóa hàng loạt (nếu không được chặn).

## 3. Test Runner (Draft Logic)
- Kiểm tra `request.auth.uid == resource.data.sellerId` cho các thao tác sửa sản phẩm.
- Kiểm tra `request.auth.uid == userId` cho truy cập giỏ hàng.
