"use strict";
const assert = require("assert");
const crypto = require("crypto");
const path = require("path");

const root = path.resolve(__dirname, "..");
const dmdc = require(path.join(root, "dmdc.js"));
const ngoaidm = require(path.join(root, "ngoaidm.js"));
const param = require(path.join(root, "param.js"));
const audit = require(path.join(root, "audit.js"));
const staff = require(path.join(root, "staff.js"));
const session = require(path.join(root, "session.js"));
const yearend = require(path.join(root, "yearend.js"));
const patientSearch = require(path.join(root, "patient-search.js"));
const notice = require(path.join(root, "notice.js"));

let passed = 0;
async function check(name, fn) {
  await fn();
  passed++;
  console.log("PASS", name);
}

(async () => {
  // 1. DMDC SYT fixes
  await check("DMDC double-encode POST body và đổi + -> U002B ở 4 trường", () => {
    const tanDuocRow = {
      maThuoc: "40.1", tenThuoc: "Amox + Clav 1g (10%)",
      hoatChat: "Amoxicillin + Acid clavulanic",
      hamLuong: "875mg+125mg", maDuongDung: "1.01", duongDung: "Uống",
      nhaSx: "OPC", nuocSx: "Việt Nam", quyCach: "Hộp 14 viên",
      loai: "TAN_DUOC", ttThau: "45/QĐ-BV;2026", donGia: "5000",
      donGiaBh: "5000", dvt: "Viên", soLuong: "1000", soDangKy: "VD-123",
    };
    const parts = dmdc.dmdcPayloadParts(tanDuocRow, 1, 133);
    assert.strictEqual(parts.length, 21);
    assert.strictEqual(parts[0], "Amox U002B Clav 1g (10%)");
    assert.strictEqual(parts[3], "Amoxicillin U002B Acid clavulanic");
    assert.strictEqual(parts[4], "Amoxicillin U002B Acid clavulanic");
    assert.strictEqual(parts[5], "875mgU002B125mg");
    assert.strictEqual(parts[13], "1");
    const body = dmdc.dmdcPostBody(parts);
    assert.ok(body.startsWith("url="));
    assert.ok(body.includes("%2560%2560%2560"), "Phải double-encode ``` thành %2560%2560%2560");

    const yhctRow = Object.assign({}, tanDuocRow, { maThuoc: "05C.1", loai: "YHCT" });
    const yhctParts = dmdc.dmdcPayloadParts(yhctRow, 1, 133);
    assert.strictEqual(yhctParts[4], "0", "YHCT phải gửi HOACHAT_THEO_SDK = 0");
    assert.strictEqual(yhctParts[13], "0", "YHCT phải gửi lathuoc = 0");

    // Giữ nguyên khoảng trắng đầu/cuối và xuống dòng từ file Excel ánh xạ (không trim)
    const parsedExact = dmdc.dmdcRowsFromArrays([
      ["MA_THUOC", "TEN_THUOC", "TEN_HOAT_CHAT", "DON_VI_TINH", "HAM_LUONG",
        "DUONG_DUNG", "MA_DUONG_DUNG", "SO_DANG_KY", "SO_LUONG", "DON_GIA",
        "DON_GIA_BH", "QUY_CACH", "TT_THAU", "NHA_SX", "NUOC_SX"],
      ["05C.108", "Tiêu\ntrĩ Q ", "Hoạt  chất ", "Viên", "Cao đặc ", "Uống",
        "1.01", "VD-1", "3000", "8425", "8425", "Hộp 3 vỉ", "45/QĐ-BV;2026",
        "OPC", "Việt Nam"],
    ]);
    assert.strictEqual(parsedExact[0].tenThuoc, "Tiêu\ntrĩ Q ");
    assert.strictEqual(parsedExact[0].hoatChat, "Hoạt  chất ");
    assert.strictEqual(parsedExact[0].hamLuong, "Cao đặc ");

    // Khác bất kỳ trường nào (hoạt chất, giá tiền, hãng SX...) đều ra khóa khác -> thêm mới
    const k1 = dmdc.dmdcFullRowKey(tanDuocRow);
    const kDiffPrice = dmdc.dmdcFullRowKey(Object.assign({}, tanDuocRow, { donGia: "6000" }));
    const kDiffActive = dmdc.dmdcFullRowKey(Object.assign({}, tanDuocRow, { hoatChat: "Khác" }));
    assert.notStrictEqual(k1, kDiffPrice);
    assert.notStrictEqual(k1, kDiffActive);
    const kApiSame = dmdc.dmdcFullRowKey({
      MAHOATCHAT: "40.1", SO_DANGKY: "VD-123", TENTHUOC: "Amox + Clav 1g (10%)",
      HOATCHAT: "Amoxicillin + Acid clavulanic", HAMLUONG: "875mg+125mg",
      MADUONGDUNG: "1.01", DUONGDUNG: "Uống", DVT: "Viên", DONGGOI: "Hộp 14 viên",
      HANG_SANXUAT: "OPC", NUOC_SANXUAT: "Việt Nam", DONGIA: 5000, DONGIA_TT: 5000,
      SOLUONG: 1000, QUYETDINH: "45/QĐ-BV;2026", CONGBO: "2026",
    }, "1");
    assert.strictEqual(k1, kApiSame);
  });

  // 2. Ngoài DM BHYT fixes
  await check("Ngoài DM đủ 13 mã Loại vật tư, 4 mã Là thuốc, chuẩn giá 17.010 và escape +", () => {
    assert.strictEqual(Object.keys(ngoaidm.NGOAIDM_LOAI_VAT_TU_CODES).length, 13);
    assert.strictEqual(ngoaidm.NGOAIDM_LOAI_VAT_TU_CODES["Dược liệu YHCTR"], "VT");
    assert.strictEqual(ngoaidm.NGOAIDM_LOAI_VAT_TU_CODES["Vật tư"], "ALLVATTU");
    assert.strictEqual(ngoaidm.NGOAIDM_LOAI_VAT_TU_CODES["Vật tư tiêu hao"], "VT_TH");
    assert.strictEqual(Object.keys(ngoaidm.NGOAIDM_LA_THUOC_CODES).length, 4);
    assert.strictEqual(ngoaidm.NGOAIDM_LA_THUOC_CODES["Chế phẩm YHCT"], "0");
    assert.strictEqual(ngoaidm.NGOAIDM_LA_THUOC_CODES["Vị thuốc YHCT"], "2");

    const payload = ngoaidm.ngoaidmAddPayload({
      tenVatTu: "Thuốc A + B",
      hoatChat: "A + B",
      hamLuong: "500mg",
      donViTinh: "Viên",
      cachSuDung: "Uống",
      ghiChu: "",
      donGiaBv: "17.010",
      loaiHinh: "1",
      tamNgung: "Không",
      soGiayPhep: "VD-1",
      quyCach: "Hộp 10 viên",
      dangThuoc: "Viên nén",
      soThau: "163.499",
    }, { nhom: "500", dvtt: "74066", nhaSx: "5909", nuocSx: "39", laThuoc: "1" });
    assert.strictEqual(payload.fields.length, 20);
    assert.strictEqual(payload.fields[3], "Thuốc A %2B B");
    assert.strictEqual(payload.fields[4], "A %2B B");
    assert.strictEqual(payload.fields[9], "17010");
  });

  // 3. Tham số đơn vị: parse units + upsert + rollback
  await check("Tham số: trích danh sách đơn vị từ HTML /web_his/thietlapdonvi", () => {
    const html = '<select id="donvi_tl"><option value="-1">--Chọn--</option>' +
      '<option value="74066">TTYT Tân Uyên</option>' +
      '<option value="74071">TTYT Bến Cát</option></select>';
    const units = param.parseUnitsFromThietLapHtml(html);
    assert.deepStrictEqual(units, [
      { ma: "74066", ten: "TTYT Tân Uyên" },
      { ma: "74071", ten: "TTYT Bến Cát" },
    ]);
  });

  await check("Tham số: URL Thêm (4 trường) và Sửa (3 trường) khớp source HIS", () => {
    const addUrl = param.paramAddUrl("https://his.vn", "74066", "1", "Bật cảnh báo", "99999");
    assert.ok(addUrl.startsWith("https://his.vn/web_his/themthamsodonvi?url="));
    const addParts = decodeURIComponent(addUrl.split("url=")[1]).split("```");
    assert.deepStrictEqual(addParts, ["74066", "1", "Bật cảnh báo", "99999"]);

    const updUrl = param.paramUpdateUrl("https://his.vn", "74066", "0", "99999");
    assert.ok(updUrl.startsWith("https://his.vn/web_his/suathamsodonvi?url="));
    const updParts = decodeURIComponent(updUrl.split("url=")[1]).split("```");
    assert.deepStrictEqual(updParts, ["74066", "0", "99999"]);
  });

  await check("Tham số: Thêm mới khi chưa có, Sửa khi đã có, Rollback về oldValue hoặc 0", async () => {
    const db = {
      "74066": [{ MA_THAMSO: "86237", DVTT: "74066", TEN_THAMSO: "Số GNO", MOTA_THAMSO: "7406626" }],
      "74071": [],
      "74002": [{ MA_THAMSO: "86237", DVTT: "74002", TEN_THAMSO: "Số GNO", MOTA_THAMSO: "7400227" }],
    };
    const mockFetch = async (url) => {
      const u = new URL(url);
      if (u.pathname === "/web_his/danhsachthamsodonvi") {
        const dvtt = u.searchParams.get("dvtt");
        return { ok: true, status: 200, text: async () => JSON.stringify(db[dvtt] || []) };
      }
      if (u.pathname === "/web_his/themthamsodonvi") {
        const [dvtt, mota, ten, ma] = u.searchParams.get("url").split("```");
        db[dvtt] = db[dvtt] || [];
        db[dvtt].push({ MA_THAMSO: ma, DVTT: dvtt, TEN_THAMSO: ten, MOTA_THAMSO: mota });
        return { ok: true, status: 200, text: async () => "" };
      }
      if (u.pathname === "/web_his/suathamsodonvi") {
        const [dvtt, mota, ma] = u.searchParams.get("url").split("```");
        const hit = (db[dvtt] || []).find((r) => r.MA_THAMSO === ma);
        if (hit) hit.MOTA_THAMSO = mota;
        return { ok: true, status: 200, text: async () => "" };
      }
      return { ok: false, status: 404, text: async () => "" };
    };

    const units = [
      { ma: "74066", ten: "Đơn vị 1" },
      { ma: "74071", ten: "Đơn vị 2" },
      { ma: "74002", ten: "Đơn vị 3" },
    ];
    const rollbackItems = [];
    const res = await param.runParamBulk({
      fetchFn: mockFetch,
      origin: "https://his.vn",
      units,
      maThamSo: "86237",
      tenThamSo: "Số GNO",
      giaTri: "{ma}27",
      onRollbackItem: (it) => rollbackItems.push(it),
    });

    assert.strictEqual(res.updated, 1, "74066 phải được Sửa");
    assert.strictEqual(res.created, 1, "74071 phải được Thêm mới");
    assert.strictEqual(res.already, 1, "74002 đã đúng nên bỏ qua");
    assert.strictEqual(res.failed, 0);
    assert.strictEqual(db["74066"][0].MOTA_THAMSO, "7406627");
    assert.strictEqual(db["74071"][0].MOTA_THAMSO, "7407127");
    assert.strictEqual(rollbackItems.length, 2);

    const steps = param.planParamRollback(rollbackItems);
    assert.strictEqual(steps.length, 2);
    assert.strictEqual(steps[0].to, "7406626");
    assert.strictEqual(steps[1].to, "0");

    // Rollback cả 3 đơn vị (74066 -> oldValue 7406626; 74071 -> 0; 74002 không có lịch sử -> 0)
    const historyByUnit = {};
    rollbackItems.forEach((it) => { historyByUnit[it.data.dvtt] = it.data; });
    const rb = await param.runParamRollbackBulk({
      fetchFn: mockFetch,
      origin: "https://his.vn",
      units,
      maThamSo: "86237",
      historyByUnit,
      force: true,
    });
    assert.strictEqual(rb.restored, 1, "74066 phải về giá trị cũ");
    assert.strictEqual(rb.zeroed, 2, "74071 và 74002 phải về 0");
    assert.strictEqual(rb.failed, 0);
    assert.strictEqual(db["74066"][0].MOTA_THAMSO, "7406626");
    assert.strictEqual(db["74071"][0].MOTA_THAMSO, "0");
    assert.strictEqual(db["74002"][0].MOTA_THAMSO, "0");
    assert.ok(audit.AUDIT_FEATURES.params);
  });

  await check("Tham số: log lần cuối đã sửa theo đơn vị (tham số nào, cũ -> mới, rollback)", () => {
    const tasks = [{
      feature: "params",
      startedAt: "2027-01-02T06:00:00.000Z",
      rollbackItems: [
        {
          at: "2027-01-02T06:01:00.000Z",
          rolledBack: false,
          data: {
            dvtt: "74066", tenDonVi: "TTYT Tân Uyên",
            maThamSo: "86237", tenThamSo: "Số GNO",
            action: "updated", oldValue: "7406626", newValue: "7406627",
          },
        },
        {
          at: "2027-01-02T06:02:00.000Z",
          rolledBack: true,
          rolledBackAt: "2027-01-02T06:05:00.000Z",
          rolledBackTo: "0",
          data: {
            dvtt: "74071", tenDonVi: "TTYT Bến Cát",
            maThamSo: "99999", tenThamSo: "Bật test",
            action: "created", oldValue: null, newValue: "1",
          },
        },
      ],
    }];
    const map = param.paramLastChangesByUnit(tasks, {}, "");
    assert.strictEqual(Object.keys(map).length, 2);
    const txt1 = param.formatParamLastChange(map["74066"]);
    assert.ok(txt1.includes("Tham số 86237 (Số GNO)"));
    assert.ok(txt1.includes('cũ "7406626" → mới "7406627"'));
    const txt2 = param.formatParamLastChange(map["74071"]);
    assert.ok(txt2.includes('cũ "(chưa có)" → mới "1"'));
    assert.ok(txt2.includes('Đã Rollback → "0"'));
  });

  await check("Đồng bộ 118 đơn vị sống: giữ tuyen_bv, Cuối năm lọc mã 1 cấp Sở, Tham số giữ đủ", () => {
    const live = [
      { ma: "1", ten: "Sở Y tế" },
      { ma: "74066", ten: "TTYT Tân Uyên" },
      { ma: "74999", ten: "Đơn vị mới" },
    ];
    const stat = [{ ma: "74066", ten: "TTYT Tân Uyên cũ", tuyen_bv: 2 }];
    const forYearEnd = param.mergeLiveAndStaticUnits(live, stat, { excludeProvincial: true });
    assert.strictEqual(forYearEnd.length, 2);
    assert.strictEqual(forYearEnd[0].ma, "74066");
    assert.strictEqual(forYearEnd[0].tuyen_bv, 2);
    assert.strictEqual(forYearEnd[1].ma, "74999");

    const forParams = param.mergeLiveAndStaticUnits(live, stat, { excludeProvincial: false });
    assert.strictEqual(forParams.length, 3);
    assert.strictEqual(forParams[0].ma, "1");
  });

  await check("Nhân viên: MD5 khớp Node crypto, kiểm tra độ mạnh mật khẩu và body doimatkhauthanhvien", () => {
    for (const s of ["", "His@2016", "Abc@12345", "MậtKhẩu@2027!"]) {
      const expected = crypto.createHash("md5").update(s, "utf8").digest("hex");
      assert.strictEqual(staff.staffMd5(s), expected, "MD5 sai cho: " + s);
    }
    assert.strictEqual(staff.validateStaffCustomPassword("").ok, true);
    assert.strictEqual(staff.validateStaffCustomPassword("His@2016").ok, false);
    assert.strictEqual(staff.validateStaffCustomPassword("short1!").ok, false);
    assert.strictEqual(staff.validateStaffCustomPassword("alllower@123").ok, false);
    assert.strictEqual(staff.validateStaffCustomPassword("ALLUPPER@123").ok, false);
    assert.strictEqual(staff.validateStaffCustomPassword("NoNumber@abc").ok, false);
    assert.strictEqual(staff.validateStaffCustomPassword("NoSpecial123").ok, false);
    assert.strictEqual(staff.validateStaffCustomPassword("HisL3@2027").ok, true);

    const body = staff.staffChangePasswordBody("nv_test", "HisL3@2027");
    const params = new URLSearchParams(body);
    assert.strictEqual(params.get("tendn"), "nv_test");
    assert.strictEqual(
      params.get("matkhaucu"),
      crypto.createHash("md5").update("His@2016", "utf8").digest("hex")
    );
    assert.strictEqual(
      params.get("matkhaumoi"),
      crypto.createHash("md5").update("HisL3@2027", "utf8").digest("hex")
    );
  });

  await check("Điều hướng: Tham số tự nhận route /web_his/cauhinhhoadondientu", () => {
    assert.strictEqual(session.HIS_ROUTES.params, "/web_his/cauhinhhoadondientu");
    assert.strictEqual(session.pageKindFromPath("/web_his/cauhinhhoadondientu"), "params");
    assert.ok(session.screenLabel("params").includes("Tham số"));
  });

  await check("Thêm GCS-GCT-GNO: thêm mới GCS (7 số) + GCT + tự tạm ngưng cũ + khôi phục gốc", async () => {
    let currentDvtt = "74999";
    const gcsDb = {
      "74999": [{ DVTT: "74999", MAQUYEN: 1, TENQUYENCHUNGSINH: "GiayChungSinh2026", HOATDONG: 1, SOBATDAU: "0000001", SOKETTHUC: 99999, SOHIENTAI: "0000005" }],
    };
    const gctDb = {
      "74999": [{ DVTT: "74999", MAQUYEN: 2, TENQUYEN: "BaoTu2026", HOATDONG: 1, SOBATDAU: "0000001", SOKETTHUC: "0099999", SOHIENTAI: "0000001" }],
    };
    const calls = [];
    const mockFetch = async (url, opts) => {
      calls.push({ url, method: (opts && opts.method) || "GET", body: opts && opts.body });
      const u = new URL(url);
      if (u.pathname === "/web_his/thaydoidonvi") {
        currentDvtt = u.searchParams.get("madonvi");
        return { ok: true, status: 200, text: async () => "SUCCESS" };
      }
      if (u.pathname === "/web_his/danhsach_quyenchungsinh") {
        return { ok: true, status: 200, text: async () => JSON.stringify(gcsDb[currentDvtt] || []) };
      }
      if (u.pathname === "/web_his/capnhat_giaychungsinh") {
        return { ok: true, status: 200, text: async () => "1" };
      }
      if (u.pathname === "/web_his/themquyen_giaychungsinh") {
        const raw = decodeURIComponent(new URLSearchParams(opts.body).get("url"));
        const parts = raw.split("```");
        assert.strictEqual(parts[0], "GiayChungSinh2027");
        assert.strictEqual(parts[1], "0000001");
        assert.strictEqual(parts[2], "0099999");
        assert.strictEqual(parts[4], "1");
        return { ok: true, status: 200, text: async () => "0" };
      }
      if (u.pathname === "/web_his/dsQuyenChungTu") {
        return { ok: true, status: 200, text: async () => JSON.stringify(gctDb[currentDvtt] || []) };
      }
      if (u.pathname === "/web_his/capNhatQuyenChungTu") {
        return { ok: true, status: 200, text: async () => "Cập nhật thành công" };
      }
      if (u.pathname === "/web_his/themQuyenChungTu") {
        assert.strictEqual(u.searchParams.get("tenQuyen"), "BaoTu2027");
        assert.strictEqual(u.searchParams.get("soBatDau"), "0000001");
        assert.strictEqual(u.searchParams.get("soKetThuc"), "0099999");
        assert.strictEqual(u.searchParams.get("hoatDong"), "1");
        return { ok: true, status: 200, text: async () => "Thêm thành công" };
      }
      return { ok: false, status: 404, text: async () => "" };
    };
    const res = await yearend.runYearEndBulk({
      fetchFn: mockFetch,
      origin: "https://his.vn",
      originUnit: "74999",
      units: [{ ma: "74999", ten: "Đơn vị Test" }],
      targetYear: "2027",
      bookTypes: { gno: false, gcs: true, gct: true },
      gcsConfig: { tenQuyen: "GiayChungSinh{nam}", soBatDau: "0000001", soKetThuc: "0099999", suspendOld: true },
      gctConfig: { tenQuyen: "BaoTu{nam}", soBatDau: "0000001", soKetThuc: "0099999", suspendOld: true },
    });
    assert.strictEqual(res.success, 1);
    assert.strictEqual(res.failed, 0);
    assert.strictEqual(res.restored, true);
    assert.strictEqual(currentDvtt, "74999");
    assert.ok(calls.some((c) => c.url.includes("themquyen_giaychungsinh")));
    assert.ok(calls.some((c) => c.url.includes("themQuyenChungTu")));
  });

  await check("Tra cứu BN liên đơn vị: tìm theo BHYT, Họ tên, CCCD ra đủ Tên/Ngày/Phòng/Khoa/Đơn vị", async () => {
    const units = [
      { ma: "74066", ten: "TTYT Tân Uyên" },
      { ma: "74050", ten: "TTYT Bến Cát" },
    ];
    const mockFetch = async (url) => {
      const u = new URL(url);
      if (u.pathname === "/web_his/timkiembntheobhyt") {
        return { ok: true, status: 200, text: async () => JSON.stringify([{ MA_BENH_NHAN: "48656119", TEN_BENH_NHAN: "NGUYEN VAN B" }]) };
      }
      if (u.pathname === "/web_his/mayte_theohotenbenhnhan") {
        return { ok: true, status: 200, text: async () => JSON.stringify([{ MA_BENH_NHAN: "48656119", TEN_BENH_NHAN: "NGUYEN VAN B" }]) };
      }
      if (u.pathname === "/web_his/danhsachlichsukham") {
        return { ok: true, status: 200, text: async () => JSON.stringify([
          { DVTT: "74050", TEN_DONVI: "TTYT Bến Cát", MA_BENH_NHAN: "48656119", ID_TIEPNHAN: "2027_01_02_1", THOI_GIAN_TIEP_NHAN: "02/01/2027" },
          { DVTT: "74066", TEN_DONVI: "TTYT Tân Uyên", MA_BENH_NHAN: "48656119", ID_TIEPNHAN: "2027_01_01_5", THOI_GIAN_TIEP_NHAN: "01/01/2027" },
        ]) };
      }
      if (u.pathname === "/web_his/dstn_theongay") {
        const dvtt = u.searchParams.get("dvtt");
        if (dvtt === "74050") {
          return { ok: true, status: 200, text: async () => JSON.stringify([{
            DVTT: "74050", ID_TIEPNHAN: "2027_01_02_1", MA_BENH_NHAN: 48656119,
            TEN_BENH_NHAN: "NGUYEN VAN B", CMT_BENHNHAN: "074090001234",
            SO_THE_BHYT: "GD4797408299394", NGAYGIOTIEPNHAN: "02/01/2027 06:40",
            TEN_PHONG_BENH: "Phòng cấp cứu", TRANG_THAI: 7, TRANGTHAI: "Nhập viện",
            TRANG_THAI_THANHTOAN_BN: 0, TRANG_THAI_THANHTOAN_BN_CHU: "Chưa thanh toán",
          }]) };
        }
        return { ok: true, status: 200, text: async () => "[]" };
      }
      if (u.pathname === "/web_his/hienthithongtinbenhnhannoitru_theongay") {
        const rawUrl = decodeURIComponent(u.searchParams.get("url") || "");
        const parts = rawUrl.split("```");
        const loaibc = parts[6];
        if (loaibc === "0") {
          return { ok: true, status: 200, text: async () => JSON.stringify([{
            MABENHNHAN: "48656119", TEN_BENH_NHAN: "NGUYEN VAN B",
            SOBENHAN: "BA001", KHOA_DIEUTRI: "Khoa Nội tổng hợp",
            NGAYVAO: "02/01/2027 07:00", NGAYRA: "", TRANGTHAI: "Đang điều trị",
          }]) };
        }
        if (loaibc === "1") {
          return { ok: true, status: 200, text: async () => JSON.stringify([{
            MABENHNHAN: "48656119", TEN_BENH_NHAN: "NGUYEN VAN B",
            SOBENHAN: "BANT002", KHOA_DIEUTRI: "Khoa Khám bệnh",
            NGAYVAO: "01/01/2027 08:00", NGAYRA: "", TRANGTHAI: "Đang điều trị BANT",
          }]) };
        }
        return { ok: true, status: 200, text: async () => "[]" };
      }
      return { ok: false, status: 404, text: async () => "" };
    };

    const byBhyt = await patientSearch.searchPatientAcrossUnits({
      fetchFn: mockFetch, origin: "https://his.vn", searchType: "bhyt",
      query: "GD4797408299394", days: 7, currentUnit: "74066", onlyOtherUnits: true, units,
    });
    assert.strictEqual(byBhyt.results.length, 2, "Phải trả cả Nội trú và BA Ngoại trú (BANT)");
    const noitruItem = byBhyt.results.find((r) => r.loaiKham === "Nội trú");
    const bantItem = byBhyt.results.find((r) => r.loaiKham === "BA Ngoại trú");
    assert.ok(noitruItem, "Thiếu kết quả Nội trú");
    assert.ok(bantItem, "Thiếu kết quả BA Ngoại trú");
    assert.strictEqual(noitruItem.tenBenhNhan, "NGUYEN VAN B");
    assert.strictEqual(noitruItem.phong, "Phòng cấp cứu");
    assert.strictEqual(noitruItem.khoa, "Khoa Nội tổng hợp");
    assert.strictEqual(noitruItem.maDonVi, "74050");
    assert.strictEqual(noitruItem.tenDonVi, "TTYT Bến Cát");
    assert.strictEqual(noitruItem.dangKham, true);
    assert.strictEqual(bantItem.khoa, "Khoa Khám bệnh");
    assert.strictEqual(bantItem.soBenhAn, "BANT002");

    const byName = await patientSearch.searchPatientAcrossUnits({
      fetchFn: mockFetch, origin: "https://his.vn", searchType: "name",
      query: "Nguyễn Văn B", days: 7, currentUnit: "74066", onlyOtherUnits: true, units,
    });
    assert.strictEqual(byName.results.length, 2);
    assert.strictEqual(byName.results[0].maDonVi, "74050");

    const byCccd = await patientSearch.searchPatientAcrossUnits({
      fetchFn: mockFetch, origin: "https://his.vn",
      query: "074090001234", days: 7, currentUnit: "74066", onlyOtherUnits: true, units,
    });
    assert.strictEqual(byCccd.results.length, 2);
    assert.ok(byCccd.results.some((r) => r.loaiKham === "Nội trú" && r.khoa === "Khoa Nội tổng hợp"));
    assert.ok(byCccd.results.some((r) => r.loaiKham === "BA Ngoại trú" && r.khoa === "Khoa Khám bệnh"));

    assert.strictEqual(patientSearch.detectPatientSearchType("074090001234").type, "cccd");
    assert.strictEqual(patientSearch.detectPatientSearchType("GD4797408299394").type, "bhyt");
    assert.strictEqual(patientSearch.detectPatientSearchType("GD479740829939412").type, "bhyt");
    assert.strictEqual(patientSearch.detectPatientSearchType("Nguyễn Văn B").type, "name");
    assert.deepStrictEqual(
      patientSearch.psSplitDateRange("2026-12-03", "2027-01-02"),
      [
        { fromDate: "2026-12-03", toDate: "2026-12-31" },
        { fromDate: "2027-01-01", toDate: "2027-01-02" },
      ]
    );
  });

  await check("Thông báo 118 đơn vị: quét TB đang chạy, vô hiệu lực về n-1, ghi đè dòng sẵn có tại 74066", async () => {
    const now = new Date(2027, 0, 2); // 2027-01-02 -> n-1 = 2027-01-01
    const updatedCalls = [];
    const mockFetch = async (url, opts) => {
      const u = new URL(url);
      if (u.pathname === "/web_his/danhsachthongbao") {
        const dvtt = u.searchParams.get("dvtt");
        if (dvtt === "74110") {
          return { ok: true, status: 200, text: async () => JSON.stringify([{
            ID: 1, DVTT: "74110", NOIDUNG: "TB cũ QĐ 697",
            NGUOITHONGBAO: "ADMIN", NGAYGIO_BATDAU: "01/07/2026",
            NGAYGIO_KETTHUC: "31/07/2030", TBNGAYLETET: 0, TOANTINH: 1,
          }]) };
        }
        if (dvtt === "74066") {
          return { ok: true, status: 200, text: async () => JSON.stringify([{
            ID: 5, DVTT: "74066", NOIDUNG: "TB cũ hết hạn",
            NGUOITHONGBAO: "ADMIN", NGAYGIO_BATDAU: "12/04/2023",
            NGAYGIO_KETTHUC: "21/04/2025", TBNGAYLETET: 0, TOANTINH: 0,
          }]) };
        }
        return { ok: true, status: 200, text: async () => "[]" };
      }
      if (u.pathname === "/web_his/suathongbao") {
        const parts = decodeURIComponent(u.searchParams.get("url")).split("```");
        updatedCalls.push(parts);
        return { ok: true, status: 200, text: async () => "" };
      }
      if (u.pathname === "/web_his/themthongbao") {
        throw new Error("Không được gọi themthongbao khi 74066 đã có dòng để ghi đè");
      }
      if (u.pathname === "/web_his/thongbao_select") {
        return { ok: true, status: 200, text: async () => "Thông báo mới toàn tỉnh" };
      }
      return { ok: false, status: 404, text: async () => "" };
    };
    const res = await notice.publishGlobalNotice({
      fetchFn: mockFetch,
      origin: "https://his.vn",
      dvtt: "74066",
      content: "Thông báo mới toàn tỉnh",
      fromDate: "2027-01-02",
      toDate: "2027-02-01",
      expireExisting: true,
      units: [{ ma: "74066", ten: "TTYT Tân Uyên" }, { ma: "74110", ten: "TYT Long Hòa" }],
      now,
    });
    assert.strictEqual(res.mode, "updated");
    assert.strictEqual(res.noticeId, "5");
    assert.strictEqual(res.expired.length, 1);
    assert.strictEqual(res.expired[0].dvtt, "74110");
    assert.strictEqual(res.expired[0].expiredTo, "2027-01-01");
    const expireCall = updatedCalls.find((p) => p[4] === "74110");
    const overwriteCall = updatedCalls.find((p) => p[4] === "74066");
    assert.strictEqual(expireCall[2], "2027-01-01", "Phải đưa ngày kết thúc TB cũ về n-1");
    assert.strictEqual(expireCall[7], "0", "Phải tắt TOANTINH = 0");
    assert.strictEqual(overwriteCall[0], "5", "Phải ghi đè đúng ID 5 tại 74066");
    assert.strictEqual(overwriteCall[3], "Thông báo mới toàn tỉnh");
    assert.strictEqual(overwriteCall[7], "1", "Phải bật TOANTINH = 1");
    assert.strictEqual(res.liveBanner, "Thông báo mới toàn tỉnh");
  });

  await check("GNO tự động thêm tham số 869994 nếu đơn vị chưa có (allowAddMissingParams)", async () => {
    const books = [{
      DVTT: "74047", MAQUYEN: "1", TENQUYEN: "GNO_2026", KYHIEUQUYEN: "74047_GNO_2026",
      NGAYTAO: "01/01/2026", SOBATDAU: "1", SOKETTHUC: "999999", SOHIENTAI: "50",
      SOCHUSOSAU: "6", TRANGTHAI: "1", MAX1: "2",
    }];
    const params = { "86237": "7404726" }; // Thiếu 869994 như các trạm y tế thực tế
    const addedParams = [];
    const mockFetch = async (url) => {
      const u = new URL(url);
      if (u.pathname === "/web_his/ds_quyenbienlai_giaynghiom_all") {
        return { ok: true, status: 200, text: async () => JSON.stringify(books) };
      }
      if (u.pathname === "/web_his/danhsachthamsodonvi") {
        const rows = Object.entries(params).map(([k, v]) => ({
          MA_THAMSO: k, DVTT: "74047", TEN_THAMSO: "TS", MOTA_THAMSO: v,
        }));
        return { ok: true, status: 200, text: async () => JSON.stringify(rows) };
      }
      const parts = (u.searchParams.get("url") || "").split("```");
      if (u.pathname === "/web_his/capnhatquyenbienlai_giaynghiom") {
        const b = books.find((x) => x.MAQUYEN === parts[0]);
        if (b) b.TRANGTHAI = parts[8];
        return { ok: true, status: 200, text: async () => "" };
      }
      if (u.pathname === "/web_his/themquyenbienlai_giaynghiom") {
        books.push({
          DVTT: "74047", MAQUYEN: parts[0], TENQUYEN: parts[1], SOCHUSOSAU: parts[2],
          SOBATDAU: parts[3], SOKETTHUC: parts[4], SOHIENTAI: parts[5],
          KYHIEUQUYEN: parts[6], NGAYTAO: parts[7], TRANGTHAI: parts[8], MAX1: "3",
        });
        return { ok: true, status: 200, text: async () => "" };
      }
      if (u.pathname === "/web_his/suathamsodonvi") {
        params[parts[2]] = parts[1];
        return { ok: true, status: 200, text: async () => "" };
      }
      if (u.pathname === "/web_his/themthamsodonvi") {
        addedParams.push(parts);
        params[parts[3]] = parts[1];
        return { ok: true, status: 200, text: async () => "" };
      }
      return { ok: false, status: 404, text: async () => "" };
    };
    const res = await yearend.runYearEndBook({
      fetchFn: mockFetch, origin: "https://ytel2-binhduong.vnpthis.vn",
      unitCode: "74047", targetYear: 2027, today: "02/01/2027",
      allowAddMissingParams: true, log: () => {},
    });
    assert.strictEqual(res.status, "done");
    assert.strictEqual(addedParams.length, 1);
    assert.strictEqual(addedParams[0][0], "74047");
    assert.strictEqual(addedParams[0][1], "7404727");
    assert.strictEqual(addedParams[0][3], "869994");
    assert.strictEqual(params["86237"], "7404727");
    assert.strictEqual(params["869994"], "7404727");
    assert.ok(books.some((b) => b.TENQUYEN === "GNO_2027" && b.TRANGTHAI === "1"));
  });

  await check("Loại bỏ 13 đơn vị không dùng khỏi danh sách sống của addon", async () => {
    const html = '<select id="donvi_tl">' +
      '<option value="1">Sở y tế</option>' +
      '<option value="74169">PK Đại Minh Phước</option>' +
      '<option value="74002">BV YHCT</option>' +
      '<option value="74004">BV Phụ Sản Nhi</option>' +
      '<option value="74007">TTCS SKSS</option>' +
      '<option value="74028">TTYT Dĩ An</option>' +
      '<option value="74115">BV Cao su Dầu Tiếng</option>' +
      '<option value="74149">PK Ngọc Hồng</option>' +
      '<option value="74211">PK Bạch Đằng</option>' +
      '<option value="74988">PK Sài Gòn - Tân Bình</option>' +
      '<option value="74996">CDC Bình Dương</option>' +
      '<option value="82023">Gò Công Test</option>' +
      '<option value="96014">BVĐK Trần Văn Thời</option>' +
      '<option value="74066">TTYT Tân Uyên</option>' +
      '<option value="74050">TTYT Bến Cát</option>' +
      "</select>";
    const kept = await param.loadParamUnits(
      async () => ({ ok: true, status: 200, text: async () => html }),
      "https://his.vn"
    );
    assert.deepStrictEqual(kept.map((u) => u.ma), ["74066", "74050"]);
  });

  console.log("ALL PASSED (" + passed + " checks)");
})().catch((err) => {
  console.error("FAIL:", err);
  process.exit(1);
});
