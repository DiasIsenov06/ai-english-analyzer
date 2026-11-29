# Lab15 жергілікті демонстрациясы

Бұл жаңа helper файлдары documentation branch-та дайындалған. Өнім кодының негізі88100dac. Docker/HTTP/DB/браузер сценарийі осы сессияда орындалған жоқ;8/8 source validation бөлек расталды. Алғашқы жүктеу мен build интернетті талап етеді.

## Windows-та қорғауға дейін дайындау

Бұл бөлім — тексерілген source-қа негізделген, осы ортада орындалмаған нұсқаулық. Қажет: Git, Docker Desktop іске қосылған күйде және Compose v2; алғашқы image/dependency build үшін интернет. Төмендегі тармақтың түбірінде compose.lab15.demo.yml және demo-smoke.ps1 дайын орналасқан.

Жаңа каталогта pinned checkout:

    git clone --branch docs/lab15-defense-2026-11-30 --single-branch https://github.com/DiasIsenov06/ai-english-analyzer.git aea-lab15-demo-checkout
    Set-Location aea-lab15-demo-checkout
    git rev-parse HEAD
    docker version
    docker compose version

Бар .env файлы қолданылмайды және үстінен жазылмайды. Жаңа local secret жасаңыз:

    if (Test-Path ".env.lab15.demo.local") { throw "Use the existing prepared demo configuration or a fresh checkout." }
    $demoSecretBytes = New-Object byte[] 32
    $demoRng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    $demoRng.GetBytes($demoSecretBytes)
    $demoJwt = ([BitConverter]::ToString($demoSecretBytes)).Replace("-", "").ToLowerInvariant()
    $demoRng.Dispose()
    @("JWT_SECRET=$demoJwt", "AI_ENABLED=false", "GEMINI_API_KEY=", "OPENAI_API_KEY=") | Set-Content -Encoding ASCII ".env.lab15.demo.local"
    Add-Content ".git/info/exclude" ".env.lab15.demo.local"
    $demoProject = "aea-lab15-" + (Get-Date -Format "yyyyMMddHHmmss")
    Set-Content -Encoding ASCII "lab15-demo-project.txt" $demoProject

Тек жаңа project DB-ін іске қосып, алдын ала image жинаңыз:

    docker compose -p $demoProject -f compose.lab15.demo.yml up -d --wait db
    docker compose -p $demoProject -f compose.lab15.demo.yml build app
    docker compose -p $demoProject -f compose.lab15.demo.yml run --rm app node node_modules/prisma/build/index.js migrate deploy
    docker compose -p $demoProject -f compose.lab15.demo.yml run --rm app node node_modules/prisma/build/index.js migrate status
    docker compose -p $demoProject -f compose.lab15.demo.yml up -d --no-build --wait app
    Invoke-RestMethod "http://127.0.0.1:13000/api/health"

Күтілетін health нәтижесі — status=ok және database=ok. Бұл дайындық барысында шын орындалса ғана нәтижені қабылдау журналына енгізіңіз.

## Негізгі demo сценарийі

Жаңа синтетикалық аккаунтпен браузерде /register → /test → /result → /plan немесе /daily-plan → /training жолын көрсетуге болады. UI жолының түпкі нәтижесін API сценарийі нақты санмен тексереді. Әр экранның скриншоты тек сол экран шынымен ашылғанда түсіріледі.

PowerShell-де:

    ./demo-smoke.ps1 -BaseUri "http://127.0.0.1:13000"

Script тек loopback HTTP адресін қабылдайды. Ол екі жаңа example.invalid аккаунт құрып, құпия token-дерді жадта ұстайды. Тексерілетін 14 шарт:

| Қадам | Күтілетін нәтиже |
|---|---|
| Health | DB readiness ok |
| Токенсіз plan | HTTP 401 |
| Дұрыс login | Тіркелген пайдаланушы ID-і |
| Қате пароль | HTTP 401 |
| Диагностика тарихы | Екі жеке attempt |
| Екінші пайдаланушы тарихы | Бос |
| Plan құру | Token иесіне тиесілі 28 күн |
| Екінші пайдаланушы plan-ы | Бос |
| Бөтен day жаңарту | HTTP 404 |
| Өз күнін аяқтау | Күн completed және үш task completed |
| Day 29 | HTTP 400 |
| Бөтен training session | HTTP 404 |
| useAI=false хабарламасы | [Практика без AI] белгісі бар жауап |
| Аяқталған session-ға хабарлама | HTTP 409 |

Script барлық шарт орындалғанда ғана lab15-demo-evidence.json жазады. Бұл файл осы workspace-та жасалған жоқ: PowerShell/HTTP demo орындалмаған. Дайын script болуы PASS нәтижесі емес. Ал validation.ts үшін сақталған 8/8 нәтиже — бөлек, нақты орындалған source-level тексеріс.

API сценарийін көрсеткеннен кейін UI-де жаңа synthetic аккаунтпен кіріп, жоспардың 28 күнін, бірінші күннің аяқталуын және AI-off мәтінін көрсетуге болады. Script көрсететін synthetic email-дерді бөлек тіркеу қажет болса, тек осы жалған мекенжайларды жазыңыз; JWT-ді экспорттамаңыз.

## Интернет үзілсе жергілікті резерв

Image-тер мен dependencies қорғауға дейін жиналып, app бір рет health және smoke тексерісінен өтуі керек. PostgreSQL image және app image жергілікті cache-та барын тексеріңіз:

    docker image inspect postgres:16-alpine ai-english-lab15:88100dac
    docker compose -p $demoProject -f compose.lab15.demo.yml stop

Бұл stop persistent demo volume-ін жоймайды. Интернетсіз қайта көрсету үшін сол каталог пен сол project атауы қолданылады:

    $demoProject = (Get-Content "lab15-demo-project.txt").Trim()
    docker compose -p $demoProject -f compose.lab15.demo.yml up -d --no-build --pull never --wait app
    Invoke-RestMethod "http://127.0.0.1:13000/api/health"
    ./demo-smoke.ps1 -BaseUri "http://127.0.0.1:13000"

AI disabled болғандықтан provider интернеті қажет емес. Docker Desktop, жергілікті images және дайын DB бәрібір қажет. Cache пен толық offline rehearsal бұл сессияда расталған жоқ; оны “offline demo тексерілді” деп жазуға болмайды.

Егер live app мүлде ашылмаса, source/test сценарийлері және осы сессияның нақты 8/8 validation evidence-і көрсетіледі. Бұл кезде толық demo орындалмағаны айтылады. Жалған экран немесе толтырылмаған human UAT хаттамасы PASS ретінде пайдаланылмайды.

## Ақау кезіндегі нақты әрекет

- 503 health: тек осы demo project үшін db күйін, healthcheck және шектеулі log-ты қарау. Source DB-ні reset/overwrite жасау ұсынылмайды.
- JWT конфигурация қатесі: .env.lab15.demo.local барын және жаңа secret жасалғанын тексеру; мәнін көрсетпеу.
- 13000 порт бос емес: compose ішіндегі тек host портын бос loopback портқа ауыстырып, BaseUri-ді сәйкестендіру.
- Бос vocabulary/grammar: seed демода әдейі орындалмаған. Негізгі 28 күндік жоспар өз task контентін жасайды; сөздік каталогы бөлек seed/acceptance талабы.
- AI провайдер қатесі: demo-да AI қосылмайды; API key енгізу талап етілмейді.
- Автоматтық E2E керек болса, main runbook-тағы docker-compose.test.yml және 3100 runner бөлек қолданылады. Осы demo volume-ін оның tmpfs test DB-імен шатастырмау.


## Осы сессияның тексерісі

[8/8 validation дәлелі](source-validation.json). Қайта орындау: `node scripts/labs/lab15-source-check.mjs lab15-source-check-results.json` (репозиторий түбірі, Node24). Кіріс файлдың Git blob hash-ы тексеріледі. Толық негізгі оқу жолының өтуі бөлек rehearsal-да расталады.
