using System;
using System.Collections.Generic;
using System.IO;
using System.Net;
using System.Net.Http;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;

namespace A2Ez;

internal sealed record LiveSource(int Port, string Key)
{
    public Uri Route(string path) => new($"http://127.0.0.1:{Port}/overlay/{path}?key={Key}");

    public static LiveSource? FromPortAndKey(int port, string? key)
    {
        if (port is < 1 or > 65535 || key is null || !Regex.IsMatch(key, @"\A[a-zA-Z0-9_-]{16,128}\z")) return null;
        return new LiveSource(port, key);
    }

    public static LiveSource? Parse(string text)
    {
        if (!Uri.TryCreate(text.Trim(), UriKind.Absolute, out var uri) || uri.Scheme != "http" ||
            uri.UserInfo.Length != 0 || uri.Port is < 1 or > 65535 ||
            uri.AbsolutePath.TrimEnd('/') != "/overlay") return null;

        string? key = null;
        foreach (var parameter in uri.Query.TrimStart('?').Split('&'))
        {
            if (!parameter.StartsWith("key=", StringComparison.Ordinal)) continue;
            if (key is not null) return null;
            key = parameter[4..];
        }
        return FromPortAndKey(uri.Port, key);
    }
}

internal sealed record HostDiscovery(LiveSource? Source, string Status)
{
    private const string Stream = "dpsMeter.streamOverlay";

    public static string WindowsSettingsPath => Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData),
        "com.a2tools.dps-meter", "settings.json");

    public static HostDiscovery Read(string path)
    {
        try
        {
            using var file = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete);
            if (file.Length > 4 * 1024 * 1024) return new(null, "settings");
            using var settings = JsonDocument.Parse(file);
            var config = settings.RootElement;
            if (config.ValueKind != JsonValueKind.Object) return new(null, "settings");
            if (Get(config, Stream) != "true") return new(null, "enable");
            var port = int.TryParse(Get(config, Stream + "Port"), out var configuredPort) ? configuredPort : 18731;
            var source = LiveSource.FromPortAndKey(port, Get(config, Stream + "Key"));
            return new(source, source is null ? "settings" : "connecting");
        }
        catch (Exception error) when (error is FileNotFoundException or DirectoryNotFoundException)
        {
            return new(null, "host");
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException or JsonException)
        {
            return new(null, "settings");
        }
    }

    private static string? Get(JsonElement settings, string property) =>
        settings.TryGetProperty(property, out var value) && value.ValueKind == JsonValueKind.String ? value.GetString() : null;
}

internal sealed class LiveFeed : IDisposable
{
    private static readonly string[] Classes =
        ["gladiator", "templar", "ranger", "assassin", "sorcerer", "cleric", "spiritmaster", "chanter", "brawler"];
    private readonly HttpClient http = new(new HttpClientHandler { AllowAutoRedirect = false, UseProxy = false })
    {
        Timeout = TimeSpan.FromSeconds(2),
        MaxResponseContentBufferSize = 512 * 1024
    };

    public async Task Watch(LiveSource source, Action<string> onStatus, Action<JsonElement> onSnapshot, CancellationToken token)
    {
        string? lastSnapshot = null;
        string? lastStatus = null;
        using var timer = new PeriodicTimer(TimeSpan.FromMilliseconds(400));

        void Status(string status)
        {
            if (status == lastStatus) return;
            lastStatus = status;
            onStatus(status);
        }

        while (!token.IsCancellationRequested)
        {
            try
            {
                using var response = await http.GetAsync(source.Route("snapshot"), token);
                if (response.StatusCode == HttpStatusCode.Forbidden)
                {
                    lastSnapshot = null;
                    Status("key");
                }
                else if (response.StatusCode == HttpStatusCode.NotFound)
                {
                    lastSnapshot = null;
                    Status("version");
                }
                else
                {
                    response.EnsureSuccessStatusCode();
                    var json = await response.Content.ReadAsStringAsync(token);
                    using var snapshot = JsonDocument.Parse(json);
                    var root = snapshot.RootElement;
                    if (root.ValueKind != JsonValueKind.Object ||
                        !root.TryGetProperty("v", out var version) || version.ValueKind != JsonValueKind.Number ||
                        !version.TryGetInt32(out var actualVersion) || actualVersion != 1 ||
                        !root.TryGetProperty("rows", out var rows) || rows.ValueKind != JsonValueKind.Array)
                    {
                        lastSnapshot = null;
                        Status("version");
                    }
                    else
                    {
                        Status("connected");
                        if (lastSnapshot != json)
                        {
                            lastSnapshot = json;
                            onSnapshot(root);
                        }
                    }
                }
            }
            catch (OperationCanceledException) when (token.IsCancellationRequested) { return; }
            catch (JsonException)
            {
                lastSnapshot = null;
                Status("version");
            }
            catch (Exception error) when (error is HttpRequestException or IOException or OperationCanceledException)
            {
                lastSnapshot = null;
                Status("offline");
            }

            try
            {
                if (!await timer.WaitForNextTickAsync(token)) return;
            }
            catch (OperationCanceledException) { return; }
        }
    }

    public async Task ReadIcons(LiveSource source, Action<object> send, CancellationToken token)
    {
        var icons = new Dictionary<string, string>();
        foreach (var job in Classes)
        {
            try
            {
                using var response = await http.GetAsync(source.Route($"class/{job}.png"), token);
                if (!response.IsSuccessStatusCode) break;
                if (response.Content.Headers.ContentType?.MediaType != "image/png") continue;
                var bytes = await response.Content.ReadAsByteArrayAsync(token);
                if (bytes.Length <= 64 * 1024) icons[job] = "data:image/png;base64," + Convert.ToBase64String(bytes);
            }
            catch (Exception error) when (error is HttpRequestException or IOException or OperationCanceledException)
            {
                break;
            }
        }
        if (icons.Count > 0 && !token.IsCancellationRequested) send(new { type = "icons", icons });
    }

    public void Dispose() => http.Dispose();
}

internal static class SourceStorage
{
    public static readonly string DirectoryPath = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "A2Ez");
    private static readonly string PathName = Path.Combine(DirectoryPath, "source.dat");

    public static LiveSource? Load()
    {
        try
        {
            if (!File.Exists(PathName)) return null;
            var data = ProtectedData.Unprotect(File.ReadAllBytes(PathName), null, DataProtectionScope.CurrentUser);
            return LiveSource.Parse(Encoding.UTF8.GetString(data));
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException or CryptographicException)
        {
            return null;
        }
    }

    public static bool Save(LiveSource source)
    {
        var temporary = PathName + ".tmp";
        try
        {
            Directory.CreateDirectory(DirectoryPath);
            var url = $"http://127.0.0.1:{source.Port}/overlay?key={source.Key}";
            var data = ProtectedData.Protect(Encoding.UTF8.GetBytes(url), null, DataProtectionScope.CurrentUser);
            File.WriteAllBytes(temporary, data);
            File.Move(temporary, PathName, overwrite: true);
            return true;
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException or CryptographicException)
        {
            return false;
        }
    }
}
