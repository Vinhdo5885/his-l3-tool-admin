// Danh sách đơn vị Cuối năm — sinh tự động từ
// ../danh-sach-don-vi-tuyen4-74.json (103 đơn vị mã 74: tuyến 4 còn lại
// sau loại trừ + tuyến 3 bổ sung; trường ma/ten; nguồn và ngày
// đọc ghi trong file JSON đó).
// Không sửa tay từng dòng trong logic; cần cập nhật thì sinh lại file
// này từ JSON rồi tăng phiên bản addon.
// Chống tiêm trùng khi reload/cập nhật addon: bọc IIFE, guard theo
// phiên bản trên globalThis như các module khác.
;(function () {
"use strict";
const __hisL3ModuleVersion = "0.67.0";
const __hisL3Modules = globalThis.__hisL3VdhToolModules ||
  (globalThis.__hisL3VdhToolModules = {});
if (__hisL3Modules.yearendUnits === __hisL3ModuleVersion) return;
const YEAR_END_UNITS = [
 {
  "ma": "74008",
  "ten": "Phòng khám đa khoa thuộc Trạm Y tế phường Thủ Dầu Một",
  "tuyen_bv": 4
 },
 {
  "ma": "74009",
  "ten": "Điểm Y tế của TYT Phường Chánh Hiệp",
  "tuyen_bv": 4
 },
 {
  "ma": "74010",
  "ten": "Trạm Y tế Phường Phú Cường",
  "tuyen_bv": 4
 },
 {
  "ma": "74011",
  "ten": "Điểm Y tế của TYT Phường Phú Lợi",
  "tuyen_bv": 4
 },
 {
  "ma": "74012",
  "ten": "Điểm y tế 2 của TYT P.Thủ Dầu Một",
  "tuyen_bv": 4
 },
 {
  "ma": "74013",
  "ten": "Trạm Y tế Phường Hiệp Thành",
  "tuyen_bv": 4
 },
 {
  "ma": "74014",
  "ten": "Điểm y tế 1 của TYT P.Thủ Dầu Một",
  "tuyen_bv": 4
 },
 {
  "ma": "74015",
  "ten": "Điểm Y tế 1 - Trạm Y tế phường Bình Dương",
  "tuyen_bv": 4
 },
 {
  "ma": "74016",
  "ten": "Trạm Y tế Phường Chánh Hiệp",
  "tuyen_bv": 4
 },
 {
  "ma": "74017",
  "ten": "Trạm Y tế Phường Chánh Mỹ",
  "tuyen_bv": 4
 },
 {
  "ma": "74018",
  "ten": "Điểm y tế 2 Trạm y tế phường Phú An",
  "tuyen_bv": 4
 },
 {
  "ma": "74019",
  "ten": "Trạm Y tế Phường Phú Lợi",
  "tuyen_bv": 4
 },
 {
  "ma": "74020",
  "ten": "Trạm Y tế Phường Hiệp An",
  "tuyen_bv": 4
 },
 {
  "ma": "74026",
  "ten": "CTCP Bệnh viện Đa khoa Năm Anh",
  "tuyen_bv": 3
 },
 {
  "ma": "74029",
  "ten": "Trạm y tế phường Dĩ An",
  "tuyen_bv": 4
 },
 {
  "ma": "74030",
  "ten": "Điểm y tế 2 của TYT phường Dĩ An",
  "tuyen_bv": 4
 },
 {
  "ma": "74031",
  "ten": "Điểm y tế 1 của TYT phường Dĩ An",
  "tuyen_bv": 4
 },
 {
  "ma": "74032",
  "ten": "Trạm y tế phường Đông Hòa",
  "tuyen_bv": 4
 },
 {
  "ma": "74033",
  "ten": "Điểm y tế 2 của TYT phường Đông Hòa",
  "tuyen_bv": 4
 },
 {
  "ma": "74034",
  "ten": "Trạm y tế phường Tân Đông Hiệp",
  "tuyen_bv": 4
 },
 {
  "ma": "74035",
  "ten": "Điểm y tế 1 của TYT phường Đông Hòa",
  "tuyen_bv": 4
 },
 {
  "ma": "74039",
  "ten": "Trung tâm y tế thành phố Thuận An",
  "tuyen_bv": 3
 },
 {
  "ma": "74040",
  "ten": "Trạm Y tế Phường Lái Thiêu",
  "tuyen_bv": 4
 },
 {
  "ma": "74041",
  "ten": "Phòng khám ĐKKV An Thạnh",
  "tuyen_bv": 4
 },
 {
  "ma": "74042",
  "ten": "Phòng khám ĐKKV Bình Chuẩn",
  "tuyen_bv": 4
 },
 {
  "ma": "74043",
  "ten": "Phòng khám ĐKKV An Phú",
  "tuyen_bv": 4
 },
 {
  "ma": "74044",
  "ten": "Trạm Y tế Xã An Sơn",
  "tuyen_bv": 4
 },
 {
  "ma": "74045",
  "ten": "Trạm Y tế Phường Hưng Định",
  "tuyen_bv": 4
 },
 {
  "ma": "74046",
  "ten": "Phòng khám ĐKKV Thuận Giao",
  "tuyen_bv": 4
 },
 {
  "ma": "74047",
  "ten": "Trạm Y tế Phường Bình Nhâm",
  "tuyen_bv": 4
 },
 {
  "ma": "74048",
  "ten": "Phòng khám ĐKKV Bình Hòa",
  "tuyen_bv": 4
 },
 {
  "ma": "74049",
  "ten": "Phòng khám ĐKKV Vĩnh Phú",
  "tuyen_bv": 4
 },
 {
  "ma": "74050",
  "ten": "TRUNG TÂM Y TẾ KHU VỰC BẾN CÁT",
  "tuyen_bv": 3
 },
 {
  "ma": "74051",
  "ten": "Trạm y tế Xã Bàu Bàng",
  "tuyen_bv": 4
 },
 {
  "ma": "74052",
  "ten": "Trạm y tế phường Bến Cát",
  "tuyen_bv": 4
 },
 {
  "ma": "74053",
  "ten": "Trạm Y tế Xã Cây Trường II",
  "tuyen_bv": 4
 },
 {
  "ma": "74054",
  "ten": "Trạm Y tế Xã Trừ Văn Thố",
  "tuyen_bv": 4
 },
 {
  "ma": "74055",
  "ten": "Điểm y tế của TYT P.Long Nguyên",
  "tuyen_bv": 4
 },
 {
  "ma": "74056",
  "ten": "Điểm y tế 1 của Trạm Y tế phường Bến Cát",
  "tuyen_bv": 4
 },
 {
  "ma": "74057",
  "ten": "Trạm y tế phường Thới Hòa",
  "tuyen_bv": 4
 },
 {
  "ma": "74058",
  "ten": "TYT Xã Chánh Phú Hòa",
  "tuyen_bv": 4
 },
 {
  "ma": "74059",
  "ten": "Điểm Y tế của TYT phường Hòa Lợi",
  "tuyen_bv": 4
 },
 {
  "ma": "74060",
  "ten": "Trạm Y tế Phường Hòa Lợi",
  "tuyen_bv": 4
 },
 {
  "ma": "74061",
  "ten": "Trạm Y tế phường Tây Nam",
  "tuyen_bv": 4
 },
 {
  "ma": "74062",
  "ten": "Trạm Y tế Phường Long Nguyên",
  "tuyen_bv": 4
 },
 {
  "ma": "74063",
  "ten": "Điểm y tế của TYT phường Chánh Phú Hoà",
  "tuyen_bv": 4
 },
 {
  "ma": "74064",
  "ten": "Điểm Y tế của TYT Bến Cát",
  "tuyen_bv": 4
 },
 {
  "ma": "74065",
  "ten": "Trạm Y tế Phường Phú An",
  "tuyen_bv": 4
 },
 {
  "ma": "74066",
  "ten": "Trung tâm y tế thành phố Tân Uyên",
  "tuyen_bv": 3
 },
 {
  "ma": "74067",
  "ten": "Trạm Y tế Thị trấn Uyên Hưng",
  "tuyen_bv": 4
 },
 {
  "ma": "74068",
  "ten": "Trạm Y tế Phường Tân Khánh",
  "tuyen_bv": 4
 },
 {
  "ma": "74069",
  "ten": "Trạm Y tế Xã Tân Bình",
  "tuyen_bv": 4
 },
 {
  "ma": "74070",
  "ten": "Trạm Y tế Xã Vĩnh Tân",
  "tuyen_bv": 4
 },
 {
  "ma": "74071",
  "ten": "Trạm Y tế Xã Phú Chánh",
  "tuyen_bv": 4
 },
 {
  "ma": "74072",
  "ten": "Trạm Y tế Xã Tân Vĩnh Hiệp",
  "tuyen_bv": 4
 },
 {
  "ma": "74074",
  "ten": "Trạm Y tế phường Thái Hòa",
  "tuyen_bv": 4
 },
 {
  "ma": "74075",
  "ten": "Trạm Y tế Xã Thạnh Phước",
  "tuyen_bv": 4
 },
 {
  "ma": "74076",
  "ten": "Trạm Y tế Xã Bạch Đằng",
  "tuyen_bv": 4
 },
 {
  "ma": "74077",
  "ten": "Trạm Y tế Xã Tân Mỹ",
  "tuyen_bv": 4
 },
 {
  "ma": "74078",
  "ten": "Trạm Y tế Xã Thường Tân",
  "tuyen_bv": 4
 },
 {
  "ma": "74079",
  "ten": "Trạm Y tế Xã Thường Tân",
  "tuyen_bv": 4
 },
 {
  "ma": "74080",
  "ten": "TYT XÃ BẮC TÂN UYÊN",
  "tuyen_bv": 4
 },
 {
  "ma": "74081",
  "ten": "Trạm Y tế Xã Tân Lập",
  "tuyen_bv": 4
 },
 {
  "ma": "74082",
  "ten": "Trạm Y tế Xã Tân Định",
  "tuyen_bv": 4
 },
 {
  "ma": "74083",
  "ten": "Trạm Y tế Xã Hội Nghĩa",
  "tuyen_bv": 4
 },
 {
  "ma": "74084",
  "ten": "Trạm Y tế Phường Bình Cơ",
  "tuyen_bv": 4
 },
 {
  "ma": "74085",
  "ten": "Trạm Y tế Xã Thạnh Hội",
  "tuyen_bv": 4
 },
 {
  "ma": "74086",
  "ten": "Điểm Y Tế của TYT Tân Hiệp",
  "tuyen_bv": 4
 },
 {
  "ma": "74087",
  "ten": "Trạm Y tế Xã Đất Cuốc",
  "tuyen_bv": 4
 },
 {
  "ma": "74088",
  "ten": "Trạm Y tế Xã Hiếu Liêm",
  "tuyen_bv": 4
 },
 {
  "ma": "74089",
  "ten": "trung tâm y tế khu vực Phú Giáo",
  "tuyen_bv": 3
 },
 {
  "ma": "74090",
  "ten": "Điểm y tế 1 của Trạm Y tế Xã Phú Giáo",
  "tuyen_bv": 4
 },
 {
  "ma": "74091",
  "ten": "Trạm Y tế Xã Vĩnh Hoà",
  "tuyen_bv": 4
 },
 {
  "ma": "74092",
  "ten": "Trạm Y tế xã Phú Giáo",
  "tuyen_bv": 4
 },
 {
  "ma": "74093",
  "ten": "Điểm Y tế 1 của Trạm Y tế xã An Long",
  "tuyen_bv": 4
 },
 {
  "ma": "74094",
  "ten": "Điểm Y tế 1 của TYT xã Phước Thành",
  "tuyen_bv": 4
 },
 {
  "ma": "74095",
  "ten": "TRẠM Y TẾ XÃ PHƯỚC THÀNH",
  "tuyen_bv": 4
 },
 {
  "ma": "74096",
  "ten": "Trạm Y tế Xã Phước Hoà",
  "tuyen_bv": 4
 },
 {
  "ma": "74097",
  "ten": "Trạm Y tế Xã An Long",
  "tuyen_bv": 4
 },
 {
  "ma": "74098",
  "ten": "Điểm Y tế 2 của Trạm Y tế xã An Long",
  "tuyen_bv": 4
 },
 {
  "ma": "74099",
  "ten": "Điểm y tế 2 của Trạm Y tế Xã Phú Giáo",
  "tuyen_bv": 4
 },
 {
  "ma": "74100",
  "ten": "Điểm y tế 2 của TYT Phước Thành",
  "tuyen_bv": 4
 },
 {
  "ma": "74101",
  "ten": "Trạm Y tế xã Phước Hòa",
  "tuyen_bv": 4
 },
 {
  "ma": "74102",
  "ten": "Trung tâm y tế huyện Dầu Tiếng",
  "tuyen_bv": 3
 },
 {
  "ma": "74103",
  "ten": "Trạm Y tế Xã Dầu Tiếng",
  "tuyen_bv": 4
 },
 {
  "ma": "74104",
  "ten": "Trạm Y tế Xã Định Thành",
  "tuyen_bv": 4
 },
 {
  "ma": "74105",
  "ten": "Trạm Y tế Xã Định An",
  "tuyen_bv": 4
 },
 {
  "ma": "74106",
  "ten": "Trạm Y tế Xã Định Hiệp",
  "tuyen_bv": 4
 },
 {
  "ma": "74107",
  "ten": "Trạm Y tế xã Minh Hòa",
  "tuyen_bv": 4
 },
 {
  "ma": "74108",
  "ten": "Trạm Y tế Xã Minh Tân",
  "tuyen_bv": 4
 },
 {
  "ma": "74109",
  "ten": "Trạm Y tế Xã Minh Thạnh",
  "tuyen_bv": 4
 },
 {
  "ma": "74110",
  "ten": "Điểm Y tế của Trạm Y tế xã Long Hòa",
  "tuyen_bv": 4
 },
 {
  "ma": "74111",
  "ten": "Trạm Y tế Xã An Lập",
  "tuyen_bv": 4
 },
 {
  "ma": "74112",
  "ten": "Điểm Y Tế của Trạm Y Tế phường Tây nam",
  "tuyen_bv": 4
 },
 {
  "ma": "74113",
  "ten": "Trạm Y tế Xã Thanh An",
  "tuyen_bv": 4
 },
 {
  "ma": "74114",
  "ten": "Trạm Y tế xã Long Hòa",
  "tuyen_bv": 4
 },
 {
  "ma": "74170",
  "ten": "Trạm y tế phường Bình Dương",
  "tuyen_bv": 4
 },
 {
  "ma": "74171",
  "ten": "Điểm Y tế 2- TYT phường Bình Dương",
  "tuyen_bv": 4
 },
 {
  "ma": "74201",
  "ten": "Trung tâm Y tế khu vực Bắc Tân Uyên",
  "tuyen_bv": 3
 },
 {
  "ma": "74202",
  "ten": "Trung tâm Y tế huyện Bàu Bàng",
  "tuyen_bv": 3
 },
 {
  "ma": "74224",
  "ten": "Phòng khám đa khoa Sài Gòn - Tân Bình",
  "tuyen_bv": 3
 },
 {
  "ma": "74997",
  "ten": "TYT BÌNH DƯƠNG TEST",
  "tuyen_bv": 4
 },
 {
  "ma": "74999",
  "ten": "TYT Test Bình Dương",
  "tuyen_bv": 4
 }
];
if (typeof module !== "undefined" && module.exports) {
  module.exports = { YEAR_END_UNITS };
}
Object.assign(globalThis, { YEAR_END_UNITS });
__hisL3Modules.yearendUnits = __hisL3ModuleVersion;
})();
