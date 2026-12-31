# BlueDeck uygulaması: iPhone, iPad ve Android

31 Aralık 2026'da kuruldu. Bu sayfa neyin hazır olduğunu, mağazaya göndermek
için sizden ne gerektiğini ve mağaza formlarına yazılacak hazır cevapları
anlatır. Teknik ayrıntılar `mobile/README.md` dosyasında.

## Seçilen yol

Uygulama, siteyi kendi penceresinde açar. Sitede yapılan her düzeltme iki
uygulamaya da aynı anda gelir; mağaza onayı beklemek gerekmez.

- **iPhone ve iPad:** küçük bir yerel uygulama. Bildirim, kamera, PDF
  görüntüleyici ve davet bağlantıları iPhone'un kendi araçlarıyla çalışır.
- **Android:** Google'ın siteler için sunduğu resmî yol. Uygulama Chrome'un
  gücünü kullanır ama tarayıcı çubukları görünmez.

Capacitor da incelendi. Yayındaki bir siteyi mağaza uygulamasında açmak için
önerilmiyor, her yıl büyük bir güncelleme istiyor ve Android bildirimleri için
ayrı bir Google hesabı (Firebase) gerektiriyor. Seçilen yolda bunlar yok.

İlk sürümde ödeme yoktur ve ödemeden söz edilmez.

## Uygulamada neler var

- Bir kez giriş yapılır, oturum cihazda kalır.
- Mesaj, davet ve yeni işler telefona bildirim olarak gelir. İçerik cihaza
  özel şifrelenir; Apple ve Google ne yazdığını göremez.
- Fotoğraf kamerayla çekilir ya da galeriden seçilir.
- PDF'ler ve belgeler açılır, kaydedilir, yazdırılır, gönderilir.
- Daha önce açılan sayfalar bağlantı yokken de okunur.
- Davet bağlantısına dokununca uygulama açılır.
- Hesap, Ayarlar'dan uygulamanın içinde silinir.

## Nerede denendi

Her değişiklikte GitHub'ın bilgisayarları iki uygulamayı kurar ve uydurma bir
kaptanla kullanır: iPhone 18 Pro Max, iPhone 17, eski iOS'lu küçük iPhone SE,
katlanan iPhone Duo (kapalıyken), 13 inçlik iPad Pro ve iki Android sürümü.
Denenenler: ilk açılış, giriş, oturumun kalması, bildirim, PDF, belge, fotoğraf,
geri hareketi, bağlantısız okuma ve davet bağlantısı. Mağazaların istediği
ekran görüntüleri de aynı denemede iki dilde çekilir.

Gerçek telefonda denenecekler, hesaplar açılınca:

- Apple üzerinden gelen gerçek bildirim ve mağazadan inen imzalı sürüm.
- Yeni iPhone'larda (iOS 26 ve 27) kenardan geri kaydırma. Eski iOS'ta baştan
  sona denendi. Yenilerde sayfa parmağı izliyor, ama sanal telefon yapay parmağı
  bırakınca hareketi geri alıyor; aynısını Safari'de de yapıyor.

## Mağazaya göndermek için sizden gerekenler

Hesap açma, ücret ve sözleşme onayı yalnızca sizin yapabileceğiniz işlerdir.
Şifre, kart ve anahtar bilgilerini kimseye yazmayın; onları siz girersiniz.

1. **Apple geliştirici hesabı** (yılda 99 dolar). Şahıs şirketleri Apple'da
   "bireysel" kaydolur ve mağazada sizin adınız görünür. Kayıt:
   <https://developer.apple.com/programs/enroll/>
   Hesap açılınca **Team ID** denen 10 harf ve rakamı bildirin; gizli değildir.
2. **Google Play geliştirici hesabı** (bir kez 25 dolar). İki seçenek var:
   - _Bireysel:_ hemen açılır. Yayından önce en az 12 kişinin uygulamayı 14 gün
     boyunca denemesi zorunludur.
   - _Kuruluş:_ bu deneme şartı yalnızca bireysel hesaplar için yazılıdır.
     Ücretsiz verilen ve 30 güne kadar sürebilen bir **D-U-N-S** numarası ister.
     Kayıt: <https://play.google.com/console/signup>
3. **Apple bildirim anahtarı.** Apple hesabı açılınca oradan bir dosya
   indirilir, içindeki yazı sitenin barındırma ayarlarına yapıştırılır. O gün
   adım adım birlikte yaparız; yapıştıran siz olursunuz.
4. **Mağaza denetçisi için bir deneme hesabı.** Apple ve Google uygulamaya
   girip bakar. Bir e-posta ve şifreyle kaptan hesabı açmanız yeterli; içine
   örnek yatı ve kayıtları birlikte koyarız.
5. **İletişim bilgileri.** Mağazalar bir telefon numarası ve adres ister.
   Avrupa'daki mağaza sayfasında bunlar herkese görünür; ev adresinizi
   istemiyorsanız önce bir iş adresi ya da posta kutusu belirleyin.
6. **Adın onayı.** Önerilen ad: _BlueDeck: Yacht Operations_. App Store'da
   pilotlar için "Blue Deck" adlı başka bir uygulama var; yalnızca "BlueDeck"
   yazmak karışıklık çıkarabilir.

Bunlar hazır olunca kalan işler (imzalı sürüm, mağaza sayfası, denetime
gönderme hazırlığı) Claude'undur. Son "gönder" düğmesine siz basarsınız.

**Bilmeniz gereken bir risk:** Apple, yalnızca bir siteyi gösteren uygulamaları
geri çevirebiliyor (kural 4.2). BlueDeck'te bildirimler, kamera, dosya
görüntüleyici, davet bağlantıları ve bağlantısız okuma telefonun kendi
araçlarıyla çalıştığı için kurala uyduğunu düşünüyoruz, ama karar denetçinindir.
Geri çevrilirse sebebini yazarlar; düzeltip yeniden göndermek ücretsizdir.

## Mağaza metinleri

|                   | Türkçe                                                                                        | İngilizce                                                                                 |
| ----------------- | --------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Ad                | BlueDeck: Yat Operasyonu                                                                      | BlueDeck: Yacht Operations                                                                |
| Alt başlık        | Ekip, işler ve kayıtlar                                                                       | Crew, work and records                                                                    |
| Anahtar kelimeler | yat,mürettebat,kaptan,bakım,kontrol listesi,seyir defteri,envanter,dinlenme saati,tekne,arıza | yacht,crew,captain,maintenance,checklist,logbook,inventory,rest hours,boat,charter,defect |

**Türkçe açıklama**

> Yatınızı tek yerden yönetin. Arızalar, bakım, kontrol listeleri, envanter,
> seyir defteri, dinlenme saatleri, masraflar ve belgeler her yat için bir
> arada. Kaptanlar, yat sahipleri, yat yönetimleri ve mürettebat için.
>
> • Arızayı fotoğrafıyla yarım dakikada bildirin.
> • Bakımlar tarihe ve çalışma saatine göre zamanında hatırlatılsın.
> • Kontrol listeleri her gün, hafta ya da ay kendiliğinden yenilensin.
> • Azalan malzeme alışveriş listesine kendiliğinden girsin.
> • Seyir defteri, dinlenme saatleri ve aylık rapor PDF olarak hazır olsun.
> • Belgelerin süresi dolmadan haberiniz olsun.
> • IMO mürettebat listesi dolu gelsin.
> • Daha önce açtığınız sayfaları denizde, bağlantı yokken de okuyun.

**English description**

> Run your yacht in one place. Defects, maintenance, checklists, inventory,
> logbook, hours of rest, expenses and documents, kept together for every
> yacht. Made for captains, owners, yacht management and crew.
>
> • Report a defect with a photo in half a minute.
> • Be reminded of services by date and by running hours.
> • Let checklists come back every day, week or month.
> • See low stock on the shopping list by itself.
> • Have the logbook, hours of rest and the monthly report ready as PDFs.
> • Hear about documents before they expire.
> • Get the IMO crew list already filled in.
> • Read the pages you opened before at sea, without a connection.

**Adresler:** destek `https://www.bluedeck.app/support`, gizlilik
`https://www.bluedeck.app/privacy`, hesap silme
`https://www.bluedeck.app/account-deletion`. **Kategori:** İş. **Yaş:** 18
yaşından büyükler (gizlilik metnindeki kural).

## Denetçiye not (İngilizce, forma yapıştırılır)

> BlueDeck is a members-only operations system for yachts. Please log in with
> the demo account; it is the captain of a sample yacht. Things to try:
> report a defect with the camera, save a list as a PDF (it opens in the system
> viewer), switch on notifications under Settings > Notifications, and open
> the app again in airplane mode to read the pages you visited. Members write
> only with people they share a yacht or an invitation with. Every
> conversation can be reported and every person blocked, reports are checked by
> an administrator, and offensive words are refused. An account is deleted
> under Settings > Your data > Delete my account. Nothing is sold in the app.

## Gizlilik formlarının cevapları

Kaynak: gizlilik metni (`/privacy`). İki mağazada da: **takip yok, reklam yok,
veri satışı yok**; veriler aktarılırken şifrelidir; kullanıcı silebilir.

| Bilgi                                          | Apple'daki adı                    | Google'daki adı                   | Kime bağlı         |
| ---------------------------------------------- | --------------------------------- | --------------------------------- | ------------------ |
| Ad, e-posta, telefon                           | Name, Email Address, Phone Number | Name, Email address, Phone number | Hesaba             |
| Doğum tarihi, uyruk, seyahat belgesi, cinsiyet | Sensitive Info, Other Data        | Other personal info               | Hesaba             |
| Fotoğraflar                                    | Photos or Videos                  | Photos                            | Hesaba             |
| Belgeler (PDF)                                 | Other User Content                | Files and docs                    | Hesaba             |
| Mesajlar                                       | Emails or Text Messages           | Other in-app messages             | Hesaba             |
| Yat kayıtları, notlar, çalışma saatleri        | Other User Content                | Other user-generated content      | Hesaba             |
| Masraf kayıtları                               | Other User Content                | Other financial info              | Hesaba             |
| Desteğe yazılanlar                             | Customer Support                  | Other in-app messages             | Hesaba             |
| Üye numarası                                   | User ID                           | User IDs                          | Hesaba             |
| Bildirim adresi                                | Device ID                         | Device or other IDs               | Hesaba             |
| Hata kayıtları                                 | Other Diagnostic Data             | Diagnostics                       | Kişiye bağlı değil |

Hepsinin amacı aynıdır: **uygulamanın çalışması** (App Functionality).
Hizmeti bizim adımıza çalıştıran şirketler (Supabase, Vercel, Cloudflare,
Brevo) Google'ın tanımına göre "paylaşım" sayılmaz.

Diğer sorular: şifreleme yalnızca standart ve muaf türdendir (dışa aktarma
izni gerekmez), uygulamada reklam yoktur, üçüncü taraf girişi (Google, Apple
ile giriş) yoktur.
