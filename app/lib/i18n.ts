import { generatedPhraseTranslations } from "./phraseTranslations.generated";
import { messageTurkishPhrases } from "./phraseTranslations.messages";
import { reviewedTurkishPhrases } from "./phraseTranslations.reviewed";

export const languages = [
  { code: "en", label: "EN", flag: "🇬🇧", name: "English" },
  { code: "tr", label: "TR", flag: "🇹🇷", name: "Türkçe" },
] as const;

export type Language = (typeof languages)[number]["code"];

export const defaultLanguage: Language = "en";
export const languageStorageKey = "bluedeck.language";

const en = {
  "language.select": "Language",
  "topbar.dashboard": "Dashboard",
  "topbar.settings": "Settings",
  "topbar.logout": "Logout",
  "topbar.account": "Account",
  "topbar.accountFallback": "BlueDeck account",
  "topbar.openMenu": "Open account menu",
  "topbar.closeMenu": "Close account menu",
  "topbar.navigation": "Account navigation",
  "topbar.allAreas": "Your BlueDeck areas",
  "topbar.menuSubtitle": "Quick access to your workspace",
  "topbar.myProfile": "My Profile",
  "topbar.myPhotos": "My photos",
  "topbar.myDeck": "My Deck",
  "topbar.captainWorkspace": "My yachts",
  "topbar.hiring": "My job posts",
  "topbar.administration": "Administration",
  "topbar.language": "Language",
  "nav.trust": "Trust",
  "nav.findJob": "Find Jobs",
  "nav.findCrew": "Find Crew",
  "nav.forYachts": "Yacht-OS",
  "nav.blog": "Blog",
  "nav.about": "About",
  "nav.support": "Support",
  "auth.login": "Log in",
  "auth.signUp": "Create account",
  "footer.description":
    "BlueDeck connects yacht careers, professional crew hiring and private yacht operations in one focused platform.",
  "footer.company": "Company",
  "footer.platform": "Platform",
  "footer.contact": "Contact",
  "footer.operations": "Yacht careers and operations",
  "footer.secureAccess": "Controlled account access",
  "footer.rights": "All rights reserved.",
  "footer.privacy": "Privacy Policy",
  "footer.terms": "Terms",
  "footer.deletion": "Delete account",
  "trust.eyebrow": "Trust",
  "trust.title": "Private yacht data deserves a calm, controlled structure.",
  "trust.intro":
    "BlueDeck is designed around account ownership, yacht membership, document visibility and traceable operational activity.",
  "trust.item1.title": "Real Accounts",
  "trust.item1.text":
    "Users create accounts with their own email, name, role and yacht position.",
  "trust.item2.title": "Secure Login",
  "trust.item2.text":
    "Authentication, email confirmation and password reset are handled through the configured secure provider.",
  "trust.item3.title": "Role-Based Access",
  "trust.item3.text":
    "Yacht operations are separated between owner, captain, management and crew responsibilities.",
  "trust.item4.title": "Brand Email Flow",
  "trust.item4.text":
    "Account emails can be sent through the configured BlueDeck sender and authenticated domain.",
} as const;

type TranslationKey = keyof typeof en;

const tr: Record<TranslationKey, string> = {
  "language.select": "Dil",
  "topbar.dashboard": "Panel",
  "topbar.settings": "Ayarlar",
  "topbar.logout": "Çıkış",
  "topbar.account": "Hesap",
  "topbar.accountFallback": "BlueDeck hesabı",
  "topbar.openMenu": "Hesap menüsünü aç",
  "topbar.closeMenu": "Hesap menüsünü kapat",
  "topbar.navigation": "Hesap menüsü",
  "topbar.allAreas": "BlueDeck alanlarınız",
  "topbar.menuSubtitle": "Çalışma alanınıza hızlı erişim",
  "topbar.myProfile": "Profilim",
  "topbar.myPhotos": "Fotoğraflarım",
  "topbar.myDeck": "My Deck",
  "topbar.captainWorkspace": "Yatlarım",
  "topbar.hiring": "İlanlarım",
  "topbar.administration": "Yönetim",
  "topbar.language": "Dil",
  "nav.trust": "Güven",
  "nav.findJob": "İş Bul",
  "nav.findCrew": "Mürettebat Bul",
  "nav.forYachts": "Yacht-OS",
  "nav.blog": "Blog",
  "nav.about": "Hakkımızda",
  "nav.support": "Destek",
  "auth.login": "Giriş yap",
  "auth.signUp": "Hesap aç",
  "footer.description":
    "BlueDeck; yat kariyerlerini, profesyonel mürettebat işe alımını ve özel yat operasyonlarını tek, odaklı platformda birleştirir.",
  "footer.company": "Şirket",
  "footer.platform": "Platform",
  "footer.contact": "İletişim",
  "footer.operations": "Yat kariyeri ve operasyonları",
  "footer.secureAccess": "Kontrollü hesap erişimi",
  "footer.rights": "Tüm hakları saklıdır.",
  "footer.privacy": "Gizlilik Politikası",
  "footer.terms": "Şartlar",
  "footer.deletion": "Hesap silme",
  "trust.eyebrow": "Güven",
  "trust.title": "Özel yat verisi sakin ve kontrollü bir yapıyı hak eder.",
  "trust.intro": "BlueDeck hesap sahipliği, yat üyeliği, belge görünürlüğü ve izlenebilir operasyon aktivitesi etrafında tasarlanmıştır.",
  "trust.item1.title": "Gerçek Hesaplar",
  "trust.item1.text": "Kullanıcılar kendi e-posta, isim, rol ve yat pozisyonlarıyla hesap oluşturur.",
  "trust.item2.title": "Güvenli Giriş",
  "trust.item2.text": "Kimlik doğrulama, e-posta onayı ve şifre sıfırlama yapılandırılmış güvenli sağlayıcı üzerinden yapılır.",
  "trust.item3.title": "Rol Tabanlı Erişim",
  "trust.item3.text": "Yat operasyonları sahip, kaptan, yönetim ve mürettebat sorumlulukları arasında ayrılır.",
  "trust.item4.title": "Markalı E-posta Akışı",
  "trust.item4.text": "Hesap e-postaları yapılandırılmış BlueDeck göndereni ve doğrulanmış domain üzerinden gönderilebilir.",
};




export const translations: Record<Language, Record<TranslationKey, string>> = {
  en,
  tr,
};

const manualPhraseTranslations: Record<string, Partial<Record<Language, string>>> = {
  "Professional crew network": { tr: "Profesyonel crew ağı" },
  "Finding the right crew.": { tr: "Doğru crew aranıyor." },
  "Crew profiles are loading.": { tr: "Crew profilleri yükleniyor." },
  "Public Crew Directory": { tr: "Herkese Açık Crew Dizini" },
  "Active, email-confirmed Crew and Captain accounts are automatically included in the public Find Crew directory unless Availability is set to Not available. Profile and gallery photos may show a crew member's face, and selected professional and physical profile fields can be public. Full legal names, email addresses, phone numbers, private document files, reference contact details and private file links are not shown there.": {
    tr: "Aktif ve e-posta adresi onaylanmış Crew ve Captain hesapları, Müsaitlik durumu Müsait değil olarak ayarlanmadıkça herkese açık Find Crew dizinine otomatik olarak dahil edilir. Profil ve galeri fotoğraflarında crew üyesinin yüzü görünebilir; seçili profesyonel ve fiziksel profil alanları herkese açık olabilir. Tam yasal adlar, e-posta adresleri, telefon numaraları, özel belge dosyaları, referans iletişim bilgileri ve özel dosya bağlantıları burada gösterilmez.",
  },
  "Overview": { tr: "Genel Bakış" },
  "Checklist": { tr: "Kontrol Listesi" },
  "Checklists": { tr: "Kontrol Listeleri" },
  "Crew": { tr: "Mürettebat" },
  "Owner": { tr: "Sahip" },
  "Back to yacht": { tr: "Yata dön" },
  "← Back to yacht": { tr: "← Yata dön" },
  "BlueDeck Secure Access": { tr: "BlueDeck Güvenli Erişim" },
  "Opening private yacht workspace...": { tr: "Özel yat çalışma alanı açılıyor..." },
  "Private Yacht Command": { tr: "Özel Yat Komutası" },
  "Captain dashboard for crew invitations, duty proof, compliance documents, IMO crew list and connected yacht operations.": {
    tr: "Mürettebat davetleri, görev kanıtları, uyum belgeleri, IMO mürettebat listesi ve bağlantılı yat operasyonları için kaptan paneli.",
  },
  "Readiness": { tr: "Hazırlık" },
  "Invite / Manage Crew": { tr: "Mürettebat Davet / Yönet" },
  "Open Alerts": { tr: "Uyarıları Aç" },
  "Refresh": { tr: "Yenile" },
  "Reference": { tr: "Referans" },
  "Related yacht / vessel": { tr: "İlgili yat / tekne" },
  "Choose CV section": { tr: "CV bölümü seç" },
  "Sections": { tr: "Bölümler" },
  "Personal Details": { tr: "Kişisel Bilgiler" },
  "Personal details": { tr: "Kişisel Bilgiler" },
  "Marital status": { tr: "Medeni durum" },
  "Single": { tr: "Bekâr" },
  "Married": { tr: "Evli" },
  "Identity, contact, photo and summary.": { tr: "Kimlik, iletişim, fotoğraf ve özet." },
  "Yacht Experience": { tr: "Yat Deneyimi" },
  "Yacht experience": { tr: "Yat Deneyimi" },
  "Add yacht experience": { tr: "Yat deneyimi ekle" },
  "Yachts, duties, photos and references.": { tr: "Yatlar, görevler, fotoğraflar ve referanslar." },
  "Yacht details": { tr: "Yat detayları" },
  "Role, dates and vessel information": { tr: "Pozisyon, tarihler ve tekne bilgileri" },
  "CV information": { tr: "CV bilgileri" },
  "Responsibilities and onboard duties": { tr: "Sorumluluklar ve teknedeki görevler" },
  "Present": { tr: "Devam ediyor" },
  "Add contact details only when needed": { tr: "İletişim bilgilerini yalnızca gerektiğinde ekleyin" },
  "Linked to this yacht": { tr: "Bu yata bağlı" },
  "Optional": { tr: "İsteğe bağlı" },
  "Other Work Experience": { tr: "Yat Dışı İş Deneyimi" },
  "Other work experience": { tr: "Yat Dışı İş Deneyimi" },
  "Add other work experience": { tr: "Yat dışı iş deneyimi ekle" },
  "Workplace, role and employment period": { tr: "İş yeri, görev ve çalışma dönemi" },
  "Non-yacht work history, duties and references.": { tr: "Yat dışı iş geçmişi, görevler ve referanslar." },
  "Workplace / company": { tr: "İş yeri / şirket" },
  "Add work experience": { tr: "İş deneyimi ekle" },
  "Responsibilities, achievements and work duties": { tr: "Sorumluluklar, başarılar ve iş görevleri" },
  "Linked to this work": { tr: "Bu işe bağlı" },
  "Skills & Characteristics": { tr: "Beceriler ve Özellikler" },
  "Skills & characteristics": { tr: "Beceriler ve Özellikler" },
  "Skills, traits, preferences and seeking roles.": {
    tr: "Beceriler, özellikler, tercihler ve aranan roller.",
  },
  "Availability": { tr: "Müsaitlik" },
  "Available": { tr: "Müsait" },
  "In 1 week": { tr: "1 hafta içinde" },
  "In 1 month": { tr: "1 ay içinde" },
  "Open to offers": { tr: "Tekliflere açık" },
  "Not available": { tr: "Müsait değil" },
  "Auto-saved": { tr: "Otomatik kaydedildi" },
  "Saving": { tr: "Kaydediliyor" },
  "Shown to employers on your job applications.": {
    tr: "İş başvurularınızda işverenlere gösterilir.",
  },
  "Employment types": { tr: "Çalışma türleri" },
  "Preferred hiring regions": { tr: "Tercih edilen çalışma bölgeleri" },
  "Middle East": { tr: "Orta Doğu" },
  "Northern Europe": { tr: "Kuzey Avrupa" },
  "Permanent": { tr: "Sürekli" },
  "Seasonal": { tr: "Sezonluk" },
  "Rotational": { tr: "Rotasyonlu" },
  "Temporary": { tr: "Geçici" },
  "Documents & Certificates": { tr: "Belgeler & Sertifikalar" },
  "Certificates and CV visibility.": { tr: "Sertifikalar ve CV görünürlüğü." },
  "Other document name": { tr: "Diğer belge adı" },
  "Expiry not set": { tr: "Son kullanma tarihi belirtilmedi" },
  "Photo Gallery": { tr: "Fotoğraf Galerisi" },
  "Yacht and work photos.": { tr: "Yat ve iş fotoğrafları." },
  "Manage your crew ID, documents, expiry dates, photo gallery and CV.": {
    tr: "Crew ID'nizi, belgelerinizi, bitiş tarihlerini, fotoğraf galerinizi ve CV'nizi yönetin.",
  },
  "Documents and images uploaded by users are used for profile, CV, photo gallery, yacht record, checklist proof and operational history purposes inside the BlueDeck account experience.": {
    tr: "Kullanıcıların yüklediği belgeler ve görseller BlueDeck hesap deneyimi içinde profil, CV, fotoğraf galerisi, yat kaydı, kontrol listesi kanıtı ve operasyon geçmişi amaçlarıyla kullanılır.",
  },
  "Professional photo gallery": { tr: "Profesyonel fotoğraf galerisi" },
  "Add professional photos from your yacht work, service moments, onboard projects or maritime experience. They will appear as a clean photo grid on your BlueDeck CV.": {
    tr: "Bu bölümde yat çalışmalarınızdan, servis anlarından, tekne üzerindeki projelerden veya denizcilik deneyiminizden profesyonel fotoğraflar ekleyebilirsiniz. Fotoğraflar BlueDeck CV'nizde temiz bir grid olarak görünür.",
  },
  "Add a gallery photo": { tr: "Galeri fotoğrafı ekle" },
  "Photos are saved automatically after upload.": {
    tr: "Fotoğraflar yüklendikten sonra otomatik kaydedilir.",
  },
  "No gallery photos yet. Add another photo whenever you are ready.": {
    tr: "Henüz galeri fotoğrafı yok. Hazır olduğunuzda yeni bir fotoğraf ekleyebilirsiniz.",
  },
  "Show on CV": { tr: "CV'de göster" },
  "Languages": { tr: "Diller" },
  "Language level profile.": { tr: "Dil seviyesi profili." },
  "Preview / Download": { tr: "Önizleme / İndir" },
  "Review the final CV and save PDF.": { tr: "Final CV'yi gözden geçir ve PDF olarak kaydet." },
  "Review the final CV and download PDF.": { tr: "Final CV'yi gözden geçir ve PDF olarak indir." },
  "PDF ready": { tr: "PDF hazır" },
  "Download PDF": { tr: "PDF indir" },
  "Generating PDF...": { tr: "PDF hazırlanıyor..." },
  "CV PDF generation took too long. Please try again.": { tr: "CV PDF dosyasının hazırlanması çok uzun sürdü. Lütfen tekrar deneyin." },
  "Some CV photos could not be loaded. Please try again.": { tr: "CV'deki bazı fotoğraflar yüklenemedi. Lütfen tekrar deneyin." },
  "CV PDF could not be generated. Please try again.": { tr: "CV PDF dosyası oluşturulamadı. Lütfen tekrar deneyin." },
  "BlueDeck Profile": { tr: "BlueDeck Profili" },
  "Professional Crew Profile": { tr: "Profesyonel Mürettebat Profili" },
  "Experience": { tr: "Deneyim" },
  "No experience added yet.": { tr: "Henüz deneyim eklenmedi." },
  "Saved experiences": { tr: "Kayıtlı deneyimler" },
  "Save changes": { tr: "Değişiklikleri kaydet" },
  "Alerts": { tr: "Uyarılar" },
  "Actions": { tr: "Aksiyonlar" },
  "Save profile": { tr: "Profili kaydet" },
  "Saving...": { tr: "Kaydediliyor..." },
  "Saved": { tr: "Kaydedildi" },
  "Unsaved": { tr: "Kaydedilmedi" },
  "My checklists": { tr: "Kontrol listelerim" },
  "Final BlueDeck CV": { tr: "Final BlueDeck CV" },
  "Review the generated CV below. Use the Save as PDF button inside the preview to download the exact CV layout.": {
    tr: "Oluşturulan CV'yi aşağıda gözden geçir. Birebir CV tasarımını indirmek için önizleme içindeki PDF olarak kaydet butonunu kullan.",
  },
  "Review the generated CV below. Use the Download button inside the preview to save the exact CV layout.": {
    tr: "Oluşturulan CV'yi aşağıda gözden geçir. Birebir CV tasarımını kaydetmek için önizleme içindeki İndir butonunu kullan.",
  },
  "Download": { tr: "İndir" },
  "Gender": { tr: "Cinsiyet" },
  "Male": { tr: "Erkek" },
  "Female": { tr: "Kadın" },
  "Date of Birth": { tr: "Doğum tarihi" },
  "Date of birth": { tr: "Doğum tarihi" },
  "Nationality": { tr: "Uyruk" },
  "Height": { tr: "Boy" },
  "Height cm": { tr: "Boy cm" },
  "Weight": { tr: "Kilo" },
  "Weight kg": { tr: "Kilo kg" },
  "Smoker": { tr: "Sigara" },
  "Visible tattoos": { tr: "Görünür dövme" },
  "Mobile number": { tr: "Telefon numarası" },
  "Name and surname": { tr: "İsim ve soyisim" },
  "CV docs": { tr: "CV belgeleri" },
  "Crew profile / Yacht recruitment": { tr: "Mürettebat profili / Yat işe alımı" },
  "About Me": { tr: "Hakkımda" },
  "Yacht name": { tr: "Yat adı" },
  "Yacht type": { tr: "Yat tipi" },
  "Yacht program": { tr: "Yat programı" },
  "Yacht size": { tr: "Yat boyu" },
  "Size": { tr: "Boy" },
  "Motor yacht": { tr: "Motor yat" },
  "Sailing yacht": { tr: "Yelkenli yat" },
  "Catamaran": { tr: "Katamaran" },
  "Motor catamaran": { tr: "Motor katamaran" },
  "Gulet": { tr: "Gulet" },
  "Expedition yacht": { tr: "Expedition yat" },
  "Classic yacht": { tr: "Klasik yat" },
  "Support vessel": { tr: "Destek teknesi" },
  "Chase boat": { tr: "Takip botu" },
  "Commercial vessel": { tr: "Ticari tekne" },
  "Private": { tr: "Özel" },
  "Charter": { tr: "Charter" },
  "Private / Charter": { tr: "Özel / Charter" },
  "New build": { tr: "Yeni inşa" },
  "Refit": { tr: "Refit" },
  "Delivery": { tr: "Teslim seyri" },
  "Yard period": { tr: "Tersane dönemi" },
  "Race / Regatta": { tr: "Yarış / Regatta" },
  "Captain-grade maritime CV prepared from BlueDeck profile data for private yacht recruitment and management review.": {
    tr: "Özel yat işe alımı ve yönetim incelemesi için BlueDeck profil verilerinden hazırlanmış kaptan seviyesinde denizcilik CV'si.",
  },
  "Mode": { tr: "Mod" },
  "Flag": { tr: "Bayrak" },
  "Voyage": { tr: "Seyir" },
  "Privacy": { tr: "Gizlilik" },
  "Standby": { tr: "Beklemede" },
  "Active": { tr: "Aktif" },
  "Today": { tr: "Bugün" },
  "Crew portal ready": { tr: "Mürettebat portalı hazır" },
  "Connected Workspaces": { tr: "Bağlı Çalışma Alanları" },
  "Recent Activity": { tr: "Son Aktivite" },
  "Yacht Log": { tr: "Yat Günlüğü" },
  "No activity yet. Start by inviting crew or assigning a checklist.": {
    tr: "Henüz aktivite yok. Mürettebat davet ederek veya kontrol listesi atayarak başlayın.",
  },
  "Crew Command": { tr: "Mürettebat Komutası" },
  "Checklist System": { tr: "Kontrol Listesi Sistemi" },
  "Crew My YACHT-OS": { tr: "Mürettebat My YACHT-OS" },
  "IMO Crew List": { tr: "IMO Mürettebat Listesi" },
  "Document Vault": { tr: "Belge Kasası" },
  "Expiry Alerts": { tr: "Bitiş Uyarıları" },
  "Engineering": { tr: "Mühendislik" },
  "Operations": { tr: "Operasyonlar" },
  "Open module": { tr: "Modülü aç" },
  "Course": { tr: "Rota" },
  "Speed": { tr: "Hız" },
  "Provider Required": { tr: "Sağlayıcı Gerekli" },
  "Fuel": { tr: "Yakıt" },
  "Sea": { tr: "Deniz" },
  "Operational": { tr: "Operasyonel" },
  "Monitoring": { tr: "İzleniyor" },
  "Browser Active": { tr: "Tarayıcı Aktif" },
  "BlueDeck Expiry Monitoring": { tr: "BlueDeck Bitiş Takibi" },
  "Track expiring yacht papers, insurance, crew documents, certificates and compliance items.": {
    tr: "Bitişi yaklaşan yat evraklarını, sigortayı, mürettebat belgelerini, sertifikaları ve uyum kalemlerini takip edin.",
  },
  "Sync Document Alerts": { tr: "Belge Uyarılarını Eşitle" },
  "Go to Documents": { tr: "Belgelere Git" },
  "Documents with expiry dates found:": { tr: "Bitiş tarihi olan belgeler:" },
  "Expired": { tr: "Süresi Dolmuş" },
  "Critical": { tr: "Kritik" },
  "Warning": { tr: "Uyarı" },
  "Warnings": { tr: "Uyarılar" },
  "Normal": { tr: "Normal" },
  "Active Alerts": { tr: "Aktif Uyarılar" },
  "No active expiry alerts. Documents will appear automatically three months before their expiry date.": {
    tr: "Aktif bitiş uyarısı yok. Belgeler, bitiş tarihlerinden üç ay önce otomatik olarak burada görünür.",
  },
  "BlueDeck Documents": { tr: "BlueDeck Belgeleri" },
  "Yacht Documents": { tr: "Yat Belgeleri" },
  "Store certificates, licenses, manuals, insurance, contracts and crew files.": {
    tr: "Sertifikaları, lisansları, kılavuzları, sigortayı, kontratları ve mürettebat dosyalarını saklayın.",
  },
  "Upload Document": { tr: "Belge Yükle" },
  "Document title": { tr: "Belge başlığı" },
  "License": { tr: "Lisans" },
  "Technical": { tr: "Teknik" },
  "Insurance": { tr: "Sigorta" },
  "Manual": { tr: "Kılavuz" },
  "Contract": { tr: "Kontrat" },
  "Yacht Papers": { tr: "Yat Evrakları" },
  "Invoice": { tr: "Fatura" },
  "Other": { tr: "Diğer" },
  "Uploading...": { tr: "Yükleniyor..." },
  "Documents": { tr: "Belgeler" },
  "Total:": { tr: "Toplam:" },
  "Loading documents...": { tr: "Belgeler yükleniyor..." },
  "No documents uploaded yet.": { tr: "Henüz belge yüklenmedi." },
  "Selected file:": { tr: "Seçilen dosya:" },
  "Selected file": { tr: "Seçilen dosya" },
  "Delete": { tr: "Sil" },
  "Generating...": { tr: "Oluşturuluyor..." },
  "Total": { tr: "Toplam" },
  "Unread": { tr: "Okunmamış" },
  "Live Feed": { tr: "Canlı Akış" },
  "Realtime": { tr: "Gerçek Zamanlı" },
  "Connected": { tr: "Bağlı" },
  "Mark Read": { tr: "Okundu Yap" },
  "Resolve": { tr: "Çöz" },
  "MMSI number (9 digits)": {
    tr: "MMSI numarası (9 hane)",
  },
  "MMSI must be 9 digits.": {
    tr: "MMSI 9 haneli olmalıdır.",
  },
  "Save MMSI": {
    tr: "MMSI Kaydet",
  },
  "Refresh AIS Provider": {
    tr: "AIS Sağlayıcısını Yenile",
  },
};

export const phraseTranslations: Record<
  string,
  Partial<Record<Language, string>>
> = {};

Object.assign(
  phraseTranslations,
  generatedPhraseTranslations,
  manualPhraseTranslations,
  Object.fromEntries(
    Object.entries({ ...messageTurkishPhrases, ...reviewedTurkishPhrases }).map(
      ([phrase, tr]) => [phrase, { tr }],
    ),
  ),
);

function normalizeTranslationPhrase(phrase: string) {
  return phrase.replace(/\s+/g, " ").trim();
}

const normalizedPhraseTranslations = Object.entries(phraseTranslations).reduce<
  Record<string, Partial<Record<Language, string>>>
>((lookup, [phrase, value]) => {
  const normalized = normalizeTranslationPhrase(phrase).toLocaleLowerCase("en-US");
  lookup[normalized] = value;
  return lookup;
}, {});

function translateDynamicPhrase(phrase: string, language: Language) {
  if (language !== "tr") return phrase;

  const countMatch = phrase.match(/^(\d+)\s+(added|saved|selected|docs|photos)$/i);
  if (countMatch) {
    const [, count, label] = countMatch;
    const labels: Record<string, string> = {
      added: "eklendi",
      docs: "belge",
      photos: "fotoğraf",
      saved: "kaydedildi",
      selected: "seçildi",
    };
    return `${count} ${labels[label.toLocaleLowerCase("en-US")]}`;
  }

  const summaryMatch = phrase.match(/^(\d+) open · (\d+) completed$/i);
  if (summaryMatch) return `${summaryMatch[1]} açık · ${summaryMatch[2]} tamamlandı`;

  const recordMatch = phrase.match(/^(\d+) (open|waiting|crew|records|recorded events|tasks?)$/i);
  if (recordMatch) {
    const labels: Record<string, string> = {
      open: "açık",
      waiting: "bekliyor",
      crew: "mürettebat",
      records: "kayıt",
      "recorded events": "kayıtlı hareket",
      task: "görev",
      tasks: "görev",
    };
    return `${recordMatch[1]} ${labels[recordMatch[2].toLocaleLowerCase("en-US")]}`;
  }

  const taskMatch = phrase.match(/^(Checklist task|Before photo for task) (\d+)$/i);
  if (taskMatch) {
    return taskMatch[1].toLocaleLowerCase("en-US") === "checklist task"
      ? `Kontrol listesi görevi ${taskMatch[2]}`
      : `Görev ${taskMatch[2]} için önceki fotoğraf`;
  }

  const completionMatch = phrase.match(/^CV completion (\d+)%$/i);
  if (completionMatch) return `CV tamamlanma oranı %${completionMatch[1]}`;

  const alertMatch = phrase.match(/^(\d+)\s+(alert|alerts)$/i);
  if (alertMatch) return `${alertMatch[1]} uyarı`;

  const cvDocsMatch = phrase.match(/^(\d+)\s+CV docs$/i);
  if (cvDocsMatch) return `${cvDocsMatch[1]} CV belgesi`;

  const documentLimitMatch = phrase.match(
    /^You can add up to (\d+) documents and certificates to your BlueDeck CV\.$/i,
  );
  if (documentLimitMatch) {
    return `BlueDeck CV'nize en fazla ${documentLimitMatch[1]} belge ve sertifika ekleyebilirsiniz.`;
  }

  const yearsMatch = phrase.match(/^(\d+\+?)\s*(yrs|years)$/i);
  if (yearsMatch) return `${yearsMatch[1]} yıl`;

  return phrase;
}

export function translatePhrase(phrase: string, language: Language): string {
  if (language === "en") return phrase;

  const direct = phraseTranslations[phrase]?.[language];
  if (direct) return direct;

  const normalized = normalizeTranslationPhrase(phrase);
  const normalizedDirect = phraseTranslations[normalized]?.[language];
  if (normalizedDirect) return normalizedDirect;

  const dynamic = translateDynamicPhrase(normalized, language);
  if (dynamic !== normalized) return dynamic;

  return (
    normalizedPhraseTranslations[normalized.toLocaleLowerCase("en-US")]?.[language] ||
    phrase
  );
}

export function isLanguage(value: unknown): value is Language {
  return languages.some((language) => language.code === value);
}

export type { TranslationKey };
