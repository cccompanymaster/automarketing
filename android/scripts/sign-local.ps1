# Signs a verified Android CI artifact under the current Windows user's DPAPI profile.
param([Parameter(Mandatory)][string]$InputFolder,[Parameter(Mandatory)][string]$OutputFolder,[string]$BuildTools="36.0.0")
$ErrorActionPreference='Stop'
$apksigner=Join-Path $env:ANDROID_HOME "build-tools\$BuildTools\apksigner.bat"
$apk=Join-Path $InputFolder 'outputs\apk\release\app-release-unsigned.apk'
$aab=Join-Path $InputFolder 'outputs\bundle\release\app-release.aab'
foreach($f in @($apksigner,$apk,$aab)){if(!(Test-Path -LiteralPath $f)){throw 'Check build outputs and Android SDK'}}
$keydir=Join-Path $env:LOCALAPPDATA 'MarketingArk\upload'
[IO.Directory]::CreateDirectory($keydir)|Out-Null
[IO.Directory]::CreateDirectory($OutputFolder)|Out-Null
$ks=Join-Path $keydir 'upload.p12'
$wrapped=Join-Path $keydir 'unlock.dpapi'
$outApk=Join-Path $OutputFolder 'MarketingArk-test.apk'
$outAab=Join-Path $OutputFolder 'MarketingArk-internal.aab'
if((Test-Path -LiteralPath $outAab) -or (Test-Path -LiteralPath $outApk)){throw 'Use a fresh output directory'}
if((Test-Path -LiteralPath $ks) -xor (Test-Path -LiteralPath $wrapped)){throw 'Key files incomplete. Restore from backup first.'}
try {
 if(!(Test-Path -LiteralPath $ks)){
   $entropy=New-Object byte[] 48
   [Security.Cryptography.RandomNumberGenerator]::Fill($entropy)
   $protected=ConvertTo-SecureString -String ([Convert]::ToBase64String($entropy)) -AsPlainText -Force
   [Array]::Clear($entropy,0,48)
   [IO.File]::WriteAllText($wrapped,($protected | ConvertFrom-SecureString))
 }
 $secured=ConvertTo-SecureString ([IO.File]::ReadAllText($wrapped))
 $env:ARK_SIGN_LOCAL=[System.Net.NetworkCredential]::new('', $secured).Password
 if(!(Test-Path -LiteralPath $ks)){
   keytool.exe -genkeypair -alias upload -keystore $ks -storepass:env ARK_SIGN_LOCAL -keypass:env ARK_SIGN_LOCAL -keyalg RSA -keysize 3072 -validity 10000 -storetype PKCS12 -dname 'CN=Marketing Ark Upload, C=KR' -noprompt
   if($LASTEXITCODE){throw 'Could not generate upload key'}
 }
 jarsigner.exe -keystore $ks -storepass:env ARK_SIGN_LOCAL -signedjar $outAab $aab upload
 if($LASTEXITCODE){throw 'AAB signing failed'}
 & $apksigner sign --ks $ks --ks-pass env:ARK_SIGN_LOCAL --ks-key-alias upload --out $outApk $apk
 if($LASTEXITCODE){throw 'APK signing failed'}
} finally {
 Remove-Item Env:\ARK_SIGN_LOCAL -ErrorAction SilentlyContinue
}
& $apksigner verify --verbose $outApk
if($LASTEXITCODE){throw 'APK verification failed'}
jarsigner.exe -verify $outAab
if($LASTEXITCODE){throw 'AAB verification failed'}
