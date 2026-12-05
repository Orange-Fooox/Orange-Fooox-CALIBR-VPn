$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
if (-not (Get-Command npm -ErrorAction SilentlyContinue)) { throw 'Node.js LTS и npm не найдены. Установите Node.js LTS.' }
Write-Host '[1/3] Установка зависимостей…'
npm install
if ($LASTEXITCODE -ne 0) { throw 'npm install завершился с ошибкой.' }
Write-Host '[2/3] Проверка исходников…'
node --check app.js
node --check electron/main.cjs
npm test
if ($LASTEXITCODE -ne 0) { throw 'Тесты не пройдены.' }
Write-Host '[3/3] Сборка Windows NSIS installer…'
npm run dist:win
if ($LASTEXITCODE -ne 0) { throw 'Сборка установщика не удалась.' }
Write-Host "Готово. Ищите установщик в папке $PSScriptRoot\dist"
