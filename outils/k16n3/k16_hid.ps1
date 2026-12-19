# Minimal HID client for the K16-N3 vendor interface (MI_02) - READ path only by default.
# Protocol derived from SDTech Options 1.0.3 (app.asar):
#   65-byte output buffer: [0x00 report id][cmd][payload...][pad zeros]
#   input reports: header 0xAA 0xFA, length at [2], data from [5]
# This script never writes to the device except the request frame itself.

param(
  [Parameter(Mandatory = $true)][string]$Cmd,     # e.g. "6"
  [string]$Payload = "",                          # e.g. "5" or "10" or "8,58,0,0,0,0"
  [int]$TimeoutMs = 1500,
  [string]$LogFile = ""
)

$ErrorActionPreference = 'Stop'

Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;

public static class K16Hid
{
    [StructLayout(LayoutKind.Sequential)]
    public struct OVERLAPPED
    {
        public IntPtr Internal;
        public IntPtr InternalHigh;
        public int Offset;
        public int OffsetHigh;
        public IntPtr hEvent;
    }

    const uint GENERIC_READ = 0x80000000;
    const uint GENERIC_WRITE = 0x40000000;
    const uint OPEN_EXISTING = 3;
    const uint FILE_FLAG_OVERLAPPED = 0x40000000;
    const int ERROR_IO_PENDING = 997;

    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    static extern IntPtr CreateFileW(string lpFileName, uint dwDesiredAccess, uint dwShareMode,
        IntPtr lpSecurityAttributes, uint dwCreationDisposition, uint dwFlagsAndAttributes, IntPtr hTemplateFile);

    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool ReadFile(IntPtr hFile, byte[] lpBuffer, uint nNumberOfBytesToRead,
        out uint lpNumberOfBytesRead, ref OVERLAPPED lpOverlapped);

    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool WriteFile(IntPtr hFile, byte[] lpBuffer, uint nNumberOfBytesToWrite,
        out uint lpNumberOfBytesWritten, ref OVERLAPPED lpOverlapped);

    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool GetOverlappedResult(IntPtr hFile, ref OVERLAPPED lpOverlapped,
        out uint lpNumberOfBytesTransferred, bool bWait);

    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool CancelIoEx(IntPtr hFile, ref OVERLAPPED lpOverlapped);

    [DllImport("kernel32.dll", SetLastError = true)]
    static extern IntPtr CreateEvent(IntPtr lpEventAttributes, bool bManualReset, bool bInitialState, IntPtr lpName);

    [DllImport("kernel32.dll", SetLastError = true)]
    static extern uint WaitForSingleObject(IntPtr hHandle, uint dwMilliseconds);

    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool ResetEvent(IntPtr hEvent);

    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool CloseHandle(IntPtr hObject);

    static IntPtr _h = IntPtr.Zero;
    static IntPtr _ev = IntPtr.Zero;
    static string _path = "";

    public static string Open(string path)
    {
        _path = path;
        _h = CreateFileW(path, GENERIC_READ | GENERIC_WRITE, 3, IntPtr.Zero, OPEN_EXISTING, FILE_FLAG_OVERLAPPED, IntPtr.Zero);
        if (_h == IntPtr.Zero || _h == new IntPtr(-1))
            return "OPEN FAILED err=" + Marshal.GetLastWin32Error();
        _ev = CreateEvent(IntPtr.Zero, true, false, IntPtr.Zero);
        if (_ev == IntPtr.Zero) return "EVENT FAILED err=" + Marshal.GetLastWin32Error();
        return "OK";
    }

    public static void Close()
    {
        if (_h != IntPtr.Zero && _h != new IntPtr(-1)) { CloseHandle(_h); _h = IntPtr.Zero; }
        if (_ev != IntPtr.Zero) { CloseHandle(_ev); _ev = IntPtr.Zero; }
    }

    static bool WaitOp(ref OVERLAPPED ov, int timeoutMs, out uint transferred, out int err)
    {
        transferred = 0; err = 0;
        uint w = WaitForSingleObject(ov.hEvent, (uint)timeoutMs);
        if (w != 0)   // WAIT_TIMEOUT or failure
        {
            CancelIoEx(_h, ref ov);
            err = -1;
            return false;
        }
        bool ok = GetOverlappedResult(_h, ref ov, out transferred, false);
        if (!ok) err = Marshal.GetLastWin32Error();
        return ok;
    }

    // Returns hex string of the response, or "TIMEOUT"/"ERROR:code"
    public static string Transact(byte cmd, byte[] payload, int timeoutMs)
    {
        var buf = new byte[65];
        buf[0] = 0;
        buf[1] = cmd;
        for (int i = 0; i < payload.Length && 2 + i < 65; i++) buf[2 + i] = payload[i];

        var ov = new OVERLAPPED();
        ov.hEvent = _ev;

        ResetEvent(_ev);
        uint written = 0;
        bool ok = WriteFile(_h, buf, 65, out written, ref ov);
        int err = 0;
        if (!ok)
        {
            if (Marshal.GetLastWin32Error() == ERROR_IO_PENDING) { if (!WaitOp(ref ov, timeoutMs, out written, out err)) return "WRITE-TIMEOUT"; }
            else return "WRITE-ERROR:" + Marshal.GetLastWin32Error();
        }

        var rx = new byte[65];
        ResetEvent(_ev);
        uint read = 0;
        ok = ReadFile(_h, rx, 65, out read, ref ov);
        if (!ok)
        {
            if (Marshal.GetLastWin32Error() == ERROR_IO_PENDING)
            {
                if (!WaitOp(ref ov, timeoutMs, out read, out err)) return "READ-TIMEOUT";
            }
            else return "READ-ERROR:" + Marshal.GetLastWin32Error();
        }

        var sb = new System.Text.StringBuilder();
        for (int i = 0; i < read; i++) sb.Append(rx[i].ToString("X2"));
        return "LEN=" + read + " RX=" + sb.ToString();
    }

    public static string Drain(int timeoutMs)
    {
        var rx = new byte[65];
        var ov = new OVERLAPPED();
        ov.hEvent = _ev;
        int n = 0;
        for (int i = 0; i < 8; i++)
        {
            ResetEvent(_ev);
            uint read = 0;
            bool ok = ReadFile(_h, rx, 65, out read, ref ov);
            if (!ok && Marshal.GetLastWin32Error() == ERROR_IO_PENDING)
            {
                uint tr; int e;
                if (!WaitOp(ref ov, timeoutMs, out tr, out e)) break;
                n++;
            }
            else if (!ok) break;
            else n++;
        }
        return "drained=" + n;
    }
}
"@

$path = '\\?\hid#vid_36ae&pid_2475&mi_02#9&33a2e73b&0&0000#{4d1e55b2-f16f-11cf-88cb-001111000030}'
$lines = New-Object System.Collections.Generic.List[string]
function Say($s) { $lines.Add($s); Write-Host $s }

$stamp = Get-Date -Format 'yyyy-MM-dd HH:mm:ss'
Say "[$stamp] target MI_02 = $path"

$open = [K16Hid]::Open($path)
Say "open  : $open"
if ($open -ne 'OK') { if ($LogFile) { $lines | Set-Content -Path $LogFile -Encoding UTF8 }; exit 1 }

try {
    Say ("drain : " + [K16Hid]::Drain(40))

    $p = @()
    if ($Payload -ne '') { $p = $Payload.Split(',') | ForEach-Object { [byte]([int]$_) } }
    $cmdB = [byte]([int]$Cmd)

    $txHex = (($cmdB, $p) | ForEach-Object { $_ }) | ForEach-Object { $_.ToString('X2') }
    Say ("TX    : " + ($txHex -join ' ') + "   (cmd=$Cmd payload=$Payload)")

    $res = [K16Hid]::Transact($cmdB, [byte[]]$p, $TimeoutMs)
    Say "RX    : $res"
}
finally {
    [K16Hid]::Close()
    if ($LogFile) { $lines | Set-Content -Path $LogFile -Encoding UTF8 }
}
