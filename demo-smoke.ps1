param([uri]$BaseUri = "http://127.0.0.1:13000")
$ErrorActionPreference = "Stop"
if ($BaseUri.Scheme -ne "http" -or $BaseUri.Host -notin @("127.0.0.1", "localhost", "::1") -or $BaseUri.AbsolutePath -ne "/" -or $BaseUri.Query -or $BaseUri.Fragment) {
    throw "Use only the isolated local demo at an HTTP loopback root."
}
$demoStarted = [DateTime]::UtcNow.ToString("o")
$script:checks = @()
function Call-DemoApi {
    param([string]$Method, [string]$Path, [hashtable]$Headers = @{}, $Body = $null)
    $arguments = @{
        Method = $Method
        Uri = $BaseUri.AbsoluteUri.TrimEnd("/") + $Path
        Headers = $Headers
        TimeoutSec = 30
    }
    if ($null -ne $Body) {
        $arguments.ContentType = "application/json"
        $arguments.Body = ($Body | ConvertTo-Json -Depth 10)
    }
    Invoke-RestMethod @arguments
}
function Record-Check {
    param([string]$Name, [bool]$Passed)
    $script:checks += [pscustomobject]@{name=$Name; passed=$Passed}
    if (-not $Passed) { throw "Check failed: $Name" }
}
function Expect-Status {
    param([string]$Name, [int]$Expected, [scriptblock]$Action)
    $actual = 200
    try { $null = & $Action }
    catch {
        if ($null -eq $_.Exception.Response) { throw }
        $actual = [int]$_.Exception.Response.StatusCode
    }
    Record-Check $Name ($actual -eq $Expected)
}
$health = Call-DemoApi GET "/api/health"
Record-Check "database_readiness" ($health.status -eq "ok" -and $health.database -eq "ok")
Expect-Status "no_token_denied" 401 { Call-DemoApi GET "/api/plan/current" }
$stamp = [guid]::NewGuid().ToString("N")
$emailA = "lab15-a-$stamp@example.invalid"
$emailB = "lab15-b-$stamp@example.invalid"
$demoPassword = "SyntheticOnly42!"
$a = Call-DemoApi POST "/api/auth/register" @{} @{email=$emailA; password=$demoPassword; level="A2"; goal="Speaking"}
$b = Call-DemoApi POST "/api/auth/register" @{} @{email=$emailB; password=$demoPassword; level="A2"; goal="Speaking"}
$login = Call-DemoApi POST "/api/auth/login" @{} @{email=$emailA; password=$demoPassword}
Record-Check "login_same_user" ($login.user.id -eq $a.user.id)
$ha = @{Authorization="Bearer " + $login.token}
$hb = @{Authorization="Bearer " + $b.token}
Expect-Status "wrong_password_denied" 401 { Call-DemoApi POST "/api/auth/login" @{} @{email=$emailA; password="WrongPassword42!"} }
foreach ($score in @(4,9)) {
    $null = Call-DemoApi POST "/api/test/results" $ha @{score=$score; total=13; level="A2"}
}
$history = @(Call-DemoApi GET "/api/test/results" $ha)
Record-Check "two_attempts_persisted" ($history.Count -eq 2)
$otherHistory = @(Call-DemoApi GET "/api/test/results" $hb)
Record-Check "other_user_history_empty" ($otherHistory.Count -eq 0)
$null = Call-DemoApi POST "/api/plan/generate" $ha @{userId=$b.user.id}
$plan = (Call-DemoApi GET ("/api/plan/current?userId=" + $b.user.id) $ha).plan
Record-Check "plan_owner_and_28_days" ($plan.userId -eq $a.user.id -and @($plan.days).Count -eq 28)
$otherPlan = (Call-DemoApi GET "/api/plan/current" $hb).plan
Record-Check "other_user_plan_empty" ($null -eq $otherPlan)
$dayId = $plan.days[0].id
Expect-Status "other_user_cannot_complete_day" 404 { Call-DemoApi PATCH "/api/plan/day/1" $hb @{dayId=$dayId; status="completed"} }
$null = Call-DemoApi PATCH "/api/plan/day/1" $ha @{dayId=$dayId; status="completed"}
$day = (Call-DemoApi GET "/api/plan/day/1" $ha).day
$incomplete = @($day.tasks | Where-Object {$_.status -ne "completed"})
Record-Check "day_and_three_tasks_completed" ($day.status -eq "completed" -and @($day.tasks).Count -eq 3 -and $incomplete.Count -eq 0)
Expect-Status "day_29_rejected" 400 { Call-DemoApi GET "/api/plan/day/29" $ha }
$session = Call-DemoApi POST "/api/training/session/start" $ha
$sessionPath = "/api/training/session/" + $session.id
Expect-Status "other_user_session_denied" 404 { Call-DemoApi POST ($sessionPath + "/message") $hb @{content="Hello"; useAI=$false} }
$chat = Call-DemoApi POST ($sessionPath + "/message") $ha @{content="I likes tea."; useAI=$false}
Record-Check "explicit_non_ai_fallback" ($chat.messages[-1].content.Contains("[Практика без AI]"))
$null = Call-DemoApi POST ($sessionPath + "/complete") $ha @{metrics=@{minutes=1}}
Expect-Status "completed_session_rejects_new_message" 409 { Call-DemoApi POST ($sessionPath + "/message") $ha @{content="Hello"; useAI=$false} }
$report = [pscustomobject]@{
    kind="Executed local API demo (only after this script is actually run)"
    commit="88100dac1f87883940a6b4d2bde04865acf2015e"
    base_url=$BaseUri.AbsoluteUri
    started_at_utc=$demoStarted
    finished_at_utc=[DateTime]::UtcNow.ToString("o")
    accounts="Two newly created synthetic example.invalid accounts"
    synthetic_accounts=@($emailA, $emailB)
    ui_login_email=$emailA
    ai_request_flag=$false
    checks=$script:checks
    passed=@($script:checks | Where-Object {$_.passed}).Count
    total=$script:checks.Count
}
$report | ConvertTo-Json -Depth 8 | Set-Content -Encoding UTF8 "lab15-demo-evidence.json"
Write-Output ("PASS {0}/{1}; evidence: lab15-demo-evidence.json. Tokens and passwords were not exported." -f $report.passed,$report.total)
Write-Output ("Synthetic UI account: {0}. Use the test-only password documented in this script." -f $emailA)

