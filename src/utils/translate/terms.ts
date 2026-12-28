/**
 * IT words the offline model takes in their everyday sense ("port" became a harbour, "shell" a
 * missile). Order of every row: ar zh ru tr ja ko fr de es pt hi ms th pl.
 */
const ORDER = 'ar zh ru tr ja ko fr de es pt hi ms th pl'.split(' ');
const ROWS = `
shell|واجهة الأوامر (Shell)|Shell（命令解释器）|командная оболочка|kabuk (shell)|シェル|셸|interpréteur de commandes (shell)|Shell (Kommandozeile)|shell (intérprete de comandos)|shell (interpretador de comandos)|शेल (कमांड दुभाषिया)|shell (pentafsir perintah)|เชลล์ (ตัวแปลคำสั่ง)|powłoka (shell)
kernel|نواة النظام|内核|ядро системы|çekirdek|カーネル|커널|noyau|Kernel (Systemkern)|núcleo (kernel)|núcleo (kernel)|कर्नेल|kernel (teras sistem)|เคอร์เนล|jądro systemu
table|جدول|表|таблица|tablo|テーブル（表）|테이블(표)|table|Tabelle|tabla|tabela|तालिका|jadual|ตาราง|tabela
branch|فرع|分支|ветка|dal (branch)|ブランチ|브랜치|branche|Branch (Zweig)|rama|branch (ramificação)|ब्रांच (शाखा)|cabang (branch)|แบรนช์ (สาขาของโค้ด)|gałąź
port|منفذ|端口|порт|bağlantı noktası (port)|ポート|포트|port|Port|puerto|porta|पोर्ट|port|พอร์ต|port
process|عملية|进程|процесс|süreç (işlem)|プロセス|프로세스|processus|Prozess|proceso|processo|प्रोसेस (प्रक्रिया)|proses|โพรเซส (กระบวนการ)|proces
thread|خيط تنفيذ|线程|поток выполнения|iş parçacığı|スレッド|스레드|fil d'exécution (thread)|Thread|hilo de ejecución|thread (linha de execução)|थ्रेड|bebenang (thread)|เธรด|wątek
host|جهاز مضيف|主机|хост (узел)|ana makine (host)|ホスト|호스트|hôte|Host|equipo anfitrión (host)|host (máquina)|होस्ट|hos|โฮสต์|host
container|حاوية|容器|контейнер|konteyner|コンテナ|컨테이너|conteneur|Container|contenedor|contêiner|कंटेनर|kontena|คอนเทนเนอร์|kontener
image|صورة|镜像 / 图像|образ / изображение|imaj / görüntü|イメージ／画像|이미지|image|Image / Bild|imagen|imagem|इमेज (छवि)|imej|อิมเมจ (ภาพ)|obraz
string|سلسلة نصية|字符串|строка (текст)|metin dizisi (string)|文字列|문자열|chaîne de caractères|Zeichenkette (String)|cadena de texto|string (cadeia de caracteres)|स्ट्रिंग (अक्षर शृंखला)|rentetan|สตริง (ข้อความ)|ciąg znaków
array|مصفوفة|数组|массив|dizi|配列|배열|tableau|Array (Feld)|arreglo (array)|array (vetor)|ऐरे (सरणी)|tatasusunan|อาร์เรย์|tablica
loop|حلقة تكرار|循环|цикл|döngü|ループ（繰り返し）|반복문|boucle|Schleife|bucle|laço (loop)|लूप|gelung|ลูป (การวนซ้ำ)|pętla
class|صنف (فئة)|类|класс|sınıf|クラス|클래스|classe|Klasse|clase|classe|क्लास|kelas|คลาส|klasa
method|دالة (طريقة)|方法|метод|metot|メソッド|메서드|méthode|Methode|método|método|मेथड|kaedah|เมธอด|metoda
function|دالة|函数|функция|fonksiyon|関数|함수|fonction|Funktion|función|função|फ़ंक्शन|fungsi|ฟังก์ชัน|funkcja
library|مكتبة برمجية|库|библиотека|kütüphane|ライブラリ|라이브러리|bibliothèque|Bibliothek|biblioteca|biblioteca|लाइब्रेरी|pustaka|ไลบรารี|biblioteka
package|حزمة|软件包|пакет|paket|パッケージ|패키지|paquet|Paket|paquete|pacote|पैकेज|pakej|แพ็กเกจ|pakiet
query|استعلام|查询|запрос|sorgu|クエリ（問い合わせ）|쿼리(질의)|requête|Abfrage|consulta|consulta|क्वेरी|pertanyaan (query)|คิวรี (คำค้น)|zapytanie
key|مفتاح|键 / 密钥|ключ|anahtar|キー|키|clé|Schlüssel|clave|chave|कुंजी (की)|kunci|คีย์ (กุญแจ)|klucz
index|فهرس|索引|индекс|dizin (indeks)|インデックス|인덱스|index|Index|índice|índice|इंडेक्स|indeks|ดัชนี|indeks
view|عرض (View)|视图|представление|görünüm|ビュー|뷰|vue|Ansicht (View)|vista|visão (view)|व्यू|paparan|วิว (มุมมอง)|widok
schema|مخطط قاعدة البيانات|模式（架构）|схема|şema|スキーマ|스키마|schéma|Schema|esquema|esquema|स्कीमा|skema|สคีมา|schemat
row|صف|行|строка|satır|行|행|ligne|Zeile|fila|linha|पंक्ति|baris|แถว|wiersz
column|عمود|列|столбец|sütun|列|열|colonne|Spalte|columna|coluna|कॉलम|lajur|คอลัมน์|kolumna
join|ربط الجداول|连接（表）|соединение|birleştirme|結合|조인|jointure|Verknüpfung (Join)|unión (join)|junção (join)|जॉइन|cantuman (join)|การเชื่อมตาราง|złączenie
commit|حفظ التغييرات (Commit)|提交|коммит (фиксация)|commit (işleme)|コミット|커밋|validation (commit)|Commit|confirmación (commit)|commit|कमिट|komit|คอมมิต|zatwierdzenie (commit)
merge|دمج|合并|слияние|birleştirme|マージ|병합|fusion|Zusammenführung|fusión|mesclagem (merge)|मर्ज (विलय)|gabungan|การรวม (merge)|scalanie
fork|نسخة متفرعة (Fork)|派生（Fork）|форк|çatallama (fork)|フォーク|포크|fork (dérivation)|Fork (Abspaltung)|bifurcación (fork)|fork|फ़ोर्क|fork (salinan cabang)|ฟอร์ก|fork (rozwidlenie)
push|رفع (Push)|推送|отправка (push)|gönderme (push)|プッシュ|푸시|envoi (push)|Push (Übertragen)|envío (push)|envio (push)|पुश|tolak (push)|พุช (ส่งขึ้น)|wypchnięcie (push)
pull|سحب (Pull)|拉取|получение (pull)|çekme (pull)|プル|풀|récupération (pull)|Pull (Abrufen)|obtención (pull)|obtenção (pull)|पुल|tarik (pull)|พูล (ดึงลงมา)|pobranie (pull)
pipeline|خط معالجة (Pipeline)|流水线|конвейер|işlem hattı|パイプライン|파이프라인|pipeline (chaîne)|Pipeline|canalización (pipeline)|pipeline|पाइपलाइन|saluran paip (pipeline)|ไปป์ไลน์|potok (pipeline)
pipe|أنبوب الأوامر|管道|канал (pipe)|boru (pipe)|パイプ|파이프|tube (pipe)|Pipe|tubería|pipe (canal)|पाइप|paip|ไปป์|potok
build|بناء البرنامج|构建|сборка|derleme (build)|ビルド|빌드|build (compilation)|Build|compilación (build)|build (compilação)|बिल्ड|binaan (build)|บิลด์|kompilacja (build)
deployment|نشر|部署|развёртывание|dağıtım|デプロイ|배포|déploiement|Bereitstellung|despliegue|implantação|डिप्लॉयमेंट|penempatan (deployment)|การดีพลอย|wdrożenie
release|إصدار|发布版本|выпуск (релиз)|sürüm|リリース|릴리스|version publiée|Veröffentlichung (Release)|versión publicada|versão (release)|रिलीज़|keluaran|รีลีส (รุ่นที่ออก)|wydanie
cluster|عنقود خوادم|集群|кластер|küme|クラスター|클러스터|cluster (grappe)|Cluster|clúster|cluster|क्लस्टर|kluster|คลัสเตอร์|klaster
node|عقدة|节点|узел|düğüm|ノード|노드|nœud|Knoten|nodo|nó|नोड|nod|โหนด|węzeł
pod|وحدة Pod|Pod（容器组）|под (Pod)|pod|ポッド|파드|pod|Pod|pod|pod|पॉड|pod|พ็อด|pod
service|خدمة|服务|служба (сервис)|hizmet (servis)|サービス|서비스|service|Dienst|servicio|serviço|सर्विस (सेवा)|perkhidmatan|เซอร์วิส (บริการ)|usługa
daemon|خدمة تعمل في الخلفية|守护进程|демон (фоновая служба)|arka plan hizmeti (daemon)|デーモン|데몬|démon (service en arrière-plan)|Daemon (Hintergrunddienst)|demonio (servicio en segundo plano)|daemon (serviço em segundo plano)|डेमन (पृष्ठभूमि सेवा)|daemon (servis latar)|เดมอน (บริการเบื้องหลัง)|demon (usługa w tle)
driver|برنامج تعريف|驱动程序|драйвер|sürücü|ドライバー|드라이버|pilote|Treiber|controlador|driver|ड्राइवर|pemacu|ไดรเวอร์|sterownik
bug|خلل برمجي|程序错误（bug）|ошибка (баг)|yazılım hatası|バグ|버그|bogue (bug)|Programmfehler|error de programación|bug (erro)|बग (त्रुटि)|pepijat|บั๊ก|błąd
patch|تصحيح برمجي|补丁|исправление (патч)|yama|パッチ|패치|correctif|Patch|parche|correção (patch)|पैच|tampalan|แพตช์|łatka
exploit|استغلال ثغرة|漏洞利用|эксплойт|istismar (exploit)|エクスプロイト|익스플로잇|exploit (exploitation de faille)|Exploit|exploit (explotación)|exploit|एक्सप्लॉइट|eksploit|ช่องโหว่ที่ถูกใช้โจมตี|exploit
payload|الحمولة البرمجية|载荷|полезная нагрузка|yük (payload)|ペイロード|페이로드|charge utile|Nutzlast|carga útil|carga útil|पेलोड|muatan|เพย์โหลด|ładunek (payload)
hash|بصمة رقمية (Hash)|哈希值|хеш|özet (hash)|ハッシュ|해시|empreinte (hash)|Hashwert|hash (resumen)|hash|हैश|cincang (hash)|แฮช|skrót (hash)
token|رمز مميز|令牌|токен|belirteç (token)|トークン|토큰|jeton|Token|token|token|टोकन|token|โทเคน|token
session|جلسة|会话|сеанс|oturum|セッション|세션|session|Sitzung|sesión|sessão|सेशन (सत्र)|sesi|เซสชัน|sesja
log|سجل|日志|журнал (лог)|günlük (log)|ログ|로그|journal (log)|Protokoll (Log)|registro (log)|log (registro)|लॉग|log|ล็อก (บันทึก)|dziennik (log)
alert|تنبيه|警报|оповещение|uyarı|アラート|경보(알림)|alerte|Warnung (Alert)|alerta|alerta|अलर्ट|amaran|การแจ้งเตือน|alert
incident|حادثة أمنية|事件（事故）|инцидент|olay|インシデント|인시던트|incident|Vorfall|incidente|incidente|घटना (इंसिडेंट)|insiden|เหตุการณ์ (อินซิเดนต์)|incydent
event|حدث|事件|событие|olay|イベント|이벤트|événement|Ereignis|evento|evento|इवेंट|peristiwa|เหตุการณ์|zdarzenie
policy|سياسة|策略|политика|ilke|ポリシー|정책|stratégie (politique)|Richtlinie|directiva (política)|política|नीति (पॉलिसी)|dasar|นโยบาย|zasada (polityka)
role|دور (صلاحية)|角色|роль|rol|ロール（役割）|역할|rôle|Rolle|rol|função (role)|भूमिका (रोल)|peranan|บทบาท|rola
bucket|حاوية تخزين|存储桶|бакет (хранилище)|depolama kovası (bucket)|バケット|버킷|compartiment (bucket)|Bucket (Speicher)|depósito (bucket)|bucket|बकेट|baldi storan (bucket)|บักเก็ต|zasobnik (bucket)
instance|نسخة عاملة|实例|экземпляр|örnek (instance)|インスタンス|인스턴스|instance|Instanz|instancia|instância|इंस्टेंस|tika (instance)|อินสแตนซ์|instancja
stack|مكدس|栈 / 技术栈|стек|yığın (stack)|スタック|스택|pile|Stapel (Stack)|pila|pilha|स्टैक|tindanan|สแตก|stos
queue|طابور|队列|очередь|kuyruk|キュー|큐|file d'attente|Warteschlange|cola|fila|क्यू (कतार)|baris gilir|คิว|kolejka
cache|ذاكرة تخزين مؤقت|缓存|кэш|önbellek|キャッシュ|캐시|cache|Cache (Zwischenspeicher)|caché|cache|कैश|cache|แคช|pamięć podręczna
volume|وحدة تخزين|卷|том|birim (volume)|ボリューム|볼륨|volume|Volume|volumen|volume|वॉल्यूम|volum|วอลุ่ม|wolumin
mount|ربط وحدة تخزين|挂载|монтирование|bağlama (mount)|マウント|마운트|montage|Einhängen (Mount)|montaje|montagem|माउंट|lekap (mount)|เมานต์|montowanie
routing|توجيه|路由|маршрутизация|yönlendirme|ルーティング|라우팅|routage|Routing|enrutamiento|roteamento|रूटिंग|penghalaan|การกำหนดเส้นทาง|trasowanie
router|موجّه (راوتر)|路由器|маршрутизатор|yönlendirici|ルーター|라우터|routeur|Router|enrutador|roteador|राउटर|penghala|เราเตอร์|router
switch|محوّل شبكة|交换机|коммутатор|ağ anahtarı|スイッチ|스위치|commutateur|Switch|conmutador|switch (comutador)|स्विच|suis|สวิตช์|przełącznik
gateway|بوابة|网关|шлюз|ağ geçidi|ゲートウェイ|게이트웨이|passerelle|Gateway|puerta de enlace|gateway|गेटवे|get laluan|เกตเวย์|brama
firewall|جدار ناري|防火墙|межсетевой экран|güvenlik duvarı|ファイアウォール|방화벽|pare-feu|Firewall|cortafuegos|firewall|फ़ायरवॉल|tembok api|ไฟร์วอลล์|zapora sieciowa
packet|حزمة بيانات|数据包|пакет|paket|パケット|패킷|paquet|Paket|paquete|pacote|पैकेट|paket|แพ็กเก็ต|pakiet
endpoint|نقطة نهاية|端点|конечная точка|uç nokta|エンドポイント|엔드포인트|point de terminaison|Endpunkt|punto de conexión|endpoint|एंडपॉइंट|titik akhir|เอนด์พอยต์|punkt końcowy
request|طلب|请求|запрос|istek|リクエスト|요청|requête|Anfrage|solicitud|requisição|रिक्वेस्ट (अनुरोध)|permintaan|คำขอ|żądanie
directory|مجلد (دليل)|目录|каталог|dizin|ディレクトリ|디렉터리|répertoire|Verzeichnis|directorio|diretório|डायरेक्टरी|direktori|ไดเรกทอรี|katalog
file|ملف|文件|файл|dosya|ファイル|파일|fichier|Datei|archivo|arquivo|फ़ाइल|fail|ไฟล์|plik
root|المستخدم الجذر / الجذر|根 / 超级用户|корень / суперпользователь|kök|ルート|루트|racine|Root (Wurzel)|raíz|raiz (root)|रूट|akar (root)|รูท|root (katalog główny)
script|برنامج نصي (سكربت)|脚本|скрипт|betik|スクリプト|스크립트|script|Skript|script|script|स्क्रिप्ट|skrip|สคริปต์|skrypt
compiler|مترجم برمجي|编译器|компилятор|derleyici|コンパイラ|컴파일러|compilateur|Compiler|compilador|compilador|कंपाइलर|pengkompil|คอมไพเลอร์|kompilator
constraint|قيد|约束|ограничение|kısıt|制約|제약 조건|contrainte|Einschränkung|restricción|restrição|प्रतिबंध (कंस्ट्रेंट)|kekangan|ข้อจำกัด|ograniczenie
`;
let table: Map<string, string[]> | null = null;
/** The IT meaning of an English word, or ''. */
export function term(text: string, to: string): string {
    table ??= new Map(ROWS.trim().split('\n').map((r) => { const [w, ...t] = r.split('|'); return [w, t]; }));
    const w = text.trim().toLowerCase().replace(/[.,:;!?]+$/, '');
    const row = table.get(w) || (w.length > 4 && /[^s]s$/.test(w) ? table.get(w.slice(0, -1)) : undefined);
    return row?.[ORDER.indexOf(to)] || '';
}
export const termRows = () => ROWS.trim().split('\n').map((r) => r.split('|').length);
