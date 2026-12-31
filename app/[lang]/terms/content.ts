import type { LegalContent } from "../../components/LegalDocument";

export const termsContent: Record<"en" | "tr", LegalContent> = {
  en: {
    title: "Terms of Use",
    intro:
      "What you can expect from BlueDeck, and what we expect from everyone who uses it.",
    sections: [
      {
        id: "agreement",
        title: "Agreement and age",
        paragraphs: [
          "These terms apply when you create an account or use BlueDeck. You must be at least 18, be able to accept these terms, and use BlueDeck only for lawful work on and around yachts.",
        ],
      },
      {
        id: "accounts",
        title: "Your account",
        paragraphs: [
          "Give accurate information, keep your email and password safe, and use only your own account. Tell info@bluedeck.app quickly if you think someone else has used it. We may ask for email confirmation, your current password or a security check before sensitive actions.",
        ],
      },
      {
        id: "authority",
        title: "Roles and authority",
        paragraphs: [
          "Crew, captains, owners and management companies have different permissions. Add a yacht or invite a person only when you have real authority to do so. Do not share your access or use it to see a yacht, person or document outside your responsibility.",
        ],
      },
      {
        id: "profiles",
        title: "Your profile and your CV",
        paragraphs: [
          "Your profile, your CV and your photos open only to you. Whoever runs a yacht you join sees what the Privacy Policy lists. You decide who gets your CV.",
          "You are responsible for having the right to add every photo and statement in your profile, and for it being true. BlueDeck does not check qualifications, certificates or references.",
        ],
      },
      {
        id: "operations",
        title: "Yacht operations and safety",
        paragraphs: [
          "Checklists, alerts, suggested service intervals, the logbook, the hours of rest, documents and crew records help you stay organised. They do not replace the captain's judgement, the maker's manual, an official logbook, flag state or class rules, ISM procedures, medical or legal advice, or required safety systems. The people in charge of the yacht remain responsible for navigation, seaworthiness, safety, employment and legal compliance.",
          "Notifications and emails can arrive late or not at all. Do not rely on them alone for dates and safety.",
        ],
      },
      {
        id: "records",
        title: "Documents and records",
        paragraphs: [
          "BlueDeck helps you store documents, follow expiry dates and prepare lists such as the crew list. It does not check that a document is genuine, complete or accepted by an authority. Check every document yourself and get professional advice where needed.",
        ],
      },
      {
        id: "conduct",
        title: "What is not allowed",
        paragraphs: [
          "Do not use BlueDeck to lie about who you are or what you are qualified for, to discriminate unlawfully, to harass, threaten or exploit anyone, to share offensive or unlawful content, to send spam, to upload harmful software, to copy information about members in bulk, to get around access limits, or to test or disturb the service without written permission.",
          "We do not tolerate offensive content or abusive behaviour. Some offensive words are refused automatically. With “Report” you can tell us about a person, an invitation or a conversation, and you can block the person. We check every report, remove what breaks these rules and suspend accounts that break them seriously or repeatedly.",
        ],
      },
      {
        id: "content",
        title: "Your content",
        paragraphs: [
          "Your content stays yours. You allow BlueDeck to store, copy, resize and show it worldwide, only as needed to run, protect and improve the service and to follow the choices you make in your account. You confirm that it is accurate and lawful and does not violate anyone's privacy or rights.",
        ],
      },
      {
        id: "materials",
        title: "BlueDeck materials",
        paragraphs: [
          "The BlueDeck name, design and software are protected. Apart from normal use of the service, you may not copy, resell or reverse engineer them, or build a confusingly similar service from them.",
        ],
      },
      {
        id: "third-parties",
        title: "Privacy and other providers",
        paragraphs: [
          "The Privacy Policy explains how personal information is handled. BlueDeck depends on hosting, storage, email, notification and security providers. Their availability can affect the service.",
        ],
      },
      {
        id: "availability",
        title: "Changes and suspension",
        paragraphs: [
          "We may improve, change or end a feature. We try to give reasonable notice of important changes, but urgent security or legal changes can apply at once. We may limit or suspend an account to protect people, look into abuse, follow the law or stop unauthorised access to a yacht.",
        ],
      },
      {
        id: "liability",
        title: "Limits of responsibility",
        paragraphs: [
          "We run BlueDeck with reasonable care, but we cannot promise that records, reminders or the service itself are free of errors or always available. As far as the law allows, BlueDeck is not responsible for the running of a yacht, what users do, indirect losses or events outside its reasonable control. Nothing here removes a responsibility that the law does not allow to be removed.",
        ],
      },
      {
        id: "ending",
        title: "Leaving BlueDeck and contact",
        paragraphs: [
          "You may stop using BlueDeck at any time and delete your account yourself in Settings. The Privacy Policy describes what is deleted and what stays.",
          "Send questions, complaints and legal notices to info@bluedeck.app. When these terms change in an important way they get a new date, and we may ask for your acceptance again.",
        ],
      },
    ],
  },
  tr: {
    title: "Kullanım Şartları",
    intro:
      "BlueDeck’ten ne bekleyebilirsiniz ve BlueDeck’i kullanan herkesten ne bekliyoruz.",
    sections: [
      {
        id: "agreement",
        title: "Anlaşma ve yaş",
        paragraphs: [
          "Bu şartlar, hesap açtığınızda veya BlueDeck’i kullandığınızda geçerlidir. En az 18 yaşında olmalı, bu şartları kabul edebilecek durumda olmalı ve BlueDeck’i yalnızca yatlarla ilgili yasal işler için kullanmalısınız.",
        ],
      },
      {
        id: "accounts",
        title: "Hesabınız",
        paragraphs: [
          "Doğru bilgi verin, e-postanızı ve şifrenizi koruyun, yalnızca kendi hesabınızı kullanın. Hesabınızı başkasının kullandığını düşünüyorsanız hemen info@bluedeck.app adresine yazın. Hassas işlemlerden önce e-posta onayı, mevcut şifreniz veya bir güvenlik kontrolü isteyebiliriz.",
        ],
      },
      {
        id: "authority",
        title: "Roller ve yetki",
        paragraphs: [
          "Mürettebat, kaptan, yat sahibi ve yönetim şirketi hesaplarının yetkileri farklıdır. Yalnızca gerçekten yetkiniz varsa yat ekleyin veya birini davet edin. Erişiminizi paylaşmayın ve sorumluluğunuz dışındaki bir yatı, kişiyi veya belgeyi görmek için kullanmayın.",
        ],
      },
      {
        id: "profiles",
        title: "Profiliniz ve CV’niz",
        paragraphs: [
          "Profilinizi, CV’nizi ve fotoğraflarınızı yalnızca siz açabilirsiniz. Katıldığınız yatı yöneten kişi, Gizlilik Politikası’nda yazanları görür. CV’nizin kime gideceğine siz karar verirsiniz.",
          "Profilinize eklediğiniz her fotoğraf ve bilgi için gerekli hakka sahip olmak ve bunların doğru olması sizin sorumluluğunuzdadır. BlueDeck nitelikleri, sertifikaları veya referansları kontrol etmez.",
        ],
      },
      {
        id: "operations",
        title: "Yat operasyonları ve güvenlik",
        paragraphs: [
          "Kontrol listeleri, uyarılar, önerilen bakım aralıkları, seyir defteri, dinlenme saatleri, belgeler ve mürettebat kayıtları düzenli kalmanıza yardım eder. Kaptanın kararının, üreticinin kılavuzunun, resmî gemi jurnalinin, bayrak devleti veya klas kurallarının, ISM prosedürlerinin, tıbbi veya hukuki danışmanlığın ya da zorunlu güvenlik sistemlerinin yerini tutmaz. Seyir, denize elverişlilik, güvenlik, istihdam ve yasalara uygunluktan yatın sorumluları sorumlu olmaya devam eder.",
          "Bildirimler ve e-postalar geç gelebilir veya hiç gelmeyebilir. Tarihler ve güvenlik için yalnızca onlara güvenmeyin.",
        ],
      },
      {
        id: "records",
        title: "Belgeler ve kayıtlar",
        paragraphs: [
          "BlueDeck belge saklamanıza, bitiş tarihlerini izlemenize ve mürettebat listesi gibi listeler hazırlamanıza yardım eder. Bir belgenin gerçek, eksiksiz veya bir kurum tarafından kabul edilir olduğunu kontrol etmez. Her belgeyi kendiniz kontrol edin ve gerektiğinde uzmandan destek alın.",
        ],
      },
      {
        id: "conduct",
        title: "Neler yasak",
        paragraphs: [
          "BlueDeck’i kimliğiniz veya nitelikleriniz hakkında yalan söylemek, yasa dışı ayrımcılık yapmak, birini taciz etmek, tehdit etmek veya sömürmek, saldırgan ya da yasa dışı içerik paylaşmak, istenmeyen mesaj göndermek, zararlı yazılım yüklemek, üyelerin bilgilerini toplu olarak kopyalamak, erişim sınırlarını aşmak veya yazılı izin olmadan hizmeti denemek ya da bozmak için kullanmayın.",
          "Saldırgan içeriğe ve kötü davranışa izin vermeyiz. Bazı saldırgan kelimeler otomatik olarak reddedilir. Bir kişiyi, daveti veya yazışmayı “Şikâyet et” ile bize bildirebilir ve kişiyi engelleyebilirsiniz. Her şikâyeti inceler, bu kurallara aykırı içeriği kaldırır, kuralları ağır biçimde veya tekrar tekrar çiğneyen hesapları askıya alırız.",
        ],
      },
      {
        id: "content",
        title: "İçeriğiniz",
        paragraphs: [
          "İçeriğiniz sizin kalır. BlueDeck’in bu içeriği dünya genelinde saklamasına, kopyalamasına, yeniden boyutlandırmasına ve göstermesine izin verirsiniz. Bu izin yalnızca hizmeti çalıştırmak, korumak, geliştirmek ve hesabınızdaki tercihlere uymak için gerektiği kadardır. İçeriğin doğru ve yasal olduğunu, kimsenin gizliliğini veya haklarını ihlal etmediğini onaylarsınız.",
        ],
      },
      {
        id: "materials",
        title: "BlueDeck’e ait materyaller",
        paragraphs: [
          "BlueDeck adı, tasarımı ve yazılımı korunur. Hizmetin olağan kullanımı dışında bunları kopyalayamaz, satamaz, tersine mühendislik yapamaz veya bunlarla karıştırılabilecek kadar benzer bir hizmet kuramazsınız.",
        ],
      },
      {
        id: "third-parties",
        title: "Gizlilik ve diğer sağlayıcılar",
        paragraphs: [
          "Kişisel bilgilerin nasıl kullanıldığını Gizlilik Politikası açıklar. BlueDeck barındırma, saklama, e-posta, bildirim ve güvenlik sağlayıcılarıyla çalışır. Bu sağlayıcılardaki kesintiler hizmeti etkileyebilir.",
        ],
      },
      {
        id: "availability",
        title: "Değişiklikler ve askıya alma",
        paragraphs: [
          "Bir özelliği geliştirebilir, değiştirebilir veya sonlandırabiliriz. Önemli değişiklikleri makul bir süre önce bildirmeye çalışırız. Acil güvenlik veya yasa değişiklikleri hemen uygulanabilir. İnsanları korumak, kötüye kullanımı incelemek, yasaya uymak veya bir yata yetkisiz erişimi durdurmak için bir hesabı sınırlayabilir ya da askıya alabiliriz.",
        ],
      },
      {
        id: "liability",
        title: "Sorumluluğun sınırları",
        paragraphs: [
          "BlueDeck’i makul özenle çalıştırırız. Ancak kayıtların, hatırlatmaların veya hizmetin hatasız ve her zaman erişilebilir olacağına söz veremeyiz. Yasanın izin verdiği ölçüde BlueDeck yatın işletilmesinden, kullanıcıların davranışlarından, dolaylı zararlardan veya makul kontrolü dışındaki olaylardan sorumlu değildir. Yasanın kaldırılmasına izin vermediği hiçbir sorumluluk bu şartlarla kaldırılmaz.",
        ],
      },
      {
        id: "ending",
        title: "BlueDeck’ten ayrılma ve iletişim",
        paragraphs: [
          "BlueDeck’i kullanmayı istediğiniz an bırakabilir ve hesabınızı Ayarlar sayfasından kendiniz silebilirsiniz. Nelerin silindiği ve nelerin kaldığı Gizlilik Politikası’nda yazar.",
          "Soru, şikâyet ve yasal bildirimlerinizi info@bluedeck.app adresine gönderin. Bu şartlar önemli bir şekilde değiştiğinde yeni bir tarih alır ve onayınızı yeniden isteyebiliriz.",
        ],
      },
    ],
  },
};
