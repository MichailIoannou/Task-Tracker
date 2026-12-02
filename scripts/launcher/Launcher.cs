// Task-Tracker-Latest.exe: starts the newest Windows build in the folder it sits in (Publish/).
// Builds are named Task-Tracker-YYYY-MM-DD-HH-MM.exe, so the newest is the last by name.
// Built by scripts/publish.mjs (windows, and the `launcher` target) with the C# compiler that ships
// with Windows (.NET Framework 4, csc.exe); the icon is src-tauri/icons/icon.ico.
using System;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Text.RegularExpressions;
using System.Windows.Forms;

static class Launcher
{
    [STAThread]
    static int Main(string[] args)
    {
        string dir = AppDomain.CurrentDomain.BaseDirectory;
        var build = new Regex(@"^Task-Tracker-\d{4}-\d{2}-\d{2}-\d{2}-\d{2}\.exe$", RegexOptions.IgnoreCase);
        string latest = Directory.GetFiles(dir, "Task-Tracker-*.exe")
            .Select(Path.GetFileName)
            .Where(name => build.IsMatch(name))
            .OrderBy(name => name, StringComparer.OrdinalIgnoreCase)
            .LastOrDefault();
        if (latest == null)
        {
            MessageBox.Show("No Task-Tracker-YYYY-MM-DD-HH-MM.exe build found in\n" + dir,
                "Task Tracker", MessageBoxButtons.OK, MessageBoxIcon.Error);
            return 1;
        }
        var start = new ProcessStartInfo(Path.Combine(dir, latest))
        {
            WorkingDirectory = dir,
            UseShellExecute = false,
            Arguments = string.Join(" ", args.Select(a => "\"" + a.Replace("\"", "\\\"") + "\"")),
        };
        try
        {
            Process.Start(start);
            return 0;
        }
        catch (Exception e)
        {
            MessageBox.Show("Could not start " + latest + ":\n" + e.Message,
                "Task Tracker", MessageBoxButtons.OK, MessageBoxIcon.Error);
            return 1;
        }
    }
}
