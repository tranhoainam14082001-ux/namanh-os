// NAMANH.OS-Setup.exe - khach tai ve, bam dup la cai. Khong chua ma nguon NAMANH.OS: no chay lenh cai mot dong
// (namanh/cai-namanh.ps1 tren GitHub), nen file .exe khong bao gio cu: ai chay cung duoc ban moi nhat.
// Bien dich: namanh/setup-exe/build-exe.ps1 (csc.exe co san trong Windows, khong can cai gi).
// Thu nghiem: dat bien moi truong NAMANH_CAI_URL de chay mot script khac thay cho script that.
using System;
using System.Diagnostics;

class NamanhSetup
{
    const string Url = "https://raw.githubusercontent.com/{{OWNER}}/{{REPO}}/main/namanh/cai-namanh.ps1";

    static int Main()
    {
        try { Console.Title = "NAMANH.OS - cai dat"; } catch { }
        Console.WriteLine();
        Console.WriteLine("  NAMANH.OS - dang cai dat, vui long doi 5-10 phut.");
        Console.WriteLine("  Windows hoi quyen thi bam Yes. Dung dong cua so nay khi chua xong.");
        Console.WriteLine();

        string url = Environment.GetEnvironmentVariable("NAMANH_CAI_URL");
        if (string.IsNullOrEmpty(url)) url = Url;
        string ps = System.IO.Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.System),
                                           @"WindowsPowerShell\v1.0\powershell.exe");
        var si = new ProcessStartInfo(ps,
            "-NoProfile -ExecutionPolicy Bypass -Command \"[Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12; " +
            "irm '" + url.Replace("'", "''") + "' | iex\"");
        si.UseShellExecute = false;   // dung chung cua so nay, khach thay tung buoc
        int code;
        try
        {
            using (var p = Process.Start(si)) { p.WaitForExit(); code = p.ExitCode; }
        }
        catch (Exception e)
        {
            Console.WriteLine("  [LOI] Khong chay duoc PowerShell: " + e.Message);
            code = 1;
        }
        Console.WriteLine();
        Console.WriteLine("  Nhan Enter de dong cua so.");
        try { Console.ReadLine(); } catch { }
        return code;
    }
}
