// SHEET_ID ve SUBE_TABLOLARI, Apps Script'teki Ayarlar dosyasından gelir (GitHub'da yok).

function doPost(e) {
  var ss;
  var debugSheet;
  
  try {
    ss = SpreadsheetApp.openById(SHEET_ID);
    
    // SİSTEM LOGLARI sayfasını bul veya oluştur
    debugSheet = ss.getSheetByName("SİSTEM_LOGLARI");
    if (!debugSheet) {
      debugSheet = ss.insertSheet("SİSTEM_LOGLARI");
    }
    
    // Gelen veriyi (bozuk bile olsa) logla
    var rawData = typeof e !== 'undefined' ? JSON.stringify(e) : "No Event Data";
    debugSheet.appendRow([new Date(), "GELEN İSTEK", rawData]);
    
    if (!e || !e.parameter) {
       return ContentService.createTextOutput("Eksik Parametre").setMimeType(ContentService.MimeType.TEXT);
    }
    
    var data = e.parameter; 
    
    // Robot kontrolünden geçmeyen istek kaydedilmez
    if (!robotDogrula_(data)) {
      debugSheet.appendRow([new Date(), "ROBOT ENGELLENDİ", "Doğrulama yok, geçersiz ya da süresi dolmuş"]);
      return ContentService.createTextOutput("Robot").setMimeType(ContentService.MimeType.TEXT);
    }
    
    // Hedef sayfa ismini oluştur (Örn: AĞUSTOS 2026)
    var now = new Date();
    var months = ["OCAK", "ŞUBAT", "MART", "NİSAN", "MAYIS", "HAZİRAN", "TEMMUZ", "AĞUSTOS", "EYLÜL", "EKİM", "KASIM", "ARALIK"];
    var targetSheetName = months[now.getMonth()] + " " + now.getFullYear(); 
    
    // BÜYÜK/KÜÇÜK HARF DUYARLILIĞINI ORTADAN KALDIRAN YENİ ARAMA MOTORU
    var sheets = ss.getSheets();
    var sheet = null;
    for (var i = 0; i < sheets.length; i++) {
      var currentName = sheets[i].getName().trim().toUpperCase();
      var expectedName = targetSheetName.trim().toUpperCase();
      
      if (currentName === expectedName) {
        sheet = sheets[i];
        break;
      }
    }
    
    // Eğer sayfa yoksa (Gerçekten hiç açılmamışsa) yeni oluştur
    if (!sheet) {
      sheet = ss.insertSheet(targetSheetName);
      var headers = ["Tarih", "TC No", "Ad", "Soyad", "Telefon", "Icra", "Calisma", "Tapu", "Yas", "Cinsiyet", "Şube", "Il", "Ilce", "Durum", "Limit"];
      sheet.appendRow(headers);
      sheet.getRange(1, 1, 1, headers.length).setFontWeight("bold");
    }
    
    // Türkiye saatine göre tarihi ayarla
    var trDate = Utilities.formatDate(now, "Europe/Istanbul", "dd.MM.yyyy HH:mm:ss");
    
    // Gerçek son satırı bul (Boş ama renkli/kenarlıklı satırları atlamak için)
    var aColumnValues = sheet.getRange("A1:A").getValues();
    var realLastRow = 0;
    for (var r = aColumnValues.length - 1; r >= 0; r--) {
      if (aColumnValues[r][0] !== "") {
        realLastRow = r + 1;
        break;
      }
    }
    var targetRow = realLastRow + 1;
    
    // --- SPAM (MÜKERRER) KONTROLÜ - EXCEL'E YAZMADAN HEMEN ÖNCE ---
    var cleanNewPhone = telefonSade_(data.phone);
    if (cleanNewPhone) {
      var allData = sheet.getDataRange().getValues();
      // E sütunu (indeks 4) telefon numarası alanıdır
      for (var rowIdx = 1; rowIdx < allData.length; rowIdx++) {
        var existingPhone = telefonSade_(allData[rowIdx][4]);
        if (existingPhone === cleanNewPhone) {
          debugSheet.appendRow([new Date(), "SPAM ENGELLENDİ", "Aynı numara ile kayıt denemesi: " + cleanNewPhone]);
          return ContentService.createTextOutput("Duplicate Blocked").setMimeType(ContentService.MimeType.TEXT);
        }
      }
    }
    // -------------------------------------------------------------
    
    // Verileri hedef sayfaya tam olarak hedef satıra kaydet
    var rowData = [
      trDate, 
      data.tc || "",
      data.name || "", 
      data.surname || "", 
      data.phone || "", 
      data.hasIcra || "", 
      data.isWorking || "", 
      data.hasTapu || "", 
      data.age || "", 
      data.gender || "",
      data.branch || "",
      data.city || "",
      data.district || "",
      data.status || "",
      data.amount || ""
    ];
    
    sheet.getRange(targetRow, 1, 1, rowData.length).setValues([rowData]);
    
    debugSheet.appendRow([new Date(), "BAŞARILI", "Veri eklendi: " + sheet.getName() + " (Satır: " + targetRow + ")"]);
    
    // Şubenin kendi sipariş listesi varsa oraya da ekle. Burada hata olsa bile ana kayıt etkilenmez.
    try {
      var subeSonucu = subeTablosunaYaz_(data, now, targetSheetName);
      if (subeSonucu) debugSheet.appendRow([new Date(), "ŞUBE TABLOSU", subeSonucu]);
    } catch (subeErr) {
      debugSheet.appendRow([new Date(), "ŞUBE TABLOSU HATASI", (data.branch || "") + ": " + subeErr.toString()]);
    }
    
    return ContentService.createTextOutput("Success").setMimeType(ContentService.MimeType.TEXT);
    
  } catch (err) {
    // SİSTEMDE BİR HATA OLURSA BİZDEN GİZLENMEMESİ İÇİN LOG SAYFASINA YAZIYORUZ
    if (debugSheet) {
       debugSheet.appendRow([new Date(), "SİSTEM HATASI (YAZILAMADI)", err.toString()]);
    }
    return ContentService.createTextOutput("Error: " + err.toString()).setMimeType(ContentService.MimeType.TEXT);
  }
}

// Tablo telefonun başındaki 0'ı sildiği için numaralar 0 ve 90 olmadan karşılaştırılır
function telefonSade_(telefon) {
  return String(telefon == null ? "" : telefon).replace(/[^0-9]/g, '').replace(/^90(?=\d{10}$)/, '').replace(/^0+/, '');
}

// --- ROBOT KONTROLÜ ---
// Form, gönderimden önce sunucunun verdiği imzalı soruyu çözer (SHA-256 iş kanıtı).
// Her çözüm 10 dakika geçerli ve tek kullanımlıktır. Gizli anahtar Script Özellikleri'nde durur.
const ROBOT_BIT = 14;
const ROBOT_SURE_MS = 10 * 60 * 1000;

function robotAnahtari_() {
  var ozellikler = PropertiesService.getScriptProperties();
  var anahtar = ozellikler.getProperty("ROBOT_ANAHTARI");
  if (anahtar) return anahtar;
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    anahtar = ozellikler.getProperty("ROBOT_ANAHTARI");
    if (!anahtar) {
      anahtar = Utilities.getUuid() + Utilities.getUuid();
      ozellikler.setProperty("ROBOT_ANAHTARI", anahtar);
    }
    return anahtar;
  } finally {
    lock.releaseLock();
  }
}

function robotImzasi_(seed, exp) {
  return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(seed + "." + exp + "." + ROBOT_BIT, robotAnahtari_()));
}

function robotSorusu_() {
  var seed = Utilities.getUuid(), exp = String(Date.now() + ROBOT_SURE_MS);
  return { seed: seed, exp: exp, bits: ROBOT_BIT, sig: robotImzasi_(seed, exp) };
}

function robotDogrula_(data) {
  if (data.website) return false; // insanların görmediği tuzak alan
  var seed = String(data.robotSeed || ""), exp = String(data.robotExp || ""), nonce = String(data.robotNonce || "");
  if (!seed || !/^\d+$/.test(exp) || !/^\d{1,12}$/.test(nonce) || Number(exp) < Date.now()) return false;
  if (String(data.robotSig || "") !== robotImzasi_(seed, exp)) return false;
  
  var ozet = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, seed + "." + nonce, Utilities.Charset.UTF_8);
  for (var bit = 0; bit < ROBOT_BIT; bit++) {
    if ((ozet[bit >> 3] & 255) >> (7 - (bit & 7)) & 1) return false;
  }
  
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var onbellek = CacheService.getScriptCache();
    if (onbellek.get("robot_" + seed)) return false;
    onbellek.put("robot_" + seed, "1", ROBOT_SURE_MS / 1000 + 60);
    return true;
  } finally {
    lock.releaseLock();
  }
}

// --- ŞUBENİN KENDİ SİPARİŞ LİSTESİNE KAYIT (örn. Hendek) ---
// TC kimlik numarası bilerek yazılmaz; yalnızca arama için gereken bilgiler gider.
function subeTablosunaYaz_(data, now, sayfaAdi) {
  var sube = SUBE_TABLOLARI[data.branch];
  if (!sube) return null;
  
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var ss = SpreadsheetApp.openById(sube.id);
    var sheet = ss.getSheetByName(sayfaAdi);
    if (!sheet) {
      sheet = ss.insertSheet(sayfaAdi);
      sheet.appendRow(["Tarih", "Şube  Adı", "Arandı Mı?", "Müşteri isim", "Müşteri İletişim", "Müşteri No", "Medya Türü", "İlgilendiği Kategori", "Ürün Adı", "Durum", "Sonuç", "Neden Olumsuz?", "Sipariş Alındı Mı?", "Toplam Tutar", "Toplam CİRO"]);
      sheet.getRange("A1:O1").setFontWeight("bold");
    }
    
    // Tarih, isim ve telefondan herhangi biri dolu olan son satırın altına yaz
    var dolu = sheet.getRange(1, 1, sheet.getMaxRows(), 5).getValues();
    var satir = 1;
    for (var r = dolu.length - 1; r >= 0; r--) {
      if (dolu[r][0] !== "" || dolu[r][3] !== "" || dolu[r][4] !== "") {
        satir = r + 1;
        break;
      }
    }
    satir++;
    if (satir > sheet.getMaxRows()) sheet.insertRowsAfter(sheet.getMaxRows(), 1);
    
    var telefon = String(data.phone || "").replace(/[^0-9]/g, '');
    var sonuc = (data.status || "") + (data.amount ? " - Limit: " + data.amount + " TL" : "");
    sheet.getRange(satir, 1, 1, 9).setValues([[
      now,
      sube.ad,
      "aranmadı",
      ((data.name || "") + " " + (data.surname || "")).trim(),
      telefon ? Number(telefon) : "",
      "",
      "Web Sitesi Form",
      "LİMİT ÖĞREN",
      sonuc
    ]]);
    SpreadsheetApp.flush();
    return sube.ad + " listesine eklendi: " + sheet.getName() + " (Satır: " + satir + ")";
  } finally {
    lock.releaseLock();
  }
}

// Yayın sonrası kontrol: tablolara düzenleyici olarak erişilebiliyor mu? (veri döndürmez)
function saglikKontrolu_() {
  var sonuc = {};
  var erisim = function(id) {
    try { SpreadsheetApp.openById(id).getEditors(); return true; } catch (err) { return false; }
  };
  sonuc["Ana tablo"] = erisim(SHEET_ID);
  try { sonuc["Robot kontrolü"] = !!robotSorusu_().sig; } catch (err) { sonuc["Robot kontrolü"] = false; }
  Object.keys(SUBE_TABLOLARI).forEach(function(b) { sonuc[b] = erisim(SUBE_TABLOLARI[b].id); });
  return ContentService.createTextOutput(JSON.stringify(sonuc)).setMimeType(ContentService.MimeType.JSON);
}

// --- GET TALEBİ: SPAM / MÜKERRER SORGUSU ---
function doGet(e) {
  if (e && e.parameter && e.parameter.action === "robotChallenge") {
    return ContentService.createTextOutput(JSON.stringify(robotSorusu_())).setMimeType(ContentService.MimeType.JSON);
  }
  try {
    if (e && e.parameter && e.parameter.saglik) return saglikKontrolu_();
    
    if (!e || !e.parameter || !e.parameter.phone) {
      return ContentService.createTextOutput(JSON.stringify({ exists: false })).setMimeType(ContentService.MimeType.JSON);
    }
    
    var checkPhone = e.parameter.phone;
    var cleanCheckPhone = telefonSade_(checkPhone);
    
    if (!cleanCheckPhone) {
      return ContentService.createTextOutput(JSON.stringify({ exists: false })).setMimeType(ContentService.MimeType.JSON);
    }
    
    var ss = SpreadsheetApp.openById(SHEET_ID);
    
    // Hangi aydayız onu bul
    var now = new Date();
    var months = ["OCAK", "ŞUBAT", "MART", "NİSAN", "MAYIS", "HAZİRAN", "TEMMUZ", "AĞUSTOS", "EYLÜL", "EKİM", "KASIM", "ARALIK"];
    var targetSheetName = months[now.getMonth()] + " " + now.getFullYear(); 
    
    // Sayfayı büyük/küçük harf bağımsız bul
    var sheets = ss.getSheets();
    var sheet = null;
    for (var i = 0; i < sheets.length; i++) {
      if (sheets[i].getName().trim().toUpperCase() === targetSheetName.toUpperCase()) {
        sheet = sheets[i];
        break;
      }
    }
    
    // Eğer sayfa henüz hiç açılmamışsa haliyle spam olamaz
    if (!sheet) {
       return ContentService.createTextOutput(JSON.stringify({ exists: false })).setMimeType(ContentService.MimeType.JSON);
    }
    
    var data = sheet.getDataRange().getValues();
    // E sütununda (indeks 4) kayıtlı numara var mı diye tarıyoruz
    for (var i = 1; i < data.length; i++) {
      var rowPhone = telefonSade_(data[i][4]);
      if (rowPhone === cleanCheckPhone) {
         return ContentService.createTextOutput(JSON.stringify({ exists: true })).setMimeType(ContentService.MimeType.JSON);
      }
    }
    
    return ContentService.createTextOutput(JSON.stringify({ exists: false })).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ exists: false })).setMimeType(ContentService.MimeType.JSON);
  }
}