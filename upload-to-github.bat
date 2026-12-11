@echo off
setlocal EnableExtensions DisableDelayedExpansion

set "REPO_SLUG=Jihoo125/gameitall"
set "HTTPS_URL=https://github.com/%REPO_SLUG%.git"
set "SSH_URL=git@github.com:%REPO_SLUG%.git"

if defined GAMEITALL_BRANCH (
  set "BRANCH=%GAMEITALL_BRANCH%"
) else (
  set "BRANCH=main"
)

if "%~1"=="" (
  set "COMMIT_MESSAGE=Update GameItAll site"
) else (
  set "COMMIT_MESSAGE=%~1"
)

pushd "%~dp0" || exit /b 1

where git >nul 2>nul
if errorlevel 1 (
  echo Error: git is not installed or not available in PATH. >&2
  popd
  exit /b 1
)

git rev-parse --is-inside-work-tree >nul 2>nul
if errorlevel 1 (
  if exist ".git\" (
    call :move_invalid_git
    if errorlevel 1 (
      popd
      exit /b 1
    )
  )

  echo Initializing git repository...
  git init
  if errorlevel 1 (
    popd
    exit /b 1
  )
)

git config user.name >nul 2>nul
if errorlevel 1 (
  git config user.name "Jihoo Lee"
  if errorlevel 1 (
    popd
    exit /b 1
  )
)

git config user.email >nul 2>nul
if errorlevel 1 (
  git config user.email "jihoo125@j1t.xyz"
  if errorlevel 1 (
    popd
    exit /b 1
  )
)

set "current_branch="
for /f "delims=" %%B in ('git branch --show-current 2^>nul') do set "current_branch=%%B"
if /I not "%current_branch%"=="%BRANCH%" (
  git checkout -B "%BRANCH%"
  if errorlevel 1 (
    popd
    exit /b 1
  )
)

set "auth_mode=%GAMEITALL_AUTH%"
if not defined auth_mode set "auth_mode=auto"

set "token="
if defined GITHUB_TOKEN set "token=%GITHUB_TOKEN%"
if not defined token if defined GH_TOKEN set "token=%GH_TOKEN%"

set "use_token=false"
set "use_gh=false"
set "repo_url="

if /I "%auth_mode%"=="auto" goto auth_auto
if /I "%auth_mode%"=="token" goto auth_token
if /I "%auth_mode%"=="gh" goto auth_gh
if /I "%auth_mode%"=="ssh" goto auth_ssh
if /I "%auth_mode%"=="https" goto auth_https

echo Error: unknown GAMEITALL_AUTH mode: %auth_mode% >&2
echo Use one of: auto, token, gh, ssh, https. >&2
popd
exit /b 1

:auth_auto
if defined GAMEITALL_REMOTE (
  set "repo_url=%GAMEITALL_REMOTE%"
  goto auth_done
)

if defined token (
  set "repo_url=%HTTPS_URL%"
  set "use_token=true"
  goto auth_done
)

call :has_gh_auth
if not errorlevel 1 (
  set "repo_url=%HTTPS_URL%"
  set "use_gh=true"
  goto auth_done
)

echo Error: no GitHub authentication found for auto upload. >&2
echo Run 'gh auth login', set GITHUB_TOKEN, or use GAMEITALL_AUTH=ssh after setting up an SSH key. >&2
call :print_auth_help
popd
exit /b 1

:auth_token
if not defined token (
  echo Error: GAMEITALL_AUTH=token requires GITHUB_TOKEN or GH_TOKEN. >&2
  call :print_auth_help
  popd
  exit /b 1
)
set "repo_url=%HTTPS_URL%"
set "use_token=true"
goto auth_done

:auth_gh
call :has_gh_auth
if errorlevel 1 (
  echo Error: GAMEITALL_AUTH=gh requires GitHub CLI login. >&2
  call :print_auth_help
  popd
  exit /b 1
)
set "repo_url=%HTTPS_URL%"
set "use_gh=true"
goto auth_done

:auth_ssh
set "repo_url=%SSH_URL%"
goto auth_done

:auth_https
set "repo_url=%HTTPS_URL%"
goto auth_done

:auth_done
call :set_origin_url "%repo_url%"
if errorlevel 1 (
  popd
  exit /b 1
)

git add -A
if errorlevel 1 (
  popd
  exit /b 1
)

git diff --cached --quiet
if errorlevel 2 (
  popd
  exit /b 1
)

if errorlevel 1 (
  git commit -m "%COMMIT_MESSAGE%"
  if errorlevel 1 (
    popd
    exit /b 1
  )
) else (
  echo No file changes to commit.
)

if /I "%use_gh%"=="true" (
  gh auth setup-git >nul
  if errorlevel 1 (
    popd
    exit /b 1
  )
)

if /I "%repo_url%"=="%SSH_URL%" (
  if not defined GIT_SSH_COMMAND set "GIT_SSH_COMMAND=ssh -o BatchMode=yes -o StrictHostKeyChecking=accept-new"
)

echo Uploading to %repo_url% on branch %BRANCH%...

if /I "%use_token%"=="true" (
  call :push_with_token
) else (
  git push -u origin "%BRANCH%"
)

if errorlevel 1 (
  call :print_auth_help
  popd
  exit /b 1
)

echo Done.
popd
exit /b 0

:has_gh_auth
where gh >nul 2>nul
if errorlevel 1 exit /b 1

gh auth status -h github.com 2>&1 | findstr /C:"Logged in to github.com account" >nul
if errorlevel 1 exit /b 1
exit /b 0

:move_invalid_git
call :make_timestamp
set "backup=.git.invalid.%TIMESTAMP%"
echo Found an invalid .git directory. Moving it to %backup%
ren ".git" "%backup%"
if errorlevel 1 exit /b 1
exit /b 0

:set_origin_url
set "next_url=%~1"
set "current_url="

for /f "delims=" %%U in ('git remote get-url origin 2^>nul') do set "current_url=%%U"

if defined current_url (
  if not "%current_url%"=="%next_url%" (
    git remote set-url origin "%next_url%"
    if errorlevel 1 exit /b 1
  )
) else (
  git remote add origin "%next_url%"
  if errorlevel 1 exit /b 1
)

exit /b 0

:push_with_token
call :make_askpass
if errorlevel 1 exit /b 1

set "GAMEITALL_GIT_TOKEN=%token%"
set "GIT_ASKPASS=%askpass%"
set "GIT_TERMINAL_PROMPT=0"

git push -u origin "%BRANCH%"
if errorlevel 1 (
  del "%askpass%" >nul 2>nul
  exit /b 1
)

del "%askpass%" >nul 2>nul
exit /b 0

:make_askpass
if not defined TEMP set "TEMP=%CD%"
set "askpass=%TEMP%\gameitall-askpass-%RANDOM%-%RANDOM%.cmd"

(
  echo @echo off
  echo setlocal EnableExtensions DisableDelayedExpansion
  echo echo^(%%~1 ^| findstr /I "Username" ^>nul
  echo if not errorlevel 1 ^(
  echo   echo x-access-token
  echo   exit /b 0
  echo ^)
  echo echo^(%%~1 ^| findstr /I "Password" ^>nul
  echo if not errorlevel 1 ^(
  echo   powershell -NoProfile -ExecutionPolicy Bypass -Command "$env:GAMEITALL_GIT_TOKEN"
  echo   exit /b 0
  echo ^)
  echo echo^(
) > "%askpass%"

if errorlevel 1 exit /b 1
exit /b 0

:make_timestamp
for /f %%T in ('powershell -NoProfile -ExecutionPolicy Bypass -Command "Get-Date -Format yyyyMMddHHmmss"') do set "TIMESTAMP=%%T"
if not defined TIMESTAMP set "TIMESTAMP=%RANDOM%%RANDOM%"
exit /b 0

:print_auth_help
echo.
echo GitHub upload failed.
echo.
echo This script cannot push to GitHub unless your machine has one of these:
echo.
echo 1. GitHub CLI login:
echo    gh auth login
echo    upload-to-github.bat
echo.
echo 2. SSH key access:
echo    ssh -T git@github.com
echo    set "GAMEITALL_AUTH=ssh"
echo    upload-to-github.bat
echo.
echo 3. Personal access token:
echo    set "GITHUB_TOKEN=your_token_here"
echo    set "GAMEITALL_AUTH=token"
echo    upload-to-github.bat
echo.
echo If GitHub says the branch has remote changes, run:
echo    git pull --rebase origin %BRANCH%
echo    upload-to-github.bat
exit /b 0
