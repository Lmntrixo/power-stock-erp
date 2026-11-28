# tests/login.ps1
$body = '{"phone":"+237611111111","password":"test1234"}'
$token = (Invoke-RestMethod -Uri "http://localhost:8000/auth/login" -Method Post -ContentType "application/json" -Body $body).access_token
$global:h = @{Authorization="Bearer $token"}
Write-Host "Login OK. Token: $($token.Substring(0,20))..."