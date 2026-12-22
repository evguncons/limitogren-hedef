# Apps Script (form kayıtları)

- `Kod.js` değişikliği `main`'e girince GitHub Actions kodu Apps Script'e yükler ve aynı web uygulaması adresinde yeni sürümü yayınlar. Kodu Apps Script düzenleyicisinde değil **burada** düzenleyin; düzenleyicide yapılan `Kod` değişikliği bir sonraki yüklemede silinir.
- Tablo kimlikleri (`SHEET_ID`, `SUBE_TABLOLARI`) bu depoda yoktur; yalnızca Apps Script'teki `Ayarlar` dosyasında durur ve orada değiştirilir.
- Yükleme için depoda `CLASPRC_JSON` secret'ı gerekir (`clasp login` ile oluşan `~/.clasprc.json` içeriği). Giriş düşerse `clasp login` yapıp secret'ı yenileyin.
- Form `form/` klasöründedir; `main`'e girince Streamlit tarafından kendiliğinden güncellenir. Yeni şube için `form/index.html` içindeki `SUBELER` listesine bir satır ekleyin.
