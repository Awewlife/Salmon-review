using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Threading;
using System.Windows.Forms;
using System.Globalization;
using System.Reflection;
using System.Security.Cryptography;

[assembly: AssemblyTitle("Salmon Review")]
[assembly: AssemblyProduct("Salmon Review")]
[assembly: AssemblyVersion("APP_VERSION.0")]

internal static class Launcher {
    const string OpenEvent = @"Local\SalmonReview.Desktop.Open";
    const string ExitEvent = @"Local\SalmonReview.Desktop.Exit";
    const string Title = "Salmon Review";
    static readonly bool Chinese = CultureInfo.CurrentUICulture.TwoLetterISOLanguageName == "zh";
    static string Text(string zh, string en) { return Chinese ? zh : en; }
    static void Error(string message) {
        MessageBox.Show(message, Title, MessageBoxButtons.OK, MessageBoxIcon.Error);
    }
    static void Browse(int port) {
        string url = "http://127.0.0.1:" + port.ToString(CultureInfo.InvariantCulture) + "/";
        try { Process.Start(new ProcessStartInfo(url) { UseShellExecute = true }); }
        catch { MessageBox.Show(Text("请在浏览器打开 ", "Open in your browser ") + url, Title); }
    }

    [STAThread]
    static int Main(string[] args) {
        bool quiet = Array.IndexOf(args, "--no-browser") >= 0;
        try {
            if (Array.IndexOf(args, "--exit") >= 0) {
                EventWaitHandle signal;
                if (EventWaitHandle.TryOpenExisting(ExitEvent, out signal)) {
                    using (signal) signal.Set();
                }
                return 0;
            }
            Application.EnableVisualStyles();
            bool first;
            using (var open = new EventWaitHandle(false, EventResetMode.AutoReset, OpenEvent, out first)) {
                if (!first) { if (!quiet) open.Set(); return 0; }
                using (var exit = new EventWaitHandle(false, EventResetMode.AutoReset, ExitEvent)) {
                    int result;
                    do {
                        result = Run(open, exit, quiet);
                        quiet = true;
                    } while (result == -1);
                    return result;
                }
            }
        } catch {
            if (!quiet) Error(Text("无法启动，请重新安装并检查本地数据目录的权限。", "Unable to start. Reinstall the app and check data folder permissions."));
            return 1;
        }
    }

    static bool Install(string local, string expected) {
        string folder = Path.Combine(local, "Salmon Review", "updates");
        string file = Path.Combine(folder, "setup.exe");
        try {
            // Hold the verified file read-only until Windows has opened the image.
            using (var stream = new FileStream(file, FileMode.Open, FileAccess.Read, FileShare.Read))
            using (var sha = SHA256.Create()) {
                string actual = BitConverter.ToString(sha.ComputeHash(stream)).Replace("-", "").ToLowerInvariant();
                if (!String.Equals(expected, actual, StringComparison.Ordinal)) return false;
                var start = new ProcessStartInfo(file, "/S /SALMONUPDATE") {
                    WorkingDirectory = folder, UseShellExecute = false
                };
                foreach (string key in new [] {"NODE_OPTIONS","NODE_PATH","NODE_EXTRA_CA_CERTS"})
                    start.EnvironmentVariables.Remove(key);
                using (var setup = Process.Start(start)) return setup != null;
            }
        } catch { return false; }
    }

    static int Run(EventWaitHandle open, EventWaitHandle exit, bool quiet) {
        string root = AppDomain.CurrentDomain.BaseDirectory;
        string local = Environment.GetEnvironmentVariable("LOCALAPPDATA");
        if (String.IsNullOrEmpty(local) || !Path.IsPathRooted(local)) throw new IOException();
        var start = new ProcessStartInfo(Path.Combine(root, "node.exe"), "--no-warnings server/desktop.js") {
            WorkingDirectory = root, UseShellExecute = false, CreateNoWindow = true,
            RedirectStandardInput = true, RedirectStandardOutput = true, RedirectStandardError = true
        };
        foreach (string key in new [] {"NODE_OPTIONS","NODE_PATH","NODE_EXTRA_CA_CERTS","UPDATE_DIR","SALMON_UPDATE_TRIAL","NODE_REPL_HISTORY"})
            start.EnvironmentVariables.Remove(key);
        start.EnvironmentVariables["DATA_DIR"] = Path.Combine(local, "Salmon Review", "data");
        start.EnvironmentVariables["NODE_ENV"] = "production";
        using (var child = new Process { StartInfo = start })
        using (var icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath))
        using (var tray = new NotifyIcon())
        using (var menu = new ContextMenuStrip())
        using (var timer = new System.Windows.Forms.Timer { Interval = 200 }) {
            int port = 0;
            string digest = null;
            bool stopping = false, show = !quiet;
            Action stop = delegate {
                if (stopping) return;
                stopping = true;
                menu.Enabled = false;
                tray.Text = Text("Salmon Review 正在保存并退出", "Salmon Review is closing");
                // EOF also reaches the server if the launcher is terminated.
                try { child.StandardInput.Close(); } catch (IOException) {}
            };
            Action display = delegate {
                if (stopping) return;
                if (port == 0) show = true;
                else Browse(port);
            };
            menu.Items.Add(Text("打开战绩", "Open Salmon Review"), null, delegate { display(); });
            menu.Items.Add(Text("退出", "Exit"), null, delegate { stop(); });
            tray.ContextMenuStrip = menu;
            tray.Icon = icon;
            tray.Text = Title;
            tray.DoubleClick += delegate { display(); };
            child.OutputDataReceived += delegate(object sender, DataReceivedEventArgs msg) {
                int value;
                if (msg.Data != null && msg.Data.Length == 72 && msg.Data.StartsWith("INSTALL ", StringComparison.Ordinal))
                    Interlocked.Exchange(ref digest, msg.Data.Substring(8));
                if (msg.Data != null && msg.Data.StartsWith("READY ", StringComparison.Ordinal)
                    && Int32.TryParse(msg.Data.Substring(6), out value) && value > 0 && value <= 65535)
                    Interlocked.CompareExchange(ref port, value, 0);
            };
            child.ErrorDataReceived += delegate { /* Avoid storing CLI output or account information. */ };
            if (!child.Start()) throw new IOException();
            child.BeginOutputReadLine();
            child.BeginErrorReadLine();
            tray.Visible = true;
            timer.Tick += delegate {
                if (child.HasExited) { Application.ExitThread(); return; }
                if (exit.WaitOne(0)) stop();
                if (open.WaitOne(0)) show = true;
                if (!stopping && show && Volatile.Read(ref port) > 0) {
                    show = false;
                    Browse(port);
                }
            };
            timer.Start();
            try { Application.Run(); }
            finally {
                tray.Visible = false;
                if (!child.HasExited) { stop(); child.WaitForExit(10000); }
            }
            if (child.HasExited && child.ExitCode == 42) {
                child.WaitForExit(); // Flush the private stdout channel.
                return Install(local, digest) ? 0 : -1;
            }
            if (!stopping || !child.HasExited || child.ExitCode != 0) {
                if (!quiet) Error(Text("本地服务已停止。请检查磁盘空间和数据目录的访问权限后重新打开。", "The local service stopped. Check free space and data folder permissions, then reopen the app."));
                return 1;
            }
            return 0;
        }
    }
}
