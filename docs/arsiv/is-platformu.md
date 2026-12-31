# Arşiv: iş ilanları ve mürettebat arama

BlueDeck 31 Aralık 2026’da yalnızca **yat operasyon sistemi** oldu. İş ilanları, başvurular, mürettebat arama (Find Crew) ve çift/ekip bağlantıları siteden tamamen kaldırıldı. Bu belge neyin kaldırıldığını, nasıl çalıştığını ve gerekirse nasıl geri bakılacağını anlatır.

**Neden kaldırıldı?** Türkiye’de iş ilanı aracılığı için İŞKUR’dan özel istihdam bürosu izni gerekir (2026: 660.600 TL teminat ve 43.841,19 TL izin masrafı; iş arayandan ücret alınamaz). Karar 2027’ye bırakıldı. Yeniden yapılırsa **sıfırdan** kurulacak; bu belge o gün için bir hafıza, bir geri yükleme planı değil.

## Eski hâline nasıl bakılır?

Kaldırılmadan önceki son hâl GitHub’da bir etiketle duruyor: **`arsiv/is-platformu-2026-12-31`** (commit `5924b86`).

- Bütün dosyalar: `git checkout arsiv/is-platformu-2026-12-31` (ayrı bir klasörde: `git worktree add ../eski-bluedeck arsiv/is-platformu-2026-12-31`)
- Tek dosya: `git show "arsiv/is-platformu-2026-12-31:app/lib/jobPosts.ts"`
- GitHub’da: depo sayfası → Tags → `arsiv/is-platformu-2026-12-31`

## Neler vardı?

| Bölüm | Adres | Ne yapardı? |
| --- | --- | --- |
| İş ilanları | `/jobs`, `/jobs/[id]` | Herkese açık liste, arama ve süzgeçler, ilan sayfası, kaydetme, “Yeni ilanları haber ver” |
| Mürettebat arama | `/find-crew`, `/find-crew/[crewId]`, `/find-crew/saved` | Kısaltılmış adla mürettebat listesi, süzgeçler, yata davet, kaydetme |
| İlan verme | `/hiring`, `/hiring/jobs/…` | İlan yazma, taslak, yayın, uzatma, kapatma; başvurular ve karar |
| Üye bölümü | `/portal/applications`, `/portal/team` | Başvurularım, kayıtlı ilanlar; çift veya ekip bağlantısı |
| Mürettebat CV’si | `/crew/[crewId]` | CV’yi işveren de açabilirdi. **CV kaldı**, artık yalnızca sahibinindir: `/profile/cv` |
| Fotoğraflar | `/my-blue` | **Kaldı**, yeni adresi `/profile/photos` |
| Fiyat sayfası | `/pricing` | CV’ye erişimi olmayanlara gösterilen bilgi sayfası |

Sunucu adresleri: `/api/jobs…`, `/api/employer/job-posts…`, `/api/applications`, `/api/find-crew…`, `/api/job-alerts…`, `/api/team-couple`, `/api/crew/[crewId]/cv`.

## Kurallar

**İlanlar**

- Kaptan, yat sahibi ve yönetim hesapları ilan verirdi. Yayın için pozisyon, çalışma türü, yer, başlangıç tarihi, ücret, yat türü, yat boyu ve açıklama zorunluydu.
- İlan bir ay yayında kalır, uzatılabilirdi. Beş haneli ilan numarası (`#31079`) rastgele verilirdi.
- Sınırlar: günde 20 yeni ilan, en çok 50 yayında, toplam 250. Başvurusu olan ilan silinmez, kapatılırdı.
- Çalışma türleri: sürekli, geçici, sezonluk, rotasyonlu, günlük. Ücret: EUR, USD, GBP, AUD, TRY; gün, hafta, ay, yıl.
- Aday türü: tek kişi, çift veya ekip, fark etmez. İsteğe bağlı koşullar: dil, beceri (5), özellik (5), sertifika, vize, en az yat deneyimi, sigara, görünür dövme.

**Başvurular**

- Yalnızca mürettebat ve kaptan hesapları başvururdu. CV profilden hazırlanır, başvuru anındaki kopyası (fotoğraflarıyla) başvuruyla birlikte saklanırdı.
- Durumlar: gönderildi → inceleniyor → kısa listede → işe alındı / olumsuz; üye geri çekebilirdi. Reddedilen başvuru 30 gün içinde yeniden açılabilirdi.
- Saklama: kopya en çok bir yıl ya da geri çekme/redden 30 gün sonra; kapanan başvuru iki yıl.
- Çift veya ekip (en çok sekiz kişi) tek başvuruyla birlikte başvurabilirdi.

**Mürettebat listesi**

- E-postası onaylı mürettebat ve kaptanlar kendiliğinden listelenirdi; müsaitlik “Müsait değil” yapılınca çıkardı.
- Müsaitlik: müsait, 1 hafta içinde, 1 ay içinde, tekliflere açık, müsait değil.
- Ziyaretçi kısaltılmış ad, pozisyon, konum, uyruk, dil, beceri, deneyim yılı ve en çok dört fotoğraf görürdü. Boy, kilo, sigara, dövme gibi ayrıntılar yalnızca ilan verebilen hesaplara açıktı. Telefon ve e-posta hiç gösterilmezdi.

**Bildirimler**: başvuru geldi / birlikte başvuruldu / karar verildi / ilan kapandı; ilan bitiyor / bitti / kaldırıldı / aramaya uyan yeni ilan; çift/ekip daveti; profil gizlendi. Konu adı “İş” (`work`).

**Şikâyet ve engelleme**: ilan, başvuru, profil ve ekip isteği de şikâyet edilebilirdi. Yönetici ilanı kaldırabilir, profili gizleyebilirdi. Engellenen kişinin ilanları ve profili listelerde görünmezdi.

## Önemli dosyalar (etikette)

- `app/lib/jobPosts.ts`, `jobPostForm.ts`, `jobPostsServer.ts`, `jobSalary.ts`: ilanın alanları ve kuralları
- `app/lib/publicJobSearch*.ts`, `app/components/search/`, `app/lib/searchList.ts`: arama, süzgeçler ve listeler
- `app/lib/jobApplications*.ts`, `myJobApplications*.ts`, `employerJobsServer.ts`: başvurular
- `app/lib/crewSearch*.ts`, `crewDiscovery.ts`, `findCrewData.ts`, `publicCrewSafety.ts`: mürettebat listesi ve gizlilik
- `app/lib/teamCouple.ts`, `teamServer.ts`: çift ve ekip
- `tests/job*.test.mjs`, `crewSearch`, `savedLists`, `team*`: kuralların testleri

## Veritabanı

Kayıtlar silinmedi; veritabanında `job_archive` adlı kapalı bölüme taşındı (`supabase/migrations/20261231190000_job_board_archive.sql`). Site bu bölümü açamaz, yalnızca veritabanının sahibi görür. Üye kendi kayıtlarını "Verilerimi indir" dosyasında bulur. Hesabını sildiğinde kayıtları da silinir; başvurularla gelen profil kopyaları söz verilen günde, geri kalan her şey en geç iki yılda kendiliğinden silinir (`job_archive.purge()`, her gece).

- `job_posts`, `job_post_events`, `job_applications`, `job_application_events`, `job_application_snapshots`, `job_application_team_members`
- `saved_job_posts`, `saved_crew_profiles`, `crew_team_relationships`, `job_alerts`
- `employer_access`, `employer_access_events`, `marketplace_entitlements`, `hidden_profiles`
- `wishes`: profildeki aranan pozisyonlar, çalışma tercihleri ve müsaitlik
- `notifications`, `reports`: ilanlarla ilgili bildirimler ve şikâyetler

İlanlara hizmet eden 100'den fazla işlev, tetikleyici ve saatlik iş kaldırıldı. Hepsinin son hâli etiketteki `supabase/migrations/` klasöründedir.

Arşiv ileride tamamen silinecekse önce `bluedeck_export_account` işlevinden `olderRecords` satırı çıkarılır, `bluedeck-purge-job-archive` zamanlaması kaldırılır, sonra bölüm silinir.

## Kaldırılan blog yazısı

`first-yacht-job` (kapak: `public/media/guides/yacht-cruising-v1.webp`, eski adı `yacht-career-v1.webp`)

### Türkçe

**İlk yat işine giden yol: nereden başlamalı?**

Doğru rolü seçmekten ilk görüşmeye kadar, denizdeki kariyerinin ilk adımlarını daha bilinçli at.

> İyi bir başlangıç, her ilana başvurmakla değil; ne yapabildiğini, ne öğrenmek istediğini ve ne zaman hazır olduğunu açıkça anlatmakla başlar.

#### Önce sana uygun rolü belirle

Yat sektörüne girmeye karar verdiğinde ilk adım, çalışmak istediğin bölümün günlük işini anlamaktır. Güverte, iç hizmetler, mutfak ve teknik ekip farklı beceriler kullanır. İlanlardaki görev tanımlarını yan yana oku; yalnızca unvana değil, bir gün içinde senden beklenen işlere bak. Hareketli bir dış ortam mı, detaylı servis hazırlığı mı, yoksa teknik sorunları çözmek mi seni daha çok motive ediyor?

Daha önce yat üzerinde çalışmamış olman, aktarabileceğin bir deneyimin olmadığı anlamına gelmez. Otelcilik, restoran, bakım, organizasyon veya müşteri ilişkilerindeki görevlerinden somut örnekler çıkar. Örneğin yoğun bir serviste öncelik belirlemen ya da bir ekiple düzenli vardiya devretmen, yeni rolünü anlatırken kullanabileceğin gerçek bir deneyimdir.

#### Küçük ama eksiksiz bir başvuru dosyası hazırla

CV, kısa bir tanıtım metni ve güncel iletişim bilgilerin birbiriyle tutarlı olsun. Hedeflediğin rolü, bulunduğun şehri, işe başlayabileceğin tarihi ve kullanabildiğin dilleri kolayca görülecek şekilde yaz. Deneyimini olduğundan büyük göstermeden, yaptığın işi ve aldığın sorumluluğu açıklayan kısa cümleler kur. Okuyan kişinin önce kim olduğunu, sonra neden bu role başvurduğunu anlamasını sağla.

İlanın istediği belgeleri tek tek kontrol et ve yalnızca gerçekten sahip olduğun eğitimleri belirt. Hangi belgenin gerekli olduğu konusunda belirsizlik varsa işverenden açıklama iste. İlk iletişimde istenmeyen kişisel belgeleri topluca göndermek yerine, paylaşılacak dosyayı ve başvuru kanalını netleştir. Dosyana anlaşılır bir isim ver ve bağlantıların açıldığını başka bir cihazda kontrol et.

#### Başvurunu ilandaki ihtiyaçla ilişkilendir

Kendine kısa bir ilan değerlendirme listesi oluştur: görevler, deneyim beklentisi, çalışma dönemi, konum ve başlangıç tarihi. Her maddeyi mevcut durumunla karşılaştır. Sana uyan ilanları seçtikten sonra başvuru mesajının ilk iki cümlesini o role göre yaz. Hangi pozisyon için iletişim kurduğunu ve hangi deneyiminin ilgili olduğunu açıkça belirtmen, uzun bir genel tanıtımdan daha kullanışlıdır.

Başvurularını basit bir tabloda takip et. İlan bağlantısı, başvuru tarihi, iletişim kişisi ve bir sonraki adımı kaydet. Böylece aynı ilana farklı mesajlar göndermez, görüşme geldiğinde hangi ekipten haber aldığını kolayca hatırlarsın. Yanıt beklerken profilindeki eksikleri tamamlamak ve benzer görevleri incelemek, süreci daha planlı yürütmeni sağlar.

#### Görüşmeye örneklerle hazırlan

Kendini bir dakikada tanıtabileceğin doğal bir anlatım hazırla: bugüne kadar ne yaptın, hangi role yöneliyorsun ve bu ekibe ne katabilirsin? Ardından üç gerçek örnek seç. Yoğunlukla başa çıktığın bir anı, ekip içinde çözdüğün bir sorunu ve yeni bir işi nasıl öğrendiğini anlat. Henüz yapmadığın bir görev sorulursa bunu açıkça söyle ve öğrenme yaklaşımını paylaş.

Senin soruların da görüşmenin parçası olsun. İlk haftadaki sorumlulukları, kime rapor vereceğini, ekip düzenini ve değerlendirme sürecini sor. Görüşme sonunda bir sonraki adımı ve yaklaşık zamanlamayı öğren. Konuşma biter bitmez önemli noktaları not almak, farklı fırsatları sakin biçimde karşılaştırmana yardımcı olur.

#### Bir sonraki adımı somutlaştır

Hazırlığını bitirmek için belirsiz bir hedef yerine küçük bir plan yap. Bugün hedef rolünü seç; ardından CV ve profilindeki bilgileri eşleştir. Başvurmadan önce ilanı bir kez daha oku ve mesajında karşılık vermediğin bir beklenti kalıp kalmadığını kontrol et. İlk başvurun kusursuz olmak zorunda değil, ama seni doğru ve anlaşılır biçimde temsil etmeli.

Kontrol listesi:

- Hedeflediğim rolü ve başlangıç tarihimi belirledim.
- CV ve profil bilgilerimi güncelledim.
- İlandaki beklentileri tek tek kontrol ettim.
- Görüşme için üç gerçek deneyim örneği hazırladım.

Düğme: İlk adımını profilinle at. Deneyimini, becerilerini ve kariyer hedefini aynı yerde bir araya getir. → “Crew profilini oluştur”

### English

**Your first yacht job: where to begin.**

From choosing the right role to your first interview, take your first steps towards a career at sea with confidence.

> A strong start comes from explaining what you can do, what you want to learn and when you are available, rather than applying to every vacancy.

#### Start by finding the right role for you

Once you decide to enter the yachting industry, your first step is to understand the day-to-day work of each department. Deck, interior, galley and engineering roles call for different skills. Compare job descriptions side by side and look beyond the title to the tasks you would actually do. Are you most motivated by an active outdoor environment, detailed service preparation or solving technical problems?

You do not need previous yacht experience to have something valuable to offer. Look for specific examples from hospitality, restaurants, maintenance, event planning or customer service. Prioritising tasks during a busy service or handing over a shift clearly to your team are real experiences you can draw on when explaining why you would suit a new role.

#### Prepare a concise, complete application

Keep your CV, short introduction and current contact details consistent. Make your target role, current location, availability and languages easy to find. Describe the work you have done and the responsibilities you have held in short, specific sentences without overstating your experience. Help the reader understand who you are before explaining why you are applying for this particular role.

Check each document the vacancy asks for and list only the training you actually hold. If you are unsure which documents are required, ask the employer to clarify. Before sending personal documents that have not been requested, confirm what to share and which application channel to use. Give your file a clear name and check that its links open on another device.

#### Connect your application to the role

Create a short checklist for assessing vacancies: duties, experience required, contract period, location and start date. Compare each point with your own circumstances. Once you have found suitable roles, tailor the first two sentences of your application message to each one. Clearly naming the position and explaining which part of your experience is relevant is more useful than a long, general introduction.

Track your applications in a simple table. Record the vacancy link, application date, contact person and next step. This helps you avoid sending different messages for the same role and remember which team has contacted you when an interview comes through. While you wait, fill any gaps in your profile and review similar roles to keep your search organised.

#### Prepare real examples for your interview

Practise a natural, one-minute introduction: what you have done so far, the role you are looking for and what you could contribute to the crew. Then choose three real examples. Describe a time you handled pressure, solved a problem with a team and learned a new task. If you are asked about something you have not done, say so clearly and explain how you approach learning.

Your questions matter too. Ask about your responsibilities in the first week, who you would report to, how the crew works together and how your progress would be reviewed. Before the interview ends, clarify the next step and the likely timing. Write down the key points afterwards so you can compare opportunities thoughtfully.

#### Make your next step specific

Replace an open-ended goal with a small, practical plan. Choose your target role today, then make sure the information in your CV and profile matches. Before applying, read the vacancy again and check whether there is an expectation your message has not addressed. Your first application does not have to be perfect, but it should represent you clearly and accurately.

Checklist:

- I have chosen my target role and availability date.
- My CV and profile are up to date.
- I have checked each requirement in the vacancy.
- I have prepared three real examples for my interview.

Button: Start with your crew profile. Bring your experience, skills and career ambitions together in one place. → “Create your crew profile”
