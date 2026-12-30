# Khoi dong He thong Dat thung Finishing chi bang 1 cu bam (goi tu start-web.bat).
# Luu y: file nay chi dung chu KHONG DAU vi Windows PowerShell 5.1 doc sai tieng Viet co dau.
$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $Root
$WebPort = 5191
$ApiPort = 5190

function Fail($msg) {
    Write-Host ""
    Write-Host $msg -ForegroundColor Red
    Write-Host ""
    pause
    exit 1
}

Write-Host "============================================"
Write-Host "   HE THONG DAT THUNG FINISHING"
Write-Host "============================================"
Write-Host ""

# [1/5] Kiem tra Node.js
Write-Host "[1/5] Kiem tra Node.js..."
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Fail "Chua cai Node.js. Tai ban LTS tai https://nodejs.org roi chay lai file nay."
}
Write-Host "  -> Node.js $(node --version)"

# [2/5] Cai thu vien lan dau (hoac khi bi thieu)
Write-Host "[2/5] Kiem tra thu vien..."
if (-not (Test-Path (Join-Path $Root 'node_modules\vite'))) {
    Write-Host "  -> Lan dau chay: dang cai thu vien (mat 1-3 phut, can Internet)..."
    npm install
    if ($LASTEXITCODE -ne 0) { Fail "Cai thu vien that bai. Kiem tra mang Internet roi chay lai." }
} else {
    Write-Host "  -> Da co san"
}

# [3/5] Tao file cau hinh .env neu chua co (mat khau Admin + khoa bi mat ngau nhien)
Write-Host "[3/5] Kiem tra cau hinh..."
$EnvFile = Join-Path $Root '.env'
if (-not (Test-Path $EnvFile)) {
    $secret = node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
    $adminPw = node -e "console.log('Admin@' + require('crypto').randomBytes(4).toString('hex'))"
    $content = "DATABASE_URL=`nJWT_SECRET=$secret`nADMIN_USERNAME=admin`nADMIN_PASSWORD=$adminPw`nAPI_PORT=$ApiPort`n"
    [IO.File]::WriteAllText($EnvFile, $content)
    Write-Host "  -> Da tao file .env moi. Tai khoan Admin: admin / $adminPw" -ForegroundColor Yellow
} else {
    Write-Host "  -> Da co file .env"
}

# [4/5] Don tien trinh cu con giu cong (lan chay truoc chua tat het)
Write-Host "[4/5] Dang don tien trinh cu (neu co)..."
foreach ($port in $ApiPort, $WebPort) {
    Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue | ForEach-Object {
        try { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue } catch {}
    }
}
Start-Sleep -Seconds 1

# Do IP mang LAN hien tai (uu tien Wi-Fi) de dien thoai cung mang truy cap duoc
$ip = $null
try {
    $candidates = Get-NetIPConfiguration | Where-Object { $_.IPv4DefaultGateway -and $_.NetAdapter.Status -eq 'Up' }
    $cfg = $candidates | Where-Object { $_.InterfaceAlias -like '*Wi-Fi*' } | Select-Object -First 1
    if (-not $cfg) { $cfg = $candidates | Select-Object -First 1 }
    if ($cfg) { $ip = @($cfg.IPv4Address)[0].IPAddress }
} catch {}

# [5/5] Khoi dong Backend + Frontend trong 1 cua so rieng
Write-Host "[5/5] Dang khoi dong web..."
Start-Process -FilePath 'cmd.exe' `
    -ArgumentList '/k', "title Dat thung Finishing - DONG CUA SO NAY DE TAT WEB && npm run dev" `
    -WorkingDirectory $Root

# Cho toi khi web + API san sang (toi da 90 giay)
$ready = $false
for ($i = 0; $i -lt 90; $i++) {
    Start-Sleep -Seconds 1
    try {
        $r = Invoke-WebRequest -Uri "http://localhost:$WebPort/api/health" -UseBasicParsing -TimeoutSec 2
        if ($r.StatusCode -eq 200) { $ready = $true; break }
    } catch {}
}
if (-not $ready) {
    Fail "Web chua khoi dong duoc sau 90 giay. Xem thong bao loi trong cua so 'Dat thung Finishing'."
}

$localUrl = "http://localhost:$WebPort"
$lanUrl = if ($ip) { "http://${ip}:$WebPort" } else { $null }
Start-Process $localUrl

Write-Host ""
Write-Host "============================================" -ForegroundColor Green
Write-Host "  WEB DA CHAY!" -ForegroundColor Green
Write-Host "  Tren may nay:  $localUrl" -ForegroundColor Green
if ($lanUrl) {
    Write-Host "  Dien thoai / may khac CUNG MANG Wi-Fi:" -ForegroundColor Green
    Write-Host "                 $lanUrl" -ForegroundColor Green
}
Write-Host "============================================" -ForegroundColor Green
Write-Host ""
Write-Host "Da mo trinh duyet. Web chay trong cua so 'Dat thung Finishing'."
Write-Host "MUON TAT WEB: dong cua so 'Dat thung Finishing' (hoac bam Ctrl+C trong do)."
Write-Host "Cua so nay dong duoc, khong anh huong den web dang chay."
Write-Host ""
pause
