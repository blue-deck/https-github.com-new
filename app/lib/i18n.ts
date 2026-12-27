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
  "topbar.profile": "Profile",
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
  "topbar.profilePhoto": "Profile photo",
  "topbar.addPhoto": "Add photo",
  "topbar.changePhoto": "Change photo",
  "topbar.removePhoto": "Remove photo",
  "topbar.updatingPhoto": "Updating photo...",
  "topbar.photoUpdated": "Your photo has been updated.",
  "dashboard.hiring": "My job posts",
  "nav.yachts": "Yachts",
  "nav.services": "Services",
  "nav.management": "Management",
  "nav.trust": "Trust",
  "nav.findJob": "Find Jobs",
  "nav.findCrew": "Find Crew",
  "nav.forYachts": "Yacht-OS",
  "nav.more": "More",
  "nav.blog": "Blog",
  "nav.about": "About",
  "nav.contact": "Contact",
  "auth.login": "Login",
  "auth.signUp": "Sign up",
  "footer.description":
    "BlueDeck connects yacht careers, professional crew hiring and private yacht operations in one focused platform.",
  "footer.company": "Company",
  "footer.platform": "Platform",
  "footer.contact": "Contact",
  "footer.vision": "Vision",
  "footer.clientLogin": "Client login",
  "footer.operations": "Yacht careers and operations",
  "footer.secureAccess": "Controlled account access",
  "footer.rights": "All rights reserved.",
  "footer.privacy": "Privacy Policy",
  "footer.terms": "Terms",
  "home.eyebrow": "Own the experience",
  "home.title1": "Manage Your Yacht.",
  "home.title2": "Live Your Freedom.",
  "home.createAccount": "Create Account",
  "home.exploreServices": "Explore Services",
  "home.platformEyebrow": "BlueDeck Platform",
  "home.platformTitle": "A yacht website that works like a private operations office.",
  "home.platformIntro":
    "BlueDeck is designed for the real structure of a yacht: owner, captain, officers, departments and crew. The public site stays calm and premium; secure areas open only after login.",
  "home.pillar1.title": "Yacht Management",
  "home.pillar1.text":
    "A private workspace for vessel data, documents, readiness, crew status and operational records.",
  "home.pillar2.title": "Crew Operations",
  "home.pillar3.title": "Owner Experience",
  "home.pillar3.text":
    "A calm owner experience focused on privacy, guest comfort, readiness, location and high-level confidence.",
  "home.pillar4.title": "Operational Readiness",
  "home.pillar4.text":
    "Departure, arrival, daily readiness and onboard workflow records structured for captain-grade oversight.",
  "home.deepEyebrow": "Private YACHT-OS",
  "home.deepTitle": "Built for traceable operations without losing the luxury feeling.",
  "home.section1": "Private account and role-based access",
  "home.section2": "Crew CV, document vault and expiry monitoring",
  "home.section4": "Checklist System with crew progress and proof records",
  "home.section5": "IMO crew list, yacht documents and operational history",
  "home.section6": "Owner, captain and crew areas connected under one brand",
  "home.feature1.title": "Checklist System",
  "home.feature1.text":
    "Assign duties, track completion, inspect before/after proof and keep records clear.",
  "home.feature2.title": "Document Control",
  "home.feature3.title": "Trust & Privacy",
  "home.feature3.text":
    "Account-based access, privacy-focused structure and professional legal pages.",
  "home.viewDetails": "View details",
  "home.startEyebrow": "Start BlueDeck",
  "home.startTitle": "Open a private account and build your yacht workspace.",
  "about.eyebrow": "About BlueDeck",
  "about.title": "One focused platform for yacht careers, crew and operations.",
  "about.intro":
    "BlueDeck removes the gaps between finding work, hiring professional crew and keeping essential yacht records and responsibilities connected.",
  "about.vision": "Vision",
  "about.visionTitle": "Make every professional handoff clear before anyone has to chase it.",
  "about.visionText":
    "Yacht teams depend on timing, people and reliable records. BlueDeck keeps those parts in context through a calm interface built for quick, confident decisions.",
  "about.mission": "Mission",
  "about.missionText":
    "Give crew, captains and employers one secure place to move from opportunity to hiring and daily work.",
  "services.eyebrow": "Services",
  "services.title": "Everything a private yacht team needs, without operational noise.",
  "services.intro":
    "BlueDeck separates each workflow into a professional website structure: public brand pages, secure account access and private role-based yacht workspaces.",
  "services.item1.title": "Private Yacht Workspace",
  "services.item1.text":
    "Centralize yacht profile, flag, operating details, readiness, documents and connected crew records.",
  "services.item2.title": "Crew Profile & CV",
  "services.item2.text":
    "Crew members can create professional profiles, upload documents, manage expiry dates and build a clean CV.",
  "services.item3.title": "Checklist System",
  "services.item3.text":
    "Captains and authorized crew assign structured yacht checklists through the onboard hierarchy.",
  "services.item5.title": "Yacht Operations",
  "services.item5.text":
    "Organize departure, arrival, daily readiness and yacht operational records in a dedicated workspace.",
  "services.item6.title": "Compliance Alerts",
  "services.item6.text":
    "Track document expiry windows and keep personal and yacht records visible before they become critical.",
  "services.secureAccount": "Secure account",
  "services.ctaTitle": "Build the workflow inside your own BlueDeck profile.",
  "management.eyebrow": "Management",
  "management.title": "A calmer way to manage crew, documents and vessel operations.",
  "management.intro":
    "BlueDeck is built around real yacht hierarchy and daily operations. It keeps the public brand experience elegant while giving secure users the tools they need behind login.",
  "management.model": "Operating Model",
  "management.modelTitle": "From crew profile to captain command, the flow stays connected.",
  "management.modelText":
    "The platform avoids scattered files and chat-based follow-up by keeping each action connected to an account, yacht, role and date.",
  "management.workflow1": "Owner, captain, management and crew accounts are separated by role.",
  "management.workflow2": "Crew members maintain their own profile, documents, photo gallery and CV.",
  "management.workflow4": "Checklist progress, timestamps and proof images stay attached to the yacht record.",
  "management.workflow5": "Document expiry alerts keep operational risk visible before it becomes urgent.",
  "management.workspace": "Captain Workspace",
  "management.loginWorkspace": "Login to workspace",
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
  "contact.eyebrow": "Contact",
  "contact.title": "Talk to BlueDeck about careers, hiring or operations.",
  "contact.intro":
    "For account, privacy, recruitment or yacht workspace questions, contact BlueDeck directly. Existing users can continue through secure login.",
  "contact.direct": "Direct contact",
  "contact.directTitle": "A premium system should be easy to reach.",
  "contact.emailBlueDeck": "Email BlueDeck",
  "contact.email": "Email",
  "contact.operationsTitle": "Operations",
  "contact.operationsText": "Yacht careers, crew hiring and private operations",
  "contact.accessTitle": "Account Access",
  "contact.accessText":
    "Existing users can manage profile, settings and yacht modules after login.",
  "contact.haveAccount": "Already have an account?",
  "contact.loginBlueDeck": "Login to BlueDeck",
  "login.heroEyebrow": "BlueDeck YACHT-OS",
  "login.heroTitle": "Secure yacht profiles, documents and crew operations.",
  "login.bullet1": "Professional crew ID and dashboard",
  "login.bullet2": "Professional CV and document vault",
  "login.bullet3": "Captain invitations and checklists",
  "login.employerBullet1": "Job publishing and candidate management",
  "login.employerBullet2": "Find Crew shortlists and yacht workspaces",
  "login.employerBullet3": "Secure role-based account controls",
  "login.secureAccess": "Secure account access",
  "login.tabLogin": "Login",
  "login.tabSignup": "Create account",
  "login.backToLogin": "Back to login",
  "login.welcomeBack": "Welcome back",
  "login.newPasswordTitle": "Set a new password",
  "login.createTitle": "Create your BlueDeck account",
  "login.loginIntro": "Login to continue to My Dashboard.",
  "login.recoveryIntro":
    "Enter a new password for your BlueDeck account. After saving, login again with your new password.",
  "login.signupIntro": "Use your real email. BlueDeck will send a secure confirmation email.",
  "login.fullName": "Name and surname",
  "login.mobile": "Mobile number",
  "login.accountType": "Account type",
  "login.selectAccountType": "Select account type",
  "login.position": "Yacht position",
  "login.selectPosition": "Select yacht position",
  "login.email": "Email",
  "login.password": "Password",
  "login.newPassword": "New password",
  "login.repeatPassword": "Repeat password",
  "login.minimumPassword": "Minimum 6 characters",
  "login.minimumSignupPassword": "Minimum 8 characters",
  "login.samePassword": "Enter the same password again",
  "login.passwordRequirements":
    "Use uppercase and lowercase letters, a number and at least 1 special character.",
  "login.security": "Security verification",
  "login.securityUnavailable":
    "Account creation requires the BlueDeck security verification keys.",
  "login.legalAgree": "I have read and agree to the BlueDeck",
  "login.legalAnd": "and",
  "login.privacyPolicy": "Privacy Policy",
  "login.termsOfUse": "Terms of Use",
  "login.wait": "Please wait...",
  "login.loginButton": "Login to My Dashboard",
  "login.savePassword": "Save new password",
  "login.createButton": "Create secure account",
  "login.forgot": "Forgot password?",
  "login.resend": "Resend confirmation email",
  "login.protection":
    "BlueDeck protects new accounts with email confirmation. If the email does not arrive, check spam or resend the confirmation email.",
  "login.notice.newPasswordTwice": "Please enter your new password twice.",
  "login.notice.minPassword": "Password must be at least 8 characters.",
  "login.notice.signupPassword":
    "Password must be at least 8 characters and include uppercase, lowercase, a number and at least 1 special character.",
  "login.notice.passwordMismatch": "Passwords do not match.",
  "login.notice.passwordUpdated": "Your password has been updated. Please login with your new password.",
  "login.notice.resetFailed":
    "BlueDeck could not complete the password reset. Please request a new reset email.",
  "login.notice.emailPassword": "Please enter your email and password.",
  "login.notice.required":
    "Name, email, password, account type and yacht position are required.",
  "login.notice.privacy": "Please accept the Privacy Policy to create your account.",
  "login.securityRetry": "Retry security check",
  "login.securityRetrying": "Checking again. Please wait a moment.",
  "login.securityAutomatic": "Verification may complete automatically. No click is needed when it shows success.",
  "login.notice.completeSecurity": "Please complete the security verification.",
  "login.notice.securityError":
    "Security verification could not be completed. Please try again. If it keeps failing, turn off your VPN or ad blocker, or use another browser.",
  "login.notice.loginService":
    "BlueDeck could not reach the login service. Please try again in a moment.",
  "login.notice.invalidCredentials": "Email or password is incorrect.",
  "login.notice.passwordUpgrade":
    "This password no longer meets BlueDeck security requirements. Use Forgot password to replace it securely.",
  "login.notice.emailNotConfirmed":
    "Confirm your email before logging in. You can resend the confirmation below.",
  "login.notice.emailInUse":
    "An account already exists for this email. Log in or reset your password.",
  "login.notice.rateLimited":
    "Too many account attempts. Please wait a moment and try again.",
  "login.notice.accountFailed": "Account could not be created. Please try again.",
  "login.notice.confirmEmail":
    "Account created. Please check your email and confirm your BlueDeck account, then login.",
  "login.notice.accountCreated": "Account created. Please login to continue to My Dashboard.",
  "login.notice.createFailed":
    "Create account request failed. Please check your internet connection and try again.",
  "login.notice.enterEmail": "Enter your email first.",
  "login.notice.confirmationSent": "Confirmation email sent again. Please check your inbox.",
  "login.notice.resendFailed":
    "BlueDeck could not resend the confirmation email. Please try again in a moment.",
  "login.notice.inactiveSession":
    "For your security, you were signed out after 2 hours without activity. Sign in again to continue.",
  "password.strength": "Password strength",
  "password.weak": "Weak",
  "password.medium": "Medium",
  "password.strong": "Strong",
  "forgot.eyebrow": "BlueDeck account recovery",
  "forgot.title": "Reset your password",
  "forgot.intro":
    "Enter your email address below and we will send you a secure link to reset your password.",
  "forgot.email": "Email address",
  "forgot.security": "Security verification",
  "forgot.invalidEmail": "Please enter a valid email address.",
  "forgot.completeSecurity": "Please complete the security check.",
  "forgot.securityError":
    "Security verification could not be completed. Please try again. If it keeps failing, turn off your VPN or ad blocker, or use another browser.",
  "forgot.needsKeys":
    "BlueDeck security verification needs Cloudflare Turnstile keys before password reset can be used.",
  "forgot.sendFailed": "BlueDeck could not send the reset email. Please try again.",
  "forgot.sendFailedMoment": "BlueDeck could not send the reset email. Please try again in a moment.",
  "forgot.rateLimited":
    "Too many password reset attempts. Please wait before trying again.",
  "forgot.sent": "If this email belongs to a BlueDeck account, a secure reset link has been sent.",
  "forgot.sending": "Sending reset link...",
  "forgot.send": "Send reset link",
  "reset.checking": "Checking your secure BlueDeck reset link...",
  "reset.incomplete":
    "This reset link is incomplete or expired. Please request a new BlueDeck password reset email.",
  "reset.ready": "Choose a new password for your BlueDeck account.",
  "reset.continueIntro":
    "Continue when you are ready. BlueDeck will verify and consume the single-use link only after your confirmation.",
  "reset.continueSecurely": "Continue securely",
  "reset.verifyFailed": "BlueDeck could not verify this reset link.",
  "reset.privateAccess": "Private account access",
  "reset.leftTitle": "Set a fresh password securely.",
  "reset.leftIntro":
    "This page only works from the secure reset link in your email. After saving, BlueDeck signs you out so your next login starts cleanly.",
  "reset.secureReset": "BlueDeck secure reset",
  "reset.updatedTitle": "Password updated",
  "reset.expiredTitle": "Reset link expired",
  "reset.createTitle": "Create new password",
  "reset.newPassword": "New password",
  "reset.repeatPassword": "Repeat new password",
  "reset.saving": "Saving new password...",
  "reset.save": "Save new password",
  "reset.requestNew": "Request a new reset link",
  "reset.updateFailed": "BlueDeck could not update your password. Please request a new reset link.",
  "dashboard.loading": "Loading dashboard...",
  "dashboard.myDashboard": "My Dashboard",
  "dashboard.welcome": "Welcome",
  "dashboard.role": "Role",
  "dashboard.profilePhoto": "Profile photo",
  "dashboard.updatingPhoto": "Updating photo...",
  "settings.showPassword": "Show password",
  "settings.hidePassword": "Hide password",
  "offline.title": "BlueDeck Offline",
  "offline.text": "Connection is unavailable. Your yacht system shell is still accessible.",
} as const;

type TranslationKey = keyof typeof en;

const tr: Record<TranslationKey, string> = {
  "language.select": "Dil",
  "topbar.dashboard": "Panel",
  "topbar.settings": "Ayarlar",
  "topbar.profile": "Profil",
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
  "topbar.profilePhoto": "Profil fotoğrafı",
  "topbar.addPhoto": "Fotoğraf ekle",
  "topbar.changePhoto": "Fotoğrafı değiştir",
  "topbar.removePhoto": "Fotoğrafı kaldır",
  "topbar.updatingPhoto": "Fotoğraf güncelleniyor...",
  "topbar.photoUpdated": "Fotoğrafınız güncellendi.",
  "dashboard.hiring": "İlanlarım",
  "nav.yachts": "Yatlar",
  "nav.services": "Hizmetler",
  "nav.management": "Yönetim",
  "nav.trust": "Güven",
  "nav.findJob": "İş Bul",
  "nav.findCrew": "Mürettebat Bul",
  "nav.forYachts": "Yacht-OS",
  "nav.more": "Daha Fazla",
  "nav.blog": "Blog",
  "nav.about": "Hakkımızda",
  "nav.contact": "İletişim",
  "auth.login": "Giriş",
  "auth.signUp": "Kayıt ol",
  "footer.description":
    "BlueDeck; yat kariyerlerini, profesyonel mürettebat işe alımını ve özel yat operasyonlarını tek, odaklı platformda birleştirir.",
  "footer.company": "Şirket",
  "footer.platform": "Platform",
  "footer.contact": "İletişim",
  "footer.vision": "Vizyon",
  "footer.clientLogin": "Kullanıcı girişi",
  "footer.operations": "Yat kariyeri ve operasyonları",
  "footer.secureAccess": "Kontrollü hesap erişimi",
  "footer.rights": "Tüm hakları saklıdır.",
  "footer.privacy": "Gizlilik Politikası",
  "footer.terms": "Şartlar",
  "home.eyebrow": "Deneyimin sahibi olun",
  "home.title1": "Yatınızı Yönetin.",
  "home.title2": "Özgürlüğünüzü Yaşayın.",
  "home.createAccount": "Hesap Oluştur",
  "home.exploreServices": "Hizmetleri İncele",
  "home.platformEyebrow": "BlueDeck Platform",
  "home.platformTitle": "Özel operasyon ofisi gibi çalışan bir yat web sitesi.",
  "home.platformIntro":
    "BlueDeck bir yatın gerçek yapısına göre tasarlandı: sahip, kaptan, zabitler, departmanlar ve mürettebat. Public site sakin ve premium kalır; güvenli alanlar yalnızca girişten sonra açılır.",
  "home.pillar1.title": "Yat Yönetimi",
  "home.pillar1.text": "Tekne verileri, belgeler, hazırlık, mürettebat durumu ve operasyon kayıtları için özel çalışma alanı.",
  "home.pillar2.title": "Mürettebat Operasyonları",
  "home.pillar3.title": "Sahip Deneyimi",
  "home.pillar3.text": "Gizlilik, misafir konforu, hazırlık, lokasyon ve üst düzey güvene odaklanan sakin sahip deneyimi.",
  "home.pillar4.title": "Köprüüstü Hazırlığı",
  "home.pillar4.text": "Navigasyon, vardiya, seyir, varış ve ayrılış akışları kaptan seviyesinde kontrol için yapılandırılır.",
  "home.deepEyebrow": "Private YACHT-OS",
  "home.deepTitle": "Lüks hissi kaybetmeden izlenebilir operasyonlar için tasarlandı.",
  "home.section1": "Özel hesap ve rol tabanlı erişim",
  "home.section2": "Mürettebat CV, belge kasası ve bitiş tarihi takibi",
  "home.section4": "Mürettebat ilerleme ve kanıt kayıtlarıyla Checklist System",
  "home.section5": "IMO crew list, yat belgeleri ve operasyon geçmişi",
  "home.section6": "Sahip, kaptan ve mürettebat alanları tek marka altında bağlı",
  "home.feature1.title": "Checklist System",
  "home.feature1.text": "Görev ata, tamamlanmayı takip et, before/after kanıtlarını incele ve kayıtları net tut.",
  "home.feature2.title": "Belge Kontrolü",
  "home.feature3.title": "Güven ve Gizlilik",
  "home.feature3.text": "Hesap tabanlı erişim, gizlilik odaklı yapı ve profesyonel yasal sayfalar.",
  "home.viewDetails": "Detayları gör",
  "home.startEyebrow": "BlueDeck’e Başla",
  "home.startTitle": "Özel hesap açın ve yat çalışma alanınızı oluşturun.",
  "about.eyebrow": "BlueDeck Hakkında",
  "about.title": "Yat kariyeri, mürettebat ve operasyon için tek odaklı platform.",
  "about.intro": "BlueDeck; iş bulma, profesyonel mürettebat işe alma ve temel yat kayıtlarıyla sorumlulukları bağlantılı tutma arasındaki boşlukları kaldırır.",
  "about.vision": "Vizyon",
  "about.visionTitle": "Kimse peşinden koşmadan her profesyonel devri netleştirmek.",
  "about.visionText": "Yat ekipleri zamanlamaya, insanlara ve güvenilir kayıtlara dayanır. BlueDeck bunları hızlı ve doğru kararlar için sakin bir arayüzde aynı bağlamda tutar.",
  "about.mission": "Misyon",
  "about.missionText": "Mürettebata, kaptanlara ve işverenlere fırsattan işe alıma ve günlük çalışmaya uzanan tek güvenli alan sunmak.",
  "services.eyebrow": "Hizmetler",
  "services.title": "Özel yat ekibinin ihtiyaç duyduğu her şey, operasyon kalabalığı olmadan.",
  "services.intro": "BlueDeck her iş akışını profesyonel web sitesi yapısına ayırır: public marka sayfaları, güvenli hesap erişimi ve role göre özel yat çalışma alanları.",
  "services.item1.title": "Özel Yat Çalışma Alanı",
  "services.item1.text": "Yat profili, bayrak, operasyon detayları, hazırlık, belgeler ve bağlı mürettebat kayıtlarını merkezileştirir.",
  "services.item2.title": "Mürettebat Profil & CV",
  "services.item2.text": "Mürettebat profesyonel profil oluşturabilir, belge yükleyebilir, bitiş tarihlerini yönetebilir ve temiz bir CV hazırlayabilir.",
  "services.item3.title": "Checklist System",
  "services.item3.text": "Kaptanlar ve yetkili mürettebat, onboard hiyerarşi üzerinden yapılandırılmış checklist atar.",
  "services.item5.title": "Köprüüstü & Operasyon",
  "services.item5.text": "Köprüüstü, ayrılış, varış, vardiya ve günlük operasyon hazırlığını özel bir alanda düzenleyin.",
  "services.item6.title": "Uyum Uyarıları",
  "services.item6.text": "Belge bitiş pencerelerini takip edin ve kişisel/yat kayıtlarını kritik olmadan görünür tutun.",
  "services.secureAccount": "Güvenli hesap",
  "services.ctaTitle": "İş akışını kendi BlueDeck profiliniz içinde oluşturun.",
  "management.eyebrow": "Yönetim",
  "management.title": "Mürettebat, belge ve tekne operasyonlarını yönetmenin daha sakin yolu.",
  "management.intro": "BlueDeck gerçek yat hiyerarşisi ve günlük operasyonlar üzerine kuruldu. Public marka deneyimi zarif kalırken, güvenli kullanıcılar giriş sonrası ihtiyaç duyduğu araçlara erişir.",
  "management.model": "Operasyon Modeli",
  "management.modelTitle": "Mürettebat profilinden kaptan komutasına kadar akış bağlı kalır.",
  "management.modelText": "Platform, her aksiyonu hesap, yat, rol ve tarih ile bağlayarak dağınık dosya ve mesaj takibini azaltır.",
  "management.workflow1": "Sahip, kaptan, yönetim ve mürettebat hesapları role göre ayrılır.",
  "management.workflow2": "Mürettebat kendi profilini, belgelerini, fotoğraf galerisini ve CV’sini yönetir.",
  "management.workflow4": "Checklist ilerlemesi, zaman damgaları ve kanıt fotoğrafları yat kaydına bağlı kalır.",
  "management.workflow5": "Belge bitiş uyarıları operasyon riskini acil olmadan görünür tutar.",
  "management.workspace": "Kaptan Çalışma Alanı",
  "management.loginWorkspace": "Çalışma alanına giriş",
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
  "contact.eyebrow": "İletişim",
  "contact.title": "Kariyer, işe alım veya operasyon için BlueDeck ile konuşun.",
  "contact.intro": "Hesap, gizlilik, işe alım veya yat çalışma alanı soruları için doğrudan BlueDeck ile iletişime geçin. Mevcut kullanıcılar güvenli girişten devam edebilir.",
  "contact.direct": "Direkt iletişim",
  "contact.directTitle": "Premium bir sisteme ulaşmak kolay olmalı.",
  "contact.emailBlueDeck": "BlueDeck’e e-posta gönder",
  "contact.email": "E-posta",
  "contact.operationsTitle": "Operasyonlar",
  "contact.operationsText": "Yat kariyeri, mürettebat işe alımı ve özel operasyonlar",
  "contact.accessTitle": "Hesap Erişimi",
  "contact.accessText": "Mevcut kullanıcılar girişten sonra profil, ayarlar ve yat modüllerini yönetebilir.",
  "contact.haveAccount": "Zaten hesabınız var mı?",
  "contact.loginBlueDeck": "BlueDeck’e giriş",
  "login.heroEyebrow": "BlueDeck YACHT-OS",
  "login.heroTitle": "Güvenli yat profilleri, belgeler ve mürettebat operasyonları.",
  "login.bullet1": "Profesyonel crew ID ve dashboard",
  "login.bullet2": "Profesyonel CV ve belge kasası",
  "login.bullet3": "Kaptan davetleri ve checklistler",
  "login.employerBullet1": "İş ilanı yayınlama ve aday yönetimi",
  "login.employerBullet2": "Find Crew kısa listeleri ve yat çalışma alanları",
  "login.employerBullet3": "Güvenli rol tabanlı hesap kontrolleri",
  "login.secureAccess": "Güvenli hesap erişimi",
  "login.tabLogin": "Giriş",
  "login.tabSignup": "Hesap oluştur",
  "login.backToLogin": "Girişe dön",
  "login.welcomeBack": "Tekrar hoş geldiniz",
  "login.newPasswordTitle": "Yeni şifre belirle",
  "login.createTitle": "BlueDeck hesabınızı oluşturun",
  "login.loginIntro": "My Dashboard’a devam etmek için giriş yapın.",
  "login.recoveryIntro": "BlueDeck hesabınız için yeni şifre girin. Kaydettikten sonra yeni şifrenizle tekrar giriş yapın.",
  "login.signupIntro": "Gerçek e-postanızı kullanın. BlueDeck güvenli onay e-postası gönderecek.",
  "login.fullName": "İsim ve soyisim",
  "login.mobile": "Telefon numarası",
  "login.accountType": "Hesap tipi",
  "login.selectAccountType": "Hesap tipi seçin",
  "login.position": "Yat pozisyonu",
  "login.selectPosition": "Yat pozisyonu seçin",
  "login.email": "E-posta",
  "login.password": "Şifre",
  "login.newPassword": "Yeni şifre",
  "login.repeatPassword": "Şifreyi tekrar girin",
  "login.minimumPassword": "Minimum 6 karakter",
  "login.minimumSignupPassword": "Minimum 8 karakter",
  "login.samePassword": "Aynı şifreyi tekrar girin",
  "login.passwordRequirements": "Büyük ve küçük harf, sayı ve en az 1 özel karakter kullanın.",
  "login.security": "Güvenlik doğrulaması",
  "login.securityUnavailable":
    "Hesap oluşturmak için BlueDeck güvenlik doğrulama anahtarları gerekir.",
  "login.legalAgree": "BlueDeck",
  "login.legalAnd": "ve",
  "login.privacyPolicy": "Gizlilik Politikası’nı",
  "login.termsOfUse": "Kullanım Şartları’nı okudum ve kabul ediyorum",
  "login.wait": "Lütfen bekleyin...",
  "login.loginButton": "My Dashboard’a giriş",
  "login.savePassword": "Yeni şifreyi kaydet",
  "login.createButton": "Güvenli hesap oluştur",
  "login.forgot": "Şifremi unuttum",
  "login.resend": "Onay e-postasını tekrar gönder",
  "login.protection": "BlueDeck yeni hesapları e-posta onayıyla korur. E-posta gelmezse spam klasörünü kontrol edin veya onayı tekrar gönderin.",
  "login.notice.newPasswordTwice": "Lütfen yeni şifrenizi iki kez girin.",
  "login.notice.minPassword": "Şifre en az 8 karakter olmalı.",
  "login.notice.signupPassword":
    "Şifre en az 8 karakter olmalı; büyük harf, küçük harf, sayı ve en az 1 özel karakter içermelidir.",
  "login.notice.passwordMismatch": "Şifreler eşleşmiyor.",
  "login.notice.passwordUpdated": "Şifreniz güncellendi. Lütfen yeni şifrenizle giriş yapın.",
  "login.notice.resetFailed": "BlueDeck şifre sıfırlamayı tamamlayamadı. Lütfen yeni sıfırlama e-postası isteyin.",
  "login.notice.emailPassword": "Lütfen e-posta ve şifrenizi girin.",
  "login.notice.required": "İsim, e-posta, şifre, hesap tipi ve yat pozisyonu zorunludur.",
  "login.notice.privacy": "Hesap oluşturmak için Gizlilik Politikası’nı kabul edin.",
  "login.securityRetry": "Güvenlik doğrulamasını yeniden dene",
  "login.securityRetrying": "Yeniden deneniyor. Lütfen biraz bekleyin.",
  "login.securityAutomatic": "Doğrulama otomatik tamamlanabilir. Başarılı görünüyorsa tıklamanız gerekmez.",
  "login.notice.completeSecurity": "Lütfen güvenlik doğrulamasını tamamlayın.",
  "login.notice.securityError":
    "Güvenlik doğrulaması tamamlanamadı. Lütfen yeniden deneyin. Sorun sürerse VPN’i veya reklam engelleyiciyi kapatın ya da başka bir tarayıcı kullanın.",
  "login.notice.loginService": "BlueDeck giriş servisine ulaşamadı. Lütfen biraz sonra tekrar deneyin.",
  "login.notice.invalidCredentials": "E-posta veya şifre hatalı.",
  "login.notice.passwordUpgrade":
    "Bu şifre artık BlueDeck güvenlik koşullarını karşılamıyor. Güvenli biçimde yenilemek için Şifremi unuttum bağlantısını kullanın.",
  "login.notice.emailNotConfirmed":
    "Giriş yapmadan önce e-postanızı onaylayın. Onay e-postasını aşağıdan tekrar gönderebilirsiniz.",
  "login.notice.emailInUse":
    "Bu e-posta için zaten bir hesap var. Giriş yapın veya şifrenizi sıfırlayın.",
  "login.notice.rateLimited":
    "Çok fazla hesap işlemi denendi. Lütfen biraz bekleyip tekrar deneyin.",
  "login.notice.accountFailed": "Hesap oluşturulamadı. Lütfen tekrar deneyin.",
  "login.notice.confirmEmail": "Hesap oluşturuldu. Lütfen e-postanızı onaylayın, ardından giriş yapın.",
  "login.notice.accountCreated": "Hesap oluşturuldu. My Dashboard’a devam etmek için giriş yapın.",
  "login.notice.createFailed": "Hesap oluşturma isteği başarısız oldu. İnternet bağlantınızı kontrol edip tekrar deneyin.",
  "login.notice.enterEmail": "Önce e-postanızı girin.",
  "login.notice.confirmationSent": "Onay e-postası tekrar gönderildi. Lütfen gelen kutunuzu kontrol edin.",
  "login.notice.resendFailed": "BlueDeck onay e-postasını tekrar gönderemedi. Lütfen biraz sonra tekrar deneyin.",
  "login.notice.inactiveSession":
    "Güvenliğiniz için 2 saat işlem yapılmadığından oturumunuz kapatıldı. Devam etmek için yeniden giriş yapın.",
  "password.strength": "Şifre gücü",
  "password.weak": "Zayıf",
  "password.medium": "Orta",
  "password.strong": "Güçlü",
  "forgot.eyebrow": "BlueDeck hesap kurtarma",
  "forgot.title": "Şifrenizi sıfırlayın",
  "forgot.intro": "E-posta adresinizi girin, şifrenizi sıfırlamak için güvenli bağlantı gönderelim.",
  "forgot.email": "E-posta adresi",
  "forgot.security": "Güvenlik doğrulaması",
  "forgot.invalidEmail": "Lütfen geçerli bir e-posta adresi girin.",
  "forgot.completeSecurity": "Lütfen güvenlik doğrulamasını tamamlayın.",
  "forgot.securityError":
    "Güvenlik doğrulaması tamamlanamadı. Lütfen yeniden deneyin. Sorun sürerse VPN’i veya reklam engelleyiciyi kapatın ya da başka bir tarayıcı kullanın.",
  "forgot.needsKeys": "Şifre sıfırlama için BlueDeck güvenlik doğrulamasında Cloudflare Turnstile anahtarları gerekir.",
  "forgot.sendFailed": "BlueDeck sıfırlama e-postasını gönderemedi. Lütfen tekrar deneyin.",
  "forgot.sendFailedMoment": "BlueDeck sıfırlama e-postasını gönderemedi. Lütfen biraz sonra tekrar deneyin.",
  "forgot.rateLimited":
    "Çok fazla şifre sıfırlama isteği gönderildi. Lütfen bekleyip tekrar deneyin.",
  "forgot.sent": "Bu e-posta BlueDeck hesabına aitse güvenli sıfırlama bağlantısı gönderildi.",
  "forgot.sending": "Sıfırlama bağlantısı gönderiliyor...",
  "forgot.send": "Sıfırlama bağlantısı gönder",
  "reset.checking": "Güvenli BlueDeck sıfırlama bağlantınız kontrol ediliyor...",
  "reset.incomplete": "Bu sıfırlama bağlantısı eksik veya süresi dolmuş. Lütfen yeni BlueDeck şifre sıfırlama e-postası isteyin.",
  "reset.ready": "BlueDeck hesabınız için yeni şifre seçin.",
  "reset.continueIntro":
    "Hazır olduğunuzda devam edin. BlueDeck tek kullanımlık bağlantıyı yalnızca onayınızdan sonra doğrular ve tüketir.",
  "reset.continueSecurely": "Güvenle devam et",
  "reset.verifyFailed": "BlueDeck bu sıfırlama bağlantısını doğrulayamadı.",
  "reset.privateAccess": "Özel hesap erişimi",
  "reset.leftTitle": "Yeni şifrenizi güvenle belirleyin.",
  "reset.leftIntro": "Bu sayfa yalnızca e-postanızdaki güvenli sıfırlama bağlantısıyla çalışır. Kaydettikten sonra BlueDeck oturumu kapatır ve yeni girişiniz temiz başlar.",
  "reset.secureReset": "BlueDeck güvenli sıfırlama",
  "reset.updatedTitle": "Şifre güncellendi",
  "reset.expiredTitle": "Sıfırlama bağlantısı süresi doldu",
  "reset.createTitle": "Yeni şifre oluştur",
  "reset.newPassword": "Yeni şifre",
  "reset.repeatPassword": "Yeni şifreyi tekrar girin",
  "reset.saving": "Yeni şifre kaydediliyor...",
  "reset.save": "Yeni şifreyi kaydet",
  "reset.requestNew": "Yeni sıfırlama bağlantısı iste",
  "reset.updateFailed": "BlueDeck şifrenizi güncelleyemedi. Lütfen yeni sıfırlama bağlantısı isteyin.",
  "dashboard.loading": "Dashboard yükleniyor...",
  "dashboard.myDashboard": "My Dashboard",
  "dashboard.welcome": "Hoş geldiniz",
  "dashboard.role": "Rol",
  "dashboard.profilePhoto": "Profil fotoğrafı",
  "dashboard.updatingPhoto": "Fotoğraf güncelleniyor...",
  "settings.showPassword": "Şifreyi göster",
  "settings.hidePassword": "Şifreyi gizle",
  "offline.title": "BlueDeck Çevrimdışı",
  "offline.text": "Bağlantı yok. Yat sistem kabuğunuz hâlâ erişilebilir.",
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

export function isLanguage(value: string | null | undefined): value is Language {
  return Boolean(value && languages.some((language) => language.code === value));
}

export type { TranslationKey };
