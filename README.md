# His L3 - VDH Tool 0.79 — addon Chrome bản test

**His L3 - VDH Tool** là tool admin HIS nhiều chức năng, phát triển dần theo
module. Tiêu đề sidepanel hiển thị kèm số phiên bản: **His L3 - VDH Tool 0.79**. Bản test 0.79 chạy ba nhóm: nhóm **Nhân viên**
(Reset mật khẩu hàng loạt ở DM - Nhân viên) và nhóm **Dược** theo
**luồng một tab duy nhất**: ở **DM - Tương tác thuốc** bấm chạy, addon thử
lấy danh mục dược vật tư bằng API cùng domain ngay trong tab đó; nếu buộc
phải vào trang dược vật tư để bắt API/đọc bảng thì chuyển hướng **cùng tab**
sang DM - Dược - Vật tư, lấy/gán theo **Quyết định 5948/QĐ-BYT** xong tự
quay cùng tab về Tương tác thuốc; nhóm Dược còn có **Thêm thuốc vào DMDC SYT** (import file Excel ánh xạ, mã 05 = YHCT, còn lại Tân dược) và **Thêm Dược vật tư ngoài DM BHYT** (xuất/import file mẫu Excel 3 sheet); và nhóm **Cuối năm** (Tạo quyển số giấy nghỉ ốm **hàng loạt** cho các đơn vị đã check chọn, ở quyển lai giấy nghỉ ốm `/web_his/dm_laigiaynghiom`). Tiến trình Dược chỉ hiện một dòng thông báo duy nhất "Load DM (✓) — Đang gán tương tác — Thành công x/tổng, Lỗi y/tổng" cập nhật tại chỗ; chỉ giữ 3 nút Lấy DM ✓/Thêm tương tác/Tạm dừng, không mở tab thứ hai. Chỉ nhận danh mục dược vật tư thật (mã VT + tên dược/vật tư + hoạt chất/loại thuốc theo MAVATTU/TENVATTU/HOATCHAT/LOAITHUOC), từ chối grid tương tác thuốc hiện có; chưa bắt được API dược vật tư đúng thì tự chuyển cùng tab sang DM - Dược - Vật tư lấy đủ danh mục rồi quay về.
Lõi BYT dùng chung cho mọi đơn vị; mỗi đơn vị gán theo danh mục thuốc và mã VT
riêng của đơn vị mình. Không thêm/sửa cặp ngoài văn bản BYT.

Logo His L3 - VDH Tool (HIS L3 Admin, kính xanh, tòa nhà bệnh viện thập
trắng) do chủ dự án cung cấp ngày 01/01/2027: ảnh gốc lưu tại
`assets/logo-his-l3-admin.png`; icon addon 16/32/48/128 trong `icons/`
resize vuông từ ảnh gốc. Panel hiện logo cạnh
tiêu đề (logo panel nhúng sẵn dạng data URI trong `logo-data.js`, manifest
không cần `web_accessible_resources`), không tải ảnh
từ mạng. Ảnh gốc chỉ giữ trong
source dự án để dùng lại, **không đóng vào ZIP** phát hành cho gọn; ZIP chỉ
chứa các icon 16/32/48/128 trong `icons/`.

## Giao diện sidepanel 0.79 — VDH Titanium Admin 2.0

Bố cục mới theo báo cáo UI/UX audit: **Icon Rail dọc 52px** bên trái (icon + nhãn 10px: Nhân viên/Dược/Cuối năm, dưới cùng Nhiệm vụ có badge số lỗi và API), **Context Bar 44px** trên cùng vùng nội dung (đơn vị đang thao tác là dòng chính, màn hình HIS + phiên bản là dòng phụ, nút sáng/tối + đóng ở góc phải), **một vùng cuộn duy nhất** cho nội dung module và **Sticky Action Bar** cố định ở đáy (tóm tắt đã chọn/tiến trình + nút chính; Tạm dừng/Dừng chỉ hiện khi đang chạy). Bấm rail/chức năng tự điều hướng tab HIS hiện tại đến đúng trang của chức năng đó (0.73).

**Quy tắc thêm module (bắt buộc):** thêm mục vào Icon Rail (`.ttt-rail` trong `content.js`, icon outline + nhãn 10px + tooltip/aria-label), một section nội dung và một nhóm nút trong Sticky Action Bar; không thêm hàng nút ngang/menu xổ. Rail chứa được 8–10 module không vỡ bố cục.

- **Task Center + Bắt API dùng chung một drawer** trượt đè vùng nội dung (không đè rail), 2 tab **Đợt chạy**/**Bắt API**, đóng bằng ×/Esc/bấm lại icon rail. Tab Đợt chạy hợp nhất tiến trình/lỗi/nhật ký của Nhân viên, Dược, Cuối năm + lịch sử đợt chạy trong phiên; tab Bắt API có lọc endpoint/method/trạng thái, đếm request/lỗi, tô màu trạng thái HTTP, vẫn che nhạy cảm và icon copy ẩn-hiện như cũ.
- **Dược hai tầng:** hàng cặp gọn (badge CCĐ/CĐK + hai thuốc + mã VT + BYT), bấm chevron mở chi tiết tại chỗ (hoạt chất, loại thuốc, cơ chế/hậu quả/xử trí, Tác dụng sẽ ghi); Check all/check lẻ/tìm kiếm/cuộn ảo giữ nguyên.
- **Cuối năm wizard 3 bước:** Chọn đơn vị → Xem trước → Chạy/tổng kết; Action Bar đổi nhãn theo bước (Tiếp tục → Tạo quyển hàng loạt → Tạm dừng/Dừng khi chạy → Chạy lại phần lỗi/Xong). Chạy lại phần lỗi chỉ giữ đơn vị lỗi của đợt vừa xong rồi về bước Xem trước, dùng nguyên API/quy trình cũ.
- **Design tokens Titanium** sáng/tối (mục D báo cáo audit): một accent xanh, viền 1px, bo góc 6/8px, font hệ thống ba mức đậm 400/600/700, số liệu tabular-nums, trạng thái hover/active/focus-visible/disabled/loading/selected/error, tôn trọng `prefers-reduced-motion`. Không đổi nghiệp vụ/API, không cài thư viện.

- Panel là **sidepanel sát mép phải**, cao hết màn hình, cuộn riêng trong
  panel; **mặc định mở** ở đúng menu HIS. **Bấm icon addon tắt/mở thẳng
  sidepanel, không popup trung gian**; nút đóng (×) ở góc phải trên tắt
  hẳn. Đã tắt thì reload/chuyển trang không tự bật lại, bấm icon addon
  mới mở lại. Ở trang HIS khác, bấm icon addon tự vào DM - Nhân viên
  (route chuẩn) và sidepanel hiện ở đó.
- Nút **sáng/tối nhỏ gọn ở góc phải trên** sidepanel, cạnh nút đóng,
  không che nhau.
- Panel **không ghi chú thừa**: chỉ tiêu đề, trạng thái ngắn, số lượng, lỗi/cảnh báo cần hành động, nút và danh sách check.
- Module chuyển bằng **Icon Rail** bên trái, một cú bấm tới module; module
  của màn hình HIS đang ở tự mở sẵn.
- Màu **Titanium trung tính** sáng/tối, một accent xanh, đỏ/vàng/xanh lá
  chỉ cho trạng thái; **nút gạt mặt trời/mặt trăng không chữ** ở Context Bar
  (gạt phải là sáng, gạt trái là tối), lựa chọn ghi nhớ trong
  `chrome.storage.local`, chưa chọn thì mặc định theo hệ thống.
- Nút phụ đổi thành **icon SVG kèm nhãn ngắn/tooltip và aria-label** (thu
  gọn/mở, Sáng/Tối, tải lại danh sách, tìm kiếm, Check all/bỏ chọn, Dừng,
  đóng/xóa lọc, tải bản mới). Nút chính **Reset mật khẩu** và **Thêm cặp**
  giữ icon kèm chữ rõ để tránh bấm nhầm. Icon vẽ trong addon, không tải từ mạng.
- **Đúng Menu:** panel chỉ mở chức năng của màn hình đang ở (DM Nhân viên
  chỉ Nhân viên; DM Dược vật tư/Tương tác thuốc chỉ Dược; quyển lai giấy nghỉ ốm chỉ Cuối năm). Muốn dùng module
  khác thì bấm module đó, addon tự chuyển đúng menu/route chuẩn ngay trong tab hiện tại.
  Nhóm **Dược** hiện ba chức năng đã làm thật: **Tương tác thuốc**,
  **Thêm thuốc vào DMDC SYT** và **Thêm Dược vật tư ngoài DM BHYT**;
  chức năng Dược chưa làm thật (chuyển ngưng hoạt động) **ẩn khỏi panel**.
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

- **Reset mật khẩu hàng loạt — Đang dùng (bản test 0.53).** Chạy ở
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
     nền mọi thao tác Nhân viên/Dược/Cuối năm, không cần bấm nút Bắt API riêng:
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

1. Tải ZIP theo trình duyệt từ Release mới nhất rồi giải nén ra một thư mục:
   - Chrome: https://github.com/Vinhdo5885/his-l3-tool-admin/releases/latest/download/His-L3-VDH-Tool-Chrome.zip
   - Edge: https://github.com/Vinhdo5885/his-l3-tool-admin/releases/latest/download/His-L3-VDH-Tool-Edge.zip
   - Cốc Cốc: https://github.com/Vinhdo5885/his-l3-tool-admin/releases/latest/download/His-L3-VDH-Tool-CocCoc.zip
2. Mở Chrome, vào địa chỉ `chrome://extensions`.
3. Bật **Chế độ nhà phát triển** (Developer mode) ở góc trên bên phải.
4. Bấm **Tải tiện ích đã giải nén** (Load unpacked).
5. Chọn đúng thư mục vừa giải nén (thư mục chứa file `manifest.json`).
6. Đăng nhập HIS của đơn vị, mở **DM - Tương tác thuốc**
   (địa chỉ dạng `https://<domain-his-của-đơn-vị>/web_his/dmtuongtacthuoc`).
   Đây là **tab duy nhất** để thao tác.
7. Sidepanel **His L3 - VDH Tool** hiện sát mép phải, cao hết màn hình, ghi rõ đang ở màn hình
   DM - Tương tác thuốc, kèm tên đơn vị đọc từ header HIS và các nhóm chức
   năng **Nhân viên**, **Dược**, **Cuối năm**.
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

## Tạo quyển số giấy nghỉ ốm 0.52

Module **Cuối năm** nằm cùng hàng Nhân viên|Dược, chức năng **Tạo quyển
số giấy nghỉ ốm**, route chuẩn `/web_his/dm_laigiaynghiom` (không dùng
dạng `//` vượt phân quyền). API thật bắt từ HAR thao tác thật
31/12/2026, ghi tại `../API-QUYEN-GIAY-NGHI-OM.md` trong source dự án.

Vào chức năng addon tự tải danh sách quyển
`GET /web_his/ds_quyenbienlai_giaynghiom_all` (rows lớn, còn đủ thì lật
trang) và tham số **86237/869994** qua
`GET /web_his/danhsachthamsodonvi` (thử `rows=100000`, chưa thấy thì lật
trang `rows=100` tới khi đọc được hai mã; server có thể chỉ trả 51 dòng
đầu mỗi lần gọi như HAR). Không đọc được tham số thì panel báo rõ và
chặn chạy, không đoán giá trị. Mã đơn vị lấy từ `DVTT`/ký hiệu quyển
hiện có, không hardcode.

Năm đích mặc định năm hiện tại, sửa được để chuẩn bị năm sau. Quyển năm
đích đã có + đang hoạt động + hai tham số đúng mã đơn vị + năm rút gọn
thì báo **"đã có, không đổi"**, không tạo trùng. Xem trước ghi rõ tên
`GNO_<năm>`, ký hiệu `<mã đơn vị>_GNO_<năm>`, 6 chữ số đuôi,
1–999999, số hiện tại 1, ngày tạo hôm nay, quyển cũ đang hoạt động sẽ
tạm ngưng, tham số cũ → mới. Xác nhận một lần mới chạy, đúng trình tự
thao tác thật: tạm ngưng quyển cũ
(`capnhatquyenbienlai_giaynghiom`, `TRANGTHAI=0`, giữ nguyên giá trị còn
lại) → thêm quyển mới (`themquyenbienlai_giaynghiom`, mã quyển lấy từ
`MAX1`; quyển năm đích đã có mà chưa hoạt động thì kích hoạt thay vì
thêm trùng) → sửa tham số khác giá trị đúng (`suathamsodonvi`, tham số
đã đúng không sửa). Sau từng bước tải lại danh sách/tham số kiểm chứng,
nhật ký ngắn từng bước; lỗi bước nào dừng báo rõ bước đó, không báo
thành công khống. Mọi request ghi vào khung **Bắt API** cuối panel
(endpoint/method/trường/số dòng, che giá trị query) như Nhân viên/Dược.

Giữ nguyên luồng Nhân viên/Dược 0.51. ZIP
`His-L3-VDH-Tool-0.52-test-Chrome.zip` (chỉ Chrome, chưa đẩy Git).
Chưa nghiệm thu Chrome/HIS thật: lần đầu chỉ chạy khi thật sự cần tạo
quyển năm mới và kiểm chứng quyển/tham số trên HIS sau khi chạy.

## Tạo quyển số giấy nghỉ ốm hàng loạt 0.53

Module **Cuối năm** nâng từ một đơn vị (0.52) lên **hàng loạt** cho
**103 đơn vị (95 đơn vị cũ + 8 mã bổ sung 02/01/2027: 74066, 74039, 74102, 74202, 74050, 74201, 74089 tuyến 3 và 74008 tuyến 4; trước đó 93 đơn vị mã 74 Tuyến BV=4 sau khi loại 74116, 74117, 74118, 74119, 74120–74129, 74145, 74163, 74167, 74189, 74192, 74193, 74200, 74209, 74222, 74240, 74241 theo chốt 01/01/2027, bổ sung 74026 — CTCP Bệnh viện Đa khoa Năm Anh và 74224 — Phòng khám đa khoa Sài Gòn - Tân Bình, Tuyến BV=3; không thêm 74024)**. Danh sách mã–tên nhúng sẵn trong
`yearend-units.js`, sinh tự động từ
`../danh-sach-don-vi-tuyen4-74.json` trong source dự án (không sửa tay
từng dòng trong logic; cập nhật danh sách thì sinh lại file dữ liệu
rồi tăng phiên bản). Route chuẩn `/web_his/dm_laigiaynghiom`, không
dùng dạng `//` vượt phân quyền. Chạy ngầm API, không thao tác form
HIS; mọi request ghi vào khung **Bắt API** cuối panel
(endpoint/method/trường/số dòng, che giá trị) như Nhân viên/Dược.

**Chọn đơn vị:** check lẻ từng đơn vị hoặc **Check all** (chọn một
phần hiện gạch ngang indeterminate). Ô tìm mã/tên **không dấu** thu
gọn danh sách; Check all chỉ áp dụng tập đang hiện, đổi/xóa từ khóa
không mất lựa chọn cũ. Panel hiện **Đã chọn x/103**, danh sách cuộn
gọn trong panel.

**Chỉ nhập Năm đích (*)** mặc định năm hiện tại (ví dụ 2027). Tên
quyển + ký hiệu **tự sinh** `GNO_<năm đích>` /
`<mã đơn vị>_GNO_<năm đích>`, panel không có ô nhập hai trường này,
chỉ hiện dòng xem trước tự sinh theo đơn vị đã chọn đầu tiên (chưa
chọn thì đơn vị gốc). Số chữ số phần đuôi/bắt đầu/kết thúc/hiện tại
cố định ngầm **6/1/999999/1**, không có ô nhập. Xác nhận một lần
ghi rõ số đơn vị sẽ chạy + năm đích mới chạy.

**Đơn vị gốc (cách an toàn đã chọn):** trước chạy addon đọc đơn vị
gốc từ `DVTT` danh sách quyển của phiên hiện tại. Không đọc được
(phiên đang ở đơn vị chưa có quyển nào, hoặc DVTT không rõ) thì báo
rõ và **không chạy** — không đổi đơn vị mù vì không biết đường khôi
phục; hãy Thiết lập sang một đơn vị đã có quyển, bấm Tải lại rồi
chạy. Không hardcode mã đơn vị gốc.

**Trình tự từng đơn vị** theo thứ tự danh sách đã chọn:
`GET /web_his/thaydoidonvi?madonvi=<mã>` (kiểm trả `SUCCESS`) → tải
`ds_quyenbienlai_giaynghiom_all` (rows lớn/lật trang) kiểm `DVTT`
đúng mã (sai/trống là lỗi đơn vị, bỏ qua tiếp; danh sách rỗng nghĩa
là đơn vị chưa có quyển nào nên vẫn tạo mới, bước kiểm chứng sau khi
thêm sẽ bắt lỗi nếu ngữ cảnh phiên sai) → đọc tham số
**86237/869994** qua `danhsachthamsodonvi` (rows lớn/lật trang như
0.52; không đọc được thì báo rõ đơn vị đó, không đoán, bỏ qua) →
quyển năm đích (tên/ký hiệu khớp mẫu đã áp) đã có + đang hoạt động +
hai tham số đúng mã + năm rút gọn 2 số thì bỏ qua ghi **"đã có"** →
tạm ngưng mọi quyển cũ đang hoạt động khác
(`capnhatquyenbienlai_giaynghiom`, `TRANGTHAI=0`, giữ nguyên trường
còn lại) → quyển năm đích đã có chưa hoạt động thì kích hoạt
(`TRANGTHAI=1`, **giữ nguyên giá trị cũ**, ghi rõ
trong nhật ký), chưa có thì thêm mới
(`themquyenbienlai_giaynghiom`, mã quyển lấy từ `MAX1`, ngày tạo hôm
nay `dd/MM/yyyy`, `TRANGTHAI=1`, 9 trường nối ` ``` ` URL-encode như
API doc) → sửa tham số sai qua `suathamsodonvi` (đã đúng không sửa)
→ tải lại danh sách quyển + tham số kiểm chứng mới tính thành công.

**Nhật ký/tiến trình:** mỗi đơn vị một dòng ngắn "mã — tên: đã
có/thành công/lỗi lý do", tiến trình một dòng "Thành công x, Đã có
y, Lỗi z / tổng". **Tạm dừng/Tiếp tục** và **Dừng** xét giữa các đơn
vị; lỗi một đơn vị bỏ qua tiếp đơn vị sau. Xong — kể cả lỗi hay dừng
hẳn — addon **khôi phục đơn vị gốc** bằng `thaydoidonvi` và ghi nhật
ký; khôi phục lỗi thì báo rõ mã đơn vị gốc để Thiết lập thủ công.

Giữ nguyên luồng Nhân viên/Dược/Cuối năm hàng loạt, panel sáng/tối
và hàng nút module. Bản 0.57 panel Cuối năm chỉ còn ô Năm đích:
tên/ký hiệu tự sinh `GNO_<năm>` / `<mã đơn vị>_GNO_<năm>`, số cố
định ngầm 6/1/999999/1; quyển cũ `GNO <năm>` /
`<mã>_GNOTU_<năm>` vẫn được nhận là quyển năm đích để không tạo trùng.
ZIP `His-L3-VDH-Tool-0.64-test-Chrome.zip` (chỉ Chrome, chưa đẩy
Git/Release, chưa Edge/Cốc Cốc). **Chưa nghiệm thu HIS thật:** lần
đầu nên chạy thử 1 đơn vị, kiểm chứng quyển/tham số và đơn vị gốc
sau khi chạy rồi mới chạy nhiều đơn vị.

## Cuối năm 0.61 — hết kẹt im lặng

Bản 0.57 bấm Tạo quyển hàng loạt có thể kẹt >90 giây không nhật ký: fetch không timeout, đọc tham số `danhsachthamsodonvi` lật tối đa 300 trang và đọc lại 4 lần/đơn vị, nhật ký từng bước bị giữ chờ xong đơn vị mới hiện. Bản 0.61: bấm là hiện nhật ký ngay từng bước (đổi đơn vị/tải quyển/tải tham số/tạm ngưng/thêm/sửa/kiểm chứng/khôi phục), timeout 15 giây mỗi API báo lỗi rõ trong panel + khung Bắt API, lật trang tham số tối đa 12 trang, giảm đọc tham số còn 2 lần/đơn vị. Dòng tiến trình cập nhật liên tục "Đang chạy x/tổng — Thành công a, Đã có b, Lỗi c", nhật ký từng đơn vị kèm lý do lỗi cụ thể.


Panel là sidebar sát phải cao hết màn hình trên mọi trang HIS (`/web_his/*`), không popup; bấm icon mở/tắt, × tắt hẳn.

## 0.61 — sửa không hiện danh sách đơn vị

Nguyên nhân 0.59: manifest chạy mọi trang HIS nhưng `pageKindFromPath` trả null ở trang ngoài 4 route chuẩn nên content thoát sớm, sidebar/danh sách không dựng; section Cuối năm cũng chỉ hiện ở đúng route quyển. Bản 0.61: trang HIS khác là kind `other` vẫn hiện sidebar, bấm nhóm Cuối năm hiện section + render ngay 97 đơn vị từ dữ liệu nhúng không chờ API đơn vị gốc, lỗi tải chỉ hiện dòng trạng thái.


## 0.61 — lỗi từng đơn vị hiện rõ dưới thanh tiến trình

Nguyên nhân 0.60: nhật ký lỗi nằm chung khung nhật ký từng bước dưới nút bấm, khung cuộn 180px, nhiều dòng bước đẩy dòng lỗi trôi mất, không màu đỏ, thanh tiến trình chỉ đếm số. Bản 0.61: khung lỗi riêng ngay dưới thanh tiến trình, mỗi lỗi một dòng đỏ `[mã] [tên đơn vị] — Lỗi: [lý do]`, giữ suốt đợt chạy, tự cuộn tới lỗi mới nhất; thanh tiến trình kèm đơn vị đang xử lý + lỗi gần nhất.


## 0.62 — Chrome Side Panel thật, không overlay

Bản 0.61 panel là khung fixed chèn vào trang HIS nên che một phần trình duyệt. Bản 0.62 dùng Chrome Side Panel thật: manifest khai `side_panel.default_path = sidepanel.html`, quyền `sidePanel`, bấm icon addon mở Side Panel của Chrome (`openPanelOnActionClick`), không popup, content script không tiêm CSS và không gắn panel vào trang HIS. UI Nhân viên/Dược/Cuối năm, Bắt API, sáng/tối, logo render trong `sidepanel.html`; content script ở tab HIS là cầu nối thao tác form/API cùng origin, gửi snapshot và nhận sự kiện từ sidepanel qua `chrome.tabs` messaging. Tự động chỉ chạy khi Side Panel đang mở. Ký hiệu xem trước chưa đọc được mã gốc hiện `[mã đơn vị]_GNO_<năm>`; tải danh sách quyển đơn vị gốc có watchdog 20 giây kết thúc bằng đã tải hoặc lỗi rõ, không kẹt ở "Đang tự tải…".

## 0.63 — Redesign VDH Titanium Admin 2.0

Triển khai đủ báo cáo `UI-UX-AUDIT-HIS-L3-VDH-TOOL.md`: Icon Rail 52px nhãn 10px + Context Bar 44px đơn vị ưu tiên, một vùng cuộn duy nhất, Sticky Action Bar (tóm tắt chọn/tiến trình + nút chính, Tạm dừng/Dừng khi chạy), Task Center + Bắt API chung drawer 2 tab có badge lỗi, Dược hai tầng hàng cặp gọn + chi tiết accordion tại chỗ, Cuối năm wizard 3 bước Chọn → Xem trước → Chạy/tổng kết kèm chạy lại phần lỗi, tokens Titanium sáng/tối mục D, viền 1px, radius 6/8, font hệ thống 400/600/700, tabular-nums, component states, reduced-motion, aria/focus. Không đổi nghiệp vụ/API Nhân viên/Dược/Cuối năm/Bắt API, không cài thư viện, giữ sáng/tối và snapshot/relay Side Panel. ZIP `His-L3-VDH-Tool-0.63-test-Chrome.zip` (chỉ Chrome, chưa đẩy Git/Release). **Chưa nghiệm thu HIS thật:** cần kiểm chứng trên Chrome/HIS thật rail/context/action bar/drawer, Dược hai tầng, wizard và chạy lại phần lỗi trước khi dùng hàng loạt.

## 0.64 — Bỏ 4 mã khỏi danh sách Cuối năm

Bỏ mã **74116, 74117, 74118, 74119** khỏi danh sách đơn vị Cuối năm theo chốt 01/01/2027; bổ sung **74026 — CTCP Bệnh viện Đa khoa Năm Anh** và **74224 — Phòng khám đa khoa Sài Gòn - Tân Bình** (Tuyến BV=3), không thêm 74024; danh sách tổng **95 đơn vị**. Cập nhật `yearend-units.js`, file `danh-sach-don-vi-tuyen4-74.json`/`.md`, số đếm Check all và test. ZIP `His-L3-VDH-Tool-0.64-test-Chrome.zip` (chỉ Chrome, chưa đẩy Git/Release, chưa Edge/Cốc Cốc). **Chưa nghiệm thu HIS thật.**

## 0.65 — Danh sách đơn vị Cuối năm hiện 5 dòng

Danh sách đơn vị bước Chọn của wizard Cuối năm chỉ hiện **đúng 5 đơn vị** (5 hàng × 40px), có **thanh cuộn riêng trong khung** cho gọn; tên dài rút gọn một dòng, rê chuột hiện đầy đủ mã — tên; ít hơn 5 kết quả tìm kiếm thì khung tự co lại. Vị trí cuộn của khung được giữ khi panel cập nhật. Giữ nguyên check lẻ/Check all/tìm kiếm không dấu/giữ lựa chọn/wizard 3 bước, danh sách 95 đơn vị. ZIP `His-L3-VDH-Tool-0.65-test-Chrome.zip` (chỉ Chrome, chưa đẩy Git/Release, chưa Edge/Cốc Cốc). **Chưa nghiệm thu HIS thật.**

## 0.66 — Thêm thuốc vào DMDC SYT (module Dược)

Rail **Dược** có 2 chức năng: **Tương tác thuốc** và **Thêm thuốc vào DMDC SYT**. Import file Excel ánh xạ (.xlsx) đọc local trong Side Panel, không gửi file đi; mã thuốc `MA_THUOC` bắt đầu **05 = thuốc YHCT**, còn lại **Tân dược**. Xem trước bảng + đếm YHCT/Tân dược/trùng mã, check lẻ/Check all, xác nhận một lần, thêm hàng loạt theo API `themvattu_soyte` đã bắt (21 trường), tra mã hãng/nước SX, bỏ qua thuốc đã có (mã + số đăng ký + tên), tải lại kiểm chứng, tiến trình Thành công/Đã có/Lỗi + lý do, Tạm dừng/Dừng, Task Center. File mẫu: 29 dòng, YHCT 10, Tân dược 19. ZIP `His-L3-VDH-Tool-0.66-test-Chrome.zip` (chỉ Chrome, chưa Git/Release/Edge/Cốc Cốc). **Chưa nghiệm thu HIS thật**; hằng số payload lấy từ mẫu YHCT, chưa xác minh mẫu Tân dược.

## 0.67 — Sửa ánh xạ DMDC SYT theo kiểm chứng thật

Kiểm chứng thật trên form DMDC SYT: thuốc **Nghệ mật ong** đã có với **Đóng gói = Hộp 5 vỉ x 20 viên**, **Quyết định = 45/QĐ-BV;G3;N3;2026;79**, **Công bố = 2026**, **Mã quyết định = 0**, **Đơn giá thông tư = 450** bằng đơn giá. Ánh xạ sửa thành: Đóng gói ← `QUY_CACH`, Quyết định ← `TT_THAU` nguyên chuỗi, Công bố ← năm (đoạn 4 số) trong `TT_THAU`, Mã quyết định = `0`, Đơn giá thông tư ← `DON_GIA_BH`; import bắt buộc thêm 3 cột `QUY_CACH`/`TT_THAU`/`DON_GIA_BH`. Lưu ý: combobox của Nghệ mật ong trên form hiện **Thuốc tân dược** dù mã bắt đầu 05 — người dùng xác nhận form đang sai, phân loại đúng theo chốt mã 05 = YHCT, giữ nguyên chốt. ZIP `His-L3-VDH-Tool-0.67-test-Chrome.zip` (chỉ Chrome, chưa Git/Release/Edge/Cốc Cốc). **Chưa nghiệm thu thêm thuốc thật.**


## 0.68 — Tiến trình + xuất file lỗi mọi chức năng

Mọi chức năng (**Nhân viên** reset mật khẩu, **Dược** thêm tương tác, **Dược** thêm thuốc DMDC SYT, **Cuối năm** tạo quyển) đều có tiến trình **Đang chạy x/tổng — Thành công, Đã có (nếu có), Lỗi** cập nhật từng mục, hiện ở section của chức năng, Sticky Action Bar và **Task Center (Nhiệm vụ)**. Mỗi chức năng có nút **Xuất file lỗi (n)** tải file **CSV** (BOM UTF-8, mở bằng Excel) gồm **Chức năng, Dòng/Mục lỗi, Mã, Tên, Lý do lỗi, Chi tiết, Thời gian** từng dòng; dòng chưa chạy do dừng đợt cũng vào file với lý do "Chưa chạy do dừng đợt". Task Center xuất riêng từng chức năng hoặc **Xuất file lỗi tất cả**. ZIP `His-L3-VDH-Tool-0.68-test-Chrome.zip` (chỉ Chrome, chưa Git/Release/Edge/Cốc Cốc). **Chưa nghiệm thu Chrome/HIS thật.**

## 0.69 — DMDC SYT điền thử 1 thuốc vào form trước khi Thêm

Import Excel xong, mỗi dòng thuốc có nút **Điền thử**: addon điền đủ 19 trường vào form HIS `/web_his/dmdc_vattu_soyte` (gồm combobox Tân dược/YHCT theo mã 05 = YHCT), **không lưu, không tự bấm Thêm**. Người dùng kiểm tra form, thấy đúng mới bấm **Thêm** trên form HIS hoặc nút **Thêm thuốc này** trên panel (thêm đúng 1 thuốc, kiểm chứng tải lại, tiến trình/xuất lỗi như hàng loạt). Chưa ở màn DMDC thì addon chuyển cùng tab sang màn đó, giữ danh sách import trong phiên và tự điền thử khi form nạp xong. Chạy hàng loạt giữ **Tạm dừng/Tiếp tục** (nút đổi nhãn/icon, tiến trình hiện "Tạm dừng — …"), Dừng, tiến trình Thành công/Đã có/Lỗi và Xuất file lỗi. ZIP `His-L3-VDH-Tool-0.69-test-Chrome.zip` (chỉ Chrome, chưa Git/Release/Edge/Cốc Cốc). **Chưa nghiệm thu Chrome/HIS thật.**

## 0.70 — Dược: Thêm Dược vật tư ngoài DM BHYT

Chức năng mới trong module **Dược** (route `/web_his/duocvattungoaidm`): nút **Xuất file mẫu** tải CSV mở bằng Excel gồm 19 cột theo form Thông tin dược vật tư, 6 cột bắt buộc đánh dấu **\*** (Tên vật tư, Đơn vị tính, Cách sử dụng, Đơn giá BV, Nhà sản xuất, Nước sản xuất), dòng hướng dẫn `#` và 1 dòng **VÍ DỤ** tự bỏ khi import. Người dùng điền rồi **import file mẫu đã điền** (.csv/.xlsx, đọc local): xem trước, check lẻ/Check all (dòng hợp lệ), dòng thiếu cột bắt buộc báo lỗi từng dòng và vào **Xuất file lỗi** ngay. Mỗi dòng có **Điền thử** vào form HIS (chưa lưu); **Thêm hàng loạt đã chọn** bỏ qua dòng đã có, điền form + bấm nút **Thêm** của form từng dòng (HAR không có API Thêm nên không đoán payload), kiểm chứng bằng API danh sách `dsvattu_theonhomngoaidm` tải lại. Tiến trình **Thành công/Đã có/Lỗi**, **Tạm dừng/Tiếp tục**, Dừng, Task Center, Xuất file lỗi như mọi chức năng. ZIP `His-L3-VDH-Tool-0.70-test-Chrome.zip` (chỉ Chrome, chưa Git/Release/Edge/Cốc Cốc). **Chưa nghiệm thu Chrome/HIS thật.**

## 0.71 — File mẫu Dược vật tư ngoài DM BHYT: Excel 3 sheet

Nút **Xuất file mẫu** tải file **.xlsx 3 sheet**: sheet1 **DM import** (19 cột theo form, 6 cột bắt buộc ghi rõ **\* (bắt buộc)** trong tiêu đề, dòng hướng dẫn `#`, 1 dòng **VÍ DỤ** tự bỏ khi import, dropdown chọn ở cột Loại vật tư/Là thuốc), sheet2 **Loại vật tư** (13 giá trị thật trên form để điền cột Loại vật tư), sheet3 **Là thuốc** (Thuốc tân dược/Chế phẩm YHCT/Vị thuốc YHCT/Vật tư y tế). **Import chỉ đọc sheet1** (sheet đầu theo workbook), sheet2/3 chỉ để tra/chọn. ZIP `His-L3-VDH-Tool-0.71-test-Chrome.zip` (chỉ Chrome, chưa Git/Release/Edge/Cốc Cốc). **Chưa nghiệm thu Chrome/HIS thật.**

## 0.72 — Dược vật tư ngoài DM BHYT: API Thêm trực tiếp

HAR bắt thêm thao tác Thêm thật: `GET /web_his/themvattungoaidm?url=<20 trường nối ```>&sothau=<số thầu>`, response `1` = đã tồn tại, `0` = thêm mới. **Thêm hàng loạt đã chọn** gọi API trực tiếp (tra mã Nhóm qua `dsnhomvattu`, mã hãng qua `timkiemtennhasx`, mã Loại/Là thuốc từ combobox form, mã nước từ danh sách/Việt Nam=39, DVTT từ phiên), giữ **Điền thử** điền form chưa lưu, tiến trình/Tạm dừng/Dừng/xuất file lỗi. ZIP `His-L3-VDH-Tool-0.72-test-Chrome.zip` (chỉ Chrome, chưa Git/Release/Edge/Cốc Cốc). **Chưa nghiệm thu Chrome/HIS thật bằng bản 0.72.**

## 0.73 — Bấm chức năng tự điều hướng đúng trang

Nguyên nhân 0.72 không điều hướng: rail và nút chức năng Dược chỉ đổi section trong panel, phải bấm thêm nút "Mở DM…" (Nhân viên/Cuối năm) hoặc không có nút mở (DMDC SYT/Dược vật tư ngoài DM BHYT), và `HIS_ROUTES` thiếu `dmdc`/`ngoaidm`. Bản 0.73: bấm rail hoặc nút chức năng là tự chuyển tab HIS hiện tại đến đúng trang — **Nhân viên** `/web_his/nhanvien`, **Tương tác thuốc** `/web_his/dmtuongtacthuoc`, **Thêm thuốc vào DMDC SYT** `/web_his/dmdc_vattu_soyte`, **Thêm Dược vật tư ngoài DM BHYT** `/web_his/duocvattungoaidm`, **Cuối năm** `/web_his/dm_laigiaynghiom`; thêm nút **Mở DM Nhà sản xuất** `/web_his/duoc_nhasx` trong chức năng DMDC SYT (trước đây chỉ ghi chữ). Rail Dược vào đúng chức năng Dược đang chọn, đang ở trang Dược thì không kéo khỏi luồng Load DM. Trước khi chuyển trang lưu import DMDC/ngoài DM + lựa chọn Nhân viên/cặp tương tác/đơn vị Cuối năm/năm đích vào sessionStorage, quay lại khôi phục. Chức năng đang chọn nổi bật rõ (nền/viền accent, badge **Đang dùng**, `aria-current`), nội dung chức năng không chọn tự ẩn, chỉ hiện nội dung chức năng đang chọn. ZIP `His-L3-VDH-Tool-0.73-test-Chrome.zip` (chỉ Chrome, chưa Git/Release/Edge/Cốc Cốc). **Chưa nghiệm thu Chrome/HIS thật bằng bản 0.73.**


## 0.74 — Sửa import file không hoạt động

Nguyên nhân: Side Panel nhận snapshot từ content script mỗi nhịp heartbeat 2,5 giây và render lại toàn bộ DOM (`root.innerHTML = ...`), thay luôn input file đang mở hộp chọn file; input bị tách khỏi cây nên sự kiện `change` khi chọn xong không nổi lên được, import mất lặng (cả DMDC SYT lẫn Dược vật tư ngoài DM BHYT, .xlsx/.csv). Bản 0.74: snapshot trùng nội dung thì bỏ render; đang mở hộp chọn file thì hoãn render tới khi chọn/hủy xong (kể cả hủy không phát `cancel`); kết quả import gửi về tab HIS có chờ/gửi lại khi tab vừa tự điều hướng chưa nạp xong; chọn lại cùng một file vẫn import được; snapshot không mang giá trị input file; DMDC đọc sheet đầu theo `workbook.xml`. ZIP `His-L3-VDH-Tool-0.74-test-Chrome.zip` (chỉ Chrome, chưa Git/Release/Edge/Cốc Cốc). **Chưa nghiệm thu Chrome/HIS thật bằng bản 0.74.**

## 0.75 — Tự load khi mở panel, click tên điền thử, thanh gọn, tự thêm nhà sản xuất

Theo ảnh/lỗi thật 0.74: (1) mở addon không tự load, phải tải lại trang — nay bấm icon addon mở Side Panel đồng thời tự gắn cầu nối vào tab HIS hiện tại (kể cả tab mở trước khi cài/cập nhật addon), panel tự kết nối/tự tải dữ liệu, không bắt F5; mở lại panel cũng tự tải phần chưa tải. (2) Điền thử không hoạt động — bỏ nút **Điền thử**, bấm thẳng vào **tên thuốc/dòng import** là tự điền thử vào form HIS (chưa lưu), thấy đúng mới bấm Thêm. (3) Thanh **Đã chọn** chữ dọc che giao diện — Sticky Action Bar gọn lại: tóm tắt bề ngang tối thiểu chữ ngang, nút tự xuống hàng, không che nội dung. (4) Bỏ nút **Mở DM Nhà sản xuất**: khi điền thử/chạy hàng loạt mà nhà sản xuất trong file chưa có trong danh sách, addon tự sang `/web_his/duoc_nhasx`, điền form Tên nhà sản xuất + bấm Thêm ngầm từng hãng (chưa có API thêm nhà SX nên không đoán payload), kiểm chứng tra lại được rồi quay về đúng chức năng tiếp tục điền thử/chạy hàng loạt; người dùng không phải thao tác. ZIP `His-L3-VDH-Tool-0.75-test-Chrome.zip` (chỉ Chrome, chưa Git/Release/Edge/Cốc Cốc). **Chưa nghiệm thu Chrome/HIS thật bằng bản 0.75.**


## 0.76 — Click thuốc ở nguyên màn, thêm nhà sản xuất ngầm tab nền

Theo ảnh thật 0.75 (click thuốc Tiêu trĩ Q bị kéo sang menu Nhà sản xuất): click tên thuốc DMDC SYT/ngoài DM **ở nguyên màn chức năng**, điền thử vào form tại chỗ. Nhà sản xuất chưa có: background mở **tab nền không active** `/web_his/duoc_nhasx`, điền form + bấm Thêm + kiểm chứng tra lại được, đóng tab nền rồi tiếp tục điền thử/Thêm hàng loạt ở tab người dùng đang xem; không điều hướng tab đang xem. Không thêm ngầm được thì báo rõ tên hãng tại panel (dòng hàng loạt vào tiến trình/file lỗi), vẫn ở màn chức năng. ZIP `His-L3-VDH-Tool-0.76-test-Chrome.zip` (chỉ Chrome, chưa Git/Release/Edge/Cốc Cốc). **Chưa nghiệm thu Chrome/HIS thật bằng bản 0.76.**

## 0.77 — Click thuốc chỉ điền thử, không thêm nhà sản xuất; chống trùng hãng

Người dùng báo mỗi lần bấm thuốc lại thêm mới nhà sản xuất một lần (trùng). Nguyên nhân: hàm điền thử DMDC SYT/ngoài DM gọi `ensureManufacturers` ngay khi click. Bản 0.77: **click tên thuốc/dòng chỉ điền thử vào form, chưa lưu, không kiểm tra/thêm nhà sản xuất, không mở tab nền**. Chỉ khi bấm **Thêm trên form HIS** (thuốc vừa điền thử), **Thêm thuốc này** hoặc **Thêm hàng loạt** addon mới kiểm tra hãng: **đã có rồi thì không thêm nữa** — chống trùng tuyệt đối bằng chuẩn hóa tên (bỏ dấu/hoa thường/dấu câu), tra cả hai nguồn `dmdc_vattu_soyte_hangsx` + `timkiemtennhasx` với tên đầy đủ và 30 ký tự đầu, nhớ hãng đã xác nhận trong phiên, khóa một lượt `ensureManufacturers` duy nhất, form ngầm ẩn kiểm tra lại ngay trước khi bấm Thêm. Kiểm tra hãng chạy ngầm bằng API; chưa có API thêm nhà SX nên chưa có hãng mới thêm bằng form `/web_his/duoc_nhasx` trong iframe ẩn `display:none` ngay trong trang chức năng đang hoạt động rồi thêm thuốc bằng API — không mở tab/link nhìn thấy, không điều hướng tab người dùng, xong gỡ iframe. ZIP `His-L3-VDH-Tool-0.77-test-Chrome.zip` (chỉ Chrome, chưa Git/Release/Edge/Cốc Cốc). **Chưa nghiệm thu Chrome/HIS thật bằng bản 0.77.**

## 0.78 — Sửa click tên thuốc không tự điền form DMDC SYT

Video thật 0.77: click Tiêu trĩ Q, combobox đổi sang Thuốc YHCT nhưng mọi ô chữ trống. Nguyên nhân: điền ô chữ trước rồi mới đổi combobox (HIS xóa form khi đổi phân loại) và `setHisField` focus+keyup từng ô kích hoạt autocomplete xóa giá trị; click còn qua đường dẫn vị trí phần tử dễ lệch snapshot. Bản 0.78: click gửi thẳng khóa dòng thuốc về tab HIS; chọn combobox Tân dược/YHCT **trước**, chờ ổn định, điền lặng (không focus/keyup) theo nhãn trường nhìn thấy, dự phòng id; đọc ngược kiểm chứng, ô bị xóa điền lại, panel báo **x/19 trường đọc ngược thật** hoặc lỗi rõ từng trường. Ngoài DM đọc ngược/điền lại tương tự. ZIP local `His-L3-VDH-Tool-0.78-test-Chrome.zip`; Release `v0.78-test` đủ 3 ZIP Chrome/Edge/Cốc Cốc, link cố định `releases/latest/download/His-L3-VDH-Tool-<Chrome|Edge|CocCoc>.zip`. **Chưa nghiệm thu Chrome/HIS thật bằng bản 0.78.**

## 0.79 — Nhật ký/Log request-response + Rollback + chọn 5/6 chữ số đuôi

Drawer thêm tab **Nhật ký** (rail **Log**): ghi request/response của addon và request trang HIS tự gọi, theo tác vụ từng đợt chạy; che token/cookie/mật khẩu/secret/Authorization/session/CCCD/SĐT/email/BHYT trước khi lưu/hiển thị/xuất; lọc/tìm không dấu theo chức năng/loại/kết quả, xem chi tiết từng dòng, **Copy** chi tiết/log đã lọc, **Xuất log** CSV mở Excel, lưu bền `chrome.storage.local` giới hạn 500 dòng/60 tác vụ/~1,5MB ký tự (bỏ request đọc HIS cũ trước), **Xóa log** có xác nhận. **Rollback theo tác vụ:** check từng mục → xem trước → xác nhận → chạy từng bước + đọc lại kiểm chứng + log rollback + khôi phục đơn vị gốc. Chỉ **Cuối năm** rollback tự động được (khôi phục tham số 86237/869994 về giá trị trước, tạm ngưng quyển đích đã tạo/kích hoạt, kích hoạt lại quyển cũ; quyển tạo mới không xóa được vì chưa có API xóa nên chỉ tạm ngưng; trạng thái hiện tại lệch trạng thái sau chạy thì báo xung đột, không ghi đè). Nhân viên reset/tương tác/DMDC SYT/ngoài DM BHYT/nhà sản xuất ghi rõ lý do không rollback tự động (chưa có thao tác ngược/API xóa đã xác minh, mật khẩu cũ không ghi lại). Cuối năm thêm ô **Số chữ số phần đuôi** chọn **5** (1–99999) hoặc **6** (1–999999, mặc định 6): xem trước, chạy thật, log và rollback đều ghi lựa chọn. ZIP `His-L3-VDH-Tool-0.79-test-Chrome.zip`; Git/Release v0.79-test đủ 3 bản Chrome/Edge/Cốc Cốc. **Chưa nghiệm thu Chrome/HIS thật bằng bản 0.79.**
