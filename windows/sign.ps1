# Code Signing Script for Publisher "Vorlan"
Param(
    [string]$FilePath = "ReleLab.exe"
)

$cert = Get-ChildItem Cert:\CurrentUser\My -CodeSigningCert | Where-Object { $_.Subject -like '*Vorlan*' } | Select-Object -First 1
if (-not $cert) {
    Write-Host "Creating digital code signing certificate for Vorlan..."
    $cert = New-SelfSignedCertificate -Type CodeSigningCert -Subject "CN=Vorlan" -CertStoreLocation Cert:\CurrentUser\My
}

if (Test-Path $FilePath) {
    Write-Host "Digitally signing $FilePath with certificate 'CN=Vorlan'..."
    $sig = Set-AuthenticodeSignature -FilePath $FilePath -Certificate $cert
    Write-Host "Digital signature status: $($sig.Status)"
} else {
    Write-Host "File $FilePath not found for signing."
}
