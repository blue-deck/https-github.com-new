/**
 * What the server answers when something is refused or fails, in Turkish.
 * Every answer has to be here; the tests compare this list with the program.
 */
export const turkishMessages: Readonly<Record<string, string>> = {
  // Everywhere
  "The request is not valid.": "İstek geçerli değil.",
  "The photo must be 4 MB or smaller.": "Fotoğraf en fazla 4 MB olabilir.",
  "Login session is required.": "Devam etmek için giriş yapın.",
  "The request must use JSON.": "Gönderilen bilgi okunamadı.",
  "This request is not allowed.": "Bu istek kabul edilmedi.",
  "Login session is invalid.": "Oturumunuz sona erdi. Yeniden giriş yapın.",
  "You blocked this person. Remove the block in Settings first.":
    "Bu kişiyi engellediniz. Önce Ayarlar’dan engeli kaldırın.",
  "Account setup could not be verified. Please try again.":
    "Hesap kurulumu doğrulanamadı. Yeniden deneyin.",
  "Account setup is incomplete.": "Hesap kurulumu tamamlanmamış.",
  "Login session could not be verified.":
    "Oturumunuz doğrulanamadı. Yeniden deneyin.",
  "This could not be completed. Please try again.":
    "İşlem tamamlanamadı. Lütfen yeniden deneyin.",
  "This page is for BlueDeck administrators.":
    "Bu sayfa BlueDeck yöneticileri içindir.",
  "Employer access is temporarily unavailable.":
    "İşveren alanına şu an ulaşılamıyor.",
  "The request is too large.": "Gönderilen bilgi çok büyük.",
  "BlueDeck could not be reached. Check your connection and try again.":
    "BlueDeck’e ulaşılamadı. Bağlantınızı kontrol edip yeniden deneyin.",
  "Another account is logged in on this device now. Please reload the page.":
    "Bu cihazda artık başka bir hesap açık. Lütfen sayfayı yenileyin.",
  "This service is temporarily unavailable.": "Bu hizmete şu an ulaşılamıyor.",
  "Too many requests. Please wait a moment and try again.":
    "Çok fazla istek gönderildi. Biraz bekleyip yeniden deneyin.",
  "This is no longer available.": "Buna artık ulaşılamıyor.",
  "This is your own account.": "Bu sizin kendi hesabınız.",
  "You cannot write to this person at the moment.":
    "Bu kişiye şu anda mesaj yazılamıyor.",
  "Some words are not allowed on BlueDeck. Please change your text.":
    "Bazı kelimeler BlueDeck’te kullanılamaz. Lütfen yazınızı değiştirin.",
  "Too many reports.": "Çok fazla bildirim gönderildi.",

  // Logging in and accounts
  "Your account role could not be verified.": "Hesap türünüz doğrulanamadı.",
  "Enter your password.": "Şifrenizi girin.",
  "Too many wrong passwords. Please try again in 15 minutes.":
    "Şifre çok kez yanlış girildi. 15 dakika sonra yeniden deneyin.",
  "This account has no password yet. Set one with “Forgot your password?”.":
    "Bu hesabın henüz şifresi yok. “Şifrenizi unuttunuz mu?” bağlantısıyla bir şifre belirleyin.",
  "This password is not correct.": "Bu şifre doğru değil.",
  "The account of an administrator cannot be deleted here.":
    "Yönetici hesabı buradan silinemez.",
  "Your account could not be deleted. Please try again or write to info@bluedeck.app.":
    "Hesabınız silinemedi. Yeniden deneyin veya info@bluedeck.app adresine yazın.",
  "This is already your address.": "Bu zaten sizin adresiniz.",
  "Links were sent a moment ago. Please wait a minute and try again.":
    "Bağlantılar az önce gönderildi. Bir dakika bekleyip yeniden deneyin.",
  "The links could not be sent. Please try again.":
    "Bağlantılar gönderilemedi. Yeniden deneyin.",
  "Enter a valid e-mail address.": "Geçerli bir e-posta adresi girin.",
  "Your data could not be collected. Please try again.":
    "Verileriniz toplanamadı. Yeniden deneyin.",
  "Your dashboard could not be loaded. Please try again.":
    "Panel yüklenemedi. Yeniden deneyin.",
  "Choose a photo.": "Bir fotoğraf seçin.",
  "Your photo could not be saved. Please try again.":
    "Fotoğrafınız kaydedilemedi. Yeniden deneyin.",
  "Your settings could not be loaded.": "Ayarlarınız yüklenemedi.",
  "Enter your name and surname.": "Adınızı ve soyadınızı girin.",
  "Your name could not be saved. Please try again.":
    "Adınız kaydedilemedi. Yeniden deneyin.",
  "Choose an account type and a position.": "Bir hesap türü ve pozisyon seçin.",
  "Your account type could not be changed. Please try again.":
    "Hesap türünüz değiştirilemedi. Yeniden deneyin.",
  "Finish your open work first. Then you can change the type.":
    "Önce açık işlerinizi tamamlayın. Sonra hesap türünü değiştirebilirsiniz.",
  "Password reset could not be requested.":
    "Şifre yenileme isteği gönderilemedi.",
  "Login failed.": "Giriş yapılamadı.",
  "Password recovery could not be verified.":
    "Şifre yenileme bağlantısı doğrulanamadı.",
  "Confirmation could not be resent.": "Onay e-postası yeniden gönderilemedi.",
  "Password could not be updated.": "Şifre güncellenemedi.",
  "Account could not be created.": "Hesap oluşturulamadı.",

  // Files and photos
  "The photo could not be changed. Please try again.":
    "Fotoğraf değiştirilemedi. Yeniden deneyin.",
  "The photo could not be deleted. Please try again.":
    "Fotoğraf silinemedi. Yeniden deneyin.",
  "This photo no longer exists.": "Bu fotoğraf artık yok.",
  "Your profile shows four photos already. Take one off first.":
    "Profilinizde zaten dört fotoğraf var. Önce birini kaldırın.",
  "Your photos could not be loaded.": "Fotoğraflarınız yüklenemedi.",
  "Your gallery is full. Delete a photo first.":
    "Galeriniz dolu. Önce bir fotoğraf silin.",
  "The photo could not be saved. Please try again.":
    "Fotoğraf kaydedilemedi. Yeniden deneyin.",
  "Choose the photo again.": "Fotoğrafı yeniden seçin.",
  "This file is not a valid image. Choose another photo.":
    "Bu dosya geçerli bir fotoğraf değil. Başka bir fotoğraf seçin.",
  "Use a JPG, PNG, WebP or AVIF photo.":
    "JPG, PNG, WebP veya AVIF biçiminde bir fotoğraf kullanın.",

  // The profile and the CV
  "Too many requests.":
    "Çok fazla istek gönderildi. Biraz bekleyip yeniden deneyin.",
  "Invalid request.": "İstek geçerli değil.",
  "Full Crew CV access is not available for this account.":
    "Bu hesap CV’leri açamıyor.",
  "Crew CV not found.": "CV bulunamadı.",
  "Crew CV is temporarily unavailable.": "CV’ye şu an ulaşılamıyor.",
  "Choose the file again.": "Dosyayı yeniden seçin.",
  "This could not be deleted. Please try again.":
    "Silinemedi. Yeniden deneyin.",
  "This document no longer exists.": "Bu belge artık yok.",
  "The photo could not be uploaded. Please try again.":
    "Fotoğraf yüklenemedi. Yeniden deneyin.",
  "This experience no longer exists.": "Bu deneyim artık yok.",
  "Your profile could not be loaded.": "Profiliniz yüklenemedi.",
  "Only crew and captain accounts have a photo gallery.":
    "Fotoğraf galerisi yalnızca mürettebat ve kaptan hesaplarında var.",
  "Only crew and captain accounts have a crew profile.":
    "Profil yalnızca mürettebat ve kaptan hesaplarında bulunur.",
  "Please check what you entered.": "Lütfen girdiğiniz bilgileri kontrol edin.",
  "This part of your profile is full. Delete something you no longer need first.":
    "Profilinizin bu bölümü dolu. Önce artık gerekmeyen bir kaydı silin.",
  "Your profile could not be saved. Please try again.":
    "Profiliniz kaydedilemedi. Yeniden deneyin.",

  // Find Crew and saved lists
  "These details are shown only to captain and yacht accounts.":
    "Bu bilgiler yalnızca kaptan ve yat hesaplarına gösterilir.",
  "Crew profile not found.": "Mürettebat profili bulunamadı.",
  "Crew details could not be loaded.": "Mürettebat bilgileri yüklenemedi.",
  "Invalid crew directory request.":
    "Arama okunamadı. Filtreleri temizleyip yeniden deneyin.",
  "Too many directory requests.":
    "Çok fazla arama yapıldı. Biraz bekleyip yeniden deneyin.",
  "Invalid crew directory cursor.":
    "Liste değişti. Sayfayı yenileyip yeniden deneyin.",
  "Crew profiles could not be loaded.": "Mürettebat profilleri yüklenemedi.",
  "Personal filters are for captain and yacht accounts.":
    "Kişisel filtreler kaptan ve yat hesapları içindir.",
  "Only captain and yacht accounts can save crew.":
    "Mürettebatı yalnızca kaptan ve yat hesapları kaydedebilir.",
  "Your saved list is full. Remove an entry first.":
    "Kaydedilenler listeniz dolu. Önce bir kaydı çıkarın.",
  "Your saved list could not be loaded. Please try again.":
    "Kaydedilenler yüklenemedi. Yeniden deneyin.",
  "Your saved list could not be updated. Please try again.":
    "Kaydedilenler güncellenemedi. Yeniden deneyin.",

  // Jobs and applications
  "The job post could not be loaded.": "İlan yüklenemedi.",
  "Application access could not be verified.":
    "Başvuru yetkiniz doğrulanamadı.",
  "The application could not be loaded. Please try again.":
    "Başvuru yüklenemedi. Yeniden deneyin.",
  "This application was changed somewhere else. Please look at it again.":
    "Bu başvuru başka bir yerde değiştirildi. Yeniden bakın.",
  "This application can no longer be reopened. Its details were deleted 30 days after the rejection.":
    "Bu başvuru artık yeniden açılamaz; bilgileri olumsuz yanıttan 30 gün sonra silindi.",
  "The decision could not be saved. Please try again.":
    "Karar kaydedilemedi. Yeniden deneyin.",
  "This application no longer exists. The candidate may have withdrawn it.":
    "Bu başvuru artık yok. Aday geri çekmiş olabilir.",
  "This account cannot manage applications at the moment.":
    "Bu hesap şu anda başvuruları yönetemiyor.",
  "Applications could not be loaded. Please try again.":
    "Başvurular yüklenemedi. Yeniden deneyin.",
  "The job post could not be loaded. Please try again.":
    "İlan yüklenemedi. Yeniden deneyin.",
  "The job post was saved, but it could not be shown. Please reload the page.":
    "İlan kaydedildi ama gösterilemedi. Sayfayı yenileyin.",
  "Your job posts could not be loaded. Please try again.":
    "İlanlarınız yüklenemedi. Yeniden deneyin.",
  "This search has too many filters. Remove some of them first.":
    "Bu aramada çok fazla filtre var. Önce birkaçını kaldırın.",
  "You can save 10 searches. Remove one in Settings first.":
    "En fazla 10 arama kaydedebilirsiniz. Önce Ayarlar’dan birini kaldırın.",
  "Job post not found.": "İlan bulunamadı.",
  "Your application could not be loaded.": "Başvurunuz yüklenemedi.",
  "Only active Crew and Captain accounts can apply to a currently open role.":
    "Açık ilanlara yalnızca mürettebat ve kaptan hesapları başvurabilir.",
  "You or somebody you apply with has already applied for this job.":
    "Bu ilana siz ya da birlikte başvurduğunuz biri zaten başvurdu.",
  "This job does not take an application from all of you together.":
    "Bu ilan hepinizden birlikte başvuru kabul etmiyor.",
  "This role is not accepting applications.": "Bu ilan artık başvuru almıyor.",
  "This job does not take joint applications at the moment.":
    "Bu ilan şu anda birlikte başvuru almıyor.",
  "An application limit has been reached. Please try again later.":
    "Başvuru sınırına ulaştınız. Lütfen daha sonra yeniden deneyin.",
  "The submitted application could not be loaded.":
    "Gönderilen başvuru yüklenemedi.",
  "The withdrawal request is invalid.": "Geri çekme isteği geçerli değil.",
  "Application not found.": "Başvuru bulunamadı.",
  "Your application changed in another session. Refresh and try again.":
    "Başvurunuz başka bir oturumda değişti. Yenileyip yeniden deneyin.",
  "This application can no longer be withdrawn.":
    "Bu başvuru artık geri çekilemez.",
  "The withdrawn application could not be loaded.":
    "Geri çekilen başvuru yüklenemedi.",
  "Too many job application requests.":
    "Çok fazla başvuru isteği gönderildi. Biraz bekleyip yeniden deneyin.",
  "This job post is no longer online.": "Bu ilan artık yayında değil.",
  "Too many job search requests.":
    "Çok fazla arama yapıldı. Biraz bekleyip yeniden deneyin.",
  "Job posts could not be loaded.": "İlanlar yüklenemedi.",
  "This account cannot publish or change job posts at the moment.":
    "Bu hesap şu anda ilan yayınlayamıyor veya değiştiremiyor.",
  "You can create up to 20 job posts a day. Please continue tomorrow.":
    "Günde en fazla 20 ilan oluşturabilirsiniz. Yarın devam edin.",
  "You have 250 job posts. Delete an old one first.":
    "250 ilanınız var. Önce eski bir ilanı silin.",
  "You can have up to 50 published job posts. Close one first.":
    "Aynı anda en fazla 50 ilanınız yayında olabilir. Önce birini yayından kaldırın.",
  "Complete every required field before publishing.":
    "Yayınlamadan önce zorunlu alanların hepsini doldurun.",
  "Only drafts and closed job posts without applications can be deleted.":
    "Yalnızca taslaklar ve hiç başvuru almamış kapalı ilanlar silinebilir.",
  "This is no longer possible. The job post has changed.":
    "Bu artık yapılamaz; ilan değişmiş.",
  "The job post could not be saved. Please try again.":
    "İlan kaydedilemedi. Yeniden deneyin.",
  "This job post was changed somewhere else. Open it again and repeat the change.":
    "Bu ilan başka bir yerde değiştirildi. Yeniden açıp değişikliği tekrarlayın.",
  "The request contains invalid JSON.": "Gönderilen bilgi okunamadı.",
  "The request contains unsupported fields.":
    "Gönderilen bilgide desteklenmeyen alanlar var.",
  "The application note is invalid.": "Başvuru notu geçerli değil.",
  "The application note is too long.": "Başvuru notu çok uzun.",
  "The application type is invalid.": "Başvuru türü geçerli değil.",
  "Hiring access could not be verified.": "İşveren yetkisi doğrulanamadı.",
  "Candidate profiles could not be loaded.": "Aday profilleri yüklenemedi.",
  "Candidate profile could not be loaded.": "Aday profili yüklenemedi.",
  "The job board is temporarily unavailable.": "İlanlara şu an ulaşılamıyor.",
  "Select a valid employment type.": "Geçerli bir çalışma türü seçin.",
  "Select a valid couple or team option.":
    "Geçerli bir çift veya ekip seçeneği seçin.",
  "Select a valid smoking preference.": "Geçerli bir sigara tercihi seçin.",
  "Select a valid visible tattoo preference.":
    "Geçerli bir görünür dövme tercihi seçin.",
  "Select a valid yacht type, length, measurement unit and minimum experience.":
    "Geçerli bir yat türü, boy, ölçü birimi ve en az deneyim seçin.",
  "Select a valid job post status.": "Geçerli bir ilan durumu seçin.",
  "Select a supported salary currency.": "Desteklenen bir para birimi seçin.",
  "Select a valid salary period.": "Geçerli bir maaş dönemi seçin.",
  "One or more job post fields exceed the allowed length.":
    "İlandaki bir veya daha fazla alan çok uzun.",
  "Add a location before saving the job post.":
    "İlanı kaydetmeden önce konum ekleyin.",
  "Enter a valid start date.": "Geçerli bir başlangıç tarihi girin.",
  "Use no more than 20 concise items in each list.":
    "Her listede en fazla 20 kısa madde kullanın.",
  "Select required languages from the available options.":
    "Dilleri listedeki seçeneklerden seçin.",
  "Select skills, characteristics, documents and visas from the available options.":
    "Beceri, özellik, belge ve vizeleri listedeki seçeneklerden seçin.",
  "Salary values must be whole numbers between 0 and 1,000,000.":
    "Maaş 0 ile 1.000.000 arasında tam sayı olmalı.",
  "The maximum salary cannot be lower than the minimum.":
    "En yüksek maaş en düşük maaştan az olamaz.",
  "Complete the position, employment type, location, start date, salary, yacht type, yacht length and description before publishing.":
    "Yayınlamadan önce pozisyon, çalışma türü, konum, başlangıç tarihi, maaş, yat türü, yat boyu ve açıklamayı tamamlayın.",
  "Refresh this job post before saving it again.":
    "Yeniden kaydetmeden önce ilanı yenileyin.",
  "Job posting is paused for this account.":
    "Bu hesabın ilan vermesi durduruldu.",
  "This account is not eligible to publish job posts.":
    "Bu hesap ilan yayınlayamaz.",
  "Your marketplace access could not be verified.":
    "İlan yetkiniz doğrulanamadı.",
  "Your job publishing access could not be checked.":
    "İlan yayınlama yetkiniz kontrol edilemedi.",
  "Current employer authority could not be verified.":
    "İşveren yetkiniz doğrulanamadı.",
  "Your applications could not be loaded.": "Başvurularınız yüklenemedi.",
  "The job search contains unsupported filters.":
    "Aramada desteklenmeyen filtreler var.",
  "Too many filters were selected.": "Çok fazla filtre seçildi.",
  "One or more text filters are invalid.":
    "Metin filtrelerinden biri geçerli değil.",
  "One or more numeric filters are invalid.":
    "Sayı filtrelerinden biri geçerli değil.",
  "One or more selection filters are invalid.":
    "Seçim filtrelerinden biri geçerli değil.",
  "The job search cursor is invalid.":
    "Arama sayfası geçerli değil. Yeniden arayın.",
  "A minimum filter cannot exceed its maximum.":
    "En az değeri en çok değerinden büyük olamaz.",
  "Select a salary currency and period before using salary ranges or sorting.":
    "Maaşa göre aramak veya sıralamak için önce para birimi ve dönem seçin.",
  "The job search has expired or is invalid. Please search again.":
    "Aramanın süresi doldu. Yeniden arayın.",
  "Job results changed. Refresh the search before loading more.":
    "İlan listesi değişti. Devam etmeden önce aramayı yenileyin.",
  "Your application could not be submitted.": "Başvurunuz gönderilemedi.",
  "Your application could not be withdrawn.": "Başvurunuz geri çekilemedi.",

  // Couples and teams
  "Only crew and captain accounts apply for jobs together.":
    "İlanlara yalnızca mürettebat ve kaptan hesapları birlikte başvurabilir.",
  "Your couple or team could not be loaded. Please try again.":
    "Çift veya ekip bilgileriniz yüklenemedi. Yeniden deneyin.",
  "Enter a valid Crew ID.": "Geçerli bir Crew ID girin.",
  "This is your own Crew ID.": "Bu sizin kendi Crew ID’niz.",
  "Nobody can be asked with this Crew ID. Check it and try again.":
    "Bu Crew ID ile kimseye istek gönderilemiyor. Kontrol edip yeniden deneyin.",
  "This account cannot link up with others at the moment.":
    "Bu hesap şu anda başkalarıyla bağlanamıyor.",
  "You are linked with this person already, or a request is waiting.":
    "Bu kişiyle zaten bağlısınız ya da yanıt bekleyen bir istek var.",
  "Too many requests are waiting for an answer. Please try again later.":
    "Yanıt bekleyen çok fazla istek var. Daha sonra yeniden deneyin.",
  "This has changed in the meantime.": "Durum bu arada değişti.",
  "A team can have up to eight people.":
    "Bir ekip en fazla sekiz kişi olabilir.",
  "This could not be saved. Please try again.":
    "Kaydedilemedi. Yeniden deneyin.",

  // Yachts
  "Yacht not found.": "Yat bulunamadı.",
  "Write a short reason first.": "Önce kısa bir neden yazın.",
  "This captain cannot invite crew.": "Bu kaptan zaten davet gönderemiyor.",
  "The document could not be saved. Please try again.":
    "Belge kaydedilemedi. Lütfen yeniden deneyin.",
  "The document could not be deleted. Please try again.":
    "Belge silinemedi. Lütfen yeniden deneyin.",
  "The documents could not be loaded. Please try again.":
    "Belgeler yüklenemedi. Lütfen yeniden deneyin.",
  "A yacht can have up to 250 documents.":
    "Bir yata en fazla 250 belge eklenebilir.",
  "The crew list could not be loaded.": "Mürettebat listesi yüklenemedi.",
  "Check the crew list for characters or dates that cannot be used.":
    "Mürettebat listesinde kullanılamayan karakter ya da tarih var. Lütfen kontrol edin.",
  "The crew list could not be saved.": "Mürettebat listesi kaydedilemedi.",
  "This crew list was changed in another window.":
    "Bu mürettebat listesi başka bir pencerede değiştirildi.",
  "The yacht could not be deleted. Please try again.":
    "Yat silinemedi. Lütfen yeniden deneyin.",
  "The yacht name does not match.": "Yazdığınız ad yatın adıyla aynı değil.",
  "BlueDeck has paused your invitations, so a yacht cannot be deleted right now. Please contact BlueDeck.":
    "BlueDeck davetlerinizi durdurdu, bu yüzden yat şu anda silinemez. Lütfen BlueDeck ile iletişime geçin.",
  "Yacht access could not be verified.": "Yata erişiminiz doğrulanamadı.",
  "Only the captain who added this yacht can manage it.":
    "Bu yatı yalnızca ekleyen kaptan yönetebilir.",
  "Enter a yacht name of 1 to 120 characters.":
    "Yat adını 1 ile 120 karakter arasında girin.",
  "Choose a yacht type.": "Yat türünü seçin.",
  "Enter a model of 1 to 120 characters.":
    "Modeli 1 ile 120 karakter arasında girin.",
  "Enter a crew size from 0 to 999.":
    "Mürettebat sayısını 0 ile 999 arasında girin.",
  "Choose a yacht flag.": "Yatın bayrağını seçin.",
  "Submit the yacht details as form data.":
    "Yat bilgileri okunamadı. Sayfayı yenileyip yeniden deneyin.",
  "The yacht form could not be read. Please try again.":
    "Yat formu okunamadı. Yeniden deneyin.",
  "Only captain, owner and management accounts can add a yacht.":
    "Yalnızca kaptan, yat sahibi ve yönetim hesapları yat ekleyebilir.",
  "Choose an image file for the yacht photo.":
    "Yat fotoğrafı için bir resim dosyası seçin.",
  "Choose a replacement photo or remove the existing photo.":
    "Yeni bir fotoğraf seçin veya mevcut fotoğrafı kaldırın.",
  "This yacht was updated elsewhere. Reload it and try again.":
    "Bu yat başka bir yerde güncellendi. Sayfayı yenileyip yeniden deneyin.",
  "Your yacht could not be saved. Please try again.":
    "Yatınız kaydedilemedi. Yeniden deneyin.",
  "You can add up to 25 yachts to your workspace.":
    "En fazla 25 yat ekleyebilirsiniz.",
  "Your yacht workspace could not be updated. Please try again.":
    "Yat alanınız güncellenemedi. Yeniden deneyin.",
  "Give the document a name.": "Belgeye bir ad verin.",
  "Choose a category.": "Bir kategori seçin.",
  "Choose a valid date.": "Geçerli bir tarih seçin.",

  // Crew on board and invitations
  "This yacht could not be loaded. Please try again.":
    "Yat yüklenemedi. Lütfen yeniden deneyin.",
  "You could not leave the yacht. Please try again.":
    "Yattan ayrılamadınız. Lütfen yeniden deneyin.",
  "Invitation could not be loaded.": "Davet yüklenemedi.",
  "This invitation changed while it was being accepted.":
    "Davet, siz kabul ederken değişti. Sayfayı yenileyip yeniden deneyin.",
  "Invitation could not be accepted.": "Davet kabul edilemedi.",
  "Invitation could not be declined.": "Davet reddedilemedi.",
  "This invitation belongs to another account.":
    "Bu davet başka bir hesaba ait.",
  "The captain can no longer add crew to this yacht.":
    "Kaptan artık bu yata kişi ekleyemiyor.",
  "This invitation is already connected to another crew record.":
    "Bu davet zaten başka bir ekip kaydına bağlı.",
  "Invitation not found.": "Davet bulunamadı.",
  "This invitation is no longer active.": "Bu davet artık geçerli değil.",
  "Invitation service is unavailable.": "Davet hizmetine şu an ulaşılamıyor.",
  "A verified account email is required.":
    "Önce e-posta adresinizi doğrulayın.",
  "Select a valid yacht position.": "Geçerli bir yat pozisyonu seçin.",
  "The yacht position could not be saved.": "Yattaki pozisyon kaydedilemedi.",
  "The crew member could not be removed.": "Kişi yattan çıkarılamadı.",
  "The crew could not be loaded. Please try again.":
    "Mürettebat yüklenemedi. Lütfen yeniden deneyin.",
  "The invitation could not be cancelled.": "Davet iptal edilemedi.",
  "The invitation could not be loaded.": "Davet yüklenemedi.",
  "This invitation has already been answered or cancelled.":
    "Bu davet daha önce yanıtlanmış ya da iptal edilmiş.",
  "Invalid invitation request.": "Davet isteği geçerli değil.",
  "Enter a Crew ID or an email address.":
    "Bir Crew ID ya da e-posta adresi yazın.",
  "Enter a valid email address.": "Geçerli bir e-posta adresi yazın.",
  "The invitation could not be sent. Please try again.":
    "Davet gönderilemedi. Lütfen yeniden deneyin.",
  "Inviting crew is paused. Please contact BlueDeck.":
    "Davetleriniz durduruldu. Lütfen BlueDeck ile iletişime geçin.",
  "This person declined an invitation to this yacht within the last 7 days. You can invite them again later.":
    "Bu kişi son 7 gün içinde bu yatın davetini reddetti. Daha sonra yeniden davet edebilirsiniz.",
  "No BlueDeck crew profile has this Crew ID.":
    "Bu Crew ID ile bir mürettebat profili yok.",
  "This person is already on board or has an invitation waiting.":
    "Bu kişi zaten yatta ya da bekleyen bir daveti var.",
  "50 invitations are waiting for an answer on this yacht. Cancel some of them first.":
    "Bu yatta yanıt bekleyen 50 davet var. Önce bazılarını iptal edin.",
  "This yacht has reached 200 stored invitations. Please contact BlueDeck.":
    "Bu yatta kayıtlı davet sayısı 200’e ulaştı. Lütfen BlueDeck ile iletişime geçin.",
  "You have sent many invitations today. Please try again tomorrow.":
    "Bugün çok sayıda davet gönderdiniz. Lütfen yarın yeniden deneyin.",
  "This person cannot be invited right now. Check the Crew ID or email address.":
    "Bu kişi şu an davet edilemiyor. Crew ID’yi ya da e-posta adresini kontrol edin.",

  // Checklists and My Deck
  "The checklist could not be loaded. Please try again.":
    "Kontrol listesi yüklenemedi. Lütfen yeniden deneyin.",
  "The checklists could not be loaded. Please try again.":
    "Kontrol listeleri yüklenemedi. Lütfen yeniden deneyin.",
  "My Deck could not be loaded. Please try again.":
    "Güvertem açılamadı. Lütfen yeniden deneyin.",
  "Choose a valid due date.": "Geçerli bir son tarih seçin.",
  "Choose the tasks to redo.": "Yeniden yapılacak görevleri seçin.",
  "Use a shorter note.": "Daha kısa bir not yazın.",
  "The checklist could not be changed. Please try again.":
    "Kontrol listesi değiştirilemedi. Lütfen yeniden deneyin.",
  "This person is no longer on board.": "Bu kişi artık yatta değil.",
  "This yacht already has 250 open checklists. Finish or delete some first.":
    "Bu yatta zaten 250 açık liste var. Önce bazılarını tamamlayın ya da silin.",
  "This checklist no longer exists.": "Bu kontrol listesi artık yok.",
  "The checklist could not be saved.": "Kontrol listesi kaydedilemedi.",
  "This yacht has reached 5,000 stored checklists. Please contact BlueDeck.":
    "Bu yatta kayıtlı liste sayısı 5.000’e ulaştı. Lütfen BlueDeck ile iletişime geçin.",
  "This person already has a repeating checklist with this name. Give it another name.":
    "Bu kişinin aynı adla tekrarlanan bir listesi zaten var. Başka bir ad verin.",
  "The checklist could not be saved. Reload the page and try again.":
    "Kontrol listesi kaydedilemedi. Sayfayı yenileyip yeniden deneyin.",
  "The checklist could not be saved. Please try again.":
    "Kontrol listesi kaydedilemedi. Lütfen yeniden deneyin.",
  "This checklist was already sent before you changed it. You find it in the list.":
    "Bu liste siz değiştirmeden önce zaten gönderilmişti. Listelerin arasında bulabilirsiniz.",
  "This checklist is already completed.":
    "Bu kontrol listesi zaten tamamlanmış.",
  "Some tasks are still open.": "Bazı görevler henüz işaretlenmedi.",
  "Photos can be changed for 24 hours after a checklist is completed.":
    "Fotoğraflar, liste tamamlandıktan sonra 24 saat içinde değiştirilebilir.",
  "The photo could not be saved. Please choose it again.":
    "Fotoğraf kaydedilemedi. Lütfen yeniden seçin.",
  "The due date of a repeating checklist sets itself.":
    "Tekrarlanan bir listenin son tarihi kendiliğinden belirlenir.",
  "This checklist has not been completed yet.":
    "Bu kontrol listesi henüz tamamlanmadı.",
  "Checklists completed more than 30 days ago cannot be sent back.":
    "30 günden önce tamamlanan listeler geri gönderilemez.",
  "Choose a department.": "Bir departman seçin.",
  "Use a shorter name.": "Daha kısa bir ad yazın.",
  "Choose a crew member.": "Bir kişi seçin.",
  "Choose how often it repeats.": "Ne sıklıkta tekrarlanacağını seçin.",
  "Add between 1 and 200 tasks with a short text each.":
    "1 ile 200 arasında, kısa metinli görev ekleyin.",

  // Messages, reports, blocks and notifications
  "You have blocked very many people. Remove a block in Settings first.":
    "Çok sayıda kişiyi engellediniz. Önce Ayarlar’dan bir engeli kaldırın.",
  "Write a message of up to 2,000 characters.":
    "En fazla 2.000 karakterlik bir mesaj yazın.",
  "You are sending messages very quickly. Please wait a moment and try again.":
    "Çok hızlı mesaj gönderiyorsunuz. Biraz bekleyip yeniden deneyin.",
  "You have started many conversations today. Please try again tomorrow.":
    "Bugün çok sayıda yeni yazışma başlattınız. Yarın yeniden deneyin.",
  "This browser cannot receive notifications from BlueDeck.":
    "Bu tarayıcı BlueDeck bildirimlerini alamıyor.",
  "Choose a reason.": "Bir neden seçin.",
  "You have sent many reports today. Please write to us on the support page.":
    "Bugün çok sayıda şikâyet gönderdiniz. Bize Destek sayfasından yazın.",
  "Your report has arrived, but this person could not be blocked. Please try to block them again.":
    "Şikâyetiniz bize ulaştı ama kişi engellenemedi. Engellemeyi yeniden deneyin.",
  "Write your message.": "Mesajınızı yazın.",
  "Choose a subject.": "Bir konu seçin.",
  "You have written several times already. Please try again later.":
    "Bize birkaç kez yazdınız. Lütfen daha sonra yeniden deneyin.",
  "Your message could not be sent. Please try again or write to info@bluedeck.app.":
    "Mesajınız gönderilemedi. Yeniden deneyin veya info@bluedeck.app adresine yazın.",

  // Administration
  "This article is not complete yet.": "Bu yazı henüz tamamlanmadı.",
  "Another article already has this address. Choose another one.":
    "Bu adres başka bir yazıda kullanılıyor. Başka bir adres yazın.",
  "This photo is too small for a cover. Choose one that is at least 800 pixels wide.":
    "Bu fotoğraf kapak için çok küçük. En az 800 piksel genişliğinde bir fotoğraf seçin.",
  "This article no longer exists.": "Bu yazı artık yok.",
  "This article was changed in another window. Reload the page and try again.":
    "Bu yazı başka bir pencerede değiştirildi. Sayfayı yenileyip yeniden deneyin.",
  "This article is too long. Make two articles out of it.":
    "Bu yazı çok uzun. İki ayrı yazıya bölün.",
  "Enter the whole key.": "Anahtarın tamamını yapıştırın.",
  "The mail service did not answer.": "E-posta hizmeti yanıt vermedi.",
  "An administrator account cannot be suspended.":
    "Yönetici hesabı askıya alınamaz.",
  "This report was already decided. Load the page again.":
    "Bu şikâyet için karar verilmiş. Sayfayı yenileyin.",
  "This report no longer exists.": "Bu şikâyet artık yok.",
};
