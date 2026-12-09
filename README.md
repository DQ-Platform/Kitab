# KitabPro — test kitabı və sınaq vərəqi hazırlama proqramı

Windows üçün yerli proqramdır (sayt deyil). Suallar bu kompüterdə saxlanır, internet yalnız Firebase-dən sual gətirmək üçün lazımdır.

## Quraşdırma (bir dəfə)
1. **Node.js LTS** yükləyin və quraşdırın: https://nodejs.org
2. Bu qovluqda cmd (və ya PowerShell) açın və yazın:
   ```
   npm install
   ```
   (Electron yüklənir, ~100–150 MB, bir neçə dəqiqə çəkə bilər.)

## İşə salmaq
```
npm start
```
və ya `başlat.bat` faylına iki dəfə basın.

## .exe düzəltmək (quraşdırıcı + portativ)
```
npm run dist
```
Nəticə `dist` qovluğunda olur: `KitabPro Setup 1.0.0.exe` (quraşdırıcı) və `KitabPro 1.0.0.exe` (quraşdırmasız, portativ).
> Əgər «Cannot create symbolic link» xətası çıxsa: Windows → Parametrlər → «Developer Mode»-u aktiv edin
> və ya cmd-ni «Administrator kimi» açıb əmri təkrarlayın.

## İş qaydası
1. **Sual bankı** → sualları əlavə edin:
   - **📥 JSON idxal (Pro Add)** — Pro Add-dən «JSON ixrac et» ilə çıxardığınız fayl
   - **🔥 Firebase-dən** — DQ Platform-dakı sınağın nömrəsini yazın, suallar gəlir
   - **📋 Mətndən** — Word/WhatsApp mətni (`1. Sual… A) … B) … Cavab: B`)
   - **＋ Yeni sual** — əl ilə
2. Sualları seçin → **Kitaba əlavə et** (mövzularına görə bölmələrə düzülür).
3. **Kitablarım** → kitabı açın:
   - **Məzmun:** mövzuların sırası, sualların sırası, mövzular arası köçürmə
   - **Dizayn & qabıq:** ön/arxa üz qabığı (Canva/Photoshop-dan A4 şəkli), ön söz, 1/2 sütun, şrift, rəng, cavab açarı
   - **Önizləmə:** «Sürətli» və ya «Səhifələrlə (PDF)»
4. **📄 PDF yarat** və ya **📝 Word (.docx)**.

## Ehtiyat nüsxə
**Ayarlar & ehtiyat** bölməsində «Tam ehtiyat nüsxə» düyməsi bütün bank və kitabları bir JSON faylına yazır.
Məlumatlar `%APPDATA%\KitabPro\data` qovluğunda saxlanır.

## Məlum məhdudiyyətlər
- Mündəricatda səhifə nömrəsi yoxdur: mövzunun adı və sual aralığı (məs. № 16–30) göstərilir.
- Word faylında cədvəllər sadə mətnə çevrilir; riyazi düsturlar yalnız mətn kimi (yuxarı/aşağı indeksli) saxlanır.
- Çox böyük şəkilli kitablarda PDF yaradılması bir neçə dəqiqə çəkə bilər.
