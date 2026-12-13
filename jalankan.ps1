# Menjalankan SOFEL (backend + frontend) di Windows.
# Jalankan dari folder ini (folder utama repo):
#   powershell -ExecutionPolicy Bypass -File .\jalankan.ps1
# Run pertama otomatis menyiapkan venv, dependensi, database, dan data awal.

$ErrorActionPreference = "Stop"
$Root = $PSScriptRoot
$Backend = Join-Path $Root "backend"
$Frontend = Join-Path $Root "frontend"
$Py = Join-Path $Backend ".venv\Scripts\python.exe"

Write-Host "== Backend ==" -ForegroundColor Cyan
Set-Location $Backend
if (-not (Test-Path $Py)) {
    Write-Host "Membuat virtualenv backend\.venv ..."
    python -m venv .venv
}
& $Py -m pip install -q -r requirements-dev.txt
if (-not (Test-Path ".env")) {
    Copy-Item .env.example .env
    Write-Host ""
    Write-Host "File backend\.env baru dibuat. Isi dulu:" -ForegroundColor Yellow
    Write-Host "  - GANTI_PASSWORD (2 baris) = password user postgres di laptop ini"
    Write-Host "    (tanpa PostgreSQL: ganti SOFEL_DATABASE_URL jadi sqlite:///./sofel.db)"
    Write-Host "  - SOFEL_ADMIN_PASSWORD dan SOFEL_JWT_SECRET"
    Write-Host "Lalu jalankan skrip ini lagi."
    exit 1
}
if (Select-String -Path .env -Pattern "^SOFEL_DATABASE_URL=.*GANTI_PASSWORD" -Quiet) {
    Write-Host "backend\.env masih berisi GANTI_PASSWORD. Isi password postgres dulu, lalu jalankan lagi." -ForegroundColor Yellow
    exit 1
}
& $Py scripts\buat_db_lokal.py
& $Py -m alembic upgrade head
& $Py -m app.seed

Write-Host "== Frontend ==" -ForegroundColor Cyan
Set-Location $Frontend
if (-not (Test-Path "node_modules")) { npm install }
if (-not (Test-Path ".env")) { Copy-Item .env.example .env }

Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$Backend'; & '$Py' -m uvicorn app.main:app --port 8000 --reload"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$Frontend'; npm run dev"
Set-Location $Root

Write-Host ""
Write-Host "Dua jendela terbuka (backend dan frontend). Tutup jendelanya untuk berhenti." -ForegroundColor Green
Write-Host "  Aplikasi web : http://localhost:5173"
Write-Host "  Swagger API  : http://localhost:8000/docs"
Write-Host "  Login        : admin / password SOFEL_ADMIN_PASSWORD di backend\.env"
