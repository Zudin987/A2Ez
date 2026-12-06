using System;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text.Json;
using System.Threading;
using System.Windows;
using System.Windows.Interop;
using System.Windows.Media;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.Wpf;
using Forms = System.Windows.Forms;

namespace A2Ez;

internal static class Program
{
    [STAThread]
    private static int Main(string[] args)
    {
        if (args is ["--verify-install"])
        {
            string[] files = ["live.html", "live.js", "live-model.js", "live.css", "meter.css",
                "settings.js", "settings-ui.js", "settings.css", "class-icons.js", "a2tools-data.js"];
            foreach (var file in files)
                if (!File.Exists(Path.Combine(AppContext.BaseDirectory, "hud", file))) return 1;
            var source = LiveSource.Parse("http://192.168.1.12:18731/overlay?key=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa");
            return source?.Route("snapshot").Host == "127.0.0.1" ? 0 : 1;
        }
        using var instance = new Mutex(true, @"Local\A2EzOverlay", out var first);
        if (!first)
        {
            MessageBox.Show("A2Ez is already running. Look for it in the Windows notification area.", "A2Ez");
            return 0;
        }
        return new Application().Run(new OverlayWindow());
    }
}

internal sealed class OverlayWindow : Window
{
    private const string Origin = "https://a2ez.local";
    private const string Hud = Origin + "/live.html";
    private const int ExStyle = -20;
    private const int Transparent = 0x20;
    private const int NoActivate = 0x08000000;
    private readonly WebView2CompositionControl browser = new() { DefaultBackgroundColor = System.Drawing.Color.Transparent };
    private readonly LiveFeed feed = new();
    private readonly Forms.NotifyIcon tray;
    private readonly Forms.ToolStripMenuItem lockMenu;
    private CancellationTokenSource? connection;
    private LiveSource? source;
    private bool locked;

    public OverlayWindow()
    {
        Title = "A2Ez Live Overlay";
        Width = 350;
        Height = 280;
        MinWidth = 270;
        MinHeight = 52;
        WindowStyle = WindowStyle.None;
        ResizeMode = ResizeMode.NoResize;
        AllowsTransparency = true;
        Background = Brushes.Transparent;
        Topmost = true;
        WindowStartupLocation = WindowStartupLocation.CenterScreen;
        Content = browser;

        tray = new Forms.NotifyIcon { Text = "A2Ez Live Overlay", Icon = System.Drawing.SystemIcons.Application, Visible = true };
        var menu = new Forms.ContextMenuStrip();
        menu.Items.Add("Show A2Ez", null, (_, _) => Restore());
        lockMenu = new Forms.ToolStripMenuItem("Click through", null, (_, _) => SetLocked(!locked));
        menu.Items.Add(lockMenu);
        menu.Items.Add("Connection", null, (_, _) => { Restore(); SetLocked(false); Send(new { type = "configure" }); });
        menu.Items.Add("Hide", null, (_, _) => HideFromScreen());
        menu.Items.Add("Quit", null, (_, _) => Close());
        tray.ContextMenuStrip = menu;
        tray.DoubleClick += (_, _) => Restore();
        Loaded += async (_, _) => await Initialize();
    }

    private async System.Threading.Tasks.Task Initialize()
    {
        try
        {
            var data = Path.Combine(SourceStorage.DirectoryPath, "WebView");
            var environment = await CoreWebView2Environment.CreateAsync(userDataFolder: data);
            await browser.EnsureCoreWebView2Async(environment);
            var web = browser.CoreWebView2;
            web.Settings.IsScriptEnabled = true;
            web.Settings.AreDevToolsEnabled = false;
            web.Settings.AreDefaultContextMenusEnabled = false;
            web.Settings.AreBrowserAcceleratorKeysEnabled = false;
            web.Settings.IsStatusBarEnabled = false;
            web.SetVirtualHostNameToFolderMapping("a2ez.local", Path.Combine(AppContext.BaseDirectory, "hud"),
                CoreWebView2HostResourceAccessKind.Deny);
            web.NavigationStarting += (_, args) => args.Cancel = args.Uri != Hud;
            web.NewWindowRequested += (_, args) => args.Handled = true;
            web.WebMessageReceived += OnMessage;
            web.Navigate(Hud);
        }
        catch (Exception error) when (error is WebView2RuntimeNotFoundException or COMException or IOException or UnauthorizedAccessException)
        {
            MessageBox.Show("A2Ez needs a working Microsoft Edge WebView2 Runtime. Install or repair it, then open A2Ez again.", Title);
            Close();
        }
    }

    private void Restore()
    {
        Show();
        if (!locked) Activate();
    }

    private void HideFromScreen() => Hide();

    private void SetLocked(bool value)
    {
        locked = value;
        var hwnd = new WindowInteropHelper(this).Handle;
        var style = GetWindowLong(hwnd, ExStyle);
        SetWindowLong(hwnd, ExStyle, value ? style | Transparent | NoActivate : style & ~(Transparent | NoActivate));
        lockMenu.Checked = value;
        Send(new { type = "locked", locked });
    }

    private void Send(object data) => browser.CoreWebView2?.PostWebMessageAsJson(JsonSerializer.Serialize(data));

    private void Connect(LiveSource next)
    {
        connection?.Cancel();
        connection?.Dispose();
        connection = new CancellationTokenSource();
        var token = connection.Token;
        source = next;
        Send(new { type = "status", status = "connecting" });
        var requestedIcons = false;
        void Latest(object data)
        {
            if (!token.IsCancellationRequested) Send(data);
        }

        _ = feed.Watch(next, status => Latest(new { type = "status", status }), data =>
        {
            Latest(new { type = "snapshot", data });
            if (requestedIcons) return;
            requestedIcons = true;
            _ = feed.ReadIcons(next, Latest, token);
        }, token);
    }

    private void OnMessage(object? sender, CoreWebView2WebMessageReceivedEventArgs args)
    {
        if (args.Source != Hud) return;
        using var envelope = JsonDocument.Parse(args.WebMessageAsJson);
        var root = envelope.RootElement;
        if (root.ValueKind != JsonValueKind.Object || !root.TryGetProperty("type", out var action) ||
            action.ValueKind != JsonValueKind.String) return;
        switch (action.GetString())
        {
            case "ready":
                var version = typeof(Program).Assembly.GetCustomAttribute<AssemblyInformationalVersionAttribute>()?.InformationalVersion.Split('+')[0];
                Send(new { type = "version", version });
                source = SourceStorage.Load();
                if (source is null) Send(new { type = "configure" });
                else Connect(source);
                break;
            case "connect":
                if (!root.TryGetProperty("url", out var url) || url.ValueKind != JsonValueKind.String) return;
                var next = LiveSource.Parse(url.GetString() ?? "");
                if (next is null)
                {
                    Send(new { type = "invalid" });
                    return;
                }
                Connect(next);
                Send(new { type = "accepted", saved = SourceStorage.Save(next) });
                break;
            case "drag":
                if (locked) return;
                try { DragMove(); } catch (InvalidOperationException) { }
                break;
            case "lock":
                if (source is not null) SetLocked(!locked);
                break;
            case "hide":
                HideFromScreen();
                break;
            case "resize":
                var (maxWidth, maxHeight) = WorkArea();
                if (root.TryGetProperty("width", out var w) && w.ValueKind == JsonValueKind.Number &&
                    root.TryGetProperty("height", out var h) && h.ValueKind == JsonValueKind.Number)
                {
                    Width = Math.Clamp(w.GetDouble(), MinWidth, Math.Max(MinWidth, Math.Min(690, maxWidth)));
                    Height = Math.Clamp(h.GetDouble(), MinHeight, Math.Max(MinHeight, maxHeight - 24));
                }
                break;
        }
    }

    private (double Width, double Height) WorkArea()
    {
        var screen = Forms.Screen.FromHandle(new WindowInteropHelper(this).Handle).WorkingArea;
        var transform = PresentationSource.FromVisual(this)?.CompositionTarget?.TransformFromDevice;
        return (screen.Width * (transform?.M11 ?? 1), screen.Height * (transform?.M22 ?? 1));
    }

    protected override void OnClosed(EventArgs e)
    {
        connection?.Cancel();
        connection?.Dispose();
        tray.Visible = false;
        tray.ContextMenuStrip?.Dispose();
        tray.Dispose();
        feed.Dispose();
        browser.Dispose();
        base.OnClosed(e);
    }

    [DllImport("user32.dll", EntryPoint = "GetWindowLongW")]
    private static extern int GetWindowLong(IntPtr handle, int index);

    [DllImport("user32.dll", EntryPoint = "SetWindowLongW")]
    private static extern int SetWindowLong(IntPtr handle, int index, int value);
}
