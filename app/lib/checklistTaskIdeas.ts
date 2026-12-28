import type { Language } from "./languages";
import { searchText } from "./searchText";

type TaskIdea = Readonly<Record<Language, string>>;

const idea = (en: string, tr: string): TaskIdea => ({ en, tr });

// Ready-made tasks for each kind of work, offered while the captain types.
const ideas: Record<string, readonly TaskIdea[]> = {
  deck: [
    idea("Wash down the exterior decks", "Dış güverteleri yıka"),
    idea(
      "Rinse and squeegee the teak",
      "Tik güverteyi durula ve çekçekle kurula",
    ),
    idea(
      "Chamois rails, glass and varnish",
      "Vardavela, cam ve vernikleri güderiyle kurula",
    ),
    idea("Polish the stainless steel", "Paslanmazları parlat"),
    idea(
      "Remove salt and black streaks from the hull",
      "Bordadaki tuzu ve siyah izleri temizle",
    ),
    idea(
      "Clean the windows and windscreens",
      "Pencereleri ve ön camları temizle",
    ),
    idea(
      "Check deck drains and scuppers",
      "Güverte giderlerini ve frengileri kontrol et",
    ),
    idea(
      "Set out cushions and sun pads",
      "Minderleri ve güneş yataklarını yerleştir",
    ),
    idea(
      "Stow the cushions and fit the covers",
      "Minderleri topla ve örtüleri tak",
    ),
    idea("Put up the bimini and sunshades", "Tenteyi ve gölgelikleri aç"),
    idea("Secure loose gear on deck", "Güvertedeki açık malzemeyi emniyete al"),
    idea(
      "Check mooring lines for chafe and tension",
      "Halatlarda aşınma ve gerginliği kontrol et",
    ),
    idea(
      "Prepare lines and fenders for arrival",
      "Yanaşma için halatları ve usturmaçaları hazırla",
    ),
    idea(
      "Stow lines and fenders after departure",
      "Ayrıldıktan sonra halatları ve usturmaçaları yerleştir",
    ),
    idea(
      "Check fender pressure and covers",
      "Usturmaçaların basıncını ve kılıflarını kontrol et",
    ),
    idea("Rig and check the passerelle", "Pasarellayı kur ve kontrol et"),
    idea("Test the anchor windlass", "Irgatı test et"),
    idea(
      "Secure the anchor after recovery",
      "Demiri aldıktan sonra emniyete al",
    ),
    idea("Rinse the anchor chain and locker", "Zinciri ve zincirliği durula"),
    idea("Switch on the anchor light", "Demir fenerini yak"),
    idea("Check the navigation lights", "Seyir fenerlerini kontrol et"),
    idea(
      "Check the tender's fuel and battery",
      "Tenderin yakıtını ve aküsünü kontrol et",
    ),
    idea(
      "Check the tender's kill cord, lifejackets and radio",
      "Tenderin emniyet kordonunu, can yeleklerini ve telsizini kontrol et",
    ),
    idea(
      "Rinse and secure the tender after use",
      "Kullanımdan sonra tenderi durula ve emniyete al",
    ),
    idea(
      "Flush the tender's engine with fresh water",
      "Tenderin motorunu tatlı suyla yıka",
    ),
    idea(
      "Inspect the crane, strops and lifting points",
      "Vinci, sapanları ve kaldırma noktalarını kontrol et",
    ),
    idea(
      "Rinse and charge jet skis and water toys",
      "Jet skileri ve su oyuncaklarını durula ve şarj et",
    ),
    idea(
      "Tidy the beach club and swim platform",
      "Beach club ve yüzme platformunu topla",
    ),
    idea("Empty the exterior bins", "Dış çöp kutularını boşalt"),
    idea("Fill the fresh water tanks", "Tatlı su tanklarını doldur"),
    idea("Connect shore power and water", "Sahil elektriğini ve suyu bağla"),
    idea("Raise the flag in the morning", "Sabah bayrağı çek"),
    idea("Lower the flag at sunset", "Gün batımında bayrağı indir"),
    idea("Do the evening deck round", "Akşam güverte turunu yap"),
    idea(
      "Check the stock of cleaning products",
      "Temizlik ürünü stoğunu kontrol et",
    ),
  ],
  interior: [
    idea("Make the beds", "Yatakları yap"),
    idea("Change the bed linen", "Çarşafları değiştir"),
    idea("Change towels and bathrobes", "Havlu ve bornozları değiştir"),
    idea("Clean and dry the bathrooms", "Banyoları temizle ve kurula"),
    idea("Restock the bathroom amenities", "Banyo malzemelerini tamamla"),
    idea("Vacuum cabins and corridors", "Kabinleri ve koridorları süpür"),
    idea(
      "Dust and polish all surfaces",
      "Bütün yüzeylerin tozunu al ve parlat",
    ),
    idea("Clean mirrors and glass", "Aynaları ve camları temizle"),
    idea(
      "Empty the bins in cabins and bathrooms",
      "Kabin ve banyo çöplerini boşalt",
    ),
    idea(
      "Refresh the cabins during breakfast",
      "Kahvaltı sırasında kabinleri toparla",
    ),
    idea("Turn down the beds for the night", "Yatakları gece için hazırla"),
    idea(
      "Set the table according to the plan",
      "Sofrayı masa planına göre kur",
    ),
    idea("Polish cutlery and glassware", "Çatal bıçak ve bardakları parlat"),
    idea("Prepare the breakfast table", "Kahvaltı sofrasını hazırla"),
    idea("Refill the coffee and water station", "Kahve ve su köşesini tamamla"),
    idea(
      "Refill the minibar and drinks fridges",
      "Minibarı ve içecek dolaplarını doldur",
    ),
    idea(
      "Check the stock of wine and drinks",
      "Şarap ve içecek stoğunu kontrol et",
    ),
    idea(
      "Collect and label guest laundry",
      "Misafir çamaşırlarını topla ve etiketle",
    ),
    idea("Wash and iron guest laundry", "Misafir çamaşırlarını yıka ve ütüle"),
    idea(
      "Return clean laundry to the cabins",
      "Temiz çamaşırları kabinlere dağıt",
    ),
    idea("Wash and iron crew uniforms", "Ekip üniformalarını yıka ve ütüle"),
    idea("Water and refresh the flowers", "Çiçekleri sula ve yenile"),
    idea(
      "Set lighting, music and temperature",
      "Işığı, müziği ve sıcaklığı ayarla",
    ),
    idea("Count linen and towels", "Çarşaf ve havluları say"),
    idea(
      "Clean the crew mess and crew cabins",
      "Ekip yemekhanesini ve kabinlerini temizle",
    ),
    idea(
      "Deep clean carpets and upholstery",
      "Halıları ve döşemeleri derinlemesine temizle",
    ),
    idea("Report damage and stains", "Hasarları ve lekeleri bildir"),
    idea(
      "Check the cabins for forgotten items",
      "Kabinlerde unutulan eşya var mı bak",
    ),
    idea(
      "Check the stock of cleaning products",
      "Temizlik ürünü stoğunu kontrol et",
    ),
  ],
  engineering: [
    idea(
      "Check main engine oil and coolant",
      "Ana makine yağını ve soğutma suyunu kontrol et",
    ),
    idea(
      "Check generator oil and coolant",
      "Jeneratör yağını ve soğutma suyunu kontrol et",
    ),
    idea(
      "Record engine and generator hours",
      "Makine ve jeneratör saatlerini kaydet",
    ),
    idea(
      "Record oil pressure and temperatures",
      "Yağ basıncını ve sıcaklıkları kaydet",
    ),
    idea(
      "Check the bilges for water and oil",
      "Sintinelerde su ya da yağ var mı bak",
    ),
    idea(
      "Look for fuel, oil and coolant leaks",
      "Yakıt, yağ ve soğutma suyu kaçağı var mı bak",
    ),
    idea("Clean the seawater strainers", "Deniz suyu filtrelerini temizle"),
    idea("Check the exhaust water flow", "Egzoz suyu akışını kontrol et"),
    idea(
      "Check engine room temperature and ventilation",
      "Makine dairesinin sıcaklığını ve havalandırmasını kontrol et",
    ),
    idea("Test the alarm panel", "Alarm panelini test et"),
    idea("Check the steering gear", "Dümen donanımını kontrol et"),
    idea(
      "Test the bow and stern thrusters",
      "Baş ve kıç manevra pervanelerini test et",
    ),
    idea("Check the stabilizers", "Stabilizatörleri kontrol et"),
    idea(
      "Check shaft seals and sea valves",
      "Şaft keçelerini ve deniz valflerini kontrol et",
    ),
    idea(
      "Check batteries and chargers",
      "Aküleri ve şarj cihazlarını kontrol et",
    ),
    idea(
      "Check the switchboard and shore power",
      "Elektrik panosunu ve sahil elektriğini kontrol et",
    ),
    idea("Check the air conditioning", "Klimayı kontrol et"),
    idea("Clean the air conditioning filters", "Klima filtrelerini temizle"),
    idea(
      "Run the watermaker and record the output",
      "Su yapıcıyı çalıştır ve üretimi kaydet",
    ),
    idea("Flush the watermaker", "Su yapıcıyı tatlı suyla yıka"),
    idea(
      "Record fuel and water tank levels",
      "Yakıt ve su tanklarının seviyesini kaydet",
    ),
    idea(
      "Empty the grey and black water tanks",
      "Gri su ve pis su tanklarını boşalt",
    ),
    idea("Check the fuel day tank", "Günlük yakıt tankını kontrol et"),
    idea("Prepare for taking on fuel", "Yakıt alımına hazırlan"),
    idea("Record the fuel taken on", "Alınan yakıtı kaydet"),
    idea(
      "Check the pumps and water pressure",
      "Pompaları ve su basıncını kontrol et",
    ),
    idea("Clean the engine room", "Makine dairesini temizle"),
    idea("Fill in the engine log", "Makine jurnalini doldur"),
  ],
  maintenance: [
    idea(
      "Change engine oil and filters",
      "Makine yağını ve filtrelerini değiştir",
    ),
    idea(
      "Change generator oil and filters",
      "Jeneratör yağını ve filtrelerini değiştir",
    ),
    idea("Replace the fuel filters", "Yakıt filtrelerini değiştir"),
    idea("Check and tighten the belts", "Kayışları kontrol et ve ger"),
    idea("Replace impellers and anodes", "İmpellerleri ve tutyaları değiştir"),
    idea(
      "Grease the windlass and deck gear",
      "Irgatı ve güverte donanımını gresle",
    ),
    idea(
      "Check hinges, latches and locks",
      "Menteşeleri, mandalları ve kilitleri kontrol et",
    ),
    idea("Touch up paint and varnish", "Boya ve vernik rötuşlarını yap"),
    idea("Repair the caulking in the teak", "Tik güvertenin armozlarını onar"),
    idea(
      "Test bilge alarms and float switches",
      "Sintine alarmlarını ve şamandıralarını test et",
    ),
    idea("Test the bilge pumps", "Sintine pompalarını test et"),
    idea(
      "Check hatches and portholes for leaks",
      "Kaportalarda ve lumbozlarda su kaçağı var mı bak",
    ),
    idea(
      "Check hydraulic hoses and fittings",
      "Hidrolik hortumları ve bağlantıları kontrol et",
    ),
    idea("Count spare parts and filters", "Yedek parçaları ve filtreleri say"),
    idea("Order the missing spare parts", "Eksik yedek parçaları sipariş et"),
    idea("Update the defect list", "Arıza listesini güncelle"),
    idea("Update the maintenance plan", "Bakım planını güncelle"),
    idea("Replace faulty lights", "Yanmayan lambaları değiştir"),
    idea("Clear and clean the drains", "Giderleri aç ve temizle"),
    idea("Service the outboard engine", "Dıştan takma motorun bakımını yap"),
    idea(
      "Check the antifouling and propellers",
      "Zehirli boyayı ve pervaneleri kontrol et",
    ),
    idea("Write the list for the shipyard", "Tersane iş listesini yaz"),
  ],
  safety: [
    idea("Check the fire extinguishers", "Yangın söndürücüleri kontrol et"),
    idea(
      "Check fire hoses and nozzles",
      "Yangın hortumlarını ve nozulları kontrol et",
    ),
    idea(
      "Test the fire and smoke alarms",
      "Yangın ve duman alarmlarını test et",
    ),
    idea(
      "Check fire doors and dampers",
      "Yangın kapılarını ve damperleri kontrol et",
    ),
    idea("Keep the escape routes clear", "Kaçış yollarını açık tut"),
    idea("Check the lifejackets", "Can yeleklerini kontrol et"),
    idea("Check the immersion suits", "Dalma elbiselerini kontrol et"),
    idea(
      "Check liferafts and their release dates",
      "Can sallarını ve hidrostatik kilit tarihlerini kontrol et",
    ),
    idea(
      "Check lifebuoys, lights and lines",
      "Can simitlerini, ışıklarını ve halatlarını kontrol et",
    ),
    idea("Check EPIRB and SART", "EPIRB ve SART cihazlarını kontrol et"),
    idea(
      "Check the expiry dates of the flares",
      "İşaret fişeklerinin son kullanma tarihini kontrol et",
    ),
    idea("Test the emergency lighting", "Acil durum aydınlatmasını test et"),
    idea("Test the general alarm", "Genel alarmı test et"),
    idea("Test the emergency fire pump", "Acil durum yangın pompasını test et"),
    idea(
      "Check first aid kits and defibrillator",
      "İlk yardım çantalarını ve defibrilatörü kontrol et",
    ),
    idea(
      "Check the expiry dates of the medicines",
      "İlaçların son kullanma tarihini kontrol et",
    ),
    idea("Check the oxygen kit", "Oksijen setini kontrol et"),
    idea("Hold a fire drill", "Yangın talimi yap"),
    idea("Hold an abandon ship drill", "Gemiyi terk talimi yap"),
    idea("Hold a man overboard drill", "Denize adam düştü talimi yap"),
    idea("Record the drill", "Talimi kaydet"),
    idea("Update the muster list", "Role cetvelini güncelle"),
    idea("Check the oil spill kit", "Yağ döküntü setini kontrol et"),
    idea("Sort the garbage and fill in the log", "Çöpleri ayır ve kaydını tut"),
    idea("Do the night security round", "Gece güvenlik turunu yap"),
    idea(
      "Check doors, hatches and cameras",
      "Kapıları, kaportaları ve kameraları kontrol et",
    ),
    idea("Record visitors and contractors", "Ziyaretçileri ve ustaları kaydet"),
    idea("Fill in the work permit", "Çalışma iznini doldur"),
    idea("Check the crew's certificates", "Ekibin sertifikalarını kontrol et"),
    idea(
      "Explain the safety rules to new crew",
      "Yeni gelen ekibe güvenlik kurallarını anlat",
    ),
  ],
  galley: [
    idea(
      "Record fridge and freezer temperatures",
      "Buzdolabı ve dondurucu sıcaklıklarını kaydet",
    ),
    idea(
      "Clean worktops, boards and knives",
      "Tezgâhları, kesme tahtalarını ve bıçakları temizle",
    ),
    idea("Check the expiry dates", "Son kullanma tarihlerini kontrol et"),
    idea("Label and date opened food", "Açılan gıdaları etiketle ve tarih yaz"),
    idea("Throw away expired food", "Tarihi geçen gıdaları at"),
    idea("Write the provisions list", "Kumanya listesini yaz"),
    idea(
      "Check the delivery against the order",
      "Gelen kumanyayı siparişle karşılaştır",
    ),
    idea("Stow the provisions", "Kumanyayı yerleştir"),
    idea("Wash fruit and vegetables", "Meyve ve sebzeleri yıka"),
    idea("Plan the guest menu", "Misafir menüsünü planla"),
    idea("Plan the crew meals", "Ekip yemeklerini planla"),
    idea("Check allergies and diets", "Alerjileri ve diyetleri kontrol et"),
    idea("Prepare breakfast", "Kahvaltıyı hazırla"),
    idea("Prepare lunch", "Öğle yemeğini hazırla"),
    idea("Prepare dinner", "Akşam yemeğini hazırla"),
    idea("Prepare snacks and fruit", "Atıştırmalıkları ve meyveleri hazırla"),
    idea("Clean the hob, oven and hood", "Ocağı, fırını ve davlumbazı temizle"),
    idea(
      "Clean the fridges and freezers",
      "Buzdolaplarını ve dondurucuları temizle",
    ),
    idea("Defrost the freezer", "Dondurucunun buzunu çöz"),
    idea("Clean the galley floor", "Mutfağın zeminini temizle"),
    idea("Empty the galley bins", "Mutfak çöplerini boşalt"),
    idea("Turn off the gas and equipment", "Gazı ve cihazları kapat"),
    idea("Check the gas bottles", "Gaz tüplerini kontrol et"),
    idea("Refill soap and sanitizer", "Sabun ve dezenfektanı tamamla"),
    idea("Secure the galley for sea", "Mutfağı seyir için emniyete al"),
  ],
  guest: [
    idea("Read the guest preferences", "Misafir tercihlerini oku"),
    idea(
      "Check the guests' allergies and diets",
      "Misafirlerin alerji ve diyetlerini kontrol et",
    ),
    idea(
      "Confirm the arrival time and transfer",
      "Varış saatini ve transferi teyit et",
    ),
    idea(
      "Prepare welcome drinks and towels",
      "Karşılama içeceklerini ve havluları hazırla",
    ),
    idea(
      "Place flowers and welcome notes",
      "Çiçekleri ve karşılama notlarını yerleştir",
    ),
    idea("Take the luggage to the cabins", "Bagajları kabinlere taşı"),
    idea("Give the safety briefing", "Misafirlere güvenlik kurallarını anlat"),
    idea("Show the guests around", "Misafirlere yatı gezdir"),
    idea(
      "Prepare the tender for the transfer",
      "Transfer için tenderi hazırla",
    ),
    idea(
      "Count the guests before and after the transfer",
      "Transferden önce ve sonra misafirleri say",
    ),
    idea(
      "Set out towels, water and sunscreen",
      "Havlu, su ve güneş kremini hazırla",
    ),
    idea("Prepare the beach club", "Beach club alanını hazırla"),
    idea("Put the water toys in the water", "Su oyuncaklarını suya indir"),
    idea("Explain the jet ski rules", "Jet ski kurallarını anlat"),
    idea("Watch the guests while they swim", "Yüzen misafirleri gözetle"),
    idea("Prepare snorkels and fins", "Şnorkelleri ve paletleri hazırla"),
    idea("Check the diving equipment", "Dalış ekipmanını kontrol et"),
    idea("Prepare a picnic on the beach", "Sahilde piknik hazırla"),
    idea("Book a restaurant or berth", "Restoran ya da bağlama yeri ayırt"),
    idea(
      "Confirm tomorrow's plan with the guests",
      "Yarının planını misafirlerle netleştir",
    ),
    idea(
      "Prepare shoes and bags for going ashore",
      "Karaya çıkış için ayakkabı ve çantaları hazırla",
    ),
    idea("Prepare the owner's cabin", "Yat sahibinin kabinini hazırla"),
    idea(
      "Update the guest expenses (APA)",
      "Misafir harcamalarını (APA) güncelle",
    ),
    idea("Collect the receipts", "Fişleri topla"),
    idea("Help with packing and luggage", "Valizlere ve bagajlara yardım et"),
    idea(
      "Check the cabins after departure",
      "Ayrılıştan sonra kabinleri kontrol et",
    ),
  ],
};

/** Tasks of this kind of work in which every typed word begins a word. */
export function checklistTaskIdeas(
  typed: string,
  area: string,
  language: Language,
  limit = 4,
) {
  const words = searchText(typed).split(" ").filter(Boolean);
  if (!words.length) return [];
  const found: Array<{ task: string; first: boolean }> = [];
  for (const { [language]: task } of ideas[area] || []) {
    const text = searchText(task);
    if (text === words.join(" ")) continue;
    if (words.every((word) => ` ${text}`.includes(` ${word}`))) {
      found.push({ task, first: text.startsWith(words[0]) });
    }
  }
  return [
    ...found.filter(({ first }) => first),
    ...found.filter(({ first }) => !first),
  ]
    .slice(0, limit)
    .map(({ task }) => task);
}
