// Chống tiêm trùng khi reload/cập nhật addon: bọc IIFE, guard theo
// phiên bản trên globalThis; tiêm lần hai cùng bản bỏ qua, bản mới ghi
// đè lên globalThis mà không khai báo lại const ở phạm vi toàn cục.
;(function () {
"use strict";
const __hisL3ModuleVersion = "0.51.0";
const __hisL3Modules = globalThis.__hisL3VdhToolModules ||
  (globalThis.__hisL3VdhToolModules = {});
if (__hisL3Modules.logoData === __hisL3ModuleVersion) return;
// Logo panel nhúng dạng data URI (từ icons/icon48.png) để không cần
// web_accessible_resources trong manifest.
"use strict";

var HIS_L3_LOGO_DATA_URI =
  "data:image/png;base64," +
  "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" +
  "3texdf1Zb3Kkux4mr5yeXVP0/sv+NWFin/j26a+9uQDjGeUFvf2944NdzSjZvqbrf3/81h+fnVtpxWv7CpNlf3apWcj7C4vhkfzo" +
  "bN8aF7ZtWkWYWcTYmJsNtwrqTrbOZi2ptFywAMLXg76T+VEdx6XB4sJi7d6J4lA5f36+3pczf/y+taNdQezs2uHyeReRMQYQy7J9" +
  "bW9PIXNiZmX72nIu0LVm3JML7l5X+uIbC5Obh64vNA8WJj604ZFc0hYQCEq4Qf7vzvzgztqhNnkEEREr6JLk2Z59X+p6RxmJJYhA" +
  "C9e9QjU3kCXX1VuYO331nntviZyEkb3vluE1vdm5antyqLiuL5tcaUFg2HHge5/5xk/OT88//+aNbRN9v/K+7ZVW3IzcPdv6v/jy" +
  "1bxv8hkvbHG9PFgVTjeVSqQmXvO6D+dY+0qciLAoMFdN/lrPRCiRBaVJVBEZSLGUUYQ+w3sm+5cbcbWVaE2feeZYpRXtW9f7L2cr" +
  "ua4eZ8WIwNPaBsU//+6lbC4ohPrMtZWcUT2F7Mahrrs39pyYro705c9cDLMZX4TTWq0EnlMQOAGnbYB0UKxBGWMCcRqEtBEktFvx" +
  "0HDX9LXln90z1t9dvDBbOzO9WHN0U/yZtjt/fKWr3E1QwqJWOQbdPzR0y/Z19Xr82W8cffzvX7syt0KkPnbX+PUrC6Wi7xtKLFsr" +
  "ScIuEUmYLXMa+SzMq5SCgEXYsXXsHDtmx5zENpvztWfim0s/f+/GhOXczOITzx35y5euJTBbN4319veDNFiYRUFgE7dh49B979pZ" +
  "rURzi+3hgfLnHrvXgRZr4e615QMTucuXFyfX9kStGMywQo7FsjAz4EBOIEIsKs04wgLHaTVl69hy2I43bBq+fH72g3sGRwdLi5WW" +
  "53m//sF9Xd2lxZoL2/auW8dG+gvWsYio1NyBp5vN9spy0/hezth3bCg3IldtJ2Eiv/0zm6uzy/m831MKbOiImR2LsBPRnBgbejY2" +
  "NvZcZKzNuDiAIyfKCTkmkSSM+we7mFTQan3qQzsrrWSpHlnBnvGuDNjz9FK1HSfW08TsIKLztz2klLq5UJ2+ukgKIDV1bXH/pp4t" +
  "472vHZ+eGCqu6Stotk+9evnWXePXZ1ZWmSGxwkkYbkxW6l6ukSnVgkI7yM/ler/ZfdtSptfAARDHWqvNO9ceOXT2C4/s2rV58Ga9" +
  "/dqpG3s2DB46v/j0sYWufJaZp29UK/VQKRIRk3ZOSiuliAXlnPrgA1vv2TV+s9r+3NdeT5Lo4ffseOTeDa+emj8zdWPnjtEjh68G" +
  "Gc8JsuwO9e94szChXMwOSaMFZxPl26CQ4YQJELGx3X3HlhPHrnx4T98Dd65vtPnZg+e/dejyvTsn3rVt6NRCdGS23bJQipAmfSK1" +
  "2k2IAmqN9i/dM/bnv/TOQsY7eXWllug/efrwxZklC/UnH7vNVKpLS41bto2ErSgtohljkO9ypQFb7ElyPXGuF0EhUDrFddSOtu5Z" +
  "f/Xqwtog/h+/vL8R8plri//w4lQl9i7N1XoLwZ99ZOtPbynX24la7bshaZRRJ2IV88JSc6HSVkTM7AVBU3KfefKNVphkM8HffXLf" +
  "3IWZVphs2zYWh4k4FlLQhrTW2mjp8HAMcdYlUXLLbZsWFxtqaekrv3NfzLrWCr/w3FHJ9mgvowCt6GYjrNRaxMKAsKR9jM7veThl" +
  "NkUoMPrY+bkXXj9/+47hDcOlV84sLrfpyvTS3MLST+2a6O0K3r1j8GvfOU1BZt1E/+J8xVmnlYKIOHbtiJmJKImt0mr73i3TM0tm" +
  "ZfnZz/+nfCHbDJM/+PrBw9daLtu1a7zrsbsmpm5UP/V3h07NR0EmIyBJO3ZAQeTtvZYopTL5o1eqb56dHezOfeEXdu1eW+zvLb14" +
  "cuF7hy9HCY/3F5/6rTvs/PzFywu7b11fKmajViQuTY0Q5rAd9fR173rn1tPHr/THK898/v5sPhsn7jtvXjo83erpLd++rvT4gxsK" +
  "Gf2TS4vnl9lkcgQQC1aZVhp47FmhVUpWUZjwxh7zzd+52zMm8E2tFc3cbDKp2UpruCuzpi/vGXKx/YNvHP/huer2HRNRmFy9Mp+E" +
  "Sbhc00ZNbB5XWp85euGj+0c+9/F9EavY8qX5ejWyQ11ZJRjvzWUCE1lXbcaPPXliOYJnlAiYQJoEpAu7HyJ0mOR0R7ZSbfTndSuM" +
  "vvLt4+NDXaN9OV/Tkan5514+4/tmuLeQzQbv3zfa7fF3X54KRU1uHhPmQjE3vmns0sUbzWvTTzy259cf3hNaaYTxi2/NPPvq1EhP" +
  "butYubfgnZurfOnfjpcL/kun5n50oeoFvgAEAkFS5nvwF58hIihiIlFQREkUSauW0TJ7M3z4PZu++OkDU9dWHnrihUY7znm0c33v" +
  "44/uH+3vCpTMLtb/6tvnv3dysau/1K7Ua7NLH7x9/NM/u7NcLkQJX7ix/IdPHb6y0GwlMtyb/8ZvHugrBr/65YPfOz43VvYjMV6x" +
  "R3tGAEUKECYSAg09+owApFKdQEoRga0lgiIErrV3fXc1lLdmQxNkXRLXq9XewP7GR2574I7JrKcCo96cWvjS86dVHH3yQzt3bxlp" +
  "Ja7RTp579ezf/L/Toc4XiiVlPE5au0Z8X+PojUj8ghVWSkHpjnGIADBBFNHQI0+vYogEEAVRREqBQICLwma96flerlQkbQgCdmG9" +
  "3q5V73/H+K+8f9f6sV5fk4YQUSIUxvbMlYW//c6Jg2cXSj09Qa7ISoMg7BqNpggXiyXyPVGrEFkdKQjEEUGBhh95GkRCq+Q5KdGr" +
  "7iQiIk0pp5VyDyQgMJONKyuVvE7et3/dz913y4aRsoicvbb4Tz84+f1j1xOTK5XL0B7SgQkRCJoUCI7AKbeaMotI2UTVYQYUaOjR" +
  "p6kDK2IRUSQqpbL/g0EWoKNfZ4iSNjkuCVvVlUpv1rv/tjWxdT9460Y9ke6eHi+TE9JCnS19ymemRZA1peZBRx1adZpKayQNPvrP" +
  "SElZAqcbv/QERasznNXpA5FK9Vo9FwRiG7XbzUYTigqlYpDJidLpQaQCpTNnSidOQhBFUATB6pwI/+EPkHmbYEmdKiLpldAhtEXe" +
  "1kgg1GE/QJSORqA8P28yhQIAhuK3jdGJ5o4Y6fwUpI5IG4YUBwCEkM40CP8f6/16Nq5cBosAAAAASUVORK5CYII=";

Object.assign(globalThis, { HIS_L3_LOGO_DATA_URI });
__hisL3Modules.logoData = __hisL3ModuleVersion;
})();
