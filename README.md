# His L3 - VDH Tool 0.51 — addon Chrome bản test

**His L3 - VDH Tool** là tool admin HIS nhiều chức năng, phát triển dần theo
module. Tiêu đề sidepanel hiển thị kèm số phiên bản: **His L3 - VDH Tool 0.51**. Bản test 0.51 chạy hai chức năng: nhóm **Nhân viên**
(Reset mật khẩu hàng loạt ở DM - Nhân viên) và nhóm **Dược** theo
**luồng một tab duy nhất**: ở **DM - Tương tác thuốc** bấm chạy, addon thử
lấy danh mục dược vật tư bằng API cùng domain ngay trong tab đó; nếu buộc
phải vào trang dược vật tư để bắt API/đọc bảng thì chuyển hướng **cùng tab**
sang DM - Dược - Vật tư, lấy/gán theo **Quyết định 5948/QĐ-BYT** xong tự
quay cùng tab về Tương tác thuốc. Tiến trình Dược chỉ hiện một dòng thông báo duy nhất "Load DM (✓) — Đang gán tương tác — Thành công x/tổng, Lỗi y/tổng" cập nhật tại chỗ; chỉ giữ 3 nút Lấy DM ✓/Thêm tương tác/Tạm dừng, không mở tab thứ hai. Chỉ nhận danh mục dược vật tư thật (mã VT + tên dược/vật tư + hoạt chất/loại thuốc theo MAVATTU/TENVATTU/HOATCHAT/LOAITHUOC), từ chối grid tương tác thuốc hiện có; chưa bắt được API dược vật tư đúng thì tự chuyển cùng tab sang DM - Dược - Vật tư lấy đủ danh mục rồi quay về.
Lõi BYT dùng chung cho mọi đơn vị; mỗi đơn vị gán theo danh mục thuốc và mã VT
riêng của đơn vị mình. Không thêm/sửa cặp ngoài văn bản BYT.

Logo His L3 - VDH Tool (khiên trắng, thập đỏ, bánh răng trên nền xanh) do
chủ dự án cung cấp: ảnh gốc lưu tại `assets/logo-his-l3-admin.png`; icon
addon 16/32/48/128 trong `icons/` cắt vuông quanh phần khiên thập đỏ,
không lấy chữ HIS L3 ADMIN để icon nhỏ vẫn nhận ra. Panel hiện logo cạnh
tiêu đề (logo panel nhúng sẵn dạng data URI trong `logo-data.js`, manifest
không cần `web_accessible_resources`), không tải ảnh
từ mạng. Ảnh gốc chỉ giữ trong
source dự án để dùng lại, **không đóng vào ZIP** phát hành cho gọn; ZIP chỉ
chứa các icon 16/32/48/128 trong `icons/`.

## Giao diện sidepanel 0.51

Nút **Nhân viên** và **Dược** nằm cùng một hàng, mỗi nút nửa chiều ngang; bấm nút nào xổ chức năng của module đó toàn chiều ngang bên dưới, module còn lại đóng. Trạng thái mở/đóng rõ ở cả Sáng/Tối.

**Quy tắc hàng nút module (bắt buộc khi thêm chức năng):** thêm module/chức năng mới thì thêm nút kế bên Nhân viên/Dược trên cùng hàng nút (`.ttt-module-bar` trong `content.js`), không xếp nút module dọc riêng. Hàng nút tự chia đều chiều ngang theo số nút: 2 nút mỗi nút 1/2, 3 nút mỗi nút 1/3, 4 nút mỗi nút 1/4; từ 5 nút trở lên giữ 4 nút/hàng rồi xuống hàng gọn, không tràn sidepanel. Menu chức năng của module luôn xổ toàn chiều ngang ngay bên dưới hàng nút. Thêm nút không cần sửa CSS.

- Panel là **sidepanel sát mép phải**, cao hết màn hình, cuộn riêng trong
  panel; **mặc định mở** ở đúng menu HIS. **Bấm icon addon tắt/mở thẳng
  sidepanel, không popup trung gian**; nút đóng (×) ở góc phải trên tắt
  hẳn. Đã tắt thì reload/chuyển trang không tự bật lại, bấm icon addon
  mới mở lại. Ở trang HIS khác, bấm icon addon tự vào DM - Nhân viên
  (route chuẩn) và sidepanel hiện ở đó.
- Nút **sáng/tối nhỏ gọn ở góc phải trên** sidepanel, cạnh nút đóng,
  không che nhau.
- Panel **không ghi chú thừa**: chỉ tiêu đề, trạng thái ngắn, số lượng, lỗi/cảnh báo cần hành động, nút và danh sách check.
- Module hiện dạng nút **Nhân viên >** và **Dược >**: bấm vào mới xổ
  dropdown chức năng xuống, bấm lại thu gọn; nhóm đang dùng tự mở sẵn.
- Màu **tương phản cao nổi bật** theo logo xanh đậm/trắng/đỏ, có **nút gạt
  mặt trời/mặt trăng không chữ** ở góc phải trên sidepanel (gạt phải nền
  vàng mặt trời là sáng, gạt trái nền xanh đậm mặt trăng là tối); lựa chọn được ghi nhớ trong
  `chrome.storage.local`, chưa chọn thì mặc định theo hệ thống. Cả hai chế
  độ đều chữ đậm, viền rõ, trạng thái Đang dùng/cảnh báo phân biệt mạnh.
- Nút phụ đổi thành **icon SVG kèm nhãn ngắn/tooltip và aria-label** (thu
  gọn/mở, Sáng/Tối, tải lại danh sách, tìm kiếm, Check all/bỏ chọn, Dừng,
  đóng/xóa lọc, tải bản mới). Nút chính **Reset mật khẩu** và **Thêm cặp**
  giữ icon kèm chữ rõ để tránh bấm nhầm. Icon vẽ trong addon, không tải từ mạng.
- **Đúng Menu:** panel chỉ mở chức năng của màn hình đang ở (DM Nhân viên
  chỉ Nhân viên; DM Dược vật tư/Tương tác thuốc chỉ Dược). Muốn dùng module
  khác thì bấm module đó, addon tự chuyển đúng menu/route chuẩn ngay trong tab hiện tại.
  Chức năng Dược chưa làm thật (chuyển ngưng hoạt động, DM dùng thuốc SYT,
  nhập thuốc ngoài danh mục) **ẩn khỏi panel**, chỉ hiện Tương tác thuốc.
- **Tải danh sách bằng API grid:** hook `api-hook.js` chạy `document_start`
  trong MAIN world tự bắt request tải grid của chính trang HIS và cấu hình
  jqGrid nếu có; addon gọi lại API cùng phiên đăng nhập lấy đủ trang, không
  đọc cookie/mật khẩu/session token. Nhân viên chưa bắt được API thì addon **tự tải lại trang đúng một lần**
  để hook chạy trước request, người dùng không cần thao tác; cờ tránh vòng
  lặp reload. Chưa bắt được API thì
  fallback đọc DOM: Dược chờ Loading hết + chân bảng Page/View rồi lật trang
  gom mã VT; Nhân viên nhận Tổng + dòng đầu rồi cuộn gom dòng duy nhất,
  không chờ pager. Timeout từng bước ngắn, báo đúng bước kẹt; tải thiếu vẫn
  thao tác được trên phần đã tải kèm cảnh báo.
- Đọc tên đơn vị: quét text header/trang tìm cụm **“đăng nhập vào”**, lấy
  phần sau làm tên đơn vị và thử lại khi header render chậm; không bắt buộc
  thấy Thiết lập/Đăng xuất trong cùng phần tử.

## Lộ trình module

### Nhân viên

- **Reset mật khẩu hàng loạt — Đang dùng (bản test 0.51).** Chạy ở
  **DM - Nhân viên** (`/web_his/nhanvien`, menu Danh mục → DM Chung →
  DM - Nhân viên; khảo sát HIS thật 2026-12-22: form Thông tin nhân viên,
  bảng 423 dòng không phân trang, cột Số CMT chứa dạng tên đăng nhập, cột
  Enabled, nút **Reset mật khẩu** có sẵn trên form). Cách dùng:
  1. **Tự vào, tự load:** từ panel ở màn hình Dược bấm module **Nhân viên**, hoặc ở trang HIS
     khác bấm icon addon, addon tự chuyển cùng tab sang DM - Nhân viên bằng địa chỉ chuẩn
     `/web_his/nhanvien` cùng domain HIS và **tự tải danh sách
     nhân viên** ngay khi bảng HIS sẵn sàng, không cần bấm nút tải. Vào thẳng
     `/web_his/nhanvien` và mở panel cũng tự load. Addon **không dùng dạng `//nhanvien`**
     (link ẩn) để vượt phân quyền. Tài khoản không có quyền
     xem DM - Nhân viên thì panel báo cần đề nghị quản trị đơn vị cấp quyền DM - Nhân viên.
     Addon nhận diện bảng nhân viên dạng jqGrid/EasyUI tách tiêu đề và dữ liệu, kể cả tiêu đề dồn một ô/div và body div-grid/virtual rows theo đúng thứ tự Họ tên | Ngày sinh | Số CMT | Số ĐT | Địa chỉ | Nam | Enabled; API nhân viên kiểm bằng họ tên + tên đăng nhập, không kiểm tiêu chí danh mục thuốc. Form/nút/bảng đã hiện thì không báo chưa thấy màn hình. bảng đang hiện mà chưa đọc được thì báo
     chưa đọc được cấu trúc bảng, không đổ cho quyền. API thật đã bắt là
     `GET /web_his/danhsachnhanvien` (423 dòng; bỏ qua
     `/web_his/cmu_getlist` mảng 0 dòng). Map đúng trường thật:
     `TEN_NHANVIEN` họ tên, `SOCMT_NHANVIEN` tên đăng nhập hiện dưới họ
     tên, `MA_NHANVIEN` là **id duy nhất** dùng cho chọn/reset/khớp dòng
     (không dùng tên đăng nhập làm id), `TEN_CHUCDANH`/`TEN_CHUCVU`,
     `ENABLED`; không đưa ngày sinh/địa chỉ/SĐT/BHXH vào panel. Gọi lại
     API đổi `pagenum/pagesize/recordstartindex/recordendindex` lấy đủ.
     Khung **Bắt API cố định ở cuối panel**, luôn hiện mặc định và tự bắt
     nền mọi thao tác Nhân viên/Dược, không cần bấm nút Bắt API riêng:
     khung chẩn đoán hiện endpoint/method/trường/số dòng đã che dữ liệu,
     **icon copy nằm trong từng ô chẩn đoán** (ô form Tương tác thuốc và
     ô Bắt API), mặc định ẩn, rê chuột vào ô hoặc focus bàn phím mới
     hiện, không icon cạnh chữ Bắt API; bấm sao chép đúng nội dung ô đó,
     xong hiện ✓ ngắn.
     Bản 0.17/0.18 quét mọi
     cấu trúc table/div grid không phụ thuộc id/class jqGrid, chịu lệch cột
     checkbox/STT dẫn đầu, vào route Nhân viên là tự tải ngay không chờ
     cổng nhận diện trang; API hook bắt thêm jQuery ajax mọi method và
     response JSON lồng nhau. Vẫn lỗi thì panel hiện chẩn đoán ngắn: số
     bảng/lưới, số dòng mỗi bảng, tên cột bảng gần nhất — không kèm dữ
     liệu cá nhân — để chụp gửi sửa đúng cấu trúc. Panel báo đang tự
     tải/đã tự tải bao nhiêu người; tải thiếu thì bỏ ô lọc
     cột và checkbox “Chỉ hiển thị nhân viên active” trên HIS rồi bấm
     **Tải lại danh sách nhân viên**.
  2. **Admin chỉ check chọn và thao tác:** **Tìm tên nhân viên** dạng
     **dropdown gợi ý** (gõ tên không dấu, sổ danh sách khớp kèm tên đăng
     nhập và trạng thái Enabled, bấm chọn là tick sẵn), mặc định lọc **Tất cả** để hiện danh sách check từng người ngay sau tải (chọn **Chỉ active** thì hiện người active; tìm/chọn gợi ý người không active tự bỏ lọc Chỉ active), **Check chọn từng người hoặc Check all** theo bộ lọc, panel
     đếm số đã chọn. **Tài khoản quản trị** (tên đăng nhập chứa
     admin/quản trị) được **báo đỏ**, Check all **không tick**; muốn reset
     phải tick riêng. Nhân viên thiếu tên đăng nhập hoặc trùng họ tên + tên
     đăng nhập không chọn được. Danh sách chỉ giữ trong phiên panel, không
     gửi đi đâu, không lưu mật khẩu.
  3. Bấm **Reset mật khẩu (n người)** và **xác nhận phạm vi một lần** (hộp
     xác nhận ghi rõ số người, tài khoản quản trị và người không active nếu
     có). Mọi bước còn lại addon tự làm: chọn đúng dòng trong bảng HIS
     (bảng jqxGrid cuộn ảo: ưu tiên lọc ô **Số CMT** theo
     `SOCMT_NHANVIEN` hoặc ô **Họ tên** + Enter để dòng đích hiện, đồng
     thời thử jqxGrid/jqGrid API ở MAIN world lấy bounddata theo
     `MA_NHANVIEN`/`SOCMT_NHANVIEN`, `ensurerowvisible`/`selectrow`
     hoặc `setSelection`, cuộn DOM chỉ là dự phòng; kiểm chứng
     `input#ma_nhanvien` khớp `MA_NHANVIEN` id kèm họ tên/
     `SOCMT_NHANVIEN`), bấm đúng nút Reset thật của HIS
     `input#resetmk[name="resetmk"]` (không bấm nút Reset của panel),
     xác nhận hộp nhắc đúng
     người, ghi **nhật ký** từng người, **xóa lọc bảng HIS
     sau mỗi người**, có nút **Dừng**. Người lỗi bỏ qua chạy người sau;
     lỗi chỉ hiện một dòng ngắn trong nhật ký, không khung chẩn đoán lỗi. Hộp thoại lạ, HIS
     báo lỗi hoặc HIS không báo kết quả là **dừng toàn bộ** để kiểm tra;
     không chắc chắn chọn đúng dòng người nào thì bỏ qua người đó, không
     reset bừa. Không có bước trung gian nào khác cho admin.
  4. **Mật khẩu sau khi reset do HIS quy định**; addon không biết và không
     lưu mật khẩu mới, không gửi qua chat. Cách bàn giao mật khẩu cho nhân
     viên theo quy định của đơn vị. Chưa bấm thử nút Reset trên HIS thật nên
     chưa biết HIS hiện hộp xác nhận dạng gì, reset về mật khẩu gì, có bắt
     đổi mật khẩu lần đăng nhập sau không: lần đầu admin chỉ check chọn 1
     tài khoản test/nhân viên đã thống nhất, bấm Reset và kiểm chứng đăng
     nhập lại trước khi check chọn hàng loạt. Nếu HIS hiện hộp xác nhận của
     trình duyệt, kiểm tra đúng người rồi mới bấm OK.

### Dược

- **Tương tác thuốc — Đang dùng.** Luồng một tab duy nhất, khu thao tác
  chỉ có **3 nút: Lấy DM** (thành công hiện dấu **✓** trên nút),
  **Thêm tương tác**, **Tạm dừng/Tiếp tục**. **Bấm qua Menu Tương tác
  thuốc (hoặc module Tương tác thuốc) là tự Load DM luôn một lần, không
  cần nhấn Lấy DM**; nút Lấy DM vẫn giữ để tải lại khi cần. Lượt quay về
  từ DM - Dược - Vật tư sau khi đã Load không tự Load lại (cờ một lần,
  tránh vòng lặp); panel đang tắt thì mở lại mới tự Load. Ở DM - Tương
  tác thuốc addon thử API tại chỗ; nếu phải sang DM - Dược - Vật tư thì chuyển cùng
  tab, gán cặp mã VT theo BYT 5948, kết quả chia mảnh lưu qua **service
  worker** (content script không chạm trực tiếp `chrome.storage.session`
  vì Chrome chặn) rồi tự quay cùng tab về Tương tác thuốc. Khu chọn chỉ
  Load DM xong hiện ngay **lưới danh sách tất cả cặp tương tác đã gán**
  (Cặp BYT/Thuốc 1/Thuốc 2/Mức, cuộn ảo từng đợt 100 dòng). Có **một ô tìm
  kiếm duy nhất** “Tìm theo hoạt chất, tên thuốc, mã VT”: gõ không dấu
  lưới thu gọn còn cặp khớp, xóa từ khóa hiện lại tất cả. **Check all**
  ở tiêu đề lưới áp dụng tập cặp đang hiện theo tìm kiếm, **check lẻ từng dòng cặp**; chọn một phần Check all hiện gạch ngang, đổi/xóa từ
  khóa và chuyển trang vẫn giữ lựa chọn, hiện số đã chọn/tổng. Bấm Thêm tương tác addon tự điền Tên thuốc/Tên thuốc tương
  tác chọn đúng mã VT trong dropdown, điền Tác dụng, bấm Thêm của HIS,
  kiểm tra bảng cập nhật, Tạm dừng/Tiếp tục được. Nút Thêm thật của HIS
  là `input#them[name="them"]` trong `form#form_kb`: kiểm chứng ba ô
  đúng cặp rồi kích hoạt ở MAIN world bằng chuỗi
  pointerdown/mousedown/pointerup/mouseup/click; chưa thấy
  request/hộp thoại/form xóa/bảng đổi mới thử jQuery trigger một lần,
  đã có request thì không bấm lại tránh trùng. Gõ vào ô thuốc từng
  ký tự kèm kích hoạt jqx autocomplete ở MAIN world, chờ dropdown chậm,
  thử tên thuốc/mã VT/hoạt chất/tên rút gọn, chỉ chọn dòng mã VT khớp
  tuyệt đối và kiểm chứng ô đã nhận lựa chọn trước khi sang ô 2. Lỗi
  riêng một cặp hiện rõ bước lỗi trong nhật ký, bỏ qua chạy cặp sau; chỉ
  hộp HIS lạ/lỗi hệ thống mới dừng cả đợt. Khi lỗi, khung chẩn đoán form
  hiện id/name/type/class của ô Tên thuốc/Tên thuốc tương tác/Tác dụng/
  nút Thêm và số dòng dropdown, icon copy nằm trong ô chẩn đoán, rê chuột vào ô mới hiện. Tiến
  trình chỉ hiện một dòng thông báo duy nhất, cập nhật tại chỗ theo mẫu
  "Load DM (✓) — Đang gán tương tác — Thành công 200/6.550, Lỗi
  100/6.550"; tổng số là số cặp đã check sẽ thêm, trước khi Load xong
  cùng dòng này hiện "Đang Load DM". Không còn dòng trạng thái/tiến
  trình/thông báo trùng lặp khác ở khu Dược.
  Vào thẳng DM - Dược - Vật tư vẫn Lấy DM trực tiếp được.
- **Chuyển ngưng hoạt động thuốc hàng loạt — Sắp có.** Chưa triển khai, không
  thao tác dữ liệu thật. Cần khảo sát màn hình **DM - Dược - Vật tư** trước,
  đặc biệt cột **Tạm ngưng** và nút **“Tạm ngưng theo Số Quyết Định”** đã thấy
  khi khảo sát ngày 2026-12-22, để xác định đúng cơ chế HIS, điều kiện bắt buộc
  và cách kích hoạt lại.

Thiết kế an toàn sẽ áp dụng khi triển khai chuyển ngưng hoạt động thuốc
hàng loạt:

- Chỉ tài khoản được cấp quyền mới dùng được chức năng, vào bằng địa chỉ
  chuẩn `/web_his/duocvattu`; không dùng dạng `//duocvattu` (link ẩn) để vượt
  phân quyền.
- Chọn/lọc danh sách thuốc theo **mã VT**; không chọn theo tên đơn thuần vì
  một tên thuốc có thể có nhiều dòng/mã VT khác nhau.
- Xem trước toàn bộ danh sách sẽ ngưng (mã VT, tên thuốc, hoạt chất, hàm
  lượng, ĐVT, trạng thái hiện tại) trước khi chạy.
- Nhập lý do và/hoặc số quyết định nếu HIS yêu cầu; thiếu thông tin bắt buộc
  thì không chạy.
- Xác nhận rõ phạm vi (số mã VT, tên đơn vị, lý do/số quyết định) trước khi
  thực hiện; bấm hủy là không thay đổi thuốc nào.
- Test trước trên 1 thuốc, kiểm chứng trạng thái trên HIS, đạt mới chạy hàng
  loạt theo đợt nhỏ.
- Ghi nhật ký từng mã VT: thành công, thất bại và lý do nếu HIS trả về;
  dừng/tiếp tục được, dừng giữa chừng phải báo rõ đã xử lý tới đâu.
- Cảnh báo riêng thuốc còn tồn kho, đang được kê/dùng hoặc đang có giao dịch
  liên quan; các trường hợp này phải được khoa Dược xác nhận trước.
- Chỉ chuyển trạng thái ngưng hoạt động, **không xóa danh mục**; phải có đường
  kích hoạt lại/hoàn tác và kiểm chứng được sau khi hoàn tác.
- **Thêm DM dùng thuốc SYT — Sắp có.** Chưa triển khai; cần khảo sát màn hình
  danh mục dùng thuốc SYT và định dạng dữ liệu nguồn trước.
- **Nhập thuốc ngoài danh mục từ Excel — Sắp có.** Chưa triển khai; cần chốt
  mẫu file, cột dữ liệu và cách đối chiếu hoạt chất trước.

Các module khác sẽ bổ sung sau và **ẩn khỏi panel** cho tới khi làm thật. Mục lộ trình trong README không phải chức
năng đã chạy; bấm vào chỉ hiện ghi chú ngắn về việc cần khảo sát.

## Cách cài bản test trên Chrome

**Mặc định mở addon sẽ nằm sidepanel** sát mép phải ở đúng menu HIS
(**DM - Tương tác thuốc** `/web_his/dmtuongtacthuoc`, **DM - Dược - Vật tư**
`/web_his/duocvattu`, **DM - Nhân viên** `/web_his/nhanvien`).
**Bấm biểu tượng His L3 - VDH Tool trên thanh công cụ Chrome tắt/mở thẳng
sidepanel, không popup trung gian**; nút đóng (×) góc phải trên cũng tắt
hẳn và ghi nhớ, reload/chuyển trang không tự bật lại. Ở trang HIS khác,
bấm icon addon tự vào DM - Nhân viên bằng route chuẩn và sidepanel hiện ở
đó. Addon chỉ đọc địa chỉ tab khi bấm icon (quyền `activeTab`), không đọc
dữ liệu bệnh nhân.

1. Giải nén file `His-L3-VDH-Tool-0.51-test-Chrome.zip` ra một thư mục.
2. Mở Chrome, vào địa chỉ `chrome://extensions`.
3. Bật **Chế độ nhà phát triển** (Developer mode) ở góc trên bên phải.
4. Bấm **Tải tiện ích đã giải nén** (Load unpacked).
5. Chọn đúng thư mục vừa giải nén (thư mục chứa file `manifest.json`).
6. Đăng nhập HIS của đơn vị, mở **DM - Tương tác thuốc**
   (địa chỉ dạng `https://<domain-his-của-đơn-vị>/web_his/dmtuongtacthuoc`).
   Đây là **tab duy nhất** để thao tác.
7. Sidepanel **His L3 - VDH Tool** hiện sát mép phải, cao hết màn hình, ghi rõ đang ở màn hình
   DM - Tương tác thuốc, kèm tên đơn vị đọc từ header HIS và các nhóm chức
   năng **Nhân viên**, **Dược**.
8. Ở mục **Dược — Tương tác thuốc** chỉ có **3 nút thao tác: Lấy DM**,
   **Thêm tương tác**, **Tạm dừng**. Bấm **Lấy DM**. Tiến trình bước 1
   **Load DM**: addon thử API ngay trong tab Tương tác thuốc; chưa bắt
   được endpoint thì tự chuyển **cùng tab** sang DM - Dược - Vật tư
   (`/web_his/duocvattu`), tự lấy/gán rồi tự quay cùng tab về DM - Tương
   tác thuốc. Không mở tab thứ hai. Lấy DM thành công nút hiện **Lấy DM ✓**.
   Kết quả lớn chia mảnh lưu qua service worker nên qua điều hướng cùng
   tab vẫn đủ cặp, không còn lỗi "Access to storage is not allowed from
   this context" và không phải xuất CSV thay luồng chính.
9. Load DM xong hiện tổng quan và **lưới tất cả cặp tương tác đã gán**
   (cuộn ảo từng đợt 100 dòng), **một ô tìm kiếm duy nhất** “Tìm theo
   hoạt chất, tên thuốc, mã VT”. Gõ không dấu lưới thu gọn còn cặp
   khớp; xóa từ khóa hiện lại tất cả. **Check all** ở tiêu đề lưới
   chọn/bỏ chọn tập cặp đang hiện theo tìm kiếm; **check lẻ từng dòng cặp**; chọn một phần Check all hiện gạch ngang (indeterminate).
   Đổi/xóa từ khóa và cuộn lưới không xóa lựa chọn cũ; dòng dưới
   lưới hiện số đã chọn/tổng và số đang hiện.
10. Bấm **Thêm tương tác** và xác nhận phạm vi một lần: addon tự thêm toàn
    bộ cặp đã check (bỏ qua cặp đã có trong bảng và cặp trùng
    tên), tự điền Tên thuốc/Tên thuốc tương tác: gõ từng ký tự, kích
    hoạt jqx autocomplete, chờ dropdown chậm, thử tên thuốc/mã VT/hoạt
    chất/tên rút gọn và chỉ chọn dòng dropdown theo **mã VT** khớp tuyệt
    đối (không chọn bừa theo tên trùng), kiểm chứng ô đã nhận lựa chọn
    rồi điền **Tác dụng** soạn sẵn, bấm **Thêm** của HIS và kiểm tra cặp
    xuất hiện trong bảng Danh sách tương tác thuốc. Nhật ký từng cặp;
    nút **Tạm dừng** tạm dừng giữa các cặp, bấm lại thành **Tiếp tục**.
    Lỗi riêng một cặp (không thấy dropdown/không thấy mã VT/ô không nhận)
    nhật ký hiện rõ cặp BYT, hai mã VT, bước lỗi rồi bỏ qua chạy cặp sau;
    chỉ hộp HIS lạ/lỗi hệ thống mới dừng cả đợt. Khung chẩn đoán form có
    icon copy trong ô chẩn đoán (rê chuột vào ô mới hiện) để gửi lại id/name ô/nút và số dòng dropdown.
11. Vào thẳng DM - Dược - Vật tư vẫn bấm **Lấy DM** để lấy/gán trực tiếp
    rồi tự quay về Tương tác thuốc.

## Tự động kiểm tra phiên bản mới trên Git

Khi mở panel, addon tự kiểm tra phiên bản mới trên Git một lần (có cache
trong phiên, không kiểm tra dồn dập). **Dòng kiểm tra phiên bản tự ẩn**:
không hiện khối Phiên bản/Kiểm tra bản mới/Tải bản mới thường trực. Chỉ khi
có phiên bản mới, panel mới hiện thông báo **“Có phiên bản mới x.y.z”**;
người dùng bấm vào thông báo để xổ ghi chú và nút **Tải về**. Chưa kiểm tra
được hoặc đang bản mới nhất thì ẩn hoàn toàn.

- Addon đọc file `version.json` từ địa chỉ dự kiến:
  `https://raw.githubusercontent.com/Vinhdo5885/his-l3-tool-admin/main/version.json`
  (hằng số duy nhất `UPDATE_VERSION_URL` trong `update.js`).
- **Đây là địa chỉ dự kiến.** Tính năng chỉ hoạt động khi repo
  `Vinhdo5885/his-l3-tool-admin` được tạo, file `version.json` được đẩy lên
  **gốc repo**, ZIP bản mới được đưa lên Release và người dùng duyệt. Bản test
  này không tự tạo repo, không đẩy Git.
- `version.json` mẫu nằm ở gốc thư mục source addon, gồm các trường `name`,
  `version`, `zipUrl`, `sha256`, `notes`, `releasedAt`. Khi phát hành bản
  mới: tăng `version`, trỏ `zipUrl` tới ZIP trên Release, điền `sha256` của
  đúng file ZIP đó, ghi `notes` và `releasedAt`, rồi đẩy `version.json` lên
  gốc repo.
- Có bản mới: panel hiện thông báo **“Có phiên bản mới x.y.z”**, bấm vào
  xổ ghi chú phát hành và nút **Tải về**. Không có bản mới hoặc lỗi mạng/repo
  chưa có: khối phiên bản ẩn hoàn toàn, không chặn chức năng.
- Addon **không tự cài đặt** bản mới thay người dùng (Chrome không cho addon
  ngoài store tự thay bản). Cách cập nhật: bấm nút tải ZIP trong panel, giải
  nén ra thư mục mới, vào `chrome://extensions`, bấm **Tải tiện ích đã giải
  nén** chọn thư mục mới (hoặc thay nội dung thư mục cũ rồi bấm nút tải lại
  của tiện ích), mở lại trang DM - Tương tác thuốc và kiểm tra số phiên bản
  trên panel. Khi cần, đối chiếu SHA-256 của ZIP với `sha256` trong
  `version.json` trước khi cài.

## Điều kiện và giới hạn của module Tương tác thuốc

- Tài khoản phải được cấp quyền xem **DM - Tương tác thuốc**,
  **DM - Dược - Vật tư** và **DM - Nhân viên**, vào được bằng địa chỉ chuẩn
  `/web_his/dmtuongtacthuoc`, `/web_his/duocvattu` và `/web_his/nhanvien`. Addon không dùng dạng
  `//` (link ẩn) để vào trang khi tài khoản không có quyền; chưa có quyền
  thì panel báo cần đề nghị quản trị đơn vị cấp quyền DM - Nhân viên. Luồng Dược chạy một tab duy nhất, không cần mở tab mới.
- Addon chỉ đọc bảng danh mục (lật hết các trang, 200 dòng/trang), không sửa
  danh mục, không bấm Thêm/Cập nhật/Xóa/Lưu, không gửi dữ liệu đơn vị đi đâu.
  Khớp và gán cặp ngay tại máy.
- Thao tác thêm cặp vào **DM - Tương tác thuốc** chỉ chạy khi người dùng
  tìm và check kết quả rồi bấm Thêm tương tác và xác nhận phạm vi;
  addon không tự chạy hàng loạt khi chưa xác nhận. Kết quả gán cần khoa
  Dược duyệt trước khi thêm vào HIS. Bảng Danh sách tương tác thuốc chỉ hiện
  tên thuốc nên đối chiếu cặp đã có theo tên; cặp trùng tên khác mã VT được
  bỏ qua khi bấm Thêm nhiều cặp để tránh trùng cặp nhìn thấy, cần rà tay nếu
  đơn vị muốn khai riêng từng mã VT.
- 68 cặp theo nhóm dược lý (Bảng 3.2) chưa khớp tự động, cần dược lâm sàng
  rà riêng theo nhóm thuốc của đơn vị.
- Dòng danh mục trống hoạt chất mà tên thuốc chứa hoạt chất BYT chỉ đưa vào
  danh sách rà tay, không tự khẳng định khớp.
- Không thấy cặp trong danh mục BYT không đồng nghĩa phối hợp an toàn tuyệt
  đối, vì Quyết định 5948 chỉ gồm tương tác mức chống chỉ định.
- Phương án dự phòng: nút **Xuất Excel** trên HIS tải file danh mục ngay,
  nhưng addon không đọc ngược được file tải về và địa chỉ tải phía sau nút
  chưa rõ, nên bản này đọc trực tiếp bảng trên trang.
- Bản test chưa nghiệm thu trên Chrome/HIS thật tại đơn vị. Rủi ro cần test
  thật: Load DM một tab có tự đọc đủ danh mục và tự quay về Tương tác thuốc không, dropdown chọn thuốc có
  hiện cột mã VT và bấm chọn có ăn không, nút Thêm và bảng Danh sách tương
  tác thuốc có cập nhật như dự kiến không, Tạm dừng/Tiếp tục có ăn không. Nếu panel không hiện, đọc thiếu
  trang hoặc điền form lỗi, chụp màn hình gửi lại để sửa đúng cấu trúc trang
  của đơn vị.

## Sửa lỗi tiêm trùng 0.30

Toàn bộ file thư viện content script (`synonyms.js`, `data-byt.js`,
`matcher.js`, `update.js`, `session.js`, `form.js`, `logo-data.js`,
`staff.js`) bọc IIFE guard theo phiên bản trên `globalThis`: tiêm lần hai
cùng bản bỏ qua, bản mới ghi đè mà không khai báo lại `const SYNONYMS` /
`BYT_PAIRS` gây lỗi đỏ ở trang Lỗi. Background/content bắt mọi promise
rejection; chưa tự fetch `version.json` khi repo phát hành chưa tạo
(`UPDATE_CHECK_ENABLED=false` trong `update.js`) để tránh lỗi 404.

## API Nhân viên thật 0.31–0.32

Chẩn đoán Bắt API của người dùng xác nhận `GET /web_his/danhsachnhanvien`
trả mảng 423 dòng với trường `MA_NHANVIEN`, `TEN_NHANVIEN`,
`SOCMT_NHANVIEN`, `TEN_CHUCDANH`/`CHUCDANH_NHANVIEN`,
`TEN_CHUCVU`/`CHUCVU_NHANVIEN`, `ENABLED`; `/web_his/cmu_getlist` trả
mảng 0 dòng nên bị bỏ qua khi tải. `MA_NHANVIEN` là id duy nhất cho
chọn/reset/khớp dòng, `SOCMT_NHANVIEN` là tên đăng nhập hiện dưới họ tên.
Icon copy nằm trong góc khung chẩn đoán Bắt API, tooltip/aria-label
"Sao chép chẩn đoán", bấm xong hiện ✓ ngắn. Trước Reset, addon kiểm
chứng form bằng `input#ma_nhanvien` khớp `MA_NHANVIEN` id, kèm họ
tên/`SOCMT_NHANVIEN` ở ô Số CMT. Bản 0.32 bấm đúng nút Reset thật của
HIS `input#resetmk[name="resetmk"][type="button"]` ngoài panel sau khi
kiểm chứng đúng người; không tìm nút Reset theo nhãn nên không bấm nhầm
nút Reset của panel. Hộp xác nhận/kết quả HIS, nhật ký từng người và nút
Dừng giữ nguyên.


## Sửa gán tương tác ô thuốc 0.33

Ảnh HIS thật cho thấy ô Tên thuốc đã có chữ nhưng chưa chọn được mã thuốc
thì đợt gán dừng ở cặp đầu. Bản 0.33 gõ từng ký tự kèm sự kiện
focus/keydown/keypress/input/keyup, kích hoạt thêm jQuery/jqxInput/
jqxComboBox ở MAIN world, chờ dropdown chậm và thử lần lượt tên thuốc,
mã VT, hoạt chất, tên rút gọn bỏ hàm lượng. Chỉ bấm dòng có mã VT khớp
tuyệt đối, kiểm chứng ô đã nhận lựa chọn (giá trị tên thuốc, dấu vết
data-value/aria/hidden hoặc dropdown đóng) trước khi sang ô 2. Lỗi riêng
một cặp ghi nhật ký rõ bước lỗi rồi bỏ qua chạy cặp sau; chỉ hộp HIS
lạ/lỗi hệ thống/form mất cấu trúc mới dừng cả đợt. Khung chẩn đoán form
hiện id/name/type/class của ba ô và nút Thêm cùng số dòng dropdown nhìn
thấy, icon copy nằm trong khung, không giá trị ô/dữ liệu bệnh nhân.

## Sửa Reset Nhân viên bảng ảo 0.34

Ảnh HIS thật cho thấy danh sách hiện đúng tên đăng nhập `tun_...` đủ 423
người nhưng reset vẫn lỗi không tìm thấy dòng khớp sau khi cuộn bảng:
bảng nhân viên jqxGrid cuộn ảo không render dòng đích vào DOM khi cuộn
thường. Bản 0.34 ưu tiên lọc bảng HIS bằng ô lọc **Số CMT**
(`SOCMT_NHANVIEN`) hoặc **Họ tên** + Enter để dòng đích hiện, đồng thời
thử jqxGrid/jqGrid API ở MAIN world: tìm grid chứa cột Họ tên/Số CMT,
lấy bounddata theo `MA_NHANVIEN` id/`SOCMT_NHANVIEN`,
`ensurerowvisible` + `selectrow` (jqxGrid) hoặc `setSelection` (jqGrid).
Chọn xong vẫn bắt buộc kiểm chứng `input#ma_nhanvien` khớp
`MA_NHANVIEN` id kèm `SOCMT_NHANVIEN` rồi mới bấm
`input#resetmk[name="resetmk"]`. Xóa lọc sau mỗi người/đợt, nhật ký ghi
cách khớp (lọc ô Số CMT/Họ tên, jqxGrid selectrow, jqGrid setSelection,
cuộn DOM), người lỗi bỏ qua chạy người sau. Chẩn đoán khi lỗi thêm
id/class grid, số dòng DOM, ô lọc thấy được, icon copy nằm trong khung,
không giá trị ô/dữ liệu cá nhân. Chưa nghiệm thu Chrome/HIS thật.

## Sửa nút Thêm tương tác và Bắt API mặc định 0.35

Ảnh HIS thật cho thấy form đã điền IDORIZAC/KOZERAL/Tác dụng nhưng bấm
Thêm chưa thấy cặp vào bảng sau 10 giây, form vẫn nguyên. Nút Thêm thật
là `<input name="them" id="them" type="button" value="Thêm"
class="button_shadow">` trong `form#form_kb`. Bản 0.35 chỉ bấm đúng
`input#them[name="them"]` ngoài panel sau khi kiểm chứng ba ô đúng cặp,
kích hoạt ở MAIN world bằng chuỗi pointerdown/mousedown/pointerup/
mouseup/click. Sau bấm chờ request API phát sinh, hộp thoại, form xóa
hoặc bảng thêm dòng; chưa thấy bằng chứng handler đã ăn mới thử jQuery
trigger mousedown/mouseup/click đúng một lần, đã có request thì không
bấm lại để tránh thêm trùng. Cặp lỗi bỏ qua tiếp cặp sau. Chẩn đoán khi
lỗi hiện id/name nút Thêm, request sau bấm (endpoint/method/trường, đã
che giá trị), hộp thoại thấy được, icon copy nằm trong khung.

Dưới dòng **Dược — Tương tác thuốc** panel ghi nhỏ **Theo Quyết định 5948/QĐ-BYT ngày 30/12/2021**.

Khung **Bắt API** nằm cố định ở cuối panel addon và luôn hiện mặc định.
Mọi thao tác Nhân viên/Dược tự bắt API nền qua hook MAIN world, không
cần bấm nút Bắt API riêng mới bắt; icon copy chỉ một chỗ kế bên chữ Bắt API, chẩn đoán
che dữ liệu cá nhân, query/body value và thông tin xác thực. Chưa
nghiệm thu Chrome/HIS thật.

## Sửa Load DM Dược 0.36

Chẩn đoán HIS thật: `GET /web_his/layvattu_hienthi` với `searchTerm`
khác rỗng trả `records=1` — đó là autocomplete tìm thuốc khi gõ ô Tên
thuốc, không phải danh mục đầy đủ; bản 0.35 nhận nhầm 1 dòng nên hiện
Lấy DM ✓ với 0/633 cặp. Bản 0.36 không nhận autocomplete/records nhỏ
làm danh mục: gọi lại cùng phiên với `searchTerm` rỗng, `rows=1000`,
lấy đủ trang và kiểm chứng số mã VT duy nhất gom được khớp tổng
`records` hàng nghìn mới gán và hiện Lấy DM ✓. Chưa đủ thì báo rõ đang
lấy/thiếu, chuyển cùng tab sang DM - Dược - Vật tư bắt API danh mục đầy
đủ rồi tự quay về DM - Tương tác thuốc; danh mục tải thiếu (API/DOM)
không gán, không hiện Lấy DM ✓.

API `GET /web_his/danhSachThuocTuongTac` (trường
`ID_TUONGTACTHUOC/TENTHUOC/TENTHUOC_TUONGTAC/TACDUNG/DVTT/MATHUOC`)
được dùng bổ sung bảng DOM để kiểm tra cặp đã có/thêm thành công theo
tên hai thuốc và `MATHUOC` nếu có. Khung Bắt API cuối panel vẫn tự bắt
mọi thao tác, icon copy kế bên chữ Bắt API. Chưa nghiệm thu Chrome/HIS thật.

## Sửa Reset Nhân viên grid lọc active 0.37

Ảnh/chẩn đoán HIS thật: reset người đầu thành công qua jqxGrid
`selectrow`, HIS hiện hộp khôi phục mật khẩu thành công và nút **Đồng ý**;
người thứ hai lỗi vì grid chỉ còn 9 dòng bounddata do
`danhsachnhanvien` có `loadOnlyEnabledUser` (chỉ active), trong khi gọi
không tham số đó trả đủ 423 dòng. Bản 0.38 trước đợt reset tự bỏ chọn
checkbox **Chỉ hiển thị nhân viên active** nếu đang bật, chờ grid nạp lại
danh sách đầy đủ; bounddata/dữ liệu panel thiếu thì gọi lại API
`danhsachnhanvien` bỏ `loadOnlyEnabledUser`, `pagesize=1000` bổ sung
`MA_PHONGBAN`. Chọn dòng jqxGrid theo `MA_NHANVIEN` id, kiểm chứng
`#ma_nhanvien` + `SOCMT_NHANVIEN`, bấm `input#resetmk`, xử lý hộp
**Đồng ý**. Không chọn/kiểm chứng được dòng thì dự phòng gọi cùng phiên
`GET /web_his/reset_matkhau` với `manv=MA_NHANVIEN`,
`maphongban=MA_PHONGBAN` đúng phạm vi đã xác nhận, một lần duy nhất;
HTTP lỗi thì dừng người đó, không lặp, nhật ký ghi cách API. Giá trị mật
khẩu mặc định HIS hiện trong hộp thành công bị loại khỏi nhật ký/chẩn
đoán/README. Icon copy Bắt API chỉ một chỗ duy nhất kế bên chữ **Bắt
API** ở cuối panel, bỏ icon trong khung chẩn đoán. Chưa nghiệm thu
Chrome/HIS thật.

## Sửa Reset Nhân viên lọc phòng ban 0.38

Người dùng xác nhận nguyên nhân người thứ hai không thấy: chọn nhân
viên thứ nhất thì HIS chuyển/lọc về phòng ban người đó nên grid chỉ
còn nhân viên cùng phòng ban. Bản 0.38 sau mỗi người reset, trước
người tiếp theo, tự xóa lọc cột + lọc phòng ban, bỏ chọn Chỉ hiển thị
nhân viên active, bấm Reload và chờ `danhsachnhanvien` không
`loadOnlyEnabledUser` nạp lại đủ danh sách (423 dòng tại đơn vị mẫu);
chưa đủ thì gọi lại API đầy đủ bỏ `khoa`/phòng ban/active bổ sung
`MA_PHONGBAN`. Nhật ký ghi rõ đã nạp lại danh sách sau mỗi người.
Grid vẫn lọc phòng ban thì người sau dùng dự phòng
`GET /web_his/reset_matkhau` với `manv=MA_NHANVIEN`,
`maphongban=MA_PHONGBAN` trong phạm vi đã xác nhận, không kẹt đợt.
Không ghi giá trị mật khẩu mặc định. Giữ Dược 0.36, khung Bắt API
cuối panel tự bắt, icon copy một chỗ kế bên chữ Bắt API. Chưa nghiệm
thu Chrome/HIS thật.

## Nhật ký Reset Nhân viên 0.39

Khi reset thành công, nhật ký tiến trình chỉ hiện đúng một dòng theo mẫu
`[tài khoản] [Tên nhân viên] Rs mật khẩu thành công` (tài khoản là
`SOCMT_NHANVIEN`, tên là `TEN_NHANVIEN`). Không kèm cách khớp, thông báo
HIS, mật khẩu mặc định hay dòng nạp lại danh sách sau mỗi người. Lỗi vẫn
ghi rõ người và lý do. Giữ toàn bộ chức năng 0.38. Chưa nghiệm thu
Chrome/HIS thật.
Khung chẩn đoán lỗi Reset Nhân viên (DOM/ô lọc/jqxGrid) đã bỏ hẳn khỏi panel; khung Bắt API cuối panel và icon copy một chỗ kế bên chữ Bắt API giữ nguyên.

## Thêm tương tác nhanh theo mã VT 0.40

File bản đó: `His-L3-VDH-Tool-0.40-test-Chrome.zip`.

Chẩn đoán HIS thật: ô `tenthuoc`/`tenthuoctuongtac` là jQuery UI
autocomplete (`ui-autocomplete-input`), bấm dòng từ isolated world không
kích hoạt handler select nên trường ẩn mã thuốc chưa được gán, POST
`/web_his/themThuocTuongTac` thiếu dữ liệu và trả HTTP 500. Bản 0.40 nhập
thẳng **mã VT** vào hai ô thuốc (không gõ tên dài, không chạy chữ từng ký
tự), menu ra đúng dòng mã VT khớp tuyệt đối thì chọn bằng sự kiện
autocomplete select thật ở MAIN world (`ui.item` +
`_trigger("select")`), kiểm chứng trường ẩn trong `form#form_kb` đã đổi
trước khi bấm đúng `input#them`. Chờ dropdown/kiểm chứng rút ngắn, cặp
vào bảng vẫn được kiểm chứng như cũ. HTTP 500 ghi rõ cặp/mã VT/endpoint/
trường request, bỏ qua chạy cặp sau, không bấm Thêm lặp lại. Chẩn đoán
form bổ sung id/name trường ẩn (đã đổi/còn trống, che giá trị) và cách
chọn autocomplete; icon copy chỉ một chỗ kế bên chữ **Bắt API** (sao chép
kèm chẩn đoán form khi có), khung chẩn đoán lỗi Nhân viên vẫn bỏ như
0.39. Giữ toàn bộ 0.39. Chưa nghiệm thu Chrome/HIS thật.


## Tác dụng tối đa 200 ký tự 0.41

Network HIS thật xác nhận POST `/web_his/themThuocTuongTac` HTTP 500 do
`ORA-12899: value too large for column DM_TUONG_TAC_THUOC.TACDUNG
(actual: 438, maximum: 200)`. Bản 0.41 soạn ô **Tác dụng** tối đa
**200 ký tự** và đồng thời không quá **200 byte UTF-8** để chắc chắn qua
Oracle; giữ mức chống chỉ định/có điều kiện, cặp BYT STT, Quyết định
5948/QĐ-BYT và hậu quả/xử trí cốt lõi, cắt ở ranh giới từ không cắt giữa
ký tự. Trước khi bấm Thêm addon kiểm chứng độ dài, quá giới hạn tự rút
tiếp; nhật ký lỗi 500 nhận diện riêng TACDUNG quá dài nếu còn. Giữ toàn bộ
0.40. ZIP `His-L3-VDH-Tool-0.41-test-Chrome.zip`. Chưa nghiệm thu
Chrome/HIS thật.

## Chọn autocomplete theo ui.item 0.42

File bản đó: `His-L3-VDH-Tool-0.42-test-Chrome.zip`.

Chẩn đoán HIS thật: ô `tenthuoc`/`tenthuoctuongtac` còn class
`ui-autocomplete-input cg-loading`, nút Thêm class `button_disabled`,
dropdown thấy 21 dòng nhưng menu autocomplete 0 dòng khớp mã VT
4621/4024 trong chữ dòng, form không có trường ẩn. Bản 0.42 chờ ô
thuốc hết `cg-loading` rồi mới đọc menu (menu còn loading có thể là
menu cũ), đọc dữ liệu `ui.item` của jQuery UI widget
(id/value/label/mã thuốc) để khớp **mã VT tuyệt đối** kể cả khi chữ
dòng không hiện mã VT; chẩn đoán ghi tên trường `ui.item` thấy được,
che giá trị. Nhập mã VT không ra khớp thì dự phòng nhập tên thuốc đúng
dòng, vẫn khớp `ui.item` mã VT tuyệt đối, không chọn bừa trùng tên.
Chọn xong chờ form bật nút Thêm (hết `button_disabled`) và hai ô hết
`cg-loading` rồi mới kết luận không thấy nút khả dụng. Giữ Tác dụng
tối đa 200 ký tự/byte, nhập không chạy chữ và toàn bộ 0.41. Chưa
nghiệm thu Chrome/HIS thật.

## Chọn autocomplete theo layvattu_hienthi 0.43

Chẩn đoán HIS thật: ô `tenthuoc`/`tenthuoctuongtac` còn `cg-loading`, nút
Thêm `button_disabled`, dropdown 20 dòng nhưng menu 0 dòng khớp mã VT
5227 dù thử mã/tên/hoạt chất; `ui.item` không chứa mã VT. Bắt API cho
thấy mỗi lần tìm `GET /web_his/layvattu_hienthi` trả `records=1` với
trường `MAVATTU/TENVATTU/HOATCHAT`. Bản 0.43 bắt response này trong MAIN
world, lưu ánh xạ **MAVATTU -> TENVATTU/HOATCHAT** của lần tìm hiện tại,
chờ hết `cg-loading`, menu ổn định và nút Thêm hết `button_disabled`,
rồi chọn dòng autocomplete theo **tên chính xác TENVATTU của đúng mã
VT** (ví dụ mã VT 5227). Kiểm chứng ánh xạ duy nhất; trùng tên nhiều
mã/dòng thì không chọn bừa. Chẩn đoán ghi số dòng response
`layvattu_hienthi`, trường dòng, tên có khớp mã VT hay không và tên
trường `ui.item`, che dữ liệu không cần. Giữ Tác dụng tối đa 200, nhập
mã VT không chạy chữ, Nhân viên Rs thành công và toàn bộ 0.42. ZIP
`His-L3-VDH-Tool-0.43-test-Chrome.zip`. Chưa nghiệm thu Chrome/HIS thật.

## Đọc menu bảng/grid và reset sau mỗi cặp 0.44

Chẩn đoán HIS thật: dropdown nhìn thấy 21 dòng nhưng MAIN world đọc menu
autocomplete 0 dòng, `layvattu_hienthi` response 1 dòng tên khớp mã VT
4024 có, nút Thêm `button_disabled`, ô thuốc tương tác còn
`cg-loading`; người dùng báo thêm được 1 thuốc, còn lại lỗi. Menu thật
có thể là bảng/grid dropdown chứ không phải `ul.ui-autocomplete > li`.
Bản 0.44 đọc mọi container dropdown đang hiện gần ô
`tenthuoc`/`tenthuoctuongtac` (bảng/grid/listbox/popup), dòng
`tr`/div/`li`/role row/option, giữ dòng lá, chọn dòng tên **TENVATTU
chính xác của đúng mã VT**; chẩn đoán ghi selector/id/class container
dropdown và số dòng từng container, che giá trị. Sau cặp đầu thành
công và trước mỗi cặp, addon reset form/menu/autocomplete sạch: xóa
`tenthuoc`/`tenthuoctuongtac`/`tacdung`, đóng menu cũ, không dùng ánh
xạ `layvattu_hienthi` của cặp trước, chờ `cg-loading`/`button_disabled`
ổn định rồi mới điền cặp sau. Giữ Tác dụng tối đa 200, nhập mã VT
không chạy chữ, Nhân viên Rs thành công và toàn bộ 0.43. ZIP
`His-L3-VDH-Tool-0.44-test-Chrome.zip`. Chưa nghiệm thu Chrome/HIS thật.

## Nút Thêm button_shadow và cg-loading dính 0.45

Chẩn đoán HIS thật: container combogrid
`div.cg-autocomplete.cg-menu...combogrid` 1 dòng, chọn autocomplete cả
hai thuốc thành công qua chuột thật MAIN world, nút Thêm
`input#them[name=them]` class `button_shadow`, nhưng hai ô còn
`cg-loading` nên addon chờ hết loading tới hết hạn rồi báo không tìm
thấy nút Thêm khả dụng. Bắt API kèm theo: `layvattu_hienthi`
records=1 `MAVATTU/TENVATTU`, `danhSachThuocTuongTac` grid
datatype=local colNames `TENTHUOC/ID_TUONGTACTHUOC/TENTHUOC_TUONGTAC/TACDUNG`.
Bản 0.45 chấp nhận nút `button_shadow` đang hiện, không disabled, không
loại vì value/class khác dự kiến; `cg-loading` dính lại chỉ chờ tối đa
3 giây rồi bấm khi nút sẵn sàng. Chẩn đoán ghi lý do loại nút Thêm từng
điều kiện (ẩn/disabled/aria-disabled/`button_disabled`). Giữ combogrid
chọn tên chính xác, Tác dụng tối đa 200, nhập mã VT không chạy chữ,
Nhân viên Rs thành công và toàn bộ 0.44. ZIP
`His-L3-VDH-Tool-0.45-test-Chrome.zip`. Chưa nghiệm thu Chrome/HIS thật.

## Icon copy trong ô chẩn đoán và tự Load DM 0.46

Người dùng chốt thay chốt cũ: **bỏ icon copy kế bên chữ Bắt API, thêm
icon copy vào trong 2 ô chẩn đoán luôn** — ô chẩn đoán form Tương tác
thuốc và ô **Bắt API** cuối panel. Icon mặc định ẩn, **rê chuột vào ô
mới hiện** (focus bàn phím vào ô/icon cũng hiện, vừa copy xong giữ hiện
✓ ngắn); mỗi icon sao chép đúng nội dung ô của nó, có tooltip/aria-label
riêng. Bổ sung cùng bản: **bấm qua Menu Tương tác thuốc là tự Load DM
luôn một lần, không cần nhấn nút Lấy DM** (vào thẳng màn hình, bấm
module Tương tác thuốc từ màn hình khác, hoặc mở lại panel trên màn
hình này khi chưa Load). Nút **Lấy DM** vẫn giữ để tải lại khi cần.
Lượt quay về từ DM - Dược - Vật tư sau khi đã Load dùng cờ một lần
`interactionReturn` nên giữ kết quả vừa gán, không tự Load lại thành
vòng lặp reload; panel đang tắt không tự chạy nền. Giữ nút Thêm
`button_shadow`/`cg-loading`, combogrid chọn tên chính xác, Tác dụng
tối đa 200, nhập mã VT không chạy chữ, Nhân viên Rs thành công và toàn
bộ 0.45. ZIP `His-L3-VDH-Tool-0.46-test-Chrome.zip`. Chưa nghiệm thu
Chrome/HIS thật.

## Phân biệt combogrid trùng tên theo mã VT 0.47

Bắt API kèm theo xác nhận thêm cặp đã chạy được: `danhSachThuocTuongTac`
11 dòng, `themThuocTuongTac` POST HTTP 200 hai lần. Lỗi còn lại ở mã VT
1604 (Cammic/Tranexamic acid): `layvattu_hienthi` response 6-16 dòng,
menu combogrid 6-16 dòng, 5-6 dòng khớp tên nên bản cũ dừng để không
chọn bừa. Người dùng giải thích trùng tên là do danh mục: mỗi lần thêm
danh mục cùng một loại thuốc sẽ có một mã VT khác nhau.

Bản 0.47 ưu tiên **searchTerm mã VT trước** tên/hoạt chất để response
hẹp nhất. Khi menu còn nhiều dòng trùng tên, addon so **toàn bộ ô dòng**
với dòng `layvattu_hienthi` của đúng `MAVATTU`: `TENVATTU` + `HOATCHAT`
+ `HAMLUONG` + `DVT` + mọi trường hiển thị khác menu có (hãng sản xuất,
quốc gia, số GPDK, ghi chú, quy cách...), kể cả tiêu đề cột combogrid
nằm container riêng. Chỉ chọn khi **duy nhất một dòng khớp đủ** các
trường menu hiển thị và hơn hẳn dòng trùng tên còn lại. Dòng giống hệt
chỉ khác mã VT mà menu không hiện mã thì chẩn đoán ghi rõ số dòng trùng
tuyệt đối + tên trường ô menu, **không tự chọn bừa khi chưa rõ HIS lưu
mã nào**. Giữ icon copy hover trong 2 ô/bỏ icon cạnh Bắt API, tự Load
DM khi vào Menu Tương tác thuốc, nút Thêm `button_shadow`, Tác dụng tối
đa 200, nhập mã VT không chạy chữ, Nhân viên Rs thành công và toàn bộ
0.46. ZIP `His-L3-VDH-Tool-0.47-test-Chrome.zip`. Chưa nghiệm thu
Chrome/HIS thật.

## Kiểm tra nút Thêm trước, reload một lần và điền nhanh 0.48

Chẩn đoán HIS thật: chọn combogrid cả hai mã VT 5415/2508 thành công
nhưng nút Thêm `button_disabled` + `disabled`, hai ô còn `cg-loading`;
người dùng nói không thấy nút Thêm là do nó ẩn rồi, chốt **kiểm tra nút
Thêm trước, ẩn thì reload**, và điền cặp vẫn lâu, dropdown tên thuốc
khoảng 3 giây sau mới hiện, điền tên thuốc hình như nhanh hơn.

Bản 0.48 **trước khi điền mỗi cặp kiểm tra nút Thêm hiện/khả dụng**;
ẩn/disabled thì **tự reload trang một lần**, giữ hàng chờ/lựa chọn/số
Thành công/Lỗi qua service worker, reload xong kiểm tra lại mới điền và
tiếp tục đúng cặp đang thêm. Đã reload cho cặp đó mà nút vẫn
ẩn/disabled thì dừng kèm chẩn đoán, không reload vòng lặp, **không tự
hiện nút** (HIS ẩn có thể vì đổi chế độ form) và không bấm Lưu thay
Thêm. Chẩn đoán form ghi trạng thái ẩn/hiện của cụm nút
**them/sua/luu/huy/xoa** (`display`/`visibility`/`offset`/disabled/class)
và ba ô chỉ **có/rỗng**, che giá trị. Sau chọn mỗi thuốc addon phát
`change`/`blur` đúng combogrid, chọn xong cả hai thì **điền lại Tác
dụng**, focus/blur `tacdung`, chờ `cg-loading` mất và nút bật; vẫn
ẩn/disabled thì reload một lần giữ hàng chờ như trên.

Tăng tốc điền cặp: **gõ tên thuốc chạy chữ nhanh từng ký tự (5ms/ký tự) trước**, dropdown
hiện thì chọn đúng mã VT; mã VT/hoạt chất chỉ dự phòng khi tên không
ra. Dùng sẵn tên/hoạt chất/hàm lượng/ĐVT từ DM đã Load và cache ánh xạ
`layvattu_hienthi` nên không chờ layvattu mới biết tên thuốc; kích hoạt
combogrid **một lần**, chờ menu bằng MutationObserver/poll 25ms, chọn
ngay khi dropdown hiện, không gửi request thử thừa làm chậm thêm, giảm
chờ cố định/polling ở reset/chọn/kiểm chứng/nút Thêm/kết quả. Giữ trùng
tên phân biệt mã VT, icon copy hover trong 2 ô, tự Load DM khi vào Menu
Tương tác thuốc, Tác dụng tối đa 200, Nhân viên Rs thành công và toàn
bộ 0.47. ZIP `His-L3-VDH-Tool-0.48-test-Chrome.zip`. Chưa nghiệm thu
Chrome/HIS thật.

## Chế độ form Lưu/Hủy và kiểm chứng danh sách tăng 0.49

Chẩn đoán HIS thật: `them`/`sua`/`xoa` disabled, `luu`/`huy`
`button_shadow` bật, ba ô có giá trị; bấm `them` ở MAIN world vẫn POST
`themThuocTuongTac` HTTP 200, `danhSachThuocTuongTac` 13 dòng, nhưng
addon báo chưa thấy cặp vào bảng vì chỉ khớp tên chính xác.

Bản 0.49 **trước mỗi cặp kiểm tra chế độ form**: `luu`/`huy` bật +
`them` disabled là form đang ở chế độ **Lưu/Hủy**, addon **bấm Hủy để
về chế độ Thêm**; Hủy không ăn thì **reload một lần** theo chốt ẩn thì
reload, giữ hàng chờ, chỉ điền khi `them` khả dụng. Sau khi điền mà
form vẫn Lưu/Hủy thì không bấm Hủy làm mất cặp vừa điền, mà reload một
lần rồi điền lại.

Kiểm chứng cặp vào bảng bằng **số dòng tăng/MATHUOC/tên hai thuốc**,
không chỉ tên chính xác: **POST `themThuocTuongTac` 200 + số dòng
`danhSachThuocTuongTac` tăng thì thành công**; dòng mới có `MATHUOC`
đúng một mã VT của cặp kèm tên phía còn lại khớp gần, hoặc tên cả hai
thuốc khớp gần, cũng thành công. Giữ gõ tên chạy chữ nhanh chọn mã VT,
trùng tên phân biệt, icon copy hover trong 2 ô, tự Load DM, Tác dụng
tối đa 200, Nhân viên Rs thành công và toàn bộ 0.48. ZIP
`His-L3-VDH-Tool-0.49-test-Chrome.zip`. Chưa nghiệm thu Chrome/HIS thật.

## Hộp trùng cặp và bỏ qua cặp đã có 0.50

Ảnh/chẩn đoán HIS thật: thêm được nhưng HIS hiện hộp **Cảnh báo
"Tương tác thuốc này đã có!"** nút **Đồng ý**, panel báo Thành công 0/1,
Lỗi 1/1, POST `themThuocTuongTac` HTTP 200 hai lần và addon báo chưa
thấy cặp vào bảng.

Bản 0.50 sau bấm Thêm **phát hiện hộp trùng cặp** kể cả khi hộp là div
thường không mang role dialog: tìm nút Đồng ý, leo lên tổ tiên chứa chữ
trùng cặp, **tự bấm Đồng ý, tính cặp đã có/bỏ qua không tính Lỗi, tiếp
cặp sau**, không bấm Thêm lại. **Trước thêm và ngay trước bấm Thêm**
addon kiểm tra `danhSachThuocTuongTac`/bảng HIS theo **tên khớp gần
(kể cả tên bị rút gọn như ".15 mg")/MATHUOC**; cặp đã có thì bỏ qua,
tránh POST trùng. Giữ form Lưu/Hủy về Thêm, gõ tên chạy chữ nhanh chọn
mã VT, trùng tên phân biệt, icon copy hover trong 2 ô, tự Load DM, Tác
dụng tối đa 200, Nhân viên Rs thành công và toàn bộ 0.49. ZIP
`His-L3-VDH-Tool-0.50-test-Chrome.zip`. Chưa nghiệm thu Chrome/HIS thật.

## Icon reload cạnh nút Tương tác thuốc 0.51

Người dùng xác nhận bản 0.50 đã ổn và yêu cầu thêm icon reload ở nút
**Tương tác thuốc**. Bản 0.51 đặt **icon reload ngay cạnh nút/chức năng
Tương tác thuốc** trong menu Dược; bấm icon là **reload trang HIS hiện
tại**, không đổi route, tooltip/aria-label **"Reload trang"**. Giữ cặp đã
có bỏ qua, form Lưu/Hủy về Thêm, gõ tên chạy chữ nhanh chọn mã VT, trùng
tên phân biệt, icon copy hover trong 2 ô, tự Load DM, Tác dụng tối đa
200, Nhân viên Rs thành công và toàn bộ 0.50. ZIP
`His-L3-VDH-Tool-0.51-test-Chrome.zip`. Chưa nghiệm thu Chrome/HIS thật.
