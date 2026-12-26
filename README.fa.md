# مانیتورینگ رشد IOPS پروژه‌ها و ماشین‌های مجازی VMware (Zabbix + Grafana)

> **سازنده:** [AmirhesamNiami](https://github.com/AmirhesamNiami)  
> **لایسنس:** MIT  
> **زبان:** فارسی | [English (README.md)](./README.md)

یک پکیج **۱۰۰٪ خودکار و بدون ایجاد لاگین اضافه به vCenter** برای مانیتورینگ مصرف دیسک (IOPS) و تشخیص روند رشد در **Zabbix 7.0 / 8.0** و **Grafana 12 / 13+**.  
این مجموعه به‌صورت خودکار تمام ماشین‌های مجازی و پروژه‌ها/پوشه‌های vCenter را کشف می‌کند، مجموع IOPS خواندن و نوشتن (`Read + Write`) را در هر دو سطح **VM** و **پروژه** محاسبه می‌کند، رشد غیرعادی را با تریگرهای مبتنی بر `Trends` تشخیص می‌دهد و درصد رشد (`Growth %`) را در یک داشبورد ۳ تبه شفاف (Transparent) در Grafana نمایش می‌دهد.

---

## ویژگی‌های کلیدی

- **سینک ۱۰۰٪ خودکار با هر vCenter:**
  - هر VM جدیدی که توسط `VMware VM discovery` زبیکس کشف شود، به‌طور خودکار آیتم `vm.iops.total` و هر ۲ تریگر رشد را می‌گیرد.
  - هر پروژه یا زیرپوشه جدید در vCenter از طریق **LLD بومی زبیکس** به‌صورت خودکار کشف و به مانیتورینگ و منوی داشبورد Grafana اضافه می‌شود.
- **صفر لاگین اضافه به vCenter و Zabbix:**
  - برای VMها از آیتم‌های بومی `vmware.vm.vfs.dev.read/write[...,ops]` استفاده می‌کند.
  - برای تجمیع پروژه‌ها از یک **توکن Read-Only زبیکس (Bearer Token)** استفاده می‌شود (بدون `user.login`، بدون فایل روی سیستم‌عامل، کاملاً سازگار با کلاستر Zabbix HA و بدون نیاز به تغییر روی Zabbix Proxy).
- **تریگرهای استاندارد و ضد آلارم کاذب:**
  - مبتنی بر جدول سبک **Trends ساعتی** (`trendavg` و `trendcount`) ← **۶۰ برابر سبک‌تر** و **۰ بایت** فشار اضافه به `ValueCache`.
  - دارای **گارد Warmup** (`trendcount >= 168h` و `>= 144h`) و **Hysteresis در Recovery** برای جلوگیری از آلارم کاذب و Flapping.
  - مقایسه هفته به هفته برای حذف اثر روزهای تعطیل آخر هفته.
- **داشبورد ۳ تبه Grafana همراه با درصد رشد (`Growth %`):**
  - **تب ۱ (`Overview & Growth Leaders`):** مجموع IOPS کل دیتاسنتر، پرمصرف‌ترین پروژه و VM، لیست Top 15 پرشتاب‌ترین پروژه‌ها و VMها بر اساس درصد رشد (`%`)، لیست Top 15 پرمصرف‌ترین‌ها و نمودار روند Top 10 پروژه.
  - **تب ۲ (`Project Deep-Dive & Growth %`):** منوی خودکار انتخاب `Project`، مقایسه خطی دوره فعلی با دوره قبل (`-$compare_shift`)، پرشتاب‌ترین VMهای داخل پروژه و جدول مقایسه‌ای تمام پروژه‌ها.
  - **تب ۳ (`VMs Breakdown & Growth %`):** نمودار Top 15 VM کل دیتاسنتر و جدول Top 100 VM با ستون‌های `Current Avg`، `Previous Avg` و `Growth %`.

---

## تصاویر نمونه داشبورد و معماری

### نمای کلی معماری
![معماری مانیتورینگ رشد IOPS](./docs/images/architecture.jpg)

### تب ۱ — نمای کلی و پرشتاب‌ترین‌ها (Overview & Growth Leaders)
![تب ۱ نمای کلی](./docs/images/tab1-overview.jpg)

### تب ۲ — تحلیل جزئیات هر پروژه و درصد رشد (Project Deep-Dive & Growth %)
![تب ۲ تحلیل پروژه](./docs/images/tab2-project-deepdive.jpg)

### تب ۳ — تفکیک ماشین‌های مجازی و جدول رتبه‌بندی (VMs Breakdown & Growth %)
![تب ۳ تفکیک ماشین‌ها](./docs/images/tab3-vms-breakdown.jpg)

---

## پیش‌نیازها

- **Zabbix Server 7.0 LTS یا 8.0+** (دارای تمپلیت استاندارد VMware با آیتم‌های `vmware.vm.vfs.dev.read/write[...,ops]`)
- **Grafana 12+ / 13+** (پشتیبانی از `TabsLayout` و `__expr__`)
- پلاگین گرافانا: **`alexanderzobnin-zabbix-datasource`**

---

## راهنمای نصب گام‌به‌گام

### گام ۱ — Import کردن تمپلیت‌ها در Zabbix
1. در رابط وب Zabbix به مسیر **Data collection → Templates → Import** بروید.
2. فایل **`zabbix/vmware-guest-iops-addon.yaml`** را Import کنید و تمپلیت `VMware Guest IOPS Growth Addon` را به تمپلیت VMware Guest (یا Host Prototype مربوط به `VMware VM discovery`) لینک کنید.
3. فایل **`zabbix/projects-iops-monitor-template.yaml`** را Import کنید.

### گام ۲ — ساخت توکن Read-Only در Zabbix
1. یک یوزر با نقش **Read-Only** (دارای دسترسی خواندن به گروه‌های VMها) ایجاد یا انتخاب کنید.
2. از مسیر **Users → API tokens → Create API token** یک توکن جدید بسازید و آن را کپی کنید.

### گام ۳ — ساخت هاست مجازی `Projects IOPS Monitor`
1. از مسیر **Data collection → Hosts → Create host** یک هاست مجازی بسازید:
   - **Host name:** `Projects-IOPS-Monitor`
   - **Visible name:** `Projects IOPS Monitor`
   - **Host groups:** `Applications`
   - **Templates:** `Projects IOPS Monitor by Zabbix API`
   - **Monitored by:** `Server`
2. در تب **Macros** این هاست، مقادیر زیر را تنظیم کنید:

| ماکرو | مقدار نمونه | توضیح |
| :--- | :--- | :--- |
| `{$ZABBIX.API.URL}` | `https://127.0.0.1/api_jsonrpc.php` | آدرس API محلی زبیکس |
| `{$ZABBIX.API.TOKEN}` | `<توکن-Read-Only>` *(نوع Secret text)* | توکن Bearer بدون نیاز به لاگین |
| `{$PROJECT.GROUP.PREFIX}` | `Datacenter/Project ` | پیشوند Host Group پروژه‌ها در vCenter شما |
| `{$PROJ.IOPS.GROWTH.RATIO}` | `1.5` | ضریب رشد کوتاه‌مدت ۳ روزه نسبت به ۱۴ روز قبل (`+50%`) |
| `{$PROJ.IOPS.SUSTAINED.RATIO}` | `1.3` | ضریب رشد پایدار هفته به هفته (`+30%`) |
| `{$PROJ.IOPS.MIN.AVG}` | `300` | کف میانگین IOPS برای حذف نویز پروژه‌های کم‌مصرف |

ظرف ۱ تا ۲ دقیقه تمام پروژه‌های vCenter شما به‌صورت خودکار توسط LLD کشف شده و آیتم و تریگرهایشان ساخته می‌شود.

### گام ۴ — Import کردن داشبورد در Grafana
1. در Grafana از مسیر **Dashboards → New → Import** فایل **`grafana/projects-vms-iops-growth-dashboard.json`** را بارگذاری کنید.
2. در بالای داشبورد:
   - دیتاسورس Zabbix خود را انتخاب کنید.
   - در کادر **VM Group Prefix** پیشوند گروه VMهای vCenter خودتان را وارد کنید (مثلاً `Datacenter/Project`).
   - پروژه و بازه مقایسه **`Compare Growth vs`** (`30m`, `1h`, `6h`, `1d`, `7d`) را انتخاب کنید.

---

## نکات مهم بهینه‌سازی و رفع خطا

- **محیط‌های بزرگ (بالای ۳۰۰ VM) و خطای HTTP 500 در بازه‌های ۲۴ ساعته:** در Zabbix 8.0 به دلیل غیرفعال بودن `useTrends` در برخی نسخه‌های پلاگین گرافانا، کوئری `history.get` روی صدها VM ممکن است از سقف پیش‌فرض `128M` در PHP-FPM عبور کند. پیشنهاد می‌شود `php_value[memory_limit]` را در `/etc/zabbix/php-fpm.conf` روی **`512M`** (یا `1G`) تنظیم و `php-fpm` را reload کنید.
- **دوره Warmup تریگرها:** به دلیل وجود گارد `trendcount`، تریگر اول پس از **۱۰ روز** و تریگر دوم پس از **۱۳ روز** جمع‌آوری سابقه وارد مدار می‌شوند و پیش از آن هیچ آلارم کاذبی تولید نمی‌کنند.

---

## لایسنس
منتشرشده تحت لایسنس **MIT** — سازنده: **AmirhesamNiami**.
