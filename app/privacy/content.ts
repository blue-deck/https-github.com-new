import type { LegalContent } from "../components/LegalDocument";

// Describes what the product really does. When a rule in the code changes
// (who sees a profile, how long a record stays), this text changes with it and
// legalPolicies.ts gets a new version.
export const privacyContent: Record<"en" | "tr", LegalContent> = {
  en: {
    eyebrow: "Privacy Policy",
    title: "Clear privacy for crew and yachts.",
    intro:
      "What BlueDeck stores, who can see it, how long it is kept and what you can do about it.",
    sections: [
      {
        id: "responsible",
        title: "Who is responsible",
        paragraphs: [
          "BlueDeck is responsible for the personal information used to run this service. Send questions and requests about your information to info@bluedeck.app.",
          "When a captain, yacht owner or management company adds information about other people, they are also responsible for having the right to do so and for how it is used.",
        ],
      },
      {
        id: "information",
        title: "What we store",
        paragraphs: [
          "We store what you enter, what is created while you use BlueDeck, and the technical records needed to keep the service safe.",
        ],
        bullets: [
          "Account: name, email, phone number, account type and yacht position.",
          "Crew profile: experience, availability, languages, skills, references, certificates and the files you add to them, profile photo and gallery. You may also add personal details such as date of birth, gender, marital status, height, weight, smoking and visible tattoos, and travel documents such as your passport or visa.",
          "Yacht workspace: yacht details, crew members, invitations, checklists, task photos, documents with their expiry dates, and the official crew list with the travel document details the captain enters.",
          "Jobs: job posts, applications, cover notes and the copy of your profile sent with an application.",
          "Contact form: your name, email, subject and message.",
          "Technical records: sign-in sessions, request times, limits based on IP address and service logs.",
        ],
      },
      {
        id: "use",
        title: "Why we use it",
        paragraphs: [
          "We use this information to run your account, list crew for employers, publish job posts, handle applications, build your CV, run yacht workspaces, answer you, prevent abuse and meet legal duties.",
          "Depending on the case, we rely on our agreement with you, on our legitimate interest in keeping BlueDeck safe and useful, on a legal duty, or on your own choice to add and show something.",
        ],
      },
      {
        id: "visibility",
        title: "Who can see a crew profile",
        paragraphs: [
          "Crew and Captain accounts with a confirmed email are listed in Find Crew automatically. Set Availability to Not available to leave the list at any time. You can still apply for jobs.",
        ],
        bullets: [
          "Everyone, including visitors without an account: a shortened name, Crew ID, position, location, nationality, availability, languages, skills, preferences, years of experience, professional summary, profile photo, up to four gallery photos, and the number of documents and references.",
          "Signed-in captain, owner and management accounts: all of the above, plus gender, marital status, height, weight, smoking and visible tattoos when you have added them.",
          "An employer you apply to: your full CV, with your full name, phone, email, personal details without your date of birth, work experience, the certificates you selected for the CV and the references marked Show on CV. This ends when you withdraw the application.",
          "The captain or owner of a yacht you join: your name, contact details, position and nationality, the names and expiry dates of the documents marked Show on my CV, and the date of birth and gender needed for the official crew list.",
          "People you invite or accept in Team/Couple: your name, Crew ID and position.",
        ],
        closing:
          "Only you can open the files of your documents. Your passport details and the contact details of your references are never shown in Find Crew.",
      },
      {
        id: "recipients",
        title: "Who else receives information",
        paragraphs: [
          "BlueDeck does not sell personal information. We share it only with the people described above, with companies that run parts of the service for us, and when the law requires it.",
        ],
        bullets: [
          "Supabase: sign-in, database and private file storage.",
          "Vercel and Cloudflare: hosting, delivery, network protection and the security check on forms.",
          "Email delivery providers: account confirmation, password and security messages.",
          "Open-Meteo: the place name you type in a location field, to suggest matching places.",
          "BlueDeck administrators: only when needed for support, approvals or safety.",
        ],
      },
      {
        id: "international",
        title: "Processing in other countries",
        paragraphs: [
          "BlueDeck and these companies may process information in more than one country. Where the law asks for it, such transfers are covered by contractual or other legal safeguards. Contact us to learn more.",
        ],
      },
      {
        id: "retention",
        title: "How long we keep it",
        paragraphs: [
          "Your account and profile stay until you ask us to delete them. Some records are removed earlier, automatically:",
        ],
        bullets: [
          "Completed checklists and their task photos: after six months.",
          "Unanswered invitations: 30 days after they expire. Accepted, declined or cancelled invitation records: after one year.",
          "Your line in the official crew list of a yacht: when you leave that yacht.",
          "The profile copy sent with an application: after one year at most, or 30 days after the application is withdrawn or rejected.",
          "Closed applications: two years after they were sent.",
          "Password reset records: one day after use or expiry.",
        ],
        closing:
          "When you ask us to delete your account, we remove your personal information. We keep only what a yacht must keep in its own records, or what the law, a dispute or security requires, and only for as long as needed.",
      },
      {
        id: "security",
        title: "Security",
        paragraphs: [
          "BlueDeck uses email confirmation, separate permissions for each account type and yacht, private file storage, upload limits, single-use password reset links and activity records. No internet service can promise complete security, so please protect your devices, password and email account too.",
        ],
      },
      {
        id: "rights",
        title: "Your choices and rights",
        paragraphs: [
          "You can correct or remove most information yourself in My Profile and Settings.",
          "Depending on the law that applies to you, such as the GDPR or the Turkish KVKK, you may ask for access to your information, a copy of it, its correction or deletion, or object to how it is used. You may also complain to your data protection authority. We may need to confirm who you are before we act.",
          "Send requests to info@bluedeck.app.",
        ],
      },
      {
        id: "storage",
        title: "Cookies and browser storage",
        paragraphs: [
          "BlueDeck keeps your sign-in session, your language and the time of your last activity in your browser, and uses a strictly necessary cookie while you reset your password. A small offline page is stored so the site can tell you when the connection is lost. There are no advertising or tracking cookies.",
        ],
      },
      {
        id: "changes",
        title: "Age limit and changes",
        paragraphs: [
          "BlueDeck is for adults who work in, recruit for or manage yachts. It is not for children.",
          "When this policy changes in an important way it gets a new date and, where the law requires it, we ask for your acceptance again.",
        ],
      },
    ],
  },
  tr: {
    eyebrow: "Gizlilik Politikası",
    title: "Mürettebat ve yatlar için açık gizlilik.",
    intro:
      "BlueDeck hangi bilgileri saklar, bunları kim görür, ne kadar süre tutar ve siz neler yapabilirsiniz.",
    sections: [
      {
        id: "responsible",
        title: "Sorumlu kim",
        paragraphs: [
          "Bu hizmeti çalıştırmak için kullanılan kişisel bilgilerden BlueDeck sorumludur. Bilgilerinizle ilgili soru ve taleplerinizi info@bluedeck.app adresine gönderebilirsiniz.",
          "Bir kaptan, yat sahibi veya yönetim şirketi başka kişilerin bilgilerini eklediğinde, buna hakkı olmasından ve bilgilerin nasıl kullanıldığından kendisi de sorumludur.",
        ],
      },
      {
        id: "information",
        title: "Hangi bilgileri saklıyoruz",
        paragraphs: [
          "Girdiğiniz bilgileri, BlueDeck’i kullanırken oluşan kayıtları ve hizmeti güvende tutmak için gereken teknik kayıtları saklarız.",
        ],
        bullets: [
          "Hesap: ad, e-posta, telefon numarası, hesap türü ve yattaki görev.",
          "Mürettebat profili: deneyim, uygunluk, diller, beceriler, referanslar, sertifikalar ve bunlara eklediğiniz dosyalar, profil fotoğrafı ve galeri. İsterseniz doğum tarihi, cinsiyet, medeni durum, boy, kilo, sigara ve görünür dövme gibi kişisel bilgileri ve pasaport ya da vize gibi seyahat belgelerini de ekleyebilirsiniz.",
          "Yat çalışma alanı: yat bilgileri, mürettebat, davetler, kontrol listeleri, görev fotoğrafları, belgeler ve geçerlilik tarihleri ile kaptanın girdiği seyahat belgesi bilgilerini içeren resmi mürettebat listesi.",
          "İş ilanları: ilanlar, başvurular, ön yazılar ve başvuruyla birlikte gönderilen profil kopyanız.",
          "İletişim formu: adınız, e-postanız, konu ve mesajınız.",
          "Teknik kayıtlar: oturumlar, istek zamanları, IP adresine dayalı sınırlar ve hizmet kayıtları.",
        ],
      },
      {
        id: "use",
        title: "Neden kullanıyoruz",
        paragraphs: [
          "Bu bilgileri hesabınızı çalıştırmak, mürettebatı işverenlere listelemek, ilan yayınlamak, başvuruları yürütmek, CV’nizi hazırlamak, yat çalışma alanlarını sunmak, size yanıt vermek, kötüye kullanımı önlemek ve yasal yükümlülükleri yerine getirmek için kullanırız.",
          "Duruma göre sizinle olan hizmet sözleşmemize, BlueDeck’i güvenli ve kullanışlı tutmaktaki meşru menfaatimize, yasal bir yükümlülüğe veya bir bilgiyi ekleme ve gösterme tercihinize dayanırız.",
        ],
      },
      {
        id: "visibility",
        title: "Mürettebat profilini kim görebilir",
        paragraphs: [
          "E-postası onaylı Crew ve Captain hesapları Mürettebat Bul listesinde kendiliğinden yer alır. Uygunluk durumunuzu “Müsait değil” yaparak listeden istediğiniz an çıkabilirsiniz. İlanlara yine başvurabilirsiniz.",
        ],
        bullets: [
          "Hesabı olmayan ziyaretçiler dahil herkes: kısaltılmış ad, Crew ID, pozisyon, konum, uyruk, uygunluk, diller, beceriler, tercihler, deneyim yılı, profesyonel özet, profil fotoğrafı, en fazla dört galeri fotoğrafı ile belge ve referans sayısı.",
          "Giriş yapmış kaptan, yat sahibi ve yönetim hesapları: yukarıdakilere ek olarak, eklediyseniz cinsiyet, medeni durum, boy, kilo, sigara ve görünür dövme bilgileri.",
          "Başvurduğunuz işveren: tam adınız, telefonunuz, e-postanız, doğum tarihiniz dışındaki kişisel bilgileriniz, iş deneyiminiz, CV için seçtiğiniz sertifikalar ve “CV’de göster” olarak işaretlenen referanslarla birlikte CV’nizin tamamı. Başvurunuzu geri çektiğinizde bu erişim sona erer.",
          "Katıldığınız yatın kaptanı veya sahibi: adınız, iletişim bilgileriniz, pozisyonunuz ve uyruğunuz, “CV’mde göster” olarak işaretlediğiniz belgelerin adı ve geçerlilik tarihi ile resmi mürettebat listesi için gereken doğum tarihi ve cinsiyet.",
          "Team/Couple’da davet ettiğiniz veya kabul ettiğiniz kişiler: adınız, Crew ID’niz ve pozisyonunuz.",
        ],
        closing:
          "Belgelerinizin dosyalarını yalnızca siz açabilirsiniz. Pasaport bilgileriniz ve referanslarınızın iletişim bilgileri Mürettebat Bul sayfasında hiçbir zaman gösterilmez.",
      },
      {
        id: "recipients",
        title: "Bilgileri başka kimler alır",
        paragraphs: [
          "BlueDeck kişisel bilgi satmaz. Bilgileri yalnızca yukarıda anlatılan kişilerle, hizmetin bazı bölümlerini bizim adımıza çalıştıran şirketlerle ve yasa gerektirdiğinde paylaşırız.",
        ],
        bullets: [
          "Supabase: giriş, veritabanı ve özel dosya saklama.",
          "Vercel ve Cloudflare: barındırma, iletim, ağ koruması ve formlardaki güvenlik kontrolü.",
          "E-posta gönderim sağlayıcıları: hesap onayı, şifre ve güvenlik mesajları.",
          "Open-Meteo: konum alanına yazdığınız yer adı, eşleşen yerleri önermek için.",
          "BlueDeck yöneticileri: yalnızca destek, onay veya güvenlik için gerektiğinde.",
        ],
      },
      {
        id: "international",
        title: "Başka ülkelerde işleme",
        paragraphs: [
          "BlueDeck ve bu şirketler bilgileri birden fazla ülkede işleyebilir. Yasanın gerektirdiği durumlarda bu aktarımlar sözleşmesel veya diğer yasal güvencelerle korunur. Ayrıntılı bilgi için bize yazabilirsiniz.",
        ],
      },
      {
        id: "retention",
        title: "Ne kadar süre saklıyoruz",
        paragraphs: [
          "Hesabınız ve profiliniz, silinmesini isteyene kadar kalır. Bazı kayıtlar daha önce, kendiliğinden silinir:",
        ],
        bullets: [
          "Tamamlanan kontrol listeleri ve görev fotoğrafları: altı ay sonra.",
          "Yanıtlanmayan davetler: süresi dolduktan 30 gün sonra. Kabul edilen, reddedilen veya iptal edilen davet kayıtları: bir yıl sonra.",
          "Bir yatın resmi mürettebat listesindeki satırınız: o yattan ayrıldığınızda.",
          "Başvuruyla gönderilen profil kopyası: en geç bir yıl sonra ya da başvuru geri çekildikten veya reddedildikten 30 gün sonra.",
          "Sonuçlanmış başvurular: gönderildikten iki yıl sonra.",
          "Şifre yenileme kayıtları: kullanıldıktan veya süresi dolduktan bir gün sonra.",
        ],
        closing:
          "Hesabınızı silmemizi istediğinizde kişisel bilgilerinizi sileriz. Yalnızca bir yatın kendi kayıtlarında tutması gerekenleri ya da yasa, bir uyuşmazlık veya güvenlik nedeniyle gerekenleri, gerektiği süre kadar saklarız.",
      },
      {
        id: "security",
        title: "Güvenlik",
        paragraphs: [
          "BlueDeck e-posta onayı, her hesap türü ve yat için ayrı yetkiler, özel dosya saklama, yükleme sınırları, tek kullanımlık şifre yenileme bağlantıları ve işlem kayıtları kullanır. Hiçbir internet hizmeti tam güvenlik sözü veremez. Bu nedenle cihazlarınızı, şifrenizi ve e-posta hesabınızı siz de koruyun.",
        ],
      },
      {
        id: "rights",
        title: "Tercihleriniz ve haklarınız",
        paragraphs: [
          "Bilgilerinizin çoğunu Profilim ve Ayarlar sayfalarından kendiniz düzeltebilir veya silebilirsiniz.",
          "KVKK veya GDPR gibi sizin için geçerli olan yasaya göre bilgilerinize erişmeyi, bir kopyasını almayı, düzeltilmesini veya silinmesini isteyebilir ve kullanılmasına itiraz edebilirsiniz. Veri koruma kurumuna şikâyette de bulunabilirsiniz. İşlem yapmadan önce kimliğinizi doğrulamamız gerekebilir.",
          "Taleplerinizi info@bluedeck.app adresine gönderebilirsiniz.",
        ],
      },
      {
        id: "storage",
        title: "Çerezler ve tarayıcı kayıtları",
        paragraphs: [
          "BlueDeck oturumunuzu, dilinizi ve son işlem zamanınızı tarayıcınızda tutar. Şifrenizi yenilerken yalnızca bu iş için gerekli bir çerez kullanır. Bağlantı kesildiğinde sizi bilgilendirebilmek için küçük bir çevrimdışı sayfa saklanır. Reklam veya takip çerezi yoktur.",
        ],
      },
      {
        id: "changes",
        title: "Yaş sınırı ve değişiklikler",
        paragraphs: [
          "BlueDeck yatlarda çalışan, yatlar için işe alım yapan veya yat yöneten yetişkinler içindir. Çocuklar için değildir.",
          "Bu politika önemli bir şekilde değiştiğinde yeni bir tarih alır. Yasa gerektiriyorsa onayınızı yeniden isteriz.",
        ],
      },
    ],
  },
};
