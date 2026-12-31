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
  "Enter a valid email address.": "Geçerli bir e-posta adresi girin.",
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
  "Your CV shows four photos already. Take one off first.":
    "CV’nizde zaten dört fotoğraf var. Önce birini kaldırın.",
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
  "Your CV could not be loaded.": "CV’niz yüklenemedi.",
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

  // Yachts
  "Yacht not found.": "Yat bulunamadı.",
  "Write a short reason first.": "Önce kısa bir neden yazın.",
  "Say in a few words what it is.": "Ne olduğunu birkaç kelimeyle yazın.",
  "This text is too long.": "Bu metin çok uzun.",
  "Only the captain or whoever wrote this can change it.":
    "Bunu yalnızca kaptan ya da yazan kişi değiştirebilir.",
  "Only the captain or whoever added this photo can delete it.":
    "Bu fotoğrafı yalnızca kaptan ya da ekleyen kişi silebilir.",
  "There is no room for more. Delete something first.":
    "Daha fazlasına yer yok. Önce bir şey silin.",
  "This entry no longer exists.": "Bu kayıt artık yok.",
  "The work could not be loaded. Please try again.":
    "İşler yüklenemedi. Lütfen yeniden deneyin.",
  "This could not be saved. Please try again.":
    "Kaydedilemedi. Lütfen yeniden deneyin.",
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
  "Enter a valid Crew ID.": "Geçerli bir Crew ID girin.",
  "This yacht could not be loaded. Please try again.":
    "Yat yüklenemedi. Lütfen yeniden deneyin.",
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

  // Checklists and tasks
  "The checklist could not be loaded. Please try again.":
    "Kontrol listesi yüklenemedi. Lütfen yeniden deneyin.",
  "The checklists could not be loaded. Please try again.":
    "Kontrol listeleri yüklenemedi. Lütfen yeniden deneyin.",
  "Your tasks could not be loaded. Please try again.":
    "Görevleriniz yüklenemedi. Lütfen yeniden deneyin.",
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
