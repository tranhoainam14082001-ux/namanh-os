' ============================================
'  Javis OS - chạy NGẦM (ẩn cửa sổ cmd)
'  Double-click file này (hoặc start-javis.bat) để bật server ở chế độ nền.
'  Log ghi vào server\javis.log. Dừng bằng stop-javis.bat.
' ============================================
Set fso = CreateObject("Scripting.FileSystemObject")
root = fso.GetParentFolderName(WScript.ScriptFullName)
Set sh = CreateObject("WScript.Shell")

' QUAN TRỌNG: mọi lệnh đều cd /d vào root trước - KHÔNG dựa vào working directory
' kế thừa (CurrentDirectory không đáng tin tuỳ nơi gọi, từng làm bước stop chết
' im lặng với lỗi 'stop-javis.bat is not recognized').

' Tắt instance cũ trước (ẩn, chờ xong). Output ghi server\stop-last.log để soi khi trục trặc.
' GỌI BẰNG ĐƯỜNG DẪN TUYỆT ĐỐI: tên trần "stop-javis.bat" bị cmd từ chối tìm theo thư mục
' hiện tại khi môi trường có NoDefaultCurrentDirectoryInExePath (đường dẫn có "\" thì không sao).
sh.Run "cmd /c cd /d """ & root & """ && call """ & root & "\stop-javis.bat"" > server\stop-last.log 2>&1", 0, True

' stop-javis.bat just left server\stopped-on-purpose for the watchdog (javis-watchdog.ps1).
' This is a START, so take it away again or the watchdog would stay silent forever.
marker = root & "\server\stopped-on-purpose"
If fso.FileExists(marker) Then fso.DeleteFile marker, True

' Keep the last 5 logs (javis-1.log is the newest): the redirect below overwrites javis.log.
On Error Resume Next
logBase = root & "\server\javis"
If fso.FileExists(logBase & ".log") Then
  If fso.FileExists(logBase & "-5.log") Then fso.DeleteFile logBase & "-5.log", True
  For n = 4 To 1 Step -1
    If fso.FileExists(logBase & "-" & n & ".log") Then fso.MoveFile logBase & "-" & n & ".log", logBase & "-" & (n + 1) & ".log"
  Next
  fso.MoveFile logBase & ".log", logBase & "-1.log"
End If
Err.Clear
On Error GoTo 0

' Chạy server ẩn (0 = cửa sổ ẩn, False = không chờ). Output -> server\javis.log
sh.Run "cmd /c cd /d """ & root & """ && .venv\Scripts\python.exe server/main.py > server\javis.log 2>&1", 0, False

' 0.306.0: /open = cho server len roi MO dashboard (luc dang nhap may, luc cai xong). Chu repo 24/10/2026:
' "cai javis tren win hoac mac thi cai khoi dong cung trinh duyet". Khong co /open (nut Cap nhat, start-javis.bat)
' thi van chay ngam nhu cu, khong bat cua so nao. Mo dang cua so app giong JAVIS OS.bat; chu trong file nay chi
' dung ASCII vi wscript doc file theo ANSI codepage.
If WScript.Arguments.Count > 0 Then
  If LCase(WScript.Arguments(0)) = "/open" Then MoDashboard
End If

Sub MoDashboard()
  Dim port, url, i, http, ok, cands, c
  port = sh.ExpandEnvironmentStrings("%JAVIS_PORT%")
  If port = "%JAVIS_PORT%" Or port = "" Then port = NamanhPort(root)
  url = "http://127.0.0.1:" & port
  ok = False
  For i = 1 To 60
    WScript.Sleep 1000
    On Error Resume Next
    Set http = CreateObject("MSXML2.ServerXMLHTTP.6.0")
    http.setTimeouts 2000, 2000, 2000, 2000
    http.Open "GET", url & "/health", False
    http.Send
    If Err.Number = 0 Then
      If http.Status = 200 Then ok = True
    End If
    Err.Clear
    On Error GoTo 0
    If ok Then Exit For
  Next
  cands = Array(sh.ExpandEnvironmentStrings("%ProgramFiles(x86)%") & "\Microsoft\Edge\Application\msedge.exe", _
                sh.ExpandEnvironmentStrings("%ProgramFiles%") & "\Microsoft\Edge\Application\msedge.exe", _
                sh.ExpandEnvironmentStrings("%ProgramFiles%") & "\Google\Chrome\Application\chrome.exe", _
                sh.ExpandEnvironmentStrings("%LocalAppData%") & "\Google\Chrome\Application\chrome.exe")
  For Each c In cands
    If fso.FileExists(c) Then
      sh.Run """" & c & """ --app=" & url, 1, False
      Exit Sub
    End If
  Next
  sh.Run url, 1, False
End Sub

' NAMANH.OS (namanh/song_song.py): cong doc tu .env, de chay song song voi Javis OS goc (7777).
Function NamanhPort(r)
  Dim f, ln, p, k
  NamanhPort = "7777"
  On Error Resume Next
  Set f = CreateObject("Scripting.FileSystemObject").OpenTextFile(r & "\.env", 1)
  If Err.Number <> 0 Then
    Err.Clear
    Exit Function
  End If
  Do While Not f.AtEndOfStream
    ln = Trim(f.ReadLine)
    k = InStr(ln, "=")
    If k > 0 Then
      If LCase(Trim(Left(ln, k - 1))) = "javis_port" Then
        p = Trim(Replace(Replace(Mid(ln, k + 1), """", ""), "'", ""))
        If p <> "" And IsNumeric(p) Then NamanhPort = p
      End If
    End If
  Loop
  f.Close
End Function
