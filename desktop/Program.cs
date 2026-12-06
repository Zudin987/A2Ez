using System;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Threading;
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
        if (args is ["--verify-window", var fixturePath])
            return new Application().Run(new OverlayWindow(null, fixturePath));

        using var activate = new EventWaitHandle(false, EventResetMode.AutoReset, @"Local\A2EzShowOverlay");
        using var instance = new Mutex(true, @"Local\A2EzOverlay", out var first);
        if (!first)
        {
            activate.Set();
            return 0;
        }
        return new Application().Run(new OverlayWindow(activate, null));
    }
}

internal sealed class OverlayWindow : Window
{
    private const string Origin = "https://a2ez.local";
    private const string Hud = Origin + "/live.html";
    private const int ExStyle = -20;
    private const int Transparent = 0x20;
    private const int NoActivate = 0x08000000;
    private const int Layered = 0x00080000;
    private static readonly Color PanelColor = Color.FromRgb(19, 29, 42);
    private readonly WebView2 browser = new() { DefaultBackgroundColor = System.Drawing.Color.FromArgb(19, 29, 42) };
    private readonly StackPanel startup;
    private readonly TextBlock startupMessage;
    private readonly DispatcherTimer discoveryTimer;
    private readonly DispatcherTimer startupTimer;
    private readonly RegisteredWaitHandle? activationListener;
    private readonly string? verificationSettings;
    private readonly string hostSettingsPath;
    private readonly LiveFeed feed = new();
    private readonly Forms.NotifyIcon tray;
    private readonly Forms.ToolStripMenuItem lockMenu;
    private CancellationTokenSource? connection;
    private LiveSource? source;
    private LiveSource? manualSource;
    private string? discoveryStatus;
    private bool forceManual;
    private bool ready;
    private bool closed;
    private bool locked;

    public OverlayWindow(EventWaitHandle? activate, string? verificationSettings)
    {
        this.verificationSettings = verificationSettings;
        hostSettingsPath = verificationSettings ?? HostDiscovery.WindowsSettingsPath;
        Title = "A2Ez Live Overlay";
        Width = 350;
        Height = 280;
        MinWidth = 270;
        MinHeight = 52;
        WindowStyle = WindowStyle.None;
        ResizeMode = ResizeMode.NoResize;
        Background = new SolidColorBrush(PanelColor);
        Foreground = Brushes.White;
        Topmost = true;
        WindowStartupLocation = WindowStartupLocation.CenterScreen;
        var surface = new Grid();
        startup = new StackPanel { Margin = new Thickness(20) };
        startup.Children.Add(new TextBlock { Text = "A2Ez Live Overlay", FontSize = 22, Margin = new Thickness(0, 0, 0, 12) });
        startupMessage = new TextBlock { Text = "Opening the overlay…", TextWrapping = TextWrapping.Wrap };
        startup.Children.Add(startupMessage);
        var close = new Button
        {
            Content = "Close", Width = 82, Margin = new Thickness(0, 18, 0, 0),
            HorizontalAlignment = HorizontalAlignment.Left, Foreground = Brushes.Black,
        };
        close.Click += (_, _) => Close();
        startup.Children.Add(close);
        browser.Visibility = Visibility.Hidden;
        surface.Children.Add(startup);
        surface.Children.Add(browser);
        Content = surface;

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
        if (activate is not null)
            activationListener = ThreadPool.RegisterWaitForSingleObject(activate,
                (_, _) => Dispatcher.BeginInvoke(Restore), null, Timeout.Infinite, false);

        discoveryTimer = new DispatcherTimer { Interval = TimeSpan.FromSeconds(2) };
        discoveryTimer.Tick += (_, _) => RefreshSource();
        startupTimer = new DispatcherTimer { Interval = TimeSpan.FromSeconds(35) };
        startupTimer.Tick += (_, _) => StartupFailed("A2Ez did not finish opening. Close it and rerun the installer to repair the display runtime.");
        Loaded += OnLoaded;
    }

    private async void OnLoaded(object sender, RoutedEventArgs args)
    {
        Loaded -= OnLoaded;
        startupTimer.Start();
        await Initialize();
    }

    private async Task Initialize()
    {
        try
        {
            var data = verificationSettings is null ? SourceStorage.DirectoryPath : Path.GetDirectoryName(verificationSettings)!;
            var environment = await CoreWebView2Environment.CreateAsync(userDataFolder: Path.Combine(data, "WebView"));
            if (closed) return;
            await browser.EnsureCoreWebView2Async(environment);
            if (closed) return;
            var web = browser.CoreWebView2;
            web.Settings.IsScriptEnabled = true;
            web.Settings.AreDevToolsEnabled = false;
            web.Settings.AreDefaultContextMenusEnabled = false;
            web.Settings.AreBrowserAcceleratorKeysEnabled = false;
            web.Settings.IsStatusBarEnabled = false;
            web.SetVirtualHostNameToFolderMapping("a2ez.local", Path.Combine(AppContext.BaseDirectory, "hud"),
                CoreWebView2HostResourceAccessKind.Deny);
            web.NavigationStarting += (_, args) => args.Cancel = args.Uri != Hud;
            web.NavigationCompleted += (_, args) =>
            {
                if (!args.IsSuccess && !ready) StartupFailed("A2Ez could not load its display. Rerun the installer to repair it.");
            };
            web.ProcessFailed += (_, args) =>
            {
                if (args.ProcessFailedKind is CoreWebView2ProcessFailedKind.BrowserProcessExited or CoreWebView2ProcessFailedKind.RenderProcessExited)
                    StartupFailed("A2Ez's display stopped. Close and reopen A2Ez.");
            };
            web.NewWindowRequested += (_, args) => args.Handled = true;
            web.WebMessageReceived += OnMessage;
            web.Navigate(Hud);
        }
        catch (Exception error) when (error is WebView2RuntimeNotFoundException or COMException or IOException or
            UnauthorizedAccessException or InvalidOperationException or DllNotFoundException)
        {
            StartupFailed("A2Ez could not open Microsoft Edge WebView2. Rerun the installer to repair the Windows display runtime.");
        }
    }

    private void StartupFailed(string message)
    {
        if (closed) return;
        startupTimer.Stop();
        discoveryTimer.Stop();
        StopConnection();
        if (verificationSettings is not null)
        {
            Application.Current.Shutdown(1);
            return;
        }
        ready = false;
        startupMessage.Text = message;
        if (locked) SetLocked(false);
        browser.Visibility = Visibility.Hidden;
        startup.Visibility = Visibility.Visible;
        Height = Math.Max(Height, 210);
    }

    private void Restore()
    {
        if (closed) return;
        Show();
        WindowState = WindowState.Normal;
        if (locked) SetLocked(false);
        Activate();
    }

    private void HideFromScreen() => Hide();

    private void SetLocked(bool value)
    {
        locked = value;
        var hwnd = new WindowInteropHelper(this).Handle;
        var style = GetWindowLong(hwnd, ExStyle);
        const int flags = Transparent | NoActivate | Layered;
        SetWindowLong(hwnd, ExStyle, value ? style | flags : style & ~flags);
        if (value) SetLayeredWindowAttributes(hwnd, 0, 255, 2);
        lockMenu.Checked = value;
        if (ready) Send(new { type = "locked", locked });
    }

    private void Send(object data) => browser.CoreWebView2?.PostWebMessageAsJson(JsonSerializer.Serialize(data));

    private void StopConnection()
    {
        connection?.Cancel();
        connection?.Dispose();
        connection = null;
        source = null;
    }

    private void RefreshSource()
    {
        if (forceManual) return;
        var found = HostDiscovery.Read(hostSettingsPath);
        var next = found.Source ?? (found.Status == "host" ? manualSource : null);
        if (next is not null)
        {
            discoveryStatus = null;
            if (next != source) Connect(next);
            return;
        }
        if (source is not null) StopConnection();
        if (discoveryStatus == found.Status) return;
        discoveryStatus = found.Status;
        Send(new { type = "status", status = found.Status });
    }

    private void Connect(LiveSource next)
    {
        StopConnection();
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
                if (ready) return;
                ready = true;
                browser.Visibility = Visibility.Visible;
                startup.Visibility = Visibility.Collapsed;
                if (verificationSettings is null) startupTimer.Stop();
                var version = typeof(Program).Assembly.GetCustomAttribute<AssemblyInformationalVersionAttribute>()?.InformationalVersion.Split('+')[0];
                Send(new { type = "version", version, verify = verificationSettings is not null });
                if (verificationSettings is null) manualSource = SourceStorage.Load();
                RefreshSource();
                discoveryTimer.Start();
                break;
            case "connect":
                if (!root.TryGetProperty("url", out var url) || url.ValueKind != JsonValueKind.String) return;
                var next = LiveSource.Parse(url.GetString() ?? "");
                if (next is null)
                {
                    Send(new { type = "invalid" });
                    return;
                }
                manualSource = next;
                forceManual = true;
                Connect(next);
                Send(new { type = "accepted", saved = SourceStorage.Save(next) });
                break;
            case "auto":
                forceManual = false;
                discoveryStatus = null;
                RefreshSource();
                break;
            case "visible-snapshot":
                if (verificationSettings is not null) _ = VerifyVisibleSnapshot();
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

    private async Task VerifyVisibleSnapshot()
    {
        const string script = """
            (() => {
              const row = document.querySelector("#party li");
              const rect = row?.getBoundingClientRect();
              return document.documentElement.dataset.connection === "connected"
                && row?.querySelector(".row-name")?.textContent === "Windows Smoke"
                && rect?.width > 200 && rect?.height >= 20 && rect.bottom <= innerHeight;
            })()
            """;
        await Task.Delay(200);
        if (closed) return;
        var visible = await browser.CoreWebView2.ExecuteScriptAsync(script);
        if (visible != "true" || !browser.IsVisible || !IsWindowVisible(new WindowInteropHelper(this).Handle))
        {
            Application.Current.Shutdown(1);
            return;
        }
        using var pixels = new MemoryStream();
        await browser.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png, pixels);
        Application.Current.Shutdown(pixels.Length > 1000 ? 0 : 1);
    }

    private (double Width, double Height) WorkArea()
    {
        var screen = Forms.Screen.FromHandle(new WindowInteropHelper(this).Handle).WorkingArea;
        var transform = PresentationSource.FromVisual(this)?.CompositionTarget?.TransformFromDevice;
        return (screen.Width * (transform?.M11 ?? 1), screen.Height * (transform?.M22 ?? 1));
    }

    protected override void OnClosed(EventArgs e)
    {
        closed = true;
        startupTimer.Stop();
        discoveryTimer.Stop();
        activationListener?.Unregister(null);
        StopConnection();
        tray.Visible = false;
        tray.ContextMenuStrip?.Dispose();
        tray.Dispose();
        feed.Dispose();
        browser.Dispose();
        base.OnClosed(e);
    }

    [DllImport("user32.dll")]
    private static extern bool IsWindowVisible(IntPtr handle);

    [DllImport("user32.dll")]
    private static extern bool SetLayeredWindowAttributes(IntPtr handle, uint colorKey, byte alpha, uint flags);

    [DllImport("user32.dll", EntryPoint = "GetWindowLongW")]
    private static extern int GetWindowLong(IntPtr handle, int index);

    [DllImport("user32.dll", EntryPoint = "SetWindowLongW")]
    private static extern int SetWindowLong(IntPtr handle, int index, int value);
}
