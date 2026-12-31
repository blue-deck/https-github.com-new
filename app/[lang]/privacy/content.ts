import type { LegalContent } from "../../components/LegalDocument";

// Describes what the product really does. When a rule in the code changes
// (who sees a profile, how long a record stays), this text changes with it and
// legalPolicies.ts gets a new version.
export const privacyContent: Record<"en" | "tr", LegalContent> = {
  en: {
    title: "Privacy Policy",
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
          "Crew profile: experience, languages, skills, references, certificates and the files you add to them, profile photo and gallery. You may also add personal details such as date of birth, gender, marital status, height, weight, smoking and visible tattoos, and travel documents such as your passport or visa.",
          "Yacht workspace: yacht details, crew members, invitations, checklists, task photos, documents with their expiry dates, and the official crew list with the travel document details the captain enters.",
          "Records of a yacht: defects and work, equipment and its maintenance, the inventory, the logbook with voyages and drills, and expenses, each with its notes and photos and with who wrote, changed or finished it and when.",
          "Hours of work and rest: when you worked on board, day by day, your notes about it, and who confirmed a month.",
          "Messages: what you write with other members and when, whom you block, and what you report.",
          "Notifications: what we told you about and when, your notification settings, and the push address of every device that gets notifications.",
          "Support: your name, email, subject and message when you write to us.",
          "Technical records: sign-in sessions, request times, limits based on IP address and service logs.",
          "Fault reports: when something breaks, the kind of page, the technical message and the kind of browser, without your name, account or IP address. What could point to a person is removed before we store it.",
        ],
      },
      {
        id: "use",
        title: "Why we use it",
        paragraphs: [
          "We use this information to run your account, run yacht workspaces, build your CV, tell you what is new, answer you, prevent abuse and meet legal duties.",
          "Depending on the case, we rely on our agreement with you, on our legitimate interest in keeping BlueDeck safe and useful, on a legal duty, or on your own choice to add and show something.",
        ],
      },
      {
        id: "visibility",
        title: "Who can see your profile",
        paragraphs: [
          "A profile is private. BlueDeck has no public list of its members.",
        ],
        bullets: [
          "Only you: your profile, your CV, your photos, your references and the files of your documents. You make the CV yourself and decide who gets it.",
          "The captain or owner of a yacht you join: your name, contact details, position and nationality, the names and expiry dates of the documents marked Show on my CV, and the date of birth and gender needed for the official crew list. This ends when you leave the yacht.",
          "Everybody else on board of that yacht: your name and your position, and what you write, photograph and do in its records. After you leave, only those entries stay with your name.",
          "Only you and the captain or owner of the yacht: your hours of work and rest, and the expenses you write down.",
          "A captain or owner who enters your Crew ID to invite you: that the number belongs to a member. The invitation carries your name only once you accept it.",
        ],
      },
      {
        id: "messages",
        title: "Messages, reports and blocks",
        paragraphs: [
          "You can write with people an invitation or a yacht connects you with. The other person sees your name and your messages. BlueDeck administrators see messages only when somebody reports the conversation.",
          "When you report a person or a conversation, the administrators see your name, your reason and a copy of what you reported. Of a conversation that is the last 30 messages. The reported person does not learn who reported them.",
          "When you block somebody, we do not tell them.",
        ],
      },
      {
        id: "notifications",
        title: "Notifications and emails",
        paragraphs: [
          "BlueDeck tells you what is new on the site, on the devices where you switch notifications on, and by email when you have not seen something after a while. In Settings you choose the subjects and how you hear about them. Important news about your account always appears on the site.",
          "Notifications to a device are encrypted. They go through the push service of your browser or phone, which belongs to Google, Apple, Mozilla or Microsoft. These companies can see that something arrives, but not what it says.",
          "Our emails say what is new. The words of your messages are not in them. Somebody without an account gets an email from us only when a captain invites this address to a yacht.",
        ],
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
          "Brevo: sends our emails, such as account confirmation, password and security messages, invitations and notifications.",
          "Google, Apple, Mozilla or Microsoft: carry encrypted notifications to the devices where you switch them on.",
          "Open-Meteo: the place name you type in a location field, to suggest matching places.",
          "BlueDeck administrators: only when needed for support, reports or safety.",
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
          "Your account and profile stay until you delete them. Some records are removed earlier, automatically:",
        ],
        bullets: [
          "Completed checklists and their task photos: after six months.",
          "Unanswered invitations: 30 days after they expire. Accepted, declined or cancelled invitation records: after one year.",
          "Records of a yacht with their notes and photos: until the captain or whoever wrote them deletes them, or the yacht is deleted. What was taken from the inventory and added to it: two years.",
          "Hours of work and rest: three years after the day, because a yacht has to be able to show them. They are deleted earlier with the yacht or with your account.",
          "Your line in the official crew list of a yacht: when you leave that yacht.",
          "Conversations: two years after the last message, or as soon as both people have deleted them.",
          "Blocks: until you remove them. Reports: one year after our decision, or longer while a measure is in force.",
          "Messages to BlueDeck: two years after you sent them.",
          "Notifications: after 90 days. The push address of a device: when you sign out there or switch notifications off, or after 180 days without use.",
          "Files that nothing uses any more, such as a photo you replaced: after two days.",
          "Password reset records: one day after use or expiry.",
          "Fault reports: 30 days after the fault was last seen.",
          "Records of features BlueDeck no longer offers: they are locked away and used for nothing. They are deleted two years after they were made at the latest, or with your account.",
        ],
      },
      {
        id: "deletion",
        title: "When you delete your account",
        paragraphs: [
          "You can delete your account yourself at any time in Settings. Your profile, files, yachts and conversations are deleted at once. This is what stays:",
        ],
        bullets: [
          "Tasks you finished: they stay in the checklists of the yacht, without your name.",
          "What you wrote and photographed in the records of a yacht that belongs to somebody else: it stays there, without your name.",
          "Reports you sent: they stay until they are done, without your name and your messages.",
          "The number of the deleted account: for 90 days, so that a restored backup cannot bring it back.",
          "Copies in backups: for 30 days at most.",
        ],
        closing:
          "We keep something longer only when the law or a dispute requires it. What others have already saved on their own devices, such as your CV, is out of our hands.",
        link: {
          href: "/account-deletion",
          label: "How to delete your account",
        },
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
          "You can correct or remove most information yourself in My Profile and Settings. In Settings you can also download a copy of your data and delete your account.",
          "Depending on the law that applies to you, such as the GDPR or the Turkish KVKK, you may ask for access to your information, a copy of it, its correction or deletion, or object to how it is used. You may also complain to your data protection authority. We may need to confirm who you are before we act.",
          "Send requests to info@bluedeck.app.",
        ],
      },
      {
        id: "storage",
        title: "Cookies and browser storage",
        paragraphs: [
          "BlueDeck keeps your sign-in session, your language, the time of your last activity and your choices for this device (staying signed in, notifications) in your browser. It uses only two cookies: one remembers the language you choose, so that pages arrive in it, and one is strictly necessary while you reset your password. There are no advertising or tracking cookies.",
          "On your phone, in the installed app and on a computer where you stay signed in, BlueDeck also keeps a copy of the pages you opened last and what they showed, so that you can read them without a connection. Messages that could not be sent yet wait there as well. The copies stay on your device and are not used for longer than 30 days. All of this is deleted when you sign out. On a shared computer nothing of this is kept.",
        ],
      },
      {
        id: "changes",
        title: "Age limit and changes",
        paragraphs: [
          "BlueDeck is for adults who own, run or work on yachts. It is not for children.",
          "When this policy changes in an important way it gets a new date and, where the law requires it, we ask for your acceptance again.",
        ],
      },
    ],
  },
  tr: {
    title: "Gizlilik Politikası",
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
          "Mürettebat profili: deneyim, diller, beceriler, referanslar, sertifikalar ve bunlara eklediğiniz dosyalar, profil fotoğrafı ve galeri. İsterseniz doğum tarihi, cinsiyet, medeni durum, boy, kilo, sigara ve görünür dövme gibi kişisel bilgileri ve pasaport ya da vize gibi seyahat belgelerini de ekleyebilirsiniz.",
          "Yat çalışma alanı: yat bilgileri, mürettebat, davetler, kontrol listeleri, görev fotoğrafları, belgeler ve geçerlilik tarihleri ile kaptanın girdiği seyahat belgesi bilgilerini içeren resmi mürettebat listesi.",
          "Yatın kayıtları: arızalar ve işler, ekipman ve bakımı, envanter, seyirleri ve tatbikatlarıyla seyir defteri ve masraflar; notları, fotoğrafları ve kimin ne zaman yazdığı, değiştirdiği veya bitirdiği.",
          "Çalışma ve dinlenme saatleri: yatta gün gün ne zaman çalıştığınız, bununla ilgili notlarınız ve bir ayı kimin onayladığı.",
          "Mesajlar: diğer üyelerle ne zaman ne yazıştığınız, kimi engellediğiniz ve neyi şikâyet ettiğiniz.",
          "Bildirimler: size neyi ne zaman haber verdiğimiz, bildirim ayarlarınız ve bildirim alan her cihazın bildirim adresi.",
          "Destek: bize yazdığınızda adınız, e-postanız, konu ve mesajınız.",
          "Teknik kayıtlar: oturumlar, istek zamanları, IP adresine dayalı sınırlar ve hizmet kayıtları.",
          "Hata kayıtları: bir şey bozulduğunda sayfanın türü, teknik mesaj ve tarayıcı türü; adınız, hesabınız ve IP adresiniz olmadan. Kişiyi gösterebilecek bilgileri kaydetmeden önce çıkarırız.",
        ],
      },
      {
        id: "use",
        title: "Neden kullanıyoruz",
        paragraphs: [
          "Bu bilgileri hesabınızı çalıştırmak, yat çalışma alanlarını sunmak, CV’nizi hazırlamak, yenilikleri size haber vermek, size yanıt vermek, kötüye kullanımı önlemek ve yasal yükümlülükleri yerine getirmek için kullanırız.",
          "Duruma göre sizinle olan hizmet sözleşmemize, BlueDeck’i güvenli ve kullanışlı tutmaktaki meşru menfaatimize, yasal bir yükümlülüğe veya bir bilgiyi ekleme ve gösterme tercihinize dayanırız.",
        ],
      },
      {
        id: "visibility",
        title: "Profilinizi kim görebilir",
        paragraphs: [
          "Profiliniz size özeldir. BlueDeck’te üyelerin herkese açık bir listesi yoktur.",
        ],
        bullets: [
          "Yalnızca siz: profiliniz, CV’niz, fotoğraflarınız, referanslarınız ve belgelerinizin dosyaları. CV’nizi kendiniz hazırlar, kime vereceğinize kendiniz karar verirsiniz.",
          "Katıldığınız yatın kaptanı veya sahibi: adınız, iletişim bilgileriniz, pozisyonunuz ve uyruğunuz, “CV’mde göster” olarak işaretlediğiniz belgelerin adı ve geçerlilik tarihi ile resmi mürettebat listesi için gereken doğum tarihi ve cinsiyet. Yattan ayrıldığınızda bu erişim sona erer.",
          "O yattaki diğer kişiler: adınız ve pozisyonunuz ile yatın kayıtlarında yazdıklarınız, eklediğiniz fotoğraflar ve yaptıklarınız. Yattan ayrıldığınızda yalnızca bu kayıtlar adınızla kalır.",
          "Yalnızca siz ve yatın kaptanı veya sahibi: çalışma ve dinlenme saatleriniz ile yazdığınız masraflar.",
          "Sizi davet etmek için Crew ID’nizi yazan kaptan veya yat sahibi: bu numaranın bir üyeye ait olduğu. Adınızı ancak daveti kabul ettiğinizde görür.",
        ],
      },
      {
        id: "messages",
        title: "Mesajlar, şikâyetler ve engeller",
        paragraphs: [
          "Bir davet veya yat üzerinden bağlantınız olan kişilerle yazışabilirsiniz. Karşınızdaki kişi adınızı ve mesajlarınızı görür. BlueDeck yöneticileri mesajları yalnızca biri yazışmayı şikâyet ettiğinde görür.",
          "Bir kişiyi veya yazışmayı şikâyet ettiğinizde yöneticiler adınızı, nedeninizi ve şikâyet ettiğiniz içeriğin bir kopyasını görür. Yazışmalarda bu kopya son 30 mesajdır. Şikâyet edilen kişi, kimin şikâyet ettiğini öğrenmez.",
          "Birini engellediğinizde kendisine haber verilmez.",
        ],
      },
      {
        id: "notifications",
        title: "Bildirimler ve e-postalar",
        paragraphs: [
          "BlueDeck size yenilikleri sitede, bildirimleri açtığınız cihazlarda ve bir gelişmeyi bir süre görmediyseniz e-posta ile haber verir. Hangi konuları nasıl haber alacağınızı Ayarlar sayfasında seçersiniz. Hesabınızla ilgili önemli gelişmeler sitede her zaman görünür.",
          "Cihazınıza gelen bildirimler şifrelidir. Tarayıcınızın veya telefonunuzun Google, Apple, Mozilla ya da Microsoft’a ait bildirim hizmetinden geçer. Bu şirketler bir bildirim geldiğini görebilir, içeriğini göremez.",
          "E-postalarımızda neyin yeni olduğu yazar. Mesajlarınızın metni yer almaz. Hesabı olmayan birine yalnızca bir kaptan bu adresi yatına davet ettiğinde e-posta göndeririz.",
        ],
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
          "Brevo: hesap onayı, şifre ve güvenlik mesajları, davetler ve bildirimler gibi e-postalarımızı gönderir.",
          "Google, Apple, Mozilla veya Microsoft: şifreli bildirimleri, açtığınız cihazlara iletir.",
          "Open-Meteo: konum alanına yazdığınız yer adı, eşleşen yerleri önermek için.",
          "BlueDeck yöneticileri: yalnızca destek, şikâyet veya güvenlik için gerektiğinde.",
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
          "Hesabınız ve profiliniz, siz silene kadar kalır. Bazı kayıtlar daha önce, kendiliğinden silinir:",
        ],
        bullets: [
          "Tamamlanan kontrol listeleri ve görev fotoğrafları: altı ay sonra.",
          "Yanıtlanmayan davetler: süresi dolduktan 30 gün sonra. Kabul edilen, reddedilen veya iptal edilen davet kayıtları: bir yıl sonra.",
          "Yatın kayıtları, notları ve fotoğraflarıyla: kaptan veya yazan kişi silene ya da yat silinene kadar. Envanterden alınanlar ve eklenenler: iki yıl.",
          "Çalışma ve dinlenme saatleri: o günden üç yıl sonra; çünkü bir yat bunları gösterebilmek zorundadır. Yatla ya da hesabınızla birlikte daha önce silinir.",
          "Bir yatın resmi mürettebat listesindeki satırınız: o yattan ayrıldığınızda.",
          "Yazışmalar: son mesajdan iki yıl sonra ya da iki kişi de sildiğinde.",
          "Engeller: siz kaldırana kadar. Şikâyetler: kararımızdan bir yıl sonra; alınan önlem sürüyorsa daha uzun.",
          "BlueDeck’e yazdığınız mesajlar: gönderdikten iki yıl sonra.",
          "Bildirimler: 90 gün sonra. Bir cihazın bildirim adresi: o cihazda çıkış yaptığınızda veya bildirimleri kapattığınızda, kullanılmıyorsa 180 gün sonra.",
          "Artık hiçbir yerde kullanılmayan dosyalar, örneğin değiştirdiğiniz bir fotoğraf: iki gün sonra.",
          "Şifre yenileme kayıtları: kullanıldıktan veya süresi dolduktan bir gün sonra.",
          "Hata kayıtları: hatanın son görülmesinden 30 gün sonra.",
          "BlueDeck’in artık sunmadığı özelliklere ait kayıtlar: kilitli tutulur ve hiçbir şey için kullanılmaz. En geç oluşmalarından iki yıl sonra ya da hesabınızla birlikte silinir.",
        ],
      },
      {
        id: "deletion",
        title: "Hesabınızı sildiğinizde",
        paragraphs: [
          "Hesabınızı Ayarlar sayfasından istediğiniz an kendiniz silebilirsiniz. Profiliniz, dosyalarınız, yatlarınız ve yazışmalarınız hemen silinir. Yalnızca şunlar kalır:",
        ],
        bullets: [
          "Tamamladığınız görevler: yatın kontrol listelerinde adınız olmadan kalır.",
          "Başkasına ait bir yatın kayıtlarında yazdıklarınız ve fotoğraflarınız: orada adınız olmadan kalır.",
          "Gönderdiğiniz şikâyetler: işlemi bitene kadar adınız ve mesajlarınız olmadan kalır.",
          "Silinen hesabın numarası: geri yüklenen bir yedek hesabı geri getirmesin diye 90 gün tutulur.",
          "Yedeklerdeki kopyalar: en fazla 30 gün kalır.",
        ],
        closing:
          "Bir bilgiyi daha uzun süre yalnızca yasa veya bir uyuşmazlık gerektirdiğinde saklarız. Başkalarının kendi cihazına kaydettikleri, örneğin CV’niz, bizim elimizde değildir.",
        link: {
          href: "/account-deletion",
          label: "Hesabınızı nasıl silersiniz?",
        },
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
          "Bilgilerinizin çoğunu Profilim ve Ayarlar sayfalarından kendiniz düzeltebilir veya silebilirsiniz. Ayarlar’dan verilerinizin bir kopyasını indirebilir ve hesabınızı silebilirsiniz.",
          "KVKK veya GDPR gibi sizin için geçerli olan yasaya göre bilgilerinize erişmeyi, bir kopyasını almayı, düzeltilmesini veya silinmesini isteyebilir ve kullanılmasına itiraz edebilirsiniz. Veri koruma kurumuna şikâyette de bulunabilirsiniz. İşlem yapmadan önce kimliğinizi doğrulamamız gerekebilir.",
          "Taleplerinizi info@bluedeck.app adresine gönderebilirsiniz.",
        ],
      },
      {
        id: "storage",
        title: "Çerezler ve tarayıcı kayıtları",
        paragraphs: [
          "BlueDeck oturumunuzu, dilinizi, son işlem zamanınızı ve bu cihazla ilgili tercihlerinizi (oturumun açık kalması, bildirimler) tarayıcınızda tutar. Yalnızca iki çerez kullanır: biri, sayfalar o dilde gelsin diye seçtiğiniz dili hatırlar; diğeri yalnızca şifrenizi yenilerken gereklidir. Reklam veya takip çerezi yoktur.",
          "Telefonunuzda, yüklü uygulamada ve oturumunuzun açık kaldığı bilgisayarda, son açtığınız sayfaların ve gösterdiklerinin bir kopyası da saklanır. Böylece bunları bağlantı olmadan da okuyabilirsiniz. Henüz gönderilemeyen mesajlarınız da orada bekler. Kopyalar cihazınızdan çıkmaz ve 30 günden uzun kullanılmaz. Çıkış yaptığınızda bunların hepsi silinir. Ortak bir bilgisayarda hiçbiri saklanmaz.",
        ],
      },
      {
        id: "changes",
        title: "Yaş sınırı ve değişiklikler",
        paragraphs: [
          "BlueDeck yatı olan, yat yöneten veya yatlarda çalışan yetişkinler içindir. Çocuklar için değildir.",
          "Bu politika önemli bir şekilde değiştiğinde yeni bir tarih alır. Yasa gerektiriyorsa onayınızı yeniden isteriz.",
        ],
      },
    ],
  },
};
