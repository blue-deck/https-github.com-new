-- BlueDeck becomes the operations system for yachts. This is what the new site
-- needs before it goes online; the site that is online keeps working with it.

begin;

-- Rather fail and try again than make members wait behind this migration.
set local lock_timeout = '5s';

insert into private.bluedeck_legal_versions (version, accepts_signups)
values ('2027-01-05', true);

-- Whether a captain may invite crew. An administrator can pause that.
create function public.bluedeck_may_invite_crew(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path to ''
as $function$
  select not private.bluedeck_is_captain_paused(p_user_id);
$function$;

revoke all on function public.bluedeck_may_invite_crew(uuid)
from public, anon, authenticated;
grant execute on function public.bluedeck_may_invite_crew(uuid)
to service_role;

-- The blog speaks about life and work on board. The article about finding a
-- first position is kept in docs/arsiv/is-platformu.md.
delete from public.blog_posts where slug = 'first-yacht-job';

update public.blog_posts as article
set draft = changed.document,
    published = changed.document,
    published_updated_at = statement_timestamp()
from (
  values
    (
      'yacht-crew-cv',
      $article${
  "author": "BlueDeck Blog",
  "categoryId": "cv-profile",
  "content": {
    "en": {
      "checklist": [
        "My name, position and contact details are easy to find.",
        "I have explained my experience through specific responsibilities.",
        "I have added the expiry dates of my certificates.",
        "I have checked my PDF on a phone as well."
      ],
      "ctaDescription": "Add your experience, skills and certificates to your profile and save your CV as a PDF in two languages.",
      "ctaHref": "/profile/cv",
      "ctaLabel": "Make my CV",
      "ctaTitle": "Your CV is ready in a few minutes.",
      "description": "A clear introduction, specific experience and the right information in the right order. Keep your CV up to date and ready.",
      "imageAlt": "A modern yacht bridge with wide windows overlooking the sea",
      "sections": [
        {
          "id": "ilk-bakis",
          "paragraphs": [
            "Place your name, position, contact details and current location at the top of your CV. Use this space to answer the reader’s first questions instead of filling it with a lengthy personal introduction. Check that your email address is correct and your phone number includes a country code. These small details make it easier for someone to get in touch.",
            "In your short profile paragraph, focus on the experience you bring and where you are developing, rather than a string of flattering adjectives. If you moved from hospitality into interior work, connect your experience in service preparation, guest communication and teamwork. If you are new to yachting, be open about that and describe your strengths clearly."
          ],
          "title": "Answer the essentials at a glance"
        },
        {
          "id": "somut-deneyim",
          "paragraphs": [
            "List your experience with the most recent role first. For each position, include the dates, your position and the setting you worked in. Then use a few short points to explain what you actually did. Instead of simply writing “responsible for service”, describe how you prepared for service, tracked supplies and handled shift handovers. Any figures you include should be accurate and something you can explain.",
            "You can describe confidential work without naming a yacht or its guests. What matters is making your role and responsibilities clear. If you are just starting out, include relevant internships, projects and seasonal work, but do not present them as professional yacht experience. When your CV matches what you say, you also speak with more confidence."
          ],
          "title": "Turn a list of duties into specific experience"
        },
        {
          "id": "beceriler",
          "paragraphs": [
            "Group the tools you can use, your service or maintenance experience, language abilities and relevant training under clear headings. Rather than relying on vague claims such as “strong communicator”, show where you have used that skill in your experience section. Repeating the same information in several places adds length and makes the important points harder to find.",
            "Be realistic about how you use each language in everyday conversation, with guests or at work. Write the names of courses and certificates as they appear on your documents, and make it clear when a programme is still in progress. Shorten long lists: the aim is to give the reader easy access to what matters."
          ],
          "title": "Describe skills in terms of the work"
        },
        {
          "id": "sertifikalar",
          "title": "Keep an eye on your certificates",
          "paragraphs": [
            "Gather the expiry dates of your STCW courses, medical certificate, passport and visas in one place. Noticing in the last week that something is about to expire makes it hard to find a place and a date for renewal. When you add the expiry date to every document on BlueDeck, you hear about it in good time."
          ]
        },
        {
          "id": "duzen-ve-kontrol",
          "paragraphs": [
            "Use simple headings, consistent date formatting and a comfortable text size. Leave space between sections instead of squeezing your experience onto one page in tiny type. After saving your CV as a PDF, open it on both a computer and a phone. Check for text that overflows or gets cut off.",
            "Use your own name in the file name. Let your referees know before sharing their contact details. If possible, read the text aloud for your final check; this can help you spot long sentences, repeated words and inconsistent dates."
          ],
          "title": "Create a document that is easy to read"
        },
        {
          "id": "profil-uyumu",
          "paragraphs": [
            "On BlueDeck your CV is made from your profile. When you add a new position, course or language, your CV changes with it; you never have to write the document again. Take ten minutes at the end of a season to add your new experience, a reference and your photos. That way your CV is ready whenever somebody asks for it."
          ],
          "title": "Let your profile keep your CV up to date"
        }
      ],
      "seoDescription": "",
      "seoTitle": "",
      "takeaway": "Your CV does not need to tell your entire life story. It should show at a glance what you do well and which duties you have carried.",
      "title": "Create a crew CV that tells your story."
    },
    "tr": {
      "checklist": [
        "Adım, pozisyonum ve iletişim bilgilerim ilk bakışta görünüyor.",
        "Deneyimlerimi somut görevlerle açıkladım.",
        "Sertifikalarımın bitiş tarihlerini ekledim.",
        "PDF dosyamı telefonda da kontrol ettim."
      ],
      "ctaDescription": "Deneyim, beceri ve sertifikalarını profiline ekle; CV’ni iki dilde PDF olarak kaydet.",
      "ctaHref": "/profile/cv",
      "ctaLabel": "CV’mi hazırla",
      "ctaTitle": "CV’n birkaç dakikada hazır.",
      "description": "Net bir giriş, somut deneyimler ve doğru bir bilgi sırası. CV’n her zaman güncel ve hazır dursun.",
      "imageAlt": "Geniş pencerelerinden deniz görünen bir yatın modern köprüüstü",
      "sections": [
        {
          "id": "ilk-bakis",
          "paragraphs": [
            "CV’nin üst kısmında adın, pozisyonun, iletişim bilgilerin ve bulunduğun şehir yer alsın. Bu alanı uzun bir kişisel tanıtımla doldurmak yerine, okuyan kişinin ilk sorularını yanıtla. E-posta adresinin doğru yazıldığını ve telefon numaranda ülke kodu bulunduğunu kontrol et. Küçük ayrıntılar, sana kolayca ulaşılmasını sağlar.",
            "Kısa profil paragrafında kaç farklı sıfatla kendini övebildiğin değil, hangi deneyimi getirdiğin ve nerede geliştiğin anlaşılsın. Örneğin otelcilikten iç hizmetlere geçtiysen servis düzeni, misafir iletişimi ve ekip çalışmasındaki deneyimini birbirine bağla. Yatlarda yeniysen bunu saklamak yerine güçlü olduğun alanları açıkça tarif et."
          ],
          "title": "İlk bakışta temel soruları yanıtla"
        },
        {
          "id": "somut-deneyim",
          "paragraphs": [
            "Deneyimlerini en güncel olandan başlayarak sırala. Her pozisyon için tarih aralığı, görev adı ve çalıştığın ortamı belirt. Ardından birkaç kısa maddeyle hangi işleri üstlendiğini anlat. Sadece “servisten sorumluydum” demek yerine, servis öncesi hazırlığı, malzeme takibini ve vardiya devrini nasıl yürüttüğünü yaz. Sayı kullanıyorsan gerçek ve açıklayabileceğin bir bilgi olduğundan emin ol.",
            "Gizlilik gerektiren işlerde tekne ya da misafir adı paylaşmadan da deneyimini anlatabilirsin. Rolünü ve sorumluluklarını anlaşılır kılman yeterli. Mesleğe yeni başladıysan staj, proje ve sezonluk işlerini ekleyebilirsin; ancak bunları profesyonel yat deneyimi gibi sunma. CV’nde yazan ile anlattığının birbirini tutması, kendini rahat ifade etmeni de sağlar."
          ],
          "title": "Görev listesini somut deneyime dönüştür"
        },
        {
          "id": "beceriler",
          "paragraphs": [
            "Kullanabildiğin araçları, servis veya bakım deneyimini, dil seviyelerini ve ilgili eğitimlerini ayrı başlıklarda topla. “İletişimi kuvvetli” gibi tek başına belirsiz kalan ifadeleri çoğaltmak yerine, bu beceriyi nerede kullandığını deneyim bölümünde göster. Aynı bilgiyi üç farklı yerde tekrar etmek CV’yi uzatır ve önemli noktaları gizler.",
            "Dil bilgin için günlük konuşma, misafir iletişimi veya iş ortamındaki kullanımını gerçekçi biçimde değerlendir. Eğitim ve sertifikaların adlarını belgelerinde yazdığı şekliyle ekle; henüz tamamlanmamış bir programı bitmiş gibi gösterme. Uzun listeleri kısalt: amaç, önemli bilgilere kolay erişim sağlamaktır."
          ],
          "title": "Becerileri işin diliyle yaz"
        },
        {
          "id": "sertifikalar",
          "title": "Sertifikalarının süresini takip et",
          "paragraphs": [
            "STCW eğitimlerinin, sağlık raporunun, pasaportunun ve vizelerinin bitiş tarihini tek yerde topla. Bir belgenin dolmak üzere olduğunu son hafta fark etmek, yenileme için yer ve tarih bulmayı zorlaştırır. BlueDeck’te her belgeye bitiş tarihini yazdığında, süresi dolmadan önce haber alırsın."
          ]
        },
        {
          "id": "duzen-ve-kontrol",
          "paragraphs": [
            "Sade başlıklar, tutarlı tarih biçimi ve rahat okunan bir yazı boyutu kullan. Bölümler arasında boşluk bırak; deneyimini küçücük metinlerle tek sayfaya sıkıştırma. Belgeyi PDF olarak kaydettikten sonra bilgisayarda ve telefonda aç. Satır taşması veya kesilen metin olup olmadığını kontrol et.",
            "Dosya adında kendi adını kullan. Referans bilgilerini paylaşmadan önce ilgili kişiye haber ver. Son kontrolü mümkünse metni yüksek sesle okuyarak yap; bu yöntem uzun cümleleri, tekrarlanan kelimeleri ve tarih tutarsızlıklarını fark etmeyi kolaylaştırır."
          ],
          "title": "Okunabilir bir dosya oluştur"
        },
        {
          "id": "profil-uyumu",
          "paragraphs": [
            "BlueDeck’te CV’n profilinden oluşur. Yeni bir görev, eğitim veya dil eklediğinde CV’n de aynı anda yenilenir; belgeyi baştan yazman gerekmez. Sezon sonunda on dakika ayırıp yeni deneyimini, referansını ve fotoğraflarını ekle. Böylece CV’n istendiğinde hazır olur."
          ],
          "title": "CV’n profilinle birlikte güncel kalsın"
        }
      ],
      "seoDescription": "",
      "seoTitle": "",
      "takeaway": "CV’nin görevi bütün hayatını anlatmak değil; neyi iyi yaptığını ve hangi görevleri üstlendiğini ilk bakışta göstermektir.",
      "title": "Seni doğru anlatan bir crew CV’si hazırla."
    }
  },
  "coverImage": "/media/guides/yacht-bridge-v1.webp",
  "slug": "yacht-crew-cv"
}$article$::jsonb
    ),
    (
      'first-week-onboard',
      $article${
  "author": "BlueDeck Blog",
  "categoryId": "onboard-life",
  "content": {
    "en": {
      "checklist": [
        "I have confirmed my arrival plan and contact person.",
        "I know where to find the daily plan and who to report to.",
        "I have noted the rules for shared spaces.",
        "I have asked for a short review of my first week."
      ],
      "ctaDescription": "Your tasks, the papers of the yacht and your messages with the captain stand together on BlueDeck.",
      "ctaHref": "/signup/crew",
      "ctaLabel": "Create a crew account",
      "ctaTitle": "Be on the same page as your new crew.",
      "description": "A new setting, a new crew and a shared routine. Small, thoughtful habits that help you settle into life on board.",
      "imageAlt": "A polished stainless steel yacht windlass and anchor chain reflecting sunlight on a teak deck",
      "sections": [
        {
          "id": "gelmeden-once",
          "paragraphs": [
            "Before joining the yacht, confirm the meeting place, arrival time and person you should contact. Ask what to bring, what to wear and what to expect from your personal space on board. Use the crew’s packing list as your starting point instead of guessing. If your travel or arrival plans change, let the relevant person know in good time. A calmer first day often starts with these small arrangements.",
            "Have a notebook or a notes app ready to use. You will hear many names, locations and instructions on your first day. Brief notes can make it easier to settle in than trying to remember everything at once. If there is any uncertainty between the role discussed before you joined and the responsibilities explained on board, ask about it early and clearly."
          ],
          "title": "Clarify expectations before you arrive"
        },
        {
          "id": "ekip-duzeni",
          "paragraphs": [
            "When meeting the crew, focus on learning people’s names and roles. Clarify who you report to, where to find the daily plan and how to let someone know a task is complete. If different people give you competing priorities, check the order with your supervisor instead of guessing. This makes work easier for you and the crew, especially during busy periods.",
            "Listen carefully to the yacht’s own procedures during your induction. Do not assume that a method you learned elsewhere will be the same here. If you encounter unfamiliar equipment or a task you have not done, ask someone who knows it to explain. Clarifying something in your notes before acting on it is better than developing the wrong habit."
          ],
          "title": "Learn who to turn to"
        },
        {
          "id": "ortak-yasam",
          "paragraphs": [
            "On board, work and shared living are closely connected. Keeping belongings in the right places, leaving spaces tidy and returning shared equipment all support the daily routine. Learn how the crew manages cabins, meals and laundry. Be mindful that something which seems like a small mess to you may affect someone else’s work or rest.",
            "Keep communication brief, respectful and clear. If you notice supplies running low or a task taking longer than expected, tell the relevant person. Learn the yacht’s rules for sharing information about guests and crew, and ask about the process for taking photographs or posting on social media. Trust in a shared living environment grows through small, consistent actions."
          ],
          "title": "Small habits matter in shared spaces"
        },
        {
          "id": "is-takibi",
          "paragraphs": [
            "When you receive a new task, make sure you understand the expected result, its priority and the timing. If helpful, briefly repeat the instructions in your own words. When you finish, mention any detail that still needs checking or any step that remains, rather than simply saying the job is done. This gives the next person the information they need without having to find it again.",
            "At the end of the day, take a moment to reflect: what did you learn, where do you still need help and what could you organise better tomorrow? Grouping your notes by task can gradually give you a useful personal reference. Always follow the crew’s current instructions, and check the accuracy of your own notes before passing them on as an official procedure."
          ],
          "title": "A clear handover matters as much as the task"
        },
        {
          "id": "geri-bildirim",
          "paragraphs": [
            "At a suitable moment, ask your supervisor for a brief review of your first week. As well as asking what you could do better, bring up a specific task you would like feedback on. Choose one or two suggestions to focus on during the following week. Settling into a crew takes time; measure progress by how clearly you understand your responsibilities and how consistently you carry them out."
          ],
          "title": "Finish your first week with feedback"
        }
      ],
      "seoDescription": "",
      "seoTitle": "",
      "takeaway": "You do not have to know everything in your first week. Listening carefully, asking the right person and putting what you learn into practice will help you make a strong start.",
      "title": "Your first week on board: finding your rhythm."
    },
    "tr": {
      "checklist": [
        "Varış planımı ve iletişim kişimi teyit ettim.",
        "Günlük planı ve raporlama düzenini öğrendim.",
        "Ortak alanların kullanım kurallarını not aldım.",
        "İlk haftam için kısa bir geri bildirim istedim."
      ],
      "ctaDescription": "Görevlerin, yatın belgeleri ve kaptanınla yazışmaların BlueDeck’te bir arada durur.",
      "ctaHref": "/signup/crew",
      "ctaLabel": "Mürettebat hesabı aç",
      "ctaTitle": "Yeni ekibinle aynı sayfada ol.",
      "description": "Yeni bir ortam, yeni bir ekip, ortak bir düzen. İlk günlerini kolaylaştıracak küçük ama önemli alışkanlıklar.",
      "imageAlt": "Tik güvertede güneş ışığını yansıtan parlak paslanmaz çelik yat ırgatı ve çapa zinciri",
      "sections": [
        {
          "id": "gelmeden-once",
          "paragraphs": [
            "Tekneye katılmadan önce buluşma yerini, saatini ve iletişim kuracağın kişiyi teyit et. Yanında getirmen beklenen eşyaları, kıyafetleri ve kişisel kullanım alanlarının koşullarını sor. Gereksiz hazırlık yapmak yerine ekibin verdiği listeyi temel al. Yolculuk veya varış planın değişirse ilgili kişiye zamanında bilgi ver. İlk günün daha sakin geçmesi, çoğu zaman bu küçük organizasyon adımlarıyla başlar.",
            "Bir not defteri ya da düzenli kullanabileceğin bir not uygulaması hazır bulundur. İlk gün çok sayıda isim, yer ve görev duyacaksın. Her şeyi aklında tutmaya çalışmak yerine önemli bilgileri kısa notlarla kaydetmek daha rahat ilerlemeni sağlar. Başlamadan önce konuşulan rol ile sahada açıklanan sorumluluklar arasında belirsizlik varsa bunu erkenden ve açık bir dille sor."
          ],
          "title": "Gelmeden önce beklentileri netleştir"
        },
        {
          "id": "ekip-duzeni",
          "paragraphs": [
            "İlk tanışmalarda ekipteki kişilerin isimlerini ve görevlerini öğrenmeye odaklan. Kime rapor vereceğini, günlük planı nereden takip edeceğini ve bir iş tamamlandığında nasıl bilgi vereceğini netleştir. Birden fazla kişiden farklı öncelikler duyduğunda kendi başına tahmin etmek yerine sorumlunla sıralamayı teyit et. Bu yaklaşım, özellikle yoğun saatlerde hem senin hem ekibin işini kolaylaştırır.",
            "Tanıtım ve işe alışma sürecinde anlatılan tekneye özgü uygulamaları dikkatle dinle. Daha önce başka bir yerde öğrendiğin yöntemin burada da aynı olduğunu varsayma. Tanımadığın bir ekipman veya görevle karşılaştığında kullanımını bilen kişiden açıklama iste. Not aldığın bir bilgiyi uygulamadan önce anlamadığın kısmı yeniden sormak, yanlış bir alışkanlık geliştirmekten daha faydalıdır."
          ],
          "title": "Kimden ne öğrenebileceğini bil"
        },
        {
          "id": "ortak-yasam",
          "paragraphs": [
            "Teknede çalışma düzeni ile ortak yaşam birbirine yakındır. Eşyalarını belirlenen alanlarda tutmak, kullandığın yeri düzenli bırakmak ve ortak malzemeyi yerine koymak günlük akışı destekler. Kabin, yemek alanı ve çamaşır kullanımıyla ilgili ekibin alışkanlıklarını öğren. Sana küçük görünen bir dağınıklığın başkasının işini veya dinlenmesini etkileyebileceğini düşünerek hareket et.",
            "İletişimde kısa, saygılı ve açık ol. Bir malzemenin azaldığını ya da bir görevin beklediğinden uzun süreceğini fark ettiğinde ilgili kişiyi haberdar et. Misafirler ve ekip arkadaşlarıyla ilgili bilgileri paylaşırken teknenin iletişim kurallarını öğren; fotoğraf çekmek veya sosyal medyada içerik yayımlamak için uygun süreci sor. Ortak yaşamda güven, tekrar eden küçük davranışlarla gelişir."
          ],
          "title": "Ortak alanlarda küçük alışkanlıklar fark yaratır"
        },
        {
          "id": "is-takibi",
          "paragraphs": [
            "Yeni bir görev aldığında beklenen sonucu, önceliği ve zamanlamayı anladığından emin ol. Gerekiyorsa duyduğunu kendi cümlenle kısaca tekrar et. İşi bitirdiğinde yalnızca tamamlandığını söylemek yerine, kontrol edilmesi gereken bir ayrıntı veya eksik kalan bir adım varsa belirt. Böylece sonraki işi devralan kişi aynı bilgiyi yeniden aramak zorunda kalmaz.",
            "Günün sonunda kısa bir değerlendirme yap: bugün ne öğrendin, hangi konuda hâlâ yardıma ihtiyacın var ve yarın neyi daha düzenli yapabilirsin? Notlarını görev türlerine göre ayırmak zamanla kişisel bir çalışma rehberi oluşturur. Ekip tarafından paylaşılan güncel talimatları esas al; kendi notlarını bir başkasına resmi süreç gibi aktarmadan önce doğruluğunu kontrol et."
          ],
          "title": "Görevi almak kadar devretmek de önemli"
        },
        {
          "id": "geri-bildirim",
          "paragraphs": [
            "Uygun bir zamanda sorumlundan ilk haftanla ilgili kısa bir değerlendirme iste. “Neyi daha iyi yapabilirim?” sorusuna ek olarak belirli bir görevi de konuşabilirsin. Aldığın önerilerden bir veya ikisini seçip sonraki hafta uygulamaya odaklan. Ekibin düzenine alışmak zaman alır; ilerlemeyi her işi tek başına yapmakla değil, görevlerini daha net anlayıp daha tutarlı yerine getirmekle değerlendir."
          ],
          "title": "İlk haftayı kısa bir geri bildirimle tamamla"
        }
      ],
      "seoDescription": "",
      "seoTitle": "",
      "takeaway": "İlk hafta her şeyi bilmek zorunda değilsin. Dikkatle dinlemek, doğru kişiye soru sormak ve öğrendiklerini düzenli uygulamak iyi bir başlangıç sağlar.",
      "title": "Teknede ilk hafta: ekibin ritmini yakalamak."
    }
  },
  "coverImage": "/media/guides/yacht-windlass-v1.webp",
  "slug": "first-week-onboard"
}$article$::jsonb
    )
) as changed (slug, document)
where article.slug = changed.slug
  and article.status = 'published';

commit;
