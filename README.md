# Bomboş

Boş bir tuval. Ne istediğini yazarsın, yapay zekâ kutusunu önerir, beğenirsen tuvale sabitlersin. Zamanla sana özel bir sayfaya dönüşür.

**Canlı:** https://efe565.github.io/bombos/ · **Demo videosu (1 dk):** [YouTube](https://youtu.be/vHAKXuocZoY) ya da [doğrudan dosya](https://efe565.github.io/bombos/demo.webm)

![Sekiz tür kutunun olduğu dolu tuval](docs/dolu-tuval.png)

## Nasıl denenir

1. Hesap aç. Hesap bu tarayıcıda durur, e-posta istemez.
2. Alttaki çubuğa yaz: *"15 Ocak saat 9'daki final sınavıma geri sayım koy"*.
3. Önizleme gelir: **"Saklayayım mı?"** Düğmeye bas ya da "evet" yaz.
4. Üstüne konuş: *"geri sayıma ilerleme çubuğu ekle"*, *"sarı yap"*, *"en sağa taşı"*, *"sil"*.
5. Kutuyu başlığından sürükle, sağ alt köşesinden boyutlandır.

**Yapay zekâyı açmak için** Ayarlar'dan kendi Gemini anahtarını gir ([ücretsiz alınır](https://aistudio.google.com/apikey)). Anahtar yokken istekleri basit kurallar karşılar. Bu mod yapay zekâ değildir ve arayüz bunu açıkça söyler; site anahtarsız da denenebilsin diye vardır.

## Zorunlu özellikler

| # | Özellik | Nasıl karşılandı | Testi |
|---|---|---|---|
| Z1 | Giriş | Kullanıcı adı ve parola ile yerel oturum; her kullanıcının tuvali ayrı | `canvas.spec.ts` |
| Z2 | Boş tuval | İlk girişte hiç kutu yok | `canvas.spec.ts`, `bos.png` |
| Z3 | Niyetten kutu | Yazıyla ya da sesle (tarayıcı destekliyorsa) | `golden.test.ts`, `canvas.spec.ts` |
| Z4 | Onay | Önizleme kaydedilmez; Evet kaydeder, Hayır yok eder | `canvas.spec.ts` |
| Z5 | Pin, taşı, boyutlandır | Fare, dokunma, klavye (ok tuşları, Shift + ok) ya da cümleyle | `canvas.spec.ts` |
| Z6 | Düzenle ve sil | Yeni istekle; silme geri alınabilir | `canvas.spec.ts` |
| Z7 | Kalıcılık | localStorage; yer, boyut ve içerik | `canvas.spec.ts`, `lib.test.ts` |
| Z8 | Canlı yayın | GitHub Pages, testler geçerse otomatik | `deploy.yml` |
| Z9 | Hata yönetimi | Kota, ağ, zaman aşımı, geçersiz anahtar, bozuk çıktı; yazılan metin kaybolmaz | `errors.spec.ts`, `engine.test.ts` |

## Mimari

```
istek ──► motor (Gemini ya da kurallar) ──► JSON karar ──► parseDecision ──► önizleme ──► Evet ──► tuval
                                                              │
                                                              └─ şemaya uymuyorsa: hata mesajı, tuval değişmez
```

**Üretme, karar ver.** Model HTML ya da kod yazmaz. Yedi işlemden birini (`create`, `update`, `move`, `resize`, `delete`, `ask`, `reject`) ve sekiz kutu türünden birini (`note`, `todo`, `countdown`, `link`, `clock`, `weather`, `chart`, `timer`) seçip parametrelerini doldurur. Çizimi hazır React bileşenleri yapar.

| Dosya | İşi |
|---|---|
| `src/lib/schema.ts` | Kutu kataloğu ve kesin şema (zod) |
| `src/engine/decision.ts` | Kararın JSON şeması, denetimi ve kutulara uygulanması |
| `src/engine/gemini.ts` | Sistem istemi, Gemini çağrısı, hata türleri |
| `src/engine/local.ts` | Anahtarsız mod: kurallar |
| `src/lib/grid.ts` | Boş yer bulma ve çakışma çözme |
| `src/components/Wall.tsx` | Tuval ve önizleme/onay akışı |

Birkaç karar:

- **Eksik bilgi uydurulmaz.** "Final sınavıma geri sayım koy" tarihsizdir; uygulama hangi gün olduğunu sorar.
- **Önizleme ile kayıt aynı işlevden geçer.** Ne gördüysen o saklanır.
- **Kutular kendiliğinden kaymaz.** Üstüne gelinen kutu aşağı iner, üstünden geçilip gidilirse yerine döner.
- **Telefon yerleşimi ayrıdır.** Telefonda taşımak bilgisayardaki düzeni bozmaz.

### Güvenlik

- API anahtarı repoda yoktur. Kullanıcı arayüzden girer; yalnızca kendi tarayıcısında durur ve yalnızca Google'a, adreste değil başlıkta gönderilir.
- Yayındaki sayfada sıkı bir içerik güvenlik politikası (CSP) vardır: yabancı script çalışmaz, istekler yalnızca Gemini'ye ve Open-Meteo'ya gidebilir.
- Bağlantılar yalnızca `http(s)` olabilir; `javascript:` adresleri şemada reddedilir.
- Parolalar PBKDF2 özetiyle saklanır. Yine de bu **yerel** bir oturumdur: aynı tarayıcıyı kullananların tuvallerini ayırır, bilgisayara erişimi olan birine karşı koruma sağlamaz.

## Test

```bash
npm install
npx playwright install chromium
npm test                  # şema, golden set, motor, ızgara, kalıcılık, giriş
npm run test:e2e          # gerçek tarayıcıda akışlar ve ekran görüntüsü karşılaştırması
BASE_URL=https://efe565.github.io/bombos/ npm run test:e2e   # aynı testler canlı siteye karşı
npm run test:golden:live  # golden set'i gerçek Gemini'ye sorar (.env içinde GEMINI_API_KEY gerekir)
```

### Sonuçlar (22 Aralık 2026)

| Test | Sonuç |
|---|---|
| Birim testleri | 115/115 |
| Golden set, kural motoru: şema ve tür | 10/10 |
| Golden set, kural motoru: tanımın tamamı | 10/10 |
| Tarayıcı testleri (3'ü ekran görüntüsü) | 24/24 |
| Aynı tarayıcı testleri, canlı siteye karşı | 24/24 |
| Golden set, gerçek Gemini | **Henüz çalıştırılmadı**, anahtar gerekiyor |

Kural motorunun 10/10 alması beklenir, çünkü kurallar bu tür cümleler için yazıldı. Yapay zekânın başarısını ölçen test `test:golden:live`'dır; sonucu `tests/golden-live.md` dosyasına yazar. Tarayıcı testlerinde, canlı siteye karşı koşarken de, Gemini ve hava durumu yanıtları taklittir.

Demo videosu `scripts/demo-video.ts` ile çekildi: uygulamayı gerçek tarayıcıda kullanır, hava durumu gerçek servisten gelir. Kayıt anahtarsız moddadır; altyazılar ve imleç yalnızca kayda eklenmiştir.

### Determinizm

Model (`gemini-3.8-flash`), sistem istemi, şema, `temperature: 0` ve `seed: 42` sabittir. Bir test, aynı girdinin birebir aynı isteği ürettiğini doğrular.

Google'ın belgelerine göre `temperature` Gemini 3.6 ve sonrasında **yok sayılıyor**. Yani bu ayar tek başına aynı yanıtı garanti etmez. Tutarlılığı asıl sağlayan, modelin seçim alanının dar olması ve çıktının kesin şemadan geçmesidir. Bu yüzden canlı golden testi her niyeti iki kez sorup yanıtların aynı olup olmadığını da ölçer.

`generateContent` ucunun seçilme nedeni: Google'ın yeni Interactions API'si, tarayıcıdan gelen isteği reddediyor (CORS ön isteğine 403 dönüyor).

## İş modeli önerisi: duvarını kirala

*Fikir aşamasında, uygulamada yok.*

The Million Dollar Homepage tek bir sayfanın piksellerini sattı; Shayla Wolfe kendi duvarını kiraladı. Burada herkesin bir duvarı var, yani kiraya veren site değil **kullanıcı** olabilir.

- **Nasıl işler:** Kullanıcı tuvalini herkese açar ve birkaç hücreyi kiralığa çıkarır. Reklam veren hücre ve hafta başına öder.
- **Reklam da bir kutudur.** Aynı şemadan geçer: yabancı kod, izleme ya da açılır pencere olamaz. Sahibine aynı soru sorulur: "Saklayayım mı?"
- **Gelir:** Kiradan %15 komisyon. Yanında, kendi anahtarıyla uğraşmak istemeyenler için yapay zekâ dahil aylık üyelik.
- **Kime uyar:** Takipçisi olan öğrenci kulüpleri, yayıncılar, yerel dükkânlar.
- **En büyük risk:** Ziyaretçisi olmayan duvarı kimse kiralamaz. Önce paylaşılabilir tuvaller gelmeli, kira sonra.

## Sınırlar

- Kutular tek tarayıcıda durur, cihazlar arasında eşitlenmez. Tarayıcı verisi silinirse tuval de silinir.
- Tek istekte tek kutu yapılır.
- Sesle yazma tarayıcının kendi konuşma tanımasını kullanır; desteklemeyen tarayıcıda mikrofon düğmesi görünmez. Otomatik testi yoktur.

## Geliştirme

React, TypeScript, Vite, react-grid-layout ve zod. `npm run dev` ile açılır. `main` dalına her gönderimde testler koşar, geçerse GitHub Pages'e yayınlanır. Derleme göreli yollar kullanır, bu yüzden Vercel gibi kök adreste yayınlayan yerlere de konabilir.

Hava durumu verisi: [Open-Meteo](https://open-meteo.com/).
